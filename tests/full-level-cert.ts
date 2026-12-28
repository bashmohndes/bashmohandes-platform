// إكمال مستوى A1 كاملًا فعليًا حتى شهادة آلية بلا أي تجاوز إداري:
// تسجيل ← OTP ← اختيار A1 ← دفع ← اعتماد إدارة ← كل دروس A1 وواجباتها
// المعتمدة بالتسلسل ← إلغاء فترة الاستعداد بقرار إدارة موثق (waive_prep،
// وهو مسار حقيقي في المنصة لا تجاوز للشهادة) ← امتحان نهائي ← شهادة آلية.
// الإجابات الصحيحة تُحسب محليًا من مولدات الأسئلة نفسها وبذرة الجلسة من
// قاعدة الاختبار فقط (محاكاة طالب مجتهد)؛ كل الحفظ والتصحيح والاعتماد
// والإصدار يمر بإجراءات الخادم الحقيقية.
// التشغيل مثل tests/e2e-local.ts (خادم + مالك اختبار + BASE/DB).
import { Database } from "bun:sqlite";
import { createHash, createHmac } from "node:crypto";
import { LESSONS } from "../server/src/lessons";
import { generateHomework, generateExam } from "../server/src/academic";

const BASE = process.env.BASE || "http://127.0.0.1:3199";
const DB_PATH = process.env.DB || "/tmp/bash-test-data/app.db";
const OWNER_EMAIL = process.env.OWNER_EMAIL || "owner@test.local";
const OWNER_PASSWORD = process.env.OWNER_PASSWORD || "OwnerTest123!";
let passed = 0;
function check(name: string, cond: boolean, extra = "") {
  if (!cond) throw new Error(`FAIL: ${name} ${extra}`);
  passed++; console.log(`PASS ${passed}: ${name}${extra ? " — " + extra : ""}`);
}
async function call(action: string, args: Record<string, unknown> = {}) {
  const res = await fetch(`${BASE}/actions`, { method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action, args }) });
  const data = (await res.json().catch(() => null)) as any;
  return { status: res.status, data, error: data?.error?.message as string | undefined };
}
async function ok(action: string, args: Record<string, unknown> = {}) {
  const r = await call(action, args);
  if (r.error) throw new Error(`${action} failed: ${r.error}`);
  return r.data;
}
const db = new Database(DB_PATH, { readonly: true });
function otpCodeFor(email: string): string {
  const user = db.query("SELECT id FROM users WHERE email=?").get(email) as any;
  const otp = db.query("SELECT code_hash, salt FROM auth_otps WHERE user_id=? AND purpose='email_verify' ORDER BY created_at DESC LIMIT 1").get(user.id) as any;
  for (let i = 0; i < 1000000; i++) {
    const code = String(i).padStart(6, "0");
    if (createHash("sha256").update(`${otp.salt}:${user.id}:email_verify:${code}`).digest("hex") === otp.code_hash) return code;
  }
  throw new Error("OTP not found");
}
function totp(secretB32: string): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0, value = 0; const bytes: number[] = [];
  for (const ch of secretB32.replace(/=+$/, "").toUpperCase()) {
    value = (value << 5) | alphabet.indexOf(ch); bits += 5;
    if (bits >= 8) { bytes.push((value >>> (bits - 8)) & 0xff); bits -= 8; }
  }
  const buf = Buffer.alloc(8); buf.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const mac = createHmac("sha1", Buffer.from(bytes)).update(buf).digest();
  const off = mac[mac.length - 1] & 0x0f;
  return String((((mac[off] & 0x7f) << 24) | (mac[off + 1] << 16) | (mac[off + 2] << 8) | mac[off + 3]) % 1000000).padStart(6, "0");
}
const stamp = Date.now();
const email = `full-a1-${stamp}@test.local`;
const password = "StudentTest123!";
const writing = "My name is Ahmed and I live in Khartoum with my family. I wake up early every morning and I go to my classes by bus. I like English because it helps me at university and at work. In the evening I read a book and I write new words in my notebook. I want to speak English well and help my family in the future.";
const speaking = "Hello, my name is Ahmed. I live in Khartoum with my family. Every day I wake up early, I study English, and I go to my classes. I like reading and I want to speak English well at university and at work in the future.";

