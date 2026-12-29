-- Phase 3 schema: Tasaheel only. Roles: student | admin. Generated content: draft until admin approval.
create table if not exists profiles(id uuid primary key references auth.users on delete cascade,
 name text, role text not null default 'student' check(role in ('student','admin')),
 college text, department text, level text default 'A1', created_at timestamptz default now());
create table if not exists colleges(id serial primary key, category text not null, name text not null unique);
create table if not exists departments(id serial primary key, college_id int references colleges on delete cascade, name text not null);
create table if not exists courses(id serial primary key, college text, department text, title text not null,
 level text, is_free boolean default false, status text default 'draft' check(status in ('draft','published')));
create table if not exists lessons(id serial primary key, course_id int references courses on delete cascade, title text, body jsonb, position int, status text not null default 'draft' check(status in ('draft','published')));
create table if not exists terms(id serial primary key, lesson_id int references lessons on delete cascade, data jsonb, status text not null default 'draft' check(status in ('draft','published')));
create table if not exists exams(id text primary key, level text, pass_mark int default 70);
create table if not exists questions(id text primary key, exam_id text references exams, q text, options jsonb);
create table if not exists answer_keys(question_id text primary key references questions, answer int, explain text);
create table if not exists attempts(id serial primary key, user_id uuid references profiles, exam_id text, score int, created_at timestamptz default now());
create table if not exists subscriptions(id serial primary key, user_id uuid references profiles,
 amount int, receipt_url text, status text default 'pending' check(status in ('pending','approved','rejected','expired')), expires_at timestamptz);
create table if not exists wisdoms(id serial primary key, en text, ar text);
alter table profiles enable row level security;
alter table courses enable row level security;
alter table lessons enable row level security;
alter table terms enable row level security;
alter table exams enable row level security;
alter table questions enable row level security;
alter table answer_keys enable row level security;
alter table attempts enable row level security;
alter table subscriptions enable row level security;
alter table wisdoms enable row level security;
-- answer_keys: no client policy at all; server function (service role) only.
create policy "own profile read" on profiles for select using (auth.uid()=id);
create policy "own attempts read" on attempts for select using (auth.uid()=user_id);
create policy "own subscriptions read" on subscriptions for select using (auth.uid()=user_id);
create policy "published courses read" on courses for select using (status='published');
create policy "wisdoms read" on wisdoms for select using (true);

-- Phase 3: students read published content only; admin manages drafts/approval.
create or replace function public.is_admin() returns boolean language sql stable as
$$ select exists(select 1 from profiles where id=auth.uid() and role='admin') $$;
create policy "published lessons read" on lessons for select using (
  status='published' and exists(select 1 from courses c where c.id=course_id and c.status='published'));
create policy "published terms read" on terms for select using (
  status='published' and exists(select 1 from lessons l join courses c on c.id=l.course_id
    where l.id=lesson_id and l.status='published' and c.status='published'));
create policy "admin courses all" on courses for all using (public.is_admin()) with check (public.is_admin());
create policy "admin lessons all" on lessons for all using (public.is_admin()) with check (public.is_admin());
create policy "admin terms all" on terms for all using (public.is_admin()) with check (public.is_admin());

-- ===== Phase 4: exams + RLS hardening =====
alter table exams add column if not exists status text not null default 'draft' check(status in ('draft','published'));
alter table exams add column if not exists next_level text;
alter table attempts add column if not exists passed boolean not null default false;
alter table attempts add column if not exists total int;
create table if not exists lesson_progress(
  user_id uuid not null references profiles on delete cascade,
  lesson_id int not null references lessons on delete cascade,
  completed_at timestamptz not null default now(),
  primary key(user_id, lesson_id));
alter table colleges enable row level security;
alter table departments enable row level security;
alter table lesson_progress enable row level security;
create policy "structure read" on colleges for select using (true);
create policy "departments read" on departments for select using (true);
create policy "own progress read" on lesson_progress for select using (auth.uid()=user_id);
-- No client insert/update/delete on lesson_progress, attempts, subscriptions, answer_keys:
-- writes happen only through security-definer functions / service role below.

-- Profile: student may create own profile as student only, and edit name/college/department.
create policy "own profile insert" on profiles for insert
  with check (auth.uid()=id and role='student');
create policy "own profile update" on profiles for update
  using (auth.uid()=id) with check (auth.uid()=id);
