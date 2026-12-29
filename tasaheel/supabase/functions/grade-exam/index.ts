// Supabase Edge Function: grade-exam
// Deploy: supabase functions deploy grade-exam
// Secrets (hosting env only, never in chat/client): SUPABASE_URL, SUPABASE_ANON_KEY
// The student's JWT is forwarded; grading runs in public.grade_exam (security definer),
// which reads answer_keys server-side, checks lesson completion, saves the attempt,
// and raises the level on >=70%. Answers never reach the client before submission.
import { createClient } from "jsr:@supabase/supabase-js@2";
const cors = {
  "Access-Control-Allow-Origin": "https://yaserwd65-ctrl.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return json({ error: "not authenticated" }, 401);
  const { exam_id, answers } = await req.json().catch(() => ({}));
  if (!exam_id || typeof answers !== "object" || answers === null)
    return json({ error: "exam_id and answers required" }, 400);
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: auth } } });
  const { data, error } = await supabase.rpc("grade_exam", { p_exam_id: exam_id, p_answers: answers });
  if (error) return json({ error: error.message }, 403);
  return json(data);
});
