// Supabase Edge Function: grade-exam
// Deploy: supabase functions deploy grade-exam
// Secrets (hosting env only, never in chat/client): SUPABASE_URL, SUPABASE_ANON_KEY
// The student's JWT is forwarded; grading runs in public.grade_exam (security definer),
// which reads answer_keys server-side, checks lesson completion, saves the attempt,
// and raises the level on >=70%. Answers never reach the client before submission.
import { createClient } from "jsr:@supabase/supabase-js@2";
Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return Response.json({ error: "not authenticated" }, { status: 401 });
  const { exam_id, answers } = await req.json().catch(() => ({}));
  if (!exam_id || typeof answers !== "object" || answers === null)
    return Response.json({ error: "exam_id and answers required" }, { status: 400 });
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: auth } } });
  const { data, error } = await supabase.rpc("grade_exam", { p_exam_id: exam_id, p_answers: answers });
  if (error) return Response.json({ error: error.message }, { status: 403 });
  return Response.json(data);
});
