// Pure grading logic (server-side mirror of public.grade_exam in supabase/schema.sql).
// answerKeys never leave the server; client receives questions without answers,
// and review/explanations only after submission.
export function stripAnswers(questions){
  return questions.map(({id,q,options})=>({id,q,options}));
}
export function gradeExam({questions, answerKeys, answers, passMark=70, lessonsTotal, lessonsCompleted, nextLevel=null}){
  if(!lessonsTotal || lessonsCompleted < lessonsTotal)
    return {ok:false, error:"exam_locked", message:"أكمل كل دروس المستوى أولاً"};
  const total=questions.length;
  if(!total) return {ok:false, error:"no_questions"};
  let correct=0; const review=[];
  for(const q of questions){
    const key=answerKeys[q.id];
    const ok = answers?.[q.id] === key.answer;
    if(ok) correct++;
    review.push({question_id:q.id, correct:ok, answer:key.answer, explain:key.explain||""});
  }
  const score=Math.round(100*correct/total);
  const passed=score>=passMark;
  return {ok:true, score, correct, total, passed, pass_mark:passMark,
          next_level: passed?nextLevel:null, review};
}
