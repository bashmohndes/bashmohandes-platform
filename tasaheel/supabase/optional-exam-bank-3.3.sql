-- علومك — بنك أسئلة رسمي بمفاتيح على الخادم (اختياري، المرحلة 6)
-- لا تشغّله إلا عندما تريد تفعيل الامتحانات الرسمية للمناهج.
-- الأسئلة تصل الطالب بلا إجابات، والمفاتيح في جدول بلا أي سياسة قراءة
-- للعميل، والتصحيح داخل قاعدة البيانات. تقييمات الدروس التدريبية داخل
-- التطبيق فورية ومفاتيحها ليست سرية — هذا الملف للامتحان الرسمي فقط.
-- يتطلب fix-oloumak-8.sql أولاً (has_college_access).

create table if not exists public.curriculum_questions(
  id text primary key, college text not null, department text, specialty text,
  track text check(track in ('english','specialty','beyond')),
  level text, qtype text not null, skill text, tag text,
  question_en text not null, question_ar text, options jsonb,
  status text not null default 'Draft'
    check(status in ('Draft','Under Review','Approved','Published','Needs Update')),
  source text, reviewed_at date, content_version text default '1.0',
  created_at timestamptz not null default now());
create table if not exists public.curriculum_answer_keys(
  question_id text primary key references public.curriculum_questions(id) on delete cascade,
  answer jsonb not null, tolerance numeric, explanation_ar text);
create table if not exists public.curriculum_attempts(
  id serial primary key, user_id uuid not null references public.profiles(id) on delete cascade,
  college text not null, track text, score int not null, total int not null,
  detail jsonb, created_at timestamptz not null default now());

alter table public.curriculum_questions enable row level security;
alter table public.curriculum_answer_keys enable row level security;
alter table public.curriculum_attempts enable row level security;
-- المفاتيح: لا سياسة للعميل إطلاقاً (المدير عبر SQL Editor فقط).
drop policy if exists "curriculum questions admin" on public.curriculum_questions;
create policy "curriculum questions admin" on public.curriculum_questions
  for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "curriculum attempts own read" on public.curriculum_attempts;
create policy "curriculum attempts own read" on public.curriculum_attempts
  for select using (auth.uid() = user_id or public.is_admin());
revoke all on public.curriculum_answer_keys from anon, authenticated;

create or replace function public.get_curriculum_exam(p_college text, p_track text default null)
returns table(id text, qtype text, skill text, tag text,
              question_en text, question_ar text, options jsonb)
language plpgsql stable security definer set search_path=public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if not public.has_college_access(p_college) then
    raise exception 'active subscription for this college required';
  end if;
  return query
    select q.id, q.qtype, q.skill, q.tag, q.question_en, q.question_ar, q.options
      from public.curriculum_questions q
     where q.college = p_college and q.status = 'Published'
       and (p_track is null or q.track = p_track)
     order by q.id;
end $$;
grant execute on function public.get_curriculum_exam(text,text) to authenticated;

create or replace function public.grade_curriculum_exam(
  p_college text, p_track text, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_total int := 0; v_score int := 0; q record; v_ok boolean; v_detail jsonb := '[]'::jsonb;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if not public.has_college_access(p_college) then
    raise exception 'active subscription for this college required';
  end if;
  for q in
    select cq.id, cq.qtype, cq.tag, k.answer, k.tolerance, k.explanation_ar
      from public.curriculum_questions cq
      join public.curriculum_answer_keys k on k.question_id = cq.id
     where cq.college = p_college and cq.status = 'Published'
       and (p_track is null or cq.track = p_track)
  loop
    v_total := v_total + 1;
    if q.qtype = 'calculation' then
      v_ok := (p_answers ->> q.id) is not null
        and abs((p_answers ->> q.id)::numeric - (q.answer #>> '{}')::numeric)
            <= coalesce(q.tolerance, 0.01);
    else
      v_ok := lower(trim(coalesce(p_answers ->> q.id, '')))
              = lower(trim(coalesce(q.answer #>> '{}', '')));
    end if;
    if v_ok then v_score := v_score + 1; end if;
    v_detail := v_detail || jsonb_build_object(
      'id', q.id, 'tag', q.tag, 'correct', v_ok, 'explanation_ar', q.explanation_ar);
  end loop;
  insert into public.curriculum_attempts(user_id, college, track, score, total, detail)
    values(auth.uid(), p_college, p_track, v_score, v_total, v_detail);
  return jsonb_build_object('score', v_score, 'total', v_total,
    'pct', case when v_total = 0 then 0 else round(v_score * 100.0 / v_total) end,
    'detail', v_detail);
end $$;
grant execute on function public.grade_curriculum_exam(text,text,jsonb) to authenticated;
