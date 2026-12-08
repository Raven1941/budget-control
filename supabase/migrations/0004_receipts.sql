-- Step 4: receipt archive. Photos and PDF invoices are read by AI (Supabase Edge Function "scan-receipt"),
-- checked by the user, then saved here with the store, date, totals and items, and linked to a transaction.
-- Run once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run. Safe to run again.

create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  transaction_id uuid references public.transactions(id) on delete set null,
  file_path text not null,                 -- in storage bucket "receipts": <household_id>/<uuid>.jpg|pdf
  file_type text not null default 'image/jpeg',
  doc_type text not null default 'receipt' check (doc_type in ('receipt','invoice','other')),
  merchant text,
  address text,
  purchase_date date,
  purchase_time text,
  currency char(3) not null default 'CAD',
  subtotal numeric(12,2),
  tax numeric(12,2),
  total numeric(12,2),
  payment_method text,
  card_last4 text,
  items jsonb not null default '[]'::jsonb, -- [{name, quantity, unit_price, total}]
  category_id uuid references public.categories(id) on delete set null,
  language text,
  note text,
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists receipts_household_date on public.receipts (household_id, purchase_date desc);
create index if not exists receipts_transaction on public.receipts (transaction_id);

alter table public.receipts enable row level security;
drop policy if exists receipts_read on public.receipts;
drop policy if exists receipts_write on public.receipts;
drop policy if exists receipts_update on public.receipts;
drop policy if exists receipts_delete on public.receipts;
create policy receipts_read on public.receipts for select using (is_member(household_id));
create policy receipts_write on public.receipts for insert with check (can_edit(household_id));
create policy receipts_update on public.receipts for update using (can_edit(household_id)) with check (can_edit(household_id));
create policy receipts_delete on public.receipts for delete using (can_edit(household_id));

-- ---------- Private storage for the photos / PDFs ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Files live under a folder named after the household id; only that family can read them, only editors can add or delete.
create or replace function public.receipt_folder_household(p_name text) returns uuid
language sql immutable as $$
  select case when split_part(p_name, '/', 1) ~ '^[0-9a-f-]{36}$' then split_part(p_name, '/', 1)::uuid end;
$$;

drop policy if exists receipts_files_read on storage.objects;
drop policy if exists receipts_files_insert on storage.objects;
drop policy if exists receipts_files_delete on storage.objects;
create policy receipts_files_read on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and is_member(receipt_folder_household(name)));
create policy receipts_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and can_edit(receipt_folder_household(name)));
create policy receipts_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and can_edit(receipt_folder_household(name)));
