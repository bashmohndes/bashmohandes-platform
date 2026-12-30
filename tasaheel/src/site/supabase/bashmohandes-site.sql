-- «باشمهندس» site: owner-only admin content (idempotent, safe to re-run)
-- Run once in Supabase SQL Editor. Same project as علومك: student signups
-- stay enabled for علومك; this site's writes are restricted to the owner
-- email by RLS, so other accounts can never edit site content.

create table if not exists public.site_items (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('device','article','literary','project','link')),
  title text not null,
  body text,
  url text,
  image_url text,
  file_url text,
  sort int not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.site_texts (
  key text primary key,
  value text,
  updated_at timestamptz not null default now()
);

alter table public.site_items enable row level security;
alter table public.site_texts enable row level security;

-- Owner check: JWT email claim. (auth.jwt() ->> 'email')
drop policy if exists site_items_public_read on public.site_items;
create policy site_items_public_read on public.site_items
  for select to anon, authenticated
  using (published = true or lower(coalesce(auth.jwt() ->> 'email','')) = 'yaserwd65@gmail.com');

drop policy if exists site_items_owner_write on public.site_items;
create policy site_items_owner_write on public.site_items
  for all to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email','')) = 'yaserwd65@gmail.com')
  with check (lower(coalesce(auth.jwt() ->> 'email','')) = 'yaserwd65@gmail.com');

drop policy if exists site_texts_public_read on public.site_texts;
create policy site_texts_public_read on public.site_texts
  for select to anon, authenticated using (true);

drop policy if exists site_texts_owner_write on public.site_texts;
create policy site_texts_owner_write on public.site_texts
  for all to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email','')) = 'yaserwd65@gmail.com')
  with check (lower(coalesce(auth.jwt() ->> 'email','')) = 'yaserwd65@gmail.com');

-- Storage bucket for images / PDF / APK: public read, owner-only write.
insert into storage.buckets (id, name, public)
values ('site-files', 'site-files', true)
on conflict (id) do update set public = true;

drop policy if exists site_files_public_read on storage.objects;
create policy site_files_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'site-files');

drop policy if exists site_files_owner_insert on storage.objects;
create policy site_files_owner_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'site-files'
    and lower(coalesce(auth.jwt() ->> 'email','')) = 'yaserwd65@gmail.com');

drop policy if exists site_files_owner_update on storage.objects;
create policy site_files_owner_update on storage.objects
  for update to authenticated
  using (bucket_id = 'site-files'
    and lower(coalesce(auth.jwt() ->> 'email','')) = 'yaserwd65@gmail.com')
  with check (bucket_id = 'site-files'
    and lower(coalesce(auth.jwt() ->> 'email','')) = 'yaserwd65@gmail.com');

drop policy if exists site_files_owner_delete on storage.objects;
create policy site_files_owner_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'site-files'
    and lower(coalesce(auth.jwt() ->> 'email','')) = 'yaserwd65@gmail.com');
