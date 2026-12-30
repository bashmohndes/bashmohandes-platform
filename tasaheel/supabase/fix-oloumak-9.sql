-- علومك — إصلاح ٩: المكتبة الأكاديمية المركزية ومرجع الامتحانات ومفاتيح الإجابة
-- ============================================================================
-- خطوة مالك: الصق هذا الملف كاملاً في Supabase SQL Editor ثم Run.
-- المتطلبات قبل التشغيل: schema.sql ثم fix-oloumak-8.sql
--   (لأنه يعتمد على public.is_admin() وpublic.has_college_access(text)
--    وجداول profiles/lessons/colleges القائمة).
-- آمن لإعادة التشغيل أكثر من مرة: لا يحذف بيانات، ولا يغيّر أسعاراً أو دفعاً
-- أو اشتراكات، ولا يمس جداول المحتوى الحالية.
--
-- ماذا يبني؟
--   ١) academic_files: سجل توثيق كل ملف أكاديمي بحقوله العشرين + مسار
--      التخزين وبصمة SHA-256 والحجم والدرس المرتبط. غير المعتمد
--      (Approved for Commercial Use) لا يراه الطالب أبداً.
--   ٢) exam_repository: أسئلة الامتحانات فقط — بلا أي عمود إجابة إطلاقاً.
--   ٣) official_answer_key_repository: مفاتيح الإجابة في جدول منفصل تماماً،
--      RLS مفعّل وبلا أي سياسة قراءة وبلا أي صلاحية جدول لـ anon أو
--      authenticated (طالباً كان أو مديراً عبر API). الوصول الوحيد:
--      دوال security definer أدناه للتصحيح، والمالك عبر SQL Editor أو
--      service_role للإدخال والمراجعة. لا تُفعَّل FORCE RLS هنا عمداً،
--      لأن دوال التصحيح (مالكها postgres) تحتاج تجاوز RLS للوصول للمفاتيح.
--   ٤) grading_log: سجل كل عملية تصحيح (إجابات الطالب، الدرجة، نسخة
--      المفتاح، التغذية الراجعة). الطالب يرى نتائجه فقط.
--   ٥) library_changelog: سجل تغييرات ملفات المكتبة (يُكتب تلقائياً
--      بتريغر عند إنشاء/تعديل/تغيير حالة/حذف أي ملف) — للإدارة فقط.
--
-- الدوال (كلها security definer، للمستخدمين المسجلين فقط):
--   get_exam_questions(p_exam_id)  أسئلة بلا مفاتيح لمشترك كلية الامتحان
--                                  أو المدير. تنبيه: تستبدل الدالة القديمة
--                                  بنفس الاسم بشكل إرجاع موسّع يشمل الأعمدة
--                                  القديمة id/q/options، ومع fallback
--                                  للامتحانات القديمة (exams/questions)
--                                  بشرط exam_unlocked كما كان.
--   submit_exam(p_exam_id, p_answers) تصحيح خادمي للأسئلة الموضوعية
--                                  (mcq/true_false/fill_blank) بمطابقة مرنة
--                                  وبدائل مقبولة، وحفظ في grading_log،
--                                  وإرجاع الدرجة والتغذية الراجعة دون
--                                  كشف الإجابة الصحيحة أو خطوات الحل.
--                                  الأسئلة المقالية/غير الموضوعية أو ذات
--                                  المفتاح غير المعتمد لا تُصحَّح آلياً:
--                                  تُرجَع needs_review وتُستبعد من الدرجة
--                                  القصوى الآلية (max_score) مع إظهار
--                                  نقاطها في pending_review_points.
--   search_library(p_query)        بحث في المعتمد المنشور فقط، داخل كلية
--                                  اشتراك الطالب (has_college_access)
--                                  أو كل الكليات للمدير. استعلام فارغ =
--                                  تصفح معتمد الكلية (حتى ١٠٠ نتيجة).
--   library_progress()             للإدارة فقط: أعداد كل كلية بحسب الحالة
--                                  مقابل الهدف 650 ملفاً معتمداً.
--
-- صيغ البيانات المتفق عليها لبذرة لاحقة:
--   * حالة سؤال الامتحان للنشر للطالب: 'Published' أو 'Approved'
--     (والباقي: Draft / Under Review / Rejected / Needs Update).
--   * مفتاح الإجابة لا يُستخدم في التصحيح إلا إذا review_status='Approved'.
--   * p_answers كائن JSON: {"<question_id>": <إجابة>} حيث الإجابة قيمة
--     مفردة (رقم خيار يبدأ من صفر، أو حرف A/B/C/D أو أ/ب/ج/د، أو نص
--     الخيار، أو true/false، أو نص الفراغ) أو مصفوفة لفراغات متعددة.
--     تُقبل أيضاً صيغة مصفوفة [{"question_id": "...", "answer": ...}].
--   * correct_answer قيمة مفردة بنفس الصيغ أعلاه، أو مصفوفة بدائل
--     مقبولة؛ وaccepted_alternatives مصفوفة بدائل إضافية.
--   * options مصفوفة نصوص أو كائنات {"text": "..."}.
--   * college في كل الجداول الجديدة نص مطابق تماماً لقيمة كلية الاشتراك
--     (subscriptions.college / profiles.college) واسم الكلية في colleges،
--     وإلا لن تتطابق الصلاحيات ولا عدّادات التقدم.
--   * lesson_id / related_lesson_id كود درس منهج نصي (مثل bme-eng-01)،
--     لا مفتاح lessons التسلسلي؛ لذلك بلا مفتاح أجنبي.
--   * academic_files.kind: ‏'downloaded_file' يُحسب نحو هدف 650،
--     و'original_content' محتوى أصلي منشور لكنه لا يُحسب نحو الهدف.
--   * بذرة الأسئلة بلا status يجب أن تضع 'Published' صراحة عند الدمج،
--     وإلا بقيت Draft غير مرئية للطالب (الافتراضي الآمن).
--   * calculation/matching/definition/explain/case_study وغيرها لا
--     تُصحَّح آلياً هنا (إجاباتها نصية مركّبة)؛ تُرجَع needs_review
--     لمراجعة بشرية بمعايير المفتاح، ولا تدخل في max_score الآلي.
-- ============================================================================

-- ٠) فحص المتطلبات: رسالة واضحة بدل خطأ غامض إن شُغّل قبل أوانه
do $$
begin
  if to_regclass('public.profiles') is null
     or to_regclass('public.lessons') is null
     or to_regclass('public.colleges') is null
     or to_regprocedure('public.is_admin()') is null
     or to_regprocedure('public.has_college_access(text)') is null then
    raise exception 'fix-oloumak-9 requires schema.sql and fix-oloumak-8.sql first';
  end if;
end $$;

-- ============================================================================
-- ١) جدول ملفات المكتبة الأكاديمية — حقول التوثيق العشرون + بيانات الملف
-- ============================================================================
create table if not exists public.academic_files(
  -- حقول التوثيق العشرون (MASTER-ACADEMIC-LIBRARY.md)
  id                    text primary key,                 -- ١  المعرف
  title                 text not null,                    -- ٢  الاسم
  college               text not null,                    -- ٣  الكلية
  department            text,                             -- ٤  القسم
  specialty             text,                             -- ٥  التخصص
  classification        text,                             -- ٦  التصنيف التعليمي
  content_type          text,                             -- ٧  نوع المحتوى
  source_name           text,                             -- ٨  المصدر الأصلي
  author_publisher      text,                             -- ٩  المؤلف/الناشر
  source_url            text,                             -- ١٠ رابط المصدر
  published_date        date,                             -- ١١ تاريخ النشر
  acquired_date         date,                             -- ١٢ تاريخ الحصول
  license_type          text,                             -- ١٣ نوع الترخيص
  license_url           text,                             -- ١٤ رابط/نسخة شروط الترخيص
  attribution           text,                             -- ١٥ شروط الإسناد
  commercial_allowed    boolean not null default false,   -- ١٦ سماح تجاري
  redistribution_allowed boolean not null default false,  -- ١٧ سماح إعادة توزيع
  derivatives_allowed   boolean not null default false,   -- ١٨ سماح تعديل/اشتقاق
  verification_status   text not null default 'Discovered' -- ١٩ حالة التحقق
    check (verification_status in (
      'Discovered', 'Downloaded', 'License Pending', 'Under Review',
      'Verified', 'Approved for Commercial Use', 'Rejected', 'Needs Update')),
  last_reviewed         date,                             -- ٢٠ آخر مراجعة
  -- بيانات الملف نفسه داخل البنية الخلفية
  file_path             text,
  sha256                text unique
    check (sha256 is null or sha256 ~ '^[0-9a-fA-F]{64}$'),
  size_bytes            bigint check (size_bytes is null or size_bytes >= 0),
  related_lesson_id     text,  -- كود درس المنهج (مثل bme-eng-01) لا مفتاح lessons التسلسلي
  kind                  text,  -- downloaded_file / original_content (الأصلي لا يُحسب نحو 650)
  item_count            int check (item_count is null or item_count >= 0),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  -- لا اعتماد تجاري دون سماح تجاري صريح في الترخيص
  check (verification_status <> 'Approved for Commercial Use'
         or commercial_allowed)
);
create index if not exists academic_files_college_idx
  on public.academic_files(college, department, verification_status);
create index if not exists academic_files_status_idx
  on public.academic_files(verification_status, college);
create index if not exists academic_files_lesson_idx
  on public.academic_files(related_lesson_id)
  where related_lesson_id is not null;
-- بحث نصي كامل (simple: بلا تجذيع، يناسب العربية والإنجليزية معاً)
create index if not exists academic_files_search_idx
  on public.academic_files using gin (to_tsvector('simple',
    coalesce(title,'') || ' ' || coalesce(college,'') || ' ' ||
    coalesce(department,'') || ' ' || coalesce(specialty,'') || ' ' ||
    coalesce(classification,'') || ' ' || coalesce(content_type,'') || ' ' ||
    coalesce(source_name,'') || ' ' || coalesce(author_publisher,'')));

-- ============================================================================
-- ٢) مرجع الامتحانات — أسئلة فقط، بلا أي عمود إجابة
-- ============================================================================
create table if not exists public.exam_repository(
  id          text primary key,
  exam_id     text not null,
  lesson_id   text,  -- كود درس المنهج (مثل bme-eng-01) لا مفتاح lessons التسلسلي
  college     text not null,
  department  text,
  subject     text,
  unit        text,
  level       text,
  difficulty  text,
  qtype       text not null,
  prompt_en   text,
  prompt_ar   text,
  options     jsonb default '[]'::jsonb,  -- مصفوفة، أو كائن {left,right} للمطابقة، أو null
  points      numeric(6,2) not null default 1 check (points > 0),
  status      text not null default 'Draft'
    check (status in ('Draft', 'Under Review', 'Approved',
                      'Published', 'Rejected', 'Needs Update')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (prompt_en is not null or prompt_ar is not null)
);
-- يلزم للمفتاح الأجنبي المركّب في جدول المفاتيح (سؤال + امتحانه معاً)
create unique index if not exists exam_repository_id_exam_uidx
  on public.exam_repository(id, exam_id);
create index if not exists exam_repository_exam_idx
  on public.exam_repository(exam_id, status);
create index if not exists exam_repository_college_idx
  on public.exam_repository(college, department, status);
create index if not exists exam_repository_lesson_idx
  on public.exam_repository(lesson_id) where lesson_id is not null;

-- ============================================================================
-- ٣) مرجع مفاتيح الإجابة الرسمية — منفصل تماماً، لا يصل إليه أي عميل
-- ============================================================================
create table if not exists public.official_answer_key_repository(
  question_id           text primary key,
  exam_id               text not null,
  correct_answer        jsonb not null,
  accepted_alternatives jsonb not null default '[]'::jsonb,
  solution_steps        jsonb not null default '[]'::jsonb,
  equations             jsonb not null default '[]'::jsonb,
  explanation_ar        text,
  points                numeric(6,2) check (points is null or points >= 0),
  grading_criteria      jsonb not null default '[]'::jsonb,
  deduction_errors      jsonb not null default '[]'::jsonb,
  "references"          jsonb not null default '[]'::jsonb,
  key_version           int not null default 1 check (key_version > 0),
  review_status         text not null default 'Under Review'
    check (review_status in ('Draft', 'Under Review', 'Approved',
                             'Rejected', 'Needs Update')),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  -- المفتاح مرتبط بسؤاله وبامتحان ذلك السؤال نفسه؛ أي اختلاف يُرفض
  foreign key (question_id, exam_id)
    references public.exam_repository(id, exam_id) on delete cascade
);
create index if not exists official_answer_key_exam_idx
  on public.official_answer_key_repository(exam_id, review_status);

-- ============================================================================
-- ٤) سجل التصحيح — كل عملية تصحيح محفوظة بنسخة المفتاح المستخدمة
-- ============================================================================
create table if not exists public.grading_log(
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  exam_id     text not null,
  answers     jsonb not null default '{}'::jsonb,
  score       numeric(8,2) not null default 0,
  max_score   numeric(8,2) not null default 0,
  key_version int,
  graded_at   timestamptz not null default now(),
  feedback    jsonb not null default '[]'::jsonb
);
create index if not exists grading_log_user_idx
  on public.grading_log(user_id, graded_at desc);
create index if not exists grading_log_exam_idx
  on public.grading_log(exam_id, graded_at desc);

-- ============================================================================
-- ٥) سجل تغييرات ملفات المكتبة
-- ============================================================================
create table if not exists public.library_changelog(
  id          bigint generated always as identity primary key,
  file_id     text references public.academic_files(id) on delete set null,
  action      text not null
    check (action in ('created', 'updated', 'status_changed',
                      'replaced', 'removed', 'reviewed', 'note')),
  old_status  text,
  new_status  text,
  note        text,
  changed_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists library_changelog_file_idx
  on public.library_changelog(file_id, created_at desc);
create index if not exists library_changelog_created_idx
  on public.library_changelog(created_at desc);

-- تحديث updated_at تلقائياً
create or replace function public.library_touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists academic_files_touch on public.academic_files;
create trigger academic_files_touch before update on public.academic_files
  for each row execute function public.library_touch_updated_at();
drop trigger if exists exam_repository_touch on public.exam_repository;
create trigger exam_repository_touch before update on public.exam_repository
  for each row execute function public.library_touch_updated_at();
drop trigger if exists official_answer_key_touch
  on public.official_answer_key_repository;
create trigger official_answer_key_touch before update
  on public.official_answer_key_repository
  for each row execute function public.library_touch_updated_at();

-- كتابة سجل التغييرات تلقائياً عند إنشاء/تعديل/حذف ملف مكتبة
create or replace function public.library_log_file_change()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.library_changelog(file_id, action, new_status, changed_by, note)
    values (new.id, 'created', new.verification_status, auth.uid(),
            'إنشاء سجل ملف في المكتبة');
    return new;
  elsif tg_op = 'UPDATE' then
    insert into public.library_changelog(
      file_id, action, old_status, new_status, changed_by, note)
    values (new.id,
      case when old.verification_status is distinct from new.verification_status
           then 'status_changed' else 'updated' end,
      old.verification_status, new.verification_status, auth.uid(),
      case when old.file_path is distinct from new.file_path
             or old.sha256 is distinct from new.sha256
           then 'تغيّر مسار الملف أو بصمته' else null end);
    return new;
  else
    insert into public.library_changelog(
      file_id, action, old_status, changed_by, note)
    values (null, 'removed', old.verification_status, auth.uid(),
            'حذف ملف: ' || old.id || ' — ' || old.title);
    return old;
  end if;
end $$;
drop trigger if exists academic_files_changelog on public.academic_files;
create trigger academic_files_changelog
  after insert or update or delete on public.academic_files
  for each row execute function public.library_log_file_change();

-- ============================================================================
-- ٦) الحماية RLS والصلاحيات
-- ============================================================================
alter table public.academic_files enable row level security;
alter table public.exam_repository enable row level security;
alter table public.official_answer_key_repository enable row level security;
alter table public.grading_log enable row level security;
alter table public.library_changelog enable row level security;

revoke all on public.academic_files from anon, public;
revoke all on public.exam_repository from anon, public;
revoke all on public.grading_log from anon, public;
revoke all on public.library_changelog from anon, public;
grant select, insert, update, delete on public.academic_files to authenticated;
grant select, insert, update, delete on public.exam_repository to authenticated;
grant select, insert, update, delete on public.library_changelog to authenticated;
-- سجل التصحيح: قراءة فقط للعميل؛ الكتابة من submit_exam حصراً
grant select on public.grading_log to authenticated;
grant usage, select on sequence public.library_changelog_id_seq to authenticated;

-- مفاتيح الإجابة: لا سياسة قراءة لأحد، ولا صلاحية جدول أصلاً لأي دور عميل.
-- (حتى لو أُنشئت سياسة يدوياً سابقاً، غياب الصلاحية يمنع الوصول عبر API.
--  الإدارة هنا عبر SQL Editor أو service_role فقط، والتصحيح عبر الدوال.)
revoke all on public.official_answer_key_repository
  from anon, authenticated, public;

-- ملفات المكتبة: المعتمد التجاري فقط لمشترك كليته؛ غير المعتمد للإدارة فقط
drop policy if exists "library files approved read" on public.academic_files;
create policy "library files approved read" on public.academic_files
  for select to authenticated
  using (verification_status = 'Approved for Commercial Use'
         and commercial_allowed
         and public.has_college_access(college));
drop policy if exists "library files admin all" on public.academic_files;
create policy "library files admin all" on public.academic_files
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- أسئلة الامتحانات: المنشور/المعتمد لمشترك كليته أو المدير؛ الكتابة للإدارة
drop policy if exists "exam repository published read" on public.exam_repository;
create policy "exam repository published read" on public.exam_repository
  for select to authenticated
  using (status in ('Approved', 'Published')
         and public.has_college_access(college));
