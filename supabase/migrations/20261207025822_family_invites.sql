-- Family invites (#251, ADR 0027): a parent invites another adult by e-mail; the invited person joins as a full parent.

create table public.family_invites (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  email text not null check (
    email = lower(btrim(email))
    and char_length(email) <= 254
    and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
  ),
  invited_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz
);

create unique index family_invites_open_key on public.family_invites (family_id, email) where accepted_at is null;
create index family_invites_email_idx on public.family_invites (email) where accepted_at is null;

alter table public.family_invites enable row level security;

create policy family_invites_select on public.family_invites for select to authenticated
  using (family_id = public.current_family_id());
create policy family_invites_insert on public.family_invites for insert to authenticated
  with check (family_id = public.current_family_id() and invited_by = auth.uid());
create policy family_invites_delete on public.family_invites for delete to authenticated
  using (family_id = public.current_family_id());

-- No update from the client, and expires_at / accepted_at keep their server values.
revoke all on public.family_invites from anon, authenticated;
grant select, delete on public.family_invites to authenticated;
grant insert (family_id, email, invited_by) on public.family_invites to authenticated;
grant all on public.family_invites to service_role;

-- An expired open invite would hold the unique key, so it makes way; parents and a sixth open invite are refused.
create function public.family_invites_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('family_invites:' || new.family_id::text));
  delete from public.family_invites
  where family_id = new.family_id and email = new.email and accepted_at is null and expires_at <= now();
  if exists (
    select 1 from public.parents p join auth.users u on u.id = p.user_id
    where p.family_id = new.family_id and lower(btrim(u.email)) = new.email
  ) then
    raise exception 'already a parent of this family' using errcode = 'unique_violation';
  end if;
  if (
    select count(*) from public.family_invites
    where family_id = new.family_id and accepted_at is null and expires_at > now()
  ) >= 5 then
    raise exception 'too many open invites' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke execute on function public.family_invites_guard() from public, anon, authenticated;

create trigger family_invites_guard
  before insert on public.family_invites
  for each row execute function public.family_invites_guard();

-- First sign-in: join the family of the newest open invite for the user's e-mail, else create a family as before.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  new_family_id uuid;
  v_invite uuid;
  v_invited_family uuid;
begin
  if exists (select 1 from public.parents where user_id = new.id) then
    return new;
  end if;
  if new.email is not null then
    select i.id, i.family_id into v_invite, v_invited_family
    from public.family_invites i
    where i.email = lower(btrim(new.email)) and i.accepted_at is null and i.expires_at > now()
    order by i.created_at desc
    limit 1
    for update;
  end if;
  if v_invite is not null then
    insert into public.parents (user_id, family_id) values (new.id, v_invited_family);
    update public.family_invites set accepted_at = now() where id = v_invite;
  else
    insert into public.families (name)
    values (coalesce(new.raw_user_meta_data ->> 'full_name', 'My family'))
    returning id into new_family_id;
    insert into public.parents (user_id, family_id) values (new.id, new_family_id);
  end if;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- The caller's family can be given up only when it holds nothing: no child (devices belong to children) and no other parent.
create function public.caller_family_is_empty() returns boolean
language sql stable security definer set search_path = ''
as $$
  select not exists (select 1 from public.children c where c.family_id = public.current_family_id())
    and not exists (
      select 1 from public.parents p
      where p.family_id = public.current_family_id() and p.user_id <> auth.uid()
    )
$$;

revoke execute on function public.caller_family_is_empty() from public, anon, authenticated;

create function public.pending_family_invite() returns table (family_name text)
language sql stable security definer set search_path = ''
as $$
  select f.name
  from public.family_invites i
  join public.families f on f.id = i.family_id
  join auth.users u on u.id = auth.uid()
  where i.email = lower(btrim(u.email))
    and i.accepted_at is null
    and i.expires_at > now()
    and i.family_id is distinct from public.current_family_id()
    and public.caller_family_is_empty()
  order by i.created_at desc
  limit 1