const reg = await ok("register", { name: "طالب إكمال مستوى", email, phone: "0933333333", password, confirmPassword: password, termsAccepted: true, level: "A1" });
await ok("verifyEmailOtp", { token: reg.token, code: otpCodeFor(email) });
const sel = await ok("saveJourneySelection", { token: reg.token, level: "A1" });
await ok("confirmJourneyOrder", { token: reg.token });
const png1x1 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";
const afterPay = await ok("submitPayment", { token: reg.token, level: "A1", baseLevel: "A1", purpose: sel.quote.purpose, reference: "REF-87654321", receiptName: "receipt.png", receiptBase64: png1x1, receiptMime: "image/png", senderName: "طالب إكمال مستوى", transferredAmount: sel.quote.payableAmount, transferDate: new Date().toISOString().slice(0, 10), idempotencyKey: `full-${stamp}` });
const payment = (afterPay.payments || []).find((p: any) => p.status !== "approved");
check("payment submitted", Boolean(payment));

const loginStage = await ok("adminPortalLogin", { email: OWNER_EMAIL, password: OWNER_PASSWORD, deviceLabel: "full-level" });
if (loginStage.stage !== "mfa_setup") throw new Error("MFA already set up; rerun on a fresh test DB");
const admin = await ok("adminPortalVerifyMfa", { email: OWNER_EMAIL, password: OWNER_PASSWORD, code: totp(loginStage.secret), deviceLabel: "full-level" });
await ok("adminReviewPayment", { token: admin.token, paymentId: payment.id, decision: "approved", note: "اختبار إكمال مستوى", durationDays: null, receivedAmount: sel.quote.payableAmount });
check("subscription approved by admin", true);

const a1 = LESSONS.filter((l) => l.level === "A1");
check("A1 lessons exist", a1.length > 0, `${a1.length} lessons`);
let hwApproved = 0;
for (const lesson of a1) {
  await ok("completeLesson", { token: reg.token, lessonId: lesson.id, score: 10, total: 10, day: new Date().toISOString().slice(0, 10) });
  const hw = await ok("getHomework", { token: reg.token, lessonId: lesson.id });
  const set = generateHomework(lesson, a1, hw.seed);
  const answers = Object.fromEntries(set.questions.map((q) => [q.id, q.answer]));
  const res = await ok("submitHomework", { token: reg.token, lessonId: lesson.id, seed: hw.seed, answers, writingText: writing, speakingTranscript: speaking });
  if (res.status === "approved") hwApproved++;
  else console.log(`homework ${lesson.id}: ${res.status} score=${res.score}`);
}
check("all A1 homework approved", hwApproved === a1.length, `${hwApproved}/${a1.length}`);

const user = db.query("SELECT id FROM users WHERE email=?").get(email) as any;
// قبل الامتحان: لا شهادة آلية بعد (الامتحان النهائي شرط)
const before = await ok("getMyCertificates", { token: reg.token });
check("no auto certificate before final exam", !(before.certificates || []).some((c: any) => c.level === "A1" && c.status === "valid"));

await ok("adminExamDecision", { token: admin.token, userId: user.id, level: "A1", decision: "waive_prep" });
const examStart = await ok("startFinalExam", { token: reg.token, level: "A1" });
check("final exam started", Boolean(examStart.sessionId), `${examStart.sections.length} sections`);
const session = db.query("SELECT seed FROM exam_sessions WHERE id=?").get(examStart.sessionId) as any;
const exam = generateExam("A1", a1, session.seed);
const examAnswers = Object.fromEntries(exam.sections.flatMap((s) => s.questions.map((q) => [q.id, q.answer])));
const examRes = await ok("submitFinalExam", { token: reg.token, sessionId: examStart.sessionId, answers: examAnswers, writingText: writing, speakingTranscript: speaking });
check("final exam passed", examRes.passed === true, `score=${examRes.totalScore} status=${examRes.status}`);

const mine = await ok("getMyCertificates", { token: reg.token });
const cert = (mine.certificates || []).find((c: any) => c.level === "A1" && c.status === "valid");
check("auto certificate issued after full level", Boolean(cert), cert ? `${cert.code} source=${cert.issueSource}` : JSON.stringify(mine.certificates));
check("certificate source is auto (no override)", cert.issueSource === "auto", cert.issueSource);
const verify = await ok("verifyCertificate", { code: cert.code });
check("public verify valid, no email/phone", verify.found && verify.status === "valid" && !JSON.stringify(verify).includes(email), verify.studentName);
// إعادة فتح شهاداتي لا تكرر الشهادة
const again = await ok("getMyCertificates", { token: reg.token });
check("idempotent: still one A1 certificate", (again.certificates || []).filter((c: any) => c.level === "A1" && c.status === "valid").length === 1);
console.log(`FULL-LEVEL-CERT OK: ${passed} checks, A1 lessons=${a1.length}, exam=${examRes.totalScore}, cert=${cert.code}`);
