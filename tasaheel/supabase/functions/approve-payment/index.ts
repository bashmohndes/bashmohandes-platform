// Supabase Edge Function: approve-payment (admin only, enforced in SQL).
// Deploy: supabase functions deploy approve-payment
// Secrets (hosting env only, never in chat/client): SUPABASE_URL, SUPABASE_ANON_KEY
// The admin JWT is forwarded; public.approve_payment checks is_admin(), starts the
// 30-day month at acceptance (renewal extends), or rejects. Students cannot call it.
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
  const { payment_id, approve, note } = await req.json().catch(() => ({}));
  if (!payment_id || typeof approve !== "boolean")
    return json({ error: "payment_id and approve required" }, 400);
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: auth } } });
  const { data, error } = await supabase.rpc("approve_payment",
    { p_id: payment_id, p_approve: approve, p_note: note ?? null });
  if (error) return json({ error: error.message }, 403);
  return json(data);
});
