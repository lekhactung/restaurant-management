-- Shared admission counters for server actions. No client can read or consume them.
create table if not exists public.rate_limit_counters (
  scope text not null check (scope ~ '^[a-z_]{1,48}$'),
  subject_hash text not null check (subject_hash ~ '^[0-9a-f]{64}$'),
  hits integer not null check (hits between 1 and 100001),
  resets_at timestamptz not null,
  primary key (scope, subject_hash)
);

create index if not exists rate_limit_counters_by_expiry
  on public.rate_limit_counters (resets_at);

alter table public.rate_limit_counters enable row level security;
revoke all on public.rate_limit_counters from public, anon, authenticated, service_role;
grant select, insert, update on public.rate_limit_counters to service_role;

create or replace function public.consume_rate_limits(p_checks jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  check_row record;
  checked_at timestamptz := clock_timestamp();
  current_hits integer;
  current_reset timestamptz;
  retry_after integer;
begin
  if p_checks is null or jsonb_typeof(p_checks) <> 'array' then
    raise invalid_parameter_value using message = 'Invalid rate limit checks';
  end if;
  if jsonb_array_length(p_checks) not between 1 and 8 then
    raise invalid_parameter_value using message = 'Invalid rate limit checks';
  end if;

  for check_row in
    select * from jsonb_to_recordset(p_checks)
      as c(scope text, subject_hash text, max_requests integer, window_seconds integer)
  loop
    if check_row.scope is null or check_row.scope !~ '^[a-z_]{1,48}$'
      or check_row.subject_hash is null or check_row.subject_hash !~ '^[0-9a-f]{64}$'
      or check_row.max_requests is null or check_row.max_requests not between 1 and 100000
      or check_row.window_seconds is null or check_row.window_seconds not between 1 and 86400 then
      raise invalid_parameter_value using message = 'Invalid rate limit checks';
    end if;
  end loop;
  if exists (
    select 1 from jsonb_to_recordset(p_checks) as c(scope text, subject_hash text)
    group by scope, subject_hash having count(*) > 1
  ) then
    raise invalid_parameter_value using message = 'Duplicate rate limit checks';
  end if;

  -- The exception block rolls back every counter if any budget is exhausted.
  -- Stable lock ordering avoids deadlocks between requests sharing several budgets.
  begin
    for check_row in
      select * from jsonb_to_recordset(p_checks)
        as c(scope text, subject_hash text, max_requests integer, window_seconds integer)
      order by scope, subject_hash
    loop
      insert into public.rate_limit_counters as counter (scope, subject_hash, hits, resets_at)
      values (check_row.scope, check_row.subject_hash, 1,
        checked_at + make_interval(secs => check_row.window_seconds))
      on conflict (scope, subject_hash) do update set
        hits = case when counter.resets_at <= checked_at then 1
          else least(counter.hits + 1, check_row.max_requests + 1) end,
        resets_at = case when counter.resets_at <= checked_at then excluded.resets_at
          else counter.resets_at end
      returning hits, resets_at into current_hits, current_reset;

      if current_hits > check_row.max_requests then
        retry_after := greatest(coalesce(retry_after, 0), 1,
          ceil(extract(epoch from (current_reset - checked_at)))::integer);
      end if;
    end loop;
    if retry_after is not null then
      raise sqlstate 'P0429' using message = 'Rate limit reached';
    end if;
  exception when sqlstate 'P0429' then
    return jsonb_build_object('allowed', false, 'retry_after', retry_after);
  end;

  return jsonb_build_object('allowed', true, 'retry_after', 0);
end;
$$;

revoke all on function public.consume_rate_limits(jsonb) from public, anon, authenticated;
grant execute on function public.consume_rate_limits(jsonb) to service_role;
notify pgrst, 'reload schema';
