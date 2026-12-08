-- Family Budget: initial schema
-- Money is stored as numeric(12,2). Amounts are always positive; "direction" says what kind of movement it is.
-- Budget rule (decided 2026-12-07, Option A):
--   * a purchase on credit counts in its category budget on the day of purchase;
--   * a payment to a credit account is a TRANSFER (reduces debt, not spending);
--   * interest and fees are expenses in the "Interest and fees" category.

create extension if not exists pgcrypto;

-- ---------- Households and members ----------
create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  base_currency char(3) not null default 'CAD',
  inbound_email_token text not null unique default encode(gen_random_bytes(6), 'hex'),
  created_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member','viewer')),
  display_name text not null,
  language text not null default 'en' check (language in ('en','ru')),
  alert_email text,                -- address CIBC alerts are forwarded from (used in step 4)
  created_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  email text not null,
  role text not null default 'member' check (role in ('member','viewer')),
  token text not null unique default encode(gen_random_bytes(16), 'hex'),
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- Accounts (bank, credit, loans, financing) ----------
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('chequing','savings','cash','credit_card','line_of_credit','loan','financing')),
  institution text default 'CIBC',
  last4 text,
  currency char(3) not null default 'CAD' check (currency in ('CAD','USD','UAH')),
  owner_user_id uuid references auth.users(id),
  opening_balance numeric(12,2) not null default 0,   -- for credit kinds: amount owed at start
  opening_date date not null default current_date,
  credit_limit numeric(12,2),
  interest_rate numeric(6,3),                         -- annual %, e.g. 9.450
  payment_day smallint check (payment_day between 1 and 31),
  min_payment numeric(12,2),                          -- credit card / LOC planned monthly payment
  installment_amount numeric(12,2),                   -- financing / loan
  installments_total smallint,
  promo_end_date date,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- Categories and budgets ----------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name_en text not null,
  name_ru text not null,
  kind text not null default 'expense' check (kind in ('expense','income','interest')),
  parent_id uuid references public.categories(id) on delete set null,
  color text,
  sort smallint not null default 100,
  archived boolean not null default false
);

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  amount numeric(12,2) not null check (amount >= 0),
  unique (category_id, month)
);

-- ---------- Transactions ----------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete restrict,
  direction text not null check (direction in ('expense','income','transfer')),
  to_account_id uuid references public.accounts(id) on delete restrict,  -- transfers / debt payments
  category_id uuid references public.categories(id) on delete set null,
  member_user_id uuid references auth.users(id),
  txn_date date not null default current_date,
  amount numeric(12,2) not null check (amount > 0),    -- in the account currency
  currency char(3) not null default 'CAD',
  fx_rate numeric(12,6) not null default 1,            -- account currency -> CAD
  amount_cad numeric(12,2) generated always as (round(amount * fx_rate, 2)) stored,
  merchant text,
  note text,
  source text not null default 'manual' check (source in ('manual','cibc_email','receipt','pdf','csv')),
  status text not null default 'confirmed' check (status in ('confirmed','review')),
  receipt_path text,
  external_ref text,                                   -- e.g. alert email message-id, for de-duplication
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now(),
  check ((direction = 'transfer') = (to_account_id is not null))
);
create index on public.transactions (household_id, txn_date desc);
create unique index on public.transactions (household_id, external_ref) where external_ref is not null;

create table public.category_rules (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  pattern text not null,              -- case-insensitive substring of merchant
  category_id uuid not null references public.categories(id) on delete cascade,
  unique (household_id, pattern)
);

-- ---------- Row level security ----------
create or replace function public.is_member(h uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from household_members where household_id = h and user_id = auth.uid());
$$;

create or replace function public.can_edit(h uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from household_members where household_id = h and user_id = auth.uid() and role in ('owner','member'));
$$;

alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.invites enable row level security;
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.budgets enable row level security;
alter table public.transactions enable row level security;
alter table public.category_rules enable row level security;

create policy households_read on public.households for select using (is_member(id));
create policy households_update on public.households for update using (can_edit(id));

create policy members_read on public.household_members for select using (is_member(household_id));
create policy members_update_self on public.household_members for update using (user_id = auth.uid());

create policy invites_all on public.invites for all using (can_edit(household_id)) with check (can_edit(household_id));

do $$
declare t text;
begin
  foreach t in array array['accounts','categories','budgets','transactions','category_rules'] loop
    execute format('create policy %1$s_read on public.%1$s for select using (is_member(household_id))', t);
    execute format('create policy %1$s_write on public.%1$s for insert with check (can_edit(household_id))', t);
    execute format('create policy %1$s_update on public.%1$s for update using (can_edit(household_id)) with check (can_edit(household_id))', t);
    execute format('create policy %1$s_delete on public.%1$s for delete using (can_edit(household_id))', t);
  end loop;
end $$;

-- ---------- Setup helpers ----------
-- Creates a household for the signed-in user, makes them owner and seeds default categories.
create or replace function public.create_household(p_name text, p_display_name text, p_language text default 'en')
returns uuid language plpgsql security definer set search_path = public as $$
declare h uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into households (name) values (p_name) returning id into h;
  insert into household_members (household_id, user_id, role, display_name, language)
    values (h, auth.uid(), 'owner', p_display_name, p_language);
  insert into categories (household_id, name_en, name_ru, kind, sort) values
    (h, 'Housing', 'Жильё', 'expense', 10),
    (h, 'Utilities', 'Коммунальные', 'expense', 20),
    (h, 'Groceries', 'Продукты', 'expense', 30),
    (h, 'Transport and fuel', 'Транспорт и топливо', 'expense', 40),
    (h, 'Kids and school', 'Дети и школа', 'expense', 50),
    (h, 'Health and pharmacy', 'Здоровье и аптека', 'expense', 60),
    (h, 'Eating out', 'Кафе и рестораны', 'expense', 70),
    (h, 'Household', 'Дом', 'expense', 80),
    (h, 'Phone and internet', 'Телефон и интернет', 'expense', 90),
    (h, 'Insurance', 'Страхование', 'expense', 100),
    (h, 'Clothing', 'Одежда', 'expense', 110),
    (h, 'Entertainment', 'Развлечения', 'expense', 120),
    (h, 'Gifts', 'Подарки', 'expense', 130),
    (h, 'Other', 'Прочее', 'expense', 190),
    (h, 'Interest and fees', 'Проценты и комиссии', 'interest', 200),
    (h, 'Salary', 'Зарплата', 'income', 300),
    (h, 'Other income', 'Прочий доход', 'income', 310);
  return h;
end $$;

-- Accept an invite: the signed-in user's email must match.
create or replace function public.accept_invite(p_token text, p_display_name text, p_language text default 'en')
returns uuid language plpgsql security definer set search_path = public as $$
declare inv invites%rowtype;
begin
  select * into inv from invites where token = p_token and accepted_at is null;
  if not found then raise exception 'invite not found'; end if;
  if lower(inv.email) <> lower((select email from auth.users where id = auth.uid())) then
    raise exception 'invite is for another email';
  end if;
  insert into household_members (household_id, user_id, role, display_name, language)
    values (inv.household_id, auth.uid(), inv.role, p_display_name, p_language)
    on conflict do nothing;
  update invites set accepted_at = now() where id = inv.id;
  return inv.household_id;
end $$;

grant execute on function public.create_household(text, text, text) to authenticated;
grant execute on function public.accept_invite(text, text, text) to authenticated;
