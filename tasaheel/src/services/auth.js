// مصادقة حقيقية عبر Supabase Auth REST. الأخطاء تُرجع كرموز، والواجهة تترجمها لعربية هادئة.
const cfg = () => window.BASHMOHANDIS_CONFIG || {};
export const configured = () => Boolean(cfg().supabaseUrl && cfg().supabaseAnonKey);
async function call(path, body) {
  if (!configured()) throw new Error("NOT_CONFIGURED");
  let r;
  try {
    r = await fetch(cfg().supabaseUrl.replace(/\/$/, "") + path, {
      method: "POST",
      headers: { "apikey": cfg().supabaseAnonKey, "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
  } catch { throw new Error("NETWORK"); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error_code || data.msg || data.message || data.error_description || "AUTH_ERROR");
  return data;
}
export const signUp = (email, password, meta) => call("/auth/v1/signup", { email, password, data: meta });
export const signIn = (email, password) => call("/auth/v1/token?grant_type=password", { email, password });
export const refreshSession = refresh_token => call("/auth/v1/token?grant_type=refresh_token", { refresh_token });
export const resetPassword = (email) => call("/auth/v1/recover", { email });
// رابط تأكيد البريد يرجع برمز دخول فقط بلا بيانات مستخدم — نجلب المستخدم به.
export async function getUser(accessToken) {
  if (!configured()) throw new Error("NOT_CONFIGURED");
  let r;
  try {
    r = await fetch(cfg().supabaseUrl.replace(/\/$/, "") + "/auth/v1/user", {
      headers: { "apikey": cfg().supabaseAnonKey, "Authorization": "Bearer " + accessToken }
    });
  } catch { throw new Error("NETWORK"); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error_code || data.msg || data.message || "AUTH_ERROR");
  return data;
}

// إلغاء جلسات الحساب على الأجهزة الأخرى (يبقى هذا الجهاز مسجلاً).
// Supabase Auth: POST /auth/v1/logout?scope=others برمز الجلسة الحالي.
export async function signOutOtherSessions(accessToken) {
  if (!configured()) throw new Error("NOT_CONFIGURED");
  let r;
  try {
    r = await fetch(cfg().supabaseUrl.replace(/\/$/, "") + "/auth/v1/logout?scope=others", {
      method: "POST",
      headers: { "apikey": cfg().supabaseAnonKey, "Authorization": "Bearer " + accessToken }
    });
  } catch { throw new Error("NETWORK"); }
  if (!r.ok) {
    const data = await r.json().catch(() => ({}));
    throw new Error(data.error_code || data.msg || data.message || "AUTH_ERROR");
  }
  return true;
}
