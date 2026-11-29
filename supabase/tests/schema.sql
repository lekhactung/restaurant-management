begin;

do $$
begin
  assert (select bool_and(relrowsecurity) from pg_class where oid in ('public.bookings'::regclass, 'public.admin_sessions'::regclass, 'public.admins'::regclass)), 'RLS must be enabled';
  assert not has_table_privilege('anon', 'public.bookings', 'SELECT'), 'Anonymous booking access must be denied';
  assert not has_table_privilege('authenticated', 'public.admin_sessions', 'SELECT'), 'Session access must be server-only';
  assert not has_table_privilege('anon', 'public.admins', 'SELECT'), 'Admin accounts must be private';
  assert not has_table_privilege('authenticated', 'public.admins', 'SELECT'), 'Password hashes must be server-only';
  assert not has_function_privilege('anon', 'public.booking_dashboard(text,text,date)', 'EXECUTE'), 'Dashboard must be server-only';
  assert not has_function_privilege('authenticated', 'public.booking_dashboard(text,text,date)', 'EXECUTE'), 'Daily dashboard must be server-only';
  assert not has_function_privilege('anon', 'public.admin_booking_dashboard(text,text,date,text)', 'EXECUTE'), 'Combined admin dashboard must be server-only';
  assert not has_function_privilege('authenticated', 'public.admin_booking_dashboard(text,text,date,text)', 'EXECUTE'), 'Combined dashboard cannot be called by public clients';
  assert (select relrowsecurity from pg_class where oid = 'public.branch_booking_hours'::regclass), 'Booking hours must enable RLS';
  assert not has_table_privilege('anon', 'public.branch_booking_hours', 'SELECT'), 'Booking hours must be read through the server';
  assert not has_table_privilege('authenticated', 'public.branch_booking_hours', 'UPDATE'), 'Clients cannot edit booking hours directly';
  assert (select relrowsecurity from pg_class where oid = 'public.feedback_tickets'::regclass), 'Feedback must enable RLS';
  assert not has_table_privilege('anon', 'public.feedback_tickets', 'SELECT'), 'Anonymous users cannot read feedback directly';
  assert not has_table_privilege('authenticated', 'public.feedback_tickets', 'INSERT'), 'Feedback creation must go through server validation';
  assert not has_table_privilege('service_role', 'public.feedback_tickets', 'DELETE'), 'Feedback must not be deleted by the application';
  assert has_column_privilege('service_role', 'public.feedback_tickets', 'status', 'UPDATE'), 'Server must be able to update feedback status';
  assert not has_column_privilege('service_role', 'public.feedback_tickets', 'content', 'UPDATE'), 'Customer feedback content must remain unchanged';
  assert not has_column_privilege('service_role', 'public.feedback_tickets', 'customer_phone', 'UPDATE'), 'Customer feedback phone must remain unchanged';
end;
$$;

set local role service_role;
do $$
begin
  assert (select count(*) from public.branch_booking_hours) = 21, 'All three branches need seven daily cutoffs';
  assert (select count(*) from public.branch_booking_hours where weekday in (0, 5, 6) and last_booking_time = '18:00') = 9, 'Friday through Sunday must default to 18:00';
  assert (select count(*) from public.branch_booking_hours where weekday between 1 and 4 and last_booking_time = '20:30') = 12, 'Other days must retain their final booking slot';
  begin
    update public.branch_booking_hours set last_booking_time = '18:15' where branch_id = 'quan-7';
    raise exception 'Half-hour cutoff constraint was not enforced';
  exception when check_violation then null;
  end;
  begin
    update public.branch_booking_hours set last_booking_time = '21:00' where branch_id = 'quan-7';
    raise exception 'Closing-hour cutoff constraint was not enforced';
  exception when check_violation then null;
  end;
  begin
    insert into public.branch_booking_hours values ('quan-7', 7, '18:00');
    raise exception 'Weekday constraint was not enforced';
  exception when check_violation then null;
  end;
  update public.branch_booking_hours set last_booking_time = '17:30' where branch_id = 'quan-7' and weekday = 5;
  assert (select last_booking_time from public.branch_booking_hours where branch_id = 'quan-7' and weekday = 5) = '17:30', 'Server must be able to update a cutoff';
  assert (select last_booking_time from public.branch_booking_hours where branch_id = 'binh-tan' and weekday = 5) = '18:00', 'Changing one branch must preserve the other';
