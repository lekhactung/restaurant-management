begin;

alter table public.bookings
  add column if not exists source text not null default 'website'
    check (source in ('website', 'facebook', 'zalo', 'phone', 'other')),
  add column if not exists email_status text not null default 'pending'
    check (email_status in ('pending', 'sent', 'failed'));

notify pgrst, 'reload schema';
commit;
