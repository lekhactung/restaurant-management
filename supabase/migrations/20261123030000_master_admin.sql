begin;

alter table public.admins add column if not exists is_master boolean not null default false;
alter table public.admins drop constraint if exists admins_username_check;
alter table public.admins add constraint admins_username_check
  check (username = lower(btrim(username)) and username ~ '^[a-z0-9][a-z0-9._@-]{1,63}$');

-- Changing master access must revoke all existing sessions immediately.
create or replace function public.rotate_admin_auth_version()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if row(new.username, new.password_hash, new.branch_id, new.is_active, new.is_master)
    is distinct from row(old.username, old.password_hash, old.branch_id, old.is_active, old.is_master) then
    new.auth_version := gen_random_uuid();
  end if;
  return new;
end;
$$;

revoke all on function public.rotate_admin_auth_version() from public, anon, authenticated;

-- Only the server may request a null branch, after verifying master access.
create or replace function public.booking_dashboard(p_branch_id text, p_status text default null, p_date date default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'counts', (
      select jsonb_build_object(
        'pending', count(*) filter (where status = 'pending'),
        'confirmed', count(*) filter (where status = 'confirmed'),
        'declined', count(*) filter (where status = 'declined')
      )
      from public.bookings
      where (p_branch_id is null or branch_id = p_branch_id) and (p_date is null or date = p_date)
    ),
    'bookings', (
      select coalesce(jsonb_agg(to_jsonb(b) order by
        case when p_date is not null then b.time end,
        (b.status = 'pending') desc, b.created_at desc
      ), '[]'::jsonb)
      from public.bookings b
      where (p_branch_id is null or b.branch_id = p_branch_id)
        and (p_date is null or b.date = p_date)
        and (p_status is null or b.status = p_status)
    )
  );
$$;

revoke all on function public.booking_dashboard(text, text, date) from public, anon, authenticated;
grant execute on function public.booking_dashboard(text, text, date) to service_role;

notify pgrst, 'reload schema';
commit;
