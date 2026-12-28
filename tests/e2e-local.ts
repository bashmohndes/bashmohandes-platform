// اختبار محلي شامل لرحلة الطالب على خادم تجريبي بقاعدة فارغة.
// لا يستخدم أي مفتاح Brevo حقيقي: رمز OTP مهشّم في القاعدة، وللاختبار
// المحلي فقط نستخرجه بمطابقة الهاش (6 أرقام) من قاعدة الاختبار نفسها.
// التشغيل:
//   DATA_DIR=/tmp/bash-test-data PORT=3199 bun run runtime/server.ts &
//   DATA_DIR=/tmp/bash-test-data OWNER_EMAIL=owner@test.local \
//     OWNER_PASSWORD='TestOwner123!' bun run create-owner
//   BASE=http://127.0.0.1:3199 DB=/tmp/bash-test-data/app.db \
//     OWNER_EMAIL=owner@test.local OWNER_PASSWORD='TestOwner123!' \
//     bun run tests/e2e-local.ts
import { Database } from "bun:sqlite";
import { createHash, createHmac } from "node:crypto";

const BASE = process.env.BASE || "http://127.0.0.1:3199";
const DB_PATH = process.env.DB || "/tmp/bash-test-data/app.db";
const OWNER_EMAIL = process.env.OWNER_EMAIL || "owner@test.local";
const OWNER_PASSWORD = process.env.OWNER_PASSWORD || "TestOwner123!";

let passed = 0;
function check(name: string, cond: boolean, extra = "") {
  if (!cond) throw new Error(`FAIL: ${name} ${extra}`);
  passed++;
  console.log(`PASS ${passed}: ${name}${extra ? " — " + extra : ""}`);
}

