-- Only for a disposable database. All counters created here are rolled back.
begin;

do $$
begin
  assert (select relrowsecurity from pg_class where oid = 'public.rate_limit_counters'::regclass), 'Counters require RLS';
  assert not has_table_privilege('anon', 'public.rate_limit_counters', 'SELECT'), 'IPs and counters must not be exposed';
  assert not has_table_privilege('authenticated', 'public.rate_limit_counters', 'INSERT'), 'Clients cannot create their own budgets';
  assert not has_table_privilege('service_role', 'public.rate_limit_counters', 'DELETE'), 'Cleanup requires an owner/maintenance job';
  assert not has_function_privilege('anon', 'public.consume_rate_limits(jsonb)', 'EXECUTE'), 'Anonymous callers cannot consume a counter';
  assert not has_function_privilege('authenticated', 'public.consume_rate_limits(jsonb)', 'EXECUTE'), 'Signed-in public callers cannot choose limits';
  assert not (select prosecdef from pg_proc where oid = 'public.consume_rate_limits(jsonb)'::regprocedure), 'Rate limits use invoker security';
end;
$$;

set local role service_role;
do $$
declare
  checks jsonb := jsonb_build_array(jsonb_build_object('scope', 'test_ip', 'subject_hash', repeat('a', 64), 'max_requests', 3, 'window_seconds', 60));
  decision jsonb;
  initial_reset timestamptz;
  invalid jsonb;
begin
  for i in 1..3 loop
    decision := public.consume_rate_limits(checks);
    assert (decision ->> 'allowed')::boolean and (decision ->> 'retry_after')::integer = 0, 'Budget must admit exactly the configured count';
  end loop;
  select resets_at into initial_reset from public.rate_limit_counters where scope = 'test_ip';
  for i in 1..5 loop
    decision := public.consume_rate_limits(checks);
    assert not (decision ->> 'allowed')::boolean, 'Exhausted budgets must deny';
    assert (decision ->> 'retry_after')::integer between 1 and 60, 'Denial must include a bounded retry delay';
  end loop;
  assert (select hits = 3 and resets_at = initial_reset from public.rate_limit_counters where scope = 'test_ip'), 'Denied requests must not extend windows or grow counters';
  assert (public.consume_rate_limits(replace(checks::text, repeat('a', 64), repeat('b', 64))::jsonb) ->> 'allowed')::boolean, 'Other visitors keep independent budgets';
  assert (public.consume_rate_limits(replace(checks::text, 'test_ip', 'test_other')::jsonb) ->> 'allowed')::boolean, 'Actions keep independent budgets';

  update public.rate_limit_counters set resets_at = clock_timestamp() - interval '1 second' where scope = 'test_ip' and subject_hash = repeat('a', 64);
  assert (public.consume_rate_limits(checks) ->> 'allowed')::boolean, 'Expired budgets must reopen';
  assert (select hits = 1 and resets_at > clock_timestamp() from public.rate_limit_counters where scope = 'test_ip' and subject_hash = repeat('a', 64)), 'Reopening replaces the old window';

  perform public.consume_rate_limits('[{"scope":"z_shared","subject_hash":"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc","max_requests":1,"window_seconds":60}]');
  decision := public.consume_rate_limits('[{"scope":"a_visitor","subject_hash":"dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd","max_requests":3,"window_seconds":60},{"scope":"z_shared","subject_hash":"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc","max_requests":1,"window_seconds":60}]');
  assert not (decision ->> 'allowed')::boolean, 'A shared budget must deny across distinct visitor budgets';
  assert not exists (select 1 from public.rate_limit_counters where scope = 'a_visitor'), 'Denial rolls back every earlier budget, including new rows';
  assert (select hits = 1 from public.rate_limit_counters where scope = 'z_shared'), 'Denied multi-budget calls cannot consume another budget';

  for invalid in select value from jsonb_array_elements(jsonb_build_array(
    'null'::jsonb, '{}'::jsonb, '[]'::jsonb,
    '[{"scope":"invalid"}]'::jsonb,
    replace(checks::text, '"max_requests": 3', '"max_requests": 0')::jsonb,
    replace(checks::text, '"window_seconds": 60', '"window_seconds": 86401')::jsonb,
    replace(checks::text, repeat('a', 64), 'raw-ip')::jsonb,
    checks || checks
  )) loop
    begin
      perform public.consume_rate_limits(invalid);
      raise exception 'Invalid checks were accepted: %', invalid;
    exception when invalid_parameter_value then null;
    end;
  end loop;
end;
$$;

reset role;
set local role anon;
do $$
begin
  begin
    perform public.consume_rate_limits('[]');
    raise exception 'Anonymous RPC access was allowed';
  exception when insufficient_privilege then null;
  end;
end;
$$;

rollback;
