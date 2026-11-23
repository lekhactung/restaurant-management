begin;

create index if not exists bookings_by_branch_date
  on public.bookings (branch_id, date, time);

-- Replace the old signature so PostgREST can resolve calls with optional filters.
drop function if exists public.booking_dashboard(text, text);

create or replace function public.booking_dashboard(p_branch_id text, p_status text default null, p_date date default null)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'counts', (
      select jsonb_build_object(
        'pending', count(*) filter (where status = 'pending'),
        'confirmed', count(*) filter (where status = 'confirmed'),
        'declined', count(*) filter (where status = 'declined')
      )
      from public.bookings
      where branch_id = p_branch_id and (p_date is null or date = p_date)
    ),
    'bookings', (
      select coalesce(jsonb_agg(to_jsonb(b) order by
        case when p_date is not null then b.time end,
        (b.status = 'pending') desc, b.created_at desc
      ), '[]'::jsonb)
      from public.bookings b
      where b.branch_id = p_branch_id
        and (p_date is null or b.date = p_date)
        and (p_status is null or b.status = p_status)
    )
  );
$$;

revoke all on function public.booking_dashboard(text, text, date) from public, anon, authenticated;
grant execute on function public.booking_dashboard(text, text, date) to service_role;

notify pgrst, 'reload schema';
commit;
