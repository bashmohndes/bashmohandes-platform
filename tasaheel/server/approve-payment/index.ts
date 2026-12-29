// Supabase Edge Function: approve-payment (admin only, enforced in SQL).
// Deploy: supabase functions deploy approve-payment
// Secrets (hosting env only, never in chat/client): SUPABASE_URL, SUPABASE_ANON_KEY
// The admin JWT is forwarded; public.approve_payment checks is_admin(), starts the
// 30-day month at acceptance (renewal extends), or rejects. Students cannot call it.
import { createClient } from "jsr:@supabase/supabase-js@2";
Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return Response.json({ error: "not authenticated" }, { status: 401 });
  const { payment_id, approve, note } = await req.json().catch(() => ({}));
  if (!payment_id || typeof approve !== "boolean")
    return Response.json({ error: "payment_id and approve required" }, { status: 400 });
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: auth } } });
  const { data, error } = await supabase.rpc("approve_payment",
    { p_id: payment_id, p_approve: approve, p_note: note ?? null });
  if (error) return Response.json({ error: error.message }, { status: 403 });
  return Response.json(data);
});