create or replace function public.guard_profile() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is not null
     and coalesce(current_setting('request.jwt.claim.role', true),'') <> 'service_role'
     and coalesce(current_setting('app.grading', true),'') <> '1'
     and not public.is_admin() then
    if new.role is distinct from old.role then raise exception 'role change forbidden'; end if;
    if new.level is distinct from old.level then raise exception 'level change forbidden'; end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_profile_trg on profiles;
create trigger guard_profile_trg before update on profiles
  for each row execute function public.guard_profile();

-- Published exams/questions readable; answer_keys has NO policy (server only).
create policy "published exams read" on exams for select using (status='published' or public.is_admin());
create policy "published questions read" on questions for select using (
  exists(select 1 from exams e where e.id=exam_id and (e.status='published' or public.is_admin())));
create policy "admin exams all" on exams for all using (public.is_admin()) with check (public.is_admin());
create policy "admin questions all" on questions for all using (public.is_admin()) with check (public.is_admin());
create policy "admin attempts read" on attempts for select using (public.is_admin());
create policy "admin subscriptions all" on subscriptions for all using (public.is_admin()) with check (public.is_admin());
create policy "admin profiles read" on profiles for select using (public.is_admin());

-- Mark a published lesson complete (server-checked).
create or replace function public.mark_lesson_complete(p_lesson_id int)
returns void language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if not exists(select 1 from lessons l join courses c on c.id=l.course_id
    where l.id=p_lesson_id and l.status='published' and c.status='published') then
    raise exception 'lesson not published';
  end if;
  insert into lesson_progress(user_id, lesson_id) values(auth.uid(), p_lesson_id)
  on conflict do nothing;
end $$;

-- Exam unlock: all published lessons of the level's course(s) completed.
create or replace function public.exam_unlocked(p_exam_id text)
returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from exams e where e.id=p_exam_id and e.status='published')
   and not exists(
     select 1 from lessons l join courses c on c.id=l.course_id
     join exams e on e.id=p_exam_id
     where c.level=e.level and c.status='published' and l.status='published'
       and not exists(select 1 from lesson_progress p
         where p.user_id=auth.uid() and p.lesson_id=l.id))
   and exists(
     select 1 from lessons l join courses c on c.id=l.course_id
     join exams e on e.id=p_exam_id
     where c.level=e.level and c.status='published' and l.status='published')
$$;

-- Questions WITHOUT answers, only when unlocked.
create or replace function public.get_exam_questions(p_exam_id text)
returns table(id text, q text, options jsonb)
language plpgsql stable security definer set search_path=public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if not public.exam_unlocked(p_exam_id) then raise exception 'exam locked: finish all level lessons first'; end if;
  return query select qq.id, qq.q, qq.options from questions qq where qq.exam_id=p_exam_id order by qq.id;
end $$;

