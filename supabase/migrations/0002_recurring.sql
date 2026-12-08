-- Step 2: recurring payments (rent, salary, subscriptions, bills) and upcoming bills.
-- Run once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.

create table if not exists public.recurring (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  direction text not null default 'expense' check (direction in ('expense','income','transfer')),
  account_id uuid not null references public.accounts(id) on delete cascade,
  to_account_id uuid references public.accounts(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  amount numeric(12,2) not null check (amount > 0),
  currency char(3) not null default 'CAD',
  frequency text not null default 'monthly' check (frequency in ('weekly','biweekly','monthly','quarterly','yearly')),
  start_date date not null,            -- first occurrence; later dates are counted from it
  next_date date not null,             -- next occurrence not yet paid or skipped
  active boolean not null default true,
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now(),
  check ((direction = 'transfer') = (to_account_id is not null))
);
create index if not exists recurring_household_next on public.recurring (household_id, next_date);

alter table public.recurring enable row level security;
drop policy if exists recurring_read on public.recurring;
drop policy if exists recurring_write on public.recurring;
drop policy if exists recurring_update on public.recurring;
drop policy if exists recurring_delete on public.recurring;
create policy recurring_read on public.recurring for select using (is_member(household_id));
create policy recurring_write on public.recurring for insert with check (can_edit(household_id));
create policy recurring_update on public.recurring for update using (can_edit(household_id)) with check (can_edit(household_id));
create policy recurring_delete on public.recurring for delete using (can_edit(household_id));