end;
$$;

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
  assert (select source = 'website' and email_status = 'pending' from public.bookings where id = '00000000-0000-4000-8000-000000000001'), 'Booking source and mail defaults are incorrect';
  dashboard := public.booking_dashboard('quan-7', null);
  assert (dashboard #>> '{counts,pending}')::integer = 1002, 'Counts must include every request';
  assert jsonb_array_length(dashboard -> 'bookings') = 1002, 'Dashboard must not truncate at 1000 rows';
  assert not exists (select 1 from jsonb_array_elements(dashboard -> 'bookings') b where b ->> 'branch_id' <> 'quan-7'), 'Branch data leaked';
  assert (dashboard -> 'bookings' -> 0) ?& array['source', 'email_status'], 'Dashboard must include source and email status';
  assert jsonb_array_length(public.booking_dashboard('quan-7', 'confirmed') -> 'bookings') = 0, 'Status filter was ignored';
  assert jsonb_array_length(public.booking_dashboard('binh-tan', null) -> 'bookings') = 1, 'Other branch records are missing';
  assert jsonb_array_length(public.booking_dashboard(null, null) -> 'bookings') = 1003, 'Master dashboard must include both branches';
  assert (public.booking_dashboard(null, null) #>> '{counts,pending}')::integer = 1003, 'Master totals must include both branches';
  begin
    insert into public.bookings (id, branch_id, name, phone, date, time, guests)
    values (gen_random_uuid(), 'quan-7', 'Invalid Guest Count', '0909000000', current_date + 1, '18:00', 21);
    raise exception 'Guest constraint was not enforced';
  exception when check_violation then null;
  end;
  begin
    update public.bookings set source = 'unknown';
    raise exception 'Source constraint was not enforced';
  exception when check_violation then null;
  end;
  begin
    update public.bookings set email_status = 'unknown';
    raise exception 'Email status constraint was not enforced';
  exception when check_violation then null;
  end;
  update public.bookings set source = 'zalo', email_status = 'sent'
  where id = '00000000-0000-4000-8000-000000000001';
  assert (select source = 'zalo' and email_status = 'sent' from public.bookings where id = '00000000-0000-4000-8000-000000000001'), 'Server must be able to save source and email status';
end;
$$;

do $$
declare dashboard jsonb;
begin
  insert into public.bookings (id, branch_id, name, phone, date, time, guests, status) values
    (gen_random_uuid(), 'quan-7', 'Later Pending', '0909000000', current_date + 2, '19:00', 2, 'pending'),
    (gen_random_uuid(), 'quan-7', 'Earlier Confirmed', '0909000000', current_date + 2, '17:00', 4, 'confirmed'),
    (gen_random_uuid(), 'quan-7', 'Middle Declined', '0909000000', current_date + 2, '18:00', 3, 'declined'),
    (gen_random_uuid(), 'binh-tan', 'Other Branch', '0909000000', current_date + 2, '16:00', 2, 'pending');

  dashboard := public.booking_dashboard('quan-7', null, current_date + 2);
  assert dashboard -> 'counts' = '{"pending":1,"confirmed":1,"declined":1}'::jsonb, 'Counts must be scoped to the selected date and branch';
  assert jsonb_array_length(dashboard -> 'bookings') = 3, 'Daily list must exclude other dates and branches';
  assert dashboard #>> '{bookings,0,time}' = '17:00' and dashboard #>> '{bookings,2,time}' = '19:00', 'Daily bookings must be ordered by arrival time';
  assert not exists (select 1 from jsonb_array_elements(dashboard -> 'bookings') b where (b ->> 'date')::date <> current_date + 2 or b ->> 'branch_id' <> 'quan-7'), 'Daily records leaked another date or branch';

  dashboard := public.booking_dashboard('quan-7', 'confirmed', current_date + 2);
  assert jsonb_array_length(dashboard -> 'bookings') = 1 and dashboard #>> '{bookings,0,status}' = 'confirmed', 'Date and status filters must work together';
  assert dashboard -> 'counts' = '{"pending":1,"confirmed":1,"declined":1}'::jsonb, 'Status filters must retain all daily status counts';
  assert jsonb_array_length(public.booking_dashboard(null, null, current_date + 2) -> 'bookings') = 4, 'Master daily view must include both branches';

  dashboard := public.booking_dashboard('quan-7', null, current_date + 3);
  assert dashboard -> 'bookings' = '[]'::jsonb and dashboard -> 'counts' = '{"pending":0,"confirmed":0,"declined":0}'::jsonb, 'Empty dates must return an empty list and zero counts';
  assert jsonb_array_length(public.booking_dashboard('quan-7', null, current_date + 1) -> 'bookings') = 1002, 'Daily results must not truncate at 1000 rows';
  assert jsonb_array_length(public.booking_dashboard('quan-7', null, null) -> 'bookings') = 1005, 'All dates must retain every branch booking';
end;
$$;

do $$
declare account_id uuid; original_version uuid; changed_version uuid;
begin
  insert into public.admins (username, password_hash, branch_id)
  values ('gm', 'scrypt$32768$8$3$' || repeat('0', 32) || '$' || repeat('0', 128), 'quan-7')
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
  assert (select not is_master from public.admins where id = account_id), 'Existing branch admins must not gain master access';
  original_version := changed_version;
  update public.admins set is_master = true where id = account_id;
  select auth_version into changed_version from public.admins where id = account_id;
  assert changed_version <> original_version, 'Granting master access must revoke sessions';
  original_version := changed_version;
  update public.admins set is_master = false where id = account_id;
  select auth_version into changed_version from public.admins where id = account_id;
  assert changed_version <> original_version, 'Revoking master access must revoke sessions';
end;
$$;

do $$
declare new_booking uuid := gen_random_uuid(); new_admin uuid;
begin
  insert into public.bookings (id, branch_id, name, phone, date, time, guests, source)
  values (new_booking, 'tan-binh', 'Tân Bình Test', '0900000000', current_date + 1, '18:00', 2, 'zalo');
  assert (select branch_id from public.bookings where id = new_booking) = 'tan-binh', 'Tân Bình bookings must be accepted';
  assert exists (select 1 from jsonb_array_elements(public.booking_dashboard(null, null) -> 'bookings') b where b ->> 'id' = new_booking::text), 'Master dashboard must include Tân Bình';
  assert jsonb_array_length(public.booking_dashboard('tan-binh', null) -> 'bookings') = 1, 'Tân Bình dashboard must remain branch-scoped';
  insert into public.admins (username, password_hash, branch_id)
  values (md5(gen_random_uuid()::text), 'scrypt$32768$8$3$' || repeat('0', 32) || '$' || repeat('0', 128), 'tan-binh')
  returning id into new_admin;
  assert (select not is_master and branch_id = 'tan-binh' from public.admins where id = new_admin), 'A Tân Bình admin must retain branch-only access';
  begin
    update public.bookings set branch_id = 'unknown' where id = new_booking;
    raise exception 'Unknown branch constraint was not enforced';
  exception when check_violation then null;
  end;
end;
$$;

do $$
declare first_id uuid := gen_random_uuid(); second_id uuid := gen_random_uuid(); first_number bigint; second_number bigint;
begin
  insert into public.feedback_tickets (id, branch_id, dining_at, content)
  values (first_id, 'quan-7', now() - interval '1 day', 'Feedback test') returning ticket_number into first_number;
  insert into public.feedback_tickets (id, branch_id, dining_at, customer_phone, staff_name, content)
  values (second_id, 'tan-binh', now() - interval '1 day', '+84909000000', 'Staff test', 'Second feedback') returning ticket_number into second_number;
  assert first_number <> second_number, 'Ticket numbers must be unique across branches';
  assert (select status = 'new' and staff_name = '' and customer_phone = '' from public.feedback_tickets where id = first_id), 'New feedback needs default status and optional staff and phone';
  assert (select customer_phone = '+84909000000' from public.feedback_tickets where id = second_id), 'Feedback must preserve the customer phone';
  insert into public.feedback_tickets (id, branch_id, dining_at, content)
  values (first_id, 'quan-7', now() - interval '1 day', 'Replacement') on conflict (id) do nothing;
  assert (select content = 'Feedback test' and ticket_number = first_number from public.feedback_tickets where id = first_id), 'Retry must preserve the original ticket';
  update public.feedback_tickets set status = 'resolved' where id = first_id and branch_id = 'tan-binh';
  assert (select status = 'new' from public.feedback_tickets where id = first_id), 'Branch filter must prevent cross-branch updates';
  update public.feedback_tickets set status = 'in_progress' where id = first_id and branch_id = 'quan-7' and status = 'new';
  update public.feedback_tickets set status = 'resolved' where id = first_id and status = 'new';
  assert (select status = 'in_progress' from public.feedback_tickets where id = first_id), 'Stale status must not overwrite an update';
  update public.feedback_tickets set status = 'resolved' where id = first_id and status = 'in_progress';
  assert (select status = 'resolved' from public.feedback_tickets where id = first_id), 'Server must be able to resolve a ticket';
  begin
    update public.feedback_tickets set status = 'unknown' where id = first_id;
    raise exception 'Feedback status constraint was not enforced';
  exception when check_violation then null;
  end;
  begin
    update public.feedback_tickets set content = 'Edited' where id = first_id;
    raise exception 'Feedback content update permission was not enforced';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.feedback_tickets set customer_phone = '0909000001' where id = second_id;
    raise exception 'Feedback phone update permission was not enforced';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.feedback_tickets (id, branch_id, dining_at, content, customer_phone)
    values (gen_random_uuid(), 'quan-7', now(), 'Invalid phone', 'not-a-phone');
    raise exception 'Feedback phone constraint was not enforced';
  exception when check_violation then null;
  end;
  begin
    insert into public.feedback_tickets (id, branch_id, dining_at, content) values (gen_random_uuid(), 'quan-7', now() + interval '1 day', 'Future dining');
    raise exception 'Future dining constraint was not enforced';
  exception when check_violation then null;
  end;
  begin
    insert into public.feedback_tickets (id, branch_id, dining_at, content) values (gen_random_uuid(), 'quan-7', now(), '   ');
    raise exception 'Empty feedback constraint was not enforced';
  exception when check_violation then null;
  end;
  begin
    insert into public.feedback_tickets (id, branch_id, dining_at, content) values (gen_random_uuid(), 'unknown', now(), 'Unknown branch');
    raise exception 'Feedback branch constraint was not enforced';
  exception when check_violation then null;
  end;
end;
$$;

do $$
declare dashboard jsonb; day_count record;
begin
  dashboard := public.admin_booking_dashboard('quan-7', 'confirmed', current_date + 1, 'quan-7');
  assert dashboard - 'day_counts' - 'hours' = public.booking_dashboard('quan-7', 'confirmed', current_date + 1), 'Combined response must preserve existing daily bookings and counts';
  assert (select count(*) from jsonb_object_keys(dashboard -> 'day_counts')) = 7, 'Calendar must include all seven days including empty days';
  for day_count in select key::date as date, value::bigint as total from jsonb_each_text(dashboard -> 'day_counts') loop
    assert day_count.total = (select count(*) from public.bookings where branch_id = 'quan-7' and date = day_count.date), 'Calendar totals must be exact and ignore the status filter';
  end loop;
  assert (dashboard -> 'day_counts' ->> (current_date + 1)::text)::bigint > 1000, 'Weekly totals must not be truncated by the Data API row limit';
  assert jsonb_array_length(dashboard -> 'hours') = 7, 'Branch admins need only their seven daily hours';
  assert not exists (select 1 from jsonb_array_elements(dashboard -> 'hours') h where h ->> 'branch_id' <> 'quan-7'), 'Hours leaked another branch';
  dashboard := public.admin_booking_dashboard(null, null, current_date + 1, null);
  assert jsonb_array_length(dashboard -> 'hours') = 21, 'Master admin must retain all branch hours';
  assert (dashboard -> 'day_counts' ->> (current_date + 1)::text)::bigint = (select count(*) from public.bookings where date = current_date + 1), 'Master weekly totals must include every branch';
  dashboard := public.admin_booking_dashboard('tan-binh', null, '2027-01-03', null);
  assert dashboard -> 'day_counts' ? '2026-12-28' and dashboard -> 'day_counts' ? '2027-01-03' and not (dashboard -> 'day_counts' ? '2027-01-04'), 'Week must run Monday to Sunday across a year boundary';
  assert jsonb_array_length(dashboard -> 'hours') = 21, 'Filtering master bookings must not restrict creation at other branches';
end;
$$;

reset role;
do $$
begin
  assert (select relrowsecurity from pg_class where oid = 'public.promotions'::regclass), 'Promotions must enable RLS';
  assert not has_table_privilege('anon', 'public.promotions', 'SELECT'), 'Hidden content must not be directly readable';
  assert not has_table_privilege('authenticated', 'public.promotions', 'INSERT'), 'Offer creation must go through server authorization';
  assert not has_table_privilege('service_role', 'public.promotions', 'DELETE'), 'Offers should be hidden instead of deleted';
  assert not has_column_privilege('service_role', 'public.promotions', 'id', 'UPDATE'), 'Offer identifiers must remain immutable';
  assert (select public and file_size_limit = 3145728 and allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'] from storage.buckets where id = 'promotion-banners'), 'Banner bucket must enforce file limits';
end;
$$;
set local role service_role;
do $$
declare
  offer_id uuid := gen_random_uuid();
begin
  insert into public.promotions (id, branch_id, branch_ids, title, description, banner_path)
  values (offer_id, 'quan-7', array['quan-7'], 'Offer test', 'One line', offer_id::text || '/' || gen_random_uuid()::text || '.webp');
  assert (select not is_visible from public.promotions where id = offer_id), 'Offers must default to hidden';
  update public.promotions set is_visible = true where id = offer_id and branch_ids = array['tan-binh'];
  assert (select not is_visible from public.promotions where id = offer_id), 'Branch-scoped writes must not change another branch';
  update public.promotions set is_visible = true, branch_id = null, branch_ids = array['quan-7', 'tan-binh'], revision = gen_random_uuid() where id = offer_id;
  assert (select is_visible and branch_ids @> array['tan-binh'] and not branch_ids @> array['binh-tan'] from public.promotions where id = offer_id), 'Shared offers must retain exactly the selected branches';
  update public.promotions set description = E'🎉 Two\n\n✔ lines', description_en = E'English\n\nDescription', description_zh_tw = E'中文\n\n說明' where id = offer_id;
  assert (select description = E'🎉 Two\n\n✔ lines' and description_en = E'English\n\nDescription' and description_zh_tw = E'中文\n\n說明' from public.promotions where id = offer_id), 'Descriptions must retain emoji and blank lines';
  update public.promotions set description = repeat('word' || chr(160), 4999) || 'word', description_en = repeat('word ', 4999) || 'word', description_zh_tw = repeat('字 ', 4999) || '字' where id = offer_id;
  begin
    update public.promotions set description = repeat('word ', 5001) where id = offer_id;
    raise exception 'Descriptions over 5,000 words must be rejected';
  exception when check_violation then null;
  end;
  begin
    update public.promotions set description_en = repeat('word ', 5001) where id = offer_id;
    raise exception 'English descriptions over 5,000 words must be rejected';
  exception when check_violation then null;
  end;
  begin
    update public.promotions set description_zh_tw = repeat('字 ', 5001) where id = offer_id;
    raise exception 'Chinese descriptions over 5,000 words must be rejected';
  exception when check_violation then null;
  end;
  begin
    update public.promotions set branch_ids = array[]::text[] where id = offer_id;
    raise exception 'Empty branch selections must be rejected';
  exception when check_violation then null;
  end;
  begin
    update public.promotions set branch_ids = array['unknown'] where id = offer_id;
    raise exception 'Invalid branch selections must be rejected';
  exception when check_violation then null;
  end;
  begin
    update public.promotions set branch_ids = array['quan-7', null] where id = offer_id;
    raise exception 'Null branches must be rejected';
  exception when check_violation then null;
  end;
  begin
    update public.promotions set title = '   ' where id = offer_id;
    raise exception 'Empty titles must be rejected';
  exception when check_violation then null;
  end;
  begin
    update public.promotions set banner_path = 'https://other.example/banner.svg' where id = offer_id;
    raise exception 'External banner paths must be rejected';
  exception when check_violation then null;
  end;
end;
$$;

reset role;
do $$
begin
  assert not has_function_privilege('anon', 'public.admin_reports(text,date,date,integer)', 'EXECUTE'), 'Reports must not be public';
  assert not has_function_privilege('authenticated', 'public.admin_reports(text,date,date,integer)', 'EXECUTE'), 'Reports require server authorization';
  assert not (select prosecdef from pg_proc where oid = 'public.admin_reports(text,date,date,integer)'::regprocedure), 'Reports must use invoker security';
end;
$$;
set local role service_role;

insert into public.feedback_tickets (id, branch_id, dining_at, content, created_at)
select md5('report-feedback-' || i)::uuid, 'quan-7', '2026-01-01T10:00:00+07:00', 'Report feedback ' || i, '2026-01-01T12:00:00+07:00'
from generate_series(1, 1001) i;
insert into public.feedback_tickets (id, branch_id, dining_at, content, status, created_at)
select gen_random_uuid(), branch, received - interval '1 hour', content, status, received
from (values
  ('quan-7', '2026-01-01T00:00:00+07:00'::timestamptz, 'Start boundary', 'in_progress'),
  ('quan-7', '2026-01-02T23:59:59.999999+07:00'::timestamptz, 'End boundary', 'resolved'),
  ('quan-7', '2025-12-31T23:59:59.999999+07:00'::timestamptz, 'Before range', 'new'),
  ('quan-7', '2026-01-03T00:00:00+07:00'::timestamptz, 'After range', 'new'),
  ('binh-tan', '2026-01-01T12:00:00+07:00'::timestamptz, 'Other branch in range', 'new')
) f(branch, received, content, status);

do $$
declare report jsonb; all_ids uuid[] := '{}'; ticket jsonb; page_number integer;
begin
  report := public.admin_reports('quan-7', '2026-01-01', '2026-01-02', 1);
  assert (report -> 'feedback' ->> 'total')::integer = 1003, 'Feedback count must include both Vietnam boundaries without truncation';
  assert (report -> 'feedback' ->> 'new')::integer = 1001 and (report -> 'feedback' ->> 'resolved')::integer = 1 and (report -> 'feedback' ->> 'in_progress')::integer = 1, 'Feedback status counts must be exact';
  assert report -> 'tickets' -> 0 ->> 'content' = 'End boundary', 'Feedback must be newest first';
  for page_number in 1..41 loop
    report := public.admin_reports('quan-7', '2026-01-01', '2026-01-02', page_number);
    for ticket in select * from jsonb_array_elements(report -> 'tickets') loop
      assert ticket ->> 'branch_id' = 'quan-7', 'Report must not leak another branch';
      assert not ((ticket ->> 'id')::uuid = any(all_ids)), 'Pagination must never repeat a ticket';
      all_ids := array_append(all_ids, (ticket ->> 'id')::uuid);
    end loop;
  end loop;
  assert cardinality(all_ids) = 1003, 'Every feedback must be reachable through pagination';
  report := public.admin_reports(null, '2026-01-01', '2026-01-02');
  assert (report -> 'feedback' ->> 'total')::integer = 1004, 'Master report must include all branches';
  report := public.admin_reports('quan-7', current_date + 1, current_date + 1);
  assert (report -> 'bookings' ->> 'total')::bigint = (select count(*) from public.bookings where branch_id = 'quan-7' and date = current_date + 1), 'Booking count must match arrival date';
  assert (report -> 'bookings' ->> 'guests')::bigint = (select sum(guests) from public.bookings where branch_id = 'quan-7' and date = current_date + 1), 'Guest totals must be exact';
  assert (report -> 'bookings' ->> 'confirmed')::bigint = (select count(*) from public.bookings where branch_id = 'quan-7' and date = current_date + 1 and status = 'confirmed'), 'Booking status totals must be exact';
  assert report -> 'days' -> 0 ->> 'date' = (current_date + 1)::text, 'Daily breakdown must use arrival date';
  report := public.admin_reports('tan-binh', '2000-01-01', '2000-01-01');
  assert (report -> 'bookings' ->> 'total')::integer = 0 and (report -> 'bookings' ->> 'guests')::integer = 0 and report -> 'days' = '[]'::jsonb and report -> 'tickets' = '[]'::jsonb, 'Empty report must contain zero totals and empty lists';
  begin
    perform public.admin_reports(null, '2026-01-02', '2026-01-01');
    raise exception 'Reversed report dates were accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.admin_reports('unknown', '2026-01-01', '2026-01-02');
    raise exception 'Unknown report branch was accepted';
  exception when invalid_parameter_value then null;
  end;
end;
$$;

rollback;
