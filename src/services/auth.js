// خدمة مصادقة حقيقية عبر Supabase Auth REST عند توفر الإعدادات.
const cfg = () => window.BASHMOHANDIS_CONFIG || {};
export const configured = () => Boolean(cfg().supabaseUrl && cfg().supabaseAnonKey);
async function call(path, body) {
  if (!configured()) throw new Error("NOT_CONFIGURED");
  const r = await fetch(cfg().supabaseUrl.replace(/\/$/,"") + path, {
    method: "POST",
    headers: { "apikey": cfg().supabaseAnonKey, "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.msg || data.message || data.error_description || "AUTH_ERROR");
  return data;
}
export const signUp = (email, password, meta) => call("/auth/v1/signup", { email, password, data: meta });
export const signIn = (email, password) => call("/auth/v1/token?grant_type=password", { email, password });
export const resetPassword = (email) => call("/auth/v1/recover", { email });
