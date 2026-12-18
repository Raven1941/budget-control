-- 0009: savings goals and phone notifications (Dec 2026)
--  * goals: savings goals with a target, a date and progress (typed in, or the balance of a savings account)
--  * notify_prefs: what each person wants to be told (bills due, budgets, large spending)
--  * push_subscriptions: the phones that receive push notifications
--  * alerts_due(): the alerts to send now (used by the edge function send-alerts)
--  * a job every 15 minutes that calls send-alerts (needs pg_cron + pg_net; skipped if not available)
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run more than once.

-- ---------- 1. Savings goals ----------
create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  icon text,
  color text,
  target_amount numeric(12,2) not null check (target_amount > 0),
  saved_amount numeric(12,2) not null default 0 check (saved_amount >= 0),
  account_id uuid references public.accounts(id) on delete set null,
  target_date date,
  archived boolean not null default false,
  sort int not null default 0,
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists goals_household_id_idx on public.goals (household_id);
create index if not exists goals_account_id_idx   on public.goals (account_id);
create index if not exists goals_created_by_idx   on public.goals (created_by);

alter table public.goals enable row level security;
drop policy if exists goals_read on public.goals;
drop policy if exists goals_write on public.goals;
drop policy if exists goals_update on public.goals;
drop policy if exists goals_delete on public.goals;
create policy goals_read   on public.goals for select to authenticated using (is_member(household_id));
create policy goals_write  on public.goals for insert to authenticated with check (can_edit(household_id));
create policy goals_update on public.goals for update to authenticated using (can_edit(household_id)) with check (can_edit(household_id));
create policy goals_delete on public.goals for delete to authenticated using (can_edit(household_id));

-- ---------- 2. Notification settings (one row per person) ----------
create table if not exists public.notify_prefs (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  household_id uuid not null references public.households(id) on delete cascade,
  bills boolean not null default true,
  bill_days int not null default 2 check (bill_days between 0 and 14),
  budgets boolean not null default true,
  large boolean not null default true,
  large_amount numeric(12,2) not null default 200,
  lang text not null default 'en' check (lang in ('en','ru')),
  tz text not null default 'America/Halifax',
  updated_at timestamptz not null default now()
);
create index if not exists notify_prefs_household_id_idx on public.notify_prefs (household_id);
alter table public.notify_prefs enable row level security;
drop policy if exists notify_prefs_own on public.notify_prefs;
create policy notify_prefs_own on public.notify_prefs for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and is_member(household_id));

