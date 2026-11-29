begin;

alter table public.promotions
  add column if not exists branch_ids text[],
  add column if not exists description_en text not null default '',
  add column if not exists description_zh_tw text not null default '';

-- Preserve existing single-branch offers and offers that apply to all branches.
update public.promotions
set branch_ids = case when branch_id is null then array['quan-7', 'binh-tan', 'tan-binh'] else array[branch_id] end
where branch_ids is null;

alter table public.promotions
  alter column branch_ids set not null,
  drop constraint if exists promotions_description_check,
  drop constraint if exists promotions_description_en_check,
  drop constraint if exists promotions_description_zh_tw_check,
  drop constraint if exists promotions_branch_ids_check,
  drop constraint if exists promotions_branch_scope_check;

-- Match JavaScript whitespace so word counts agree, including nonbreaking spaces.
alter table public.promotions
  add constraint promotions_description_check check (
    regexp_count(description, U&'[^\0009-\000D\0020\00A0\1680\2000-\200A\2028\2029\202F\205F\3000\FEFF]+') between 1 and 5000
  ),
  add constraint promotions_description_en_check check (
    regexp_count(description_en, U&'[^\0009-\000D\0020\00A0\1680\2000-\200A\2028\2029\202F\205F\3000\FEFF]+') <= 5000
  ),
  add constraint promotions_description_zh_tw_check check (
    regexp_count(description_zh_tw, U&'[^\0009-\000D\0020\00A0\1680\2000-\200A\2028\2029\202F\205F\3000\FEFF]+') <= 5000
  ),
  add constraint promotions_branch_ids_check check (
    cardinality(branch_ids) between 1 and 3 and array_ndims(branch_ids) = 1
    and array_position(branch_ids, null) is null
    and branch_ids <@ array['quan-7', 'binh-tan', 'tan-binh']
  ),
  -- Retain the legacy branch column for earlier migrations; server writes both together.
  add constraint promotions_branch_scope_check check (
    (cardinality(branch_ids) = 1 and branch_id is not distinct from branch_ids[1])
    or (cardinality(branch_ids) > 1 and branch_id is null)
  );

create index if not exists promotions_by_branches on public.promotions using gin (branch_ids);
grant update (branch_ids, description_en, description_zh_tw) on public.promotions to service_role;

notify pgrst, 'reload schema';
commit;