drop policy if exists "exam repository admin all" on public.exam_repository;
create policy "exam repository admin all" on public.exam_repository
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- سجل التصحيح: الطالب يرى نتائجه فقط، والمدير يرى الكل. لا كتابة للعميل.
drop policy if exists "grading log own read" on public.grading_log;
create policy "grading log own read" on public.grading_log
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- سجل تغييرات المكتبة: للإدارة فقط
drop policy if exists "library changelog admin all" on public.library_changelog;
create policy "library changelog admin all" on public.library_changelog
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ============================================================================
-- ٧) دوال مساعدة داخلية للمطابقة المرنة (ليست API للعميل)
-- ============================================================================

-- تطبيع نص الإجابة: أرقام عربية/مشرقية، همزات وألفات، ة/ه، ى/ي،
-- تشكيل وتطويل، ترقيم، حالة أحرف، مسافات — حتى لا تكون المطابقة حرفية صارمة
create or replace function public.library_normalize_answer(p_text text)
returns text language plpgsql immutable as $$
declare v text := coalesce(p_text, '');
begin
  v := translate(v, '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789');
  v := translate(v, 'أإآٱةىؤئ', 'ااااهيوي');
  -- حذف التشكيل (U+064B..U+0652) والألف الخنجرية (U+0670) والتطويل (U+0640)
  v := translate(v,
    chr(1611)||chr(1612)||chr(1613)||chr(1614)||chr(1615)||chr(1616)
    ||chr(1617)||chr(1618)||chr(1648)||chr(1600), '');
  v := lower(v);
  v := regexp_replace(v, '[[:punct:]]+', ' ', 'g');
  v := regexp_replace(v, '\s+', ' ', 'g');
  return trim(v);
end $$;

-- استخراج نص قيمة إجابة JSON مفردة أو كائن {answer/value/text/...}
create or replace function public.library_answer_text(p_value jsonb)
returns text language sql immutable as $$
  select case jsonb_typeof(p_value)
    when 'string'  then p_value #>> '{}'
    when 'number'  then p_value #>> '{}'
    when 'boolean' then p_value #>> '{}'
    when 'object'  then coalesce(p_value->>'answer', p_value->>'value',
                                 p_value->>'correct', p_value->>'text',
                                 p_value->>'label', p_value->>'index',
                                 p_value->>'option')
    else null end
$$;

-- نص خيار برقمه (يبدأ من صفر) من مصفوفة options
create or replace function public.library_option_text(
  p_options jsonb, p_index int)
returns text language sql immutable as $$
  select case when jsonb_typeof(p_options) = 'array'
               and p_index >= 0
               and p_index < jsonb_array_length(p_options)
              then public.library_answer_text(p_options -> p_index)
              else null end
$$;

-- صورة موحّدة للإجابة بحسب النوع: خيار MCQ برقم/حرف/نص يصبح نص الخيار،
-- وصح/خطأ بصيغها العربية والإنجليزية تصبح true/false
create or replace function public.library_canonical_answer(
  p_qtype text, p_options jsonb, p_value jsonb)
returns text language plpgsql immutable as $$
declare
  v_raw  text := public.library_answer_text(p_value);
  v_norm text;
  v_opt  text;
  v_pos  int;
begin
  if v_raw is null then return null; end if;
  v_norm := public.library_normalize_answer(v_raw);
  if v_norm = '' then return null; end if;

  if lower(coalesce(p_qtype,'')) in ('mcq', 'multiple_choice', 'multiple choice') then
    if trim(v_raw) ~ '^[0-9]+$' then
      v_opt := public.library_option_text(p_options, trim(v_raw)::int);
      if v_opt is not null then
        return public.library_normalize_answer(v_opt);
      end if;
    end if;
    -- حرف خيار مفرد أو بصيغة "option a" / "الخيار ب"
    v_pos := case
      when v_norm in ('a','ا') then 0
      when v_norm in ('b','ب') then 1
      when v_norm in ('c','ج') then 2
      when v_norm in ('d','د') then 3
      when v_norm in ('e','ه') then 4
      when v_norm in ('f','و') then 5
      when v_norm ~ '^(option|choice) [a-f]$'
        then ascii(right(v_norm, 1)) - ascii('a')
      else null end;
    if v_pos is not null then
      v_opt := public.library_option_text(p_options, v_pos);
      if v_opt is not null then
        return public.library_normalize_answer(v_opt);
      end if;
    end if;
  end if;

  if lower(coalesce(p_qtype,'')) in
       ('true_false', 'true/false', 'true false', 'boolean') then
    if v_norm in ('true','t','yes','y','1','صح','صحيح','نعم','صواب') then
      return 'true';
    end if;
    if v_norm in ('false','f','no','n','0','خطا','خاطي','لا','غير صحيح') then
      return 'false';
    end if;
  end if;

  return v_norm;
end $$;

-- قيمة عددية من نص إن كان رقماً خالصاً (فواصل آلاف وعلامة ٪ مقبولة)
create or replace function public.library_numeric_value(p_text text)
returns numeric language plpgsql immutable as $$
declare v text;
begin
  if p_text is null then return null; end if;
  v := translate(trim(p_text), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹',
                 '01234567890123456789');
  v := replace(replace(replace(v, ',', ''), '٬', ''), ' ', '');
  v := replace(replace(v, '%', ''), '٪', '');
  if v ~ '^-?[0-9]+(\.[0-9]+)?$' then return v::numeric; end if;
  return null;
end $$;

-- هل تطابق إجابة الطالب الإجابة الصحيحة أو أي بديل مقبول؟ (مطابقة مرنة)
create or replace function public.library_answer_matches(
  p_qtype text, p_options jsonb, p_student jsonb,
  p_correct jsonb, p_alternatives jsonb)
returns boolean language plpgsql immutable as $$
declare
  v_student text;
  v_candidates jsonb := '[]'::jsonb;
  v_candidate jsonb;
  v_sn numeric;
  v_cn numeric;
  i int;
begin
  if p_student is null or p_correct is null then return false; end if;

  -- فراغات متعددة: مصفوفة طالب مقابل مصفوفة صحيحة عنصراً بعنصر
  if lower(coalesce(p_qtype,'')) in ('fill_blank','fill_blanks','fill blank')
     and jsonb_typeof(p_student) = 'array'
     and jsonb_typeof(p_correct) = 'array' then
    if jsonb_array_length(p_student) <> jsonb_array_length(p_correct) then
      return false;
    end if;
    for i in 0 .. jsonb_array_length(p_correct) - 1 loop
      if public.library_canonical_answer(p_qtype, p_options, p_student -> i)
         is distinct from
         public.library_canonical_answer(p_qtype, p_options, p_correct -> i)
      then return false; end if;
    end loop;
    return true;
  end if;

  v_student := public.library_canonical_answer(p_qtype, p_options, p_student);
  if v_student is null then return false; end if;

  if jsonb_typeof(p_correct) = 'array' then
    v_candidates := p_correct;
  else
    v_candidates := jsonb_build_array(p_correct);
  end if;
  if jsonb_typeof(p_alternatives) = 'array' then
    v_candidates := v_candidates || p_alternatives;
  elsif p_alternatives is not null then
    v_candidates := v_candidates || jsonb_build_array(p_alternatives);
  end if;

  v_sn := public.library_numeric_value(
            public.library_answer_text(p_student));
  for v_candidate in select value from jsonb_array_elements(v_candidates) loop
    if public.library_canonical_answer(p_qtype, p_options, v_candidate)
       = v_student then
      return true;
    end if;
    -- تسامح عددي لأسئلة الفراغ/الحساب فقط (لا لرقم خيار MCQ)
    if lower(coalesce(p_qtype,'')) in
         ('fill_blank','fill_blanks','fill blank','calculation','calculations')
       and v_sn is not null then
      v_cn := public.library_numeric_value(
                public.library_answer_text(v_candidate));
      if v_cn is not null
         and abs(v_sn - v_cn) <= greatest(0.01, abs(v_cn) * 0.005) then
        return true;
      end if;
    end if;
  end loop;
  return false;
end $$;

revoke all on function public.library_normalize_answer(text)
  from public, anon, authenticated;
revoke all on function public.library_answer_text(jsonb)
  from public, anon, authenticated;
revoke all on function public.library_option_text(jsonb, int)
  from public, anon, authenticated;
revoke all on function public.library_canonical_answer(text, jsonb, jsonb)
  from public, anon, authenticated;
revoke all on function public.library_numeric_value(text)
  from public, anon, authenticated;
revoke all on function public.library_answer_matches(text, jsonb, jsonb, jsonb, jsonb)
  from public, anon, authenticated;

-- ============================================================================
-- ٨) أسئلة امتحان بلا مفاتيح — لمشترك كلية الامتحان أو المدير
--    (تستبدل الدالة القديمة بنفس الاسم؛ الشكل الجديد يشمل id/q/options
--     القديمة، والامتحانات القديمة exams/questions ما زالت تعمل عبرها)
-- ============================================================================
drop function if exists public.get_exam_questions(text);
create or replace function public.get_exam_questions(p_exam_id text)
returns table(id text, exam_id text, lesson_id text, college text,
              department text, subject text, unit text, level text,
              difficulty text, qtype text, prompt_en text, prompt_ar text,
              q text, options jsonb, points numeric, status text)
language plpgsql stable security definer set search_path=public as $$
declare
  v_admin boolean := public.is_admin();
  v_college text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;

  if exists (select 1 from public.exam_repository r
              where r.exam_id = p_exam_id) then
    if not v_admin and not exists (
         select 1 from public.exam_repository r
          where r.exam_id = p_exam_id
            and r.status in ('Approved', 'Published')) then
      raise exception 'exam not published';
    end if;
    if not v_admin then
      for v_college in
        select distinct r.college from public.exam_repository r
         where r.exam_id = p_exam_id
           and r.status in ('Approved', 'Published')
      loop
        if not public.has_college_access(v_college) then
          raise exception 'active subscription for this exam college required';
        end if;
      end loop;
    end if;
    return query
      select r.id, r.exam_id, r.lesson_id, r.college, r.department,
             r.subject, r.unit, r.level, r.difficulty, r.qtype,
             r.prompt_en, r.prompt_ar,
             coalesce(r.prompt_en, r.prompt_ar), r.options, r.points, r.status
        from public.exam_repository r
       where r.exam_id = p_exam_id
         and (v_admin or r.status in ('Approved', 'Published'))
       order by r.id;
    return;
  end if;

  -- امتحان قديم (مستويات اللغة): نفس شرط الفتح السابق
  if exists (select 1 from public.exams e where e.id = p_exam_id) then
    if not v_admin and not public.exam_unlocked(p_exam_id) then
      raise exception 'exam locked: finish all level lessons first';
    end if;
    return query
      select qq.id, qq.exam_id, null::text, null::text, null::text,
             null::text, null::text, null::text, null::text, 'mcq'::text,
             qq.q, null::text, qq.q, qq.options, 1::numeric,
             'Published'::text
        from public.questions qq
       where qq.exam_id = p_exam_id
       order by qq.id;
    return;
  end if;

  raise exception 'exam not found';
end $$;
revoke all on function public.get_exam_questions(text) from public, anon;
grant execute on function public.get_exam_questions(text) to authenticated;

-- ============================================================================
-- ٩) تسليم امتحان وتصحيحه خادمياً من مرجع المفاتيح + حفظ سجل التصحيح
--    التغذية الراجعة بعد التسليم: صواب/خطأ ودرجة وشرح عربي إن وُجد،
--    دون إرجاع الإجابة الصحيحة أو البدائل أو خطوات الحل إطلاقاً.
-- ============================================================================
create or replace function public.submit_exam(
  p_exam_id text, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  v_admin boolean := public.is_admin();
  v_answers jsonb := coalesce(p_answers, '{}'::jsonb);
  v_college text;
  rec record;
  v_student jsonb;
  v_objective boolean;
  v_correct boolean;
  v_qpoints numeric;
  v_awarded numeric;
  v_score numeric := 0;
  v_max numeric := 0;
  v_total_points numeric := 0;
  v_pending_points numeric := 0;
  v_key_version int;
  v_feedback jsonb := '[]'::jsonb;
  v_log_id bigint;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if jsonb_typeof(v_answers) not in ('object', 'array') then
    raise exception 'answers must be a JSON object or array';
  end if;
  if not exists (select 1 from public.exam_repository r
                  where r.exam_id = p_exam_id
                    and r.status in ('Approved', 'Published')) then
    raise exception 'exam not found or not published';
  end if;
  if not v_admin then
    for v_college in
      select distinct r.college from public.exam_repository r
       where r.exam_id = p_exam_id
         and r.status in ('Approved', 'Published')
    loop
      if not public.has_college_access(v_college) then
        raise exception 'active subscription for this exam college required';
      end if;
    end loop;
  end if;

  for rec in
    select r.id, r.qtype, r.options, r.points,
           k.correct_answer, k.accepted_alternatives, k.explanation_ar,
           k.points as key_points, k.key_version, k.review_status
      from public.exam_repository r
      left join public.official_answer_key_repository k
        on k.question_id = r.id
     where r.exam_id = p_exam_id
       and r.status in ('Approved', 'Published')
     order by r.id
  loop
    v_total_points := v_total_points + rec.points;
    if jsonb_typeof(v_answers) = 'object' then
      v_student := v_answers -> rec.id;
    else
      select coalesce(elem -> 'answer', elem -> 'value')
        into v_student
        from jsonb_array_elements(v_answers) elem
       where coalesce(elem ->> 'question_id', elem ->> 'id') = rec.id
       limit 1;
    end if;

    v_objective := lower(rec.qtype) in
      ('mcq', 'multiple_choice', 'multiple choice',
       'true_false', 'true/false', 'true false', 'boolean',
       'fill_blank', 'fill_blanks', 'fill blank');

    if v_objective and rec.correct_answer is not null
       and rec.review_status = 'Approved' then
      v_qpoints := coalesce(rec.key_points, rec.points);
      v_max := v_max + v_qpoints;
      v_correct := public.library_answer_matches(
        rec.qtype, rec.options, v_student,
        rec.correct_answer, rec.accepted_alternatives);
      v_awarded := case when v_correct then v_qpoints else 0 end;
      v_score := v_score + v_awarded;
      v_key_version := greatest(coalesce(v_key_version, 0), rec.key_version);
      v_feedback := v_feedback || jsonb_build_object(
        'question_id', rec.id,
        'correct', v_correct,
        'awarded', v_awarded,
        'points', v_qpoints,
        'needs_review', false,
        'explanation_ar', rec.explanation_ar);
    else
      -- مقالي/غير موضوعي أو مفتاح غير معتمد: لا تخمين ولا مطابقة حرفية
      v_pending_points := v_pending_points + rec.points;
      v_feedback := v_feedback || jsonb_build_object(
        'question_id', rec.id,
        'correct', null,
        'awarded', null,
        'points', rec.points,
        'needs_review', true,
        'reason', case when v_objective
                       then 'مفتاح الإجابة غير معتمد بعد'
                       else 'يحتاج مراجعة بشرية بمعايير التصحيح' end);
    end if;
  end loop;

  insert into public.grading_log(
    user_id, exam_id, answers, score, max_score, key_version, feedback)
  values (auth.uid(), p_exam_id, v_answers, v_score, v_max,
          nullif(v_key_version, 0), v_feedback)
  returning id into v_log_id;

  return jsonb_build_object(
    'grading_log_id', v_log_id,
    'exam_id', p_exam_id,
    'score', v_score,
    'max_score', v_max,
    'total_points', v_total_points,
    'pending_review_points', v_pending_points,
    'percentage', case when v_max > 0
                       then round(v_score * 100 / v_max, 2) else null end,
    'key_version', nullif(v_key_version, 0),
    'feedback', v_feedback);
end $$;
revoke all on function public.submit_exam(text, jsonb) from public, anon;
grant execute on function public.submit_exam(text, jsonb) to authenticated;

-- ============================================================================
-- ١٠) بحث المكتبة: المعتمد المنشور فقط داخل كلية اشتراك الطالب أو للمدير
-- ============================================================================
create or replace function public.search_library(p_query text default null)
returns table(id text, title text, college text, department text,
              specialty text, classification text, content_type text,
              source_name text, author_publisher text, source_url text,
              license_type text, attribution text, file_path text,
              related_lesson_id text, verification_status text,
              last_reviewed date, relevance real)
