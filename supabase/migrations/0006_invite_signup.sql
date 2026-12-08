-- 0006: join a family straight from the invite link (name + email + password, no email confirmation).
-- Used only by the Edge Function (service role). Run once in Supabase SQL Editor. Safe to run again.

-- Looks up an invite and the account for an email, for the Edge Function to decide what to do.
create or replace function public.invite_signup_check(p_code text, p_email text)
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare inv invites%rowtype; u auth.users%rowtype;
begin
  select * into inv from public.invites
    where upper(code) = upper(trim(p_code)) and revoked_at is null and accepted_at is null and expires_at > now();
  if not found then return jsonb_build_object('error', 'invite'); end if;
  if inv.email is not null and lower(inv.email) <> lower(trim(p_email)) then
    return jsonb_build_object('error', 'email');
  end if;
  select * into u from auth.users where lower(email) = lower(trim(p_email)) limit 1;
  return jsonb_build_object(
    'invite_id', inv.id, 'household_id', inv.household_id, 'role', inv.role,
    'user_id', u.id,
    'has_password', coalesce(u.encrypted_password, '') <> '',
    'is_member', exists (select 1 from public.household_members m where m.user_id = u.id)
  );
end $$;

-- Records the join request for that account (the owner still approves it).
create or replace function public.invite_signup_request(p_invite uuid, p_user uuid, p_name text, p_language text)
returns void language plpgsql security definer set search_path = public as $$
declare inv invites%rowtype; my_email text;
begin
  select * into inv from public.invites where id = p_invite;
  if not found then raise exception 'invite not found'; end if;
  select email into my_email from auth.users where id = p_user;
  insert into public.join_requests (household_id, invite_id, user_id, email, display_name, language, role, status)
    values (inv.household_id, inv.id, p_user, my_email, trim(p_name), coalesce(p_language, 'en'), inv.role, 'pending')
  on conflict (household_id, user_id) do update
    set invite_id = excluded.invite_id, display_name = excluded.display_name, language = excluded.language,
        role = excluded.role, status = 'pending', created_at = now(), decided_at = null, decided_by = null;
end $$;

-- Only the server (service role) may call these.
revoke execute on function public.invite_signup_check(text, text) from public, anon, authenticated;
revoke execute on function public.invite_signup_request(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.invite_signup_check(text, text) to service_role;
grant execute on function public.invite_signup_request(uuid, uuid, text, text) to service_role;
