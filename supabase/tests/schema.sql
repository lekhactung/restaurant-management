begin;

do $$
begin
  assert (select bool_and(relrowsecurity) from pg_class where oid in ('public.bookings'::regclass, 'public.admin_sessions'::regclass)), 'RLS must be enabled';
  assert not has_table_privilege('anon', 'public.bookings', 'SELECT'), 'Anonymous booking access must be denied';
  assert not has_table_privilege('authenticated', 'public.admin_sessions', 'SELECT'), 'Session access must be server-only';
  assert not has_function_privilege('anon', 'public.booking_dashboard(text,text)', 'EXECUTE'), 'Dashboard must be server-only';
end;
$$;

set local role service_role;
insert into public.bookings (id, branch_id, name, phone, date, time, guests, created_at) values
  ('00000000-0000-4000-8000-000000000001', 'quan-7', 'Original Customer', '0909000000', current_date + 1, '18:00', 2, 1),
  ('00000000-0000-4000-8000-000000000002', 'binh-tan', 'Other Branch', '0909000000', current_date + 1, '18:00', 2, 2);
insert into public.bookings (id, branch_id, name, phone, date, time, guests, created_at)
select md5('booking-' || i)::uuid, 'quan-7', 'Test Customer', '0909000000', current_date + 1, '18:00', 2, 1000 + i
from generate_series(1, 1001) i;

-- A retry cannot overwrite the customer or branch of an existing request.
insert into public.bookings (id, branch_id, name, phone, date, time, guests)
values ('00000000-0000-4000-8000-000000000001', 'binh-tan', 'Replacement', '0909000000', current_date + 1, '18:00', 2)
on conflict (id) do nothing;

-- The application's branch/status filters must make a cross-branch update a no-op.
update public.bookings set status = 'confirmed'
where id = '00000000-0000-4000-8000-000000000001' and branch_id = 'binh-tan' and status = 'pending';

do $$
declare dashboard jsonb;
begin
  assert (select name = 'Original Customer' and status = 'pending' from public.bookings where id = '00000000-0000-4000-8000-000000000001'), 'Retry or cross-branch update changed a booking';
  dashboard := public.booking_dashboard('quan-7', null);
  assert (dashboard #>> '{counts,pending}')::integer = 1002, 'Counts must include every request';
  assert jsonb_array_length(dashboard -> 'bookings') = 1002, 'Dashboard must not truncate at 1000 rows';
  assert not exists (select 1 from jsonb_array_elements(dashboard -> 'bookings') b where b ->> 'branch_id' <> 'quan-7'), 'Branch data leaked';
  assert jsonb_array_length(public.booking_dashboard('quan-7', 'confirmed') -> 'bookings') = 0, 'Status filter was ignored';
  assert jsonb_array_length(public.booking_dashboard('binh-tan', null) -> 'bookings') = 1, 'Other branch records are missing';
  begin
    insert into public.bookings (id, branch_id, name, phone, date, time, guests)
    values (gen_random_uuid(), 'quan-7', 'Invalid Guest Count', '0909000000', current_date + 1, '18:00', 21);
    raise exception 'Guest constraint was not enforced';
  exception when check_violation then null;
  end;
end;
$$;

rollback;
