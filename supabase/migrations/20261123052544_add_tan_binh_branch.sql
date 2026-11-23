begin;

alter table public.bookings drop constraint if exists bookings_branch_id_check;
alter table public.bookings add constraint bookings_branch_id_check
  check (branch_id in ('quan-7', 'binh-tan', 'tan-binh'));

alter table public.admins drop constraint if exists admins_branch_id_check;
alter table public.admins add constraint admins_branch_id_check
  check (branch_id in ('quan-7', 'binh-tan', 'tan-binh'));

alter table public.branch_booking_hours drop constraint if exists branch_booking_hours_branch_id_check;
alter table public.branch_booking_hours add constraint branch_booking_hours_branch_id_check
  check (branch_id in ('quan-7', 'binh-tan', 'tan-binh'));

insert into public.branch_booking_hours (branch_id, weekday, last_booking_time)
select 'tan-binh', weekday, case when weekday in (0, 5, 6) then '18:00' else '20:30' end
from generate_series(0, 6) days(weekday)
on conflict (branch_id, weekday) do nothing;

notify pgrst, 'reload schema';
commit;
