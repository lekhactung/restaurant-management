begin;

-- The server validates the live admin session and supplies authorized branches.
-- Return daily bookings, all seven calendar totals and form hours in one request.
create or replace function public.admin_booking_dashboard(
  p_branch_id text,
  p_status text default null,
  p_date date default null,
  p_hours_branch_id text default null
)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with week_start as (
    select p_date - (extract(isodow from p_date)::integer - 1) as date
  ), day_totals as (
    select b.date, count(*) as total
    from public.bookings b, week_start w
    where b.date between w.date and w.date + 6
      and (p_branch_id is null or b.branch_id = p_branch_id)
    group by b.date
  )
  select public.booking_dashboard(p_branch_id, p_status, p_date) || jsonb_build_object(
    'day_counts', (
      select coalesce(jsonb_object_agg(to_char(w.date + d.day_offset, 'YYYY-MM-DD'), coalesce(t.total, 0)), '{}'::jsonb)
      from week_start w cross join generate_series(0, 6) d(day_offset)
      left join day_totals t on t.date = w.date + d.day_offset
      where w.date is not null
    ),
    'hours', (
      select coalesce(jsonb_agg(to_jsonb(h) order by h.branch_id, h.weekday), '[]'::jsonb)
      from public.branch_booking_hours h
      where p_hours_branch_id is null or h.branch_id = p_hours_branch_id
    )
  );
$$;

revoke all on function public.admin_booking_dashboard(text, text, date, text) from public, anon, authenticated;
grant execute on function public.admin_booking_dashboard(text, text, date, text) to service_role;

notify pgrst, 'reload schema';
commit;
