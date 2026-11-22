begin;

do $$
begin
  assert (select bool_and(relrowsecurity) from pg_class where oid in ('public.bookings'::regclass, 'public.admin_sessions'::regclass, 'public.admins'::regclass)), 'RLS must be enabled';
  assert not has_table_privilege('anon', 'public.bookings', 'SELECT'), 'Anonymous booking access must be denied';
  assert not has_table_privilege('authenticated', 'public.admin_sessions', 'SELECT'), 'Session access must be server-only';
  assert not has_table_privilege('anon', 'public.admins', 'SELECT'), 'Admin accounts must be private';
  assert not has_table_privilege('authenticated', 'public.admins', 'SELECT'), 'Password hashes must be server-only';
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

do $$
declare account_id uuid; original_version uuid; changed_version uuid;
begin
  insert into public.admins (username, password_hash, branch_id)
  values (md5(gen_random_uuid()::text), 'scrypt$32768$8$3$' || repeat('0', 32) || '$' || repeat('0', 128), 'quan-7')
  returning id, auth_version into account_id, original_version;
  insert into public.admin_sessions (token_hash, admin_id, auth_version, expires_at)
  values (repeat('a', 64), account_id, original_version, 9999999999999);
  update public.admins set branch_id = 'binh-tan' where id = account_id;
  select auth_version into changed_version from public.admins where id = account_id;
  assert changed_version <> original_version, 'Changing branch must revoke old sessions';
  assert not exists (
    select 1 from public.admin_sessions s join public.admins a on a.id = s.admin_id
    where s.admin_id = account_id and s.auth_version = a.auth_version and a.is_active
  ), 'Stale session retained access';
  original_version := changed_version;
  update public.admins set is_active = false where id = account_id;
  select auth_version into changed_version from public.admins where id = account_id;
  assert changed_version <> original_version, 'Disabling an account must revoke sessions';
  original_version := changed_version;
  update public.admins set password_hash = 'scrypt$32768$8$3$' || repeat('1', 32) || '$' || repeat('1', 128) where id = account_id;
  select auth_version into changed_version from public.admins where id = account_id;
  assert changed_version <> original_version, 'Changing password must revoke sessions';
end;
$$;

rollback;
