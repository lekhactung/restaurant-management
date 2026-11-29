begin;

-- The server authenticates admins and supplies only their authorized branch.
create or replace function public.admin_reports(p_branch_id text, p_start_date date, p_end_date date, p_page integer default 1)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
begin
  if p_start_date is null or p_end_date is null or p_start_date > p_end_date
    or p_page is null or p_page < 1 or p_page > 999999
    or (p_branch_id is not null and p_branch_id not in ('quan-7', 'binh-tan', 'tan-binh')) then
    raise exception 'Invalid report filters' using errcode = '22023';
  end if;
  return (
    with booking_rows as materialized (
      select b.date, b.guests, b.status from public.bookings b
      where b.date between p_start_date and p_end_date
        and (p_branch_id is null or b.branch_id = p_branch_id)
    ), daily as (
      select b.date, count(*) as total, sum(b.guests) as guests,
        count(*) filter (where b.status = 'pending') as pending,
        count(*) filter (where b.status = 'confirmed') as confirmed,
        count(*) filter (where b.status = 'declined') as declined
      from booking_rows b group by b.date
    ), feedback_rows as materialized (
      select f.id, f.ticket_number, f.branch_id, f.dining_at, f.customer_phone, f.staff_name, f.content, f.status, f.created_at
      from public.feedback_tickets f
      where f.created_at >= (p_start_date::timestamp at time zone 'Asia/Ho_Chi_Minh')
        and f.created_at < ((p_end_date + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh')
        and (p_branch_id is null or f.branch_id = p_branch_id)
    )
    select jsonb_build_object(
      'bookings', (select jsonb_build_object('total', count(*), 'guests', coalesce(sum(b.guests), 0),
        'pending', count(*) filter (where b.status = 'pending'),
        'confirmed', count(*) filter (where b.status = 'confirmed'),
        'declined', count(*) filter (where b.status = 'declined')) from booking_rows b),
      'days', (select coalesce(jsonb_agg(to_jsonb(d) order by d.date), '[]'::jsonb) from daily d),
      'feedback', (select jsonb_build_object('total', count(*),
        'new', count(*) filter (where f.status = 'new'),
        'in_progress', count(*) filter (where f.status = 'in_progress'),
        'resolved', count(*) filter (where f.status = 'resolved')) from feedback_rows f),
      'tickets', (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc, t.id desc), '[]'::jsonb)
        from (select * from feedback_rows order by created_at desc, id desc limit 25 offset ((p_page - 1) * 25)) t)
    )
  );
end;
$$;

revoke all on function public.admin_reports(text, date, date, integer) from public, anon, authenticated;
grant execute on function public.admin_reports(text, date, date, integer) to service_role;

notify pgrst, 'reload schema';
commit;