-- ---------- 3. Phones that receive push ----------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  household_id uuid not null references public.households(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_id_idx      on public.push_subscriptions (user_id);
create index if not exists push_subscriptions_household_id_idx on public.push_subscriptions (household_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_subscriptions_own on public.push_subscriptions;
create policy push_subscriptions_own on public.push_subscriptions for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and is_member(household_id));

-- ---------- 4. Server-only tables (no access rules = only the server can read them) ----------
-- Alerts already sent, so each one goes out once.
create table if not exists public.notify_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.notify_log enable row level security;
-- The push key pair. send-alerts makes it on its first run.
create table if not exists public.push_config (
  id int primary key default 1 check (id = 1),
  public_key text not null,
  private_key text not null,
  subject text not null default 'https://budget-control-bay.vercel.app',
  created_at timestamptz not null default now()
);
alter table public.push_config enable row level security;
revoke all on public.notify_log, public.push_config from anon, authenticated;

-- The public half of the push key, for the app to subscribe a phone (null until send-alerts has run once).
create or replace function public.push_public_key() returns text
language sql stable security definer set search_path = public as $$
  select public_key from push_config where id = 1;
$$;
revoke execute on function public.push_public_key() from public, anon;
grant  execute on function public.push_public_key() to authenticated, service_role;

-- ---------- 5. Alerts to send now ----------
-- Same rules as src/lib/alerts.ts in the app. Only for people with at least one phone subscribed.
create or replace function public.alerts_due()
returns table (user_id uuid, key text, kind text, subject text, amount numeric, currency text, due date, pct int, url text, lang text)
language sql stable security definer set search_path = public as $$
with p as (
  select np.*, (now() at time zone np.tz)::date as today
  from notify_prefs np
  join household_members m on m.user_id = np.user_id and m.household_id = np.household_id
  where exists (select 1 from push_subscriptions s where s.user_id = np.user_id)
),
-- recurring bills due within bill_days (or overdue)
bills as (
  select p.user_id, 'bill:' || r.id || ':' || r.next_date as key, 'bill' as kind, r.name as subject,
         r.amount, r.currency::text, r.next_date as due, null::int as pct, '/bills' as url, p.lang
  from p join recurring r on r.household_id = p.household_id
  where p.bills and r.active and r.direction <> 'income' and r.next_date <= p.today + p.bill_days
),
-- credit payments: this month's planned payment not yet paid, due within bill_days
credit as (
  select p.user_id, p.today, p.bill_days, p.lang, a.id, a.name, a.currency::text as currency, a.payment_day,
         coalesce(a.installment_amount, a.min_payment, 0) as planned_raw,
         a.opening_balance + coalesce((
           select sum(case when t.account_id = a.id and t.direction = 'income' then -t.amount
                           when t.account_id = a.id then t.amount
                           else -t.amount end)
           from transactions t
           where (t.account_id = a.id or (t.direction = 'transfer' and t.to_account_id = a.id))
             and t.txn_date >= a.opening_date and t.txn_date <= p.today), 0) as balance,
         coalesce((select sum(t.amount) from transactions t
                   where t.direction = 'transfer' and t.to_account_id = a.id
                     and date_trunc('month', t.txn_date) = date_trunc('month', p.today::timestamp)), 0) as paid
  from p join accounts a on a.household_id = p.household_id
  where p.bills and not a.archived and a.payment_day is not null
    and a.kind in ('credit_card','line_of_credit','loan','financing')
),
credit_due as (
  select c.*, make_date(extract(year from c.today)::int, extract(month from c.today)::int,
           least(c.payment_day, extract(day from (date_trunc('month', c.today::timestamp) + interval '1 month - 1 day'))::int)) as due_date,
         greatest(0, least(c.planned_raw, c.balance) - c.paid) as remaining
  from credit c
),
credit_alerts as (
  select user_id, 'bill:credit:' || id || ':' || due_date as key, 'bill' as kind, name as subject,
         round(remaining, 2) as amount, currency, due_date as due, null::int as pct, '/bills' as url, lang
  from credit_due
  where remaining > 0 and planned_raw > 0 and balance > 0 and due_date <= today + bill_days
),
-- spending per category this month (split bills count each part), in CAD
parts as (
  select p.user_id, coalesce((s.part->>'category_id')::uuid, t.category_id) as category_id,
         coalesce((s.part->>'amount')::numeric, t.amount) * coalesce(t.fx_rate, 1) as amt
  from p join transactions t on t.household_id = p.household_id
  left join lateral (
    select part from jsonb_array_elements(case when jsonb_typeof(t.splits) = 'array' and jsonb_array_length(t.splits) > 1 then t.splits else '[]'::jsonb end) part
  ) s on true
  where p.budgets and t.direction = 'expense'
    and date_trunc('month', t.txn_date) = date_trunc('month', p.today::timestamp)
),
spent as (select user_id, category_id, sum(amt) as spent from parts group by 1, 2),
budget_lines as (
  select p.user_id, p.today, p.lang, c.id as category_id, case when p.lang = 'ru' then c.name_ru else c.name_en end as cname,
         b.amount as lim, coalesce(sp.spent, 0) as spent
  from p join budgets b on b.household_id = p.household_id and b.month = date_trunc('month', p.today::timestamp)::date and b.amount > 0
  join categories c on c.id = b.category_id and not c.archived and c.kind <> 'income'
  left join spent sp on sp.user_id = p.user_id and sp.category_id = b.category_id
  where p.budgets
),
budget_alerts as (
  select user_id,
         case when spent > lim + 0.004 then 'budget_over:' else 'budget_warn:' end || category_id || ':' || to_char(today, 'YYYY-MM') as key,
         case when spent > lim + 0.004 then 'budget_over' else 'budget_warn' end as kind,
         cname as subject, round(abs(lim - spent), 2) as amount, 'CAD' as currency, today as due,
         round(spent / lim * 100)::int as pct, '/budgets' as url, lang
  from budget_lines
  where spent / lim * 100 >= 80
),
-- large expenses in the last 3 days (your own typed entries are not announced to you)
large as (
  select p.user_id, 'large:' || t.id as key, 'large' as kind, coalesce(t.merchant, '') as subject,
         t.amount, t.currency::text, t.txn_date as due, null::int as pct, '/activity' as url, p.lang
  from p join transactions t on t.household_id = p.household_id
  where p.large and p.large_amount > 0 and t.direction = 'expense'
    and t.txn_date between p.today - 3 and p.today
    and t.amount * coalesce(t.fx_rate, 1) >= p.large_amount
    and not (t.member_user_id = p.user_id and t.source = 'manual')
),
everything as (
  select * from bills union all select * from credit_alerts union all select * from budget_alerts union all select * from large
)
select e.user_id, e.key, e.kind, e.subject, e.amount, e.currency, e.due, e.pct, e.url, e.lang
from everything e
where not exists (select 1 from notify_log l where l.user_id = e.user_id and l.key = e.key);
$$;
revoke execute on function public.alerts_due() from public, anon, authenticated;
grant  execute on function public.alerts_due() to service_role;

-- ---------- 6. Secret for the timer, and the timer itself ----------
-- send-alerts only runs when called with this secret (kept in Supabase Vault).
create or replace function public.alerts_secret_ok(p_secret text) returns boolean
language sql stable security definer set search_path = public, vault as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'alerts_cron_secret' and decrypted_secret = p_secret);
$$;
revoke execute on function public.alerts_secret_ok(text) from public, anon, authenticated;
grant  execute on function public.alerts_secret_ok(text) to service_role;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'alerts_cron_secret') then
    perform vault.create_secret(encode(gen_random_bytes(24), 'hex'), 'alerts_cron_secret', 'send-alerts timer');
  end if;
end $$;

-- Every 15 minutes: call the send-alerts edge function. Skipped with a notice if pg_cron / pg_net are not available.
do $$
begin
  create extension if not exists pg_cron;
  create extension if not exists pg_net;
  perform cron.unschedule(jobid) from cron.job where jobname = 'send-alerts';
  perform cron.schedule('send-alerts', '*/15 * * * *', $job$
    select net.http_post(
      url := 'https://kyhgoiitmeslslqoiqnv.supabase.co/functions/v1/send-alerts',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'alerts_cron_secret')),
      body := '{}'::jsonb,
      timeout_milliseconds := 20000);
  $job$);
exception when others then
  raise notice 'Timer not set up (%). Turn on pg_cron and pg_net under Database > Extensions, then run this file again.', sqlerrm;
end $$;
