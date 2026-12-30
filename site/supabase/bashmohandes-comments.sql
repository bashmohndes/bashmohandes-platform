-- «باشمهندس» follower comments (idempotent, safe to re-run)
-- Followers sign in with Google (Supabase Auth) and can ONLY comment.
-- Publishing/editing site content stays owner-only (existing RLS).
-- Comments are pending until the owner approves them in the admin panel.

create table if not exists public.site_comments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  body text not null check (char_length(btrim(body)) between 2 and 1000),
  status text not null default 'pending'
    check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);

create index if not exists site_comments_status_created_idx
  on public.site_comments (status, created_at desc);
create index if not exists site_comments_user_idx
  on public.site_comments (user_id, created_at desc);

alter table public.site_comments enable row level security;

-- Force pending on insert for everyone except the owner, and basic
-- anti-spam: at most 3 comments per user per minute.
create or replace function public.site_comments_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if lower(coalesce(auth.jwt() ->> 'email','')) <> 'yaserwd65@gmail.com' then
    new.status := 'pending';
    new.user_id := auth.uid();
    if (select count(*) from public.site_comments
        where user_id = auth.uid()
          and created_at > now() - interval '1 minute') >= 3 then
      raise exception 'rate_limited';
    end if;
  end if;
  new.body := btrim(new.body);
  return new;
end;
$$;

drop trigger if exists site_comments_guard_trg on public.site_comments;
create trigger site_comments_guard_trg
  before insert on public.site_comments
  for each row execute function public.site_comments_guard();

-- Read: approved comments are public; a follower also sees own comments
-- in any state; the owner sees everything.
drop policy if exists site_comments_read on public.site_comments;
create policy site_comments_read on public.site_comments
  for select to anon, authenticated
  using (
    status = 'approved'
    or user_id = auth.uid()
    or lower(coalesce(auth.jwt() ->> 'email','')) = 'yaserwd65@gmail.com'
  );

-- Insert: signed-in followers, own rows only, always pending.
drop policy if exists site_comments_insert on public.site_comments;
create policy site_comments_insert on public.site_comments
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and status = 'pending'
  );

-- Update (approve/reject): owner only.
drop policy if exists site_comments_owner_update on public.site_comments;
create policy site_comments_owner_update on public.site_comments
  for update to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email','')) = 'yaserwd65@gmail.com')
  with check (lower(coalesce(auth.jwt() ->> 'email','')) = 'yaserwd65@gmail.com');

-- Delete: own comment, or owner deletes any.
drop policy if exists site_comments_delete on public.site_comments;
create policy site_comments_delete on public.site_comments
  for delete to authenticated
  using (
    user_id = auth.uid()
    or lower(coalesce(auth.jwt() ->> 'email','')) = 'yaserwd65@gmail.com'
  );
