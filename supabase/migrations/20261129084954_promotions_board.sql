begin;

create table if not exists public.promotions (
  id uuid primary key,
  branch_id text check (branch_id in ('quan-7', 'binh-tan', 'tan-binh')),
  title text not null check (char_length(btrim(title)) between 1 and 120 and title !~ E'[\r\n]'),
  description text not null check (char_length(btrim(description)) between 1 and 240 and description !~ E'[\r\n]'),
  banner_path text not null check (
    banner_path ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}\.(jpg|png|webp)$'
    and split_part(banner_path, '/', 1) = id::text
  ),
  is_visible boolean not null default false,
  revision uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create index if not exists promotions_by_branch on public.promotions (branch_id, created_at desc, id desc);
create index if not exists promotions_visible on public.promotions (created_at desc, id desc) where is_visible;

alter table public.promotions enable row level security;
revoke all on public.promotions from public, anon, authenticated, service_role;
grant select, insert on public.promotions to service_role;
grant update (branch_id, title, description, banner_path, is_visible, revision) on public.promotions to service_role;

-- Only the authenticated application server uploads. Public access serves banner images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('promotion-banners', 'promotion-banners', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

notify pgrst, 'reload schema';
commit;
