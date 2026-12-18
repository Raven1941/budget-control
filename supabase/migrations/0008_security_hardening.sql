-- 0008: security hardening and indexes (Phase 1, Dec 2026)
-- Fixes the Supabase security / performance advisor warnings:
--  * access rules now apply to signed-in users only (anonymous visitors match no rule = no rows)
--  * database helper functions can no longer be called without signing in
--  * receipt_folder_household gets a fixed search_path
--  * two rules read the user id once per query instead of once per row
--  * indexes on every foreign key
-- Safe to run more than once.

-- ---------- 1. Table rules: signed-in users only ----------
do $$
declare p record;
begin
  for p in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public' and roles = '{public}'
  loop
    execute format('alter policy %I on %I.%I to authenticated', p.policyname, p.schemaname, p.tablename);
  end loop;
end $$;

-- ---------- 2. Read the user id once per query ----------
alter policy members_update_self on public.household_members
  using (user_id = (select auth.uid()));
alter policy join_requests_read on public.join_requests
  using (is_owner(household_id) or user_id = (select auth.uid()));

-- ---------- 3. Functions: no anonymous calls ----------
-- Helpers used inside access rules and app actions: signed-in users only.
revoke execute on function public.is_member(uuid)                      from public, anon;
revoke execute on function public.is_owner(uuid)                       from public, anon;
revoke execute on function public.can_edit(uuid)                       from public, anon;
revoke execute on function public.create_household(text, text, text)   from public, anon;
revoke execute on function public.request_join(text, text, text)       from public, anon;
revoke execute on function public.decide_join(uuid, boolean)           from public, anon;
revoke execute on function public.remove_member(uuid, uuid)            from public, anon;
grant  execute on function public.is_member(uuid)                      to authenticated, service_role;
grant  execute on function public.is_owner(uuid)                       to authenticated, service_role;
grant  execute on function public.can_edit(uuid)                       to authenticated, service_role;
grant  execute on function public.create_household(text, text, text)   to authenticated, service_role;
grant  execute on function public.request_join(text, text, text)       to authenticated, service_role;
grant  execute on function public.decide_join(uuid, boolean)           to authenticated, service_role;
grant  execute on function public.remove_member(uuid, uuid)            to authenticated, service_role;

-- Trigger function: runs from the trigger only, never called directly.
-- (Postgres checks EXECUTE when the trigger is created, not when it fires.)
revoke execute on function public.check_transaction_splits() from public, anon, authenticated;

-- ---------- 4. Fixed search_path ----------
alter function public.receipt_folder_household(text) set search_path = public;

-- ---------- 5. Indexes on foreign keys ----------
create index if not exists accounts_household_id_idx        on public.accounts (household_id);
create index if not exists accounts_owner_user_id_idx       on public.accounts (owner_user_id);
create index if not exists budgets_household_id_idx         on public.budgets (household_id);
create index if not exists categories_household_id_idx      on public.categories (household_id);
create index if not exists categories_parent_id_idx         on public.categories (parent_id);
create index if not exists category_rules_category_id_idx   on public.category_rules (category_id);
create index if not exists household_members_user_id_idx    on public.household_members (user_id);
create index if not exists invites_created_by_idx           on public.invites (created_by);
create index if not exists invites_household_id_idx         on public.invites (household_id);
create index if not exists join_requests_decided_by_idx     on public.join_requests (decided_by);
create index if not exists join_requests_invite_id_idx      on public.join_requests (invite_id);
create index if not exists join_requests_user_id_idx        on public.join_requests (user_id);
create index if not exists receipts_category_id_idx         on public.receipts (category_id);
create index if not exists receipts_created_by_idx          on public.receipts (created_by);
create index if not exists recurring_account_id_idx         on public.recurring (account_id);
create index if not exists recurring_category_id_idx        on public.recurring (category_id);
create index if not exists recurring_created_by_idx         on public.recurring (created_by);
create index if not exists recurring_to_account_id_idx      on public.recurring (to_account_id);
create index if not exists transactions_account_id_idx      on public.transactions (account_id);
create index if not exists transactions_category_id_idx     on public.transactions (category_id);
create index if not exists transactions_created_by_idx      on public.transactions (created_by);
create index if not exists transactions_member_user_id_idx  on public.transactions (member_user_id);
create index if not exists transactions_to_account_id_idx   on public.transactions (to_account_id);
