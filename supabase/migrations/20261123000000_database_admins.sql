begin;

create table if not exists public.admins (
  id uuid primary key default gen_random_uuid(),
  username text not null unique check (username = lower(btrim(username)) and username ~ '^[a-z0-9][a-z0-9._@-]{2,63}$'),
  password_hash text not null check (password_hash ~ '^scrypt\$32768\$8\$3\$[a-f0-9]{32}\$[a-f0-9]{128}$'),
  branch_id text not null check (branch_id in ('quan-7', 'binh-tan')),
  is_active boolean not null default true,
  auth_version uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now()
);

alter table public.admins enable row level security;
revoke all on public.admins from public, anon, authenticated;
grant select, insert, update on public.admins to service_role;

-- Nullable columns keep old rows intact; old sessions cannot authenticate an admin.
alter table public.admin_sessions add column if not exists admin_id uuid references public.admins(id) on delete cascade;
alter table public.admin_sessions add column if not exists auth_version uuid;
create index if not exists admin_sessions_by_admin on public.admin_sessions (admin_id);

create or replace function public.rotate_admin_auth_version()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if row(new.username, new.password_hash, new.branch_id, new.is_active)
    is distinct from row(old.username, old.password_hash, old.branch_id, old.is_active) then
    new.auth_version := gen_random_uuid();
  end if;
  return new;
end;
$$;

revoke all on function public.rotate_admin_auth_version() from public, anon, authenticated;
drop trigger if exists admins_auth_version on public.admins;
create trigger admins_auth_version before update on public.admins
  for each row execute function public.rotate_admin_auth_version();

notify pgrst, 'reload schema';
commit;
