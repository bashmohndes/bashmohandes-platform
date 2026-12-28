// تدقيق أمني محلي آلي: IDOR / XSS / CSRF وبذور الأسعار والبنوك.
// التشغيل ضد خادم اختبار محلي بقاعدة فارغة (BASE/DB مثل e2e-local).
import { Database } from "bun:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.BASE || "http://127.0.0.1:3199";
const DB_PATH = process.env.DB || "/tmp/bash-test-data/app.db";
let passed = 0;
function check(name: string, cond: boolean, extra = "") {
  if (!cond) throw new Error(`FAIL: ${name} ${extra}`);
  passed++; console.log(`PASS ${passed}: ${name}${extra ? " — " + extra : ""}`);
}
async function call(action: string, args: Record<string, unknown> = {}, headers: Record<string, string> = {}) {
  const res = await fetch(`${BASE}/actions`, {
    method: "POST", headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify({ action, args }),
  });
  const data = (await res.json().catch(() => null)) as any;
  return { status: res.status, data, error: data?.error?.message as string | undefined };
}

// 1) XSS: لا حقن HTML خام في الواجهة
const clientDir = join(process.cwd(), "client/src");
const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true })
  .flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
const tsx = walk(clientDir).filter((f) => f.endsWith(".tsx"));
const xssHits = tsx.filter((f) => /dangerouslySetInnerHTML|innerHTML\s*=/.test(readFileSync(f, "utf8")));
check("XSS: لا dangerouslySetInnerHTML/innerHTML في الواجهة", xssHits.length === 0, xssHits.join(","));

// 2) CSRF/IDOR: إجراءات إدارة بلا جلسة أو بجلسة مزورة مرفوضة
for (const action of ["adminDashboard", "adminStudents", "adminSaveBankAccounts", "adminLaunchReadiness"]) {
  const r = await call(action, { token: "forged-token" });
  check(`IDOR/CSRF: ${action} بجلسة مزورة مرفوض`, Boolean(r.error) || r.status >= 400);
}
// طلب بلا JSON (نموذج موقع خارجي) لا ينفذ إجراءً
const formRes = await fetch(`${BASE}/actions`, { method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: "action=adminDashboard" });
check("CSRF: طلب نموذج خارجي لا ينفذ", formRes.status >= 400);

// 3) بذور الأسعار والبنوك الموثقة فقط
const db = new Database(DB_PATH, { readonly: true });
const fees = Object.fromEntries((db.query("SELECT level, fee_sdg FROM level_configs").all() as any[])
  .map((r) => [r.level, r.fee_sdg]));
check("بذور أسعار موثقة", fees.KIDS === 45000 && fees.A1 === 40000 && fees.A2 === 47000
  && fees.B1 === 52000 && fees.DEEP === 100000, JSON.stringify(fees));
check("لا أسعار مخترعة لغير الموثق", fees.B2 == null && fees.C1 == null && fees.TASAHIL == null);
const banks = db.query("SELECT provider, account_number, is_active FROM payment_methods WHERE scope='sudan'").all() as any[];
const byProvider = Object.fromEntries(banks.map((b) => [b.provider, b]));
check("بنوك موثقة مفعلة", ["bankak", "fawry", "ocash", "mazare", "aminplus"]
  .every((p) => byProvider[p]?.is_active === 1 && byProvider[p]?.account_number));
check("ساهل غير مفعل (غير متوفر)", !byProvider.sahl || byProvider.sahl.is_active === 0);
console.log(`SECURITY AUDIT OK: ${passed} checks`);
