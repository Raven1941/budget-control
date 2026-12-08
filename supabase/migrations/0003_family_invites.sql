-- Step 3: invite family members with owner approval.
-- Flow: the owner creates an invite code/link -> the family member signs in and enters the code
--       -> a join request waits -> the owner approves (member is added) or declines.
-- Run once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run. Safe to run again.

-- ---------- Invites: short code, optional email, expiry, revoke ----------
alter table public.invites alter column email drop not null;
alter table public.invites add column if not exists code text;
alter table public.invites add column if not exists expires_at timestamptz not null default now() + interval '14 days';
alter table public.invites add column if not exists revoked_at timestamptz;
alter table public.invites add column if not exists created_by uuid references auth.users(id) default auth.uid();
update public.invites set code = upper(encode(gen_random_bytes(4), 'hex')) where code is null;
alter table public.invites alter column code set default upper(encode(gen_random_bytes(4), 'hex'));
alter table public.invites alter column code set not null;
create unique index if not exists invites_code_key on public.invites (code);

-- ---------- Join requests ----------
create table if not exists public.join_requests (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  invite_id uuid references public.invites(id) on delete set null,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text,
  display_name text not null,
  language text not null default 'en' check (language in ('en','ru')),
  role text not null default 'member' check (role in ('member','viewer')),
  status text not null default 'pending' check (status in ('pending','approved','declined')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users(id),
  unique (household_id, user_id)
);

create or replace function public.is_owner(h uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from household_members where household_id = h and user_id = auth.uid() and role = 'owner');
$$;

-- Only the owner manages invites (was: any editor).
drop policy if exists invites_all on public.invites;
drop policy if exists invites_owner on public.invites;
create policy invites_owner on public.invites for all using (is_owner(household_id)) with check (is_owner(household_id));

alter table public.join_requests enable row level security;
drop policy if exists join_requests_read on public.join_requests;
create policy join_requests_read on public.join_requests for select using (is_owner(household_id) or user_id = auth.uid());
-- No direct insert/update/delete: changes go through the functions below.

-- ---------- Functions ----------
-- Family member: ask to join with a code. Returns 'pending', or 'member' if already in the family.
create or replace function public.request_join(p_code text, p_display_name text, p_language text default 'en')
returns text language plpgsql security definer set search_path = public as $$
declare inv invites%rowtype; my_email text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if coalesce(trim(p_display_name), '') = '' then raise exception 'name required'; end if;
  select * into inv from invites
    where upper(code) = upper(trim(p_code)) and revoked_at is null and accepted_at is null and expires_at > now();
  if not found then raise exception 'invite code not valid or expired'; end if;
  select email into my_email from auth.users where id = auth.uid();
  if inv.email is not null and lower(inv.email) <> lower(coalesce(my_email, '')) then
    raise exception 'this invite is for another email';
  end if;
  if exists (select 1 from household_members where household_id = inv.household_id and user_id = auth.uid()) then
    return 'member';
  end if;
  insert into join_requests (household_id, invite_id, user_id, email, display_name, language, role, status)
    values (inv.household_id, inv.id, auth.uid(), my_email, trim(p_display_name), coalesce(p_language, 'en'), inv.role, 'pending')
  on conflict (household_id, user_id) do update
    set invite_id = excluded.invite_id, display_name = excluded.display_name, language = excluded.language,
        role = excluded.role, status = 'pending', created_at = now(), decided_at = null, decided_by = null;
  return 'pending';
end $$;

-- Owner: approve or decline a request. Approving adds the member and uses up the invite.
create or replace function public.decide_join(p_request uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = public as $$
declare r join_requests%rowtype;
begin
  select * into r from join_requests where id = p_request;
  if not found then raise exception 'request not found'; end if;
  if not is_owner(r.household_id) then raise exception 'only the owner can approve'; end if;
  if r.status <> 'pending' then raise exception 'request already decided'; end if;
  if p_approve then
    insert into household_members (household_id, user_id, role, display_name, language)
      values (r.household_id, r.user_id, r.role, r.display_name, r.language)
      on conflict (household_id, user_id) do nothing;
    update invites set accepted_at = now() where id = r.invite_id;
  end if;
  update join_requests set status = case when p_approve then 'approved' else 'declined' end, decided_at = now(), decided_by = auth.uid()
    where id = r.id;
end $$;

-- Owner: remove another member (not themselves).
create or replace function public.remove_member(p_household uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_owner(p_household) then raise exception 'only the owner can remove members'; end if;
  if p_user = auth.uid() then raise exception 'the owner cannot remove themselves'; end if;
  delete from household_members where household_id = p_household and user_id = p_user;
end $$;

-- The old accept_invite() skipped approval: switch it off.
revoke execute on function public.accept_invite(text, text, text) from authenticated, anon, public;

grant execute on function public.request_join(text, text, text) to authenticated;
grant execute on function public.decide_join(uuid, boolean) to authenticated;
grant execute on function public.remove_member(uuid, uuid) to authenticated;