$$;

revoke execute on function public.pending_family_invite() from public, anon, authenticated;
grant execute on function public.pending_family_invite() to authenticated;

create function public.accept_family_invite() returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_old uuid;
  v_invite uuid;
  v_family uuid;
begin
  if v_uid is null then
    return 'no_invite';
  end if;
  select lower(btrim(email)) into v_email from auth.users where id = v_uid;
  select family_id into v_old from public.parents where user_id = v_uid;
  if v_email is null then
    return 'no_invite';
  end if;
  select i.id, i.family_id into v_invite, v_family
  from public.family_invites i
  where i.email = v_email and i.accepted_at is null and i.expires_at > now() and i.family_id is distinct from v_old
  order by i.created_at desc
  limit 1
  for update;
  if v_invite is null then
    return 'no_invite';
  end if;
  if v_old is not null then
    -- The row lock also holds back concurrent inserts of children or parents into the old family.
    perform 1 from public.families where id = v_old for update;
    if not public.caller_family_is_empty() then
      return 'family_not_empty';
    end if;
    update public.parents set family_id = v_family, created_at = now() where user_id = v_uid;
    delete from public.families where id = v_old;
  else
    insert into public.parents (user_id, family_id) values (v_uid, v_family);
  end if;
  update public.family_invites set accepted_at = now() where id = v_invite;
  return 'joined';
end;
$$;

revoke execute on function public.accept_family_invite() from public, anon, authenticated;
grant execute on function public.accept_family_invite() to authenticated;

-- auth.users is not readable through RLS, so the Settings page lists the family's parents through this function.
create function public.family_parents() returns table (user_id uuid, email text, joined_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select p.user_id, u.email::text, p.created_at
  from public.parents p
  join auth.users u on u.id = p.user_id
  where p.family_id = public.current_family_id()
  order by p.created_at, p.user_id
$$;

revoke execute on function public.family_parents() from public, anon, authenticated;
grant execute on function public.family_parents() to authenticated;

-- The removed parent gets an empty family of their own, so their next sign-in still works.
create function public.remove_family_parent(p_user_id uuid) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_family uuid := public.current_family_id();
  v_name text;
  v_new uuid;
begin
  if v_uid is null or v_family is null or p_user_id is null then
    return 'not_found';
  end if;
  if p_user_id = v_uid then
    return 'self';
  end if;
  perform 1 from public.families where id = v_family for update;
  -- Re-checked after the lock: two parents removing each other at once must not leave the family without a parent.
  if not exists (select 1 from public.parents where user_id = v_uid and family_id = v_family)
    or not exists (select 1 from public.parents where user_id = p_user_id and family_id = v_family) then
    return 'not_found';
  end if;
  select raw_user_meta_data ->> 'full_name' into v_name from auth.users where id = p_user_id;
  insert into public.families (name) values (coalesce(v_name, 'My family')) returning id into v_new;
  update public.parents set family_id = v_new, created_at = now() where user_id = p_user_id;
  return 'removed';
end;
$$;

revoke execute on function public.remove_family_parent(uuid) from public, anon, authenticated;
grant execute on function public.remove_family_parent(uuid) to authenticated;

-- Invited e-mails are kept until accepted or for 14 days (ADR 0027).
create function public.purge_family_invites() returns void
language sql security definer set search_path = ''
as $$
  delete from public.family_invites where accepted_at is not null or expires_at <= now()
$$;

revoke execute on function public.purge_family_invites() from public, anon, authenticated;
grant execute on function public.purge_family_invites() to service_role;

-- pg_cron is not available in the PGlite test harness: guard it. Same job name replaces the schedule.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    execute $q$select cron.schedule('purge-family-invites', '41 3 * * *', 'select public.purge_family_invites()')$q$;
  end if;
end
$$;
