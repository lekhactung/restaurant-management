begin;

create table if not exists public.feedback_tickets (
  id uuid primary key,
  ticket_number bigint generated always as identity unique,
  branch_id text not null check (branch_id in ('quan-7', 'binh-tan', 'tan-binh')),
  dining_at timestamptz not null,
  staff_name text not null default '' check (char_length(staff_name) <= 100),
  content text not null check (char_length(btrim(content)) between 1 and 5000),
  status text not null default 'new' check (status in ('new', 'in_progress', 'resolved')),
  created_at timestamptz not null default now(),
  constraint feedback_tickets_dining_at_check check (dining_at <= created_at)
);

create index if not exists feedback_tickets_by_branch
  on public.feedback_tickets (branch_id, created_at desc, id desc);
create index if not exists feedback_tickets_by_created_at
  on public.feedback_tickets (created_at desc, id desc);

alter table public.feedback_tickets enable row level security;
revoke all on public.feedback_tickets from public, anon, authenticated, service_role;
revoke all on sequence public.feedback_tickets_ticket_number_seq from public, anon, authenticated;
grant select, insert on public.feedback_tickets to service_role;
grant update (status) on public.feedback_tickets to service_role;
grant usage on sequence public.feedback_tickets_ticket_number_seq to service_role;

notify pgrst, 'reload schema';
commit;
