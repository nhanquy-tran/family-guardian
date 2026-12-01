-- Family custom categories (ADR 0026): new tables and one nullable column; existing constraints stay unchanged.

create table public.family_categories (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 40),
  created_at timestamptz not null default now(),
  unique (family_id, id)
);

create unique index family_categories_family_name_key on public.family_categories (family_id, lower(name));

alter table public.family_categories enable row level security;

create policy family_categories_select on public.family_categories for select to authenticated
  using (family_id = public.current_family_id());
create policy family_categories_insert on public.family_categories for insert to authenticated
  with check (family_id = public.current_family_id());
create policy family_categories_update on public.family_categories for update to authenticated
  using (family_id = public.current_family_id()) with check (family_id = public.current_family_id());
create policy family_categories_delete on public.family_categories for delete to authenticated
  using (family_id = public.current_family_id());

grant select, insert, delete on public.family_categories to authenticated;
grant update (name) on public.family_categories to authenticated;
grant all on public.family_categories to service_role;

-- At most 30 per family; the rules contract caps the list at the same number.
create function public.family_categories_limit() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.family_id::text));
  if (select count(*) from public.family_categories where family_id = new.family_id) >= 30 then
    raise exception 'too many categories' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke execute on function public.family_categories_limit() from public, anon, authenticated;

create trigger family_categories_limit
  before insert on public.family_categories
  for each row execute function public.family_categories_limit();

-- Names reach the devices (block page), so a rename bumps the family's rules version.
create trigger family_categories_bump_rules_version
  after insert or update or delete on public.family_categories
  for each row execute function public.bump_family_rules_version();

-- A family row can point at one of the family's own categories; `category` then holds 'other' for old readers.
alter table public.domain_categories add column custom_category_id uuid;
alter table public.domain_categories
  add constraint domain_categories_custom_category_fkey
  foreign key (family_id, custom_category_id) references public.family_categories (family_id, id) on delete cascade;
alter table public.domain_categories
  add constraint domain_categories_custom_category_check
  check (custom_category_id is null or (family_id is not null and category = 'other'));
create index domain_categories_custom_category_id_idx on public.domain_categories (custom_category_id);

create table public.child_custom_category_limits (
  child_id uuid not null references public.children (id) on delete cascade,
  category_id uuid not null references public.family_categories (id) on delete cascade,
  minutes_per_day integer not null check (minutes_per_day between 5 and 1440),
  primary key (child_id, category_id)
);

create index child_custom_category_limits_category_id_idx on public.child_custom_category_limits (category_id);

alter table public.child_custom_category_limits enable row level security;

create policy child_custom_category_limits_select on public.child_custom_category_limits for select to authenticated
  using (child_id in (select id from public.children where family_id = public.current_family_id()));
create policy child_custom_category_limits_insert on public.child_custom_category_limits for insert to authenticated
  with check (
    child_id in (select id from public.children where family_id = public.current_family_id())
    and category_id in (select id from public.family_categories where family_id = public.current_family_id())
  );
create policy child_custom_category_limits_update on public.child_custom_category_limits for update to authenticated
  using (child_id in (select id from public.children where family_id = public.current_family_id()))
  with check (
    child_id in (select id from public.children where family_id = public.current_family_id())
    and category_id in (select id from public.family_categories where family_id = public.current_family_id())
  );
create policy child_custom_category_limits_delete on public.child_custom_category_limits for delete to authenticated
  using (child_id in (select id from public.children where family_id = public.current_family_id()));

grant select, insert, update, delete on public.child_custom_category_limits to authenticated;
grant all on public.child_custom_category_limits to service_role;

create trigger child_custom_category_limits_bump_rules_version
  after insert or update or delete on public.child_custom_category_limits
  for each row execute function public.bump_rules_version();

create table public.child_custom_category_blocks (
  child_id uuid not null references public.children (id) on delete cascade,
  category_id uuid not null references public.family_categories (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (child_id, category_id)
);

create index child_custom_category_blocks_category_id_idx on public.child_custom_category_blocks (category_id);

alter table public.child_custom_category_blocks enable row level security;

create policy child_custom_category_blocks_select on public.child_custom_category_blocks for select to authenticated
  using (child_id in (select id from public.children where family_id = public.current_family_id()));
create policy child_custom_category_blocks_insert on public.child_custom_category_blocks for insert to authenticated
  with check (
    child_id in (select id from public.children where family_id = public.current_family_id())
    and category_id in (select id from public.family_categories where family_id = public.current_family_id())
  );
create policy child_custom_category_blocks_update on public.child_custom_category_blocks for update to authenticated
  using (child_id in (select id from public.children where family_id = public.current_family_id()))
  with check (
    child_id in (select id from public.children where family_id = public.current_family_id())
    and category_id in (select id from public.family_categories where family_id = public.current_family_id())
  );
create policy child_custom_category_blocks_delete on public.child_custom_category_blocks for delete to authenticated
  using (child_id in (select id from public.children where family_id = public.current_family_id()));

grant select, insert, update, delete on public.child_custom_category_blocks to authenticated;
grant all on public.child_custom_category_blocks to service_role;

create trigger child_custom_category_blocks_bump_rules_version
  after insert or update or delete on public.child_custom_category_blocks
  for each row execute function public.bump_rules_version();
