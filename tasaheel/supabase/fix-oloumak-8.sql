-- علومك 3.3 — إصلاح صلاحيات الكليات (المرحلة 1 من منظومة علومك)
-- الصقه كاملاً في Supabase SQL Editor ثم Run (آمن للتشغيل أكثر من مرة).
-- لا يغير الأسعار ولا الدفع ولا البيانات؛ يربط الاشتراك بكليته حتى لا يفتح
-- تغييرُ كلية الملف الشخصي بعد القبول كليةً أخرى، ويقفل الشرح الكامل
-- لعناصر المراجع على الخادم عن غير المشترك في الكلية (المعاينة عناوين فقط).

-- 1) ربط كل اشتراك بالكلية التي اشتراها الطالب
alter table public.subscriptions add column if not exists college text;
update public.subscriptions s set college = pr.college
  from public.profiles pr
 where pr.id = s.user_id and s.college is null and pr.college is not null;
create index if not exists subscriptions_college_idx
  on public.subscriptions(user_id, college, status);

-- 2) صلاحية الكلية من الاشتراك نفسه لا من كلية الملف القابلة للتغيير
create or replace function public.has_college_access(p_college text)
returns boolean language sql stable security definer set search_path=public as $$
  select public.is_admin() or exists(
    select 1 from public.subscriptions s
    left join public.profiles pr on pr.id = s.user_id
    where s.user_id = auth.uid()
      and coalesce(s.college, pr.college) = p_college
      and s.status = 'approved'
      and (s.expires_at is null or s.expires_at > now()));
$$;
grant execute on function public.has_college_access(text) to authenticated;

-- 3) تسجيل الكلية لحظة طلب الاشتراك، وتثبيتها لحظة القبول
create or replace function public.submit_subscription(
  p_amount int, p_receipt_url text, p_method text default null, p_reference text default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_id int; v_college text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if coalesce(trim(p_receipt_url),'') = '' then raise exception 'receipt required'; end if;
  if p_amount is distinct from public.subscription_price() then
    raise exception 'amount must equal current price %', public.subscription_price();
  end if;
  if exists(select 1 from public.subscriptions
             where user_id = auth.uid() and status = 'pending') then
    raise exception 'a payment request is already pending review';
  end if;
  select college into v_college from public.profiles where id = auth.uid();
  insert into public.subscriptions(user_id, amount, receipt_url, status,
                                   payment_method, reference, college)
    values(auth.uid(), p_amount, p_receipt_url, 'pending', p_method, p_reference, v_college)
    returning id into v_id;
  return jsonb_build_object('id', v_id, 'status', 'pending', 'college', v_college);
end $$;
grant execute on function public.submit_subscription(int,text,text,text) to authenticated;

create or replace function public.approve_payment(
  p_id int, p_approve boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare r record; v_expires timestamptz; v_college text;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select * into r from public.subscriptions where id = p_id for update;
  if not found then raise exception 'payment not found'; end if;
  if r.status <> 'pending' then raise exception 'payment already decided'; end if;
  if p_approve then
    select college into v_college from public.profiles where id = r.user_id;
    select max(expires_at) into v_expires from public.subscriptions
      where user_id = r.user_id and status = 'approved' and expires_at > now()
        and coalesce(college, v_college) = coalesce(r.college, v_college);
    v_expires := coalesce(v_expires, now()) + make_interval(days => public.subscription_days());
    update public.subscriptions
       set status = 'approved', expires_at = v_expires,
           college = coalesce(college, v_college),
           decided_at = now(), decided_by = auth.uid(), note = p_note
     where id = p_id;
    return jsonb_build_object('id', p_id, 'status', 'approved',
      'expires_at', v_expires, 'college', coalesce(r.college, v_college));
  else
    update public.subscriptions
       set status = 'rejected', decided_at = now(),
           decided_by = auth.uid(), note = p_note
     where id = p_id;
    return jsonb_build_object('id', p_id, 'status', 'rejected');
  end if;
end $$;
grant execute on function public.approve_payment(int,boolean,text) to authenticated;

-- 4) منع تغيير الكلية أثناء اشتراك معتمد سارٍ أو طلب قيد المراجعة
--    (المدير يستطيع التغيير؛ والطالب يغيّر بحرية قبل الاشتراك وبعد الانتهاء)
create or replace function public.guard_profile() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is not null
     and coalesce(current_setting('request.jwt.claim.role', true),'') <> 'service_role'
     and coalesce(current_setting('app.grading', true),'') <> '1'
     and not public.is_admin() then
    if new.role is distinct from old.role then raise exception 'role change forbidden'; end if;
    if new.level is distinct from old.level then raise exception 'level change forbidden'; end if;
    if new.college is distinct from old.college and exists(
         select 1 from public.subscriptions s where s.user_id = old.id
           and (s.status = 'pending'
                or (s.status = 'approved'
                    and (s.expires_at is null or s.expires_at > now()))))
      then raise exception 'college locked during active subscription';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_profile_trg on public.profiles;
create trigger guard_profile_trg before update on public.profiles
  for each row execute function public.guard_profile();

-- 5) كورسات/دروس/مصطلحات الكلية: الصلاحية من اشتراك الكلية نفسه
drop policy if exists "published courses read" on public.courses;
create policy "published courses read" on public.courses for select using (
  status = 'published' and (is_free or public.is_admin()
    or (college is null and public.has_active_subscription())
    or (college is not null and public.has_college_access(college))));