async function call(action: string, args: Record<string, unknown> = {}) {
  const res = await fetch(`${BASE}/actions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action, args }),
  });
  const data = (await res.json().catch(() => null)) as any;
  return { status: res.status, data, error: data?.error?.message as string | undefined };
}
async function ok(action: string, args: Record<string, unknown> = {}) {
  const r = await call(action, args);
  if (r.error) throw new Error(`${action} failed: ${r.error}`);
  return r.data;
}

const db = new Database(DB_PATH, { readonly: true });
function otpCodeFor(email: string): { code: string; deliveryStatus: string } {
  const user = db.query("SELECT id FROM users WHERE email=?").get(email) as any;
  const otp = db.query(
    "SELECT code_hash, salt, delivery_status FROM auth_otps WHERE user_id=? AND purpose='email_verify' ORDER BY created_at DESC LIMIT 1",
  ).get(user.id) as any;
  for (let i = 0; i < 1000000; i++) {
    const code = String(i).padStart(6, "0");
    const hash = createHash("sha256")
      .update(`${otp.salt}:${user.id}:email_verify:${code}`).digest("hex");
    if (hash === otp.code_hash) return { code, deliveryStatus: otp.delivery_status };
  }
  throw new Error("OTP not found by hash match");
}
function totp(secretB32: string): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0, value = 0; const bytes: number[] = [];
  for (const ch of secretB32.replace(/=+$/, "").toUpperCase()) {
    value = (value << 5) | alphabet.indexOf(ch); bits += 5;
    if (bits >= 8) { bytes.push((value >>> (bits - 8)) & 0xff); bits -= 8; }
  }
  const counter = Math.floor(Date.now() / 30000);
  const buf = Buffer.alloc(8); buf.writeBigUInt64BE(BigInt(counter));
  const mac = createHmac("sha1", Buffer.from(bytes)).update(buf).digest();
  const off = mac[mac.length - 1] & 0x0f;
  const num = ((mac[off] & 0x7f) << 24) | (mac[off + 1] << 16)
    | (mac[off + 2] << 8) | mac[off + 3];
  return String(num % 1000000).padStart(6, "0");
}

const stamp = Date.now();
const emailA = `student-a-${stamp}@test.local`;
const emailB = `student-b-${stamp}@test.local`;
const password = "StudentTest123!";

// زائر: لا أسعار ولا حسابات بنوك ولا دروس
const guest = await ok("getPlatform", {});
check("guest barrier: no prices/banks", !guest.levelPrices?.length
  && !guest.paymentMethods?.length, JSON.stringify(guest.me));
const guestLessons = await ok("getLessons", {});
check("guest lessons empty", guestLessons.lessons.length === 0);

// تسجيل طالبين
async function register(email: string, phone: string, name: string) {
  return ok("register", {
    name, email, phone, password, confirmPassword: password,
    termsAccepted: true, level: "A1",
  });
}
const regA = await register(emailA, "0911111111", "طالب اختبار أول");
const regB = await register(emailB, "0922222222", "طالب اختبار ثانٍ");
check("register A+B pending verification", Boolean(regA.token && regB.token));

// قبل تأكيد البريد: لا كورس ولا دفع ولا دروس
const earlyQuote = await call("quoteJourney", { token: regB.token, level: "A1" });
check("unverified B cannot quote course", Boolean(earlyQuote.error), earlyQuote.error);
const earlyLessons = await ok("getLessons", { token: regB.token });
check("unverified B lessons empty", earlyLessons.lessons.length === 0);

// تأكيد بريد A بالرمز (مستخرج من الهاش محليًا؛ التسليم بلا Brevo)
const otpA = otpCodeFor(emailA);
check("OTP delivery honest without Brevo", otpA.deliveryStatus !== "sent",
  otpA.deliveryStatus);
const wrong = await call("verifyEmailOtp", { token: regA.token, code: "000000" === otpA.code ? "111111" : "000000" });
check("wrong OTP rejected", Boolean(wrong.error));
const verifiedA = await ok("verifyEmailOtp", { token: regA.token, code: otpA.code });
check("email verified A", verifiedA.me?.emailVerificationStatus === "verified"
  || verifiedA.journey?.step !== "verify_email", verifiedA.journey?.step);

// اختيار الكورس ومراجعة السعر خادميًا
const sel = await ok("saveJourneySelection", { token: regA.token, level: "A1" });
check("course selection quote server-priced", sel.quote.payableAmount > 0,
  `${sel.quote.originalAmount} -> ${sel.quote.payableAmount} SDG, ${sel.quote.durationDays}d, ${sel.quote.purpose}`);
await ok("confirmJourneyOrder", { token: regA.token });

// دفع بإيصال PNG حقيقي (1x1) ورقم عملية آخر 4 أرقام
const png1x1 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";
const payArgs = {
  token: regA.token, level: "A1", baseLevel: "A1", purpose: sel.quote.purpose,
  reference: "REF-12345678", receiptName: "receipt.png",
  receiptBase64: png1x1, receiptMime: "image/png",
  senderName: "طالب اختبار أول", transferredAmount: sel.quote.payableAmount,
  transferDate: new Date().toISOString().slice(0, 10),
  idempotencyKey: `e2e-${stamp}`,
};
const afterPay = await ok("submitPayment", payArgs);
const myPayment = (afterPay.payments || []).find((p: any) => p.status !== "approved");
check("payment submitted pending review", Boolean(myPayment),
  myPayment ? `${myPayment.id} ${myPayment.status} ${myPayment.amountSdg ?? myPayment.amount}` : JSON.stringify(afterPay.payments));
const dupPay = await ok("submitPayment", payArgs);
check("duplicate payment idempotent", (dupPay.payments || []).length
  === (afterPay.payments || []).length);
const lessonsBeforeApproval = await ok("getLessons", { token: regA.token });
check("no lessons before admin approval", lessonsBeforeApproval.lessons.length === 0);

// طالب B لا يرى دفع A ولا يصل للإدارة
const platformB = await ok("getPlatform", { token: regB.token });
check("B isolation: no A payment", !(platformB.payments || [])
  .some((p: any) => p.id === myPayment.id));
const adminAsStudent = await call("adminDashboard", { token: regA.token });
check("student token rejected from admin", Boolean(adminAsStudent.error), adminAsStudent.error);
const certsB = await call("getMyCertificates", { token: regB.token });
check("unverified B certificates blocked", Boolean(certsB.error), certsB.error);

// دخول الإدارة: كلمة مرور + إعداد MFA ثم تحقق TOTP
const loginStage = await ok("adminPortalLogin", {
  email: OWNER_EMAIL, password: OWNER_PASSWORD, deviceLabel: "e2e",
});
check("admin login stage", ["mfa_setup", "mfa_verify"].includes(loginStage.stage),
  loginStage.stage);
let adminToken: string;
if (loginStage.stage === "mfa_setup") {
  const v = await ok("adminPortalVerifyMfa", {
    email: OWNER_EMAIL, password: OWNER_PASSWORD,
    code: totp(loginStage.secret), deviceLabel: "e2e",
  });
  adminToken = v.token;
} else {
  throw new Error("MFA already set up; rerun on a fresh test DB");
}
check("admin MFA session issued", Boolean(adminToken));
const dash = await ok("adminDashboard", { token: adminToken });
check("admin dashboard real stats", dash.stats.pendingPayments >= 1,
  `pending=${dash.stats.pendingPayments}`);

// اعتماد الدفع وتفعيل الاشتراك
await ok("adminReviewPayment", {
  token: adminToken, paymentId: myPayment.id, decision: "approved",
  note: "اختبار محلي", durationDays: null,
  receivedAmount: sel.quote.payableAmount,
});
const platformAfter = await ok("getPlatform", { token: regA.token });
check("subscription active after approval",
  (platformAfter.subscriptions || []).some((s: any) => s.status === "active"
    || s.state === "active"),
  JSON.stringify((platformAfter.subscriptions || []).map((s: any) => [s.level, s.status])));
const lessons = await ok("getLessons", { token: regA.token });
check("lessons open after activation", lessons.lessons.length > 0,
  `${lessons.lessons.length} lessons`);
const first = lessons.lessons.find((l: any) => !l.lockedReason) || lessons.lessons[0];
const completed = await ok("completeLesson", {
  token: regA.token, lessonId: first.id, score: 5, total: 5,
  day: new Date().toISOString().slice(0, 10),
});
check("complete lesson saved", Boolean(completed));

// شهادة: إصدار يدوي موثق بتجاوز (طالب لم يكمل المستوى) ثم تحقق عام وعزل
const userA = db.query("SELECT id FROM users WHERE email=?").get(emailA) as any;
const issued = await ok("adminManualIssueCertificate", {
  token: adminToken, userId: userA.id, level: "A1",
  reason: "اختبار محلي شامل لرحلة الشهادة", overrideEligibility: true,
});
check("certificate issued", Boolean(issued.certificate?.code),
  issued.certificate?.code);
const verify = await ok("verifyCertificate", { code: issued.certificate.code });
check("public certificate verify valid, no email/phone",
  verify.found && verify.status === "valid"
  && !JSON.stringify(verify).includes(emailA), verify.studentName);
const myCerts = await ok("getMyCertificates", { token: regA.token });
check("my certificates lists own", myCerts.certificates
  .some((c: any) => c.code === issued.certificate.code));
// B بعد توثيق بريده لا يستطيع فتح شهادة A
const otpB = otpCodeFor(emailB);
await ok("verifyEmailOtp", { token: regB.token, code: otpB.code });
const steal = await call("getCertificateDetail", {
  token: regB.token, certificateId: issued.certificate.id,
});
check("B cannot open A certificate", Boolean(steal.error), steal.error);
const lessonsB = await ok("getLessons", { token: regB.token });
check("verified-but-unpaid B lessons empty", lessonsB.lessons.length === 0);

console.log(`\nALL ${passed} CHECKS PASSED`);
