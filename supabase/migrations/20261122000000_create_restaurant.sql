begin;

create table if not exists public.bookings (
  id uuid primary key,
  branch_id text not null check (branch_id in ('quan-7', 'binh-tan')),
  name text not null check (char_length(btrim(name)) between 2 and 100),
  phone text not null check (phone ~ '^\+?[0-9]{9,15}$'),
  date date not null,
  time text not null check (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  guests integer not null check (guests between 1 and 20),
  notes text not null default '' check (char_length(notes) <= 500),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'declined')),
  created_at bigint not null default ((extract(epoch from now()) * 1000)::bigint)
);

create index if not exists bookings_by_branch
  on public.bookings (branch_id, status, created_at desc);

create table if not exists public.admin_sessions (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at bigint not null
);

create index if not exists admin_sessions_by_expiry on public.admin_sessions (expires_at);

alter table public.bookings enable row level security;
alter table public.admin_sessions enable row level security;
revoke all on public.bookings, public.admin_sessions from public, anon, authenticated;
grant usage on schema public to service_role;
grant select, insert, update on public.bookings to service_role;
grant select, insert, delete on public.admin_sessions to service_role;

-- Return one JSON object so PostgREST's row limit cannot truncate totals or bookings.
create or replace function public.booking_dashboard(p_branch_id text, p_status text default null)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'counts', (
      select jsonb_build_object(
        'pending', count(*) filter (where status = 'pending'),
        'confirmed', count(*) filter (where status = 'confirmed'),
        'declined', count(*) filter (where status = 'declined')
      )
      from public.bookings where branch_id = p_branch_id
    ),
    'bookings', (
      select coalesce(jsonb_agg(to_jsonb(b) order by (b.status = 'pending') desc, b.created_at desc), '[]'::jsonb)
      from public.bookings b
      where b.branch_id = p_branch_id and (p_status is null or b.status = p_status)
    )
  );
$$;

revoke all on function public.booking_dashboard(text, text) from public, anon, authenticated;
grant execute on function public.booking_dashboard(text, text) to service_role;

notify pgrst, 'reload schema';
commit;