drop policy if exists "published lessons read" on public.lessons;
create policy "published lessons read" on public.lessons for select using (
  status = 'published' and exists(select 1 from public.courses c
    where c.id = course_id and c.status = 'published'
      and (c.is_free or public.is_admin()
           or (c.college is null and public.has_active_subscription())
           or (c.college is not null and public.has_college_access(c.college)))));

drop policy if exists "published terms read" on public.terms;
create policy "published terms read" on public.terms for select using (
  status = 'published' and exists(select 1 from public.lessons l
    join public.courses c on c.id = l.course_id
    where l.id = lesson_id and l.status = 'published' and c.status = 'published'
      and (c.is_free or public.is_admin()
           or (c.college is null and public.has_active_subscription())
           or (c.college is not null and public.has_college_access(c.college)))));

create or replace function public.get_lesson(p_lesson_id int) returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare r record;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select l.id, l.title, l.body, c.is_free, c.college into r
    from public.lessons l join public.courses c on c.id = l.course_id
   where l.id = p_lesson_id and l.status = 'published' and c.status = 'published';
  if not found then raise exception 'lesson not published'; end if;
  if not r.is_free and not public.is_admin()
     and not ((r.college is null and public.has_active_subscription())
              or (r.college is not null and public.has_college_access(r.college))) then
    raise exception 'paid lesson: active subscription for your college required';
  end if;
  return jsonb_build_object('id', r.id, 'title', r.title, 'body', r.body, 'is_free', r.is_free);
end $$;
grant execute on function public.get_lesson(int) to authenticated;

create or replace function public.mark_lesson_complete(p_lesson_id int)
returns void language plpgsql security definer set search_path=public as $$
declare v_free boolean; v_college text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select c.is_free, c.college into v_free, v_college
    from public.lessons l join public.courses c on c.id = l.course_id
   where l.id = p_lesson_id and l.status = 'published' and c.status = 'published';
  if not found then raise exception 'lesson not published'; end if;
  if not v_free and not public.is_admin()
     and not ((v_college is null and public.has_active_subscription())
              or (v_college is not null and public.has_college_access(v_college))) then
    raise exception 'paid lesson: active subscription for your college required';
  end if;
  insert into public.lesson_progress(user_id, lesson_id)
    values(auth.uid(), p_lesson_id) on conflict do nothing;
end $$;
grant execute on function public.mark_lesson_complete(int) to authenticated;

-- 6) عناصر المراجع على الخادم: الشرح الكامل لمشترك الكلية أو المدير فقط.
--    غير المشترك يرى المعاينة (عنوان وترجمة) من الدالة التالية فقط.
drop policy if exists "college refs read" on public.encyclopedia_terms;
drop policy if exists "encyclopedia published read" on public.encyclopedia_terms;
create policy "college refs read" on public.encyclopedia_terms for select
  using (auth.uid() is not null and (
    public.is_admin()
    or (status = 'published'
        and (college is null or public.has_college_access(college)))));

create or replace function public.get_college_term_preview(p_college text default null)
returns table(id int, en text, ar text, college text, department text,
              specialty text, type text)
language sql stable security definer set search_path=public as $$
  select t.id, t.en, t.ar, t.college, t.department, t.specialty, t.type
    from public.encyclopedia_terms t
   where auth.uid() is not null and t.status = 'published'
     and (p_college is null or t.college = p_college)
   order by t.en;
$$;
grant execute on function public.get_college_term_preview(text) to authenticated;

-- 7) حالة اشتراكي تُرجع الكلية المشتراة أيضاً (توافق مع الواجهة الحالية)
create or replace function public.my_subscription() returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare r record;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select status, amount, expires_at, created_at, college into r
    from public.subscriptions
   where user_id = auth.uid() order by created_at desc limit 1;
  if not found then
    return jsonb_build_object('status','none','price',public.subscription_price(),
      'currency','SDG','days',public.subscription_days());
  end if;
  return jsonb_build_object('status',
      case when r.status='approved' and r.expires_at <= now() then 'expired' else r.status end,
    'amount', r.amount, 'expires_at', r.expires_at, 'college', r.college,
    'days_left', case when r.expires_at is null then null
      else greatest(0, ceil(extract(epoch from (r.expires_at - now()))/86400))::int end,
    'expiring_soon', r.status='approved' and r.expires_at > now()
      and r.expires_at <= now() + interval '3 days',
    'price', public.subscription_price(), 'currency','SDG',
    'days', public.subscription_days());
end $$;
grant execute on function public.my_subscription() to authenticated;

-- 8) سجل تحديث
do $$
begin
  if to_regclass('public.encyclopedia_changelog') is not null then
    insert into public.encyclopedia_changelog(version, note)
    select '3.3', 'منظومة علومك مراحل 1-3: ربط الاشتراك بالكلية وقفل شرح المراجع على الخادم'
    where not exists(select 1 from public.encyclopedia_changelog where version='3.3');
  end if;
end $$;
