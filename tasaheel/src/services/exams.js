// Exams client: questions come from RPC get_exam_questions (no answers),
// grading via grade_exam RPC on the server (Edge Function CORS blocked the APK). Honest when not configured.
const cfg = () => window.BASHMOHANDIS_CONFIG || {};
export const examsConfigured = () => Boolean(cfg().supabaseUrl && cfg().supabaseAnonKey);
function session(){ try{return JSON.parse(localStorage.getItem("session")||"null")}catch{return null} }
async function call(path, body){
  if(!examsConfigured()) throw new Error("NOT_CONFIGURED");
  const s=session(); if(!s?.access_token) throw new Error("NOT_LOGGED_IN");
  const r=await fetch(cfg().supabaseUrl.replace(/\/$/,"")+path,{method:"POST",
    headers:{apikey:cfg().supabaseAnonKey,Authorization:"Bearer "+s.access_token,"Content-Type":"application/json"},
    body:JSON.stringify(body)});
  const data=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(data.message||data.error||"EXAM_ERROR");
  return data;
}
export const getExamQuestions = examId => call("/rest/v1/rpc/get_exam_questions",{p_exam_id:examId});
export const submitExam = (examId,answers) => call("/rest/v1/rpc/grade_exam",{p_exam_id:examId,p_answers:answers});
export const markLessonComplete = lessonId => call("/rest/v1/rpc/mark_lesson_complete",{p_lesson_id:lessonId});
