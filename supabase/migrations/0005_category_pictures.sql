-- 0005: your own categories with an emoji, a colour and an optional picture.
-- Run once in Supabase SQL Editor (after 0004). Safe to run again.

alter table public.categories add column if not exists icon text;          -- an emoji, e.g. '🐶'
alter table public.categories add column if not exists image_path text;    -- file in the 'category-images' bucket

-- Small square pictures (resized in the app to 256 px). Public read: the file names are random,
-- and pictures of a category are not private data. Only family editors can add or remove them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('category-images', 'category-images', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- First folder of the path is the household id (same helper as 0004, recreated here in case).
create or replace function public.receipt_folder_household(p_name text) returns uuid
language sql immutable as $$
  select case when split_part(p_name, '/', 1) ~ '^[0-9a-f-]{36}$' then split_part(p_name, '/', 1)::uuid end;
$$;

drop policy if exists category_images_insert on storage.objects;
drop policy if exists category_images_update on storage.objects;
drop policy if exists category_images_delete on storage.objects;
create policy category_images_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'category-images' and can_edit(receipt_folder_household(name)));
create policy category_images_update on storage.objects for update to authenticated
  using (bucket_id = 'category-images' and can_edit(receipt_folder_household(name)));
create policy category_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'category-images' and can_edit(receipt_folder_household(name)));
