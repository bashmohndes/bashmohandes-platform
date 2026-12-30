-- علومك — إصلاح ٥: الموسوعات العلمية المجانية (آمن للتشغيل أكثر من مرة)
-- الصقه كاملاً في Supabase SQL Editor ثم Run (بعد schema.sql والإصلاحات ٢-٤).
-- ماذا يفعل؟
-- ١) ينشئ جداول مصطلحات الموسوعات وسجل المصادر/التراخيص وسجل التحديثات.
-- ٢) القراءة: المصطلحات المنشورة فقط، وللحسابات المسجلة فقط (مجانية دون اشتراك)؛
--    الزائر غير المسجل لا يقرأ شيئاً من الخادم.
-- ٣) الكتابة والاعتماد والرفض والحذف وسجل المصادر: للمدير فقط عبر public.is_admin()
--    (المعرفة في schema.sql: مستخدم دوره admin في profiles).
-- ملحوظة: حزم المصطلحات المدمجة في التطبيق تعمل دون هذا الملف ودون اتصال؛
-- هذا الملف لازم لمصطلحات الخادم التي يضيفها/يعتمدها المدير من لوحته.

-- ١) الجداول
create table if not exists public.encyclopedia_terms(
  id serial primary key,
  encyclopedia text not null check(encyclopedia in ('medical','engineering','humanities')),
  specialty text not null,
  subfield text,
  en text not null,
  ar text not null,
  ipa text,
  pron text,
  def_en text,
  exp_ar text,
  ex_en text,
  ex_ar text,
  syn jsonb not null default '[]'::jsonb,
  ant jsonb not null default '[]'::jsonb,
  abbr text,
  related jsonb not null default '[]'::jsonb,
  formula text,
  level text check(level is null or level in ('basic','intermediate','advanced')),
  source text not null default 'محتوى أصلي — علومك',
  license text not null default 'Original content © OLOUMAK',
  verification text not null default 'pending'
    check(verification in ('pending','reviewed','rejected')),
  status text not null default 'pending'
    check(status in ('published','pending','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_at timestamptz);
create index if not exists encyclopedia_terms_pub_idx
  on public.encyclopedia_terms(encyclopedia, specialty, en) where status='published';
create index if not exists encyclopedia_terms_status_idx
  on public.encyclopedia_terms(status, created_at desc);

create table if not exists public.encyclopedia_sources(
  id serial primary key,
  name text not null unique,
  author text,
  url text,
  content_type text,
  license text,
  license_url text,
  verified_date date,
  commercial boolean,
  modify_translate boolean,
  attribution text,
  how text,
  reviewer text,
  status text not null default 'needs-review'
    check(status in ('approved','rejected','needs-review')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now());

create table if not exists public.encyclopedia_changelog(
  id serial primary key,
  version text not null unique,
  note text,
  created_at timestamptz not null default now());

-- تحديث updated_at تلقائياً عند أي تعديل
create or replace function public.encyclopedia_touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at=now(); return new; end $$;
drop trigger if exists encyclopedia_terms_touch on public.encyclopedia_terms;
create trigger encyclopedia_terms_touch before update on public.encyclopedia_terms
  for each row execute function public.encyclopedia_touch_updated_at();
drop trigger if exists encyclopedia_sources_touch on public.encyclopedia_sources;
create trigger encyclopedia_sources_touch before update on public.encyclopedia_sources
  for each row execute function public.encyclopedia_touch_updated_at();

-- ٢) الحماية RLS
alter table public.encyclopedia_terms enable row level security;
alter table public.encyclopedia_sources enable row level security;
alter table public.encyclopedia_changelog enable row level security;

revoke all on public.encyclopedia_terms from anon, public;
revoke all on public.encyclopedia_sources from anon, public;
revoke all on public.encyclopedia_changelog from anon, public;
grant select, insert, update, delete on public.encyclopedia_terms to authenticated;
grant select, insert, update, delete on public.encyclopedia_sources to authenticated;
grant select, insert, update, delete on public.encyclopedia_changelog to authenticated;
grant usage, select on sequence public.encyclopedia_terms_id_seq to authenticated;
grant usage, select on sequence public.encyclopedia_sources_id_seq to authenticated;
grant usage, select on sequence public.encyclopedia_changelog_id_seq to authenticated;

-- المصطلحات: المنشور يقرأه أي حساب مسجل (مجاناً، بلا اشتراك)؛ الباقي للمدير
drop policy if exists "encyclopedia published read" on public.encyclopedia_terms;
create policy "encyclopedia published read" on public.encyclopedia_terms
  for select to authenticated
  using (status='published' or public.is_admin());
drop policy if exists "encyclopedia admin write" on public.encyclopedia_terms;
create policy "encyclopedia admin write" on public.encyclopedia_terms
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- سجل المصادر والتراخيص: للمدير فقط قراءة وكتابة
drop policy if exists "encyclopedia sources admin" on public.encyclopedia_sources;
create policy "encyclopedia sources admin" on public.encyclopedia_sources
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- سجل التحديثات: للمدير فقط قراءة وكتابة
drop policy if exists "encyclopedia changelog admin" on public.encyclopedia_changelog;
create policy "encyclopedia changelog admin" on public.encyclopedia_changelog
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ٣) زرع سجل المصادر والتراخيص (نفس src/encyclopedia-sources.json — لا يكرر عند إعادة التشغيل)
insert into public.encyclopedia_sources
  (name, author, url, content_type, license, license_url, verified_date,
   commercial, modify_translate, attribution, how, reviewer, status) values
  ('محتوى علومك الأصلي', 'فريق علومك', null, 'مصطلحات وتعريفات مكتوبة أصلاً', 'Original content © OLOUMAK', null, '2026-12-30', true, true, '© علومك OLOUMAK', 'صياغة مستقلة دون نسخ', 'إدارة علومك', 'approved'),
  ('Creative Commons', 'Creative Commons', 'https://creativecommons.org/', 'إطار تراخيص', 'CC0 / CC BY / CC BY-SA (حسب المادة)', 'https://creativecommons.org/licenses/', null, null, null, 'حسب نوع الترخيص', 'يُفحص ترخيص كل مادة منفردة؛ يُرفض NC وND', null, 'needs-review'),
  ('WHO', 'World Health Organization', 'https://www.who.int/', 'مواد صحية', 'حسب المادة (غالباً CC BY-NC-SA)', 'https://www.who.int/about/policies/publishing/copyright', null, false, null, 'WHO', 'لا يُستخدم أي محتوى NC دون إذن تجاري مكتوب', null, 'needs-review'),
  ('WHO ICD-11', 'World Health Organization', 'https://icd.who.int/', 'تصنيف الأمراض', 'ترخيص خاص بـ WHO', 'https://icd.who.int/en/docs/icd11-license.pdf', null, null, null, 'WHO ICD-11', 'يحتاج مراجعة ترخيص مستقلة قبل أي دمج', null, 'needs-review'),
  ('Open Textbook Library', 'University of Minnesota', 'https://open.umn.edu/opentextbooks/', 'كتب مفتوحة', 'يختلف بكل كتاب', null, null, null, null, 'حسب الكتاب', 'يُفحص ترخيص كل كتاب منفردة', null, 'needs-review'),
  ('BCcampus OpenEd', 'BCcampus', 'https://opentextbc.ca/', 'كتب مفتوحة', 'يختلف بكل كتاب', null, null, null, null, 'حسب الكتاب', 'يُفحص ترخيص كل كتاب منفردة', null, 'needs-review'),
  ('Wikidata', 'Wikimedia Foundation', 'https://www.wikidata.org/', 'بيانات منظمة', 'CC0 للبيانات المنظمة', 'https://www.wikidata.org/wiki/Wikidata:Licensing', null, true, true, 'غير مطلوب قانوناً لـ CC0', 'بيانات فقط، لا نصوص موسوعية منسوخة', null, 'needs-review')
on conflict (name) do nothing;

-- ٤) سجل التحديثات: الإصدار الأول
insert into public.encyclopedia_changelog(version, note) values
  ('1.0', 'إطلاق الموسوعات العلمية المجانية في علومك: طبية وهندسية وأدبية/إدارية/اقتصادية — محتوى أصلي بصياغة مستقلة، مجاناً لكل حساب مسجل دون اشتراك.')
on conflict (version) do nothing;
