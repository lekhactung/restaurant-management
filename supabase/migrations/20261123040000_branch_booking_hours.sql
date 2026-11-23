begin;

create table if not exists public.branch_booking_hours (
  branch_id text not null check (branch_id in ('quan-7', 'binh-tan')),
  weekday smallint not null check (weekday between 0 and 6),
  last_booking_time text not null check (
    last_booking_time ~ '^([01][0-9]|2[0-3]):(00|30)$'
    and last_booking_time between '10:00' and '20:30'
  ),
  primary key (branch_id, weekday)
);

insert into public.branch_booking_hours (branch_id, weekday, last_booking_time)
select branch_id, weekday, case when weekday in (0, 5, 6) then '18:00' else '20:30' end
from (values ('quan-7'), ('binh-tan')) branches(branch_id)
cross join generate_series(0, 6) days(weekday)
on conflict (branch_id, weekday) do nothing;

alter table public.branch_booking_hours enable row level security;
revoke all on public.branch_booking_hours from public, anon, authenticated;
grant select, insert, update on public.branch_booking_hours to service_role;

notify pgrst, 'reload schema';
commit;
