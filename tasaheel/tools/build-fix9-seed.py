import json
reg=json.load(open('src/library/registry.json'))['records']
ex=json.load(open('src/library/exams-biomedical.json')); qs=ex['questions'] if isinstance(ex,dict) else ex
keys=json.load(open('supabase/answer-keys-biomedical.json'))['answer_keys']
def dq(obj):
    s=json.dumps(obj,ensure_ascii=False)
    assert '$seed$' not in s
    return f"$seed${s}$seed$::jsonb"
files=[]
for r in reg:
    files.append({k:r.get(k) for k in ["id","title","college","department","specialty",
      "classification","content_type","source_name","author_publisher","source_url",
      "published_date","acquired_date","license_type","license_url","attribution",
      "commercial_allowed","redistribution_allowed","derivatives_allowed",
      "verification_status","last_reviewed","file_path","sha256","size_bytes","kind","item_count"]}
      | {"related_lesson_id": r.get("related_lesson")})
exam_rows=[{**{k:q.get(k) for k in ["id","exam_id","lesson_id","college","department",
  "subject","unit","level","difficulty","prompt_en","prompt_ar","options","points"]},
  "qtype":q["type"],"status":"Published"} for q in qs]
key_rows=[{k:k_.get(k) for k in ["question_id","exam_id","correct_answer",
  "accepted_alternatives","solution_steps","equations","explanation_ar","points",
  "grading_criteria","deduction_errors","references","key_version","review_status"]}
  for k_ in keys]
seed=f"""
-- بذرة 3.4: سجل المكتبة ({len(files)} سجلاً: محتوى أصلي + ملفات تجريبية مرخصة)
insert into public.academic_files
select * from jsonb_to_recordset({dq(files)}) as x(
 id text,title text,college text,department text,specialty text,classification text,
 content_type text,source_name text,author_publisher text,source_url text,
 published_date date,acquired_date date,license_type text,license_url text,
 attribution text,commercial_allowed boolean,redistribution_allowed boolean,
 derivatives_allowed boolean,verification_status text,last_reviewed date,
 file_path text,sha256 text,size_bytes bigint,kind text,item_count int,
 related_lesson_id text)
on conflict (id) do update set title=excluded.title,verification_status=excluded.verification_status,
 file_path=excluded.file_path,sha256=excluded.sha256,last_reviewed=excluded.last_reviewed;
"""
exam_seed=f"""
-- بذرة امتحانات الهندسة الطبية الحيوية ({len(exam_rows)} سؤالاً، بلا مفاتيح)
insert into public.exam_repository
select * from jsonb_to_recordset({dq(exam_rows)}) as x(
 id text,exam_id text,lesson_id text,college text,department text,subject text,
 unit text,level text,difficulty text,prompt_en text,prompt_ar text,options jsonb,
 points numeric,qtype text,status text)
on conflict (id) do update set prompt_en=excluded.prompt_en,prompt_ar=excluded.prompt_ar,
 options=excluded.options,points=excluded.points,status=excluded.status;
"""
key_seed=f"""
-- بذرة مفاتيح الإجابة الرسمية ({len(key_rows)} مفتاحاً) — خادم فقط
insert into public.official_answer_key_repository
select * from jsonb_to_recordset({dq(key_rows)}) as x(
 question_id text,exam_id text,correct_answer jsonb,accepted_alternatives jsonb,
 solution_steps jsonb,equations jsonb,explanation_ar text,points numeric,
 grading_criteria jsonb,deduction_errors jsonb,"references" jsonb,
 key_version int,review_status text)
on conflict (question_id) do update set correct_answer=excluded.correct_answer,
 accepted_alternatives=excluded.accepted_alternatives,solution_steps=excluded.solution_steps,
 explanation_ar=excluded.explanation_ar,grading_criteria=excluded.grading_criteria,
 key_version=excluded.key_version,review_status=excluded.review_status;
"""
sql=open('supabase/fix-oloumak-9.sql').read()
assert '-- @@EXAM_SEED@@' in sql and '-- @@ANSWER_KEY_SEED@@' in sql
sql=sql.replace('-- @@EXAM_SEED@@', seed+exam_seed)
sql=sql.replace('-- @@ANSWER_KEY_SEED@@', key_seed)
open('supabase/fix-oloumak-9.sql','w').write(sql)
print(len(files),len(exam_rows),len(key_rows),len(sql))
