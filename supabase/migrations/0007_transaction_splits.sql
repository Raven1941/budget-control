-- 0007: split one expense (one bill / one bank charge) across several categories.
-- Example: a Costco receipt of 214.67 = Groceries 146.20 + Household 49.98 + Health 18.49.
-- The transaction keeps its full amount (account balances and bank-alert matching do not change);
-- `splits` lists the parts and category_id holds the biggest part.
-- Safe to run more than once.

alter table public.transactions add column if not exists splits jsonb;

-- Keep splits honest: 2+ parts, each with a category of the same household and an amount > 0,
-- adding up exactly to the transaction amount; only expenses can be split.
create or replace function public.check_transaction_splits() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  part jsonb;
  total numeric := 0;
  n int;
begin
  if new.splits is null or jsonb_typeof(new.splits) = 'null' then
    new.splits := null;
    return new;
  end if;
  if jsonb_typeof(new.splits) <> 'array' then
    raise exception 'splits must be a list';
  end if;
  n := jsonb_array_length(new.splits);
  if n < 2 then
    -- one part is just a normal transaction
    if n = 1 then new.category_id := (new.splits->0->>'category_id')::uuid; end if;
    new.splits := null;
    return new;
  end if;
  if new.direction <> 'expense' then
    raise exception 'only expenses can be split';
  end if;
  for part in select * from jsonb_array_elements(new.splits) loop
    if (part->>'amount') is null or (part->>'amount')::numeric <= 0 then
      raise exception 'every split part needs an amount above zero';
    end if;
    if not exists (select 1 from public.categories c
                   where c.id = (part->>'category_id')::uuid and c.household_id = new.household_id) then
      raise exception 'split category not found in this household';
    end if;
    total := total + round((part->>'amount')::numeric, 2);
  end loop;
  if abs(total - new.amount) > 0.005 then
    raise exception 'split parts (%) must add up to the amount (%)', total, new.amount;
  end if;
  return new;
end $$;

drop trigger if exists transactions_check_splits on public.transactions;
create trigger transactions_check_splits
  before insert or update of splits, amount, direction on public.transactions
  for each row execute function public.check_transaction_splits();

-- Find transactions by any of their split categories quickly.
create index if not exists transactions_splits_gin on public.transactions using gin (splits jsonb_path_ops);