-- Grading on the server from answer_keys; answers/explanations returned only after submission.
create or replace function public.grade_exam(p_exam_id text, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_total int; v_correct int; v_score int; v_pass int; v_next text; v_passed boolean; v_review jsonb;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if not public.exam_unlocked(p_exam_id) then raise exception 'exam locked: finish all level lessons first'; end if;
  select pass_mark, next_level into v_pass, v_next from exams where id=p_exam_id;
  select count(*) into v_total from questions where exam_id=p_exam_id;
  if v_total=0 then raise exception 'exam has no questions'; end if;
  select count(*) into v_correct from questions q join answer_keys k on k.question_id=q.id
    where q.exam_id=p_exam_id and (p_answers->>q.id)::int = k.answer;
  v_score := round(100.0*v_correct/v_total);
  v_passed := v_score >= coalesce(v_pass,70);
  insert into attempts(user_id, exam_id, score, total, passed)
    values(auth.uid(), p_exam_id, v_score, v_total, v_passed);
  if v_passed and v_next is not null then
    perform set_config('app.grading','1',true);
    update profiles set level=v_next where id=auth.uid();
  end if;
  select jsonb_agg(jsonb_build_object('question_id',q.id,'correct',(p_answers->>q.id)::int=k.answer,
      'answer',k.answer,'explain',k.explain) order by q.id)
    into v_review from questions q join answer_keys k on k.question_id=q.id where q.exam_id=p_exam_id;
  return jsonb_build_object('score',v_score,'correct',v_correct,'total',v_total,
    'passed',v_passed,'pass_mark',coalesce(v_pass,70),'next_level',case when v_passed then v_next end,
    'review',v_review);
end $$;
revoke all on function public.grade_exam(text,jsonb) from public;
grant execute on function public.grade_exam(text,jsonb) to authenticated;
grant execute on function public.get_exam_questions(text) to authenticated;
grant execute on function public.mark_lesson_complete(int) to authenticated;
grant execute on function public.exam_unlocked(text) to authenticated;

-- ===== Phase 5: subscription (35,000 SDG / 30 days, 90% paid, 10% free) =====
create table if not exists settings(key text primary key, value jsonb not null);
insert into settings(key,value) values
 ('subscription','{"academy":"تساهيل","monthly_price":35000,"currency":"SDG","paid_share":0.9,"days":30,"pass_mark":70}'::jsonb)
on conflict(key) do nothing;
alter table settings enable row level security;
create policy "settings read" on settings for select using (true);
create policy "admin settings all" on settings for all using (public.is_admin()) with check (public.is_admin());
create policy "admin wisdoms all" on wisdoms for all using (public.is_admin()) with check (public.is_admin());
create policy "admin colleges all" on colleges for all using (public.is_admin()) with check (public.is_admin());
create policy "admin departments all" on departments for all using (public.is_admin()) with check (public.is_admin());

alter table subscriptions add column if not exists payment_method text;
alter table subscriptions add column if not exists reference text;
alter table subscriptions add column if not exists note text;
alter table subscriptions add column if not exists created_at timestamptz not null default now();
alter table subscriptions add column if not exists decided_at timestamptz;
alter table subscriptions add column if not exists decided_by uuid references profiles;

create or replace function public.subscription_price() returns int
language sql stable security definer set search_path=public as
$$ select coalesce((value->>'monthly_price')::int,35000) from settings where key='subscription' $$;
create or replace function public.subscription_days() returns int
language sql stable security definer set search_path=public as
$$ select coalesce((value->>'days')::int,30) from settings where key='subscription' $$;

-- Active = approved and not yet expired. Expiry closes paid content automatically.
create or replace function public.has_active_subscription(p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from subscriptions
   where user_id=p_user and status='approved' and expires_at > now()) $$;

create or replace function public.my_subscription() returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare r record;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select status, amount, expires_at, created_at into r from subscriptions
   where user_id=auth.uid() order by created_at desc limit 1;
  if not found then
    return jsonb_build_object('status','none','price',public.subscription_price(),
      'currency','SDG','days',public.subscription_days());
  end if;
  return jsonb_build_object('status',
      case when r.status='approved' and r.expires_at<=now() then 'expired' else r.status end,
    'amount',r.amount,'expires_at',r.expires_at,
    'days_left',case when r.expires_at is null then null
      else greatest(0, ceil(extract(epoch from (r.expires_at-now()))/86400))::int end,
    'expiring_soon', r.status='approved' and r.expires_at>now()
      and r.expires_at <= now()+interval '3 days',
    'price',public.subscription_price(),'currency','SDG','days',public.subscription_days());
end $$;

-- Student submits transfer receipt; amount is checked against server price.
create or replace function public.submit_subscription(
  p_amount int, p_receipt_url text, p_method text default null, p_reference text default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_id int;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if coalesce(trim(p_receipt_url),'')='' then raise exception 'receipt required'; end if;
  if p_amount is distinct from public.subscription_price() then
    raise exception 'amount must equal current price %', public.subscription_price();
  end if;
  if exists(select 1 from subscriptions where user_id=auth.uid() and status='pending') then
    raise exception 'a payment request is already pending review';
  end if;
  insert into subscriptions(user_id,amount,receipt_url,status,payment_method,reference)
    values(auth.uid(),p_amount,p_receipt_url,'pending',p_method,p_reference)
    returning id into v_id;
  return jsonb_build_object('id',v_id,'status','pending');
end $$;

-- Admin accepts/rejects. Month starts at acceptance; renewal extends active expiry.
create or replace function public.approve_payment(
  p_id int, p_approve boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare r record; v_expires timestamptz;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select * into r from subscriptions where id=p_id for update;
  if not found then raise exception 'payment not found'; end if;
  if r.status<>'pending' then raise exception 'payment already decided'; end if;
  if p_approve then
    select max(expires_at) into v_expires from subscriptions
      where user_id=r.user_id and status='approved' and expires_at>now();
    v_expires := coalesce(v_expires, now()) + make_interval(days=>public.subscription_days());
    update subscriptions set status='approved', expires_at=v_expires,
      decided_at=now(), decided_by=auth.uid(), note=p_note where id=p_id;
    return jsonb_build_object('id',p_id,'status','approved','expires_at',v_expires);
  else
    update subscriptions set status='rejected', decided_at=now(),
      decided_by=auth.uid(), note=p_note where id=p_id;
    return jsonb_build_object('id',p_id,'status','rejected');
  end if;
end $$;

-- Housekeeping (admin or scheduler): mark lapsed approvals expired.
create or replace function public.expire_subscriptions() returns int
language plpgsql security definer set search_path=public as $$
declare n int;
begin
  if not public.is_admin()
     and coalesce(current_setting('request.jwt.claim.role',true),'')<>'service_role' then
    raise exception 'admin only';
  end if;
  update subscriptions set status='expired'
   where status='approved' and expires_at<=now();
  get diagnostics n=row_count; return n;
end $$;

-- Server-side paid-content gate: replace Phase 3 read policies.
drop policy if exists "published lessons read" on lessons;
create policy "published lessons read" on lessons for select using (
  status='published' and exists(select 1 from courses c where c.id=course_id
    and c.status='published'
    and (c.is_free or public.has_active_subscription() or public.is_admin())));
drop policy if exists "published terms read" on terms;
create policy "published terms read" on terms for select using (
  status='published' and exists(select 1 from lessons l join courses c on c.id=l.course_id
    where l.id=lesson_id and l.status='published' and c.status='published'
      and (c.is_free or public.has_active_subscription() or public.is_admin())));

-- Direct-link lesson fetch also goes through the same gate.
create or replace function public.get_lesson(p_lesson_id int) returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare r record;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select l.id,l.title,l.body,c.is_free into r
    from lessons l join courses c on c.id=l.course_id
   where l.id=p_lesson_id and l.status='published' and c.status='published';
  if not found then raise exception 'lesson not published'; end if;
  if not r.is_free and not public.has_active_subscription() and not public.is_admin() then
    raise exception 'paid lesson: active subscription required';
  end if;
  return jsonb_build_object('id',r.id,'title',r.title,'body',r.body,'is_free',r.is_free);
end $$;

-- Free/paid share of published courses (target: 10% free / 90% paid).
create or replace function public.content_share() returns jsonb
language sql stable security definer set search_path=public as $$
  select jsonb_build_object(
    'published',count(*),
    'free',count(*) filter (where is_free),
    'paid',count(*) filter (where not is_free),
    'free_share',case when count(*)=0 then null
      else round(count(*) filter (where is_free)::numeric/count(*),3) end)
  from courses where status='published'
$$;

-- Private receipts bucket: student uploads under own folder, admin reads all.
insert into storage.buckets(id,name,public) values('receipts','receipts',false)
on conflict(id) do nothing;
create policy "own receipt upload" on storage.objects for insert to authenticated
  with check (bucket_id='receipts' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "own receipt read" on storage.objects for select to authenticated
  using (bucket_id='receipts' and ((storage.foldername(name))[1]=auth.uid()::text
    or public.is_admin()));

grant execute on function public.has_active_subscription(uuid) to authenticated;
grant execute on function public.my_subscription() to authenticated;
grant execute on function public.submit_subscription(int,text,text,text) to authenticated;
grant execute on function public.approve_payment(int,boolean,text) to authenticated;
grant execute on function public.expire_subscriptions() to authenticated;
grant execute on function public.get_lesson(int) to authenticated;
grant execute on function public.content_share() to authenticated, anon;

-- Phase 5: completing a paid lesson also requires an active subscription.
create or replace function public.mark_lesson_complete(p_lesson_id int)
returns void language plpgsql security definer set search_path=public as $$
declare v_free boolean;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select c.is_free into v_free from lessons l join courses c on c.id=l.course_id
   where l.id=p_lesson_id and l.status='published' and c.status='published';
  if not found then raise exception 'lesson not published'; end if;
  if not v_free and not public.has_active_subscription() and not public.is_admin() then
    raise exception 'paid lesson: active subscription required';
  end if;
  insert into lesson_progress(user_id, lesson_id) values(auth.uid(), p_lesson_id)
  on conflict do nothing;
end $$;

-- ===== Supabase connect prep: auto-profile on signup + owner bootstrap =====
alter table profiles add column if not exists phone text;
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id,name,phone,college,department,role)
  values(new.id, new.raw_user_meta_data->>'name', new.raw_user_meta_data->>'phone',
         new.raw_user_meta_data->>'college', new.raw_user_meta_data->>'department','student')
  on conflict(id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
-- Backfill profiles for accounts created before this trigger existed.
insert into public.profiles(id,name,phone,college,department,role)
select id, raw_user_meta_data->>'name', raw_user_meta_data->>'phone',
       raw_user_meta_data->>'college', raw_user_meta_data->>'department','student'
from auth.users on conflict(id) do nothing;