language plpgsql stable security definer set search_path=public as $$
declare
  v_query text := trim(coalesce(p_query, ''));
  v_pattern text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  v_pattern := '%' || replace(replace(replace(
                 v_query, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return query
    select f.id, f.title, f.college, f.department, f.specialty,
           f.classification, f.content_type, f.source_name,
           f.author_publisher, f.source_url, f.license_type, f.attribution,
           f.file_path, f.related_lesson_id, f.verification_status,
           f.last_reviewed,
           (case when v_query = '' then 0
                 else ts_rank(s.vec, plainto_tsquery('simple', v_query))
            end)::real
      from public.academic_files f
      cross join lateral (
        select to_tsvector('simple',
          coalesce(f.title,'') || ' ' || coalesce(f.college,'') || ' ' ||
          coalesce(f.department,'') || ' ' || coalesce(f.specialty,'')
          || ' ' || coalesce(f.classification,'') || ' ' ||
          coalesce(f.content_type,'') || ' ' ||
          coalesce(f.source_name,'') || ' ' ||
          coalesce(f.author_publisher,'')) as vec
      ) s
     where f.verification_status = 'Approved for Commercial Use'
       and f.commercial_allowed
       and (public.is_admin() or public.has_college_access(f.college))
       and (v_query = ''
            or s.vec @@ plainto_tsquery('simple', v_query)
            or f.title ilike v_pattern escape '\'
            or coalesce(f.department,'') ilike v_pattern escape '\'
            or coalesce(f.specialty,'') ilike v_pattern escape '\'
            or coalesce(f.classification,'') ilike v_pattern escape '\'
            or coalesce(f.source_name,'') ilike v_pattern escape '\'
            or coalesce(f.author_publisher,'') ilike v_pattern escape '\')
     order by 17 desc, f.title
     limit 100;
end $$;
revoke all on function public.search_library(text) from public, anon;
grant execute on function public.search_library(text) to authenticated;

-- ============================================================================
-- ١١) تقدم المكتبة للإدارة فقط: كل كلية مقابل الهدف 650 ملفاً معتمداً
-- ============================================================================
create or replace function public.library_progress()
returns table(college text, target int, total_files bigint,
              discovered bigint, downloaded bigint, license_pending bigint,
              under_review bigint, verified bigint, approved bigint,
              original_content bigint, rejected bigint, needs_update bigint,
              remaining bigint,
              published_questions bigint, approved_answer_keys bigint)
language plpgsql stable security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  return query
    with college_list as (
      select c.name as college_name from public.colleges c
      union
      select f.college from public.academic_files f
      union
      select r.college from public.exam_repository r
    )
    select cl.college_name,
           650,
           count(f.id),
           count(f.id) filter (where f.verification_status = 'Discovered'),
           count(f.id) filter (where f.verification_status = 'Downloaded'),
           count(f.id) filter (where f.verification_status = 'License Pending'),
           count(f.id) filter (where f.verification_status = 'Under Review'),
           count(f.id) filter (where f.verification_status = 'Verified'),
           -- المعتمد المحسوب نحو 650: ملفات محملة مرخصة فقط، لا محتوى أصلي
           count(f.id) filter (
             where f.verification_status = 'Approved for Commercial Use'
               and coalesce(f.kind, 'downloaded_file') <> 'original_content'),
           count(f.id) filter (where f.kind = 'original_content'),
           count(f.id) filter (where f.verification_status = 'Rejected'),
           count(f.id) filter (where f.verification_status = 'Needs Update'),
           greatest(650 - count(f.id) filter (
             where f.verification_status = 'Approved for Commercial Use'
               and coalesce(f.kind, 'downloaded_file') <> 'original_content'),
             0)::bigint,
           (select count(*) from public.exam_repository r
             where r.college = cl.college_name
               and r.status in ('Approved', 'Published')),
           (select count(*)
              from public.official_answer_key_repository k
              join public.exam_repository r on r.id = k.question_id
             where r.college = cl.college_name
               and k.review_status = 'Approved')
      from college_list cl
      left join public.academic_files f on f.college = cl.college_name
     group by cl.college_name
     order by cl.college_name;
end $$;
revoke all on function public.library_progress() from public, anon;
grant execute on function public.library_progress() to authenticated;

-- سجل إنشاء المنظومة (مرة واحدة فقط مهما أُعيد التشغيل)
insert into public.library_changelog(action, note)
select 'note', 'إنشاء منظومة المكتبة الأكاديمية ومرجع الامتحانات والمفاتيح (fix-oloumak-9)'
where not exists (
  select 1 from public.library_changelog
   where action = 'note'
     and note = 'إنشاء منظومة المكتبة الأكاديمية ومرجع الامتحانات والمفاتيح (fix-oloumak-9)');

-- ============================================================================
-- بذرة البيانات تُدمج هنا لاحقاً. الترتيب إلزامي: الأسئلة قبل مفاتيحها
-- لأن المفتاح الأجنبي في جدول المفاتيح يشير إلى exam_repository.
-- بذرة academic_files (إن وُجدت) تُوضع بعد إنشاء الجداول أعلاه؛ وتذكّر:
-- لا يُنشر للطالب إلا verification_status='Approved for Commercial Use'
-- مع commercial_allowed=true، ولا يُصحَّح سؤال إلا بمفتاح
-- review_status='Approved' وسؤال status في ('Approved','Published').
-- ============================================================================


-- بذرة 3.4: سجل المكتبة (45 سجلاً: محتوى أصلي + ملفات تجريبية مرخصة)
insert into public.academic_files(id,title,college,department,specialty,classification,content_type,source_name,author_publisher,source_url,published_date,acquired_date,license_type,license_url,attribution,commercial_allowed,redistribution_allowed,derivatives_allowed,verification_status,last_reviewed,file_path,sha256,size_bytes,kind,item_count,related_lesson_id)
select * from jsonb_to_recordset($seed$[{"id": "orig-c01", "title": "محتوى علومك الأصلي — الطب والجراحة", "college": "الطب والجراحة", "department": "التشريح", "specialty": "الطب والجراحة", "classification": "الكليات الطبية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 700, "related_lesson_id": null}, {"id": "orig-c02", "title": "محتوى علومك الأصلي — طب الأسنان", "college": "طب الأسنان", "department": "تشريح الأسنان", "specialty": "طب الأسنان", "classification": "الكليات الطبية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 10, "related_lesson_id": null}, {"id": "orig-c03", "title": "محتوى علومك الأصلي — الصيدلة", "college": "الصيدلة", "department": "علم الأدوية", "specialty": "الصيدلة", "classification": "الكليات الطبية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 89, "related_lesson_id": null}, {"id": "orig-c04", "title": "محتوى علومك الأصلي — التمريض والقبالة", "college": "التمريض والقبالة", "department": "أساسيات التمريض", "specialty": "التمريض والقبالة", "classification": "الكليات الطبية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 80, "related_lesson_id": null}, {"id": "orig-c05", "title": "محتوى علومك الأصلي — المختبرات الطبية", "college": "المختبرات الطبية", "department": "علم الدم", "specialty": "المختبرات الطبية", "classification": "الكليات الطبية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 166, "related_lesson_id": null}, {"id": "orig-c06", "title": "محتوى علومك الأصلي — الأشعة والتصوير الطبي", "college": "الأشعة والتصوير الطبي", "department": "الأشعة السينية", "specialty": "الأشعة والتصوير الطبي", "classification": "الكليات الطبية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 10, "related_lesson_id": null}, {"id": "orig-c08", "title": "محتوى علومك الأصلي — العلاج الطبيعي", "college": "العلاج الطبيعي", "department": "التشريح الوظيفي", "specialty": "العلاج الطبيعي", "classification": "الكليات الطبية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 10, "related_lesson_id": null}, {"id": "orig-c10", "title": "محتوى علومك الأصلي — الصحة العامة وصحة البيئة", "college": "الصحة العامة وصحة البيئة", "department": "الصحة العامة", "specialty": "الصحة العامة وصحة البيئة", "classification": "الكليات الطبية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 40, "related_lesson_id": null}, {"id": "orig-c11", "title": "محتوى علومك الأصلي — التغذية العلاجية", "college": "التغذية العلاجية", "department": "التغذية السريرية", "specialty": "التغذية العلاجية", "classification": "الكليات الطبية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 10, "related_lesson_id": null}, {"id": "orig-c13", "title": "محتوى علومك الأصلي — الهندسة المدنية", "college": "الهندسة المدنية", "department": "هندسة الإنشاءات", "specialty": "الهندسة المدنية", "classification": "الكليات الهندسية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 154, "related_lesson_id": null}, {"id": "orig-c14", "title": "محتوى علومك الأصلي — الهندسة الكهربائية", "college": "الهندسة الكهربائية", "department": "الدوائر الكهربائية", "specialty": "الهندسة الكهربائية", "classification": "الكليات الهندسية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 204, "related_lesson_id": null}, {"id": "orig-c15", "title": "محتوى علومك الأصلي — الهندسة الميكانيكية", "college": "الهندسة الميكانيكية", "department": "الديناميكا", "specialty": "الهندسة الميكانيكية", "classification": "الكليات الهندسية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 170, "related_lesson_id": null}, {"id": "orig-c16", "title": "محتوى علومك الأصلي — الهندسة الكيميائية", "college": "الهندسة الكيميائية", "department": "عمليات الوحدات", "specialty": "الهندسة الكيميائية", "classification": "الكليات الهندسية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 31, "related_lesson_id": null}, {"id": "orig-c17", "title": "محتوى علومك الأصلي — الهندسة المعمارية والتخطيط العمراني", "college": "الهندسة المعمارية والتخطيط العمراني", "department": "التصميم المعماري", "specialty": "الهندسة المعمارية والتخطيط العمراني", "classification": "الكليات الهندسية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 56, "related_lesson_id": null}, {"id": "orig-c18", "title": "محتوى علومك الأصلي — هندسة النفط والغاز", "college": "هندسة النفط والغاز", "department": "هندسة النفط والغاز", "specialty": "هندسة النفط والغاز", "classification": "الكليات الهندسية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 11, "related_lesson_id": null}, {"id": "orig-c19", "title": "محتوى علومك الأصلي — هندسة التعدين", "college": "هندسة التعدين", "department": "هندسة التعدين", "specialty": "هندسة التعدين", "classification": "الكليات الهندسية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 11, "related_lesson_id": null}, {"id": "orig-c20", "title": "محتوى علومك الأصلي — الهندسة الطبية الحيوية", "college": "الهندسة الطبية الحيوية", "department": "الأجهزة الطبية", "specialty": "الهندسة الطبية الحيوية", "classification": "الكليات الهندسية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 194, "related_lesson_id": null}, {"id": "orig-c21", "title": "محتوى علومك الأصلي — هندسة الحاسوب", "college": "هندسة الحاسوب", "department": "البرمجة", "specialty": "هندسة الحاسوب", "classification": "الكليات الهندسية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 235, "related_lesson_id": null}, {"id": "orig-c24", "title": "محتوى علومك الأصلي — هندسة الطيران", "college": "هندسة الطيران", "department": "هندسة الطيران", "specialty": "هندسة الطيران", "classification": "الكليات الهندسية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 11, "related_lesson_id": null}, {"id": "orig-c25", "title": "محتوى علومك الأصلي — الهندسة البيئية", "college": "الهندسة البيئية", "department": "الهندسة البيئية", "specialty": "الهندسة البيئية", "classification": "الكليات الهندسية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 11, "related_lesson_id": null}, {"id": "orig-c28", "title": "محتوى علومك الأصلي — هندسة الميكاترونكس", "college": "هندسة الميكاترونكس", "department": "الأنظمة الميكانيكية", "specialty": "هندسة الميكاترونكس", "classification": "الكليات الهندسية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 79, "related_lesson_id": null}, {"id": "orig-c29", "title": "محتوى علومك الأصلي — هندسة الطاقة", "college": "هندسة الطاقة", "department": "الطاقة الشمسية", "specialty": "هندسة الطاقة", "classification": "الكليات الهندسية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 44, "related_lesson_id": null}, {"id": "orig-c30", "title": "محتوى علومك الأصلي — الهندسة الإلكترونية والاتصالات", "college": "الهندسة الإلكترونية والاتصالات", "department": "الإلكترونيات التناظرية", "specialty": "الهندسة الإلكترونية والاتصالات", "classification": "الكليات الهندسية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 22, "related_lesson_id": null}, {"id": "orig-c31", "title": "محتوى علومك الأصلي — الهندسة الصناعية والإنتاج", "college": "الهندسة الصناعية والإنتاج", "department": "هندسة الإنتاج", "specialty": "الهندسة الصناعية والإنتاج", "classification": "الكليات الهندسية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 22, "related_lesson_id": null}, {"id": "orig-c32", "title": "محتوى علومك الأصلي — الآداب", "college": "الآداب", "department": "الترجمة العامة", "specialty": "الآداب", "classification": "الكليات الأدبية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 91, "related_lesson_id": null}, {"id": "orig-c33", "title": "محتوى علومك الأصلي — التربية", "college": "التربية", "department": "طرق التدريس", "specialty": "التربية", "classification": "الكليات الأدبية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 41, "related_lesson_id": null}, {"id": "orig-c34", "title": "محتوى علومك الأصلي — القانون", "college": "القانون", "department": "القانون الدستوري", "specialty": "القانون", "classification": "الكليات الأدبية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 239, "related_lesson_id": null}, {"id": "orig-c35", "title": "محتوى علومك الأصلي — الاقتصاد", "college": "الاقتصاد", "department": "الاقتصاد الجزئي", "specialty": "الاقتصاد", "classification": "الكليات الأدبية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 276, "related_lesson_id": null}, {"id": "orig-c36", "title": "محتوى علومك الأصلي — العلوم الإدارية", "college": "العلوم الإدارية", "department": "مبادئ الإدارة", "specialty": "العلوم الإدارية", "classification": "الكليات الأدبية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 200, "related_lesson_id": null}, {"id": "orig-c38", "title": "محتوى علومك الأصلي — الإعلام", "college": "الإعلام", "department": "الصحافة", "specialty": "الإعلام", "classification": "الكليات الأدبية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 81, "related_lesson_id": null}, {"id": "orig-c39", "title": "محتوى علومك الأصلي — علم النفس والاجتماع والخدمة الاجتماعية", "college": "علم النفس والاجتماع والخدمة الاجتماعية", "department": "علم النفس العام", "specialty": "علم النفس والاجتماع والخدمة الاجتماعية", "classification": "الكليات الأدبية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 43, "related_lesson_id": null}, {"id": "orig-c43", "title": "محتوى علومك الأصلي — العلوم السياسية", "college": "العلوم السياسية", "department": "النظم السياسية", "specialty": "العلوم السياسية", "classification": "الكليات الأدبية", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 72, "related_lesson_id": null}, {"id": "orig-c45", "title": "محتوى علومك الأصلي — العلوم", "college": "العلوم", "department": "الرياضيات", "specialty": "العلوم", "classification": "كليات علمية أخرى", "content_type": "terminology_reference", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-30", "acquired_date": "2026-12-30", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 29, "related_lesson_id": null}, {"id": "orig-bme-lessons", "title": "منهج الهندسة الطبية الحيوية النموذجي — 12 درساً متكاملاً", "college": "الهندسة الطبية الحيوية", "department": "الأجهزة الطبية", "specialty": "Biomedical Engineering", "classification": "الكليات الهندسية", "content_type": "integrated_lessons", "source_name": "علومك OLOUMAK — تأليف أصلي", "author_publisher": "أكاديمية تساهيل التعليمية", "source_url": "https://bashmohndes.github.io/bashmohandes-platform/", "published_date": "2026-12-31", "acquired_date": "2026-12-31", "license_type": "Original work — all rights reserved to OLOUMAK", "license_url": "https://bashmohndes.github.io/bashmohandes-platform/", "attribution": "© علومك OLOUMAK", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": null, "sha256": null, "size_bytes": null, "kind": "original_content", "item_count": 12, "related_lesson_id": null}, {"id": "bme-lib-001", "title": "Remanufacturing of Medical Devices: Guidance for Industry, Entities That Perform Servicing or Remanufacturing, and FDA Staff", "college": "الهندسة الطبية الحيوية", "department": "المعايرة والصيانة", "specialty": "Medical Device Servicing and Maintenance", "classification": "صيانة الأجهزة الطبية والتمييز بين الصيانة وإعادة التصنيع", "content_type": "Guidance document (PDF)", "source_name": "U.S. Food and Drug Administration (FDA)", "author_publisher": "FDA Center for Devices and Radiological Health; Center for Biologics Evaluation and Research", "source_url": "https://www.fda.gov/media/150141/download", "published_date": "2024-05-10", "acquired_date": "2026-12-31", "license_type": "Public domain (U.S. Government work; FDA website policy)", "license_url": "http://www.fda.gov/AboutFDA/AboutThisWebsite/WebsitePolicies/default.htm", "attribution": "Source: U.S. Food and Drug Administration (FDA). FDA website contents are in the public domain unless otherwise noted and may be republished freely without permission; credit to FDA is appreciated. No FDA endorsement is implied.", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": "library/biomedical/files/01-fda-remanufacturing-medical-devices-2024.pdf", "sha256": "69fa1ff457b64d81614125230c74ed0bdbff60867d0c011fb66436cf5a24cb73", "size_bytes": 587696, "kind": "downloaded_file", "item_count": null, "related_lesson_id": "bme-beyond-02"}, {"id": "bme-lib-002", "title": "Design Considerations for Devices Intended for Home Use: Guidance for Industry and FDA Staff", "college": "الهندسة الطبية الحيوية", "department": "السلامة الكهربائية الطبية", "specialty": "Medical Device Design and Electrical Safety", "classification": "تصميم الأجهزة الطبية والسلامة الكهربائية والتوافق الكهرومغناطيسي", "content_type": "Guidance document (PDF)", "source_name": "U.S. Food and Drug Administration (FDA)", "author_publisher": "FDA Center for Devices and Radiological Health; Center for Biologics Evaluation and Research", "source_url": "https://www.fda.gov/media/84830/download", "published_date": "2014-11-24", "acquired_date": "2026-12-31", "license_type": "Public domain (U.S. Government work; FDA website policy)", "license_url": "http://www.fda.gov/AboutFDA/AboutThisWebsite/WebsitePolicies/default.htm", "attribution": "Source: U.S. Food and Drug Administration (FDA). FDA website contents are in the public domain unless otherwise noted and may be republished freely without permission; credit to FDA is appreciated. No FDA endorsement is implied. Document updated 2016-08-08 (IEC 60601-1-2 transition date).", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": "library/biomedical/files/02-fda-design-considerations-home-use-devices-2014.pdf", "sha256": "c6052c8529465547474a9a160f82b19de8b5d7d3490733be543c06c56b93ae4c", "size_bytes": 535464, "kind": "downloaded_file", "item_count": null, "related_lesson_id": "bme-spec-04"}, {"id": "bme-lib-003", "title": "Marketing Clearance of Diagnostic Ultrasound Systems and Transducers: Guidance for Industry and FDA Staff", "college": "الهندسة الطبية الحيوية", "department": "أجهزة التصوير الطبي", "specialty": "Diagnostic Ultrasound", "classification": "أجهزة الموجات فوق الصوتية التشخيصية والمحولات", "content_type": "Guidance document (PDF)", "source_name": "U.S. Food and Drug Administration (FDA)", "author_publisher": "FDA Center for Devices and Radiological Health", "source_url": "https://www.fda.gov/media/71100/download", "published_date": "2023-02-21", "acquired_date": "2026-12-31", "license_type": "Public domain (U.S. Government work; FDA website policy)", "license_url": "http://www.fda.gov/AboutFDA/AboutThisWebsite/WebsitePolicies/default.htm", "attribution": "Source: U.S. Food and Drug Administration (FDA). FDA website contents are in the public domain unless otherwise noted and may be republished freely without permission; credit to FDA is appreciated. No FDA endorsement is implied. Originally issued 2019-06-27.", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": "library/biomedical/files/03-fda-diagnostic-ultrasound-systems-transducers.pdf", "sha256": "33d6c33763125bccc2faa77682337d3c022007698937ce7becf0eef93451f51d", "size_bytes": 919900, "kind": "downloaded_file", "item_count": null, "related_lesson_id": "bme-spec-03"}, {"id": "bme-lib-004", "title": "Postmarket Management of Cybersecurity in Medical Devices: Guidance for Industry and FDA Staff", "college": "الهندسة الطبية الحيوية", "department": "الأجهزة الطبية", "specialty": "Medical Device Cybersecurity", "classification": "الأمن السيبراني للأجهزة الطبية وإدارة المخاطر بعد التسويق", "content_type": "Guidance document (PDF)", "source_name": "U.S. Food and Drug Administration (FDA)", "author_publisher": "FDA Center for Devices and Radiological Health; Center for Biologics Evaluation and Research", "source_url": "https://www.fda.gov/media/95862/download", "published_date": "2016-12-28", "acquired_date": "2026-12-31", "license_type": "Public domain (U.S. Government work; FDA website policy)", "license_url": "http://www.fda.gov/AboutFDA/AboutThisWebsite/WebsitePolicies/default.htm", "attribution": "Source: U.S. Food and Drug Administration (FDA). FDA website contents are in the public domain unless otherwise noted and may be republished freely without permission; credit to FDA is appreciated. No FDA endorsement is implied.", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": "library/biomedical/files/04-fda-postmarket-cybersecurity-medical-devices-2016.pdf", "sha256": "cf373dbe12c45896df215107477f9c2034c00dc0953f6b4cb76133be573cd0c1", "size_bytes": 1387127, "kind": "downloaded_file", "item_count": null, "related_lesson_id": "bme-beyond-04"}, {"id": "bme-lib-005", "title": "Magnetic Resonance Imaging (MRI) Fact Sheet", "college": "الهندسة الطبية الحيوية", "department": "أجهزة التصوير الطبي", "specialty": "Magnetic Resonance Imaging", "classification": "فيزياء ومبادئ التصوير بالرنين المغناطيسي ومخاطره", "content_type": "Fact sheet (PDF)", "source_name": "National Institute of Biomedical Imaging and Bioengineering (NIBIB), NIH", "author_publisher": "National Institute of Biomedical Imaging and Bioengineering, National Institutes of Health", "source_url": "https://www.nibib.nih.gov/sites/default/files/MRI%20Fact_Sheet.pdf", "published_date": "2019-12", "acquired_date": "2026-12-31", "license_type": "Public domain (U.S. Government work; NIH policy: most NIH information is public domain and may be freely downloaded and reproduced unless stated otherwise)", "license_url": "http://ocio.nih.gov/disclaimers", "attribution": "Courtesy: National Institute of Biomedical Imaging and Bioengineering, National Institutes of Health (NIBIB/NIH). No NIH endorsement is implied. No third-party image credits were found in this file on review 2026-12-31.", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": "library/biomedical/files/05-nibib-magnetic-resonance-imaging-fact-sheet-2019.pdf", "sha256": "29957dfa066ff2ac2a33c9ee5b71a39f1525b1fa9976bc51c3444e29c548b827", "size_bytes": 1009155, "kind": "downloaded_file", "item_count": null, "related_lesson_id": "bme-spec-03"}, {"id": "bme-lib-006", "title": "Criteria for Significant Risk Investigations of Magnetic Resonance Diagnostic Devices: Guidance for Industry and FDA Staff", "college": "الهندسة الطبية الحيوية", "department": "أجهزة التصوير الطبي", "specialty": "Magnetic Resonance Safety", "classification": "سلامة أجهزة الرنين المغناطيسي التشخيصية ومعدل الامتصاص النوعي SAR", "content_type": "Guidance document (PDF)", "source_name": "U.S. Food and Drug Administration (FDA)", "author_publisher": "FDA Center for Devices and Radiological Health", "source_url": "https://www.fda.gov/files/medical%20devices/published/Criteria-for-Significant-Risk-Investigations-of-Magnetic-Resonance-Diagnostic-Devices---Guidance-for-Industry-and-Food-and-Drug-Administration-Staff-%28PDF%29.pdf", "published_date": "2014-06-20", "acquired_date": "2026-12-31", "license_type": "Public domain (U.S. Government work; FDA website policy)", "license_url": "http://www.fda.gov/AboutFDA/AboutThisWebsite/WebsitePolicies/default.htm", "attribution": "Source: U.S. Food and Drug Administration (FDA). FDA website contents are in the public domain unless otherwise noted and may be republished freely without permission; credit to FDA is appreciated. No FDA endorsement is implied.", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": "library/biomedical/files/06-fda-magnetic-resonance-diagnostic-devices-2014.pdf", "sha256": "9e8ec391b7205ab1e7ef547fb5cef03c2aeb28691aef26657b12292c600cef25", "size_bytes": 79810, "kind": "downloaded_file", "item_count": null, "related_lesson_id": "bme-spec-03"}, {"id": "bme-lib-007", "title": "A Review on Direct Digital Conversion Techniques for Biomedical Signal Acquisition", "college": "الهندسة الطبية الحيوية", "department": "الإلكترونيات الطبية", "specialty": "Biomedical Signal Acquisition", "classification": "اكتساب الإشارات الحيوية ECG/EEG/PPG وتحويلها الرقمي", "content_type": "Review article (PDF)", "source_name": "Electronics (MDPI)", "author_publisher": "Yizhao Zhou, Shuang Song, Shiwei Wang, Yalong Wan, Tian Yang, Xiaopeng Yu, Menglian Zhao; MDPI", "source_url": "https://www.mdpi.com/2079-9292/12/12/2676/pdf", "published_date": "2023-06-15", "acquired_date": "2026-12-31", "license_type": "CC BY 4.0", "license_url": "https://creativecommons.org/licenses/by/4.0/", "attribution": "Zhou, Y. et al. A Review on Direct Digital Conversion Techniques for Biomedical Signal Acquisition. Electronics 2023, 12, 2676. DOI: 10.3390/electronics12122676. Licensed CC BY 4.0; indicate any changes.", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": "library/biomedical/files/07-mdpi-biomedical-signal-acquisition-review-2023.pdf", "sha256": "226a26e909eaba7230c6baad7fd7adb2798d3112177536b193b7f885de11f831", "size_bytes": 4118542, "kind": "downloaded_file", "item_count": null, "related_lesson_id": "bme-spec-02"}, {"id": "bme-lib-008", "title": "Enhancing ECG Disease Detection Accuracy Through Deep Learning Models and P-QRS-T Waveform Features", "college": "الهندسة الطبية الحيوية", "department": "أجهزة تخطيط القلب", "specialty": "ECG Signal Processing", "classification": "معالجة إشارة تخطيط القلب وخصائص موجة P-QRS-T والتعلم العميق", "content_type": "Research article (PDF)", "source_name": "PLOS ONE", "author_publisher": "Rida Nayyab, Asim Waris, Iqra Zaheer, Muhammad Jawad Khan, Fawwaz Hazzazi, Muhammad Adeel Ijaz, Hassan Ashraf, Syed Omer Gilani; PLOS", "source_url": "https://journals.plos.org/plosone/article/file?id=10.1371/journal.pone.0325358&type=printable", "published_date": "2025-06-10", "acquired_date": "2026-12-31", "license_type": "CC BY 4.0", "license_url": "https://creativecommons.org/licenses/by/4.0/", "attribution": "Nayyab, R. et al. Enhancing ECG disease detection accuracy through deep learning models and P-QRS-T waveform features. PLoS One 2025, 20(6): e0325358. DOI: 10.1371/journal.pone.0325358. Licensed CC BY 4.0; indicate any changes.", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": "library/biomedical/files/08-plos-ecg-disease-detection-deep-learning-2025.pdf", "sha256": "48d57724dc7690ac796718110da5106973122df0fc5399f07ebeebffbf669741", "size_bytes": 1407683, "kind": "downloaded_file", "item_count": null, "related_lesson_id": "bme-spec-01"}, {"id": "bme-lib-009", "title": "Imaging Modalities to Diagnose Carotid Artery Stenosis: Progress and Prospect", "college": "الهندسة الطبية الحيوية", "department": "أجهزة التصوير الطبي", "specialty": "Medical Imaging Modalities", "classification": "مقارنة وسائل التصوير الطبي: الموجات فوق الصوتية وCTA وMRA وOCT", "content_type": "Review article (PDF)", "source_name": "BioMedical Engineering OnLine (Springer Nature)", "author_publisher": "Ashish Saxena, Eddie Yin Kwee Ng, Soo Teik Lim; Springer Nature", "source_url": "https://link.springer.com/content/pdf/10.1186/s12938-019-0685-7.pdf", "published_date": "2019-05-28", "acquired_date": "2026-12-31", "license_type": "CC BY 4.0", "license_url": "https://creativecommons.org/licenses/by/4.0/", "attribution": "Saxena, A., Ng, E.Y.K. & Lim, S.T. Imaging modalities to diagnose carotid artery stenosis: progress and prospect. BioMed Eng OnLine 2019, 18:66. DOI: 10.1186/s12938-019-0685-7. Licensed CC BY 4.0; indicate any changes.", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": "library/biomedical/files/09-biomedengonline-imaging-modalities-carotid-2019.pdf", "sha256": "367d8dde84ea8cdb288c489442472b39d30850b5812848a56d5c5f0a3dfc498c", "size_bytes": 1903253, "kind": "downloaded_file", "item_count": null, "related_lesson_id": "bme-spec-03"}, {"id": "bme-lib-010", "title": "Recommended Guide for Determining and Reporting Uncertainties for Balances and Scales (NISTIR 6919)", "college": "الهندسة الطبية الحيوية", "department": "المعايرة والصيانة", "specialty": "Calibration and Measurement Uncertainty", "classification": "المعايرة وعدم يقين القياس والتتبع المترولوجي", "content_type": "Technical guide (PDF)", "source_name": "National Institute of Standards and Technology (NIST)", "author_publisher": "Val Miller; National Institute of Standards and Technology, U.S. Department of Commerce", "source_url": "https://www.nist.gov/system/files/documents/2017/04/28/NISTIR6919.pdf", "published_date": "2002-01", "acquired_date": "2026-12-31", "license_type": "Public domain in the United States (17 U.S.C. §105); NIST grants royalty-free worldwide rights to print, publish, prepare derivative works and distribute to the extent it may hold foreign copyright", "license_url": "https://www.nist.gov/open/copyright-fair-use-and-licensing-statements-srd-data-software-and-technical-series-publications", "attribution": "Source: National Institute of Standards and Technology (NIST), NISTIR 6919 (Val Miller, 2002). Acknowledge NIST as source; modified works must note the date and nature of changes. No NIST endorsement is implied.", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": true, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": "library/biomedical/files/10-nistir6919-balances-scales-uncertainty-2002.pdf", "sha256": "1c0b0802a775c447ffd04a03c8daa54e29df23061113c4df7691245acb063780", "size_bytes": 1054385, "kind": "downloaded_file", "item_count": null, "related_lesson_id": "bme-beyond-03"}, {"id": "bme-lib-011", "title": "Principles of Epidemiology in Public Health Practice, Third Edition: An Introduction to Applied Epidemiology and Biostatistics", "college": "الهندسة الطبية الحيوية", "department": "الأجهزة الطبية", "specialty": "Biostatistics and Research Methods", "classification": "الإحصاء الحيوي وتصميم الدراسات وتلخيص البيانات وقياس المخاطر", "content_type": "Self-study course book (PDF)", "source_name": "Centers for Disease Control and Prevention (CDC)", "author_publisher": "U.S. Department of Health and Human Services, Centers for Disease Control and Prevention, Office of Workforce and Career Development", "source_url": "https://archive.cdc.gov/www_cdc_gov/csels/dsepd/ss1978/SS1978.pdf", "published_date": "2012-05", "acquired_date": "2026-12-31", "license_type": "Public domain (U.S. Government work; CDC agency-materials policy with conditions)", "license_url": "https://www.cdc.gov/other/imagereuse.html", "attribution": "REQUIRED on display: Source: Centers for Disease Control and Prevention (CDC). This material is otherwise available free of charge on the CDC agency website. Use does not imply endorsement by CDC, ATSDR, HHS or the United States Government. CDC policy: do not change the substantive content (derivatives_allowed=false for substantive edits) and do not use CDC/HHS logos without written permission.", "commercial_allowed": true, "redistribution_allowed": true, "derivatives_allowed": false, "verification_status": "Approved for Commercial Use", "last_reviewed": "2026-12-31", "file_path": "library/biomedical/files/11-cdc-principles-epidemiology-biostatistics-2012.pdf", "sha256": "30256d4fa0d56481e6b55ae91eb2b45452ccca0c035ebdecc6ede3b7c7d8ee8b", "size_bytes": 6305461, "kind": "downloaded_file", "item_count": null, "related_lesson_id": "bme-beyond-04"}]$seed$::jsonb) as x(
 id text,title text,college text,department text,specialty text,classification text,
 content_type text,source_name text,author_publisher text,source_url text,
 published_date date,acquired_date date,license_type text,license_url text,
 attribution text,commercial_allowed boolean,redistribution_allowed boolean,
 derivatives_allowed boolean,verification_status text,last_reviewed date,
 file_path text,sha256 text,size_bytes bigint,kind text,item_count int,
 related_lesson_id text)
on conflict (id) do update set title=excluded.title,verification_status=excluded.verification_status,
 file_path=excluded.file_path,sha256=excluded.sha256,last_reviewed=excluded.last_reviewed;

-- بذرة امتحانات الهندسة الطبية الحيوية (36 سؤالاً، بلا مفاتيح)
insert into public.exam_repository(id,exam_id,lesson_id,college,department,subject,unit,level,difficulty,prompt_en,prompt_ar,options,points,qtype,status)
select * from jsonb_to_recordset($seed$[{"id": "bme-q-001", "exam_id": "exam-bme-eng-01", "lesson_id": "bme-eng-01", "college": "الهندسة الطبية الحيوية", "department": "الأجهزة الطبية", "subject": "التعريف بالجهاز الطبي ووصفه", "unit": "التواصل المهني / Professional Communication", "level": "Elementary", "difficulty": "easy", "prompt_en": "Which sentence describes a pulse oximeter most professionally?", "prompt_ar": "أي جملة تصف جهاز قياس الأكسجة بالنبض وصفاً مهنياً أدق؟", "options": ["It is a very powerful and excellent device.", "It measures SpO2 from 70% to 100% and displays the value on the front panel.", "It is the best device in the hospital.", "It works somehow with light and numbers."], "points": 2, "qtype": "mcq", "status": "Published"}, {"id": "bme-q-002", "exam_id": "exam-bme-eng-01", "lesson_id": "bme-eng-01", "college": "الهندسة الطبية الحيوية", "department": "الأجهزة الطبية", "subject": "التعريف بالجهاز الطبي ووصفه", "unit": "التواصل المهني / Professional Communication", "level": "Elementary", "difficulty": "easy", "prompt_en": "Match each term with its meaning: (1) alarm limit, (2) accessory, (3) specification, (4) display.", "prompt_ar": "طابِق كل مصطلح بمعناه: (1) حد الإنذار، (2) ملحق، (3) مواصفة، (4) شاشة عرض.", "options": {"left": ["alarm limit", "accessory", "specification", "display"], "right": ["a stated technical detail such as range or accuracy", "the screen that shows information", "a preset value that triggers a warning when crossed", "an extra part used with a device, such as a cable or probe"]}, "points": 3, "qtype": "matching", "status": "Published"}, {"id": "bme-q-003", "exam_id": "exam-bme-eng-01", "lesson_id": "bme-eng-01", "college": "الهندسة الطبية الحيوية", "department": "الأجهزة الطبية", "subject": "التعريف بالجهاز الطبي ووصفه", "unit": "التواصل المهني / Professional Communication", "level": "Elementary", "difficulty": "easy", "prompt_en": "Define 'alarm limit' in your own words and give one example of what happens when it is crossed.", "prompt_ar": "عرّف «حد الإنذار» بكلماتك الخاصة واذكر مثالاً واحداً لما يحدث عند تجاوزه.", "options": null, "points": 3, "qtype": "definition", "status": "Published"}, {"id": "bme-q-004", "exam_id": "exam-bme-eng-02", "lesson_id": "bme-eng-02", "college": "الهندسة الطبية الحيوية", "department": "السلامة الكهربائية الطبية", "subject": "قراءة تعليمات السلامة", "unit": "التواصل المهني / Professional Communication", "level": "Elementary", "difficulty": "easy", "prompt_en": "True or false: 'You should check the cable' is a stronger obligation than 'You must check the cable'.", "prompt_ar": "صح أم خطأ: عبارة «ينبغي أن تفحص الكابل» تفرض التزاماً أقوى من عبارة «يجب أن تفحص الكابل».", "options": ["True", "False"], "points": 2, "qtype": "true_false", "status": "Published"}, {"id": "bme-q-005", "exam_id": "exam-bme-eng-02", "lesson_id": "bme-eng-02", "college": "الهندسة الطبية الحيوية", "department": "السلامة الكهربائية الطبية", "subject": "قراءة تعليمات السلامة", "unit": "التواصل المهني / Professional Communication", "level": "Elementary", "difficulty": "easy", "prompt_en": "A label shows a crossed-out water drop. What does it require?", "prompt_ar": "يُظهر ملصق قطرة ماء عليها علامة منع. ماذا يتطلب ذلك؟", "options": ["Wash the device with water before use.", "Keep the device dry; do not let liquid enter it.", "Use the device only in humid rooms.", "Fill the device with distilled water."], "points": 2, "qtype": "mcq", "status": "Published"}, {"id": "bme-q-006", "exam_id": "exam-bme-eng-02", "lesson_id": "bme-eng-02", "college": "الهندسة الطبية الحيوية", "department": "السلامة الكهربائية الطبية", "subject": "قراءة تعليمات السلامة", "unit": "التواصل المهني / Professional Communication", "level": "Elementary", "difficulty": "medium", "prompt_en": "Case: Before a clinic session you find a mains-powered suction unit with a frayed power cable, and the floor beside it is wet. The label says 'Keep dry. Do not use if the cable is damaged.' State what you must do, what you must not do, and who you inform.", "prompt_ar": "حالة: قبل جلسة عيادة وجدت وحدة شفط تعمل بالكهرباء وكابلها مهترئ، والأرضية بجانبها مبتلة، والملصق يقول: «حافظ على الجفاف. لا تستخدم الجهاز إذا كان الكابل تالفاً». اذكر ما يجب أن تفعله، وما يجب ألا تفعله، ومن تُبلغ.", "options": null, "points": 6, "qtype": "case_study", "status": "Published"}, {"id": "bme-q-007", "exam_id": "exam-bme-eng-03", "lesson_id": "bme-eng-03", "college": "الهندسة الطبية الحيوية", "department": "المعايرة والصيانة", "subject": "كتابة تقرير عطل", "unit": "التواصل المهني / Professional Communication", "level": "Pre-Intermediate", "difficulty": "easy", "prompt_en": "Complete the report sentence: 'The pump failed its test, so we tagged it ___ ___ ___ and informed the ward.' (three words)", "prompt_ar": "أكمل جملة التقرير: «فشلت المضخة في الاختبار، فوسمناها ___ ___ ___ وأبلغنا الجناح». (ثلاث كلمات بالإنجليزية)", "options": null, "points": 2, "qtype": "fill_blank", "status": "Published"}, {"id": "bme-q-008", "exam_id": "exam-bme-eng-03", "lesson_id": "bme-eng-03", "college": "الهندسة الطبية الحيوية", "department": "المعايرة والصيانة", "subject": "كتابة تقرير عطل", "unit": "التواصل المهني / Professional Communication", "level": "Pre-Intermediate", "difficulty": "medium", "prompt_en": "Explain the difference between an observation and an opinion in a fault report, giving one example of each for the same loose-connector incident.", "prompt_ar": "اشرح الفرق بين الملاحظة والرأي في تقرير العطل، مع مثال واحد لكل منهما عن حادثة الموصل المرتخي نفسها.", "options": null, "points": 5, "qtype": "explain", "status": "Published"}, {"id": "bme-q-009", "exam_id": "exam-bme-eng-03", "lesson_id": "bme-eng-03", "college": "الهندسة الطبية الحيوية", "department": "المعايرة والصيانة", "subject": "كتابة تقرير عطل", "unit": "التواصل المهني / Professional Communication", "level": "Pre-Intermediate", "difficulty": "medium", "prompt_en": "Which closing line is acceptable in a fault report after a repair?", "prompt_ar": "أي سطر ختامي مقبول في تقرير عطل بعد إصلاح؟", "options": ["Repaired. Probably fine now.", "Tested for 30 minutes with a patient simulator; all readings within limits. Returned to service.", "The device looked OK, so I gave it back.", "Fixed it quickly; no need to test."], "points": 2, "qtype": "mcq", "status": "Published"}, {"id": "bme-q-010", "exam_id": "exam-bme-eng-04", "lesson_id": "bme-eng-04", "college": "الهندسة الطبية الحيوية", "department": "معالجة الإشارات الطبية", "subject": "عرض تقديمي ومناقشة النتائج", "unit": "التواصل المهني / Professional Communication", "level": "Intermediate", "difficulty": "medium", "prompt_en": "A monitor's measured alarm response time rises from 80 ms to 92 ms after a software update. Calculate the percentage change and state whether it is an increase or a decrease.", "prompt_ar": "ارتفع زمن استجابة إنذار جهاز مراقبة مقاساً من 80 مللي ثانية إلى 92 مللي ثانية بعد تحديث برمجي. احسب نسبة التغير واذكر هل هي زيادة أم نقصان.", "options": null, "points": 4, "qtype": "calculation", "status": "Published"}, {"id": "bme-q-011", "exam_id": "exam-bme-eng-04", "lesson_id": "bme-eng-04", "college": "الهندسة الطبية الحيوية", "department": "معالجة الإشارات الطبية", "subject": "عرض تقديمي ومناقشة النتائج", "unit": "التواصل المهني / Professional Communication", "level": "Intermediate", "difficulty": "medium", "prompt_en": "A graph shows two ECG filter outputs over time but has no legend. What is the main problem for the audience?", "prompt_ar": "يعرض رسم بياني خرجي مرشحين لتخطيط القلب عبر الزمن دون مفتاح توضيحي. ما المشكلة الرئيسة للجمهور؟", "options": ["The audience cannot tell which line belongs to which filter.", "The graph has too many colours.", "Time cannot be shown on a graph.", "Filters cannot be compared with graphs."], "points": 2, "qtype": "mcq", "status": "Published"}, {"id": "bme-q-012", "exam_id": "exam-bme-eng-04", "lesson_id": "bme-eng-04", "college": "الهندسة الطبية الحيوية", "department": "معالجة الإشارات الطبية", "subject": "عرض تقديمي ومناقشة النتائج", "unit": "التواصل المهني / Professional Communication", "level": "Intermediate", "difficulty": "medium", "prompt_en": "A student presents: 'Noise fell by 0.28 mV, a huge improvement, so patients will benefit.' Explain two weaknesses in this claim and rewrite it more precisely.", "prompt_ar": "يعرض طالب: «انخفض الضجيج بمقدار 0.28 مللي فولت، وهو تحسن ضخم، لذا سيستفيد المرضى». اشرح نقطتي ضعف في هذا الادعاء وأعد صياغته بدقة أكبر.", "options": null, "points": 5, "qtype": "explain", "status": "Published"}, {"id": "bme-q-013", "exam_id": "exam-bme-spec-01", "lesson_id": "bme-spec-01", "college": "الهندسة الطبية الحيوية", "department": "أجهزة تخطيط القلب", "subject": "الإشارات الحيوية وتخطيط القلب الكهربائي", "unit": "الإشارات الحيوية / Biosignals", "level": "Intermediate", "difficulty": "medium", "prompt_en": "On an ECG recorded at 25 mm/s, the distance between two consecutive R peaks is 20 small squares (1 mm each). Calculate the RR interval in seconds and the heart rate in bpm.", "prompt_ar": "في تخطيط قلب سُجّل بسرعة 25 مم/ثانية، المسافة بين قمتي R متتاليتين 20 مربعاً صغيراً (1 مم لكل مربع). احسب فترة RR بالثواني ونبض القلب بالنبضة في الدقيقة.", "options": null, "points": 4, "qtype": "calculation", "status": "Published"}, {"id": "bme-q-014", "exam_id": "exam-bme-spec-01", "lesson_id": "bme-spec-01", "college": "الهندسة الطبية الحيوية", "department": "أجهزة تخطيط القلب", "subject": "الإشارات الحيوية وتخطيط القلب الكهربائي", "unit": "الإشارات الحيوية / Biosignals", "level": "Intermediate", "difficulty": "medium", "prompt_en": "True or false: The T wave represents atrial depolarisation.", "prompt_ar": "صح أم خطأ: تمثل موجة T إزالة استقطاب الأذينين.", "options": ["True", "False"], "points": 2, "qtype": "true_false", "status": "Published"}, {"id": "bme-q-015", "exam_id": "exam-bme-spec-01", "lesson_id": "bme-spec-01", "college": "الهندسة الطبية الحيوية", "department": "أجهزة تخطيط القلب", "subject": "الإشارات الحيوية وتخطيط القلب الكهربائي", "unit": "الإشارات الحيوية / Biosignals", "level": "Intermediate", "difficulty": "hard", "prompt_en": "Case: An ECG trace shows a regular fine ripple at mains frequency plus a slow drifting baseline. The nurse asks you to confirm the patient's heart is abnormal. As the biomedical engineer, list your checks in order and state what you may and may not conclude.", "prompt_ar": "حالة: يُظهر تخطيط قلب تموّجاً دقيقاً منتظماً بتردد الكهرباء الرئيسة مع انحراف بطيء لخط الأساس. تطلب الممرضة تأكيد أن قلب المريض غير طبيعي. بصفتك مهندساً طبياً، اذكر فحوصك بالترتيب وبيّن ما يجوز وما لا يجوز أن تستنتجه.", "options": null, "points": 6, "qtype": "case_study", "status": "Published"}, {"id": "bme-q-016", "exam_id": "exam-bme-spec-02", "lesson_id": "bme-spec-02", "college": "الهندسة الطبية الحيوية", "department": "الإلكترونيات الطبية", "subject": "الحساسات والمكبرات والترشيح", "unit": "الإلكترونيات الطبية / Medical Electronics", "level": "Upper-Intermediate", "difficulty": "hard", "prompt_en": "An ECG front-end takes a 1 mV input and produces a 0.1 V output. Calculate the voltage gain as a ratio and in decibels.", "prompt_ar": "تأخذ واجهة تخطيط قلب دخلاً قدره 1 مللي فولت وتنتج خرجاً قدره 0.1 فولت. احسب كسب الجهد كنسبة وبالديسيبل.", "options": null, "points": 4, "qtype": "calculation", "status": "Published"}, {"id": "bme-q-017", "exam_id": "exam-bme-spec-02", "lesson_id": "bme-spec-02", "college": "الهندسة الطبية الحيوية", "department": "الإلكترونيات الطبية", "subject": "الحساسات والمكبرات والترشيح", "unit": "الإلكترونيات الطبية / Medical Electronics", "level": "Upper-Intermediate", "difficulty": "medium", "prompt_en": "Match each stage with its main job: (1) instrumentation amplifier, (2) high-pass filter, (3) low-pass filter, (4) notch filter.", "prompt_ar": "طابِق كل مرحلة بوظيفتها الرئيسة: (1) مكبر الأجهزة الدقيقة، (2) مرشح تمرير عالٍ، (3) مرشح تمرير منخفض، (4) مرشح الشق.", "options": {"left": ["instrumentation amplifier", "high-pass filter", "low-pass filter", "notch filter"], "right": ["reduces slow baseline wander", "targets mains-frequency interference", "amplifies the electrode difference while rejecting common-mode interference", "reduces muscle and radio-frequency noise"]}, "points": 3, "qtype": "matching", "status": "Published"}, {"id": "bme-q-018", "exam_id": "exam-bme-spec-02", "lesson_id": "bme-spec-02", "college": "الهندسة الطبية الحيوية", "department": "الإلكترونيات الطبية", "subject": "الحساسات والمكبرات والترشيح", "unit": "الإلكترونيات الطبية / Medical Electronics", "level": "Upper-Intermediate", "difficulty": "hard", "prompt_en": "Explain why simply turning the gain up can destroy ECG information, and why filter cut-off choice is a trade-off rather than 'more filtering is always better'.", "prompt_ar": "اشرح لماذا قد يدمّر رفع الكسب وحده معلومات تخطيط القلب، ولماذا يُعد اختيار تردد قطع المرشح موازنة لا قاعدة «ترشيح أكثر أفضل دائماً».", "options": null, "points": 5, "qtype": "explain", "status": "Published"}, {"id": "bme-q-019", "exam_id": "exam-bme-spec-03", "lesson_id": "bme-spec-03", "college": "الهندسة الطبية الحيوية", "department": "أجهزة التصوير الطبي", "subject": "التصوير الطبي والموجات فوق الصوتية", "unit": "التصوير الطبي / Medical Imaging", "level": "Upper-Intermediate", "difficulty": "medium", "prompt_en": "A clinician needs to image a deep abdominal structure and a superficial tendon in the same session. Which probe-frequency choice is correct?", "prompt_ar": "يحتاج طبيب إلى تصوير بنية بطنية عميقة ووتر سطحي في الجلسة نفسها. ما اختيار تردد المجس الصحيح؟", "options": ["High frequency for both, because higher is always better.", "Lower frequency for the deep structure and higher frequency for the superficial tendon.", "Higher frequency for the deep structure and lower for the tendon.", "The same frequency must be used for every structure."], "points": 2, "qtype": "mcq", "status": "Published"}, {"id": "bme-q-020", "exam_id": "exam-bme-spec-03", "lesson_id": "bme-spec-03", "college": "الهندسة الطبية الحيوية", "department": "أجهزة التصوير الطبي", "subject": "التصوير الطبي والموجات فوق الصوتية", "unit": "التصوير الطبي / Medical Imaging", "level": "Upper-Intermediate", "difficulty": "hard", "prompt_en": "An ultrasound echo returns 65 microseconds after the pulse was sent. Taking the speed of sound in soft tissue as 1540 m/s, calculate the depth of the reflecting boundary in centimetres.", "prompt_ar": "عاد صدى موجات فوق صوتية بعد 65 ميكروثانية من إرسال النبضة. باعتبار سرعة الصوت في الأنسجة الرخوة 1540 م/ثانية، احسب عمق الحد العاكس بالسنتيمترات.", "options": null, "points": 4, "qtype": "calculation", "status": "Published"}, {"id": "bme-q-021", "exam_id": "exam-bme-spec-03", "lesson_id": "bme-spec-03", "college": "الهندسة الطبية الحيوية", "department": "أجهزة التصوير الطبي", "subject": "التصوير الطبي والموجات فوق الصوتية", "unit": "التصوير الطبي / Medical Imaging", "level": "Upper-Intermediate", "difficulty": "medium", "prompt_en": "Define 'acoustic window' and explain why bone or gas in front of a target organ is a problem for ultrasound imaging.", "prompt_ar": "عرّف «النافذة الصوتية» واشرح لماذا يمثل العظم أو الغاز أمام العضو المستهدف مشكلة للتصوير بالموجات فوق الصوتية.", "options": null, "points": 3, "qtype": "definition", "status": "Published"}, {"id": "bme-q-022", "exam_id": "exam-bme-spec-04", "lesson_id": "bme-spec-04", "college": "الهندسة الطبية الحيوية", "department": "السلامة الكهربائية الطبية", "subject": "أساسيات السلامة الكهربائية والمعايرة", "unit": "السلامة والمعايرة / Safety and Calibration", "level": "Advanced", "difficulty": "hard", "prompt_en": "A Class I device's protective earth conductor is broken, but the device still switches on and appears to work. What is the correct engineering judgement?", "prompt_ar": "انقطع موصل الأرضي الواقي لجهاز من الفئة الأولى، لكن الجهاز ما زال يعمل ويبدو سليماً. ما الحكم الهندسي الصحيح؟", "options": ["It is safe because it still works.", "It must be removed from service: if insulation then fails, fault current has no safe path to earth.", "It is safe for short procedures only.", "It only needs a warning sticker while remaining in use."], "points": 2, "qtype": "mcq", "status": "Published"}, {"id": "bme-q-023", "exam_id": "exam-bme-spec-04", "lesson_id": "bme-spec-04", "college": "الهندسة الطبية الحيوية", "department": "السلامة الكهربائية الطبية", "subject": "أساسيات السلامة الكهربائية والمعايرة", "unit": "السلامة والمعايرة / Safety and Calibration", "level": "Advanced", "difficulty": "medium", "prompt_en": "Complete the sentence: 'Class II equipment does not rely on protective earth because it uses double or ___ insulation.'", "prompt_ar": "أكمل الجملة: «لا تعتمد أجهزة الفئة الثانية على الأرضي الواقي لأنها تستخدم عزلاً مزدوجاً أو ___».", "options": null, "points": 2, "qtype": "fill_blank", "status": "Published"}, {"id": "bme-q-024", "exam_id": "exam-bme-spec-04", "lesson_id": "bme-spec-04", "college": "الهندسة الطبية الحيوية", "department": "السلامة الكهربائية الطبية", "subject": "أساسيات السلامة الكهربائية والمعايرة", "unit": "السلامة والمعايرة / Safety and Calibration", "level": "Advanced", "difficulty": "hard", "prompt_en": "Case: During calibration of a thermometer, the reference is 37.0 °C and the device reads 37.6 °C at that point; at 35.0 °C reference it reads 35.1 °C, and at 39.0 °C reference it reads 39.1 °C. The tolerance is ±0.2 °C. Calculate the errors, decide pass or fail, and state your next steps including labelling and records.", "prompt_ar": "حالة: أثناء معايرة مقياس حرارة، القيمة المرجعية 37.0°م وقراءة الجهاز 37.6°م عند هذه النقطة؛ وعند مرجع 35.0°م يقرأ 35.1°م، وعند مرجع 39.0°م يقرأ 39.1°م. حد القبول ±0.2°م. احسب الأخطاء وقرر النجاح أو الرسوب واذكر خطواتك التالية شاملة الوسم والسجلات.", "options": null, "points": 6, "qtype": "case_study", "status": "Published"}, {"id": "bme-q-025", "exam_id": "exam-bme-beyond-01", "lesson_id": "bme-beyond-01", "college": "الهندسة الطبية الحيوية", "department": "المعايرة والصيانة", "subject": "قراءة كتيبات الخدمة وتتبع أعطال الأجهزة الطبية", "unit": "Service Documentation and Fault Finding", "level": "Advanced", "difficulty": "hard", "prompt_en": "Explain the block-boundary test logic in fault finding, and why only one variable should be changed at a time. Use a monitor with a correct sensor signal at the main board input but a blank display as your example.", "prompt_ar": "اشرح منطق اختبار حدود الكتل في تتبع الأعطال، ولماذا يُغيَّر متغير واحد فقط في كل مرة. استخدم مثال جهاز مراقبة إشارة حساسه صحيحة عند دخل اللوحة الرئيسة لكن شاشته فارغة.", "options": null, "points": 5, "qtype": "explain", "status": "Published"}, {"id": "bme-q-026", "exam_id": "exam-bme-beyond-01", "lesson_id": "bme-beyond-01", "college": "الهندسة الطبية الحيوية", "department": "المعايرة والصيانة", "subject": "قراءة كتيبات الخدمة وتتبع أعطال الأجهزة الطبية", "unit": "Service Documentation and Fault Finding", "level": "Advanced", "difficulty": "hard", "prompt_en": "A service manual specifies a 12.0 V rail with ±5% tolerance. You measure 12.8 V at the test point. Calculate the percentage deviation and decide whether the rail is within tolerance.", "prompt_ar": "يحدد كتيب خدمة خط تغذية 12.0 فولت بحد قبول ±5٪. قست 12.8 فولت عند نقطة الاختبار. احسب نسبة الانحراف وقرر هل الخط داخل حد القبول.", "options": null, "points": 4, "qtype": "calculation", "status": "Published"}, {"id": "bme-q-027", "exam_id": "exam-bme-beyond-01", "lesson_id": "bme-beyond-01", "college": "الهندسة الطبية الحيوية", "department": "المعايرة والصيانة", "subject": "قراءة كتيبات الخدمة وتتبع أعطال الأجهزة الطبية", "unit": "Service Documentation and Fault Finding", "level": "Advanced", "difficulty": "medium", "prompt_en": "Match each term with its meaning: (1) test point, (2) error code, (3) root cause, (4) service manual.", "prompt_ar": "طابِق كل مصطلح بمعناه: (1) نقطة اختبار، (2) رمز خطأ، (3) سبب جذري، (4) كتيب الخدمة.", "options": {"left": ["test point", "error code", "root cause", "service manual"], "right": ["the underlying reason a fault occurred, not just its symptom", "the manufacturer's technical document for servicing the device", "a defined location where a signal or voltage is measured", "a device-generated identifier for a detected fault condition"]}, "points": 3, "qtype": "matching", "status": "Published"}, {"id": "bme-q-028", "exam_id": "exam-bme-beyond-02", "lesson_id": "bme-beyond-02", "college": "الهندسة الطبية الحيوية", "department": "المعايرة والصيانة", "subject": "الصيانة الوقائية وإدارة الأجهزة الطبية", "unit": "Preventive Maintenance and Device Management", "level": "Advanced", "difficulty": "medium", "prompt_en": "In one month (600 hours) a ventilator is unavailable for 30 hours because of faults and waiting for parts. Calculate its availability percentage for that month.", "prompt_ar": "في شهر واحد (600 ساعة) تعذّر استخدام جهاز تنفس صناعي لمدة 30 ساعة بسبب أعطال وانتظار قطع غيار. احسب نسبة توفره في ذلك الشهر.", "options": null, "points": 4, "qtype": "calculation", "status": "Published"}, {"id": "bme-q-029", "exam_id": "exam-bme-beyond-02", "lesson_id": "bme-beyond-02", "college": "الهندسة الطبية الحيوية", "department": "المعايرة والصيانة", "subject": "الصيانة الوقائية وإدارة الأجهزة الطبية", "unit": "Preventive Maintenance and Device Management", "level": "Advanced", "difficulty": "hard", "prompt_en": "A device fails with the same fault three times in two months despite on-time preventive maintenance. What does a well-run programme do next?", "prompt_ar": "تعطّل جهاز بالعطل نفسه ثلاث مرات في شهرين رغم صيانة وقائية في موعدها. ماذا يفعل برنامج مُدار جيداً بعد ذلك؟", "options": ["Nothing; on-time completion proves the programme works.", "Review the loop: investigate root cause and change intervals, training, accessories or replacement planning as evidence indicates.", "Remove the device from the asset register so indicators improve.", "Only increase the paperwork for that device."], "points": 2, "qtype": "mcq", "status": "Published"}, {"id": "bme-q-030", "exam_id": "exam-bme-beyond-02", "lesson_id": "bme-beyond-02", "college": "الهندسة الطبية الحيوية", "department": "المعايرة والصيانة", "subject": "الصيانة الوقائية وإدارة الأجهزة الطبية", "unit": "Preventive Maintenance and Device Management", "level": "Advanced", "difficulty": "medium", "prompt_en": "Define 'downtime' for a medical device and give two different causes that can contribute to it.", "prompt_ar": "عرّف «زمن التوقف» لجهاز طبي واذكر سببين مختلفين يمكن أن يساهما فيه.", "options": null, "points": 3, "qtype": "definition", "status": "Published"}, {"id": "bme-q-031", "exam_id": "exam-bme-beyond-03", "lesson_id": "bme-beyond-03", "college": "الهندسة الطبية الحيوية", "department": "السلامة الكهربائية الطبية", "subject": "اختبار السلامة الكهربائية والمعايرة وضبط الجودة", "unit": "Safety Testing, Calibration and Quality Control", "level": "Professional", "difficulty": "hard", "prompt_en": "Case: A patient monitor passes all electrical safety tests, but its SpO2 simulator check reads 94% against a 90% reference, outside the ±2 percentage-point tolerance. A colleague says: 'Safety passed, so return it to the ward.' Evaluate this decision, distinguishing safety testing, calibration and quality control, and state the correct disposition.", "prompt_ar": "حالة: اجتاز جهاز مراقبة مريض كل اختبارات السلامة الكهربائية، لكن فحصه بمحاكي الأكسجة قرأ 94٪ مقابل مرجع 90٪، خارج حد قبول ±2 نقطة مئوية. يقول زميل: «نجحت السلامة، فأعده إلى الجناح». قيّم هذا القرار مميزاً بين اختبار السلامة والمعايرة وضبط الجودة، واذكر التصرف الصحيح.", "options": null, "points": 6, "qtype": "case_study", "status": "Published"}, {"id": "bme-q-032", "exam_id": "exam-bme-beyond-03", "lesson_id": "bme-beyond-03", "college": "الهندسة الطبية الحيوية", "department": "السلامة الكهربائية الطبية", "subject": "اختبار السلامة الكهربائية والمعايرة وضبط الجودة", "unit": "Safety Testing, Calibration and Quality Control", "level": "Professional", "difficulty": "medium", "prompt_en": "True or false: If a measured leakage current is just below its limit, measurement uncertainty can be ignored when deciding pass or fail.", "prompt_ar": "صح أم خطأ: إذا كان تيار التسرب المقاس أدنى بقليل من حده، فيمكن تجاهل عدم يقين القياس عند قرار النجاح أو الرسوب.", "options": ["True", "False"], "points": 2, "qtype": "true_false", "status": "Published"}, {"id": "bme-q-033", "exam_id": "exam-bme-beyond-03", "lesson_id": "bme-beyond-03", "college": "الهندسة الطبية الحيوية", "department": "السلامة الكهربائية الطبية", "subject": "اختبار السلامة الكهربائية والمعايرة وضبط الجودة", "unit": "Safety Testing, Calibration and Quality Control", "level": "Professional", "difficulty": "hard", "prompt_en": "A flow meter indicates 48.5 L/min against a traceable reference of 50.0 L/min. Calculate the error and the percent error, keeping the sign.", "prompt_ar": "يشير مقياس تدفق إلى 48.5 لتر/دقيقة مقابل مرجع قابل للتتبع قدره 50.0 لتر/دقيقة. احسب الخطأ ونسبة الخطأ مع الحفاظ على الإشارة.", "options": null, "points": 4, "qtype": "calculation", "status": "Published"}, {"id": "bme-q-034", "exam_id": "exam-bme-beyond-04", "lesson_id": "bme-beyond-04", "college": "الهندسة الطبية الحيوية", "department": "الأجهزة الطبية", "subject": "المعايير الدولية والابتكار وقراءة ورقة بحثية", "unit": "Standards, Innovation and Evidence", "level": "Professional", "difficulty": "hard", "prompt_en": "In a trial, the event rate is 30% with standard care and 24% with a new device. Calculate the absolute risk reduction in percentage points and the number needed to treat, rounding the final NNT up to a whole patient.", "prompt_ar": "في تجربة، نسبة الحدث 30٪ مع الرعاية القياسية و24٪ مع جهاز جديد. احسب خفض الخطر المطلق بالنقاط المئوية والعدد اللازم للعلاج، مع تقريب العدد الأخير لأعلى إلى مريض كامل.", "options": null, "points": 4, "qtype": "calculation", "status": "Published"}, {"id": "bme-q-035", "exam_id": "exam-bme-beyond-04", "lesson_id": "bme-beyond-04", "college": "الهندسة الطبية الحيوية", "department": "الأجهزة الطبية", "subject": "المعايير الدولية والابتكار وقراءة ورقة بحثية", "unit": "Standards, Innovation and Evidence", "level": "Professional", "difficulty": "hard", "prompt_en": "Define 'confounding' in a device study and give one example relevant to comparing two monitors in different hospital wards.", "prompt_ar": "عرّف «الإرباك» (confounding) في دراسة جهاز واذكر مثالاً واحداً ذا صلة بمقارنة جهازي مراقبة في جناحين مختلفين بالمستشفى.", "options": null, "points": 3, "qtype": "definition", "status": "Published"}, {"id": "bme-q-036", "exam_id": "exam-bme-beyond-04", "lesson_id": "bme-beyond-04", "college": "الهندسة الطبية الحيوية", "department": "الأجهزة الطبية", "subject": "المعايير الدولية والابتكار وقراءة ورقة بحثية", "unit": "Standards, Innovation and Evidence", "level": "Professional", "difficulty": "hard", "prompt_en": "A paper reports a new alarm algorithm: p = 0.01, but the improvement is 0.2 fewer false alarms per patient-day (95% confidence interval 0.05 to 0.35), tested in a well-staffed unit with stable power. Explain why 'statistically significant' is not enough to adopt it in a Sudanese hospital, covering effect size, the confidence interval, and applicability.", "prompt_ar": "تذكر ورقة بحثية خوارزمية إنذار جديدة: p = 0.01، لكن التحسن 0.2 إنذار كاذب أقل لكل مريض-يوم (فاصل ثقة 95٪ من 0.05 إلى 0.35)، واختُبرت في وحدة جيدة التوظيف مستقرة الكهرباء. اشرح لماذا لا تكفي «الدلالة الإحصائية» لاعتمادها في مستشفى سوداني، متناولاً حجم الأثر وفاصل الثقة وقابلية التطبيق.", "options": null, "points": 5, "qtype": "explain", "status": "Published"}]$seed$::jsonb) as x(
 id text,exam_id text,lesson_id text,college text,department text,subject text,
 unit text,level text,difficulty text,prompt_en text,prompt_ar text,options jsonb,
 points numeric,qtype text,status text)
on conflict (id) do update set prompt_en=excluded.prompt_en,prompt_ar=excluded.prompt_ar,
 options=excluded.options,points=excluded.points,status=excluded.status;

-- (تُدمج هنا لاحقاً INSERTات public.exam_repository — أسئلة بلا إجابات)


-- بذرة مفاتيح الإجابة الرسمية (36 مفتاحاً) — خادم فقط
insert into public.official_answer_key_repository(question_id,exam_id,correct_answer,accepted_alternatives,solution_steps,equations,explanation_ar,points,grading_criteria,deduction_errors,"references",key_version,review_status)
select * from jsonb_to_recordset($seed$[{"question_id": "bme-q-001", "exam_id": "exam-bme-eng-01", "correct_answer": "It measures SpO2 from 70% to 100% and displays the value on the front panel.", "accepted_alternatives": ["The sentence giving the SpO2 range 70% to 100% and the display location"], "solution_steps": ["Separate function, specification and location.", "Reject vague praise such as 'powerful' or 'best'.", "The professional sentence gives a checkable range with units and names where the value is shown."], "equations": [], "explanation_ar": "الوصف المهني يذكر الوظيفة ومواصفة رقمية بوحدة ومكان العرض، ويتجنب المدح الغامض مثل «قوي جداً» أو «الأفضل».", "points": 2, "grading_criteria": ["Chooses the sentence with a numeric range and unit", "Rejects vague, unverifiable praise"], "deduction_errors": ["Choosing a sentence with praise but no checkable specification: no marks"], "references": ["bme-eng-01 scientific content: function, parts and specifications"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-002", "exam_id": "exam-bme-eng-01", "correct_answer": "alarm limit = a preset value that triggers a warning when crossed; accessory = an extra part used with a device, such as a cable or probe; specification = a stated technical detail such as range or accuracy; display = the screen that shows information", "accepted_alternatives": ["1-c, 2-d, 3-a, 4-b using the order of the right-hand list"], "solution_steps": ["Match each term to the meaning that states its function.", "Check that no meaning is used twice."], "equations": [], "explanation_ar": "حد الإنذار قيمة مضبوطة تطلق تحذيراً عند تجاوزها، والملحق جزء إضافي كالكابل، والمواصفة تفصيل فني معلن، وشاشة العرض تُظهر المعلومات.", "points": 3, "grading_criteria": ["One mark-equivalent per correct pair, scaled to the question points"], "deduction_errors": ["Each incorrectly matched pair loses its share of the points"], "references": ["bme-eng-01 vocabulary"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-003", "exam_id": "exam-bme-eng-01", "correct_answer": "An alarm limit is a preset threshold value for a measured parameter; when the measured value crosses it, the device warns the user, for example sounding an audible alarm and highlighting the value when heart rate rises above the set upper limit.", "accepted_alternatives": ["A preset threshold that triggers a warning when crossed, with any valid device example"], "solution_steps": ["State that the limit is set in advance for a measured parameter.", "State the consequence of crossing it: a warning/alarm.", "Give one concrete example."], "equations": [], "explanation_ar": "حد الإنذار قيمة عتبة مضبوطة مسبقاً لمتغير مقاس؛ فإذا تجاوزتها القيمة المقاسة نبّه الجهاز المستخدم صوتياً أو بصرياً.", "points": 3, "grading_criteria": ["Preset threshold idea (1)", "Warning consequence (1)", "Valid example (1)"], "deduction_errors": ["Defining it only as 'an alarm' without the preset threshold: lose 1 point", "No example: lose 1 point"], "references": ["bme-eng-01 vocabulary: alarm limit"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-004", "exam_id": "exam-bme-eng-02", "correct_answer": "False", "accepted_alternatives": ["False — 'must' is the requirement; 'should' is a strong recommendation"], "solution_steps": ["'Must' expresses a requirement.", "'Should' expresses a strong recommendation, which is weaker."], "equations": [], "explanation_ar": "كلمة must تعني وجوباً ملزماً، أما should فهي توصية قوية أضعف من الوجوب، لذا العبارة خاطئة.", "points": 2, "grading_criteria": ["Correct truth value with the must/should distinction"], "deduction_errors": ["Answering True: no marks"], "references": ["bme-eng-02 scientific content: modal verbs of obligation"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-005", "exam_id": "exam-bme-eng-02", "correct_answer": "Keep the device dry; do not let liquid enter it.", "accepted_alternatives": ["Keep dry / protect from liquid ingress"], "solution_steps": ["A crossed-out symbol prohibits the pictured thing.", "The pictured thing is water, so liquid must be kept away from the device."], "equations": [], "explanation_ar": "علامة المنع فوق قطرة الماء تعني إبقاء الجهاز جافاً ومنع دخول السوائل إليه.", "points": 2, "grading_criteria": ["Selects the keep-dry requirement"], "deduction_errors": ["Interpreting the symbol as an instruction to add water: no marks"], "references": ["bme-eng-02 scientific content: safety symbols"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-006", "exam_id": "exam-bme-eng-02", "correct_answer": "Do not switch it on or use it on a patient; keep people away from the wet area, disconnect it from the mains only if that can be done safely with dry hands (otherwise isolate the supply), tag it out of service, and inform the supervisor/biomedical engineering team and the clinic staff so an alternative unit is provided. Never tape over the frayed cable as a repair or bypass any fuse/protection.", "accepted_alternatives": ["Remove from service, tag, report to supervisor and clinical staff, provide alternative; no use, no improvised repair"], "solution_steps": ["Read the label: two prohibitions apply — wet environment and damaged cable.", "Stop use and prevent others using it (tag/quarantine).", "Isolate power safely; do not handle mains parts with wet hands.", "Report to supervisor/biomedical team and inform clinic staff; arrange a safe alternative.", "No improvised repair such as taping the cable."], "equations": [], "explanation_ar": "يجتمع خطرا الكابل التالف والماء قرب الكهرباء، فيُمنع الاستخدام فوراً ويُعزل الجهاز ويُوسم خارج الخدمة ويُبلَّغ المشرف وفريق الهندسة الطبية والطاقم السريري، دون أي إصلاح مرتجل.", "points": 6, "grading_criteria": ["Refuses use on a patient (2)", "Safe isolation and tagging out of service (2)", "Informs supervisor/biomedical team and clinic staff, alternative arranged (1)", "Rejects improvised repair (1)"], "deduction_errors": ["Suggesting taping the cable and continuing: lose 3 points", "Using it because the clinic is busy: no marks for the safety decision"], "references": ["bme-eng-02 scientific content: prohibitions and unclear/unsafe instructions", "IEC 60601-1 general safety principles"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-007", "exam_id": "exam-bme-eng-03", "correct_answer": "out of service", "accepted_alternatives": ["out-of-service"], "solution_steps": ["The pump failed its test and must not be used.", "The standard tag phrase for a device withdrawn from use is 'out of service'."], "equations": [], "explanation_ar": "العبارة القياسية لجهاز سُحب من الاستخدام بعد فشل اختباره هي out of service أي خارج الخدمة.", "points": 2, "grading_criteria": ["Exact phrase 'out of service'"], "deduction_errors": ["'Broken' or 'not working' alone: half marks at most, as it is not the formal tag status"], "references": ["bme-eng-03 vocabulary: out of service"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-008", "exam_id": "exam-bme-eng-03", "correct_answer": "An observation is a checkable fact recorded from inspection or measurement, e.g. 'The SpO2 connector was loose and the signal returned when it was reseated.' An opinion assigns cause or blame without evidence, e.g. 'The nurse damaged the connector.' Reports must record observations and test evidence; unproven blame must be omitted because it misleads repair decisions and is unfair to staff.", "accepted_alternatives": ["Observation = verifiable fact; opinion = unproven cause/blame, with matching examples"], "solution_steps": ["Define observation as a checkable fact.", "Define opinion as interpretation/blame without evidence.", "Give one example of each about the loose connector.", "State why opinions are excluded."], "equations": [], "explanation_ar": "الملاحظة حقيقة قابلة للتحقق بالفحص أو القياس، أما الرأي فينسب سبباً أو لوماً بلا دليل؛ والتقرير يوثّق الملاحظات والأدلة فقط.", "points": 5, "grading_criteria": ["Both definitions correct (2)", "One valid example of each (2)", "Reason for excluding unproven blame (1)"], "deduction_errors": ["Examples swapped or both factual: lose 2 points"], "references": ["bme-eng-03 scientific content: observation versus opinion"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-009", "exam_id": "exam-bme-eng-03", "correct_answer": "Tested for 30 minutes with a patient simulator; all readings within limits. Returned to service.", "accepted_alternatives": ["The line stating the defined test, its duration, result and return-to-service status"], "solution_steps": ["'Repaired' may only be written after a defined test is performed and passed.", "Only one option states what was tested, for how long, and the result."], "equations": [], "explanation_ar": "لا يُكتب «تم الإصلاح» إلا بعد اختبار محدد ناجح، مع ذكر ما اختُبر ومدته ونتيجته وحالة الجهاز.", "points": 2, "grading_criteria": ["Selects the test-based closing line"], "deduction_errors": ["Accepting appearance or assumption as proof of repair: no marks"], "references": ["bme-eng-03 scientific content: test before claiming repair"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-010", "exam_id": "exam-bme-eng-04", "correct_answer": "+15% (a 15% increase)", "accepted_alternatives": ["15% increase", "15 percent increase", "+15 percent"], "solution_steps": ["Percentage change = ((new - old) / old) x 100.", "((92 - 80) / 80) x 100 = (12 / 80) x 100 = +15%.", "The positive sign means an increase relative to the original 80 ms."], "equations": ["Percentage change = ((new - old) / old) x 100"], "explanation_ar": "الفرق 12 مللي ثانية مقسوماً على القيمة الأصلية 80 يساوي 0.15، أي زيادة بنسبة 15٪ عن القيمة قبل التحديث.", "points": 4, "grading_criteria": ["Correct formula with the original value as base (1)", "Correct substitution (1)", "Result 15% (1)", "Identified as an increase (1)"], "deduction_errors": ["Using 92 as the base: lose 2 points", "Omitting increase/decrease: lose 1 point"], "references": ["bme-eng-04 equation: percentage change"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-011", "exam_id": "exam-bme-eng-04", "correct_answer": "The audience cannot tell which line belongs to which filter.", "accepted_alternatives": ["Without a legend the two lines cannot be identified"], "solution_steps": ["A graph needs a title, labelled axes with units, and a legend when more than one line is shown.", "Without the legend, each line's identity is unknown, so no comparison is possible."], "equations": [], "explanation_ar": "عند عرض أكثر من خط يجب وجود مفتاح يعرّف كل خط، وإلا تعذّرت المقارنة بين المرشحين.", "points": 2, "grading_criteria": ["Identifies the missing legend as the barrier to comparison"], "deduction_errors": ["Blaming colour or the time axis: no marks"], "references": ["bme-eng-04 scientific content: graph requirements"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-012", "exam_id": "exam-bme-eng-04", "correct_answer": "Weakness 1: 0.28 mV has no stated base, so its relative size is unknown — a percentage must name the starting value (e.g. from 0.40 mV to 0.12 mV is a 70% reduction). Weakness 2: a bench/classroom signal improvement does not prove clinical benefit; engineering performance and patient outcome need different evidence. Precise rewrite: 'In this bench test, noise fell from 0.40 mV to 0.12 mV, a 70% reduction relative to the starting value; clinical benefit was not measured.'", "accepted_alternatives": ["Any rewrite naming the base value/percentage and limiting the claim to the test performed"], "solution_steps": ["Identify the missing base for judging 0.28 mV.", "Identify the unjustified jump from bench performance to patient benefit.", "Rewrite with starting and ending values, percentage, and a stated limitation."], "equations": ["Percentage change = ((new - old) / old) x 100"], "explanation_ar": "لا تُقيَّم قيمة الانخفاض دون قيمته الأصلية، وتحسّن إشارة في اختبار معملي لا يثبت فائدة سريرية للمرضى؛ فالصياغة الدقيقة تذكر القيمتين والنسبة وحدود الاختبار.", "points": 5, "grading_criteria": ["Missing-base weakness (1.5)", "Unproven clinical-benefit weakness (1.5)", "Precise rewrite with values, percentage and limitation (2)"], "deduction_errors": ["Rewrite still claiming patient benefit: lose 2 points"], "references": ["bme-eng-04 scientific content: percentages, claims and limitations"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-013", "exam_id": "exam-bme-spec-01", "correct_answer": "RR interval = 0.80 s; heart rate = 75 bpm", "accepted_alternatives": ["0.8 s and 75 bpm", "RR 0.80 seconds, HR 75 beats per minute"], "solution_steps": ["At 25 mm/s, each 1 mm small square represents 1/25 = 0.04 s.", "RR interval = 20 x 0.04 = 0.80 s.", "Heart rate = 60 / 0.80 = 75 bpm."], "equations": ["Time per small square = 1 mm / 25 mm/s = 0.04 s", "Heart rate (bpm) = 60 / RR interval (s)"], "explanation_ar": "كل مربع صغير يساوي 0.04 ثانية، ففترة RR تساوي 20×0.04=0.80 ثانية، والنبض 60÷0.80=75 نبضة في الدقيقة.", "points": 4, "grading_criteria": ["0.04 s per small square (1)", "RR = 0.80 s (1)", "Heart-rate formula (1)", "75 bpm with unit (1)"], "deduction_errors": ["Using 0.2 s per small square (large-square value): lose 2 points", "Missing units: lose 0.5 point"], "references": ["bme-spec-01 equation: heart rate from RR interval"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-014", "exam_id": "exam-bme-spec-01", "correct_answer": "False", "accepted_alternatives": ["False — the T wave is ventricular repolarisation; the P wave is atrial depolarisation"], "solution_steps": ["P wave = atrial depolarisation.", "QRS complex = ventricular depolarisation.", "T wave = ventricular repolarisation, so the statement is false."], "equations": [], "explanation_ar": "موجة P هي إزالة استقطاب الأذينين، ومركب QRS إزالة استقطاب البطينين، أما موجة T فهي عودة استقطاب البطينين.", "points": 2, "grading_criteria": ["Correct truth value; correction naming ventricular repolarisation earns full credit in written form"], "deduction_errors": ["Answering True: no marks"], "references": ["bme-spec-01 scientific content: ECG waves"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-015", "exam_id": "exam-bme-spec-01", "correct_answer": "Checks: confirm lead and recording speed noted; inspect skin preparation and electrode contact/expiry; check cable and lead-wire condition and routing away from mains cables; ask about patient movement/shivering and breathing-related drift; repeat the recording after correcting contact and cable issues; compare with a simulator/test signal if available. Conclusion: the ripple indicates mains interference and the drift indicates baseline wander — both recording-chain artefacts. The engineer may conclude the recording quality is inadequate and must be repeated; they may not diagnose the patient's heart from this trace — diagnosis is a clinical decision on a clean recording.", "accepted_alternatives": ["Artefact checks (electrodes, cable, movement, settings) before any conclusion; no diagnosis from an artefact-laden trace"], "solution_steps": ["Identify the two artefacts: mains interference and baseline wander.", "Check electrodes/skin preparation and cable condition.", "Consider patient movement and breathing.", "Repeat after correction; verify chain with a test signal if possible.", "State the limit: signal-quality conclusion only, no cardiac diagnosis."], "equations": [], "explanation_ar": "التموّج المنتظم تداخل من الكهرباء الرئيسة والانحراف البطيء تذبذب خط الأساس، وكلاهما عيب في سلسلة التسجيل؛ فيفحص المهندس الأقطاب والكابل والحركة ويعيد التسجيل، ولا يشخّص القلب من أثر مشوّش.", "points": 6, "grading_criteria": ["Correctly names both artefacts (2)", "Ordered recording-chain checks (2)", "Repeat/verify step (1)", "Refuses diagnosis, states engineer's limit (1)"], "deduction_errors": ["Confirming cardiac abnormality from this trace: lose 3 points", "Replacing the monitor before checking electrodes/cable: lose 1 point"], "references": ["bme-spec-01 scientific content: artefacts and signal quality"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-016", "exam_id": "exam-bme-spec-02", "correct_answer": "Gain = 100 (ratio), equal to 40 dB", "accepted_alternatives": ["100x, 40 dB", "gain 100, 40 decibels"], "solution_steps": ["Convert to the same unit: Vin = 1 mV = 0.001 V.", "Gain = Vout / Vin = 0.1 / 0.001 = 100.", "Gain (dB) = 20 log10(100) = 20 x 2 = 40 dB."], "equations": ["Gain = Vout / Vin", "Gain (dB) = 20 log10(Vout / Vin)"], "explanation_ar": "بتوحيد الوحدات يكون الكسب 0.1÷0.001=100، وبالديسيبل 20×لوغاريتم(100)=40 ديسيبل.", "points": 4, "grading_criteria": ["Unit conversion (1)", "Gain ratio 100 (1)", "dB formula (1)", "40 dB (1)"], "deduction_errors": ["Using 10 log10 (power formula) for voltage gain: lose 1.5 points", "Forgetting mV-to-V conversion: lose 2 points"], "references": ["bme-spec-02 equations: gain and gain in dB"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-017", "exam_id": "exam-bme-spec-02", "correct_answer": "instrumentation amplifier = amplifies the electrode difference while rejecting common-mode interference; high-pass filter = reduces slow baseline wander; low-pass filter = reduces muscle and radio-frequency noise; notch filter = targets mains-frequency interference", "accepted_alternatives": ["1-c, 2-a, 3-d, 4-b using the order of the right-hand list"], "solution_steps": ["Match by the frequency or signal each stage acts on.", "Check that no job is used twice."], "equations": [], "explanation_ar": "مكبر الأجهزة يضخّم الفرق ويرفض التداخل المشترك، والتمرير العالي يقلل انحراف خط الأساس، والتمرير المنخفض يقلل ضجيج العضلات والترددات الراديوية، ومرشح الشق يستهدف تردد الكهرباء الرئيسة.", "points": 3, "grading_criteria": ["One mark-equivalent per correct pair, scaled to the question points"], "deduction_errors": ["Swapping high-pass and low-pass jobs loses both pairs' shares"], "references": ["bme-spec-02 scientific content: amplifiers and filters"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-018", "exam_id": "exam-bme-spec-02", "correct_answer": "Excess gain drives the amplifier/ADC beyond its output range, so peaks saturate and are clipped flat; the clipped shape no longer represents the true signal and the lost peak information cannot be recovered. Every filter also acts on the wanted signal: a high-pass cut-off set too high distorts slow waveform components, and a low-pass cut-off set too low smooths sharp QRS detail. Cut-off choice therefore trades cleanliness against waveform fidelity and must be verified with test signals before clinical use.", "accepted_alternatives": ["Saturation/clipping from excess gain; filters distort wanted components, so cleanliness trades against fidelity"], "solution_steps": ["Explain saturation and clipping of peaks.", "State that clipped information is unrecoverable.", "Give one wanted-signal distortion from each filter direction or one clear example.", "Conclude with the cleanliness-versus-fidelity trade-off and test-signal verification."], "equations": ["Gain = Vout / Vin"], "explanation_ar": "الكسب الزائد يدفع المكبر إلى التشبع فتُقصّ القمم وتضيع معلوماتها نهائياً، وكل مرشح يؤثر أيضاً في الإشارة المطلوبة فيشوّه مكوناتها، لذا فاختيار تردد القطع موازنة بين النظافة ودقة شكل الموجة تُتحقق بإشارات اختبار.", "points": 5, "grading_criteria": ["Saturation/clipping mechanism (2)", "Irrecoverable information loss (1)", "Filter distortion of wanted signal (1)", "Trade-off conclusion with verification (1)"], "deduction_errors": ["Claiming clipping can be undone in software: lose 1 point"], "references": ["bme-spec-02 scientific content: gain, saturation and filter trade-offs"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-019", "exam_id": "exam-bme-spec-03", "correct_answer": "Lower frequency for the deep structure and higher frequency for the superficial tendon.", "accepted_alternatives": ["Low frequency penetrates to deep structures; high frequency gives finer detail for superficial structures"], "solution_steps": ["Higher frequency gives finer detail but is absorbed faster, so penetration is shallow.", "Deep structures therefore need lower frequency.", "A superficial tendon can use higher frequency for finer resolution."], "equations": [], "explanation_ar": "التردد الأعلى يعطي تفاصيل أدق لكنه يُمتص أسرع فيقل عمق النفاذ؛ لذا تحتاج البنية العميقة تردداً أقل، بينما يناسب الوتر السطحي تردد أعلى لدقة تفاصيل أفضل.", "points": 2, "grading_criteria": ["Selects lower frequency for depth and higher frequency for superficial detail"], "deduction_errors": ["Reversing the two choices or claiming higher frequency is always better: no marks"], "references": ["bme-spec-03 scientific content: frequency, resolution and penetration"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-020", "exam_id": "exam-bme-spec-03", "correct_answer": "Approximately 5.0 cm", "accepted_alternatives": ["5 cm", "5.005 cm", "0.050 m"], "solution_steps": ["Depth = (c x t) / 2, dividing by two for the round trip.", "Depth = (1540 x 65 x 10^-6) / 2 = 0.1001 / 2 = 0.05005 m.", "0.05005 m = 5.005 cm, approximately 5.0 cm."], "equations": ["Depth = (c x t) / 2"], "explanation_ar": "العمق يساوي سرعة الصوت في زمن الصدى مقسوماً على اثنين لرحلة الذهاب والعودة: (1540×65×10^-6)÷2 ≈ 0.05 متر أي نحو 5.0 سم.", "points": 4, "grading_criteria": ["Pulse-echo formula with division by two (1.5)", "Correct microsecond conversion (1)", "Result about 5.0 cm with unit (1.5)"], "deduction_errors": ["Forgetting to divide by two (about 10 cm): lose 2 points", "Microsecond conversion error: lose 1.5 points"], "references": ["bme-spec-03 equation: pulse-echo depth"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-021", "exam_id": "exam-bme-spec-03", "correct_answer": "An acoustic window is a path/region through which ultrasound can reach the target and return with usable echoes, typically through soft tissue or fluid. Bone and gas reflect/absorb ultrasound strongly, casting an acoustic shadow behind them, so structures deeper than the bone or gas receive little sound and cannot be imaged through that path; the operator must find another window.", "accepted_alternatives": ["A usable sound path to the target; bone/gas strongly reflect and shadow deeper tissue"], "solution_steps": ["Define the window as a usable transmission path.", "State strong reflection/absorption by bone and gas.", "State the shadowing consequence and the need for another window."], "equations": [], "explanation_ar": "النافذة الصوتية مسار يصل عبره الصوت إلى الهدف ويعود بصدى قابل للاستخدام، أما العظم والغاز فيعكسان الصوت بقوة ويلقيان ظلاً صوتياً يحجب ما خلفهما.", "points": 3, "grading_criteria": ["Correct definition (1.5)", "Bone/gas reflection and shadowing (1.5)"], "deduction_errors": ["Defining it as a screen setting or display window: no marks"], "references": ["bme-spec-03 vocabulary: acoustic window; scientific content on shadowing"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-022", "exam_id": "exam-bme-spec-04", "correct_answer": "It must be removed from service: if insulation then fails, fault current has no safe path to earth.", "accepted_alternatives": ["Withdraw from service — Class I protection depends on protective earth plus basic insulation"], "solution_steps": ["Class I protection relies on protective earth plus basic insulation.", "With earth broken, an insulation fault can make accessible parts live with no fault current to trip protection.", "Apparent normal operation does not prove safety."], "equations": [], "explanation_ar": "حماية الفئة الأولى تعتمد على الأرضي الواقي مع العزل الأساسي؛ فإذا انقطع الأرضي وبقي الجهاز يعمل ظاهرياً، فإن عطل عزل لاحق قد يجعل الأجزاء الملموسة مكهربة دون مسار آمن لتيار العطل، فيُسحب الجهاز من الخدمة.", "points": 2, "grading_criteria": ["Selects removal from service with the fault-current reasoning"], "deduction_errors": ["Judging safety by apparent operation: no marks"], "references": ["bme-spec-04 scientific content: Class I and protective earth", "IEC 60601-1 protection classes"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-023", "exam_id": "exam-bme-spec-04", "correct_answer": "reinforced", "accepted_alternatives": ["reinforced insulation"], "solution_steps": ["Class II protection is provided by insulation, not earth.", "The standard pairing is 'double or reinforced insulation'."], "equations": [], "explanation_ar": "حماية الفئة الثانية بالعزل لا بالأرضي، والعبارة القياسية: عزل مزدوج أو معزَّز (reinforced).", "points": 2, "grading_criteria": ["Exact term 'reinforced'"], "deduction_errors": ["'Thick' or 'extra' alone: half marks at most"], "references": ["bme-spec-04 scientific content: Class II insulation"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-024", "exam_id": "exam-bme-spec-04", "correct_answer": "Errors: at 35.0 °C, +0.1 °C (within ±0.2); at 37.0 °C, +0.6 °C (outside tolerance); at 39.0 °C, +0.1 °C (within). Decision: FAIL overall, because one point across the range exceeds tolerance — a single passing point does not pass the device. Next steps: do not return it to clinical use as calibrated; adjust/repair only if authorised and trained, then re-measure at several points across the range; if it cannot be brought within tolerance, tag it out of service and escalate. Label only after a passing re-test with calibration date and due date, and file the certificate/record with as-found and as-left errors, reference identity/traceability and uncertainty.", "accepted_alternatives": ["Errors +0.1, +0.6, +0.1 °C; overall fail; authorised adjustment then full re-measure, labelling and traceable record"], "solution_steps": ["Error = device reading - reference value at each point.", "Compare each error with the ±0.2 °C tolerance.", "Overall decision fails if any point fails.", "Adjustment only if authorised/trained, followed by re-measurement across the range.", "Label with dates only after passing; file certificate with traceability and uncertainty."], "equations": ["Error = device reading - reference value"], "explanation_ar": "الأخطاء +0.1 و+0.6 و+0.1 درجة؛ ونقطة 37.0 تتجاوز حد ±0.2 فيرسب الجهاز ككل، فلا يعود للاستخدام كمُعايَر، ويُضبط فقط إن كان المهندس مخوّلاً ومدرباً ثم يعاد القياس عبر المدى، ولا يُوسم بتاريخ المعايرة إلا بعد نجاح إعادة الاختبار مع حفظ شهادة موثقة بالتتبعية وعدم اليقين.", "points": 6, "grading_criteria": ["Three errors correct (2)", "Overall fail decision with reasoning (1.5)", "Authorised adjustment/repair and full re-measure (1)", "Labelling and traceable records (1.5)"], "deduction_errors": ["Passing the device because two of three points pass: lose 2.5 points", "Labelling it calibrated before a passing re-test: lose 1.5 points"], "references": ["bme-spec-04 scientific content: calibration sequence, error and uncertainty"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-025", "exam_id": "exam-bme-beyond-01", "correct_answer": "Divide the system into functional blocks (power, sensing, processing, display, actuation) and test at block boundaries against manual tolerances. Correct input to a block with wrong output places suspicion inside that block; an already-wrong input sends the search upstream. Here the sensing block output is correct at the board input, so suspicion moves downstream into processing/display (and their power supplies), not the sensor. Changing one variable at a time keeps cause and effect attributable: if several parts are swapped together and the fault clears, nobody knows which change fixed it, evidence is lost, and a faulty part may return to stock.", "accepted_alternatives": ["Correct-in/wrong-out localises inside the block; single-variable changes preserve attributable evidence"], "solution_steps": ["State the divide-into-blocks approach with manual tolerances.", "Apply correct-input/wrong-output logic to localise downstream of the sensor.", "Explain attribution/evidence loss when several variables change together."], "equations": ["Block test logic: correct input + wrong output => fault inside block"], "explanation_ar": "تُقسَّم المنظومة إلى كتل وظيفية وتُختبر عند حدودها مقابل حدود الكتيب؛ فالدخل الصحيح مع خرج خاطئ يوجّه الشبهة داخل الكتلة، والدخل الخاطئ أصلاً يعيد البحث إلى ما قبلها. وفي المثال الإشارة صحيحة عند دخل اللوحة فالشبهة في المعالجة أو العرض أو تغذيتهما لا في الحساس. وتغيير متغير واحد يحفظ نسبة السبب إلى النتيجة والدليل.", "points": 5, "grading_criteria": ["Block-boundary logic stated (2)", "Correct application to the blank-display example (1.5)", "One-variable justification (1.5)"], "deduction_errors": ["Replacing the sensor first despite its correct signal: lose 1.5 points"], "references": ["bme-beyond-01 scientific content: fault isolation logic"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-026", "exam_id": "exam-bme-beyond-01", "correct_answer": "Deviation = +6.7% approximately; outside the ±5% tolerance (allowed range 11.4 V to 12.6 V), so the rail fails this check", "accepted_alternatives": ["+6.67%, out of tolerance", "+6.7 percent, fail"], "solution_steps": ["Deviation (%) = ((measured - nominal) / nominal) x 100.", "((12.8 - 12.0) / 12.0) x 100 = (0.8 / 12.0) x 100 = +6.67%.", "Tolerance band: 12.0 x 0.95 = 11.4 V to 12.0 x 1.05 = 12.6 V.", "12.8 V is above 12.6 V, so it is outside tolerance."], "equations": ["Measured deviation (%) = ((Measured - Nominal) / Nominal) x 100"], "explanation_ar": "الانحراف (12.8-12.0)÷12.0×100 ≈ +6.7٪، ونطاق القبول من 11.4 إلى 12.6 فولت، فالقياس 12.8 خارج الحد ويرسب هذا الفحص.", "points": 4, "grading_criteria": ["Deviation formula (1)", "Result about +6.7% (1.5)", "Tolerance band or comparison (1)", "Fail decision (0.5)"], "deduction_errors": ["Reporting deviation without a tolerance decision: lose 1.5 points"], "references": ["bme-beyond-01 equation: measured deviation versus manual tolerance"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-027", "exam_id": "exam-bme-beyond-01", "correct_answer": "test point = a defined location where a signal or voltage is measured; error code = a device-generated identifier for a detected fault condition; root cause = the underlying reason a fault occurred, not just its symptom; service manual = the manufacturer's technical document for servicing the device", "accepted_alternatives": ["1-c, 2-d, 3-a, 4-b using the order of the right-hand list"], "solution_steps": ["Match each term to the meaning describing its role in servicing.", "Check that no meaning is used twice."], "equations": [], "explanation_ar": "نقطة الاختبار موضع محدد للقياس، ورمز الخطأ معرّف يولّده الجهاز لحالة عطل، والسبب الجذري هو العلة الأساسية لا العرض، وكتيب الخدمة وثيقة المصنّع الفنية للصيانة.", "points": 3, "grading_criteria": ["One mark-equivalent per correct pair, scaled to the question points"], "deduction_errors": ["Each incorrectly matched pair loses its share of the points"], "references": ["bme-beyond-01 vocabulary"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-028", "exam_id": "exam-bme-beyond-02", "correct_answer": "95% availability", "accepted_alternatives": ["95 percent", "availability 95%"], "solution_steps": ["Availability (%) = ((total time - downtime) / total time) x 100.", "((600 - 30) / 600) x 100 = (570 / 600) x 100 = 95%."], "equations": ["Availability (%) = ((Total time - Downtime) / Total time) x 100"], "explanation_ar": "التوفر يساوي (600-30)÷600×100 = 95٪ من زمن الشهر.", "points": 4, "grading_criteria": ["Availability formula (1.5)", "Correct substitution (1)", "95% with interpretation as availability (1.5)"], "deduction_errors": ["Reporting 5% (the downtime share) as availability: lose 2 points"], "references": ["bme-beyond-02 equation: availability"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-029", "exam_id": "exam-bme-beyond-02", "correct_answer": "Review the loop: investigate root cause and change intervals, training, accessories or replacement planning as evidence indicates.", "accepted_alternatives": ["Close the control loop: repeat faults trigger review of intervals, training, accessories or replacement"], "solution_steps": ["On-time completion is one indicator; repeat-fault rate is another.", "Repeated failure means review must change something: interval, training, accessories or replacement plan."], "equations": [], "explanation_ar": "إنجاز الصيانة في موعدها مؤشر واحد، وتكرار العطل مؤشر آخر يستوجب إغلاق حلقة المراجعة: تحقيق في السبب الجذري وتغيير الفترات أو التدريب أو الملحقات أو خطة الاستبدال بحسب الدليل.", "points": 2, "grading_criteria": ["Selects evidence-based review and change"], "deduction_errors": ["Treating on-time completion alone as proof of success: no marks"], "references": ["bme-beyond-02 scientific content: maintenance control loop and indicators"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-030", "exam_id": "exam-bme-beyond-02", "correct_answer": "Downtime is the period during which a device is unavailable for clinical use. Causes include the fault/repair itself and waiting time, for example waiting for spare parts, an engineer, or access to the device agreed with the clinical team (also planned maintenance time when the device is withdrawn).", "accepted_alternatives": ["Time unavailable for clinical use, with any two valid causes such as repair, waiting for parts/engineer/access"], "solution_steps": ["Define downtime as unavailability for clinical use.", "Give two distinct contributing causes."], "equations": [], "explanation_ar": "زمن التوقف هو مدة تعذّر استخدام الجهاز سريرياً، ويشمل زمن الإصلاح نفسه وزمن الانتظار كقطع الغيار أو المهندس أو إتاحة الجهاز.", "points": 3, "grading_criteria": ["Correct definition (1.5)", "Two distinct valid causes (1.5)"], "deduction_errors": ["Defining downtime only as repair time, ignoring waiting: lose 1 point"], "references": ["bme-beyond-02 vocabulary: downtime; equation for availability"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-031", "exam_id": "exam-bme-beyond-03", "correct_answer": "The colleague is wrong. Safety testing answers whether electrical protection is adequate; passing it says nothing about measurement accuracy. The SpO2 error is +4 percentage points, outside the ±2 tolerance, so calibration/performance verification fails: the displayed value could mislead clinical decisions. Quality control is the ongoing scheduled checking/trending that would catch such drift over time. Correct disposition: do not return it for clinical use in this state; tag/quarantine it, inform users, investigate and adjust/repair only if authorised, then repeat the full performance check across the range (and safety tests if the repair could affect them) before return, with records filed.", "accepted_alternatives": ["Safety pass does not override a calibration/performance fail; quarantine, authorised correction, full retest and records"], "solution_steps": ["Distinguish the three questions: protection, accuracy, stability over time.", "Compute/state the +4 percentage-point error versus ±2 tolerance.", "Reject return to ward.", "Quarantine, inform, authorised correction, full retest, documentation."], "equations": ["Error = Indicated value - Reference value"], "explanation_ar": "نجاح اختبار السلامة يثبت كفاية الحماية الكهربائية فقط ولا يثبت دقة القياس؛ فخطأ الأكسجة +4 نقاط مئوية خارج حد ±2، فيرسب التحقق من الأداء/المعايرة ولا يعود الجهاز للجناح، بل يُعزل ويُبلَّغ المستخدمون ويُصحَّح بتخويل ثم يعاد الفحص كاملاً وتوثَّق النتائج، وضبط الجودة هو المتابعة المجدولة لرصد هذا الانحراف عبر الزمن.", "points": 6, "grading_criteria": ["Three activities correctly distinguished (2)", "Error versus tolerance evaluated (1)", "Rejects colleague's decision (1)", "Quarantine, authorised correction, retest and records (2)"], "deduction_errors": ["Returning the device because safety passed: lose 3 points"], "references": ["bme-beyond-03 scientific content: safety testing, calibration and quality control"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-032", "exam_id": "exam-bme-beyond-03", "correct_answer": "False", "accepted_alternatives": ["False — near a limit, uncertainty must be considered before a pass decision"], "solution_steps": ["Uncertainty states how far the true value may lie from the reported value.", "Near a limit, the true value may exceed the limit, so uncertainty must enter the decision."], "equations": [], "explanation_ar": "قرب الحد قد تتجاوز القيمة الحقيقية الحد ضمن نطاق عدم اليقين، لذا يجب مراعاته قبل قرار النجاح.", "points": 2, "grading_criteria": ["Correct truth value with the near-limit uncertainty reasoning"], "deduction_errors": ["Answering True: no marks"], "references": ["bme-beyond-03 scientific content: uncertainty and pass decisions"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-033", "exam_id": "exam-bme-beyond-03", "correct_answer": "Error = -1.5 L/min; percent error = -3.0%", "accepted_alternatives": ["-1.5 L/min and -3%", "error minus 1.5 litres per minute, percent error minus 3 percent"], "solution_steps": ["Error = indicated value - reference value = 48.5 - 50.0 = -1.5 L/min.", "Percent error = (error / reference) x 100 = (-1.5 / 50.0) x 100 = -3.0%.", "The negative sign shows the device reads low."], "equations": ["Error = Indicated value - Reference value", "Percent error (%) = ((Indicated - Reference) / Reference) x 100"], "explanation_ar": "الخطأ 48.5-50.0 = -1.5 لتر/دقيقة، ونسبته (-1.5÷50.0)×100 = -3.0٪، والإشارة السالبة تعني أن الجهاز يقرأ أقل من المرجع.", "points": 4, "grading_criteria": ["Error with sign and unit (1.5)", "Percent-error formula (1)", "-3.0% result (1.5)"], "deduction_errors": ["Dropping the negative sign: lose 1 point", "Dividing by the indicated value: lose 1.5 points"], "references": ["bme-beyond-03 equations: error and percent error"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-034", "exam_id": "exam-bme-beyond-04", "correct_answer": "Absolute risk reduction = 6 percentage points; NNT = 1 / 0.06 = 16.7, rounded up to 17 patients", "accepted_alternatives": ["ARR 6 percentage points, NNT 17", "6 points, 17 patients"], "solution_steps": ["ARR = control event rate - intervention event rate = 30% - 24% = 6 percentage points = 0.06 as a proportion.", "NNT = 1 / ARR = 1 / 0.06 = 16.7.", "Round up to 17 patients treated for one additional patient to benefit."], "equations": ["Absolute risk reduction = Control event rate - Intervention event rate", "Number needed to treat = 1 / Absolute risk reduction (as a proportion)"], "explanation_ar": "خفض الخطر المطلق 30-24=6 نقاط مئوية أي 0.06، والعدد اللازم للعلاج 1÷0.06≈16.7 يُقرَّب لأعلى إلى 17 مريضاً لاستفادة مريض إضافي واحد.", "points": 4, "grading_criteria": ["ARR 6 percentage points (1.5)", "Conversion to proportion 0.06 (0.5)", "NNT formula and 16.7 (1)", "Rounded up to 17 with meaning (1)"], "deduction_errors": ["Using 6 instead of 0.06 in the NNT (giving 0.17): lose 2 points", "Rounding NNT down to 16: lose 0.5 point"], "references": ["bme-beyond-04 equations: ARR and NNT"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-035", "exam_id": "exam-bme-beyond-04", "correct_answer": "Confounding is distortion of the apparent effect of the device by a third factor that differs between the compared groups and also affects the outcome. Example: the new monitor is used in a ward with more experienced nurses and lower patient acuity than the ward using the old monitor, so fewer missed alarms may reflect staffing and patient mix rather than the monitor itself.", "accepted_alternatives": ["A third factor differing between groups and affecting outcome, with a valid ward-comparison example"], "solution_steps": ["Define confounding as a third factor linked to both group and outcome.", "Give an example where wards differ in staffing/acuity as well as monitor."], "equations": [], "explanation_ar": "الإرباك تشويه للأثر الظاهر للجهاز بعامل ثالث يختلف بين المجموعتين ويؤثر في النتيجة؛ كأن يكون جناح الجهاز الجديد أكثر خبرة تمريضية وأقل حدة مرضى، فيُعزى التحسن للجهاز خطأً.", "points": 3, "grading_criteria": ["Correct definition (1.5)", "Valid relevant example (1.5)"], "deduction_errors": ["Defining confounding as random error or small sample size: no marks for the definition"], "references": ["bme-beyond-04 scientific content: bias and confounding"], "key_version": 1, "review_status": "Approved"}, {"question_id": "bme-q-036", "exam_id": "exam-bme-beyond-04", "correct_answer": "Statistical significance only says the observed difference is unlikely under no effect; it does not say the effect matters. The effect size is small — 0.2 fewer false alarms per patient-day — and the confidence interval (0.05 to 0.35) shows the true benefit could be as little as 0.05, which may not justify cost, training and workflow change. Applicability is also uncertain: staffing levels, power stability, maintenance capacity, patient mix and cost in a Sudanese hospital may differ sharply from the study unit, so local evaluation/pilot evidence is needed before adoption, alongside standards and regulatory requirements.", "accepted_alternatives": ["Small effect, CI compatible with trivial benefit, and applicability gaps require local evidence before adoption"], "solution_steps": ["Separate significance from clinical/practical importance.", "Interpret the small effect size.", "Interpret the CI lower bound as possibly trivial.", "Raise applicability: staffing, power, maintenance, cost, patient mix; propose local pilot."], "equations": [], "explanation_ar": "الدلالة الإحصائية لا تعني أهمية عملية؛ فحجم الأثر صغير وفاصل الثقة يشمل فائدة شبه معدومة عند حده الأدنى، وظروف التوظيف والكهرباء والصيانة والتكلفة ومزيج المرضى في المستشفى السوداني قد تختلف جذرياً عن موقع الدراسة، فيلزم تقييم محلي قبل الاعتماد.", "points": 5, "grading_criteria": ["Significance versus importance (1.5)", "Effect size and CI interpretation (2)", "Applicability factors and local evaluation (1.5)"], "deduction_errors": ["Treating p = 0.01 as proof of worthwhile benefit: lose 2.5 points"], "references": ["bme-beyond-04 scientific content: significance, effect size, confidence interval, applicability"], "key_version": 1, "review_status": "Approved"}]$seed$::jsonb) as x(
 question_id text,exam_id text,correct_answer jsonb,accepted_alternatives jsonb,
 solution_steps jsonb,equations jsonb,explanation_ar text,points numeric,
 grading_criteria jsonb,deduction_errors jsonb,"references" jsonb,
 key_version int,review_status text)
on conflict (question_id) do update set correct_answer=excluded.correct_answer,
 accepted_alternatives=excluded.accepted_alternatives,solution_steps=excluded.solution_steps,
 explanation_ar=excluded.explanation_ar,grading_criteria=excluded.grading_criteria,
 key_version=excluded.key_version,review_status=excluded.review_status;

-- (تُدمج هنا لاحقاً INSERTات public.official_answer_key_repository —
--  بعد الأسئلة، وبـ review_status='Approved' للمفاتيح المراجعة فقط)
