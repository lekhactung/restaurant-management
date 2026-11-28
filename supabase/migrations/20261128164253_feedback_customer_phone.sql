begin;

alter table public.feedback_tickets
  add column if not exists customer_phone text not null default ''
    check (customer_phone = '' or customer_phone ~ '^\+?[0-9]{9,15}$');

notify pgrst, 'reload schema';
commit;
