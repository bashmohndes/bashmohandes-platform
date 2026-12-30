-- علومك 2.7 — إعادة هيكلة المراجع داخل الكليات والأقسام
-- الصقه كاملاً في Supabase SQL Editor ثم Run (آمن للتشغيل أكثر من مرة)
-- اشتراك الكلية الواحدة يفتح كل أقسامها وتخصصاتها ومراجعها؛ لا رسوم إضافية داخل الكلية.

-- 1) أعمدة الكلية/القسم/النوع لعناصر المراجع
alter table public.encyclopedia_terms add column if not exists college text;
alter table public.encyclopedia_terms add column if not exists department text;
alter table public.encyclopedia_terms add column if not exists type text default 'term';
alter table public.encyclopedia_terms add column if not exists formula text;
create index if not exists enc_terms_college_idx on public.encyclopedia_terms(college,department);

-- 2) هل للطالب اشتراك معتمد سارٍ في كليته المختارة؟
create or replace function public.has_college_access(p_college text)
returns boolean language sql stable security definer set search_path=public as $$
  select public.is_admin() or exists(
    select 1 from public.profiles pr
    join public.subscriptions s on s.user_id=pr.id
    where pr.id=auth.uid() and pr.college=p_college
      and s.status='approved' and (s.expires_at is null or s.expires_at>now()));
$$;
grant execute on function public.has_college_access(text) to authenticated;

-- 3) قراءة عناصر المراجع: العنوان/الترجمة معاينة للمسجلين،
--    والشرح الكامل من الخادم للمشترك في الكلية أو المدير فقط.
--    (المحتوى المدمج في التطبيق يطبق نفس القاعدة في الواجهة.)
drop policy if exists "enc terms read published" on public.encyclopedia_terms;
drop policy if exists "college refs read" on public.encyclopedia_terms;
create policy "college refs read" on public.encyclopedia_terms for select
  using (auth.uid() is not null and (
    public.is_admin()
    or status='published'
  ));
-- ملاحظة: إخفاء الشرح عن غير المشترك يتم في التطبيق للمعاينة،
-- والدالة التالية تعطي الشرح الكامل من الخادم للمشترك فقط:
create or replace function public.get_college_term(p_id int)
returns setof public.encyclopedia_terms
language sql stable security definer set search_path=public as $$
  select * from public.encyclopedia_terms t
  where t.id=p_id and t.status='published'
    and (public.is_admin() or t.college is null or public.has_college_access(t.college));
$$;
grant execute on function public.get_college_term(int) to authenticated;

-- 4) عدّادات الاكتمال لكل كلية/قسم (هدف 700) للوحة المدير
create or replace function public.content_progress()
returns table(college text, department text, items bigint, reviewed bigint, pending bigint)
language sql stable security definer set search_path=public as $$
  select college, department, count(*),
    count(*) filter (where verification='reviewed'),
    count(*) filter (where status='pending')
  from public.encyclopedia_terms
  where public.is_admin()
  group by college, department order by college, department;
$$;
grant execute on function public.content_progress() to authenticated;

-- 5) سجل تحديث
insert into public.encyclopedia_changelog(version,note)
select '2.7','إعادة هيكلة المراجع داخل الكليات والأقسام — اشتراك الكلية يفتح كل أقسامها ومراجعها'
where not exists(select 1 from public.encyclopedia_changelog where version='2.7');
