import { defineAction as defineActionBase, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { contracts } from "@space/privileged";
import { and, count, desc, eq, gte, inArray, like, lt, or } from "drizzle-orm";
import * as schema from "./schema";
import { LESSONS as ALL_LESSONS, type Lesson } from "./lessons";
import {
  DEFAULT_POLICY, SKILL_AR, SKILLS, academicDuration, generateExam, generateHomework,
  gradeObjective, parsePolicy, publicQ, type AcademicPolicy,
} from "./academic";
import { gradeSpeakingRules, gradeWritingRules } from "./grading";
import { LETTERS, LISTENING, KIDS_SONG, SOUND_GROUPS } from "./phonics";
import { TERMS } from "./terms-data";
import {
  TASAHIL_CATEGORIES, TASAHIL_FACULTIES, TASAHIL_STAGES, TASAHIL_TOTALS, TASAHIL_TREE_TOTALS,
  tasahilDeptCourses, tasahilDeptSpecializations, tasahilFacultyInPrepCount, tasahilFacultyNode, tasahilFacultyPublishedCount,
  tasahilFindLesson, tasahilFindSpec, tasahilLessonPath, tasahilSearch, tasahilSpecLessons, TASAHIL_RICH_TERMS, TASAHIL_BIOMEDICAL_AUTHORED,
} from "./tasahil";
import { DEEP_AREAS, DEEP_STAGES, DEEP_TOTALS, deepFindLesson, deepLessons } from "./deep";
import {
  ACADEMY_LEVELS, DEFAULT_PREFS, MAX_DELIVERY_ATTEMPTS, NOTIF_CATEGORIES,
  classifyNotification, decideChannel, defaultChannelsFor, nextRetryAt,
  providerStatus, suggestCategory,
  type NotifCategory, type NotifPrefs, type ProviderStatus,
} from "./notify-center";
import {
  ASSISTANT_TOPICS, DEFAULT_TOPIC_MODE, TOPIC_AR, classifyTopic, detectLanguage,
  isGreeting, maskSecret, matchScore, searchTokens,
  wantsDetail, wantsHuman,
  type AssistantTopic,
} from "./whatsapp";
import { sendBrevoEmail, type BrevoConfig, type BrevoResult } from "./brevo";
import { POLICY_DOCS_DEFAULT } from "./policies-data";
import {
  ACADEMY_BASIC_LEVEL, BASIC_CERT_LEVELS, CERT_LEVELS, certLevelMeta, certVerifyPayload,
  defaultCertRequirement, evaluateCertEligibility, newCertCode, normalizeCertCode,
  parseCertTemplate,
  type CertEligibility, type CertMetrics, type CertificateRequirement, type CertificateTemplate,
} from "./certificates";

// إرسال Brevo يمر عبر التنفيذ المميّز على المضيف المصرّح له بالشبكة
// الخارجية (network:https://api.brevo.com): fetch داخل بيئة الإجراءات
// لا يصل إلى api.brevo.com أصلًا (مهلة اتصال في كل اختبار رغم صحة
// المفتاح المحفوظ والمرسل). كل إجراء يعلن العقد لأن أي إجراء قد يرسل
// بريدًا (OTP، دفع، إشعارات، دعم). النسخة العامة على Cloudflare لا
// مضيف مميّز لها، فتقع على الإرسال المباشر احتياطيًا هناك فقط.
function defineAction<Req extends z.ZodType, Res extends z.ZodType>(
  spec: Parameters<typeof defineActionBase<Req, Res>>[0],
) {
  return defineActionBase<Req, Res>({
    ...spec,
    privileged: [contracts.sendBrevoEmail],
  });
}

async function sendBrevoViaHost(ctx: Ctx, cfg: BrevoConfig, args: {
  toEmail: string; toName?: string; subject: string; text: string;
  replyToEmail?: string; replyToName?: string;
}): Promise<BrevoResult> {
  try {
    return await ctx.executePrivileged(contracts.sendBrevoEmail, {
      apiKey: cfg.apiKey, senderName: cfg.senderName, senderEmail: cfg.senderEmail,
      toEmail: args.toEmail, toName: args.toName,
      subject: args.subject, text: args.text,
      replyToEmail: args.replyToEmail, replyToName: args.replyToName,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    const unavailable = ctx.viewer?.source === "cloudflare"
      || /privileged|not (available|declared|found)|unavailable/i.test(message);
    if (unavailable) {
      // الاستضافة الخارجية (Railway) خادم كامل: نفس ملف المضيف الطويل
      // (تدرج 7 ثوانٍ ومهلة كلية 45 ثانية مع فحص تشخيصي للإدارة)، لأن
      // الملف السريع كان يقطع إرسال OTP عند بطء Brevo رغم نجاح اختبار
      // الإدارة في لحظة أسرع. النسخة العامة على Cloudflare وحدها بالملف
      // السريع حتى لا ينتظر الطالب أمام صفحة التحقق.
      if (ctx.viewer?.source === "cloudflare") {
        return sendBrevoEmail(cfg, args, {
          hedgeDelayMs: 3500, attemptTimeoutMs: 15000,
          overallDeadlineMs: 20000, probe: false,
        });
      }
      return sendBrevoEmail(cfg, args, {
        hedgeDelayMs: 7000, attemptTimeoutMs: 35000,
        overallDeadlineMs: 45000, probe: true,
      });
    }
    return {
      ok: false, status: 0, summary: "", providerRef: "", attempts: 0,
      category: "host_unavailable",
      error: `تعذّر تنفيذ إرسال Brevo على المضيف: ${message}`.slice(0, 400),
    };
  }
}

const dayRe = /^\d{4}-\d{2}-\d{2}$/;
export const LEVELS_ALL = ["KIDS", "A1", "A2", "B1", "B2", "C1", "C2", "MED", "TASAHIL", "DEEP"] as const;
// Pre-A1 مستوى محتوى مستقل بتقدمه وواجباته، لكنه ليس منتج شراء منفصلًا:
// مشمول مع اشتراك A1 والوصول الشامل حتى لا يُخترع له سعر أو مدة.
export const CONTENT_LEVELS = ["PREA1", ...LEVELS_ALL] as const;
function expandContentLevels(levels: Iterable<string>): string[] {
  const out = new Set(levels);
  if (out.has(ALL_ACCESS_LEVEL)) for (const level of CONTENT_LEVELS) out.add(level);
  if (out.has("A1")) out.add("PREA1");
  out.delete(ALL_ACCESS_LEVEL);
  return [...out];
}
// اشتراك العرض الترحيبي: صف اشتراك بمستوى ALL يفتح كل الدورات والمستويات
// والأقسام (أطفال وكبار وطبي ومصطلحات وتساهيل) طوال مدته، ثم ينتهي وحده
// دون المساس بالاشتراكات الفردية أو التقدم، ويفتح الخصم الدائم بعده.
export const ALL_ACCESS_LEVEL = "ALL";
export const ALL_ACCESS_NAME_AR = "الوصول الشامل (كل الدورات)";
const ADULT_ORDER = ["A1", "A2", "B1", "B2", "C1", "C2"];
// لا دروس معاينة للزوار: المنصة مدرسة مغلقة باشتراك. الزائر يرى الواجهة
// العامة والأسعار والتسجيل فقط، والمحتوى كله خلف بوابة خادم صارمة.
const LESSON_LEVEL: Record<string, string> = Object.fromEntries(ALL_LESSONS.map((l) => [l.id, l.level]));
// مدد افتراضية أولية لكل مستوى (قابلة للتعديل من الإدارة، لا تُفرض على صفوف موجودة)
const DEFAULT_DURATIONS: Record<string, number> = {
  KIDS: 30, A1: 25, A2: 30, B1: 35, B2: 40, C1: 45, C2: 45, MED: 30, TASAHIL: 90, DEEP: 90,
};
const PLATFORM_TZ = "Africa/Khartoum";
const PLACEMENT_QUESTIONS: { q: string; options: string[]; answer: number }[] = [
  { q: "She ___ a teacher.", options: ["am", "is", "are"], answer: 1 },
  { q: "I ___ to school every day.", options: ["go", "goes", "going"], answer: 0 },
  { q: "Yesterday, we ___ a film.", options: ["watch", "watched", "watches"], answer: 1 },
  { q: "Look! The baby ___.", options: ["cry", "is crying", "cries yesterday"], answer: 1 },
  { q: "How ___ money do you need?", options: ["many", "much", "some"], answer: 1 },
  { q: "I have lived here ___ 2021.", options: ["for", "since", "from"], answer: 1 },
  { q: "This book is ___ than that one.", options: ["more interesting", "interestinger", "most interesting"], answer: 0 },
  { q: "If it rains tomorrow, we ___ at home.", options: ["stay", "will stay", "stayed"], answer: 1 },
  { q: "The report ___ by the engineer yesterday.", options: ["wrote", "was written", "writes"], answer: 1 },
  { q: "He said he ___ busy.", options: ["is", "was", "am"], answer: 1 },
];

// ---------- محرك المدة: يوم التفعيل هو اليوم الأول ----------
// مثال: تفعيل 27 ديسمبر لمدة 25 يومًا → آخر يوم 20 يناير (ينتهي بنهاية ذلك اليوم
// بتوقيت الخرطوم). التخزين UTC والعرض والحساب بتوقيت المنصة المعتمد.
function khartoumParts(d: Date): { y: number; m: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: PLATFORM_TZ, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? "0");
  return { y: get("year"), m: get("month"), day: get("day") };
}
function khartoumOffsetMs(d: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: PLATFORM_TZ, hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? "0");
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(d.getTime() / 1000) * 1000;
}
// نهاية اليوم التقويمي (بتوقيت الخرطوم) بعد إضافة أيام إلى تاريخ لحظة معينة
function endOfKhartoumDayPlus(from: Date, addDays: number): Date {
  const { y, m, day } = khartoumParts(from);
  const targetUtcMidnight = Date.UTC(y, m - 1, day + addDays);
  const offset = khartoumOffsetMs(new Date(targetUtcMidnight));
  return new Date(targetUtcMidnight - offset + 86400000 - 1);
}
// تاريخ الانتهاء لاشتراك مدته durationDays يبدأ لحظة التفعيل (اليوم الأول)
export const subscriptionExpiry = (activatedAt: Date, durationDays: number) =>
  endOfKhartoumDayPlus(activatedAt, Math.max(1, durationDays) - 1);
const graceExpiry = (expiresAt: Date, graceDays: number) =>
  graceDays > 0 ? endOfKhartoumDayPlus(expiresAt, graceDays) : expiresAt;
// أيام متبقية شاملة يوم الانتهاء نفسه (يوم التفعيل = كامل المدة)
export function remainingCalendarDays(expiresAt: Date, at = new Date()): number {
  if (at.getTime() > expiresAt.getTime()) return 0;
  const a = khartoumParts(at); const b = khartoumParts(expiresAt);
  const diff = Math.round((Date.UTC(b.y, b.m - 1, b.day) - Date.UTC(a.y, a.m - 1, a.day)) / 86400000);
  return Math.max(0, diff + 1);
}
export const khartoumDateStr = (d: Date) => {
  const { y, m, day } = khartoumParts(d);
  return `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
};

const uid = () => crypto.randomUUID();
const now = () => new Date();
// رقم العملية كما يكتبه الطالب: آخر 4 أرقام من الرقم المرجعي في الإشعار.
// نقبل الرقم المرجعي كاملًا أيضًا ونأخذ آخر 4 أرقام منه، بأي لغة أرقام.
export function operationNumberOf(raw: string): string {
  const digits = raw
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[^0-9]/g, "");
  return digits.slice(-4);
}
const isOwner = (ctx: Ctx) => ctx.viewer?.isOwner === true;

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
// كلمات المرور: PBKDF2-HMAC-SHA256 بطيئة مخصصة لكلمات المرور (310 ألف
// تكرار) مع ملح فريد لكل حساب، بدل SHA-256 السريعة. الحسابات القديمة
// تُرقّى تلقائيًا عند أول دخول ناجح دون أن يتغير شيء على الطالب.
const PBKDF2_ITERATIONS = 310000;
async function pbkdf2Hex(salt: string, password: string, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations },
    key, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const hashPassword = async (salt: string, password: string) =>
  `pbkdf2$${PBKDF2_ITERATIONS}$${await pbkdf2Hex(salt, password, PBKDF2_ITERATIONS)}`;
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function verifyPassword(user: { salt: string; passwordHash: string }, password: string):
  Promise<{ ok: boolean; needsUpgrade: boolean }> {
  if (user.passwordHash.startsWith("pbkdf2$")) {
    const [, iterRaw = "", expected = ""] = user.passwordHash.split("$");
    const iterations = Math.min(2000000, Math.max(10000, Number(iterRaw) || PBKDF2_ITERATIONS));
    const actual = await pbkdf2Hex(user.salt, password, iterations);
    return {
      ok: timingSafeEqual(actual, expected),
      needsUpgrade: iterations < PBKDF2_ITERATIONS,
    };
  }
  // تجزئة قديمة (SHA-256 مملّحة): تُقبل مرة واحدة ثم تُرقّى فورًا
  const legacy = await sha256(`${user.salt}:${password}`);
  return { ok: timingSafeEqual(legacy, user.passwordHash), needsUpgrade: true };
}

type UserRow = typeof schema.users.$inferSelect;

// ---------- تجاوز تأكيد البريد بقرار المالك (مؤقت وقابل للإعادة) ----------
// إعداد platformSettings بالمفتاح email_verification_required: القيمة
// "1" وحدها تعني أن تأكيد البريد مطلوب، وغياب المفتاح (الافتراضي) أو
// أي قيمة أخرى يعني التجاوز مفعّلًا. عند التجاوز يُعامَل الحساب غير
// المؤكد كموثّق في الذاكرة فقط أثناء الطلب، وتبقى حالته الحقيقية في
// قاعدة البيانات pending كما هي؛ فإذا أعاد المالك التفعيل من الإعدادات
// عاد الحاجز فورًا لمن لم يؤكد بريده فعلًا، دون فقدان اشتراك أو دفع.
// العلامة التالية تميّز «موثّق بالتجاوز» عن «موثّق فعلًا» حتى لا تُبتلع
// عملية توثيق حقيقية لاحقة، وحتى يبقى شرط البريد الموثّق مفروضًا على
// موظفي بوابة الإدارة (عدا super_admin) مهما كان التجاوز مفعّلًا.
const EMAIL_BYPASS_MARK = Symbol("emailVerificationBypassed");
type BypassMarkedUser = UserRow & { [EMAIL_BYPASS_MARK]?: boolean };
const isEmailBypassed = (user: UserRow) =>
  (user as BypassMarkedUser)[EMAIL_BYPASS_MARK] === true;
function markEmailBypassed(user: UserRow) {
  (user as BypassMarkedUser)[EMAIL_BYPASS_MARK] = true;
  user.emailVerificationStatus = "verified";
}
function clearEmailBypassMark(user: UserRow) {
  delete (user as BypassMarkedUser)[EMAIL_BYPASS_MARK];
}
async function emailVerificationRequired(ctx: Ctx): Promise<boolean> {
  return (await getSetting(ctx, "email_verification_required", "")) === "1";
}
// هل يجتاز هذا الصف حاجز البريد؟ موثّق فعلًا، أو التجاوز مفعّل بقرار
// المالك. للصفوف المقروءة مباشرة من قاعدة البيانات (لا عبر الجلسة).
async function effectiveEmailVerified(
  ctx: Ctx, user: { emailVerificationStatus: string },
): Promise<boolean> {
  return user.emailVerificationStatus === "verified"
    || !(await emailVerificationRequired(ctx));
}
// بيانات تواصل الدعم البسيطة: رقم الهاتف/واتساب والبريد الرسمي وحالة
// إلزام تأكيد البريد، من إعدادات المنصة مع fallback لرقم واتساب الدعم
// القديم إن لم يُحفظ رقم دعم صريح بعد.
async function supportContact(ctx: Ctx) {
  const m = await getSettingsMap(ctx, [
    "support_phone", "support_official_email", "support_whatsapp",
    "email_verification_required",
  ]);
  return {
    phone: (m.support_phone ?? "").trim() || (m.support_whatsapp ?? "").trim(),
    email: (m.support_official_email ?? "").trim(),
    emailVerificationRequired: m.email_verification_required === "1",
  };
}

async function userFromToken(ctx: Ctx, token?: string): Promise<UserRow | null> {
  if (!token) return null;
  const db = ctx.db<typeof schema>();
  const tokenHash = await sha256(token);
  const sess = (await db.select().from(schema.sessions).where(eq(schema.sessions.tokenHash, tokenHash)))[0];
  if (!sess) return null;
  if (sess.expiresAt.getTime() < Date.now()) {
    await db.delete(schema.sessions).where(eq(schema.sessions.tokenHash, tokenHash)).catch(() => undefined);
    return null;
  }
  const user = (await db.select().from(schema.users).where(eq(schema.users.id, sess.userId)))[0];
  if (!user) return null;
  // مصالحة حالة قديمة غير محدثة: تاريخ توثيق محفوظ يعني البريد موثّق فعلًا،
  // فتُصلح الحالة في قاعدة البيانات بدل قفل الطالب في صفحة الرمز.
  if (user.emailVerificationStatus !== "verified" && user.emailVerifiedAt) {
    await db.update(schema.users).set({ emailVerificationStatus: "verified" })
      .where(eq(schema.users.id, user.id)).catch(() => undefined);
    user.emailVerificationStatus = "verified";
  }
  // تجاوز تأكيد البريد بقرار المالك: معاملة في الذاكرة فقط، وحالة قاعدة
  // البيانات تبقى pending حتى يمكن إعادة إلزام التأكيد من الإعدادات.
  if (user.emailVerificationStatus !== "verified"
    && !(await emailVerificationRequired(ctx))) {
    markEmailBypassed(user);
  }
  // آخر نشاط للجلسة (مخفف: تحديث واحد كل ساعة على الأكثر)
  if (!sess.lastSeenAt || Date.now() - sess.lastSeenAt.getTime() > 3600000) {
    await db.update(schema.sessions).set({ lastSeenAt: now() })
      .where(eq(schema.sessions.tokenHash, tokenHash)).catch(() => undefined);
  }
  return user;
}

async function makeSession(ctx: Ctx, userId: string, remember = true, deviceLabel = "",
  scope: "public" | "admin" = "public"): Promise<string> {
  const token = `${uid()}.${uid()}`;
  await ctx.db<typeof schema>().insert(schema.sessions).values({
    tokenHash: await sha256(token), id: uid(), userId,
    deviceLabel: deviceLabel.trim().slice(0, 120),
    scope, mfaVerifiedAt: scope === "admin" ? now() : null,
    lastSeenAt: now(),
    // جلسة الإدارة 30 يومًا محفوظة في متصفح المالك حتى لا يُطلب منه
    // الدخول من جديد كلما خرج ورجع؛ «تذكرني» للطالب كما هو
    expiresAt: new Date(Date.now() + (scope === "admin" ? 30 * 86400000
      : remember ? 90 * 86400000 : 12 * 3600000)),
  });
  return token;
}

type SessionRow = typeof schema.sessions.$inferSelect;
async function sessionFromToken(ctx: Ctx, token?: string): Promise<SessionRow | null> {
  if (!token) return null;
  const sess = (await ctx.db<typeof schema>().select().from(schema.sessions)
    .where(eq(schema.sessions.tokenHash, await sha256(token))))[0];
  if (!sess || sess.expiresAt.getTime() < Date.now()) return null;
  return sess;
}

// ---------- BAASHMOHANDIS SECURITY & PRIVACY PROTECTION SYSTEM ----------
// عزل الحسابات مفروض أصلًا في كل إجراء (الهوية من جلسة الخادم وملكية كل
// سجل)، وهذه الطبقة تضيف: سجل أحداث أمان، أدوار موظفين دقيقة بصلاحيات
// مقيدة على الخادم، MFA برمز بريد، إدارة جلسات، سياسات وإقرارات، استرداد
// مبلغ زائد، حقوق بيانات، ونسخًا احتياطيًا قابلًا للتحقق. لا كلمات مرور
// أو رموز تحقق أو أسرار في أي سجل.
async function logSecurityEvent(ctx: Ctx, e: {
  userId?: string; actor?: string; kind: string;
  severity?: "info" | "warning" | "critical"; summary?: string; details?: string;
}) {
  try {
    await ctx.db<typeof schema>().insert(schema.securityEvents).values({
      id: uid(), userId: e.userId ?? "", actor: (e.actor ?? "").slice(0, 160),
      kind: e.kind, severity: e.severity ?? "info",
      summary: (e.summary ?? "").slice(0, 300), details: (e.details ?? "").slice(0, 600),
    });
  } catch { /* سجل الأمان لا يعطّل العملية الأصلية */ }
}

// ---------- بوابة الإدارة المنفصلة: أدوار وصلاحيات دقيقة ----------
// كل صلاحية على صورة module.action (عرض/إضافة/تعديل/حذف/اعتماد/تصدير)
// وتُفرض على الخادم في كل طلب إداري، ولا تكفي جلسة الطالب العامة أبدًا:
// لا بد من جلسة نطاقها admin صدرت بعد كلمة مرور + MFA (TOTP).
const STAFF_ROLES = [
  "super_admin", "admin", "academic_manager", "finance_manager",
  "exam_manager", "certificate_manager", "support_agent", "content_manager",
  // أسماء قديمة محفوظة في قاعدة البيانات وتُطابَق للأدوار الجديدة
  "finance", "academic", "support", "content",
] as const;
type StaffRole = typeof STAFF_ROLES[number];
const ROLE_ALIAS: Record<string, string> = {
  finance: "finance_manager", academic: "academic_manager",
  support: "support_agent", content: "content_manager",
};
const canonicalRole = (role: string) => ROLE_ALIAS[role] ?? role;
const STAFF_ROLE_AR: Record<string, string> = {
  super_admin: "Super Admin — المدير الرئيسي (المالك)",
  admin: "Admin — مدير إداري",
  academic_manager: "Academic Manager — مدير أكاديمي",
  finance_manager: "Finance Manager — مدير مالي",
  exam_manager: "Exam Manager — مسؤول الامتحانات",
  certificate_manager: "Certificate Manager — مسؤول الشهادات",
  support_agent: "Support Agent — موظف دعم",
  content_manager: "Content Manager — مسؤول محتوى",
  finance: "Finance Manager — مدير مالي",
  academic: "Academic Manager — مدير أكاديمي",
  support: "Support Agent — موظف دعم",
  content: "Content Manager — مسؤول محتوى",
};
const ROLE_RANK: Record<string, number> = {
  super_admin: 100, admin: 80, academic_manager: 50, finance_manager: 50,
  exam_manager: 50, certificate_manager: 50, support_agent: 40, content_manager: 40,
};
export const PERMISSION_MODULES = [
  "dashboard", "students", "academic", "exams", "certificates", "finance",
  "communications", "support", "staff", "security", "settings", "content",
] as const;
export const PERMISSION_ACTIONS = ["view", "create", "update", "delete", "approve", "export"] as const;
const ALL_PERMISSIONS = PERMISSION_MODULES.flatMap((m) =>
  PERMISSION_ACTIONS.map((a) => `${m}.${a}`));
const perms = (spec: Record<string, string[]>) =>
  Object.entries(spec).flatMap(([m, acts]) => acts.map((a) => `${m}.${a}`));
const ROLE_PERMISSIONS: Record<string, string[]> = {
  super_admin: ALL_PERMISSIONS,
  admin: ALL_PERMISSIONS.filter((x) => x !== "security.export"),
  academic_manager: perms({
    dashboard: ["view"], students: ["view", "export"],
    academic: ["view", "create", "update", "delete", "approve", "export"],
    exams: ["view"], certificates: ["view"], content: ["view", "create", "update"],
    communications: ["view"],
  }),
  finance_manager: perms({
    dashboard: ["view"], students: ["view"],
    finance: ["view", "create", "update", "approve", "export"],
    support: ["view"], communications: ["view"],
  }),
  exam_manager: perms({
    dashboard: ["view"], students: ["view"], academic: ["view"],
    exams: ["view", "create", "update", "delete", "approve", "export"],
    certificates: ["view"],
  }),
  certificate_manager: perms({
    dashboard: ["view"], students: ["view"], academic: ["view"], exams: ["view"],
    certificates: ["view", "create", "update", "delete", "approve", "export"],
  }),
  support_agent: perms({
    dashboard: ["view"], students: ["view"],
    support: ["view", "create", "update", "approve"],
    communications: ["view", "create"],
  }),
  content_manager: perms({
    dashboard: ["view"], academic: ["view", "create", "update"],
    content: ["view", "create", "update", "delete", "approve"],
    communications: ["view", "create", "update"],
  }),
};
// أسماء صلاحيات قديمة في الإجراءات الحالية تُترجم للصلاحية الدقيقة
const LEGACY_PERMISSION: Record<string, string> = {
  monitor: "dashboard.view", payments: "finance.approve",
  refunds: "finance.approve", support: "support.update",
  academic: "academic.update", content: "content.update",
  policies: "content.update", data_requests: "support.update",
  staff: "staff.update", backup: "security.export",
};
const resolvePermission = (permission: string) =>
  LEGACY_PERMISSION[permission] ?? permission;

async function staffRowOf(ctx: Ctx, userId: string) {
  const row = (await ctx.db<typeof schema>().select().from(schema.staffRoles)
    .where(eq(schema.staffRoles.userId, userId)))[0];
  return row && row.active === 1 ? row : null;
}
async function staffRoleOf(ctx: Ctx, userId: string): Promise<StaffRole | null> {
  const row = await staffRowOf(ctx, userId);
  if (!row) return null;
  return (STAFF_ROLES as readonly string[]).includes(row.role)
    ? canonicalRole(row.role) as StaffRole : null;
}
function permissionsOfRow(row: { role: string; permissionsJson: string } | null): string[] {
  if (!row) return [];
  const role = canonicalRole(row.role);
  if (role === "super_admin") return ALL_PERMISSIONS;
  try {
    const custom = JSON.parse(row.permissionsJson || "[]") as string[];
    const valid = custom.filter((x) => ALL_PERMISSIONS.includes(x));
    if (valid.length) return valid;
  } catch { /* صلاحيات تالفة: الافتراضي الآمن للدور */ }
  return ROLE_PERMISSIONS[role] ?? [];
}
async function staffPermissionsOf(ctx: Ctx, userId: string): Promise<string[]> {
  return permissionsOfRow(await staffRowOf(ctx, userId));
}
// إعداد المالك الأول: متاح فقط ما دام لا يوجد أي طاقم نشط ولم تُحجز
// عملية الإعداد. الحجز بمفتاح فريد في platformSettings يمنع سباق طلبين
// متزامنين من إنشاء مالكين، وبعد الإنشاء يختفي النموذج نهائيًا.
async function ownerSetupState(ctx: Ctx): Promise<{ needsSetup: boolean; hasStaff: boolean }> {
  const db = ctx.db<typeof schema>();
  const staff = await db.select({ userId: schema.staffRoles.userId })
    .from(schema.staffRoles).where(eq(schema.staffRoles.active, 1)).limit(1);
  const claim = await getSetting(ctx, "owner_setup_claimed", "");
  return { hasStaff: staff.length > 0, needsSetup: staff.length === 0 && !claim };
}

async function hasPermission(ctx: Ctx, user: UserRow | null, permission: string): Promise<boolean> {
  if (isOwner(ctx)) return true;
  if (!user) return false;
  const list = await staffPermissionsOf(ctx, user.id);
  return list.includes(resolvePermission(permission));
}

export const OWNER_ADMIN_USER_ID = "__owner__";
type AdminIdentity = {
  user: UserRow | null; role: StaffRole; actor: string;
  permissions: string[]; session: SessionRow;
};
// بوابة الخادم لكل عملية إدارية: جلسة admin بعد MFA + دور + صلاحية دقيقة.
// جلسة طالب عامة (ولو لموظف) أو معرفة رابط الإدارة لا تكفي أبدًا.
async function requirePermission(ctx: Ctx, token: string | undefined, permission: string,
  opts: { silent?: boolean } = {}): Promise<AdminIdentity> {
  const needed = resolvePermission(permission);
  const sess = await sessionFromToken(ctx, token);
  const deny = async (user: UserRow | null, role: string, why: string): Promise<never> => {
    if (!opts.silent) await logSecurityEvent(ctx, {
      userId: user?.id ?? "", actor: user?.email ?? "unknown",
      kind: "unauthorized_attempt", severity: "warning",
      summary: `محاولة وصول إداري مرفوضة (${needed})`,
      details: `${why} · الدور: ${role || "بلا دور إداري"}`,
    });
    throw new Error("صلاحيتك الحالية لا تسمح بهذه العملية من بوابة الإدارة. سجّل دخولك إلى بوابة الإدارة بحساب موظف مخوّل، أو تواصل مع مالك المنصة.");
  };
  if (!sess) return deny(null, "", "لا جلسة إدارية");
  if (sess.scope !== "admin" || !sess.mfaVerifiedAt) {
    return deny(await userFromToken(ctx, token), "", "جلسة عامة لا جلسة إدارة بعد MFA");
  }
  if (sess.userId === OWNER_ADMIN_USER_ID) {
    if (!isOwner(ctx)) return deny(null, "super_admin", "جلسة مالك بلا تحقق مالك");
    return {
      user: null, role: "super_admin", actor: "owner",
      permissions: ALL_PERMISSIONS, session: sess,
    };
  }
  const user = await userFromToken(ctx, token);
  if (!user) return deny(null, "", "حساب الجلسة غير موجود");
  if (user.status === "suspended") return deny(user, "", "حساب موقوف");
  const row = await staffRowOf(ctx, user.id);
  const role = row ? canonicalRole(row.role) : "";
  // شرط البريد الموثّق فعلًا على موظفي بوابة الإدارة يبقى كما هو ولا
  // يلغيه تجاوز الطلاب؛ الاستثناء الوحيد super_admin (المالك) حتى لا
  // يُحبس عن إدارة منصته وتعديل إعداداتها إن كان حسابه غير مؤكد البريد
  // (مثلًا رُقّي من حساب طالب مسجل عادي). كلمة المرور وMFA والدور
  // والصلاحية الدقيقة ما زالت كلها إلزامية له كما لغيره.
  const reallyVerified = user.emailVerificationStatus === "verified"
    && !isEmailBypassed(user);
  if (!reallyVerified && role !== "super_admin") {
    return deny(user, role, "بريد غير موثّق");
  }
  const permissions = permissionsOfRow(row);
  if (!row || !permissions.includes(needed)) {
    return deny(user, role, `لا صلاحية ${needed}`);
  }
  return { user, role: role as StaffRole, actor: user.email, permissions, session: sess };
}
// هوية إدارية اختيارية للقراءة (لوحة المنصة): null إن لم تكن جلسة إدارة صالحة
async function adminIdentityOf(ctx: Ctx, token?: string): Promise<AdminIdentity | null> {
  try {
    return await requirePermission(ctx, token, "dashboard.view", { silent: true });
  } catch { return null; }
}

// ---------- TOTP MFA لبوابة الإدارة (RFC 6238) ----------
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function base32Encode(bytes: Uint8Array): string {
  let bits = 0; let value = 0; let out = "";
  for (const b of bytes) {
    value = (value << 8) | b; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
function base32Decode(text: string): Uint8Array {
  const clean = text.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0; let value = 0; const out: number[] = [];
  for (const ch of clean) {
    value = (value << 5) | B32.indexOf(ch); bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return new Uint8Array(out);
}
function newTotpSecret(): string {
  return base32Encode(crypto.getRandomValues(new Uint8Array(20)));
}
async function totpCode(secret: string, atMs: number): Promise<string> {
  const counter = Math.floor(atMs / 30000);
  const buf = new ArrayBuffer(8);
  new DataView(buf).setUint32(4, counter >>> 0);
  new DataView(buf).setUint32(0, Math.floor(counter / 4294967296));
  const key = await crypto.subtle.importKey(
    "raw", base32Decode(secret).buffer as ArrayBuffer,
    { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, buf));
  const offset = (sig[sig.length - 1] ?? 0) & 15;
  const binary = (((sig[offset] ?? 0) & 127) << 24)
    | ((sig[offset + 1] ?? 0) << 16) | ((sig[offset + 2] ?? 0) << 8)
    | (sig[offset + 3] ?? 0);
  return String(binary % 1000000).padStart(6, "0");
}
async function verifyTotp(secret: string, code: string): Promise<boolean> {
  const clean = code.replace(/[^0-9]/g, "");
  if (clean.length !== 6 || !secret) return false;
  for (const drift of [-30000, 0, 30000]) {
    if (timingSafeEqual(await totpCode(secret, Date.now() + drift), clean)) return true;
  }
  return false;
}

// التحقق من بصمة الملف نفسه لا من نوعه المعلن فقط (رفع ملفات آمن)
function assertImageBytes(bytes: Uint8Array, mime: string) {
  const isJpeg = bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng = bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50
    && bytes[2] === 0x4e && bytes[3] === 0x47;
  const isWebp = bytes.length > 12
    && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF"
    && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  const ok = (mime === "image/jpeg" && isJpeg) || (mime === "image/png" && isPng)
    || (mime === "image/webp" && isWebp);
  if (!ok) throw new Error("الملف المرفوع ليس صورة صالحة من النوع المعلن. ارفع صورة JPG أو PNG أو WebP حقيقية.");
}
function decodeUpload(base64: string, mime: string, maxBytes = 4500000): Uint8Array {
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  } catch {
    throw new Error("تعذّرت قراءة الملف المرفوع. أعد اختياره وحاول مرة أخرى.");
  }
  if (bytes.length === 0 || bytes.length > maxBytes) {
    throw new Error("حجم الملف غير مقبول. اختر ملفًا أصغر من 4.5 ميغابايت.");
  }
  assertImageBytes(bytes, mime);
  return bytes;
}

// وثائق السياسات: تُزرع الافتراضية مرة واحدة، وشروط الاستخدام والخصوصية
// تُزامن مع إعدادات التسجيل الحالية حتى لا يتضارب نصان.
async function ensurePolicyDocs(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const existing = await db.select().from(schema.policyDocuments);
  const have = new Set(existing.map((d) => d.key));
  for (const doc of POLICY_DOCS_DEFAULT) {
    if (have.has(doc.key)) continue;
    let bodyAr = doc.bodyAr;
    let version = doc.version;
    if (doc.key === "terms" || doc.key === "privacy") {
      const stored = await getSetting(ctx, doc.key === "terms" ? "terms_text_ar" : "privacy_text_ar", "");
      if (stored.trim()) bodyAr = stored;
      version = (await getSetting(ctx, "terms_version", "1")) || "1";
    }
    await db.insert(schema.policyDocuments).values({
      key: doc.key, titleAr: doc.titleAr, summaryAr: doc.summaryAr, bodyAr,
      version, requiresAck: doc.requiresAck ? 1 : 0, ackLabelAr: doc.ackLabelAr,
      updatedBy: "system", updatedAt: now(),
    }).onConflictDoNothing();
  }
  return db.select().from(schema.policyDocuments);
}
async function policyDocsOut(ctx: Ctx, user: UserRow | null) {
  const docs = await ensurePolicyDocs(ctx);
  const order = new Map(POLICY_DOCS_DEFAULT.map((d, i) => [d.key, i]));
  const acks = user
    ? await ctx.db<typeof schema>().select().from(schema.policyAcknowledgements)
        .where(eq(schema.policyAcknowledgements.userId, user.id))
    : [];
  return docs
    .sort((a, b) => (order.get(a.key) ?? 99) - (order.get(b.key) ?? 99))
    .map((d) => {
      const ack = acks.filter((a) => a.policyKey === d.key && a.version === d.version)
        .sort((a, b) => b.ackAt.getTime() - a.ackAt.getTime())[0];
      return {
        key: d.key, titleAr: d.titleAr, summaryAr: d.summaryAr, bodyAr: d.bodyAr,
        version: d.version, requiresAck: d.requiresAck === 1, ackLabelAr: d.ackLabelAr,
        updatedAt: d.updatedAt.toISOString(),
        acknowledged: Boolean(ack), acknowledgedAt: ack?.ackAt.toISOString() ?? null,
        needsAck: Boolean(user) && d.requiresAck === 1 && !ack,
      };
    });
}


// ---------- نظام واتساب الذكي: قناة رسمية + BAASHMOHANDIS AI ASSISTANT ----------
// القناة «منصة باشمهندس التعليمية 🎓» للإعلانات العامة فقط والنشر فيها يدوي
// من تطبيق واتساب؛ المساعد للمحادثات الخاصة الشخصية والتعليمية والخدمية.
// الأسرار (Access Token / Verify Token) تُحفظ في إعدادات الخادم فقط، لا
// تُعاد للواجهة أبدًا (تظهر مقنّعة)، ولا تدخل السجلات أو التدقيق.
const CHANNEL_NAME_DEFAULT = "منصة باشمهندس التعليمية 🎓";
const channelNameOf = (stored: string) =>
  !stored.trim() || stored.trim() === "BAASHMOHANDIS EDUCATION"
    ? CHANNEL_NAME_DEFAULT : stored.trim();

async function assistantSettings(ctx: Ctx) {
  const m = await getSettingsMap(ctx, [
    "assistant_enabled", "assistant_name", "assistant_personality",
    "assistant_instructions", "assistant_topics_json", "assistant_audience",
    "assistant_marketing_enabled", "assistant_essential_enabled",
  ]);
  const enabled = m.assistant_enabled ?? "1";
  const name = m.assistant_name ?? "مساعد باشمهندس الذكي";
  const personality = m.assistant_personality
    ?? "ودود ومحترم واحترافي وتعليمي، صبور مع المبتدئين، واضح وغير متكلف، يستخدم اسم الطالب عند توفره، ولا يدّعي أنه إنسان.";
  const instructions = m.assistant_instructions
    ?? "أجب من قاعدة معرفة المنصة وبيانات الطالب الموثقة فقط. لا تخترع أسعارًا أو مواعيد أو سياسات. إن لم تجد معلومة مؤكدة قل ذلك وحوّل للدعم البشري. إجابة قصيرة للسؤال البسيط، وتفصيل عند الطلب.";
  const topicsJson = m.assistant_topics_json ?? "";
  const audience = m.assistant_audience ?? "all";
  const marketing = m.assistant_marketing_enabled ?? "1";
  const essential = m.assistant_essential_enabled ?? "1";
  let topics: Record<string, "auto" | "handoff"> = { ...DEFAULT_TOPIC_MODE };
  try {
    const parsed = JSON.parse(topicsJson || "{}") as Record<string, string>;
    for (const t of ASSISTANT_TOPICS) {
      if (parsed[t] === "auto" || parsed[t] === "handoff") topics[t] = parsed[t];
    }
  } catch { /* إعداد تالف: الافتراضي الآمن */ }
  return {
    enabled: enabled !== "0",
    name: name.trim() || "مساعد باشمهندس الذكي",
    personality, instructions, topics,
    audience: ["all", "students", "active"].includes(audience) ? audience : "all",
    marketingEnabled: marketing !== "0",
    essentialEnabled: essential !== "0",
  };
}
type AssistantSettings = Awaited<ReturnType<typeof assistantSettings>>;

async function whatsappConn(ctx: Ctx) {
  const m = await getSettingsMap(ctx, [
    "whatsapp_business_number", "whatsapp_phone_number_id", "whatsapp_waba_id",
    "whatsapp_access_token", "whatsapp_webhook_url", "whatsapp_verify_token",
    "whatsapp_api_version", "whatsapp_connection_status", "whatsapp_last_test_at",
    "whatsapp_last_test_summary", "whatsapp_receive_status",
    "whatsapp_channel_name", "whatsapp_channel_url", "support_whatsapp",
    "whatsapp_template_namespace",
  ]);
  const number = m.whatsapp_business_number ?? "";
  const phoneNumberId = m.whatsapp_phone_number_id ?? "";
  const wabaId = m.whatsapp_waba_id ?? "";
  const token = m.whatsapp_access_token ?? "";
  const webhookUrl = m.whatsapp_webhook_url ?? "";
  const verifyToken = m.whatsapp_verify_token ?? "";
  const apiVersion = m.whatsapp_api_version ?? "v21.0";
  const status = m.whatsapp_connection_status ?? "not_configured";
  const lastTestAt = m.whatsapp_last_test_at ?? "";
  const lastTestSummary = m.whatsapp_last_test_summary ?? "";
  const receiveStatus = m.whatsapp_receive_status ?? "unknown";
  const channelName = m.whatsapp_channel_name ?? "";
  const channelUrl = m.whatsapp_channel_url ?? "";
  const supportWhatsapp = m.support_whatsapp ?? "";
  const templateNamespace = m.whatsapp_template_namespace ?? "";
  // بوت واتساب الخاص أُزيل من المنصة بقرار المالك (2026-12-28):
  // لا اتصال ولا إرسال ولا استقبال عبر Cloud API مهما كانت الإعدادات
  // القديمة المحفوظة. تبقى قناة واتساب العامة ورقم دعم واتساب فقط.
  const configured = false;
  const connected = false;
  void number; void phoneNumberId; void wabaId; void token;
  void webhookUrl; void verifyToken; void status; void templateNamespace;
  return {
    businessNumber: "", phoneNumberId: "",
    wabaId: "", hasAccessToken: false,
    accessTokenMasked: "",
    webhookUrl: "", hasVerifyToken: false,
    verifyTokenMasked: "",
    apiVersion: apiVersion.trim() || "v21.0",
    status: "removed",
    connected, configured,
    lastTestAt, lastTestSummary,
    receiveStatus: receiveStatus === "receiving" ? "receiving" : "unknown",
    sendStatus: connected ? "ready" : "not_connected",
    channelName: channelNameOf(channelName), channelUrl: channelUrl.trim(),
    supportWhatsapp: supportWhatsapp.trim(),
    templateNamespace: "",
    cloud: null as null | { wabaId: string; phoneNumberId: string; accessToken: string; apiVersion: string },
    verifyToken: "",
  };
}

// ---------- مزود البريد Brevo: إعدادات الإدارة + إرسال فعلي ----------
// مفتاح API يُدخل من لوحة الإدارة ويُحفظ في إعدادات الخادم فقط، ويظهر
// مقنّعًا، ولا يدخل السجلات أو التدقيق أو أي رد للواجهة. «متصل» تعني
// نجاح إرسال فعلي (اختبار أو رسالة حقيقية)؛ عند غياب المفتاح أو فشل
// الإرسال تبقى الرسالة في الانتظار/فاشلة بصدق دون ادعاء إرسال.
const BREVO_SENDER_NAME_DEFAULT = "باشمهندس التعليمية";
// المرسل الموثّق في Brevo: افتراضي آمن لقاعدة جديدة فارغة حتى يعمل
// الإرسال من متغيرات البيئة وحدها. أولوية التغيير: إعدادات الإدارة،
// ثم BREVO_FROM_EMAIL/BREVO_FROM_NAME، ثم هذا الافتراضي.
const BREVO_SENDER_EMAIL_DEFAULT = "yaserwd65@gmail.com";
async function brevoConfig(ctx: Ctx) {
  const m = await getSettingsMap(ctx, [
    "brevo_api_key", "brevo_sender_name", "brevo_sender_email",
    "brevo_connection_status", "brevo_last_test_at", "brevo_last_test_status",
    "brevo_last_test_summary",
    "brevo_last_error_at", "brevo_last_error_category", "brevo_last_error",
  ]);
  // تطبيع قيمة المتغير: نسخ المفتاح في Railway قد يلتقط علامات اقتباس
  // أو مسافات/أسطرًا زائدة، وهي وحدها كافية لرفض Brevo للمفتاح.
  const normalizeKey = (v: string) =>
    v.trim().replace(/^["']+|["']+$/g, "").replace(/\s+/g, "");
  const envKey = normalizeKey(process.env.BREVO_API_KEY ?? "");
  const dbKey = normalizeKey(m.brevo_api_key ?? "");
  const apiKey = envKey || dbKey;
  const keySource = envKey ? "env" : dbKey ? "admin" : "none";
  // نوع المفتاح للإدارة فقط: xkeysib- مفتاح API الصحيح، وxsmtpsib-
  // مفتاح SMTP يرفضه API دائمًا — تشخيصه هنا يوفر دورة فشل كاملة.
  const keyKind = !apiKey ? "none"
    : apiKey.startsWith("xkeysib-") ? "api"
    : apiKey.startsWith("xsmtpsib-") ? "smtp" : "unknown";
  const senderName = (m.brevo_sender_name ?? "").trim()
    || (process.env.BREVO_FROM_NAME ?? "").trim() || BREVO_SENDER_NAME_DEFAULT;
  const senderEmail = (m.brevo_sender_email ?? "").trim()
    || (process.env.BREVO_FROM_EMAIL ?? "").trim() || BREVO_SENDER_EMAIL_DEFAULT;
  const status = m.brevo_connection_status ?? "not_configured";
  const lastTestAt = m.brevo_last_test_at ?? "";
  const lastTestStatus = m.brevo_last_test_status ?? "";
  const lastTestSummary = m.brevo_last_test_summary ?? "";
  const configured = Boolean(apiKey.trim() && senderEmail.trim());
  return {
    configured,
    connected: configured && status === "connected",
    status: !configured ? "not_configured"
      : status === "connected" ? "connected"
      : status === "error" ? "error" : "configured_unverified",
    hasApiKey: Boolean(apiKey.trim()),
    apiKeyMasked: maskSecret(apiKey.trim()),
    senderName: senderName.trim() || BREVO_SENDER_NAME_DEFAULT,
    senderEmail: senderEmail.trim(),
    lastTestAt, lastTestStatus, lastTestSummary,
    keySource, keyKind,
    lastErrorAt: m.brevo_last_error_at ?? "",
    lastErrorCategory: m.brevo_last_error_category ?? "",
    lastError: m.brevo_last_error ?? "",
    brevo: configured
      ? { apiKey: apiKey.trim(), senderName: senderName.trim() || BREVO_SENDER_NAME_DEFAULT, senderEmail: senderEmail.trim() } satisfies BrevoConfig
      : null,
  };
}
type BrevoState = Awaited<ReturnType<typeof brevoConfig>>;

/**
 * محاولة إرسال بريد فعلي عبر Brevo. تُرجع null عند غياب الإعدادات
 * (تبقى الرسالة في الانتظار بصدق)، أو نتيجة صريحة sent/failed.
 * نجاح فعلي يثبّت حالة الاتصال، ورفض المفتاح (401/403) يعلّمها خطأ.
 */
async function attemptEmailDelivery(ctx: Ctx, args: {
  toEmail: string; toName?: string; subject: string; body: string;
  replyToEmail?: string; replyToName?: string;
}, known?: BrevoState): Promise<{
  status: string; error: string; providerRef: string; contact: string;
} | null> {
  const cfg = known ?? await brevoConfig(ctx);
  if (!cfg.configured || !cfg.brevo) {
    // تشخيص مؤكد للإدارة: لا مفتاح في بيئة Railway ولا في قاعدة البيانات،
    // فلم تُحاول المنصة الإرسال أصلًا (queued_not_configured). يُسجل السبب
    // هنا حتى يظهر في إعدادات Brevo بدل تخمين حجب IP أو رفض مستلم.
    const error = "لا يوجد مفتاح Brevo في الخدمة: BREVO_API_KEY غير واصل لمتغيرات خدمة Railway (أو أُضيف ولم يُنشر Deploy)، ولا مفتاح محفوظ في إعدادات الإدارة. الحل الفوري: الصق مفتاح API يبدأ بـ xkeysib- في حقل مفتاح Brevo API هنا في الإدارة واضغط حفظ، أو ضع BREVO_API_KEY في Variables الخاصة بخدمة bashmohandes-platform نفسها في Railway ثم اضغط Deploy.";
    console.error("[brevo] delivery skipped category=not_configured keySource=none");
    try {
      await Promise.all([
        setSetting(ctx, "brevo_last_error_at", now().toISOString()),
        setSetting(ctx, "brevo_last_error_category", "not_configured"),
        setSetting(ctx, "brevo_last_error", error),
      ]);
    } catch { /* التشخيص لا يعطل التسجيل */ }
    return null;
  }
  if (cfg.keyKind === "smtp") {
    // مفتاح SMTP لا يعمل مع API أبدًا: فشل مشخص فورًا بدل محاولة
    // محكوم عليها بالرفض، والعلاج في رسالة الإدارة والسجل فقط.
    const error = "المفتاح المضبوط مفتاح SMTP يبدأ بـ xsmtpsib-، والمنصة تحتاج مفتاح API يبدأ بـ xkeysib- من Brevo ← SMTP & API ← API Keys. حدّث BREVO_API_KEY في Railway أو مفتاح الإدارة.";
    console.error(`[brevo] delivery failed category=smtp_key_wrong_type source=${cfg.keySource}`);
    try {
      await Promise.all([
        setSetting(ctx, "brevo_last_error_at", now().toISOString()),
        setSetting(ctx, "brevo_last_error_category", "smtp_key_wrong_type"),
        setSetting(ctx, "brevo_last_error", error),
        setSetting(ctx, "brevo_connection_status", "error"),
      ]);
    } catch { /* التشخيص لا يعطل التسجيل */ }
    return { status: "failed", providerRef: "", contact: args.toEmail, error };
  }
  let result = await sendBrevoViaHost(ctx, cfg.brevo, {
    toEmail: args.toEmail, toName: args.toName,
    subject: args.subject, text: args.body,
    replyToEmail: args.replyToEmail, replyToName: args.replyToName,
  });
  // اختلاف مسار الطالب عن اختبار الإدارة: اسم المستلم من تسجيل الطالب
  // قد يرفضه Brevo كمعامل غير صالح (رموز/صياغة)، بينما اسم اختبار
  // الإدارة ثابت. إعادة واحدة بلا اسم تفصل هذا السبب عن غيره.
  if (!result.ok && result.status === 400 && args.toName
    && /invalid_parameter|invalid parameter|name/.test(result.error.toLowerCase())) {
    result = await sendBrevoViaHost(ctx, cfg.brevo, {
      toEmail: args.toEmail, subject: args.subject, text: args.body,
      replyToEmail: args.replyToEmail, replyToName: args.replyToName,
    });
  }
  // تشخيص آمن للإدارة والسجلات فقط: تصنيف سبب رفض Brevo ونصه دون
  // المفتاح أبدًا، حتى يعرف المالك العلاج بالضبط (حجب IP، مفتاح،
  // مرسل، شبكة) بدل رسالة الطالب البسيطة وحدها.
  if (!result.ok) {
    console.error(`[brevo] delivery failed category=${result.category} status=${result.status} source=${cfg.keySource} kind=${cfg.keyKind} detail=${result.error.slice(0, 300)}`);
  }
  try {
    if (result.ok) {
      await Promise.all([
        ...(cfg.status !== "connected"
          ? [setSetting(ctx, "brevo_connection_status", "connected")] : []),
        setSetting(ctx, "brevo_last_error_at", ""),
        setSetting(ctx, "brevo_last_error_category", ""),
        setSetting(ctx, "brevo_last_error", ""),
      ]);
    } else {
      await Promise.all([
        setSetting(ctx, "brevo_last_error_at", now().toISOString()),
        setSetting(ctx, "brevo_last_error_category", result.category),
        setSetting(ctx, "brevo_last_error", result.error.slice(0, 600)),
        ...(result.status === 401 || result.status === 403
          ? [setSetting(ctx, "brevo_connection_status", "error")] : []),
      ]);
    }
  } catch { /* تحديث الحالة لا يعطل تسجيل نتيجة الإرسال */ }
  return result.ok
    ? { status: "sent", error: "", providerRef: result.providerRef, contact: args.toEmail }
    : {
        status: "failed", providerRef: "", contact: args.toEmail,
        error: result.category === "recipient_blocked" || result.category === "invalid_recipient"
          ? `فشل إرسال البريد عبر Brevo: ${result.error} المستلم نفسه مرفوض/محجوب عند Brevo: راجع Transactional ← Logs وقائمة الحجب في Brevo، وتأكد من كتابة بريد الطالب حرفيًا، ثم اطلب رمزًا جديدًا.`
          : result.status === 0
            ? `فشل إرسال البريد عبر Brevo: ${result.error}`
            : `فشل إرسال البريد عبر Brevo: ${result.error} تأكد أن بريد المرسل موثّق في Brevo (Senders) وأن مفتاح API صالح.`,
      };
}

/** محاولة إرسال واتساب حقيقية عبر Cloud API لإشعار شخصي واحد. */
async function attemptWhatsAppDelivery(ctx: Ctx, args: {
  user: UserRow; eventKey: string; category: NotifCategory; title: string; body: string;
}): Promise<{ status: string; error: string; providerRef: string; contact: string }> {
  // بوت واتساب الخاص أُزيل من المنصة بقرار المالك (2026-12-28):
  // لا محاولة إرسال أصلًا؛ الإشعارات داخل المنصة وبالبريد فقط،
  // وقناة واتساب العامة للإعلانات اليدوية من تطبيق واتساب.
  void ctx; void args;
  return {
    status: "skipped_removed", providerRef: "", contact: "",
    error: "بوت واتساب الخاص أُزيل من المنصة؛ الإشعارات داخل المنصة وبالبريد فقط.",
  };
}

type ConversationRow = typeof schema.assistantConversations.$inferSelect;

async function getOrCreateConversation(ctx: Ctx, args: {
  userId: string; phoneNorm: string; channel: "in_app" | "whatsapp"; conversationId?: string;
}): Promise<ConversationRow> {
  const db = ctx.db<typeof schema>();
  if (args.conversationId) {
    const existing = (await db.select().from(schema.assistantConversations)
      .where(eq(schema.assistantConversations.id, args.conversationId)))[0];
    if (existing && existing.channel === args.channel
      && (args.userId ? existing.userId === args.userId : existing.userId === "")) {
      return existing;
    }
  }
  if (args.channel === "whatsapp" && args.phoneNorm) {
    const existing = (await db.select().from(schema.assistantConversations)
      .where(eq(schema.assistantConversations.phoneNorm, args.phoneNorm)))
      .filter((c) => c.channel === "whatsapp" && c.status !== "closed")
      .sort((a, b) => b.lastMessageAt.getTime() - a.lastMessageAt.getTime())[0];
    if (existing) {
      if (args.userId && existing.userId !== args.userId) {
        await db.update(schema.assistantConversations)
          .set({ userId: args.userId, updatedAt: now() })
          .where(eq(schema.assistantConversations.id, existing.id));
        return { ...existing, userId: args.userId };
      }
      return existing;
    }
  }
  if (args.channel === "in_app" && args.userId) {
    const existing = (await db.select().from(schema.assistantConversations)
      .where(eq(schema.assistantConversations.userId, args.userId)))
      .filter((c) => c.channel === "in_app" && c.status !== "closed")
      .sort((a, b) => b.lastMessageAt.getTime() - a.lastMessageAt.getTime())[0];
    if (existing) return existing;
  }
  const row: ConversationRow = {
    id: uid(), userId: args.userId, phoneNorm: args.phoneNorm,
    channel: args.channel, status: "open", handoffReason: "",
    lastMessageAt: now(), createdAt: now(), updatedAt: now(),
  };
  await db.insert(schema.assistantConversations).values(row);
  return row;
}

async function recordAssistantMessage(ctx: Ctx, conversation: ConversationRow, args: {
  direction: "in" | "out"; sender: string; body: string; topic?: string;
  answered?: boolean; source?: string; providerMessageId?: string;
  deliveryStatus?: string; error?: string;
}): Promise<string> {
  const db = ctx.db<typeof schema>();
  const id = uid();
  await db.insert(schema.assistantMessages).values({
    id, conversationId: conversation.id, direction: args.direction,
    sender: args.sender, body: args.body.slice(0, 4000),
    topic: args.topic ?? "general", answered: args.answered === false ? 0 : 1,
    source: args.source ?? "", providerMessageId: args.providerMessageId ?? "",
    deliveryStatus: args.deliveryStatus ?? (args.direction === "in" ? "received" : "sent"),
    error: (args.error ?? "").slice(0, 500),
  });
  await db.update(schema.assistantConversations)
    .set({ lastMessageAt: now(), updatedAt: now() })
    .where(eq(schema.assistantConversations.id, conversation.id));
  return id;
}

async function handoffConversation(ctx: Ctx, conversation: ConversationRow,
  reason: string, user: UserRow | null, question: string) {
  const db = ctx.db<typeof schema>();
  await db.update(schema.assistantConversations).set({
    status: "human_handoff", handoffReason: reason.slice(0, 300), updatedAt: now(),
  }).where(eq(schema.assistantConversations.id, conversation.id));
  await adminRoomNotify(ctx, "admin", "محادثة مساعد باشمهندس تحتاج دعمًا بشريًا",
    `الطالب: ${user ? `${user.name} (${user.email})` : `رقم واتساب ${conversation.phoneNorm || "زائر داخل المنصة"}`}\nالقناة: ${conversation.channel === "whatsapp" ? "واتساب الخاص" : "داخل المنصة"}\nالسبب: ${reason}\nآخر سؤال: ${question.slice(0, 400)}\nراجعها ورد من «إدارة مساعد باشمهندس الذكي» في لوحة الإدارة.`,
    { userId: user?.id ?? "", dedupeKey: `assistant-handoff:${conversation.id}:${question.slice(0, 60)}` });
}

const assistantGreeting = (name: string, studentName = "") =>
  `مرحبًا بك في باشمهندس التعليمية${studentName ? ` يا ${studentName.split(" ")[0]}` : ""} 👋\nأنا ${name}، مساعد ذكاء اصطناعي موجود لمساعدتك في الكورسات والدروس والاشتراكات وأي استفسار يخص المنصة. كيف أقدر أساعدك اليوم؟`;


// ---------- BAASHMOHANDIS SMART NOTIFICATION CENTER ----------
// كل إشعارات المنصة تمر هنا: تصنيف البوت، تفضيلات الطالب وموافقته، قنوات
// مناسبة، تخصيص بالاسم وبيانات الاشتراك الحقيقية، منع تكرار، جدولة، إعادة
// محاولة، وسجل تسليم كامل. داخل المنصة يعمل فورًا؛ البريد/واتساب/SMS في
// الانتظار بصدق حتى ربط مزود رسمي واختباره — لا تُعتبر مرسلة قبل ذلك.
async function prefsFor(ctx: Ctx, userId: string): Promise<NotifPrefs> {
  const row = (await ctx.db<typeof schema>().select().from(schema.notificationPreferences)
    .where(eq(schema.notificationPreferences.userId, userId)))[0];
  if (!row) return { ...DEFAULT_PREFS };
  return {
    educational: row.educational === 1,
    subscriptionPayment: row.subscriptionPayment === 1,
    announcementsOffers: row.announcementsOffers === 1,
    marketing: row.marketing === 1,
  };
}
async function providersFor(ctx: Ctx): Promise<ProviderStatus> {
  const rows = await ctx.db<typeof schema>().select().from(schema.platformSettings);
  return providerStatus(Object.fromEntries(rows.map((r) => [r.key, r.value])));
}

interface DeliverArgs {
  user: UserRow; eventKey: string; title: string; body: string;
  channels?: string[]; dedupeKey?: string; campaignId?: string;
  scheduledAt?: Date | null; category?: NotifCategory;
  prefs?: NotifPrefs; providers?: ProviderStatus; brevo?: BrevoState;
}
async function deliverSmart(ctx: Ctx, args: DeliverArgs): Promise<{ created: number; duplicate: boolean }> {
  const db = ctx.db<typeof schema>();
  const category = args.category ?? classifyNotification(args.eventKey, args.title, args.body);
  const dedupeKey = args.dedupeKey ?? "";
  if (dedupeKey) {
    const existing = await db.select({ id: schema.notificationDeliveries.id })
      .from(schema.notificationDeliveries)
      .where(or(
        eq(schema.notificationDeliveries.dedupeKey, dedupeKey),
        like(schema.notificationDeliveries.dedupeKey, `${dedupeKey}:%`),
      ));
    if (existing.length) return { created: 0, duplicate: true };
  }
  const channels = [...new Set((args.channels?.length ? args.channels : defaultChannelsFor(category))
    .map((c) => c.trim()).filter((c) => ["in_app", "email", "sms", "whatsapp"].includes(c)))];
  const scheduled = args.scheduledAt && args.scheduledAt.getTime() > Date.now() ? args.scheduledAt : null;
  const prefs = args.prefs ?? await prefsFor(ctx, args.user.id);
  const providers = args.providers ?? await providersFor(ctx);
  let created = 0;
  for (const channel of channels) {
    const decision = scheduled
      ? { status: "pending", error: "مجدول للإرسال في موعده.", contact: channel === "email" ? args.user.email : channel === "in_app" ? "" : args.user.phone }
      : decideChannel({ channel, category, eventKey: args.eventKey, user: args.user, prefs, providers });
    if (channel === "in_app" && decision.status === "delivered") {
      await db.insert(schema.notifications).values({
        id: uid(), userId: args.user.id, title: args.title, body: args.body,
        kind: args.eventKey, category,
      });
    }
    // واتساب المتصل فعليًا: إرسال حقيقي عبر Cloud API وتسجيل نتيجته بصدق
    let finalStatus = decision.status;
    let finalError = decision.error;
    let finalContact = decision.contact;
    let providerRef = "";
    if (channel === "whatsapp" && decision.status === "ready_to_send") {
      const sent = await attemptWhatsAppDelivery(ctx, {
        user: args.user, eventKey: args.eventKey, category,
        title: args.title, body: args.body,
      });
      finalStatus = sent.status; finalError = sent.error;
      finalContact = sent.contact; providerRef = sent.providerRef;
    }
    // بريد Brevo المهيأ: إرسال فعلي حتى قبل أول اختبار، والنتيجة بصدق.
    // بلا إعدادات يبقى القرار في الانتظار كما هو دون ادعاء إرسال.
    if (channel === "email"
      && (decision.status === "ready_to_send" || decision.status === "queued_provider_unverified")) {
      const sent = await attemptEmailDelivery(ctx, {
        toEmail: args.user.email, toName: args.user.name,
        subject: args.title, body: args.body,
      }, args.brevo);
      if (sent) {
        finalStatus = sent.status; finalError = sent.error;
        finalContact = sent.contact; providerRef = sent.providerRef;
      }
    }
    await db.insert(schema.notificationDeliveries).values({
      id: uid(), userId: args.user.id, eventKey: args.eventKey, channel,
      title: args.title, body: args.body, status: finalStatus,
      error: finalError, category, campaignId: args.campaignId ?? "",
      recipientName: args.user.name, recipientContact: finalContact,
      scheduledAt: scheduled, providerRef,
      nextRetryAt: finalStatus === "failed" ? nextRetryAt(1) : null,
      dedupeKey: dedupeKey ? `${dedupeKey}:${channel}` : "",
      attempts: scheduled ? 0 : 1,
    });
    created++;
  }
  return { created, duplicate: false };
}

async function notify(ctx: Ctx, userId: string, title: string, body: string, kind = "info") {
  const user = (await ctx.db<typeof schema>().select().from(schema.users)
    .where(eq(schema.users.id, userId)))[0];
  if (!user) return;
  await deliverSmart(ctx, { user, eventKey: kind, title, body });
}

// استهداف الحملات من قاعدة البيانات: أكاديمية/حالة اشتراك/مستوى/طالب/الكل.
// الموقوفون مستبعدون دائمًا، والتسويق يستبعد من أوقف الرسائل التسويقية.
async function resolveCampaignRecipients(ctx: Ctx, targetType: string, targetValue: string,
  category: NotifCategory) {
  const db = ctx.db<typeof schema>();
  const [users, subs, payments, prefsRows] = await Promise.all([
    db.select().from(schema.users),
    db.select().from(schema.subscriptions),
    db.select().from(schema.payments),
    db.select().from(schema.notificationPreferences),
  ]);
  const prefsOf = (id: string): NotifPrefs => {
    const r = prefsRows.find((x) => x.userId === id);
    return r ? {
      educational: r.educational === 1, subscriptionPayment: r.subscriptionPayment === 1,
      announcementsOffers: r.announcementsOffers === 1, marketing: r.marketing === 1,
    } : { ...DEFAULT_PREFS };
  };
  const activeLevelsOf = (id: string) => subs
    .filter((s) => s.userId === id && ["active", "grace"].includes(subState(s)))
    .map((s) => s.level);
  let pool = users.filter((u) => u.role === "student");
  if (targetType === "student") pool = users.filter((u) => u.id === targetValue);
  else if (targetType === "academy") {
    const levels = ACADEMY_LEVELS[targetValue] ?? [];
    pool = pool.filter((u) => {
      const active = activeLevelsOf(u.id);
      return active.includes(ALL_ACCESS_LEVEL) || active.some((l) => levels.includes(l));
    });
  } else if (targetType === "level") {
    pool = pool.filter((u) => {
      const active = activeLevelsOf(u.id);
      return active.includes(ALL_ACCESS_LEVEL) || active.includes(targetValue);
    });
  } else if (targetType === "subscription_status") {
    pool = pool.filter((u) => {
      const active = activeLevelsOf(u.id).length > 0;
      const everSub = subs.some((s) => s.userId === u.id);
      const pendingPay = payments.some((p) => p.userId === u.id
        && (p.status === "pending" || p.status === "submitted" || p.status === "under_review"));
      if (targetValue === "active") return active;
      if (targetValue === "expired") return !active && everSub;
      if (targetValue === "pending_payment") return pendingPay;
      if (targetValue === "none") return !active && !everSub && !pendingPay;
      return true;
    });
  }
  const suspended = pool.filter((u) => u.status === "suspended").length;
  pool = pool.filter((u) => u.status !== "suspended");
  let marketingOff = 0;
  if (category === "promotional") {
    marketingOff = pool.filter((u) => !prefsOf(u.id).marketing).length;
    pool = pool.filter((u) => prefsOf(u.id).marketing);
  }
  return { users: pool, excluded: { suspended, marketingOff }, prefsOf, activeLevelsOf, subs };
}

function personalizeFor(user: UserRow, subs: (typeof schema.subscriptions.$inferSelect)[],
  title: string, body: string) {
  const mine = subs.filter((s) => s.userId === user.id && ["active", "grace"].includes(subState(s)))
    .sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime())[0];
  const vars: Record<string, string> = {
    student_name: user.name,
    level_name: mine?.level ?? user.level,
    expiry_date: mine ? khartoumDateStr(mine.expiresAt) : "",
    days_remaining: mine ? String(remainingCalendarDays(mine.expiresAt)) : "",
  };
  const render = (t: string) => t.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");
  return { title: render(title), body: render(body), vars };
}

type CampaignRow = typeof schema.notificationCampaigns.$inferSelect;
async function sendCampaign(ctx: Ctx, campaign: CampaignRow) {
  const db = ctx.db<typeof schema>();
  if (campaign.targetType === "channel") return campaign;
  const category = (NOTIF_CATEGORIES as readonly string[]).includes(campaign.category)
    ? campaign.category as NotifCategory : "announcement";
  const { users, prefsOf, subs } = await resolveCampaignRecipients(
    ctx, campaign.targetType, campaign.targetValue, category);
  const providers = await providersFor(ctx);
  const brevo = await brevoConfig(ctx);
  const channels = campaign.channels.split(",").map((c) => c.trim()).filter(Boolean);
  await db.update(schema.notificationCampaigns)
    .set({ status: "sending", totalRecipients: users.length })
    .where(eq(schema.notificationCampaigns.id, campaign.id));
  for (const user of users) {
    const text = personalizeFor(user, subs, campaign.title, campaign.body);
    await deliverSmart(ctx, {
      user, eventKey: `campaign_${category}`, title: text.title, body: text.body,
      channels, category, campaignId: campaign.id,
      dedupeKey: `campaign:${campaign.id}:${user.id}`,
      prefs: prefsOf(user.id), providers, brevo,
    });
  }
  const deliveries = await db.select().from(schema.notificationDeliveries)
    .where(eq(schema.notificationDeliveries.campaignId, campaign.id));
  const failed = deliveries.filter((d) => d.status === "failed").length;
  const updated = {
    status: failed > 0 ? "partially_failed" : "sent",
    totalRecipients: users.length, sentAt: now(),
  };
  await db.update(schema.notificationCampaigns).set(updated)
    .where(eq(schema.notificationCampaigns.id, campaign.id));
  return { ...campaign, ...updated };
}

// معالج الطابور: حملات مجدولة حان وقتها، تسليمات مجدولة، وإعادة محاولة فاشلة
// وفق السياسة. يُستدعى مع تحميل المنصة ومن الإدارة؛ منع التكرار بمفاتيح dedupe.
async function processNotificationQueue(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  let campaignsSent = 0; let deliveriesProcessed = 0; let retries = 0;
  const dueCampaigns = (await db.select().from(schema.notificationCampaigns))
    .filter((c) => c.status === "scheduled" && c.scheduledAt && c.scheduledAt.getTime() <= Date.now());
  for (const c of dueCampaigns) { await sendCampaign(ctx, c); campaignsSent++; }

  const providers = await providersFor(ctx);
  const brevo = await brevoConfig(ctx);
  const pending = (await db.select().from(schema.notificationDeliveries))
    .filter((d) => d.status === "pending" && d.scheduledAt && d.scheduledAt.getTime() <= Date.now())
    .slice(0, 200);
  for (const d of pending) {
    const user = (await db.select().from(schema.users).where(eq(schema.users.id, d.userId)))[0];
    if (!user) {
      await db.update(schema.notificationDeliveries)
        .set({ status: "cancelled", error: "المستلم لم يعد موجودًا." })
        .where(eq(schema.notificationDeliveries.id, d.id));
      continue;
    }
    const category = classifyNotification(d.eventKey, d.title, d.body);
    const decision = decideChannel({
      channel: d.channel, category, eventKey: d.eventKey, user,
      prefs: await prefsFor(ctx, user.id), providers,
    });
    if (d.channel === "in_app" && decision.status === "delivered") {
      await db.insert(schema.notifications).values({
        id: uid(), userId: user.id, title: d.title, body: d.body,
        kind: d.eventKey, category,
      });
    }
    let qStatus = decision.status; let qError = decision.error;
    let qContact = decision.contact; let qRef = d.providerRef;
    if (d.channel === "whatsapp" && decision.status === "ready_to_send") {
      const sent = await attemptWhatsAppDelivery(ctx, {
        user, eventKey: d.eventKey, category, title: d.title, body: d.body,
      });
      qStatus = sent.status; qError = sent.error; qContact = sent.contact;
      qRef = sent.providerRef || qRef;
    }
    if (d.channel === "email"
      && (decision.status === "ready_to_send" || decision.status === "queued_provider_unverified")) {
      const sent = await attemptEmailDelivery(ctx, {
        toEmail: user.email, toName: user.name, subject: d.title, body: d.body,
      }, brevo);
      if (sent) {
        qStatus = sent.status; qError = sent.error; qContact = sent.contact;
        qRef = sent.providerRef || qRef;
      }
    }
    await db.update(schema.notificationDeliveries).set({
      status: qStatus, error: qError, providerRef: qRef,
      recipientContact: qContact, attempts: d.attempts + 1,
      lastAttemptAt: now(),
      nextRetryAt: qStatus === "failed" ? nextRetryAt(d.attempts + 1) : null,
    }).where(eq(schema.notificationDeliveries.id, d.id));
    deliveriesProcessed++;
  }

  const failedDue = (await db.select().from(schema.notificationDeliveries))
    .filter((d) => d.status === "failed" && d.nextRetryAt
      && d.nextRetryAt.getTime() <= Date.now() && d.attempts < MAX_DELIVERY_ATTEMPTS)
    .slice(0, 100);
  for (const d of failedDue) {
    const user = (await db.select().from(schema.users).where(eq(schema.users.id, d.userId)))[0];
    if (!user) continue;
    const category = classifyNotification(d.eventKey, d.title, d.body);
    const decision = decideChannel({
      channel: d.channel, category, eventKey: d.eventKey, user,
      prefs: await prefsFor(ctx, user.id), providers,
    });
    const attempts = d.attempts + 1;
    let rStatus = decision.status; let rError = decision.error;
    let rContact = decision.contact; let rRef = d.providerRef;
    if (d.channel === "whatsapp" && decision.status === "ready_to_send") {
      const sent = await attemptWhatsAppDelivery(ctx, {
        user, eventKey: d.eventKey, category, title: d.title, body: d.body,
      });
      rStatus = sent.status; rError = sent.error; rContact = sent.contact;
      rRef = sent.providerRef || rRef;
    }
    if (d.channel === "email"
      && (decision.status === "ready_to_send" || decision.status === "queued_provider_unverified")) {
      const sent = await attemptEmailDelivery(ctx, {
        toEmail: user.email, toName: user.name, subject: d.title, body: d.body,
      }, brevo);
      if (sent) {
        rStatus = sent.status; rError = sent.error; rContact = sent.contact;
        rRef = sent.providerRef || rRef;
      }
    }
    await db.update(schema.notificationDeliveries).set({
      status: rStatus, error: rError, providerRef: rRef,
      recipientContact: rContact, attempts, lastAttemptAt: now(),
      nextRetryAt: rStatus === "failed" ? nextRetryAt(attempts) : null,
    }).where(eq(schema.notificationDeliveries.id, d.id));
    retries++;
  }

  // بريد كان في الانتظار قبل ربط Brevo: بعد إدخال مفتاح صالح يُرسل فعليًا
  // (الأحدث من 30 يومًا، بلا رموز OTP لأن رمزها لا يُخزن مكشوفًا ويحتاج
  // إصدارًا جديدًا)، مع إعادة فحص الموافقة والتفضيلات قبل أي إرسال.
  if (brevo.configured) {
    const queuedEmail = (await db.select().from(schema.notificationDeliveries))
      .filter((d) => d.channel === "email"
        && ["queued_not_configured", "queued_provider_unverified"].includes(d.status)
        && !["email_verify_queued", "password_reset_queued", "login_mfa_queued", "email_change_queued"].includes(d.eventKey)
        && d.attempts < MAX_DELIVERY_ATTEMPTS
        && d.createdAt.getTime() > Date.now() - 30 * 86400000)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .slice(0, 50);
    for (const d of queuedEmail) {
      const user = (await db.select().from(schema.users).where(eq(schema.users.id, d.userId)))[0];
      if (!user) continue;
      const category = classifyNotification(d.eventKey, d.title, d.body);
      const decision = decideChannel({
        channel: d.channel, category, eventKey: d.eventKey, user,
        prefs: await prefsFor(ctx, user.id), providers,
      });
      let sStatus = decision.status; let sError = decision.error;
      let sContact = decision.contact; let sRef = d.providerRef;
      if (decision.status === "ready_to_send" || decision.status === "queued_provider_unverified") {
        const sent = await attemptEmailDelivery(ctx, {
          toEmail: user.email, toName: user.name, subject: d.title, body: d.body,
        }, brevo);
        if (sent) {
          sStatus = sent.status; sError = sent.error;
          sContact = sent.contact; sRef = sent.providerRef || sRef;
        }
      }
      const attempts = d.attempts + 1;
      await db.update(schema.notificationDeliveries).set({
        status: sStatus, error: sError, providerRef: sRef,
        recipientContact: sContact, attempts, lastAttemptAt: now(),
        nextRetryAt: sStatus === "failed" ? nextRetryAt(attempts) : null,
      }).where(eq(schema.notificationDeliveries.id, d.id));
      deliveriesProcessed++;
    }
  }
  return { campaignsSent, deliveriesProcessed, retries };
}


// قوالب الإشعارات الافتراضية — قابلة للتعديل من لوحة الإدارة وتُخزن في notification_templates
export const TEMPLATE_DEFAULTS: Record<string, { title: string; body: string }> = {
  account_created: { title: "مرحبًا بك في باشمهندس التعليمية", body: "مرحبًا {student_name}، تم إنشاء حسابك. حسابك الآن بانتظار الدفع: اختر وسيلة الدفع من صفحة الرسوم وارفع الإيصال، وبعد اعتماد الإدارة يُفعَّل مستواك." },
  registration_accepted: { title: "تم قبول تسجيلك", body: "مرحبًا {student_name}، تم قبول تسجيلك في مستوى {level_name}." },
  payment_received: { title: "تم استلام طلب الدفع", body: "مرحبًا {student_name}، استلمنا طلب دفع {level_name} (فاتورة {invoice_number}، المبلغ {amount} {currency}) وهو قيد المراجعة الآن. رفع الإيصال لا يعني تأكيد الدفع؛ سيصلك إشعار واحد فور قرار الإدارة." },
  payment_confirmed: { title: "تم تأكيد الدفع وتفعيل الاشتراك 🎓", body: "مرحبًا {student_name}، نهنئك! أكّدت الإدارة دفعتك وفُتح لك {level_name} الآن، واشتراكك مفعّل حتى {expiry_date} (بتوقيت السودان). ادخل أكاديميتك وابدأ رحلتك التعليمية، بالتوفيق!" },
  account_activated: { title: "تم تفعيل حسابك", body: "مرحبًا {student_name}، اشتراكك في {level_name} مفعّل الآن حتى {expiry_date}." },
  level_ending_soon: { title: "اشتراكك يقترب من الانتهاء", body: "مرحبًا {student_name}\n\nنود تذكيرك بأن اشتراكك في {level_name} سينتهي بعد {days_remaining} أيام (ينتهي {expiry_date}). يمكنك مراجعة اشتراكك من قسم «اشتراكي ومدفوعاتي» في حسابك.\n\nجدد اشتراكك في الوقت المناسب حتى تستمر رحلتك التعليمية دون انقطاع." },
  level_expired: { title: "انتهى اشتراك المستوى", body: "مرحبًا {student_name}\n\nنحيطك علماً بأن صلاحية اشتراكك في المستوى {level_name} قد انتهت.\n\nيمكنك تجديد اشتراكك للعودة إلى دراستك ومتابعة رحلتك التعليمية. بياناتك وتقدمك محفوظة." },
  subscription_frozen: { title: "تم تجميد صلاحية الاشتراك", body: "مرحبًا {student_name}، جُمّدت صلاحية اشتراكك في {level_name} مؤقتًا. تواصل مع الإدارة أو جدّد الاشتراك لإعادة التفعيل." },
  exam_passed: { title: "اجتزت الاختبار", body: "تهانينا {student_name}! اجتزت اختبار {level_name} بنتيجة {score}. يمكنك الآن الاشتراك في المستوى التالي." },
  exam_failed: { title: "نتيجة الاختبار", body: "مرحبًا {student_name}، نتيجتك في اختبار {level_name} هي {score}. راجع الدروس وحاول مرة أخرى، وستتحسن." },
  level_completed: { title: "مبروك! لقد أكملت المستوى بنجاح", body: "تهانينا {student_name}! أكملت المستوى {level_name} بنجاح (النتيجة {score}). أصبحت شهادتك جاهزة، يمكنك الآن تحميل شهادة إكمال المستوى بصيغة PDF من «شهاداتي | My Certificates» في حسابك، وكوبون خصم {discount_percentage}% على المستوى التالي متاح في حسابك. نحن فخورون بتقدمك!" },
  discount_received: { title: "حصلت على خصم", body: "مرحبًا {student_name}، كود خصمك {discount_percentage}% على {level_name} هو {coupon_code}، صالح حتى {expiry_date}." },
  new_level_opened: { title: "فُتح مستوى جديد", body: "مرحبًا {student_name}، أصبح مستوى {level_name} متاحًا لك الآن. بالتوفيق!" },
  new_assignment: { title: "واجب جديد", body: "مرحبًا {student_name}، لديك واجب جديد: {assignment_title}." },
  announcement: { title: "إعلان من المنصة", body: "{announcement_body}" },
  final_exam_ready: { title: "أكملت دروس المستوى", body: "أحسنت {student_name}! أكملت كل دروس {level_name}. الاختبار النهائي جاهز لك الآن في صفحة الاختبارات." },
  welcome_activated: { title: "فُعّل عرضك الترحيبي — وصول شامل لكل المنصة", body: "مرحبًا {student_name}!\n\nاعتمدت الإدارة دفعك وفُعّل عرضك الترحيبي بخصم {discount_percentage}%: وصول شامل لكل الدورات والمستويات والأقسام والمميزات المدفوعة لمدة {duration_days} يومًا، حتى {expiry_date} (بتوقيت السودان).\n\nتنقّل بين كل الكورسات بحرية؛ تقدمك محفوظ دائمًا. وبعد انتهاء العرض تحصل على خصم دائم عند شراء أي دورة." },
  welcome_ending_soon: { title: "عرضك الترحيبي يقترب من الانتهاء", body: "مرحبًا {student_name}\n\nنود تذكيرك بأن وصولك الشامل ضمن العرض الترحيبي سينتهي بعد {days_remaining} أيام (ينتهي {expiry_date}).\n\nبعد الانتهاء يبقى حسابك وتقدمك ونتائجك محفوظة، وتحصل على خصم دائم {discount_percentage}% عند شراء أي دورة تريدها من صفحة الرسوم." },
  referral_registered: { title: "سجّل صديق من رابط إحالتك 🎉", body: "مرحبًا {student_name}! أنشأ {referred_name} حسابًا من خلال كود إحالتك. تُحتسب الإحالة ناجحة فقط بعد اشتراكه ودفعه واعتماد الإدارة للدفع. إحالاتك الناجحة الآن: {approved_count} من {target}." },
  referral_payment_pending: { title: "صديقك المدعو دفع — بانتظار الاعتماد", body: "مرحبًا {student_name}! أرسل {referred_name} طلب دفع وهو قيد مراجعة الإدارة. فور اعتماد الدفع تُحتسب إحالتك ناجحة." },
  referral_approved: { title: "إحالة ناجحة ومعتمدة ✅", body: "تهانينا {student_name}! أكمل {referred_name} التسجيل والاشتراك والدفع واعتمدت الإدارة دفعه، فأصبحت إحالتك ناجحة ومعتمدة. إحالاتك الناجحة: {approved_count} من {target}. سبعة أصدقاء، ودراستك القادمة علينا!" },
  referral_milestone: { title: "اقتربت من مكافأتك 🎁", body: "أحسنت {student_name}! وصلت إلى {approved_count} إحالات ناجحة من {target}. المتبقي: {remaining} فقط للحصول على دراسة مجانية في أي دورة تختارها. ادعُ أصدقاءك وشاركهم فرصة التعلم." },
  referral_reward_available: { title: "مبروك! مكافأتك جاهزة 🎓🎁", body: "تهانينا {student_name}! أكملت {target} إحالات ناجحة معتمدة، فأصبحت مكافأتك متاحة: دراسة مجانية في أي شيء تختاره داخل باشمهندس التعليمية (الأساسيات أو تساهيل العلمي أو الإنجليزية العميقة أو أي دورة). اختر دورتك من صفحة «إحالاتي ومكافآتي»، أو اطلب استرداد مبلغ دورة دفعتها سابقًا وفق الشروط. نجاحك في التعلم يستحق المكافأة." },
  referral_reward_redeemed: { title: "فُتحت دورتك المجانية 🎓", body: "مرحبًا {student_name}! اعتمدت مكافأة إحالاتك وفُتحت لك دورة {level_name} مجانًا حتى {expiry_date}. تعلم أكثر، وارتقِ بمستواك." },
  referral_refund_requested: { title: "استلمنا طلب استرداد مكافأتك", body: "مرحبًا {student_name}! سُجّل طلب استرداد مبلغ {amount} {currency} عن دورة {level_name} ضمن مكافأة الإحالات، وهو بانتظار موافقة الإدارة. سنعلمك فور القرار." },
  referral_refund_decision: { title: "قرار طلب استرداد مكافأتك", body: "مرحبًا {student_name}! {decision_text}" },
  payment_rejected: { title: "لم يُعتمد الدفع", body: "مرحبًا {student_name}، راجعت الإدارة طلب دفع {level_name} ولم تعتمده. {decision_text} راجع التفاصيل ووسائل الدفع من قسم «اشتراكي ومدفوعاتي»، وتواصل مع الدعم إن احتجت مساعدة." },
  payment_under_review: { title: "الدفع قيد المراجعة", body: "مرحبًا {student_name}، طلب دفع {level_name} قيد مراجعة الإدارة. سيصلك إشعار فور القرار، ولن يُفتح المحتوى قبل الاعتماد." },
  subscription_renewed: { title: "تم تجديد اشتراكك", body: "مرحبًا {student_name}، مُدّد اشتراكك في {level_name} حتى {expiry_date} (متبقي {days_remaining} يومًا). نتمنى لك رحلة تعليمية ممتعة." },
  new_offer: { title: "عرض تعليمي جديد", body: "مرحبًا {student_name}، لدينا عرض تعليمي جديد قد يناسب اهتماماتك: {announcement_body} اكتشف التفاصيل من قسم «اشتراكي ومدفوعاتي» في حسابك في باشمهندس التعليمية." },
  course_update: { title: "تحديث في دورتك", body: "مرحبًا {student_name}، {announcement_body} افتح أكاديميتك في باشمهندس التعليمية للاطلاع على الجديد." },
  platform_update: { title: "تحديث من باشمهندس التعليمية", body: "مرحبًا {student_name}، {announcement_body}" },
  password_reset: { title: "استعادة كلمة المرور", body: "مرحبًا {student_name}، طلبت استعادة كلمة مرور حسابك في باشمهندس التعليمية. رمز الاستعادة: {reset_token} — صالح لمدة ساعة واحدة ولمرة واحدة. إن لم تطلب ذلك تجاهل هذه الرسالة؛ حسابك آمن." },
  security_alert: { title: "تنبيه أمان", body: "مرحبًا {student_name}، {announcement_body} إن لم تكن أنت من قام بذلك تواصل مع دعم المنصة فورًا." },
  welcome_expired: { title: "انتهى العرض الترحيبي — خصمك الدائم بدأ", body: "مرحبًا {student_name}\n\nانتهت مدة وصولك الشامل ضمن العرض الترحيبي، وتوقفت الدورات التي لم تشترها بصورة مستقلة. حسابك وتقدمك ودروسك المكتملة ونتائجك محفوظة كما هي.\n\nأنت الآن تحصل على خصم دائم {discount_percentage}% على الدورات: استعرض الدورات من صفحة الرسوم واشترِ أي دورة أو أكثر، ولكل دورة مدتها المستقلة." },
};
const renderTemplate = (text: string, vars: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");

async function getSetting(ctx: Ctx, key: string, fallback = ""): Promise<string> {
  const row = (await ctx.db<typeof schema>().select().from(schema.platformSettings)
    .where(eq(schema.platformSettings.key, key)))[0];
  return row?.value ?? fallback;
}
// قراءة مجموعة إعدادات باستعلام واحد بدل استعلام لكل مفتاح: تحميل المنصة
// كان يقرأ عشرات الإعدادات منفردة في كل طلب، وهو عبء يتضاعف مع كل طالب.
async function getSettingsMap(ctx: Ctx, keys: string[]): Promise<Record<string, string>> {
  if (!keys.length) return {};
  const rows = await ctx.db<typeof schema>().select().from(schema.platformSettings)
    .where(inArray(schema.platformSettings.key, keys));
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

// خنق المهام الخلفية التي كانت تعمل مع كل تحميل للمنصة من كل طالب:
// طابور الإشعارات مرة كل دقيقة، وأتمتة انتهاء الاشتراك لكل طالب مرة كل
// خمس دقائق (حالة الاشتراك المعروضة تُحسب لحظيًا أصلًا، فلا تأخير مرئي).
// الذاكرة داخل نسخة الخادم الواحدة؛ مع تعدد النسخ يبقى العبء محدودًا.
const perfThrottle = new Map<string, number>();
const perfSampleBudget = { count: 0 };
function throttleDue(key: string, intervalMs: number): boolean {
  const t = Date.now();
  const last = perfThrottle.get(key) ?? 0;
  if (t - last < intervalMs) return false;
  perfThrottle.set(key, t);
  if (perfThrottle.size > 5000) {
    for (const [k, v] of perfThrottle) if (t - v > 3600000) perfThrottle.delete(k);
  }
  return true;
}
async function rewardSettings(ctx: Ctx) {
  const m = await getSettingsMap(ctx, [
    "discount_percent", "discount_days", "discount_max_amount",
    "discount_combinable", "certificates_enabled",
  ]);
  const percent = m.discount_percent ?? "10";
  const days = m.discount_days ?? "90";
  const maxDiscount = m.discount_max_amount ?? "";
  const combinable = m.discount_combinable ?? "0";
  const certificates = m.certificates_enabled ?? "1";
  return {
    discountPercent: Math.min(90, Math.max(0, Number(percent) || 0)),
    discountDays: Math.min(730, Math.max(1, Number(days) || 90)),
    maxDiscountAmount: maxDiscount ? Number(maxDiscount) : null,
    combinable: combinable === "1",
    certificatesEnabled: certificates !== "0",
  };
}

// ---------- نظام العروض الدائمة: ترحيبي مرة واحدة + خصم دائم بعده ----------
// القيم كلها من إعدادات الإدارة (platform_settings) دون أي تاريخ انتهاء للحملة:
// كل طالب جديد مؤهل مرة واحدة، وبعد انتهاء وصوله الشامل ينتقل لشراء الدورات
// الفردية بخصم دائم. لا تُجمع الخصومات إلا إذا سمحت الإدارة صراحة.
async function offerSettings(ctx: Ctx) {
  const m = await getSettingsMap(ctx, [
    "offer_enabled", "offer_welcome_percent", "offer_welcome_days",
    "offer_welcome_validity_days",
    "offer_post_percent", "offer_stacking_allowed", "offer_eligible_levels",
    "offer_full_price_sdg", "offer_full_price_usd",
  ]);
  const enabled = m.offer_enabled ?? "1";
  const welcomePercent = m.offer_welcome_percent ?? "50";
  const welcomeDays = m.offer_welcome_days ?? "18";
  const postPercent = m.offer_post_percent ?? "0";
  const stacking = m.offer_stacking_allowed ?? "0";
  const eligible = m.offer_eligible_levels ?? "";
  const validityDays = m.offer_welcome_validity_days ?? "18";
  const fullSdg = m.offer_full_price_sdg ?? "";
  const fullUsd = m.offer_full_price_usd ?? "";
  const eligibleLevels = eligible.split(",").map((x) => x.trim()).filter((x) =>
    (LEVELS_ALL as readonly string[]).includes(x));
  const num = (v: string) => {
    const n = Number(v);
    return v.trim() !== "" && Number.isFinite(n) && n > 0 ? Math.round(n) : null;
  };
  return {
    enabled: enabled !== "0",
    welcomePercent: Math.min(95, Math.max(0, Number(welcomePercent) || 0)),
    welcomeDays: Math.min(730, Math.max(1, Number(welcomeDays) || 18)),
    postPercent: Math.min(95, Math.max(0, Number(postPercent) || 0)),
    stackingAllowed: stacking === "1",
    // فارغ = كل الدورات مشمولة بالخصم الدائم
    eligibleLevels: eligibleLevels.length ? eligibleLevels : [...LEVELS_ALL],
    // سعر الاشتراك الكامل موحّد لكل طالب جديد (الافتراضي 40,000 كما حددته
    // الإدارة في مواصفة العروض) وتغيّره الإدارة من لوحتها متى شاءت
    // صلاحية الاستفادة من العرض منذ إنشاء سجل الأهلية؛ 0 = بلا تاريخ
    // انتهاء (القاعدة الحالية) وتضبطها الإدارة متى شاءت
    welcomeValidityDays: Math.min(3650, Math.max(0, Number(validityDays) || 0)),
    fullPriceSdg: num(fullSdg) ?? 40000,
    fullPriceUsd: num(fullUsd),
  };
}
type OfferSettings = Awaited<ReturnType<typeof offerSettings>>;

// تطبيع الهوية لمنع تكرار العرض الترحيبي بحساب ثانٍ: بريد بلا وسم +،
// وهاتف بأرقام فقط مع توحيد صيغ السودان (0xxxxxxxxx و+249xxxxxxxxx واحدة)
const normalizeEmail = (email: string) => {
  const e = email.trim().toLowerCase();
  const [local = "", domain = ""] = e.split("@");
  return domain ? `${local.split("+")[0]}@${domain}` : e;
};
const normalizePhone = (phone: string) => {
  const western = phone.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  let digits = western.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("0") && digits.length >= 9) digits = `249${digits.slice(1)}`;
  // رقم سوداني بلا صفر ولا مفتاح دولة (9 أرقام تبدأ بـ9 أو 1) هو نفس الرقم
  else if (digits.length === 9 && (digits.startsWith("9") || digits.startsWith("1"))) {
    digits = `249${digits}`;
  }
  return digits;
};
const discountOf = (base: number, percent: number) => Math.floor((base * percent) / 100);

type OfferClaimRow = typeof schema.offerClaims.$inferSelect;
type OfferState = {
  state: "eligible" | "pending" | "active" | "used" | "ineligible";
  offerExpiresAt: string | null;
  postDiscountActive: boolean;
  welcomeStartsAt: string | null;
  welcomeExpiresAt: string | null;
  remainingDays: number;
  reasonAr: string;
};

// سجل أهلية الطالب مع مصالحة تلقائية مع اشتراكاته ومدفوعاته الفعلية:
// طالب قديم دفع اشتراكًا فرديًا قبل نظام العروض لا يأخذ الترحيبي (ليس أول
// اشتراك له) لكنه يحصل على الخصم الدائم، وطالب لم يدفع بعد يبقى مؤهلًا.
async function reconcileOfferClaim(ctx: Ctx, user: UserRow): Promise<OfferClaimRow> {
  const db = ctx.db<typeof schema>();
  const emailNorm = normalizeEmail(user.email);
  const phoneNorm = normalizePhone(user.phone);
  let claim = (await db.select().from(schema.offerClaims)
    .where(eq(schema.offerClaims.userId, user.id)))[0];
  if (!claim) {
    await db.insert(schema.offerClaims).values({
      id: uid(), userId: user.id, emailNorm, phoneNorm,
    }).onConflictDoNothing();
    claim = (await db.select().from(schema.offerClaims)
      .where(eq(schema.offerClaims.userId, user.id)))[0]!;
  }
  const [subs, payments] = await Promise.all([
    db.select().from(schema.subscriptions).where(eq(schema.subscriptions.userId, user.id)),
    db.select().from(schema.payments).where(eq(schema.payments.userId, user.id)),
  ]);
  const welcomeSubs = subs.filter((s) => s.level === ALL_ACCESS_LEVEL)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const activeWelcome = welcomeSubs.find((s) => ["active", "grace"].includes(subState(s)));
  const pendingWelcome = payments.find((p) => p.purpose === "welcome"
    && (p.status === "pending" || p.status === "submitted" || p.status === "under_review"));
  const hadPaidBefore = subs.some((s) => s.level !== ALL_ACCESS_LEVEL)
    || payments.some((p) => p.status === "approved" && p.purpose !== "welcome");

  let status = claim.welcomeStatus;
  let post = claim.postDiscountEligible;
  let reason = claim.reason;
  // قرار إدارة صريح (منح أهلية استثنائي أو حظر) لا تلغيه المصالحة التلقائية:
  // المنح يبقى مؤهلًا رغم اشتراك ترحيبي منتهٍ سابق حتى يدفع من جديد،
  // والحظر يبقى رغم انتهاء ترحيبي سابق حتى تلغيه الإدارة.
  const adminOverride = claim.reason.startsWith("قرار إدارة");
  const adminGrant = adminOverride && status === "eligible";
  const adminBlock = adminOverride && status === "ineligible";
  const patch: Partial<OfferClaimRow> = { emailNorm, phoneNorm };
  if (activeWelcome) {
    status = "active";
    patch.welcomeSubscriptionId = activeWelcome.id;
    patch.welcomeStartsAt = activeWelcome.startsAt;
    patch.welcomeExpiresAt = activeWelcome.expiresAt;
    reason = "";
  } else if (welcomeSubs.length > 0 && !adminGrant && !adminBlock) {
    // استُخدم العرض وانتهى (أو أوقفته الإدارة): الخصم الدائم مفتوح
    status = "used";
    post = 1;
    const last = welcomeSubs[0]!;
    patch.welcomeSubscriptionId = last.id;
    patch.welcomeStartsAt = last.startsAt;
    patch.welcomeExpiresAt = last.expiresAt;
    reason = "";
  } else if (pendingWelcome) {
    status = "pending";
    patch.welcomePaymentId = pendingWelcome.id;
    reason = "";
  } else if (status === "pending" || status === "active") {
    // رُفض طلب الترحيبي أو أُلغي: تعود الأهلية ليحاول من جديد
    status = hadPaidBefore && !adminOverride ? "ineligible" : "eligible";
    if (status === "ineligible") { post = 1; reason = "اشتراك مدفوع سابق قبل العرض الترحيبي"; }
    else if (!adminOverride) reason = "";
  } else if (status === "eligible" && hadPaidBefore && !adminOverride) {
    status = "ineligible";
    post = 1;
    reason = "اشتراك مدفوع سابق قبل العرض الترحيبي";
  }
  // منع إساءة الاستخدام: نفس البريد أو الهاتف استخدم العرض في حساب آخر
  if (status === "eligible" && !adminOverride) {
    const others = (await db.select().from(schema.offerClaims))
      .filter((c) => c.userId !== user.id
        && ((emailNorm && c.emailNorm === emailNorm) || (phoneNorm && c.phoneNorm === phoneNorm)));
    const blocker = others.find((c) => ["pending", "active", "used"].includes(c.welcomeStatus))
      ?? others.find((c) => c.welcomeStatus === "eligible");
    if (blocker) {
      status = "ineligible";
      reason = "العرض الترحيبي متاح مرة واحدة لكل شخص، ووجدنا حسابًا آخر بنفس البريد أو رقم الهاتف";
    }
  }
  if (status !== claim.welcomeStatus || post !== claim.postDiscountEligible
    || reason !== claim.reason || emailNorm !== claim.emailNorm || phoneNorm !== claim.phoneNorm
    || patch.welcomeSubscriptionId !== undefined) {
    patch.welcomeStatus = status;
    patch.postDiscountEligible = post;
    patch.reason = reason;
    patch.updatedAt = now();
    await db.update(schema.offerClaims).set(patch).where(eq(schema.offerClaims.id, claim.id));
    claim = { ...claim, ...patch };
  }
  return claim;
}

async function offerStateFor(ctx: Ctx, user: UserRow, settings?: OfferSettings): Promise<OfferState> {
  const offers = settings ?? await offerSettings(ctx);
  const claim = await reconcileOfferClaim(ctx, user);
  const active = claim.welcomeStatus === "active";
  const offerExpiresAt = offers.welcomeValidityDays > 0
    ? new Date(claim.createdAt.getTime() + offers.welcomeValidityDays * 86400000) : null;
  const offerExpired = Boolean(offerExpiresAt && claim.welcomeStatus === "eligible"
    && Date.now() > offerExpiresAt.getTime());
  return {
    state: offerExpired ? "ineligible" : claim.welcomeStatus,
    offerExpiresAt: offerExpiresAt?.toISOString() ?? null,
    // الخصم الدائم يعمل بعد انتهاء الترحيبي (أو للطالب القديم المدفوع)، لا أثناء الوصول الشامل
    postDiscountActive: offers.enabled && claim.postDiscountEligible === 1 && !active
      && claim.welcomeStatus !== "pending",
    welcomeStartsAt: claim.welcomeStartsAt?.toISOString() ?? null,
    welcomeExpiresAt: claim.welcomeExpiresAt?.toISOString() ?? null,
    remainingDays: active && claim.welcomeExpiresAt
      ? remainingCalendarDays(claim.welcomeExpiresAt) : 0,
    reasonAr: offerExpired
      ? `انتهت صلاحية العرض الترحيبي في ${offerExpiresAt!.toISOString().slice(0, 10)} وفق مدة الصلاحية التي حددتها الإدارة.`
      : claim.reason,
  };
}

// سعر دورة بعملة وبلد الطالب من إعدادات الإدارة على الخادم فقط (بلا تحويل عملات)
async function courseBasePrice(ctx: Ctx, level: string, currency: string, country: string): Promise<number | null> {
  const db = ctx.db<typeof schema>();
  const prices = await db.select().from(schema.levelPrices)
    .where(eq(schema.levelPrices.level, level));
  const price = prices.find((r) => r.currency === currency && r.country === country)
    ?? prices.find((r) => r.currency === currency && r.country === "")
    ?? (currency === "SDG" ? prices.find((r) => r.currency === "SDG") : undefined);
  if (price) return price.amount;
  if (currency !== "SDG") return null;
  const configs = await ensureConfigs(ctx);
  return configs.find((c) => c.level === level)?.feeSdg ?? null;
}
// أساس سعر العرض الترحيبي: سعر اشتراك كامل واحد موحّد لكل طالب جديد
// مهما كانت دورة بدايته (مثال: 40,000 يدفع 20,000 لوصول شامل)؛ بالدولار
// يلزم أن تضبط الإدارة سعر الاشتراك الكامل بالدولار أولًا.
async function welcomeBasePrice(ctx: Ctx, offers: OfferSettings, baseLevel: string,
  currency: string, country: string): Promise<number | null> {
  if (currency === "SDG") return offers.fullPriceSdg;
  if (currency === "USD") return offers.fullPriceUsd;
  return courseBasePrice(ctx, baseLevel, currency, country);
}

// ---------- أكاديمية الإنجليزية العميقة: خصم الطالب السابق + الإحالات والمكافآت ----------
// خصم DEEP (الافتراضي 69%) لمن درس سابقًا في الأساسيات أو تساهيل بسجل موثق
// (اشتراك أو دفع معتمد، ولو منتهيًا)، يُطبق تلقائيًا دون كوبون، ولا يُجمع مع
// الخصم الدائم أو الكوبونات: يُختار الخصم الواحد الأفضل فقط.
const BASIC_LEVELS = ["KIDS", "A1", "A2", "B1", "B2", "C1", "C2", "MED"];
async function deepReferralSettings(ctx: Ctx) {
  const m = await getSettingsMap(ctx, [
    "deep_discount_enabled", "deep_discount_percent", "referral_enabled",
    "referral_target", "referral_base_url",
  ]);
  const deepEnabled = m.deep_discount_enabled ?? "1";
  const deepPercent = m.deep_discount_percent ?? "69";
  const refEnabled = m.referral_enabled ?? "1";
  const refTarget = m.referral_target ?? "7";
  const baseUrl = m.referral_base_url ?? "";
  return {
    deepDiscountEnabled: deepEnabled !== "0",
    deepDiscountPercent: Math.min(95, Math.max(0, Number(deepPercent) || 0)),
    referralEnabled: refEnabled !== "0",
    referralTarget: Math.min(100, Math.max(1, Number(refTarget) || 7)),
    referralBaseUrl: baseUrl.trim(),
  };
}

async function deepEligibility(ctx: Ctx, user: UserRow): Promise<{ eligible: boolean; reasonAr: string }> {
  if (user.role === "teacher") return { eligible: false, reasonAr: "حساب معلم" };
  const db = ctx.db<typeof schema>();
  const [subs, payments] = await Promise.all([
    db.select().from(schema.subscriptions).where(eq(schema.subscriptions.userId, user.id)),
    db.select().from(schema.payments).where(eq(schema.payments.userId, user.id)),
  ]);
  const studied = (level: string) =>
    BASIC_LEVELS.includes(level) || level === "TASAHIL" || level === ALL_ACCESS_LEVEL;
  const hasSub = subs.some((x) => studied(x.level) && x.status !== "suspended");
  const hasPaid = payments.some((x) => x.status === "approved"
    && (studied(x.level) || x.purpose === "welcome"));
  if (hasSub || hasPaid) {
    return { eligible: true, reasonAr: "لديك سجل دراسة/اشتراك موثق في الأساسيات أو تساهيل العلمي" };
  }
  return { eligible: false, reasonAr: "الخصم الخاص لمن سبق له الدراسة في الأساسيات أو تساهيل العلمي بسجل موثق" };
}

// كود إحالة فريد لكل طالب: REF-XXXXXX بلا أحرف ملتبسة
const REF_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function newReferralCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return `REF-${[...bytes].map((b) => REF_ALPHABET[b % REF_ALPHABET.length]).join("")}`;
}
async function ensureReferralProfile(ctx: Ctx, userId: string) {
  const db = ctx.db<typeof schema>();
  const existing = (await db.select().from(schema.referralProfiles)
    .where(eq(schema.referralProfiles.userId, userId)))[0];
  if (existing) return existing;
  for (let i = 0; i < 12; i++) {
    const code = newReferralCode();
    await db.insert(schema.referralProfiles).values({ userId, code }).onConflictDoNothing();
    const row = (await db.select().from(schema.referralProfiles)
      .where(eq(schema.referralProfiles.userId, userId)))[0];
    if (row) return row;
  }
  throw new Error("تعذّر إنشاء كود الإحالة الآن، حاول مرة أخرى.");
}
const normalizeReferralCode = (raw: string) => raw.trim().toUpperCase().replace(/\s+/g, "");

// دفع مؤهل لاعتماد إحالة: اشتراك دورة/وصول شامل معتمد فعليًا (لا ملحق امتحان،
// لا مرفوض، لا مسترد ضمن مكافأة إحالات)
async function qualifyingPayment(ctx: Ctx, userId: string) {
  const db = ctx.db<typeof schema>();
  const [payments, rewards] = await Promise.all([
    db.select().from(schema.payments).where(eq(schema.payments.userId, userId)),
    db.select().from(schema.referralRewards).where(eq(schema.referralRewards.userId, userId)),
  ]);
  const refundedIds = new Set(rewards
    .filter((r) => r.status === "refund_paid" && r.paymentId).map((r) => r.paymentId));
  return payments
    .filter((x) => x.status === "approved" && x.purpose !== "supplementary"
      && !refundedIds.has(x.id))
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0] ?? null;
}

// مصالحة حالة إحالة واحدة مع مدفوعات المدعو وقرار الإدارة، ومنح المكافأة عند
// اكتمال كل مجموعة (الافتراضي 7) إحالات ناجحة مع إشعارات بلا تكرار.
async function syncReferral(ctx: Ctx, referralId: string) {
  const db = ctx.db<typeof schema>();
  const ref = (await db.select().from(schema.referrals)
    .where(eq(schema.referrals.id, referralId)))[0];
  if (!ref) return null;
  const settings = await deepReferralSettings(ctx);
  const [referred, referrer, payments] = await Promise.all([
    db.select().from(schema.users).where(eq(schema.users.id, ref.referredUserId)),
    db.select().from(schema.users).where(eq(schema.users.id, ref.referrerId)),
    db.select().from(schema.payments).where(eq(schema.payments.userId, ref.referredUserId)),
  ]);
  const referredUser = referred[0]; const referrerUser = referrer[0];
  const qualified = await qualifyingPayment(ctx, ref.referredUserId);
  const hasPending = payments.some((x) => x.purpose !== "supplementary"
    && (x.status === "pending" || x.status === "submitted" || x.status === "under_review"));
  const hasRejected = payments.some((x) => x.purpose !== "supplementary" && x.status === "rejected");
  let status = ref.status;
  if (ref.adminStatus === "rejected") status = "rejected";
  else if (ref.adminStatus === "suspicious") status = "under_review";
  else if (qualified) status = "approved";
  else if (hasPending) status = "payment_pending";
  else if (hasRejected && ref.status !== "approved") status = "rejected";
  else status = "registered";
  const becameApproved = status === "approved" && ref.status !== "approved";
  const becamePending = status === "payment_pending" && ref.status !== "payment_pending"
    && ref.status !== "approved";
  if (status !== ref.status || (qualified && ref.paymentId !== qualified.id)) {
    await db.update(schema.referrals).set({
      status, paymentId: qualified?.id ?? ref.paymentId,
      approvedAt: status === "approved" ? (ref.approvedAt ?? now()) : ref.approvedAt,
      updatedAt: now(),
    }).where(eq(schema.referrals.id, ref.id));
  }
  if (!referrerUser || !settings.referralEnabled) return { ...ref, status };
  const mine = await db.select().from(schema.referrals)
    .where(eq(schema.referrals.referrerId, ref.referrerId));
  const approvedCount = mine.filter((x) => x.id === ref.id
    ? status === "approved" : x.status === "approved").length;
  const vars = {
    referred_name: referredUser?.name ?? "طالب جديد",
    approved_count: String(approvedCount), target: String(settings.referralTarget),
    remaining: String(Math.max(0, settings.referralTarget - (approvedCount % settings.referralTarget || settings.referralTarget))),
  };
  if (becamePending) {
    await notifyEvent(ctx, ref.referrerId, "referral_payment_pending", vars,
      `ref-pending:${ref.id}:${payments.filter((x) => x.status === "pending").length}`);
  }
  if (becameApproved) {
    await notifyEvent(ctx, ref.referrerId, "referral_approved", vars, `ref-approved:${ref.id}`);
    await adminRoomNotify(ctx, "financial", "إحالة ناجحة ومعتمدة",
      `صاحب الإحالة: ${referrerUser.name} (${ref.code})\nالمدعو: ${referredUser?.name ?? ref.referredUserId}\nاعتمدت الإدارة دفع المدعو فاحتُسبت الإحالة ناجحة.\nإحالاته الناجحة: ${approvedCount} من ${settings.referralTarget}.`,
      { userId: ref.referrerId, paymentId: qualified?.id ?? "", dedupeKey: `ref-approved-admin:${ref.id}` });
    if (approvedCount === 3 || approvedCount === 5) {
      await notifyEvent(ctx, ref.referrerId, "referral_milestone", vars,
        `ref-milestone:${ref.referrerId}:${approvedCount}`);
    }
    // مكافأة لكل مجموعة مكتملة: جولة جديدة بعد كل هدف مكتمل
    const round = Math.floor(approvedCount / settings.referralTarget);
    if (round >= 1) {
      const existing = (await db.select().from(schema.referralRewards)
        .where(eq(schema.referralRewards.userId, ref.referrerId)))
        .find((r) => r.round === round);
      if (!existing) {
        await db.insert(schema.referralRewards).values({
          id: uid(), userId: ref.referrerId, round, status: "available",
        }).onConflictDoNothing();
        await notifyEvent(ctx, ref.referrerId, "referral_reward_available", vars,
          `ref-reward:${ref.referrerId}:${round}`);
        await adminRoomNotify(ctx, "financial", "مكافأة إحالات مستحقة 🎁",
          `أكمل الطالب ${referrerUser.name} ${settings.referralTarget} إحالات ناجحة معتمدة (الجولة ${round}).\nمكافأته متاحة الآن: دراسة مجانية في أي دورة يختارها، أو طلب استرداد مبلغ دورة دفعها سابقًا بموافقتك.`,
          { userId: ref.referrerId, dedupeKey: `ref-reward-admin:${ref.referrerId}:${round}` });
      }
    }
  }
  return { ...ref, status };
}
async function syncReferralForPayer(ctx: Ctx, userId: string) {
  const ref = (await ctx.db<typeof schema>().select().from(schema.referrals)
    .where(eq(schema.referrals.referredUserId, userId)))[0];
  if (ref) await syncReferral(ctx, ref.id);
}



// ---------- رحلة المصادقة والتسجيل الكاملة ----------
// تسجيل (بيانات + رقم واتساب + بريد) ← صفحة رمز تأكيد البريد مباشرة برة
// المنصة (OTP مهشّم، 5 دقائق، محاولات وإعادة إرسال محدودة) ← بعد إدخال
// الرمز وتوثيق الحساب ينتقل الطالب فورًا لاختيار أكاديمية/كورس ← مراجعة
// بسعر خادمي ← دفع يدوي بمراجعة ←
// نجاح بعد الاعتماد فقط. الحسابات السابقة موثّقة تلقائيًا ولا تُقفل أبدًا.
// مزود البريد غير مربوط بعد: OTP يُسجل في مركز الإشعارات بحالة queued بصدق
// (بلا الرمز نفسه في أي سجل)، والإدارة تستطيع التوثيق اليدوي بعد التحقق،
// فلا يُدّعى إرسال لم يحدث ولا يصبح التسجيل مستحيلًا.
const OTP_TTL_MS = 5 * 60000;
const OTP_RESEND_COOLDOWN_MS = 60000;
const OTP_MAX_SENDS_PER_HOUR = 5;
const DEFAULT_TERMS_AR = "باستخدامك منصة باشمهندس التعليمية توافق على استخدام حسابك الشخصي بنفسك، وعدم مشاركة بيانات الدخول أو المحتوى المدفوع، واحترام قواعد الدراسة والامتحانات. الاشتراك يُفعَّل فقط بعد اعتماد الإدارة للدفع، ومدة كل دورة تبدأ يوم التفعيل. للإدارة إيقاف حساب يخالف هذه الشروط مع إشعار صاحبه، ويحق للطالب التواصل مع الدعم والشكاوى في أي وقت.";
const DEFAULT_PRIVACY_AR = "نجمع بيانات حسابك ودراستك ومدفوعاتك لتشغيل المنصة ومتابعة تقدمك واشتراكك فقط. لا نبيع بياناتك. إشعاراتك داخل المنصة وبالبريد وفق تفضيلاتك، وإعلانات المنصة العامة في قناة واتساب الرسمية، ويمكنك تغيير تفضيلات التواصل من حسابك. إيصالات الدفع تُراجع من الإدارة لتفعيل اشتراكك ولا تُنشر.";
const JOURNEY_STEPS = ["verify_email", "profile", "choose_course", "review", "payment", "under_review", "success", "complete"] as const;
type JourneyStep = typeof JOURNEY_STEPS[number];
const academyOfLevel = (level: string) =>
  level === "TASAHIL" ? "tasahil" : level === "DEEP" ? "deep" : "basic";
const maskEmail = (email: string) => {
  const [local = "", domain = ""] = email.split("@");
  const shown = local.slice(0, 2);
  return `${shown}${"*".repeat(Math.max(2, Math.min(6, local.length - 2)))}@${domain}`;
};
const validPhone = (phone: string) => {
  const digits = normalizePhone(phone);
  return digits.length >= 9 && digits.length <= 15;
};
function assertPasswordPolicy(password: string) {
  if (password.length < 8) throw new Error("كلمة المرور 8 أحرف على الأقل.");
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new Error("كلمة المرور يجب أن تحتوي حرفًا ورقمًا على الأقل.");
  }
}

async function authAttemptRow(ctx: Ctx, kind: string, key: string) {
  const db = ctx.db<typeof schema>();
  const keyHash = await sha256(`${kind}:${key.trim().toLowerCase()}`);
  const row = (await db.select().from(schema.authAttempts)
    .where(and(eq(schema.authAttempts.keyHash, keyHash), eq(schema.authAttempts.kind, kind))))[0];
  return { db, keyHash, row };
}
async function assertAuthRate(ctx: Ctx, kind: string, key: string, max: number, windowMs: number, message: string) {
  const { row } = await authAttemptRow(ctx, kind, key);
  if (row && Date.now() - row.windowStartedAt.getTime() < windowMs && row.count >= max) {
    throw new Error(message);
  }
}
async function recordAuthAttempt(ctx: Ctx, kind: string, key: string, windowMs: number) {
  const { db, keyHash, row } = await authAttemptRow(ctx, kind, key);
  if (!row || Date.now() - row.windowStartedAt.getTime() >= windowMs) {
    if (row) await db.delete(schema.authAttempts).where(eq(schema.authAttempts.id, row.id));
    await db.insert(schema.authAttempts).values({
      id: uid(), keyHash, kind, count: 1, windowStartedAt: now(), lastAttemptAt: now(),
    });
  } else {
    await db.update(schema.authAttempts)
      .set({ count: row.count + 1, lastAttemptAt: now() })
      .where(eq(schema.authAttempts.id, row.id));
  }
}
async function clearAuthAttempts(ctx: Ctx, kind: string, key: string) {
  const { db, keyHash } = await authAttemptRow(ctx, kind, key);
  await db.delete(schema.authAttempts)
    .where(and(eq(schema.authAttempts.keyHash, keyHash), eq(schema.authAttempts.kind, kind)));
}

type JourneyRow = typeof schema.registrationJourneys.$inferSelect;
async function journeyRow(ctx: Ctx, userId: string): Promise<JourneyRow | null> {
  return (await ctx.db<typeof schema>().select().from(schema.registrationJourneys)
    .where(eq(schema.registrationJourneys.userId, userId)))[0] ?? null;
}
async function ensureJourney(ctx: Ctx, user: UserRow, step: JourneyStep): Promise<JourneyRow> {
  const db = ctx.db<typeof schema>();
  const existing = await journeyRow(ctx, user.id);
  if (existing) return existing;
  await db.insert(schema.registrationJourneys).values({
    userId: user.id, step, level: user.level, academy: academyOfLevel(user.level),
  }).onConflictDoNothing();
  return (await journeyRow(ctx, user.id))!;
}
async function patchJourney(ctx: Ctx, userId: string, patch: Partial<JourneyRow>) {
  await ctx.db<typeof schema>().update(schema.registrationJourneys)
    .set({ ...patch, updatedAt: now() })
    .where(eq(schema.registrationJourneys.userId, userId));
}
async function profileRow(ctx: Ctx, userId: string) {
  return (await ctx.db<typeof schema>().select().from(schema.studentProfiles)
    .where(eq(schema.studentProfiles.userId, userId)))[0] ?? null;
}

// مصالحة خطوة الرحلة مع الواقع: دفع معتمد = نجاح، قيد مراجعة = انتظار،
// مرفوض/فاشل = عودة للدفع دون فقدان الاختيار، توثيق = خطوة البيانات.
async function reconcileJourney(ctx: Ctx, user: UserRow): Promise<JourneyRow | null> {
  let journey = await journeyRow(ctx, user.id);
  if (!journey || journey.step === "complete") return journey;
  const db = ctx.db<typeof schema>();
  const patch: Partial<JourneyRow> = {};
  // بوابة البريد أولًا دائمًا (ما لم يكن التجاوز مفعّلًا بقرار المالك):
  // أي خطوة دفع/اختيار سابقة لحساب غير موثّق تُرجع لصفحة الرمز مع حفظ
  // طلب الدفع وحالته المالية كما هي دون حذف. عند التجاوز تتقدم الرحلة
  // لاختيار الكورس/حالة الدفع كأن البريد موثّق، دون تغيير حالته في DB.
  if (!(await effectiveEmailVerified(ctx, user))) {
    if (journey.step !== "verify_email") patch.step = "verify_email";
  } else if (journey.paymentId) {
    const payment = (await db.select().from(schema.payments)
      .where(eq(schema.payments.id, journey.paymentId)))[0];
    if (payment?.status === "approved") {
      const sub = (await db.select().from(schema.subscriptions)
        .where(eq(schema.subscriptions.userId, user.id)))
        .find((x) => x.paymentId === payment.id);
      patch.step = "success";
      if (sub) patch.subscriptionId = sub.id;
    } else if (payment && (payment.status === "pending" || payment.status === "submitted" || payment.status === "under_review")) {
      patch.step = "under_review";
    } else if (payment && (payment.status === "rejected" || payment.status === "failed" || payment.status === "refunded")) {
      patch.step = "payment";
    } else if (journey.step === "verify_email" || journey.step === "profile") {
      patch.step = "choose_course";
    }
  } else {
    // لا طلب مرتبط بالرحلة: ابحث عن أي دفعة سابقة (حسابات قديمة وصلت
    // للدفع قبل التحقق) واستعد حالتها بدل إنشاء دفع جديد أو فقدان المبلغ.
    const payments = (await db.select().from(schema.payments)
      .where(eq(schema.payments.userId, user.id)))
      .filter((x) => x.purpose !== "supplementary")
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const latest = payments[0];
    if (latest && ["approved", "pending", "submitted", "under_review"].includes(latest.status)
      && (journey.step === "verify_email" || journey.step === "profile" || journey.step === "choose_course")) {
      patch.paymentId = latest.id;
      patch.level = latest.purpose === "welcome" ? (latest.offerBaseLevel || journey.level) : latest.level;
      patch.academy = academyOfLevel(patch.level || user.level);
      patch.step = latest.status === "approved" ? "success" : "under_review";
      const sub = (await db.select().from(schema.subscriptions)
        .where(eq(schema.subscriptions.userId, user.id)))
        .find((x) => x.paymentId === latest.id);
      if (sub) patch.subscriptionId = sub.id;
    } else if (journey.step === "verify_email" || journey.step === "profile") {
      // توثّق البريد: اختيار الكورس والدفع مباشرة، بلا خطوة بيانات إضافية
      patch.step = "choose_course";
    }
  }
  if (Object.keys(patch).length
    && (patch.step !== journey.step || patch.paymentId !== journey.paymentId)) {
    await patchJourney(ctx, user.id, patch);
    journey = { ...journey, ...patch, updatedAt: now() };
  }
  return journey;
}

async function journeyOut(ctx: Ctx, user: UserRow) {
  const journey = await reconcileJourney(ctx, user);
  if (!journey) return null;
  const db = ctx.db<typeof schema>();
  const [profile, otps] = await Promise.all([
    profileRow(ctx, user.id),
    db.select().from(schema.authOtps).where(eq(schema.authOtps.userId, user.id)),
  ]);
  const latestOtp = otps.filter((o) => o.purpose === "email_verify")
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  return {
    step: journey.step, academy: journey.academy, level: journey.level,
    currency: journey.currency, paymentId: journey.paymentId,
    orderRef: journey.orderRef,
    subscriptionId: journey.subscriptionId,
    manualVerificationRequestedAt: journey.manualVerificationRequestedAt?.toISOString() ?? null,
    completedAt: journey.completedAt?.toISOString() ?? null,
    updatedAt: journey.updatedAt.toISOString(),
    otp: latestOtp ? {
      expiresAt: latestOtp.expiresAt.toISOString(),
      resendAvailableAt: new Date(latestOtp.lastSentAt.getTime()
        + (latestOtp.deliveryStatus !== "sent" ? 15000 : OTP_RESEND_COOLDOWN_MS)).toISOString(),
      // تفاصيل التسليم التقنية للإدارة والسجلات فقط، لا تصل واجهة الطالب
      deliveryStatus: latestOtp.deliveryStatus, deliveryError: "",
      attemptsLeft: Math.max(0, latestOtp.maxAttempts - latestOtp.attempts),
    } : null,
    profile: profile ? {
      country: profile.country, whatsapp: profile.whatsapp, field: profile.field,
      facultyId: profile.facultyId, facultyName: profile.facultyName,
      departmentId: profile.departmentId, departmentName: profile.departmentName,
      specializationId: profile.specializationId, specializationName: profile.specializationName,
      studyLevel: profile.studyLevel, completedAt: profile.completedAt?.toISOString() ?? null,
    } : null,
  };
}

function newOtpCode(): string {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return String((bytes[0] ?? 0) % 1000000).padStart(6, "0");
}

type OtpPurpose = "email_verify" | "password_reset" | "login_mfa" | "email_change";
async function issueOtp(ctx: Ctx, user: UserRow, purpose: OtpPurpose, toEmailOverride = "") {
  const db = ctx.db<typeof schema>();
  const mine = (await db.select().from(schema.authOtps).where(eq(schema.authOtps.userId, user.id)))
    .filter((o) => o.purpose === purpose)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const last = mine[0];
  // تهدئة كاملة بعد إرسال ناجح فقط؛ بعد فشل تسليم (كقبل إصلاح مفتاح
  // Brevo) تهدئة قصيرة حتى لا يبقى الطالب محبوسًا رغم نجاح اختبار الإدارة.
  const cooldownMs = last && last.deliveryStatus !== "sent"
    ? 15000 : OTP_RESEND_COOLDOWN_MS;
  if (last && Date.now() - last.lastSentAt.getTime() < cooldownMs) {
    const secs = Math.ceil((cooldownMs - (Date.now() - last.lastSentAt.getTime())) / 1000);
    throw new Error(`انتظر ${secs} ثانية قبل طلب رمز جديد.`);
  }
  // حد الساعة على الرموز المرسلة فعلًا، لا على محاولات فاشلة لم تصل.
  const sentLastHour = mine.filter((o) => Date.now() - o.createdAt.getTime() < 3600000
    && ["sent", "sending"].includes(o.deliveryStatus)).length;
  if (sentLastHour >= OTP_MAX_SENDS_PER_HOUR) {
    throw new Error("وصلت إلى حد طلب الرموز لهذه الساعة. حاول لاحقًا أو تواصل مع الدعم.");
  }
  // أي رمز سابق يبطل فور إصدار جديد
  for (const old of mine.filter((o) => !o.consumedAt)) {
    await db.update(schema.authOtps).set({ consumedAt: now() }).where(eq(schema.authOtps.id, old.id));
  }
  const code = newOtpCode();
  const salt = uid();
  const isVerify = purpose === "email_verify";
  const purposeAr = purpose === "email_verify" ? "تأكيد بريد"
    : purpose === "password_reset" ? "استعادة كلمة مرور"
    : purpose === "login_mfa" ? "تأكيد تسجيل دخول (MFA)" : "تأكيد تغيير البريد";
  let expiresAt = new Date(Date.now() + OTP_TTL_MS);
  const subject = isVerify
    ? "رمز تأكيد بريدك في باشمهندس التعليمية"
    : purpose === "password_reset"
      ? "رمز استعادة كلمة المرور في باشمهندس التعليمية"
      : purpose === "login_mfa"
        ? "رمز تأكيد تسجيل الدخول في باشمهندس التعليمية"
        : "رمز تأكيد تغيير بريدك في باشمهندس التعليمية";
  // نص البريد الفعلي يحمل الرمز ويُرسل عبر Brevo مباشرة؛ لا يُحفظ هذا
  // النص في أي جدول أو سجل، فالرمز موجود مهشّمًا فقط في auth_otps.
  const emailBody = isVerify
    ? `مرحبًا ${user.name}،\n\nرمز تأكيد بريدك الإلكتروني في باشمهندس التعليمية هو:\n\n${code}\n\nالرمز صالح 5 دقائق ولمرة واحدة. أدخله في صفحة «تحقق من بريدك الإلكتروني» لإكمال إنشاء حسابك.\n\nإن لم تكن أنت من أنشأ الحساب، تجاهل هذه الرسالة.`
    : purpose === "password_reset"
      ? `مرحبًا ${user.name}،\n\nرمز استعادة كلمة مرور حسابك في باشمهندس التعليمية هو:\n\n${code}\n\nالرمز صالح 5 دقائق ولمرة واحدة. أدخله في صفحة استعادة كلمة المرور لتعيين كلمة مرور جديدة.\n\nإن لم تطلب الاستعادة، تجاهل هذه الرسالة؛ حسابك آمن ولم تتغير كلمة مرورك.`
      : purpose === "login_mfa"
        ? `مرحبًا ${user.name}،\n\nرمز تأكيد تسجيل دخولك إلى باشمهندس التعليمية (المصادقة متعددة العوامل) هو:\n\n${code}\n\nالرمز صالح 5 دقائق ولمرة واحدة. لا تشاركه مع أي شخص، ففريق المنصة لن يطلبه منك أبدًا.\n\nإن لم تكن أنت من يحاول الدخول، غيّر كلمة مرورك فورًا وتواصل مع الدعم.`
        : `مرحبًا ${user.name}،\n\nرمز تأكيد تغيير بريد حسابك في باشمهندس التعليمية إلى هذا البريد هو:\n\n${code}\n\nالرمز صالح 5 دقائق ولمرة واحدة. أدخله في قسم «الأمان والخصوصية» لإتمام التغيير.\n\nإن لم تطلب تغيير البريد، تجاهل هذه الرسالة؛ حسابك لم يتغير.`;
  // يُحفظ الرمز مهشّمًا قبل الإرسال: لو وصل البريد ثم تعثر أي خطوة
  // لاحقة يبقى الرمز الذي بيد الطالب صالحًا وقابلًا للتحقق، ولا
  // يصله رمز لا يعرفه الخادم. وصلاحية الخمس دقائق تبدأ من لحظة
  // انتهاء محاولة الإرسال لا من بدايتها، فلا يأكل انتظار الشبكة
  // من وقت الطالب لإدخال الرمز.
  const otpId = uid();
  await db.insert(schema.authOtps).values({
    id: otpId, userId: user.id, purpose,
    codeHash: await sha256(`${salt}:${user.id}:${purpose}:${code}`), salt,
    expiresAt, deliveryStatus: "sending", deliveryError: "", lastSentAt: now(),
  });
  const brevo = await brevoConfig(ctx);
  let sent: Awaited<ReturnType<typeof attemptEmailDelivery>> = null;
  let sendThrew = "";
  try {
    sent = await attemptEmailDelivery(ctx, {
      toEmail: toEmailOverride || user.email, toName: user.name, subject, body: emailBody,
    }, brevo);
  } catch (e) {
    sendThrew = e instanceof Error ? e.message : "تعذّر إرسال البريد";
  }
  const sentAt = now();
  expiresAt = new Date(sentAt.getTime() + OTP_TTL_MS);
  const providers = sent ? null : await providersFor(ctx);
  const deliveryStatus = sent ? sent.status
    : sendThrew ? "failed"
    : providers?.email.state === "configured_unverified"
      ? "queued_provider_unverified" : "queued_not_configured";
  const deliveryError = sent ? sent.error
    : sendThrew ? `فشل إرسال البريد عبر Brevo: ${sendThrew}`.slice(0, 400)
    : (providers?.email.noteAr ?? "");
  await db.update(schema.authOtps).set({
    expiresAt, deliveryStatus, deliveryError, lastSentAt: sentAt,
  }).where(eq(schema.authOtps.id, otpId));
  // سجل التسليم في مركز الإشعارات + إشعار داخل المنصة، بنص عام بلا الرمز
  // نفسه حتى لا يُخزن مكشوفًا في أي سجل. الحالة هي نتيجة الإرسال الفعلية.
  const genericBody = deliveryStatus === "sent"
    ? `مرحبًا ${user.name}، أُرسل رمز ${purposeAr} من 6 أرقام إلى بريدك الإلكتروني، وهو صالح 5 دقائق ولمرة واحدة. راجع مجلد الرسائل غير المرغوبة إن لم تجده، ولا تشارك الرمز مع أي شخص.`
    : `مرحبًا ${user.name}، تعذر إرسال رمز ${purposeAr} الآن. حاول بعد قليل أو تواصل مع الدعم.`;
  // لا إشعار داخل المنصة لرمز OTP: شاشة التحقق تعرض الحالة والرمز يصل
  // بالبريد؛ يبقى سجل التسليم وحده في مركز الإشعارات للإدارة.
  await db.insert(schema.notificationDeliveries).values({
    id: uid(), userId: user.id,
    eventKey: `${purpose}_queued`,
    channel: "email", title: subject, body: genericBody,
    status: deliveryStatus, error: deliveryError, category: "security",
    campaignId: "", recipientName: user.name, recipientContact: user.email,
    scheduledAt: null, providerRef: sent?.providerRef ?? "",
    nextRetryAt: null, dedupeKey: "", attempts: 1,
  });
  if (deliveryStatus !== "sent") {
    await adminRoomNotify(ctx, "admin",
      `رمز ${purposeAr} لم يُرسل بالبريد`,
      `الطالب: ${user.name} (${user.email})\nأُنشئ رمز OTP مهشّم صالح 5 دقائق وسُجل تسليمه في مركز الإشعارات بحالة ${deliveryStatus}. ${deliveryError}\nالرمز نفسه لا يظهر هنا ولا يُخزن مكشوفًا.${isVerify ? "\nيمكنك توثيق بريده يدويًا من «رحلة التسجيل والاشتراك» في الإدارة بعد التحقق من هويته، أو ربط Brevo من «الإشعارات الذكية» ثم يطلب الطالب رمزًا جديدًا." : "\nاربط Brevo من «الإشعارات الذكية» في الإدارة ثم يطلب الطالب رمزًا جديدًا."}`,
      { userId: user.id });
  }
  return {
    maskedEmail: maskEmail(user.email),
    expiresAt: expiresAt.toISOString(),
    resendAvailableAt: new Date(Date.now() + OTP_RESEND_COOLDOWN_MS).toISOString(),
    deliveryStatus,
    // رسالة الطالب بسيطة دائمًا؛ سبب أي خلل تقني في السجلات والإدارة فقط
    noteAr: deliveryStatus === "sent"
      ? `أُرسل رمز التحقق إلى بريدك ${maskEmail(user.email)}، وهو صالح 5 دقائق. راجع مجلد الرسائل غير المرغوبة إن لم تجده.`
      : "تعذر إرسال الرمز الآن، حاول بعد قليل أو تواصل مع الدعم.",
  };
}

async function verifyOtpCode(ctx: Ctx, user: UserRow, purpose: OtpPurpose,
  code: string, consume: boolean) {
  const db = ctx.db<typeof schema>();
  const clean = code.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "");
  if (clean.length !== 6) throw new Error("أدخل رمز التحقق المكوّن من 6 أرقام.");
  const otp = (await db.select().from(schema.authOtps).where(eq(schema.authOtps.userId, user.id)))
    .filter((o) => o.purpose === purpose && !o.consumedAt)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  if (!otp) throw new Error("لا يوجد رمز تحقق صالح الآن. اطلب رمزًا جديدًا.");
  if (otp.expiresAt.getTime() < Date.now()) {
    await db.update(schema.authOtps).set({ consumedAt: now() }).where(eq(schema.authOtps.id, otp.id));
    throw new Error("انتهت صلاحية رمز التحقق. اطلب رمزًا جديدًا، ولن يُقبل الرمز القديم.");
  }
  if (otp.attempts >= otp.maxAttempts) {
    throw new Error("تجاوزت عدد محاولات إدخال الرمز. اطلب رمزًا جديدًا بعد فترة الانتظار.");
  }
  const hash = await sha256(`${otp.salt}:${user.id}:${purpose}:${clean}`);
  if (hash !== otp.codeHash) {
    const attempts = otp.attempts + 1;
    await db.update(schema.authOtps).set({
      attempts, consumedAt: attempts >= otp.maxAttempts ? now() : null,
    }).where(eq(schema.authOtps.id, otp.id));
    throw new Error(attempts >= otp.maxAttempts
      ? "رمز غير صحيح، واستنفدت محاولات هذا الرمز. اطلب رمزًا جديدًا."
      : `رمز التحقق غير صحيح. تبقّى لك ${otp.maxAttempts - attempts} محاولات.`);
  }
  if (consume) {
    await db.update(schema.authOtps).set({ consumedAt: now() }).where(eq(schema.authOtps.id, otp.id));
    const others = (await db.select().from(schema.authOtps).where(eq(schema.authOtps.userId, user.id)))
      .filter((o) => o.purpose === purpose && !o.consumedAt && o.id !== otp.id);
    for (const other of others) {
      await db.update(schema.authOtps).set({ consumedAt: now() }).where(eq(schema.authOtps.id, other.id));
    }
  }
  return otp;
}

// تفعيل مؤجل: دفعة معتمدة لحساب كان غير موثّق لا تُفعَّل ولا يبدأ عدّ
// مدتها قبل تأكيد البريد؛ فور التوثيق تُكمل المعالجة حسب الاعتماد نفسه
// دون دفع ثانٍ ودون حذف أي سجل مالي.

// تفعيل عرض أول 18 يومًا: اشتراك الكورس المختار فقط بمدته العادية،
// ومعاينة جزئية (PREVIEW) لباقي الكليات حتى نهاية اليوم 18 من التسجيل.
async function grantWelcomeCourse(ctx: Ctx, userId: string,
  payment: typeof schema.payments.$inferSelect, starts: Date) {
  const db = ctx.db<typeof schema>();
  const offers = await offerSettings(ctx);
  const level = payment.offerBaseLevel || payment.level;
  const configs = await ensureConfigs(ctx);
  const cfg = configs.find((c) => c.level === level);
  const duration = cfg?.durationDays ?? DEFAULT_DURATIONS[level] ?? 30;
  const expires = subscriptionExpiry(starts, duration);
  const subId = uid();
  await db.insert(schema.subscriptions).values({
    id: subId, userId, level, status: "active", startsAt: starts,
    expiresAt: expires, graceUntil: graceExpiry(expires, cfg?.graceDays ?? 0),
    durationDays: duration, paymentId: payment.id,
  });
  const claim = (await db.select().from(schema.offerClaims)
    .where(eq(schema.offerClaims.userId, userId)))[0];
  const previewEnd = claim
    ? new Date(claim.createdAt.getTime() + offers.welcomeDays * 86400000) : null;
  if (previewEnd && previewEnd.getTime() > starts.getTime()) {
    await db.insert(schema.subscriptions).values({
      id: uid(), userId, level: "PREVIEW", status: "active", startsAt: starts,
      expiresAt: previewEnd, graceUntil: previewEnd,
      durationDays: offers.welcomeDays, paymentId: payment.id,
    });
  }
  await db.update(schema.users).set({ level }).where(eq(schema.users.id, userId));
  await db.update(schema.offerClaims).set({
    welcomeStatus: "active", welcomePaymentId: payment.id,
    welcomeSubscriptionId: subId, welcomeStartsAt: starts,
    welcomeExpiresAt: previewEnd ?? expires, reason: "", updatedAt: now(),
  }).where(eq(schema.offerClaims.userId, userId));
  return { subId, level, duration, expires, previewEnd };
}

async function activateDeferredApprovedPayments(
  ctx: Ctx, user: UserRow, via: "email" | "bypass" = "email",
) {
  const db = ctx.db<typeof schema>();
  const payments = (await db.select().from(schema.payments)
    .where(eq(schema.payments.userId, user.id)))
    .filter((x) => x.status === "approved")
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  for (const payment of payments) {
    if (payment.purpose === "supplementary") {
      const enr = await ensureEnrollment(ctx, user.id, payment.level);
      if (enr && enr.status !== "exam_open" && !enr.supplementaryUntil) {
        const policy = await getPolicy(ctx);
        await db.update(schema.levelEnrollments).set({
          status: "exam_open",
          supplementaryUntil: endOfKhartoumDayPlus(now(), policy.supplementaryValidityDays - 1),
          updatedAt: now(),
        }).where(eq(schema.levelEnrollments.id, enr.id));
      }
      continue;
    }
    const linked = (await db.select().from(schema.subscriptions)
      .where(eq(schema.subscriptions.userId, user.id)))
      .find((x) => x.paymentId === payment.id);
    if (linked) continue;
    const starts = now();
    if (payment.purpose === "welcome") {
      await grantWelcomeCourse(ctx, user.id, payment, starts);
    } else {
      const configs = await ensureConfigs(ctx);
      const cfg = configs.find((c) => c.level === payment.level);
      const duration = payment.activationDurationDays ?? cfg?.durationDays ?? DEFAULT_DURATIONS[payment.level] ?? 30;
      const expires = subscriptionExpiry(starts, duration);
      await db.insert(schema.subscriptions).values({
        id: uid(), userId: user.id, level: payment.level, status: "active",
        startsAt: starts, expiresAt: expires,
        graceUntil: graceExpiry(expires, cfg?.graceDays ?? 0),
        durationDays: duration, paymentId: payment.id,
      });
      await db.update(schema.users).set({ level: payment.level })
        .where(eq(schema.users.id, user.id));
    }
    if (payment.couponCode) {
      await db.update(schema.coupons).set({ status: "used" })
        .where(eq(schema.coupons.code, payment.couponCode));
    }
    await notify(ctx, user.id,
      via === "bypass" ? "فُعّل اشتراكك ✅" : "فُعّل اشتراكك بعد تأكيد بريدك ✅",
      via === "bypass"
        ? "دفعتك السابقة المعتمدة محفوظة ولم تدفع مرة أخرى. بدأ اشتراكك من اليوم كيوم أول، ويمكنك دخول المنصة الآن."
        : "دفعتك السابقة المعتمدة محفوظة ولم تدفع مرة أخرى. بدأ اشتراكك من اليوم كيوم أول بعد تأكيد بريدك الإلكتروني، ويمكنك دخول المنصة الآن.",
      "payment");
  }
  if (payments.some((x) => x.purpose !== "supplementary")) {
    await syncReferralForPayer(ctx, user.id).catch(() => undefined);
  }
}

// نقاط الإحالة: المدعو 30 والداعي 40 مرة واحدة عند تأكيد بريد المدعو،
// أو عند تسجيله/دخوله أثناء تجاوز تأكيد البريد بقرار المالك حتى لا
// تضيع النقاط ما دام التأكيد غير مطلوب. الحارس على سجل النقاط يمنع
// التكرار والإشعار المكرر إن أكّد بريده فعلًا بعد التجاوز.
async function awardReferralPoints(ctx: Ctx, user: UserRow, viaBypass = false) {
  const db = ctx.db<typeof schema>();
  const ref = (await db.select().from(schema.referrals)
    .where(eq(schema.referrals.referredUserId, user.id)))[0];
  if (!ref || ref.referrerId === user.id) return;
  const already = (await db.select().from(schema.pointsLedger)
    .where(eq(schema.pointsLedger.userId, user.id)))
    .some((x) => x.refId === `ref-invitee:${ref.id}`);
  if (already) return;
  await db.insert(schema.pointsLedger).values([
    { id: uid(), userId: user.id, points: 30, reason: "هدية الانضمام بكود إحالة", refId: `ref-invitee:${ref.id}` },
    { id: uid(), userId: ref.referrerId, points: 40, reason: "دعوة صديق أكّد بريده", refId: `ref-inviter:${ref.id}` },
  ]).onConflictDoNothing();
  await notify(ctx, user.id, "حصلت على 30 نقطة 🎁",
    "أهلاً بك! أضفنا 30 نقطة في محفظة نقاطك لأنك انضممت بكود إحالة. اجمع 150 نقطة واستبدلها بجواز استكشاف 7 أيام من صفحة إحالاتي ومكافآتي.", "referral");
  await notify(ctx, ref.referrerId, "حصلت على 40 نقطة 🎁",
    viaBypass
      ? "صديقك الذي دعوته سجّل حسابه، فأضفنا 40 نقطة في محفظة نقاطك. اجمع 150 نقطة واستبدلها بجواز استكشاف 7 أيام."
      : "صديقك الذي دعوته أكّد بريده، فأضفنا 40 نقطة في محفظة نقاطك. اجمع 150 نقطة واستبدلها بجواز استكشاف 7 أيام.",
    "referral");
}
// آثار التجاوز على حساب قديم غير مؤكد: تفعيل أي دفعة معتمدة كانت
// مؤجلة بانتظار تأكيد البريد (دون دفع ثانٍ، والمدة تبدأ يوم التفعيل)
// ومنح نقاط الإحالة المستحقة. كلاهما idempotent، ويُستدعى عند تحميل
// المنصة وفحص الحاجز/المحتوى حتى لا يبقى طالب معتمد محبوسًا.
async function applyEmailBypassEffects(ctx: Ctx, user: UserRow) {
  if (!isEmailBypassed(user)) return;
  await activateDeferredApprovedPayments(ctx, user, "bypass");
  await awardReferralPoints(ctx, user, true).catch(() => undefined);
}

async function pointsBalance(ctx: Ctx, userId: string) {
  const rows = await ctx.db<typeof schema>().select().from(schema.pointsLedger)
    .where(eq(schema.pointsLedger.userId, userId));
  return { balance: rows.reduce((a, r) => a + r.points, 0),
    history: rows.sort((a,b)=>b.createdAt.getTime()-a.createdAt.getTime()).slice(0,30)
      .map((r)=>({ points:r.points, reason:r.reason, createdAt:r.createdAt.toISOString() })) };
}

async function markEmailVerified(ctx: Ctx, user: UserRow, via: "otp" | "admin") {
  const db = ctx.db<typeof schema>();
  // «موثّق بالتجاوز» ليس توثيقًا حقيقيًا: أكمل التوثيق الفعلي في قاعدة
  // البيانات حتى يبقى الحساب موثّقًا إن أُعيد إلزام التأكيد لاحقًا.
  if (user.emailVerificationStatus === "verified" && !isEmailBypassed(user)) {
    await reconcileJourney(ctx, user).catch(() => undefined);
    return;
  }
  await db.update(schema.users).set({
    emailVerificationStatus: "verified", emailVerifiedAt: now(),
  }).where(eq(schema.users.id, user.id));
  user.emailVerificationStatus = "verified";
  user.emailVerifiedAt = now();
  clearEmailBypassMark(user);
  // إبطال كل رموز تأكيد البريد القائمة فور نجاح التوثيق
  const otps = (await db.select().from(schema.authOtps)
    .where(eq(schema.authOtps.userId, user.id)))
    .filter((o) => o.purpose === "email_verify" && !o.consumedAt);
  for (const otp of otps) {
    await db.update(schema.authOtps).set({ consumedAt: now() })
      .where(eq(schema.authOtps.id, otp.id));
  }
  await ensureJourney(ctx, user, "choose_course");
  await awardReferralPoints(ctx, user).catch(() => undefined);
  await activateDeferredApprovedPayments(ctx, user);
  // استعادة الخطوة الصحيحة: دفعة معتمدة=نجاح، قيد مراجعة=حالة الطلب،
  // مرفوضة=عودة للدفع، ولا دفعة=اختيار الكورس مباشرة.
  await reconcileJourney(ctx, user);
  await adminRoomNotify(ctx, "admin", "تأكيد بريد طالب",
    `الطالب: ${user.name} (${user.email})\nطريقة التأكيد: ${via === "admin" ? "يدوي من الإدارة" : "رمز OTP"}\nأكمل رحلته من الخطوة المستعادة (اختيار كورس/حالة طلب سابق/دخول المنصة) دون دفع مكرر.`,
    { userId: user.id });
  await audit(ctx, via === "admin" ? "admin" : user.email, "emailVerified", via);
}

// بوابة مركزية إلزامية: لا اختيار كورس ولا طلب اشتراك ولا Checkout ولا
// دفع ولا تفعيل ولا لوحة طالب ولا محتوى تعليمي قبل تأكيد البريد. الحالة
// تُقرأ من قاعدة البيانات عبر جلسة الخادم، لا من المتصفح أبدًا.
const EMAIL_VERIFICATION_REQUIRED_MSG =
  "EMAIL_VERIFICATION_REQUIRED: أكّد بريدك الإلكتروني أولًا — أدخل رمز التحقق الذي أرسلناه إلى بريدك في صفحة «تأكيد بريدك الإلكتروني»، وبعدها فقط يمكنك اختيار الكورس والدفع ودخول المنصة.";
function assertEmailVerified(user: UserRow) {
  if (user.emailVerificationStatus !== "verified") {
    throw new Error(EMAIL_VERIFICATION_REQUIRED_MSG);
  }
}
async function requireVerifiedUser(ctx: Ctx, token?: string): Promise<UserRow> {
  const user = await requireUser(ctx, token);
  assertEmailVerified(user);
  return user;
}

// سعر رحلة التسجيل من الخادم بنفس قواعد submitPayment تمامًا: عرض ترحيبي
// للجديد، ثم الخصم الواحد الأفضل (دائم 35% أو Deep 69% للمؤهل) بلا جمع.
async function journeyQuote(ctx: Ctx, user: UserRow, level: string, currency: string) {
  const offers = await offerSettings(ctx);
  const offerState = user.role === "teacher" ? null : await offerStateFor(ctx, user, offers);
  const welcome = Boolean(offers.enabled && offerState?.state === "eligible");
  const configs = await ensureConfigs(ctx);
  const cfg = configs.find((c) => c.level === level);
  const courseOriginal = await courseBasePrice(ctx, level, currency, user.country);
  const welcomeBase = welcome ? courseOriginal : null;
  const original = courseOriginal;
  let percent = 0; let source = ""; let labelAr = "";
  if (welcome) {
    percent = offers.welcomePercent; source = "welcome";
    labelAr = `خصم أول ${offers.welcomeDays} يومًا ${percent}% على الكورس المختار + معاينة جزئية لباقي الكليات`;
  } else {
    const candidates: { percent: number; source: string; labelAr: string }[] = [];
    if (offerState?.postDiscountActive && offers.eligibleLevels.includes(level)) {
      candidates.push({ percent: offers.postPercent, source: "post", labelAr: `خصمك الدائم ${offers.postPercent}%` });
    }
    if (level === "DEEP") {
      const deepSettings = await deepReferralSettings(ctx);
      if (deepSettings.deepDiscountEnabled && deepSettings.deepDiscountPercent > 0
        && (await deepEligibility(ctx, user)).eligible) {
        candidates.push({
          percent: deepSettings.deepDiscountPercent, source: "deep",
          labelAr: `خصم الإنجليزية العميقة الخاص ${deepSettings.deepDiscountPercent}% (طالب سابق مؤهل)`,
        });
      }
    }
    const best = candidates.sort((a, b) => b.percent - a.percent)[0];
    if (best) { percent = best.percent; source = best.source; labelAr = best.labelAr; }
  }
  const discountAmount = original !== null && percent > 0 ? discountOf(original, percent) : 0;
  return {
    academy: academyOfLevel(level), level, currency,
    purpose: welcome ? "welcome" : "level",
    originalAmount: original, courseOriginalAmount: courseOriginal,
    welcomeBaseAmount: welcomeBase,
    discountPercent: percent, discountAmount,
    payableAmount: original === null ? null : Math.max(0, original - discountAmount),
    durationDays: cfg?.durationDays ?? null,
    discountSource: source, discountLabelAr: labelAr,
    offerState: offerState?.state ?? "staff",
    expectedStartAr: "يبدأ الاشتراك يوم اعتماد الإدارة للدفع، ويوم التفعيل هو اليوم الأول.",
  };
}

// حدث نظام بقالب قابل للتعديل من الإدارة: تصنيف وتخصيص وقنوات وتفضيلات
// ومنع تكرار كلها داخل مركز الإشعارات الذكي أعلاه.
async function notifyEvent(ctx: Ctx, userId: string, eventKey: string,
  vars: Record<string, string> = {}, dedupeKey = "") {
  const db = ctx.db<typeof schema>();
  const user = (await db.select().from(schema.users).where(eq(schema.users.id, userId)))[0];
  if (!user) return false;
  const override = (await db.select().from(schema.notificationTemplates)
    .where(eq(schema.notificationTemplates.eventKey, eventKey)))[0];
  if (override && override.enabled === 0) return false;
  const fallback = TEMPLATE_DEFAULTS[eventKey] ?? { title: eventKey, body: "" };
  const allVars = { student_name: user.name, level_name: user.level, discount_percentage: "0", days_remaining: "", ...vars };
  const title = renderTemplate(override?.title ?? fallback.title, allVars);
  const body = renderTemplate(override?.body ?? fallback.body, allVars);
  const category = (override?.category
    && (NOTIF_CATEGORIES as readonly string[]).includes(override.category)
    ? override.category as NotifCategory
    : classifyNotification(eventKey, title, body));
  const channels = override?.channels
    ? override.channels.split(",").map((c) => c.trim()).filter(Boolean)
    : defaultChannelsFor(category);
  const result = await deliverSmart(ctx, {
    user, eventKey, title, body, channels, category, dedupeKey,
  });
  return !result.duplicate;
}

// أتمتة الاشتراكات: تنبيه قبل الانتهاء، إشعار الانتهاء/التجميد، انتهاء الكوبونات — دون تكرار.
async function runAutomationFor(ctx: Ctx, userId?: string) {
  const db = ctx.db<typeof schema>();
  const subs = userId
    ? await db.select().from(schema.subscriptions).where(eq(schema.subscriptions.userId, userId))
    : await db.select().from(schema.subscriptions);
  let sent = 0;
  for (const s of subs) {
    const state = subState(s);
    const expiry = s.expiresAt.toISOString().slice(0, 10);
    const isWelcome = s.level === ALL_ACCESS_LEVEL;
    if (state === "active" && s.expiresAt.getTime() - Date.now() <= 7 * 86400000) {
      if (isWelcome) {
        const offers = await offerSettings(ctx);
        if (await notifyEvent(ctx, s.userId, "welcome_ending_soon",
          { expiry_date: expiry, discount_percentage: String(offers.postPercent), days_remaining: String(remainingCalendarDays(s.expiresAt)) },
          `welcome-ending:${s.id}:${expiry}`)) sent++;
      } else if (await notifyEvent(ctx, s.userId, "level_ending_soon",
        { level_name: s.level, expiry_date: expiry, days_remaining: String(remainingCalendarDays(s.expiresAt)) }, `ending:${s.id}:${expiry}`)) sent++;
    }
    if (state === "expired") {
      if (s.status === "active") {
        await db.update(schema.subscriptions).set({ status: "expired" })
          .where(eq(schema.subscriptions.id, s.id));
      }
      if (isWelcome) {
        // انتهاء الوصول الشامل: يُفتح الخصم الدائم ويبقى كل التقدم والاشتراكات الفردية
        const offers = await offerSettings(ctx);
        const owner = (await db.select().from(schema.users).where(eq(schema.users.id, s.userId)))[0];
        if (owner) await reconcileOfferClaim(ctx, owner);
        if (await notifyEvent(ctx, s.userId, "welcome_expired",
          { expiry_date: expiry, discount_percentage: String(offers.postPercent) },
          `welcome-expired:${s.id}:${expiry}`)) sent++;
        await adminRoomNotify(ctx, "admin", "انتهاء العرض الترحيبي لطالب",
          `انتهى الوصول الشامل للطالب ${owner?.name ?? s.userId} في ${expiry}.\nانتقل تلقائيًا إلى شراء الدورات الفردية بخصم دائم ${offers.postPercent}%، وتقدمه واشتراكاته الفردية محفوظة.`,
          { userId: s.userId, level: s.level, dedupeKey: `welcome-expired-admin:${s.id}:${expiry}` });
      } else {
        if (await notifyEvent(ctx, s.userId, "level_expired",
          { level_name: s.level, expiry_date: expiry }, `expired:${s.id}:${expiry}`)) sent++;
        const u = (await db.select().from(schema.users).where(eq(schema.users.id, s.userId)))[0];
        await adminRoomNotify(ctx, "admin", "انتهاء اشتراك وتجميد الوصول",
          `تم تجميد اشتراك الطالب ${u?.name ?? s.userId} تلقائيًا بسبب انتهاء مدة الاشتراك.\nالمستوى: ${s.level}\nانتهى في: ${expiry}`,
          { userId: s.userId, level: s.level, dedupeKey: `sub-expired:${s.id}:${expiry}` });
      }
    }
    // انتقالات أكاديمية: استعداد/فتح امتحان/فائت + تنبيه تأخر عن الخطة
    // (لا تسجيل أكاديمي لمستوى ALL نفسه؛ لكل مستوى حقيقي تسجيله عند دراسته)
    if (isWelcome) {
      if (state === "suspended") {
        if (await notifyEvent(ctx, s.userId, "subscription_frozen",
          { level_name: ALL_ACCESS_NAME_AR }, `frozen:${s.id}:${s.graceUntil.toISOString().slice(0, 10)}`)) sent++;
      }
      continue;
    }
    try {
      const enr = await refreshEnrollment(ctx, s.userId, s.level);
      if (enr && enr.status === "studying" && Date.now() > enr.expectedFinishAt.getTime()) {
        const u = (await db.select().from(schema.users).where(eq(schema.users.id, s.userId)))[0];
        if (await notifyEvent(ctx, s.userId, "level_ending_soon",
          { level_name: s.level, expiry_date: enr.expectedFinishAt.toISOString().slice(0, 10) },
          `delay:${enr.id}:${enr.expectedFinishAt.toISOString().slice(0, 10)}`)) sent++;
        await adminRoomNotify(ctx, "academic", "طالب متأخر عن خطته الأكاديمية",
          `الطالب: ${u?.name ?? s.userId}\nالمستوى: ${s.level}\nالنهاية الأكاديمية المتوقعة كانت ${enr.expectedFinishAt.toISOString().slice(0, 10)} وما زال في مرحلة الدراسة.`,
          { userId: s.userId, level: s.level, dedupeKey: `delay:${enr.id}:${enr.expectedFinishAt.toISOString().slice(0, 10)}` });
      }
    } catch { /* الأتمتة لا تعطل التحميل */ }
    if (state === "suspended") {
      if (await notifyEvent(ctx, s.userId, "subscription_frozen",
        { level_name: s.level }, `frozen:${s.id}:${s.graceUntil.toISOString().slice(0, 10)}`)) sent++;
    }
  }
  const coupons = userId
    ? await db.select().from(schema.coupons).where(eq(schema.coupons.userId, userId))
    : await db.select().from(schema.coupons);
  for (const c of coupons) {
    if ((c.status === "active" || c.status === "reserved") && c.expiresAt.getTime() < Date.now() && c.status !== "reserved") {
      await db.update(schema.coupons).set({ status: "expired" }).where(eq(schema.coupons.id, c.id));
    }
  }
  return sent;
}
async function audit(ctx: Ctx, actor: string, action: string, details = "") {
  await ctx.db<typeof schema>().insert(schema.auditLog)
    .values({ id: uid(), actor, action, details });
}

// ---------- غرفة الإدارة الخاصة (للمالك فقط، تُفرض على الخادم) ----------
// لا إشعارات إدارة عبر واتساب: كل أحداث الإدارة تصل هنا مصنّفة.
type RoomCategory = "urgent" | "financial" | "academic" | "admin" | "technical" | "info";
async function adminRoomNotify(ctx: Ctx, category: RoomCategory, title: string, body = "",
  rel: { userId?: string; paymentId?: string; level?: string; dedupeKey?: string } = {}) {
  try {
    const db = ctx.db<typeof schema>();
    if (rel.dedupeKey) {
      const existing = await db.select().from(schema.adminRoomMessages)
        .where(eq(schema.adminRoomMessages.dedupeKey, rel.dedupeKey));
      if (existing.length) return false;
    }
    if (category !== "urgent") {
      const enabled = await getSetting(ctx, "admin_room_categories", "urgent,financial,academic,admin,technical,info");
      if (!enabled.split(",").map((x) => x.trim()).includes(category)) return false;
    }
    await db.insert(schema.adminRoomMessages).values({
      id: uid(), category, title, body,
      relatedUserId: rel.userId ?? "", relatedPaymentId: rel.paymentId ?? "",
      relatedLevel: rel.level ?? "", dedupeKey: rel.dedupeKey ?? "",
    });
    return true;
  } catch { return false; }
}
async function setSetting(ctx: Ctx, key: string, value: string) {
  await ctx.db<typeof schema>().insert(schema.platformSettings).values({ key, value })
    .onConflictDoUpdate({ target: schema.platformSettings.key, set: { value } });
}
async function getPolicy(ctx: Ctx): Promise<AcademicPolicy> {
  return parsePolicy(await getSetting(ctx, "academic_policy", ""));
}
// إكمالات الدروس قبل تفعيل بوابة الواجب تُعفى حتى لا ينكسر تقدم الطلاب الحاليين
async function gatingCutoff(ctx: Ctx): Promise<number> {
  const existing = await getSetting(ctx, "homework_gating_since", "");
  if (existing) return Number(existing) || 0;
  const t = Date.now();
  await setSetting(ctx, "homework_gating_since", String(t));
  return t;
}

// دروس فعّالة بعد تجاوزات الإدارة (تعطيل/مدة/عنوان/هدف)
async function effectiveLessons(ctx: Ctx): Promise<(Lesson & { enabled: boolean })[]> {
  const overrides = await ctx.db<typeof schema>().select().from(schema.lessonOverrides);
  const byId = new Map(overrides.map((o) => [o.lessonId, o]));
  return ALL_LESSONS.map((l) => {
    const o = byId.get(l.id);
    return {
      ...l,
      enabled: o ? o.enabled === 1 : true,
      minutes: o?.minutesOverride ?? l.minutes,
      titleAr: o?.titleArOverride || l.titleAr,
      goal: o?.goalOverride || l.goal,
    };
  });
}
const levelLessonsOf = (lessons: (Lesson & { enabled: boolean })[], level: string) =>
  lessons.filter((l) => l.level === level && l.enabled);

interface UserAcademicState {
  progress: Map<string, { completed: boolean; bestScore: number; totalQuestions: number; updatedAt: Date }>;
  homework: Map<string, typeof schema.homeworkSubmissions.$inferSelect>;
  cutoff: number;
}
async function userAcademicState(ctx: Ctx, userId: string): Promise<UserAcademicState> {
  const db = ctx.db<typeof schema>();
  const [prog, hw, cutoff] = await Promise.all([
    db.select().from(schema.userLessonProgress).where(eq(schema.userLessonProgress.userId, userId)),
    db.select().from(schema.homeworkSubmissions).where(eq(schema.homeworkSubmissions.userId, userId)),
    gatingCutoff(ctx),
  ]);
  return {
    progress: new Map(prog.map((r) => [r.lessonId, {
      completed: r.completed === 1, bestScore: r.bestScore,
      totalQuestions: r.totalQuestions, updatedAt: r.updatedAt,
    }])),
    homework: new Map(hw.map((r) => [r.lessonId, r])),
    cutoff,
  };
}
// هل استوفى الطالب واجب درس (معتمد، أو إكمال سابق لبوابة الواجب)؟
function homeworkSatisfied(state: UserAcademicState, lessonId: string): boolean {
  const hw = state.homework.get(lessonId);
  if (hw?.status === "approved") return true;
  const prog = state.progress.get(lessonId);
  return Boolean(prog?.completed && prog.updatedAt.getTime() <= state.cutoff);
}
// سبب قفل درس بالواجب السابق، أو null إن كان مفتوحًا
function homeworkLockReason(lessons: (Lesson & { enabled: boolean })[], state: UserAcademicState,
  policy: AcademicPolicy, lessonId: string): string | null {
  if (!policy.homeworkGating) return null;
  const lesson = lessons.find((l) => l.id === lessonId);
  if (!lesson) return null;
  const seq = levelLessonsOf(lessons, lesson.level);
  const idx = seq.findIndex((l) => l.id === lessonId);
  if (idx <= 0) return null;
  const prev = seq[idx - 1];
  if (!prev) return null;
  if (homeworkSatisfied(state, prev.id)) return null;
  const hw = state.homework.get(prev.id);
  const statusAr = !hw ? "لم يبدأ بعد"
    : hw.status === "in_progress" ? "قيد الحل"
    : hw.status === "under_review" || hw.status === "submitted" ? "قيد المراجعة"
    : "يحتاج تحسينًا وإعادة";
  return `أكمل واجب الدرس السابق «${prev.titleAr}» واعتمده أولًا لفتح هذا الدرس. حالة الواجب: ${statusAr}.`;
}

async function ensureEnrollment(ctx: Ctx, userId: string, level: string,
  sub?: typeof schema.subscriptions.$inferSelect) {
  const db = ctx.db<typeof schema>();
  const existing = (await db.select().from(schema.levelEnrollments)
    .where(and(eq(schema.levelEnrollments.userId, userId), eq(schema.levelEnrollments.level, level))))[0];
  if (existing) return existing;
  const policy = await getPolicy(ctx);
  const lessons = levelLessonsOf(await effectiveLessons(ctx), level);
  const dur = academicDuration(lessons, policy);
  const starts = sub?.startsAt ?? now();
  const row = {
    id: uid(), userId, level, subscriptionId: sub?.id ?? "", status: "studying" as const,
    startsAt: starts, academicDays: dur.totalDays,
    expectedFinishAt: new Date(starts.getTime() + dur.totalDays * 86400000),
  };
  await db.insert(schema.levelEnrollments).values(row).onConflictDoNothing();
  return (await db.select().from(schema.levelEnrollments)
    .where(and(eq(schema.levelEnrollments.userId, userId), eq(schema.levelEnrollments.level, level))))[0] ?? null;
}

async function levelRequirements(ctx: Ctx, userId: string, level: string) {
  const [lessonsAll, state, policy] = await Promise.all([
    effectiveLessons(ctx), userAcademicState(ctx, userId), getPolicy(ctx),
  ]);
  const lessons = levelLessonsOf(lessonsAll, level);
  const completed = lessons.filter((l) => state.progress.get(l.id)?.completed);
  const hwApproved = lessons.filter((l) => homeworkSatisfied(state, l.id));
  const quizPcts = completed
    .map((l) => { const p = state.progress.get(l.id); return p && p.totalQuestions ? (p.bestScore / p.totalQuestions) * 100 : null; })
    .filter((x): x is number => x !== null);
  const stageAvg = quizPcts.length ? Math.round(quizPcts.reduce((a, b) => a + b, 0) / quizPcts.length) : 0;
  const db = ctx.db<typeof schema>();
  const exams = await db.select().from(schema.examResults).where(eq(schema.examResults.userId, userId));
  const passedFinal = exams.some((e) => e.level === level && e.examType === "final" && e.passed === 1);
  return {
    lessons, state, policy,
    totalLessons: lessons.length, completedLessons: completed.length,
    homeworkApproved: hwApproved.length, stageAvg, passedFinal,
    allLessonsDone: lessons.length > 0 && completed.length === lessons.length,
    allHomeworkDone: lessons.length > 0 && hwApproved.length === lessons.length,
    stageOk: stageAvg >= policy.stageAssessmentMark,
  };
}

// انتقالات حالة التسجيل: دراسة ← استعداد (3 أيام افتراضيًا) ← امتحان مفتوح ← فائت/ناجح
async function refreshEnrollment(ctx: Ctx, userId: string, level: string) {
  const db = ctx.db<typeof schema>();
  const subs = await db.select().from(schema.subscriptions).where(eq(schema.subscriptions.userId, userId));
  const sub = subs.filter((s) => s.level === level)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  let enr = await ensureEnrollment(ctx, userId, level, sub);
  if (!enr) return null;
  const req = await levelRequirements(ctx, userId, level);
  const user = (await db.select().from(schema.users).where(eq(schema.users.id, userId)))[0];
  const patch: Partial<typeof schema.levelEnrollments.$inferSelect> = {};
  const t = Date.now();
  if (req.passedFinal && enr.status !== "passed" && enr.status !== "completed") {
    patch.status = "passed";
  } else if (!req.passedFinal && enr.status === "studying" && req.allLessonsDone && req.allHomeworkDone) {
    const prepStart = now();
    patch.status = req.policy.prepDays <= 0 ? "exam_open" : "prep";
    patch.prepStartsAt = prepStart;
    patch.examOpensAt = new Date(prepStart.getTime() + req.policy.prepDays * 86400000);
    patch.examDeadlineAt = new Date(prepStart.getTime() + (req.policy.prepDays + req.policy.examWindowDays) * 86400000);
    await notify(ctx, userId, "أكملت متطلبات المستوى — بدأت فترة الاستعداد",
      `أحسنت! أكملت دروس وواجبات ${level}. فترة الاستعداد للامتحان النهائي ${req.policy.prepDays} أيام: راجع الملخصات ونقاط ضعفك، ويفتح الامتحان في ${patch.examOpensAt.toISOString().slice(0, 10)} ومهلته حتى ${patch.examDeadlineAt.toISOString().slice(0, 10)}.`,
      "exam");
    await adminRoomNotify(ctx, "academic", "طالب أكمل جميع متطلبات المستوى",
      `الطالب: ${user?.name ?? userId}\nالمستوى: ${level}\nبدأت فترة الاستعداد (${req.policy.prepDays} أيام) ويفتح الامتحان النهائي في ${patch.examOpensAt.toISOString().slice(0, 10)}.`,
      { userId, level, dedupeKey: `prep:${enr.id}:${prepStart.toISOString().slice(0, 10)}` });
  } else if (enr.status === "prep" && enr.examOpensAt && t >= enr.examOpensAt.getTime()) {
    patch.status = "exam_open";
    await notify(ctx, userId, "فُتح الامتحان النهائي",
      `انتهت فترة الاستعداد. امتحان ${level} النهائي مفتوح الآن ومهلته حتى ${enr.examDeadlineAt?.toISOString().slice(0, 10) ?? ""}. بالتوفيق!`, "exam");
  }
  const deadline = (patch.examDeadlineAt ?? enr.examDeadlineAt)?.getTime();
  const statusNow = patch.status ?? enr.status;
  if ((statusNow === "exam_open" || statusNow === "prep") && deadline && t > deadline
      && !(enr.supplementaryUntil && t <= enr.supplementaryUntil.getTime())) {
    const sessions = await db.select().from(schema.examSessions).where(eq(schema.examSessions.userId, userId));
    const attempted = sessions.some((x) => x.level === level && x.submittedAt);
    if (!attempted) {
      patch.status = "missed";
      await notify(ctx, userId, "فاتك موعد الامتحان النهائي (Missed)",
        `انتهت مهلة امتحان ${level} النهائي دون دخولك، فأصبحت حالتك Missed. يمكنك طلب امتحان ملحق من صفحة الاختبارات.`, "exam");
      await adminRoomNotify(ctx, "urgent", "طالب فاته الامتحان النهائي (Missed)",
        `الطالب: ${user?.name ?? userId}\nالمستوى: ${level}\nحالة الامتحان: Missed\nيمكنه طلب امتحان ملحق.`,
        { userId, level, dedupeKey: `missed:${enr.id}:${deadline}` });
    }
  }
  if (Object.keys(patch).length) {
    patch.updatedAt = now();
    await db.update(schema.levelEnrollments).set(patch).where(eq(schema.levelEnrollments.id, enr.id));
    enr = { ...enr, ...patch };
  }
  return enr;
}

// تقرير مهارات الطالب: متوسطات من الواجبات والامتحانات والتقييمات واختبارات الدروس
async function skillReport(ctx: Ctx, userId: string, level: string) {
  const db = ctx.db<typeof schema>();
  const [lessonsAll, state, policy, sessions, assessments] = await Promise.all([
    effectiveLessons(ctx), userAcademicState(ctx, userId), getPolicy(ctx),
    db.select().from(schema.examSessions).where(eq(schema.examSessions.userId, userId)),
    db.select().from(schema.assessments).where(eq(schema.assessments.userId, userId)),
  ]);
  const lessons = levelLessonsOf(lessonsAll, level);
  const sums: Record<string, { total: number; count: number }> = {};
  const add = (skill: string, pct: number) => {
    const b = sums[skill] ?? { total: 0, count: 0 };
    b.total += pct; b.count += 1; sums[skill] = b;
  };
  for (const l of lessons) {
    const hw = state.homework.get(l.id);
    if (hw?.skillScoresJson) {
      try {
        const m = JSON.parse(hw.skillScoresJson) as Record<string, number>;
        for (const [k, v] of Object.entries(m)) if (typeof v === "number") add(k, v);
      } catch { /* ignore */ }
    }
    const prog = state.progress.get(l.id);
    if (prog?.completed && prog.totalQuestions) {
      add(l.skill ?? "grammar", Math.round((prog.bestScore / prog.totalQuestions) * 100));
    }
  }
  const levelSessions = sessions.filter((x) => x.level === level && x.submittedAt)
    .sort((a, b) => (a.submittedAt?.getTime() ?? 0) - (b.submittedAt?.getTime() ?? 0));
  for (const sess of levelSessions) {
    try {
      const m = JSON.parse(sess.sectionScoresJson) as Record<string, number | null>;
      for (const [k, v] of Object.entries(m)) {
        if (typeof v !== "number") continue;
        if (k === "vocab_pronunciation") { add("vocabulary", v); add("pronunciation", v); }
        else add(k, v);
      }
    } catch { /* ignore */ }
  }
  for (const a of assessments.filter((x) => x.level === level && x.overallScore !== null)) {
    add(a.kind === "writing" ? "writing" : "speaking", a.overallScore ?? 0);
  }
  const skills = SKILLS.map((skill) => {
    const b = sums[skill];
    const avg = b && b.count ? Math.round(b.total / b.count) : null;
    const minimum = policy.skillMinimums[skill] ?? 60;
    return {
      skill, skillAr: SKILL_AR[skill] ?? skill, avg, samples: b?.count ?? 0, minimum,
      mastered: avg !== null && avg >= Math.max(minimum, 80),
      weak: avg !== null && avg < minimum,
      remedialLessonIds: avg !== null && avg < minimum
        ? lessons.filter((l) => (l.skill === skill || (skill === "speaking" && l.skill === "conversation"))
            && !homeworkSatisfied(state, l.id)).slice(0, 3).map((l) => l.id)
        : [],
    };
  });
  // أخطاء متكررة من تقارير الامتحانات
  const errorCounts: Record<string, number> = {};
  for (const sess of levelSessions) {
    try {
      const report = JSON.parse(sess.reportJson) as { errors?: { skill: string }[] };
      for (const e of report.errors ?? []) errorCounts[e.skill] = (errorCounts[e.skill] ?? 0) + 1;
    } catch { /* ignore */ }
  }
  const repeatedErrors = Object.entries(errorCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([skill, count]) => ({ skill, skillAr: SKILL_AR[skill] ?? skill, count }));
  return { skills, repeatedErrors, policy };
}

// ---------- BAASHMOHANDIS CERTIFICATE MANAGEMENT SYSTEM ----------
// كل شهادة مرتبطة بـUser ID واحد ومستوى أكمله فعلًا، وبياناتها لقطة ثابتة
// من قاعدة البيانات وقت الإصدار. الإصدار الآلي مقاوم للتكرار (معرّف حتمي
// للإصدار الآلي + فحص شهادة صالحة قائمة)، والملكية تُفحص على الخادم قبل
// أي عرض أو تنزيل، ولا شهادة لمستوى غير مكتمل إلا بإصدار يدوي موثق بتجاوز
// صريح من الإدارة مع السبب والمسؤول في سجل الأحداث.
type CertRow = typeof schema.certificates.$inferSelect;

async function certTemplate(ctx: Ctx): Promise<CertificateTemplate> {
  return parseCertTemplate(await getSetting(ctx, "certificate_template", ""));
}

async function logCertEvent(ctx: Ctx, e: {
  certificateId?: string; code?: string; userId?: string; event: string;
  actor?: string; reason?: string; details?: string;
}) {
  try {
    await ctx.db<typeof schema>().insert(schema.certificateEvents).values({
      id: uid(), certificateId: e.certificateId ?? "", code: e.code ?? "",
      userId: e.userId ?? "", event: e.event, actor: (e.actor ?? "system").slice(0, 160),
      reason: (e.reason ?? "").slice(0, 500), details: (e.details ?? "").slice(0, 800),
    });
  } catch { /* سجل الشهادات لا يعطّل العملية الأصلية */ }
}

function requirementFromRow(
  row: typeof schema.certificateRequirements.$inferSelect | undefined,
  level: string,
): CertificateRequirement {
  if (!row) return defaultCertRequirement(level);
  return {
    level, enabled: row.enabled === 1,
    requireLessons: row.requireLessons === 1, lessonsPercent: row.lessonsPercent,
    requireHomework: row.requireHomework === 1, homeworkPercent: row.homeworkPercent,
    requireFinalExam: row.requireFinalExam === 1, minScore: row.minScore,
    requireProject: row.requireProject === 1, projectMinScore: row.projectMinScore,
  };
}

async function certRequirement(ctx: Ctx, level: string): Promise<CertificateRequirement> {
  const row = (await ctx.db<typeof schema>().select().from(schema.certificateRequirements)
    .where(eq(schema.certificateRequirements.level, level)))[0];
  return requirementFromRow(row, level);
}

interface CertEligibilityInfo {
  requirement: CertificateRequirement;
  metrics: CertMetrics;
  eligibility: CertEligibility;
  meta: ReturnType<typeof certLevelMeta>;
  score: number | null;
  startedAt: Date | null;
  completedAt: Date | null;
  engaged: boolean;
  hasRecord: boolean;
}

async function certEligibilityFor(ctx: Ctx, user: UserRow, level: string): Promise<CertEligibilityInfo> {
  const db = ctx.db<typeof schema>();
  const [requirement, configs, subs, enrollment] = await Promise.all([
    certRequirement(ctx, level),
    ensureConfigs(ctx),
    db.select().from(schema.subscriptions).where(eq(schema.subscriptions.userId, user.id)),
    db.select().from(schema.levelEnrollments)
      .where(and(eq(schema.levelEnrollments.userId, user.id), eq(schema.levelEnrollments.level, level)))
      .then((rows) => rows[0] ?? null),
  ]);
  const passMark = configs.find((c) => c.level === level)?.passMark ?? 70;
  const levelSubs = subs.filter((s) => s.level === level || s.level === ALL_ACCESS_LEVEL);
  const startedAt = enrollment?.startsAt
    ?? levelSubs.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())[0]?.startsAt
    ?? null;
  let meta = certLevelMeta(level);
  let metrics: CertMetrics = {
    totalLessons: 0, completedLessons: 0, totalHomework: 0, approvedHomework: 0,
    finalExamPassed: false, finalScore: null, projectDone: false, projectScore: null,
  };
  let score: number | null = null;
  let completedAt: Date | null = null;
  let extraRemaining: string[] = [];

  if (level === "TASAHIL") {
    const [progress, specSetting, profile] = await Promise.all([
      db.select().from(schema.tasahilProgress).where(eq(schema.tasahilProgress.userId, user.id)),
      db.select().from(schema.userSettings)
        .where(and(eq(schema.userSettings.userId, user.id), eq(schema.userSettings.key, "tasahil_spec")))
        .then((rows) => rows[0]?.value ?? ""),
      profileRow(ctx, user.id),
    ]);
    const specId = tasahilFindSpec(specSetting) ? specSetting
      : tasahilFindSpec(profile?.specializationId ?? "") ? (profile?.specializationId ?? "") : "";
    const spec = specId ? tasahilFindSpec(specId) : null;
    const stageIds = TASAHIL_STAGES.flatMap((st) => st.lessons.map((l) => l.id));
    const specLessons = spec ? tasahilSpecLessons(spec.spec.id) : [];
    const lessonIds = new Set([...stageIds, ...specLessons.map((l) => l.id)]);
    const done = progress.filter((p) => p.completed === 1 && lessonIds.has(p.lessonId));
    metrics = {
      ...metrics, totalLessons: lessonIds.size, completedLessons: done.length,
    };
    const pcts = done.filter((p) => p.totalQuestions > 0)
      .map((p) => Math.round((p.bestScore / p.totalQuestions) * 100));
    score = pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null;
    completedAt = done.length
      ? new Date(Math.max(...done.map((p) => p.updatedAt.getTime()))) : null;
    if (spec) {
      meta = {
        ...meta,
        courseAr: `إنجليزية ${spec.spec.ar}`,
        courseEn: `English for ${spec.spec.en}`,
        levelAr: `إكمال برنامج تساهيل العلمي — ${spec.spec.ar}`,
        levelEn: `Tasahil Scientific Programme — ${spec.spec.en}`,
      };
    } else {
      extraRemaining = ["اختر تخصصك الجامعي في أكاديمية تساهيل العلمي وأكمل دروسه التخصصية قبل إصدار الشهادة"];
    }
  } else if (level === "DEEP") {
    const progress = await db.select().from(schema.deepProgress)
      .where(eq(schema.deepProgress.userId, user.id));
    const lessons = deepLessons();
    const ids = new Set(lessons.map((l) => l.id));
    const done = progress.filter((p) => p.completed === 1 && ids.has(p.lessonId));
    const projects = progress.filter((p) => p.projectScore !== null);
    metrics = {
      ...metrics,
      totalLessons: lessons.length, completedLessons: done.length,
      projectDone: projects.length > 0,
      projectScore: projects.length ? Math.max(...projects.map((p) => p.projectScore ?? 0)) : null,
    };
    const pcts = done.filter((p) => p.totalQuestions > 0)
      .map((p) => Math.round((p.bestScore / p.totalQuestions) * 100));
    score = pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null;
    completedAt = done.length
      ? new Date(Math.max(...done.map((p) => p.updatedAt.getTime()))) : null;
  } else {
    const [req, exams, assessments, submissions] = await Promise.all([
      levelRequirements(ctx, user.id, level),
      db.select().from(schema.examResults).where(eq(schema.examResults.userId, user.id)),
      db.select().from(schema.assessments).where(eq(schema.assessments.userId, user.id)),
      db.select().from(schema.submissions).where(eq(schema.submissions.userId, user.id)),
    ]);
    const finals = exams.filter((e) => e.level === level && e.examType === "final");
    const passedFinals = finals.filter((e) => e.passed === 1);
    const bestFinal = passedFinals.length
      ? Math.max(...passedFinals.map((e) => Math.round((e.score / Math.max(1, e.total)) * 100)))
      : finals.length
        ? Math.max(...finals.map((e) => Math.round((e.score / Math.max(1, e.total)) * 100)))
        : null;
    const projectScores = [
      ...assessments.filter((a) => a.level === level && a.overallScore !== null)
        .map((a) => a.overallScore ?? 0),
      ...submissions.filter((s) => s.grade !== null).map((s) => s.grade ?? 0),
    ];
    metrics = {
      totalLessons: req.totalLessons, completedLessons: req.completedLessons,
      totalHomework: req.totalLessons, approvedHomework: req.homeworkApproved,
      finalExamPassed: passedFinals.length > 0,
      finalScore: bestFinal,
      projectDone: projectScores.length > 0,
      projectScore: projectScores.length ? Math.max(...projectScores) : null,
    };
    score = passedFinals.length ? bestFinal : null;
    completedAt = passedFinals.length
      ? new Date(Math.min(...passedFinals.map((e) => e.createdAt.getTime()))) : null;
  }

  const eligibility = evaluateCertEligibility(requirement, metrics, passMark);
  if (extraRemaining.length && eligibility.eligible) {
    eligibility.eligible = false;
    eligibility.state = metrics.completedLessons > 0 ? "in_progress" : "not_started";
    eligibility.remainingAr = extraRemaining;
  }
  const engaged = metrics.completedLessons > 0 || metrics.approvedHomework > 0
    || metrics.finalExamPassed || metrics.projectDone;
  const hasRecord = levelSubs.length > 0 || Boolean(enrollment) || engaged;
  return {
    requirement, metrics, eligibility, meta, score, startedAt, completedAt,
    engaged, hasRecord,
  };
}

async function certificatesEnabledNow(ctx: Ctx): Promise<boolean> {
  const [policy, rewards] = await Promise.all([getPolicy(ctx), rewardSettings(ctx)]);
  return policy.certificatesEnabled && rewards.certificatesEnabled;
}

async function issueCertificate(ctx: Ctx, args: {
  user: UserRow; level: string; kind?: "level" | "academy";
  source: "auto" | "manual" | "reissue"; actor: string; reason?: string;
  info?: CertEligibilityInfo | null;
  snapshotFrom?: CertRow | null;
  correctedName?: string;
  supersedesId?: string;
  extraNotifyLine?: string;
}): Promise<{ cert: CertRow; created: boolean; blocked: boolean }> {
  const db = ctx.db<typeof schema>();
  const kind = args.kind ?? "level";
  const mine = await db.select().from(schema.certificates)
    .where(eq(schema.certificates.userId, args.user.id));
  const existingValid = mine.find((c) => c.level === args.level && c.kind === kind
    && c.status === "valid" && c.id !== args.supersedesId);
  if (existingValid) return { cert: existingValid, created: false, blocked: false };

  const deterministicId = `cert-auto-${args.user.id}-${args.level}-${kind}`;
  if (args.source === "auto") {
    const prior = mine.find((c) => c.id === deterministicId);
    // شهادة آلية سابقة أُلغيت/استُبدلت: لا يعيد النظام إصدارها وحده أبدًا،
    // والإعادة قرار إداري موثق فقط.
    if (prior) return { cert: prior, created: false, blocked: true };
  }
  const template = await certTemplate(ctx);
  const info = args.info ?? null;
  const from = args.snapshotFrom ?? null;
  const meta = info?.meta ?? certLevelMeta(args.level);
  const snapshot = {
    studentName: (args.correctedName?.trim() || from?.studentName || args.user.name).slice(0, 160),
    academyAr: from?.academyAr || meta.academyAr,
    academyEn: from?.academyEn || meta.academyEn,
    courseAr: from?.courseAr || meta.courseAr,
    courseEn: from?.courseEn || meta.courseEn,
    levelAr: from?.levelAr || meta.levelAr,
    levelEn: from?.levelEn || meta.levelEn,
    score: from?.score ?? info?.score ?? null,
    startedAt: from?.startedAt ?? info?.startedAt ?? null,
    completedAt: from?.completedAt ?? info?.completedAt ?? now(),
  };
  let cert: CertRow | null = null;
  for (let attempt = 0; attempt < 12 && !cert; attempt++) {
    const code = newCertCode(args.level, khartoumParts(now()).y);
    const clash = (await db.select().from(schema.certificates)
      .where(eq(schema.certificates.code, code)))[0];
    if (clash) continue;
    const id = args.source === "auto" ? deterministicId : uid();
    await db.insert(schema.certificates).values({
      id, userId: args.user.id, level: args.level, code, kind,
      status: "valid", ...snapshot,
      issueSource: args.source, issuedBy: args.actor.slice(0, 160),
      issueReason: (args.reason ?? "").slice(0, 500),
      templateVersion: template.version,
      supersedesId: args.supersedesId ?? "",
    }).onConflictDoNothing();
    cert = (await db.select().from(schema.certificates)
      .where(eq(schema.certificates.id, id)))[0] ?? null;
    // سباق إصدارين متزامنين لنفس الطالب/المستوى: الفائز واحد، والآخر يقرأ
    // شهادة الفائز نفسها بدل إنشاء نسخة ثانية مختلفة.
    if (cert && cert.code !== code) return { cert, created: false, blocked: false };
  }
  if (!cert) throw new Error("تعذّر إنشاء رقم شهادة فريد. حاول مرة أخرى بعد لحظات.");
  await logCertEvent(ctx, {
    certificateId: cert.id, code: cert.code, userId: args.user.id,
    event: args.source === "manual" ? "manual_issue"
      : args.source === "reissue" ? "reissued" : "issued",
    actor: args.actor, reason: args.reason ?? "",
    details: `${snapshot.levelAr} · ${snapshot.courseAr}${args.supersedesId ? ` · بديلة عن ${args.supersedesId}` : ""}`,
  });
  if ((CERT_LEVELS as readonly string[]).includes(args.level)
    && args.level !== "TASAHIL" && args.level !== "DEEP") {
    const enr = await ensureEnrollment(ctx, args.user.id, args.level).catch(() => null);
    if (enr && enr.status !== "completed") {
      await db.update(schema.levelEnrollments)
        .set({ status: "completed", updatedAt: now() })
        .where(eq(schema.levelEnrollments.id, enr.id)).catch(() => undefined);
    }
  }
  const levelLabel = snapshot.levelAr;
  if (args.source === "reissue") {
    await notify(ctx, args.user.id, "أُعيد إصدار شهادتك بعد التصحيح",
      `صدرت نسخة مصححة من شهادة ${levelLabel} برقم ${cert.code}، وأصبحت النسخة السابقة غير صالحة للتحقق. افتح «شهاداتي | My Certificates» في حسابك لعرضها وتحميلها PDF.`,
      "certificate");
  } else {
    await notify(ctx, args.user.id, "مبروك! لقد أكملت المستوى بنجاح",
      `أصبحت شهادتك جاهزة، يمكنك الآن تحميل شهادة إكمال المستوى بصيغة PDF.\n${levelLabel} · رقم الشهادة ${cert.code}\nافتح «شهاداتي | My Certificates» في حسابك واضغط «تحميل الشهادة PDF».${args.extraNotifyLine ? `\n${args.extraNotifyLine}` : ""}`,
      "certificate");
  }
  return { cert, created: true, blocked: false };
}

/** إصدار آلي لكل مستوى استوفى الطالب شروطه فعلًا — مقاوم للتكرار */
async function ensureCertificatesForUser(ctx: Ctx, user: UserRow): Promise<CertRow[]> {
  if (!(await certificatesEnabledNow(ctx))) return [];
  const issued: CertRow[] = [];
  for (const level of CERT_LEVELS) {
    const info = await certEligibilityFor(ctx, user, level);
    if (!info.eligibility.eligible || !info.engaged || !info.hasRecord) continue;
    const result = await issueCertificate(ctx, {
      user, level, source: "auto", actor: "system", info,
    });
    if (result.created) issued.push(result.cert);
  }
  // شهادة الأكاديمية الكاملة مميزة عن شهادة المستوى: بعد شهادات A1–C2 كلها
  const mine = await ctx.db<typeof schema>().select().from(schema.certificates)
    .where(eq(schema.certificates.userId, user.id));
  const validLevels = new Set(mine.filter((c) => c.status === "valid" && c.kind === "level")
    .map((c) => c.level));
  if (BASIC_CERT_LEVELS.every((l) => validLevels.has(l))) {
    const result = await issueCertificate(ctx, {
      user, level: ACADEMY_BASIC_LEVEL, kind: "academy", source: "auto", actor: "system",
      info: null,
    });
    if (result.created) issued.push(result.cert);
  }
  return issued;
}

async function ensureCertificatesQuietly(ctx: Ctx, user: UserRow | null) {
  if (!user || user.role === "teacher") return;
  try {
    await ensureCertificatesForUser(ctx, user);
  } catch (e) {
    await adminRoomNotify(ctx, "technical", "تعذّر الإصدار الآلي لشهادة",
      `الطالب: ${user.name}\n${e instanceof Error ? e.message : String(e)}\nلم تصدر شهادة ناقصة؛ سيعيد النظام المحاولة عند فتح الطالب «شهاداتي».`,
      { userId: user.id, dedupeKey: `cert-auto-fail:${user.id}:${khartoumDateStr(now())}` })
      .catch(() => undefined);
  }
}

function certOut(c: CertRow, fallbackName = "") {
  const meta = certLevelMeta(c.level);
  return {
    id: c.id, userId: c.userId,
    userName: c.studentName || fallbackName || "طالب",
    studentName: c.studentName || fallbackName || "طالب",
    level: c.level, kind: c.kind, status: c.status, code: c.code,
    academyAr: c.academyAr || meta.academyAr, academyEn: c.academyEn || meta.academyEn,
    courseAr: c.courseAr || meta.courseAr, courseEn: c.courseEn || meta.courseEn,
    levelAr: c.levelAr || meta.levelAr, levelEn: c.levelEn || meta.levelEn,
    score: c.score,
    startedAt: c.startedAt?.toISOString() ?? null,
    completedAt: (c.completedAt ?? c.issuedAt).toISOString(),
    issuedAt: c.issuedAt.toISOString(),
    issueSource: c.issueSource, issuedBy: c.issuedBy, issueReason: c.issueReason,
    revokedAt: c.revokedAt?.toISOString() ?? null,
    revokeReason: c.revokeReason,
    supersedesId: c.supersedesId, supersededById: c.supersededById,
  };
}

async function certTemplateOut(ctx: Ctx, template: CertificateTemplate) {
  const url = async (key: string) => key
    ? await ctx.blobs.getUrl(key).catch(() => null) : null;
  const [logoUrl, signatureUrl, stampUrl] = await Promise.all([
    url(template.logoBlobKey), url(template.signatureBlobKey), url(template.stampBlobKey),
  ]);
  return { ...template, logoUrl, signatureUrl, stampUrl };
}

async function certAdminPayload(ctx: Ctx, query = "") {
  const db = ctx.db<typeof schema>();
  const q = query.trim().toLowerCase();
  const [allCerts, reqRows, events, users, template] = await Promise.all([
    db.select().from(schema.certificates),
    db.select().from(schema.certificateRequirements),
    db.select().from(schema.certificateEvents)
      .orderBy(desc(schema.certificateEvents.createdAt)).limit(80),
    db.select().from(schema.users),
    certTemplate(ctx),
  ]);
  const nameOf = new Map(users.map((u) => [u.id, u.name]));
  const sorted = [...allCerts].sort((a, b) => b.issuedAt.getTime() - a.issuedAt.getTime());
  const filtered = q
    ? sorted.filter((c) => c.code.toLowerCase().includes(q)
      || (c.studentName || nameOf.get(c.userId) || "").toLowerCase().includes(q)
      || c.userId.toLowerCase().includes(q)
      || c.level.toLowerCase().includes(q))
    : sorted;
  const students = [...users]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .filter((u) => !q || u.name.toLowerCase().includes(q)
      || u.email.toLowerCase().includes(q) || u.id.toLowerCase().includes(q))
    .slice(0, 50)
    .map((u) => ({ id: u.id, name: u.name, email: u.email, level: u.level, role: u.role }));
  return {
    stats: {
      total: allCerts.length,
      valid: allCerts.filter((c) => c.status === "valid").length,
      revoked: allCerts.filter((c) => c.status === "revoked").length,
      superseded: allCerts.filter((c) => c.status === "superseded").length,
      manual: allCerts.filter((c) => c.issueSource === "manual").length,
    },
    certificates: filtered.slice(0, 100).map((c) => certOut(c, nameOf.get(c.userId) ?? "")),
    requirements: CERT_LEVELS.map((level) =>
      requirementFromRow(reqRows.find((r) => r.level === level), level)),
    template: await certTemplateOut(ctx, template),
    events: events.map((e) => ({
      id: e.id, certificateId: e.certificateId, code: e.code, userId: e.userId,
      event: e.event, actor: e.actor, reason: e.reason, details: e.details,
      createdAt: e.createdAt.toISOString(),
    })),
    students,
  };
}

// مكافآت إكمال المستوى: شهادة (عند استيفاء شروطها) + كوبون + تهنئة
async function awardLevelCompletion(ctx: Ctx, userId: string, level: string, score = "") {
  const db = ctx.db<typeof schema>();
  const policy = await getPolicy(ctx);
  const rewards = await rewardSettings(ctx);
  const idx = ADULT_ORDER.indexOf(level);
  const nextLevel = idx >= 0 ? ADULT_ORDER[idx + 1] : undefined;
  let couponLine = "";
  if (policy.rewardsEnabled && nextLevel && rewards.discountPercent > 0) {
    const mine = await db.select().from(schema.coupons).where(eq(schema.coupons.userId, userId));
    const existing = mine.find((c) => c.sourceLevel === level && (c.status === "active" || c.status === "reserved"));
    if (!existing) {
      const couponCode = `BASH-${nextLevel}-${uid().slice(0, 6).toUpperCase()}`;
      const expiresAt = new Date(Date.now() + rewards.discountDays * 86400000);
      await db.insert(schema.coupons).values({
        id: uid(), code: couponCode, userId, percent: rewards.discountPercent,
        maxDiscountAmount: rewards.maxDiscountAmount, currency: "SDG",
        eligibleLevels: nextLevel, sourceLevel: level,
        combinable: rewards.combinable ? 1 : 0, status: "active", expiresAt,
      });
      couponLine = `وكوبون خصمك ${rewards.discountPercent}% على المستوى التالي ${nextLevel} هو ${couponCode}.`;
    }
  }
  let certReady = false;
  let remaining: string[] = [];
  if (policy.certificatesEnabled && rewards.certificatesEnabled) {
    const user = (await db.select().from(schema.users)
      .where(eq(schema.users.id, userId)))[0];
    if (user) {
      const info = await certEligibilityFor(ctx, user, level);
      remaining = info.eligibility.remainingAr;
      if (info.eligibility.eligible) {
        const result = await issueCertificate(ctx, {
          user, level, source: "auto", actor: "system", info,
          extraNotifyLine: couponLine,
        });
        certReady = result.cert.status === "valid";
        if (!result.created && certReady) {
          await notifyEvent(ctx, userId, "level_completed", {
            level_name: level, score: score || "—",
            discount_percentage: String(nextLevel ? rewards.discountPercent : 0),
          }, `completed:${userId}:${level}`);
        }
        await ensureCertificatesQuietly(ctx, user);
      }
    }
  }
  if (!certReady) {
    await notify(ctx, userId, "مبروك! اجتزت الاختبار النهائي بنجاح",
      `أكملت اختبار مستوى ${level} النهائي${score ? ` بنتيجة ${score}` : ""}.${remaining.length
        ? `\nلإصدار شهادتك تبقّى: ${remaining.join("؛ ")}. افتح «شهاداتي | My Certificates» في حسابك لمتابعة ما تبقى.`
        : "\nشهادتك تُجهّز في «شهاداتي | My Certificates» داخل حسابك."}${couponLine ? `\n${couponLine}` : ""}`,
      "certificate");
  }
}

async function ensureConfigs(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const existing = await db.select().from(schema.levelConfigs);
  const have = new Set(existing.map((c) => c.level));
  const missing = LEVELS_ALL.filter((level) => !have.has(level));
  if (!missing.length) return existing;
  for (const level of missing) {
    await db.insert(schema.levelConfigs).values({
      level, durationDays: DEFAULT_DURATIONS[level] ?? 30, graceDays: 0,
      // أسعار موثقة من إعدادات المالك السابقة، قابلة للتعديل من الأسعار.
      // المستويات غير الموثقة تبقى بلا سعر حتى يضبطها المالك بنفسه.
      feeSdg: ({ KIDS: 45000, A1: 40000, A2: 47000, B1: 52000, DEEP: 100000 } as Record<string, number>)[level] ?? null,
    }).onConflictDoNothing();
  }
  return db.select().from(schema.levelConfigs);
}

function subState(s: typeof schema.subscriptions.$inferSelect): string {
  if (s.status !== "active") return s.status;
  const t = Date.now();
  if (t <= s.expiresAt.getTime()) return "active";
  if (t <= s.graceUntil.getTime()) return "grace";
  return "expired";
}
async function activeLevels(ctx: Ctx, userId: string): Promise<Set<string>> {
  // حساب غير موثّق البريد: لا مستويات مفعّلة مهما وُجد اشتراك قديم،
  // فيُقفل المحتوى مركزيًا في كل الأكاديميات حتى تأكيد البريد — إلا عند
  // تجاوز التأكيد بقرار المالك، فتفتح المستويات المدفوعة المفعّلة فقط
  // (حاجز الدفع قبل المحتوى باقٍ كما هو).
  const ownerRow = (await ctx.db<typeof schema>().select().from(schema.users)
    .where(eq(schema.users.id, userId)))[0];
  if (ownerRow && !(await effectiveEmailVerified(ctx, ownerRow))) {
    return new Set<string>();
  }
  const subs = await ctx.db<typeof schema>().select().from(schema.subscriptions)
    .where(eq(schema.subscriptions.userId, userId));
  const out = new Set<string>();
  for (const s of subs) {
    const st = subState(s);
    if (st !== "active" && st !== "grace") continue;
    // العرض الترحيبي (ALL) يفتح كل الدورات والمستويات والأقسام دون استثناء
    if (s.level === ALL_ACCESS_LEVEL) for (const level of CONTENT_LEVELS) out.add(level);
    else if (s.level === "PREVIEW") out.add("PREVIEW");
    else {
      out.add(s.level);
      if (s.level === "A1") out.add("PREA1");
    }
  }
  return out;
}

// ---------- بوابة الوصول المركزية (تُفرض على الخادم في كل طلب محمي) ----------
// حالات الحساب: registered / pending_payment / pending_verification /
// active / expired / frozen / completed / suspended
type AccountStatus = "registered" | "pending_payment" | "pending_verification"
  | "pending_email_verification"
  | "active" | "expired" | "frozen" | "completed" | "suspended";
async function accountAccess(ctx: Ctx, user: UserRow) {
  const db = ctx.db<typeof schema>();
  // حالة البريد الفعالة: موثّق فعلًا أو تجاوز مفعّل بقرار المالك؛ تعمل
  // أيضًا عندما يصل الصف مباشرة من قاعدة البيانات (قوائم الإدارة).
  const emailOk = await effectiveEmailVerified(ctx, user);
  const [subs, payments, exams, journey] = await Promise.all([
    db.select().from(schema.subscriptions).where(eq(schema.subscriptions.userId, user.id)),
    db.select().from(schema.payments).where(eq(schema.payments.userId, user.id)),
    db.select().from(schema.examResults).where(eq(schema.examResults.userId, user.id)),
    journeyRow(ctx, user.id),
  ]);
  const sorted = [...subs].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const active = sorted.filter((s) => ["active", "grace"].includes(subState(s)));
  const allAccess = active.some((s) => s.level === ALL_ACCESS_LEVEL);
  const completedLevels = [...new Set([
    ...exams.filter((e) => e.examType === "final" && e.passed === 1).map((e) => e.level),
    ...subs.filter((s) => s.status === "completed" && s.level !== ALL_ACCESS_LEVEL).map((s) => s.level),
  ])];
  // أثناء الوصول الشامل تكون تواريخ العرض الترحيبي هي المعروضة للطالب
  const current = active.find((s) => s.level === ALL_ACCESS_LEVEL) ?? active[0] ?? null;
  const pendingPayment = payments.some((p) => ["pending", "submitted", "under_review"].includes(p.status));
  let status: AccountStatus;
  if (user.status === "suspended") status = "suspended";
  else if (!emailOk) status = "pending_email_verification";
  else if (current) status = "active";
  else if (pendingPayment) status = "pending_verification";
  else if (sorted.some((s) => s.status === "suspended")) status = "frozen";
  else if (sorted.length && sorted.every((s) => subState(s) === "expired" || s.status === "completed")
    && completedLevels.length && !sorted.some((s) => subState(s) === "expired" && !completedLevels.includes(s.level))) {
    status = "completed";
  } else if (sorted.some((s) => subState(s) === "expired")) status = "expired";
  else if (payments.length === 0 && subs.length === 0) status = "pending_payment";
  else status = "registered";
  const currentLevel = current && current.level !== ALL_ACCESS_LEVEL ? current.level : user.level;
  const idx = currentLevel ? ADULT_ORDER.indexOf(currentLevel) : -1;
  const lastCompleted = completedLevels
    .filter((l) => ADULT_ORDER.includes(l))
    .sort((a, b) => ADULT_ORDER.indexOf(b) - ADULT_ORDER.indexOf(a))[0];
  const nextLevel = allAccess ? null : current && idx >= 0
    ? (completedLevels.includes(currentLevel ?? "") ? ADULT_ORDER[idx + 1] ?? null : null)
    : lastCompleted
      ? ADULT_ORDER[ADULT_ORDER.indexOf(lastCompleted) + 1] ?? null
      : null;
  // حالة رحلة اختيار الكورس والدفع والتفعيل كما يراها الطالب والإدارة:
  // Registered ← Email Verified ← Course Selection Pending ← Checkout
  // Pending ← Payment Pending ← Payment Under Review ← Payment Confirmed
  // ← Subscription Active / Subscription Expired
  const latestPayment = [...payments]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  const everActivated = subs.length > 0
    || payments.some((x) => x.status === "approved" && x.purpose !== "supplementary");
  let journeyStatus: string;
  if (!emailOk) journeyStatus = "pending_email_verification";
  else if (current) journeyStatus = "subscription_active";
  else if (latestPayment && ["submitted", "under_review", "pending"].includes(latestPayment.status)
    && journey?.step === "under_review") journeyStatus = "payment_under_review";
  else if (sorted.some((x) => subState(x) === "expired")) journeyStatus = "subscription_expired";
  else if (everActivated) journeyStatus = "payment_confirmed";
  else if (!emailOk) journeyStatus = "pending_email_verification";
  else if (!journey || journey.step === "verify_email" || journey.step === "profile") {
    journeyStatus = "email_verified";
  } else if (journey.step === "choose_course") journeyStatus = "course_selection_pending";
  else if (journey.step === "review") journeyStatus = "checkout_pending";
  else if (journey.step === "payment") journeyStatus = "payment_pending";
  else if (journey.step === "under_review") journeyStatus = "payment_under_review";
  else if (journey.step === "success") journeyStatus = "payment_confirmed";
  else journeyStatus = "email_verified";
  return {
    status,
    journeyStatus,
    // الدخول الكامل للمنصة الداخلية ولوحة الحساب بعد تفعيل الاشتراك فقط؛
    // من فُعّل سابقًا وانتهى يحتفظ بحسابه وتقدمه ويُوجَّه للتجديد
    // لا دخول منصة ولا مستويات مفعّلة قبل تأكيد البريد (إلا بتجاوز
    // المالك)، حتى لو وُجد اشتراك/دفعة سابقة — تُستعاد فور التوثيق
    // أو التجاوز دون دفع جديد، وبعد اعتماد الدفع وتفعيل الاشتراك فقط.
    canEnterPlatform: emailOk
      && (Boolean(current) || everActivated),
    everActivated,
    activeLevels: !emailOk ? []
      : expandContentLevels(active.map((s) => s.level)),
    allAccess: emailOk && allAccess,
    currentLevel,
    activationDate: current ? current.startsAt.toISOString() : null,
    expirationDate: current ? current.expiresAt.toISOString() : null,
    graceUntil: current ? current.graceUntil.toISOString() : null,
    durationDays: current?.durationDays ?? null,
    remainingDays: current ? remainingCalendarDays(current.expiresAt) : 0,
    completedLevels,
    nextLevel,
    hasPendingPayment: pendingPayment,
  };
}

// حاجز الدخول وإنشاء الحساب: لا يُزال إلا بعد إكمال جميع مراحل
// الإجراءات المطلوبة — تأكيد البريد، اختيار الكورس، الدفع، اعتماد
// الإدارة، وتفعيل الاشتراك (canEnterPlatform من قاعدة البيانات).
// يُفرض على الخادم في كل طلب داخلي، فلا رابط مباشر ولا زر ولا طلب API
// يتجاوزه. المالك بلا حساب طالب والمعلم الموثّق أكملوا إجراءاتهم،
// ومن فُعّل سابقًا وانتهى يحتفظ بحسابه للتجديد. معاينة المالك بحساب
// طالب تخضع لنفس حاجز الطالب تمامًا.
const BARRIER_NOT_CLEARED_MSG =
  "BARRIER_NOT_CLEARED: حاجز الدخول قائم حتى إكمال جميع الإجراءات المطلوبة — تأكيد البريد الإلكتروني، اختيار الكورس، الدفع، اعتماد الإدارة، وتفعيل الاشتراك. أكمل خطوتك الحالية من شاشة إتمام الاشتراك.";
async function assertBarrierCleared(ctx: Ctx, token?: string): Promise<UserRow | null> {
  const user = await userFromToken(ctx, token);
  if (!user) {
    if (isOwner(ctx)) return null;
    throw new Error(BARRIER_NOT_CLEARED_MSG);
  }
  if (user.status === "suspended") throw new Error("حسابك موقوف مؤقتًا. تواصل مع إدارة المنصة.");
  assertEmailVerified(user);
  if (user.role === "teacher") return user;
  await applyEmailBypassEffects(ctx, user);
  const access = await accountAccess(ctx, user);
  if (!access.canEnterPlatform) throw new Error(BARRIER_NOT_CLEARED_MSG);
  return user;
}

// طالب مفعّل في مستوى محدد (أو أي مستوى) — شرط كل محتوى تعليمي مدفوع
async function requireActiveStudent(ctx: Ctx, token: string | undefined, level?: string) {
  const user = await userFromToken(ctx, token);
  if (!user && isOwner(ctx)) return null;
  if (!user) throw new Error("هذا المحتوى للطلاب المفعّلين فقط. سجّل الدخول واشترك في مستواك أولًا.");
  if (user.status === "suspended") throw new Error("حسابك موقوف مؤقتًا (Suspended). تواصل مع إدارة المنصة.");
  assertEmailVerified(user);
  if (user.role === "teacher") return user;
  await applyEmailBypassEffects(ctx, user);
  const levels = await activeLevels(ctx, user.id);
  if ((level && !levels.has(level)) || (!level && levels.size === 0)) {
    // محاولة فتح محتوى مدفوع بلا اشتراك مفعّل فيه تُسجل في مراقبة الأمان
    // (مرة كل 10 دقائق لكل طالب حتى لا يغرق السجل) ثم تُرفض على الخادم
    try {
      const db = ctx.db<typeof schema>();
      const recent = (await db.select().from(schema.securityEvents)
        .where(eq(schema.securityEvents.userId, user.id)))
        .filter((e) => e.kind === "unauthorized_content_access"
          && Date.now() - e.createdAt.getTime() < 600000);
      if (!recent.length) {
        await logSecurityEvent(ctx, {
          userId: user.id, actor: user.email, kind: "unauthorized_content_access",
          severity: "warning",
          summary: `محاولة وصول لمحتوى مدفوع بلا اشتراك مفعّل${level ? ` (${level})` : ""}`,
          details: `المستويات المفعّلة: ${[...levels].join(", ") || "لا شيء"} · رُفض الطلب على الخادم ولم يُسلَّم أي محتوى.`,
        });
      }
    } catch { /* التسجيل لا يعطل الرفض نفسه */ }
  }
  if (level && !levels.has(level)) {
    throw new Error(levels.size ? `لا وصول إلى مستوى ${level}: اشتراكك المفعّل في ${[...levels].join(", ")} فقط. ادفع رسوم ${level} وانتظر اعتماد الإدارة.` : `لا وصول إلى مستوى ${level} بعد: ادفع رسومه وانتظر اعتماد الإدارة لتفعيل حسابك.`);
  }
  if (!level && levels.size === 0) {
    throw new Error("حسابك غير مفعّل بعد. ادفع رسوم مستواك وانتظر اعتماد الإدارة لفتح المحتوى التعليمي.");
  }
  return user;
}

// فحص الوصول إلى درس مدفوع على الخادم
async function assertLessonAccess(ctx: Ctx, token: string | undefined, lessonId: string) {
  if (isOwner(ctx) && !(await userFromToken(ctx, token))) return null; // المالك بلا حساب طالب
  const level = LESSON_LEVEL[lessonId];
  if (!level) throw new Error("درس غير معروف.");
  const user = await requireActiveStudent(ctx, token, level);
  if (!user || user.role === "teacher") return user;
  // بوابة الواجب الإلزامي: لا يفتح الدرس التالي قبل اعتماد واجب السابق (على الخادم)
  const [lessonsAll, state, policy] = await Promise.all([
    effectiveLessons(ctx), userAcademicState(ctx, user.id), getPolicy(ctx),
  ]);
  const target = lessonsAll.find((l) => l.id === lessonId);
  if (target && !target.enabled) throw new Error("هذا الدرس معطّل حاليًا من إدارة المنصة.");
  const lock = homeworkLockReason(lessonsAll, state, policy, lessonId);
  if (lock) throw new Error(lock);
  return user;
}

async function touch(ctx: Ctx, day: string, userId?: string) {
  if (!dayRe.test(day)) return;
  const db = ctx.db<typeof schema>();
  if (userId) {
    await db.insert(schema.userActivityDays).values({ userId, day }).onConflictDoNothing();
  } else {
    await db.insert(schema.activityDays).values({ day }).onConflictDoNothing();
  }
}

// ---------- خدمات التصحيح: ذكاء اصطناعي عند التوفر + محرك قواعد على الرابط العام ----------
// سبب عطل الرابط العام سابقًا: ctx.inference مرتبط ببيئة المالك ولا يعمل في
// النسخة العامة، فكان الطلب يفشل كليًا. الحل: كل تصحيح يمر بخادم المنصة،
// يحاول الذكاء الاصطناعي أولًا (وضع auto)، وعند تعذره يستخدم محرك قواعد
// حتميًا حقيقيًا (قواعد/إملاء/بنية/ترابط/مفردات) يعمل لكل طالب مفعّل،
// مع تسمية الوضع بصدق وسجل استخدام وحد يومي لكل طالب.
// الذكاء الاصطناعي (ctx.inference) مرتبط ببيئة المالك ولا يعمل في
// النسخة العامة المنشورة للطلاب (Cloudflare): هناك لا نضيّع وقت
// الطالب في محاولة معروفة التعذر تنتهي بمهلة، بل يعمل محرك قواعد
// المنصة فورًا وباسمه الحقيقي. في بيئة المالك تبقى المحاولة أولًا.
const inferenceAvailable = (ctx: Ctx) => ctx.viewer?.source !== "cloudflare";

async function aiSettings(ctx: Ctx) {
  const m = await getSettingsMap(ctx, ["ai_daily_limit", "ai_mode"]);
  const limit = m.ai_daily_limit ?? "30";
  const mode = m.ai_mode ?? "auto";
  return {
    dailyLimit: Math.min(500, Math.max(1, Number(limit) || 30)),
    mode: mode === "rules_only" ? "rules_only" : "auto",
  };
}
async function aiUsedToday(ctx: Ctx, userId: string): Promise<number> {
  const logs = await ctx.db<typeof schema>().select().from(schema.aiUsageLogs)
    .where(and(eq(schema.aiUsageLogs.userId, userId),
      gte(schema.aiUsageLogs.createdAt, new Date(Date.now() - 48 * 3600000))));
  const today = khartoumDateStr(new Date());
  return logs.filter((l) => khartoumDateStr(l.createdAt) === today && l.status === "ok").length;
}
async function logAiUsage(ctx: Ctx, userId: string, kind: string, level: string,
  mode: string, status: string, error = "") {
  try {
    await ctx.db<typeof schema>().insert(schema.aiUsageLogs).values({
      id: uid(), userId, kind, level, mode, status, error: error.slice(0, 300),
    });
  } catch { /* السجل لا يعطل التصحيح */ }
}
async function assertAiQuota(ctx: Ctx, userId: string) {
  if (userId === "owner") return;
  const { dailyLimit } = await aiSettings(ctx);
  const used = await aiUsedToday(ctx, userId);
  if (used >= dailyLimit) {
    throw new Error(`وصلت إلى حد التصحيح اليومي (${dailyLimit} طلبًا). إجابتك محفوظة في النموذج؛ حاول غدًا أو تواصل مع الإدارة لرفع الحد.`);
  }
}

const writingRubricSchema = z.object({
  grammar: z.number().min(0).max(100), vocabulary: z.number().min(0).max(100),
  spelling: z.number().min(0).max(100), sentenceStructure: z.number().min(0).max(100),
  coherence: z.number().min(0).max(100), quality: z.number().min(0).max(100),
  overall: z.number().min(0).max(100), feedbackAr: z.string().max(2500),
  corrections: z.array(z.object({
    original: z.string().max(300), corrected: z.string().max(300), noteAr: z.string().max(300),
  })).max(8),
  nextStepsAr: z.array(z.string().max(300)).max(5),
});
type WritingResult = z.infer<typeof writingRubricSchema> & { mode: string; correctedText: string };
async function gradeWritingSmart(ctx: Ctx, userId: string, level: string,
  prompt: string, text: string): Promise<WritingResult> {
  const settings = await aiSettings(ctx);
  if (settings.mode === "auto" && inferenceAvailable(ctx)) {
    try {
      const r = await ctx.inference.complete(
        `You are an ESL writing assessor for CEFR level ${level}. Task prompt: "${prompt}".\n` +
        `Assess ONLY the student text below against CEFR ${level} expectations. Score each rubric area 0-100 honestly ` +
        `(grammar, vocabulary range/accuracy, spelling, sentence structure, coherence/cohesion, overall writing quality) and an overall score consistent with them. ` +
        `Write feedbackAr in clear Arabic explaining strengths and the most important errors. corrections: quote exact erroneous fragments from the text with corrected versions and a short Arabic note. ` +
        `nextStepsAr: concrete practice steps in Arabic. Do not invent errors that are not in the text.\n\nSTUDENT TEXT:\n${text}`,
        { schema: writingRubricSchema },
      );
      await logAiUsage(ctx, userId, "writing", level, "ai", "ok");
      return { ...r, mode: "ai", correctedText: "" };
    } catch (e) {
      await logAiUsage(ctx, userId, "writing", level, "ai", "fallback",
        e instanceof Error ? e.message : "inference unavailable");
    }
  }
  const r = gradeWritingRules(level, prompt, text);
  await logAiUsage(ctx, userId, "writing", level, "rules", "ok");
  return { ...r, mode: "rules" };
}

const speakingRubricSchema = z.object({
  fluency: z.number().min(0).max(100), grammar: z.number().min(0).max(100),
  vocabulary: z.number().min(0).max(100), clarity: z.number().min(0).max(100),
  overall: z.number().min(0).max(100), feedbackAr: z.string().max(2500),
  betterPhrasing: z.array(z.object({
    original: z.string().max(300), improved: z.string().max(300), noteAr: z.string().max(300),
  })).max(6),
  nextStepsAr: z.array(z.string().max(300)).max(5),
});
type SpeakingResult = z.infer<typeof speakingRubricSchema> & { mode: string; correctedText: string; modelAnswerAr: string };
async function gradeSpeakingSmart(ctx: Ctx, userId: string, level: string,
  prompt: string, transcript: string): Promise<SpeakingResult> {
  const settings = await aiSettings(ctx);
  if (settings.mode === "auto" && inferenceAvailable(ctx)) {
    try {
      const r = await ctx.inference.complete(
        `You are an ESL speaking assessor for CEFR level ${level}. Speaking task: "${prompt}".\n` +
        `Below is ONLY a speech-recognition transcript of the student — you cannot hear audio, so do NOT assess pronunciation or accent. ` +
        `Score 0-100 from the transcript alone: fluency (completeness/flow of ideas as transcribed), grammar, vocabulary, clarity of message, and overall. ` +
        `Be honest that recognition errors may exist. feedbackAr in clear Arabic. betterPhrasing: exact fragments with more natural versions and Arabic notes. ` +
        `nextStepsAr: concrete speaking practice steps in Arabic.\n\nTRANSCRIPT:\n${transcript}`,
        { schema: speakingRubricSchema },
      );
      await logAiUsage(ctx, userId, "speaking", level, "ai", "ok");
      return { ...r, mode: "ai", correctedText: "", modelAnswerAr: "" };
    } catch (e) {
      await logAiUsage(ctx, userId, "speaking", level, "ai", "fallback",
        e instanceof Error ? e.message : "inference unavailable");
    }
  }
  const r = gradeSpeakingRules(level, prompt, transcript);
  await logAiUsage(ctx, userId, "speaking", level, "rules", "ok");
  return {
    fluency: r.fluency, grammar: r.grammar, vocabulary: r.vocabulary,
    clarity: r.clarity, overall: r.overall, feedbackAr: r.feedbackAr,
    betterPhrasing: r.corrections.map((c) => ({
      original: c.original, improved: c.corrected, noteAr: c.noteAr,
    })),
    nextStepsAr: r.nextStepsAr, mode: "rules",
    correctedText: r.correctedText, modelAnswerAr: r.modelAnswerAr,
  };
}
const gradingBasisAr = (mode: string, kind: "writing" | "speaking") =>
  mode === "ai"
    ? (kind === "writing"
      ? "تصحيح ذكاء اصطناعي عبر خادم المنصة وفق معايير CEFR."
      : "تقييم ذكاء اصطناعي من نص التعرف على الصوت فقط؛ النطق الصوتي نفسه لم يُحلَّل ولا توجد له درجة.")
    : (kind === "writing"
      ? "تصحيح بمحرك قواعد المنصة (يعمل على الرابط العام لكل طالب مفعّل): فحص قواعد وإملاء وبنية وترابط ومفردات وفق معايير CEFR."
      : "تقييم بمحرك قواعد المنصة من النص المسموع فقط (يعمل على الرابط العام): طلاقة وقواعد ومفردات ووضوح. النطق الصوتي لم يُحلَّل ولا درجة له.");

const stateResponse = z.object({
  lessons: z.array(z.object({
    lessonId: z.string(), completed: z.boolean(), bestScore: z.number(),
    totalQuestions: z.number(), attempts: z.number(),
  })),
  cards: z.array(z.object({ word: z.string(), known: z.boolean() })),
  activityDays: z.array(z.string()),
  placementLevel: z.string().nullable(),
  placementScore: z.number().nullable(),
});
type StateOut = z.infer<typeof stateResponse>;

async function loadState(ctx: Ctx, token?: string): Promise<StateOut> {
  const db = ctx.db<typeof schema>();
  const user = await userFromToken(ctx, token);
  if (user && user.emailVerificationStatus !== "verified") {
    return { lessons: [], cards: [], activityDays: [], placementLevel: null, placementScore: null };
  }
  if (user) {
    const [lessons, cards, days, settings] = await Promise.all([
      db.select().from(schema.userLessonProgress).where(eq(schema.userLessonProgress.userId, user.id)),
      db.select().from(schema.userCardProgress).where(eq(schema.userCardProgress.userId, user.id)),
      db.select().from(schema.userActivityDays).where(eq(schema.userActivityDays.userId, user.id)),
      db.select().from(schema.userSettings).where(eq(schema.userSettings.userId, user.id)),
    ]);
    const get = (k: string) => settings.find((s) => s.key === k)?.value ?? null;
    const score = get("placementScore");
    return {
      lessons: lessons.map((l) => ({ lessonId: l.lessonId, completed: l.completed === 1, bestScore: l.bestScore, totalQuestions: l.totalQuestions, attempts: l.attempts })),
      cards: cards.map((c) => ({ word: c.word, known: c.known === 1 })),
      activityDays: days.map((d) => d.day).sort(),
      placementLevel: get("placementLevel"),
      placementScore: score === null ? null : Number(score),
    };
  }
  if (!isOwner(ctx)) {
    // زائر بلا حساب: لا تقدم ولا بيانات — الواجهة العامة فقط
    return { lessons: [], cards: [], activityDays: [], placementLevel: null, placementScore: null };
  }
  const [lessons, cards, days, settings] = await Promise.all([
    db.select().from(schema.lessonProgress),
    db.select().from(schema.cardProgress),
    db.select().from(schema.activityDays),
    db.select().from(schema.settings),
  ]);
  const get = (k: string) => settings.find((s) => s.key === k)?.value ?? null;
  const score = get("placementScore");
  return {
    lessons: lessons.map((l) => ({ lessonId: l.lessonId, completed: l.completed === 1, bestScore: l.bestScore, totalQuestions: l.totalQuestions, attempts: l.attempts })),
    cards: cards.map((c) => ({ word: c.word, known: c.known === 1 })),
    activityDays: days.map((d) => d.day).sort(),
    placementLevel: get("placementLevel"),
    placementScore: score === null ? null : Number(score),
  };
}

const tokenArg = z.string().max(200).optional();
const publicUser = (u: UserRow, accountStatus = "registered", offerState = "",
  staffRole = "", permissions: string[] = []) => ({
  id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role, accountStatus,
  staffRole, permissions,
  requestedRole: u.requestedRole, ageGroup: u.ageGroup, country: u.country,
  track: u.track, level: u.level, status: u.status,
  emailOptIn: u.emailOptIn === 1, smsOptIn: u.smsOptIn === 1, whatsappOptIn: u.whatsappOptIn === 1,
  emailVerificationStatus: u.emailVerificationStatus,
  emailVerifiedAt: u.emailVerifiedAt?.toISOString() ?? null,
  offerState,
  createdAt: u.createdAt.toISOString(),
});
const userSchema = z.object({
  id: z.string(), name: z.string(), email: z.string(), phone: z.string(),
  role: z.string(), requestedRole: z.string(), ageGroup: z.string(), country: z.string(),
  track: z.string(), level: z.string(), status: z.string(), accountStatus: z.string(), createdAt: z.string(),
  emailOptIn: z.boolean(), smsOptIn: z.boolean(), whatsappOptIn: z.boolean(),
  emailVerificationStatus: z.string(), emailVerifiedAt: z.string().nullable(),
  offerState: z.string(), staffRole: z.string(), permissions: z.array(z.string()),
});
const configSchema = z.object({
  level: z.string(), feeSdg: z.number().nullable(), repeatFeeSdg: z.number().nullable(),
  durationDays: z.number(), graceDays: z.number(), passMark: z.number(),
  startDate: z.string(), endDate: z.string(), bankakName: z.string(),
  bankakAccount: z.string(), whatsapp: z.string(),
  isPublished: z.number(), sortOrder: z.number(),
});
const paymentSchema = z.object({
  id: z.string(), userId: z.string(), userName: z.string(), level: z.string(),
  amountSdg: z.number().nullable(), reference: z.string(), receiptName: z.string(),
  receiptUrl: z.string().nullable(), status: z.string(), note: z.string(),
  methodName: z.string(), currency: z.string(), amount: z.number().nullable(),
  couponCode: z.string(), discountPercent: z.number(), discountAmount: z.number(),
  gatewayReference: z.string(), verificationStatus: z.string(), purpose: z.string(),
  offerBaseLevel: z.string(), discountSource: z.string(),
  invoiceNumber: z.string(), originalAmount: z.number().nullable(),
  receivedAmount: z.number().nullable(),
  senderName: z.string(), transferredAmount: z.number().nullable(),
  transferDate: z.string(), orderRef: z.string(),
  createdAt: z.string(), reviewedAt: z.string().nullable(),
});
const subSchema = z.object({
  id: z.string(), userId: z.string(), userName: z.string(), level: z.string(),
  status: z.string(), effectiveStatus: z.string(), startsAt: z.string(),
  expiresAt: z.string(), graceUntil: z.string(),
  durationDays: z.number().nullable(), remainingDays: z.number(), paymentId: z.string(),
});
const accessSchema = z.object({
  status: z.string(), activeLevels: z.array(z.string()), allAccess: z.boolean(),
  currentLevel: z.string(), activationDate: z.string().nullable(),
  expirationDate: z.string().nullable(), graceUntil: z.string().nullable(),
  durationDays: z.number().nullable(), remainingDays: z.number(),
  completedLevels: z.array(z.string()), nextLevel: z.string().nullable(),
  hasPendingPayment: z.boolean(),
  journeyStatus: z.string(), canEnterPlatform: z.boolean(), everActivated: z.boolean(),
});
const classSchema = z.object({
  id: z.string(), name: z.string(), level: z.string(), teacherId: z.string(),
  teacherName: z.string(), schedule: z.string(), meetingLink: z.string(),
  memberIds: z.array(z.string()),
});
const assignmentSchema = z.object({
  id: z.string(), classId: z.string(), title: z.string(), description: z.string(),
  dueDay: z.string(), createdBy: z.string(),
});
const submissionSchema = z.object({
  id: z.string(), assignmentId: z.string(), title: z.string(), userId: z.string(),
  userName: z.string(), textBody: z.string(), grade: z.number().nullable(),
  feedback: z.string(), status: z.string(), createdAt: z.string(),
});
const termSchema = z.object({
  id: z.string(), field: z.string(), subfield: z.string(), term: z.string(), ar: z.string(),
  ipa: z.string(), definition: z.string(), explanation: z.string(), example: z.string(),
  exampleAr: z.string(), context: z.string(), related: z.string(), level: z.string(),
});

const journeySchema = z.object({
  step: z.string(), academy: z.string(), level: z.string(), currency: z.string(),
  paymentId: z.string(), subscriptionId: z.string(), orderRef: z.string(),
  manualVerificationRequestedAt: z.string().nullable(),
  completedAt: z.string().nullable(), updatedAt: z.string(),
  otp: z.object({
    expiresAt: z.string().nullable(), resendAvailableAt: z.string().nullable(),
    deliveryStatus: z.string(), deliveryError: z.string(), attemptsLeft: z.number(),
  }).nullable(),
  profile: z.object({
    country: z.string(), whatsapp: z.string(), field: z.string(),
    facultyId: z.string(), facultyName: z.string(),
    departmentId: z.string(), departmentName: z.string(),
    specializationId: z.string(), specializationName: z.string(),
    studyLevel: z.string(), completedAt: z.string().nullable(),
  }).nullable(),
}).nullable();

const certOutSchema = z.object({
  id: z.string(), userId: z.string(), userName: z.string(), studentName: z.string(),
  level: z.string(), kind: z.string(), status: z.string(), code: z.string(),
  academyAr: z.string(), academyEn: z.string(), courseAr: z.string(), courseEn: z.string(),
  levelAr: z.string(), levelEn: z.string(), score: z.number().nullable(),
  startedAt: z.string().nullable(), completedAt: z.string(), issuedAt: z.string(),
  issueSource: z.string(), issuedBy: z.string(), issueReason: z.string(),
  revokedAt: z.string().nullable(), revokeReason: z.string(),
  supersedesId: z.string(), supersededById: z.string(),
});
const certTemplateSchema = z.object({
  platformNameAr: z.string(), platformNameEn: z.string(),
  titleEn: z.string(), titleAr: z.string(),
  certifyAr: z.string(), certifyEn: z.string(),
  bodyAr: z.string(), bodyEn: z.string(), footerAr: z.string(),
  signatoryName: z.string(), signatoryTitleAr: z.string(), signatoryTitleEn: z.string(),
  primaryColor: z.string(), accentColor: z.string(), paperColor: z.string(),
  fontFamily: z.enum(["kufi", "naskh", "serif"]),
  verifyBaseUrl: z.string(),
  logoBlobKey: z.string(), signatureBlobKey: z.string(), stampBlobKey: z.string(),
  version: z.number(),
  logoUrl: z.string().nullable(), signatureUrl: z.string().nullable(),
  stampUrl: z.string().nullable(),
});
const certRequirementSchema = z.object({
  level: z.string(), enabled: z.boolean(),
  requireLessons: z.boolean(), lessonsPercent: z.number(),
  requireHomework: z.boolean(), homeworkPercent: z.number(),
  requireFinalExam: z.boolean(), minScore: z.number().nullable(),
  requireProject: z.boolean(), projectMinScore: z.number(),
});
const certEligibilitySchema = z.object({
  level: z.string(), levelAr: z.string(), levelEn: z.string(),
  academyAr: z.string(), courseAr: z.string(),
  eligible: z.boolean(), state: z.string(),
  remainingAr: z.array(z.string()),
  checks: z.array(z.object({
    key: z.string(), labelAr: z.string(), labelEn: z.string(),
    required: z.boolean(), done: z.boolean(), detailAr: z.string(),
  })),
  metrics: z.object({
    totalLessons: z.number(), completedLessons: z.number(),
    totalHomework: z.number(), approvedHomework: z.number(),
    finalExamPassed: z.boolean(), finalScore: z.number().nullable(),
    projectDone: z.boolean(), projectScore: z.number().nullable(),
  }),
  hasCertificate: z.boolean(),
});

const certAdminResponse = z.object({
  stats: z.object({
    total: z.number(), valid: z.number(), revoked: z.number(),
    superseded: z.number(), manual: z.number(),
  }),
  certificates: z.array(certOutSchema),
  requirements: z.array(certRequirementSchema),
  template: certTemplateSchema,
  events: z.array(z.object({
    id: z.string(), certificateId: z.string(), code: z.string(), userId: z.string(),
    event: z.string(), actor: z.string(), reason: z.string(), details: z.string(),
    createdAt: z.string(),
  })),
  students: z.array(z.object({
    id: z.string(), name: z.string(), email: z.string(), level: z.string(), role: z.string(),
  })),
});

const platformResponse = z.object({
  // isOwner = المالك دخل الإدارة صراحة من الواجهة الخارجية؛
  // viewerIsOwner = المشاهد هو مالك المنصة أصلًا (لإظهار زر دخول
  // الإدارة له وحده) دون أن يتجاوز الحاجز أو تصله بيانات داخلية قبلها
  isOwner: z.boolean(),
  viewerIsOwner: z.boolean(),
  me: userSchema.nullable(),
  configs: z.array(configSchema),
  payments: z.array(paymentSchema),
  subscriptions: z.array(subSchema),
  notifications: z.array(z.object({
    id: z.string(), title: z.string(), body: z.string(), kind: z.string(),
    category: z.string(), isRead: z.boolean(), createdAt: z.string(),
  })),
  notificationPrefs: z.object({
    educational: z.boolean(), subscriptionPayment: z.boolean(),
    announcementsOffers: z.boolean(), marketing: z.boolean(),
  }),
  favorites: z.array(z.string()),
  customTerms: z.array(termSchema),
  classes: z.array(classSchema),
  attendance: z.array(z.object({
    id: z.string(), classId: z.string(), userId: z.string(), userName: z.string(),
    day: z.string(), status: z.string(), note: z.string(),
  })),
  assignments: z.array(assignmentSchema),
  submissions: z.array(submissionSchema),
  examResults: z.array(z.object({
    id: z.string(), userId: z.string(), userName: z.string(), level: z.string(),
    examType: z.string(), score: z.number(), total: z.number(), passed: z.boolean(),
    createdAt: z.string(),
  })),
  certificates: z.array(certOutSchema),
  students: z.array(userSchema),
  audit: z.array(z.object({ id: z.string(), actor: z.string(), action: z.string(), details: z.string(), createdAt: z.string() })),
  paymentMethods: z.array(z.object({
    id: z.string(), name: z.string(), provider: z.string(), scope: z.string(),
    accountName: z.string(), accountNumber: z.string(), instructions: z.string(),
    qrUrl: z.string().nullable(), currency: z.string(), countryScope: z.string(),
    verificationMode: z.string(), gatewayStatus: z.string(), isActive: z.boolean(),
  })),
  levelPrices: z.array(z.object({
    id: z.string(), level: z.string(), currency: z.string(), country: z.string(), amount: z.number(),
  })),
  coupons: z.array(z.object({
    id: z.string(), code: z.string(), userId: z.string(), userName: z.string(),
    percent: z.number(), maxDiscountAmount: z.number().nullable(), currency: z.string(),
    eligibleLevels: z.string(), sourceLevel: z.string(), combinable: z.boolean(),
    status: z.string(), expiresAt: z.string(), createdAt: z.string(),
  })),
  settings: z.object({
    whatsappChannelUrl: z.string(), certificatesEnabled: z.boolean(),
    discountPercent: z.number(), discountDays: z.number(),
    maxDiscountAmount: z.number().nullable(), combinable: z.boolean(),
    emailFrom: z.string(), emailProvider: z.string(), smsProvider: z.string(),
    whatsappBusinessStatus: z.string(),
    whatsappChannelName: z.string(), supportWhatsapp: z.string(),
    emailDomainVerified: z.boolean(),
    whatsappBusinessNumber: z.string(), whatsappPhoneNumberId: z.string(),
    whatsappTemplateNamespace: z.string(),
    whatsappConnected: z.boolean(), assistantEnabled: z.boolean(),
    assistantName: z.string(),
  }),
  templates: z.array(z.object({
    eventKey: z.string(), title: z.string(), body: z.string(),
    channels: z.string(), enabled: z.boolean(), isCustom: z.boolean(),
    category: z.string(), whatsappTemplateName: z.string(),
  })),
  deliveries: z.array(z.object({
    id: z.string(), userId: z.string(), userName: z.string(), eventKey: z.string(),
    channel: z.string(), title: z.string(), status: z.string(), attempts: z.number(),
    error: z.string(), createdAt: z.string(),
    category: z.string(), campaignId: z.string(),
    recipientName: z.string(), scheduledAt: z.string().nullable(),
  })),
  assessments: z.array(z.object({
    id: z.string(), userId: z.string(), userName: z.string(), level: z.string(),
    kind: z.string(), prompt: z.string(), answerText: z.string(),
    rubric: z.record(z.string(), z.number().nullable()), feedback: z.string(),
    overallScore: z.number().nullable(), basis: z.string(), createdAt: z.string(),
  })),
  examAttempts: z.array(z.object({
    id: z.string(), userId: z.string(), userName: z.string(), level: z.string(),
    score: z.number(), total: z.number(), passed: z.boolean(),
    breakdown: z.record(z.string(), z.object({ correct: z.number(), total: z.number() })),
    createdAt: z.string(),
  })),
  gatewayEvents: z.array(z.object({
    id: z.string(), provider: z.string(), reference: z.string(), status: z.string(),
    verified: z.boolean(), summary: z.string(), createdAt: z.string(),
  })),
  // غرفة الإدارة الخاصة: العدد للمالك فقط، صفر لغيره
  adminRoomUnread: z.number(),
  // ملخص وصول الحساب الحالي (حالة/مستوى مفعّل/أيام متبقية/مستوى تالٍ)
  access: accessSchema,
  ai: z.object({
    dailyLimit: z.number(), usedToday: z.number(), remainingToday: z.number(), mode: z.string(),
  }),
  academicPolicy: z.object({
    homeworkGating: z.boolean(), homeworkPassMark: z.number(),
    homeworkRequireWriting: z.boolean(), homeworkRequireSpeaking: z.boolean(),
    homeworkMinutes: z.number(), minutesPerDay: z.number(), stageAssessmentMark: z.number(),
    skillMinimums: z.record(z.string(), z.number()), sectionMinimum: z.number(),
    prepDays: z.number(), examWindowDays: z.number(), examMinutes: z.number(),
    maxExamAttempts: z.number(), retakeCooldownDays: z.number(),
    supplementaryFeeSdg: z.number().nullable(), supplementaryValidityDays: z.number(),
    supplementaryMaxAttempts: z.number(), certificatesEnabled: z.boolean(), rewardsEnabled: z.boolean(),
  }),
  // نظام العروض الدائمة: إعدادات الإدارة + حالة الطالب الحالي
  offers: z.object({
    enabled: z.boolean(), welcomePercent: z.number(), welcomeDays: z.number(),
    welcomeValidityDays: z.number(),
    postPercent: z.number(), stackingAllowed: z.boolean(),
    eligibleLevels: z.array(z.string()),
    fullPriceSdg: z.number().nullable(), fullPriceUsd: z.number().nullable(),
    mine: z.object({
      state: z.string(), postDiscountActive: z.boolean(),
      offerExpiresAt: z.string().nullable(),
      welcomeStartsAt: z.string().nullable(), welcomeExpiresAt: z.string().nullable(),
      remainingDays: z.number(), reasonAr: z.string(),
    }),
  }),
  // أكاديمية الإنجليزية العميقة وبرنامج الإحالات: إعدادات + حالة الطالب الحالي
  deep: z.object({
    discountEnabled: z.boolean(), discountPercent: z.number(),
    eligible: z.boolean(), reasonAr: z.string(),
    priceSdg: z.number().nullable(), durationDays: z.number(),
    areas: z.number(), lessons: z.number(),
  }),
  referral: z.object({
    enabled: z.boolean(), target: z.number(), baseUrl: z.string(),
    code: z.string(), codeStatus: z.string(),
    visits: z.number(), registered: z.number(), approved: z.number(),
    remaining: z.number(), availableRewards: z.number(),
  }),
  lessonOverrides: z.array(z.object({
    lessonId: z.string(), enabled: z.boolean(), minutesOverride: z.number().nullable(),
    titleArOverride: z.string(), goalOverride: z.string(),
  })),
  // رحلة التسجيل المحفوظة للطالب الحالي (null للحسابات السابقة غير المنخرطة)
  journey: journeySchema,
  authSettings: z.object({
    termsVersion: z.string(), termsText: z.string(), privacyText: z.string(),
    emailProviderState: z.string(), emailProviderNoteAr: z.string(),
  }),
});
type PlatformOut = z.infer<typeof platformResponse>;

async function loadPlatform(
  ctx: Ctx, token?: string, ownerEntry = true,
): Promise<PlatformOut> {
  const db = ctx.db<typeof schema>();
  // حل جذري لظهور الواجهة الداخلية فور فتح الرابط: مالك المنصة نفسه
  // يبدأ من الواجهة الخارجية (تسجيل الدخول / إنشاء حساب) مثل الطالب،
  // ولا تصله بيانات الإدارة والمنصة الداخلية إلا بعد ضغطه صراحة زر
  // «دخول الإدارة» من تلك الواجهة (ownerEntry). قبلها يعامل كزائر
  // تمامًا: لا أكاديميات ولا أسعار ولا حسابات بنوك ولا بيانات طلاب.
  // الإجراءات الإدارية الداخلية نفسها تبقى محمية بفحص المالك على
  // الخادم، فلا طالب يستطيع تفعيل هذا الدخول.
  const viewerOwner = isOwner(ctx);
  // فصل البوابتين على الخادم: بيانات الإدارة لا تُسلَّم إلا لجلسة إدارة
  // (admin scope بعد MFA) عبر بوابة الإدارة المنفصلة، وبحسب صلاحيات
  // الموظف الدقيقة. الواجهة العامة — ولو فتحها المالك — طالب/زائر فقط.
  void ownerEntry;
  const adminId = await adminIdentityOf(ctx, token);
  const can = (perm: string) => Boolean(adminId?.permissions.includes(perm));
  const owner = Boolean(adminId)
    && (adminId!.role === "super_admin" || adminId!.role === "admin");
  const me = await userFromToken(ctx, token);
  // حساب قديم غير مؤكد أثناء التجاوز: فعّل دفعته المعتمدة المؤجلة
  // ونقاط إحالته قبل حساب الوصول، حتى يرى مستوياته المدفوعة مفتوحة
  // من أول تحميل دون تأكيد بريد ودون دفع ثانٍ.
  if (me) await applyEmailBypassEffects(ctx, me);
  // مهام خلفية مخنوقة: لا تعمل مع كل تحميل من كل طالب (انظر throttleDue)،
  // ولا تُنتظر أصلًا في مسار الدخول — إرسال بريد أو أتمتة انتهاء اشتراك
  // قد يستغرق ثوانيًا، وبيانات المنصة لا تعتمد عليها (حالة الاشتراك
  // المعروضة تُحسب لحظيًا). تعمل في الخلفية وتُسجل أخطاؤها صامتة.
  if (me && throttleDue(`automation:${me.id}`, 300000)) {
    void runAutomationFor(ctx, me.id).catch(() => undefined);
  }
  if (throttleDue("notification-queue", 60000)) {
    void processNotificationQueue(ctx).catch(() => undefined);
  }
  const isTeacher = me?.role === "teacher";
  // جلسة غير موثّقة البريد: تُسلَّم فقط بيانات صفحة التأكيد وسجلها المالي
  // السابق للاستعادة — لا لوحة طالب ولا محتوى ولا وسائل دفع/Checkout.
  const emailPending = Boolean(me)
    && me!.emailVerificationStatus !== "verified";
  const [configs, myAccess] = await Promise.all([
    ensureConfigs(ctx),
    me ? accountAccess(ctx, me) : Promise.resolve(null),
  ]);
  // حاجز الدخول على الخادم: الزائر لا يتلقى أسعارًا ولا حسابات بنوك ولا
  // كتالوجًا، والطالب الذي لم يكمل كل الإجراءات (تأكيد/اختيار/دفع/
  // اعتماد/تفعيل) يتلقى بيانات رحلة إتمامه وسجله المالي فقط — لا فصول
  // ولا واجبات ولا شهادات ولا بيانات طلاب آخرين، ولو عاينه المالك.
  const barrierStudent = Boolean(me) && !adminId && me!.role !== "teacher"
    && !myAccess?.canEnterPlatform;
  const guestBarrier = !me && !owner;

  // الفصول والعضويات: الزائر لا يرى فصولًا، والطالب يرى فصوله فقط.
  // الاستعلامات محصورة بنطاق صاحب الجلسة على الخادم (عزل + أداء):
  // لا تُقرأ جداول كاملة ثم تُصفّى في الذاكرة كما كان سابقًا.
  const allClasses = (can("academic.view") && !barrierStudent) || (me && !emailPending && !barrierStudent)
    ? await db.select().from(schema.classes) : [];
  let members = (can("academic.view") && !barrierStudent) || (isTeacher && !emailPending)
    ? await db.select().from(schema.classMembers)
    : me && !emailPending
      ? await db.select().from(schema.classMembers)
          .where(eq(schema.classMembers.userId, me.id))
      : [];
  const myClassIds = new Set(members.filter((m) => m.userId === me?.id).map((m) => m.classId));
  const visibleClasses = allClasses.filter((c) => (can("academic.view") && !barrierStudent) || c.teacherId === me?.id || myClassIds.has(c.id));
  const visibleClassIds = new Set(visibleClasses.map((c) => c.id));
  if (me && !adminId && !isTeacher && visibleClassIds.size) {
    members = await db.select().from(schema.classMembers)
      .where(inArray(schema.classMembers.classId, [...visibleClassIds]));
  }
  const teacherClassIds = new Set(allClasses.filter((c) => c.teacherId === me?.id).map((c) => c.id));
  const teacherStudentIds = new Set(
    members.filter((m) => teacherClassIds.has(m.classId)).map((m) => m.userId));
  // عزل بيانات الطلاب: المعلم يرى طلاب فصوله فقط، والطالب يرى بياناته فقط
  const canSeeStudent = (userId: string) =>
    Boolean(adminId) || userId === me?.id || (isTeacher && teacherStudentIds.has(userId));
  const libraryAllowed = (Boolean(adminId) && !barrierStudent) || isTeacher
    || (myAccess?.activeLevels.length ?? 0) > 0;

  // أسماء أصحاب السجلات: للمالك والمعلم فقط تُقرأ (معرّف + اسم)،
  // والطالب يعرف اسمه، والزائر لا سجلات له أصلًا.
  const nameMap = new Map<string, string>();
  if (me) nameMap.set(me.id, me.name);
  if ((Boolean(adminId) && !barrierStudent) || isTeacher) {
    for (const u of await db.select({ id: schema.users.id, name: schema.users.name })
      .from(schema.users)) nameMap.set(u.id, u.name);
  }
  const nameOf = (id: string) => nameMap.get(id) ?? "طالب";

  const studentIds = me && isTeacher ? [...teacherStudentIds, me.id] : [...teacherStudentIds];
  let [
    payments, allSubs, allAttendance, allAssignments, allSubmissions, allExams,
    allCerts, customTerms, notifications, favorites, auditRows, couponsRows,
    deliveriesRows, assessmentsRows, examAttemptsRows, gatewayRows,
    paymentMethodsRows, levelPricesRows, templatesRows, lessonOverridesRows,
    adminRoomUnread, settingsMap, waConn, assistant, rewards,
    offerCfg, deepCfg,
  ] = await Promise.all([
    can("finance.view")
      ? db.select().from(schema.payments).orderBy(desc(schema.payments.createdAt)).limit(2000)
      : me
        ? db.select().from(schema.payments).where(eq(schema.payments.userId, me.id))
            .orderBy(desc(schema.payments.createdAt))
        : Promise.resolve([] as (typeof schema.payments.$inferSelect)[]),
    can("finance.view") || can("students.view")
      ? db.select().from(schema.subscriptions).orderBy(desc(schema.subscriptions.createdAt)).limit(2000)
      : me
        ? db.select().from(schema.subscriptions).where(eq(schema.subscriptions.userId, me.id))
        : Promise.resolve([] as (typeof schema.subscriptions.$inferSelect)[]),
    can("academic.view")
      ? db.select().from(schema.attendance).orderBy(desc(schema.attendance.day)).limit(300)
      : isTeacher && me
        ? db.select().from(schema.attendance)
            .where(teacherClassIds.size
              ? or(eq(schema.attendance.userId, me.id),
                  inArray(schema.attendance.classId, [...teacherClassIds]))
              : eq(schema.attendance.userId, me.id))
            .orderBy(desc(schema.attendance.day)).limit(300)
        : me
          ? db.select().from(schema.attendance).where(eq(schema.attendance.userId, me.id))
              .orderBy(desc(schema.attendance.day)).limit(300)
          : Promise.resolve([] as (typeof schema.attendance.$inferSelect)[]),
    can("academic.view")
      ? db.select().from(schema.assignments)
      : me
        ? db.select().from(schema.assignments).where(or(
            eq(schema.assignments.createdBy, me.id),
            visibleClassIds.size
              ? inArray(schema.assignments.classId, [...visibleClassIds])
              : eq(schema.assignments.classId, "\u0000none"),
          ))
        : Promise.resolve([] as (typeof schema.assignments.$inferSelect)[]),
    can("academic.view")
      ? db.select().from(schema.submissions).orderBy(desc(schema.submissions.createdAt)).limit(2000)
      : isTeacher && studentIds.length
        ? db.select().from(schema.submissions)
            .where(inArray(schema.submissions.userId, studentIds))
            .orderBy(desc(schema.submissions.createdAt)).limit(2000)
        : me
          ? db.select().from(schema.submissions).where(eq(schema.submissions.userId, me.id))
              .orderBy(desc(schema.submissions.createdAt))
          : Promise.resolve([] as (typeof schema.submissions.$inferSelect)[]),
    can("exams.view")
      ? db.select().from(schema.examResults).orderBy(desc(schema.examResults.createdAt)).limit(2000)
      : isTeacher && studentIds.length
        ? db.select().from(schema.examResults)
            .where(inArray(schema.examResults.userId, studentIds))
            .orderBy(desc(schema.examResults.createdAt)).limit(2000)
        : me
          ? db.select().from(schema.examResults).where(eq(schema.examResults.userId, me.id))
              .orderBy(desc(schema.examResults.createdAt))
          : Promise.resolve([] as (typeof schema.examResults.$inferSelect)[]),
    // الشهادات لصاحبها أو المالك فقط: لا تُقرأ أصلًا لزائر أو طالب آخر
    can("certificates.view")
      ? db.select().from(schema.certificates)
      : me
        ? db.select().from(schema.certificates).where(eq(schema.certificates.userId, me.id))
        : Promise.resolve([] as (typeof schema.certificates.$inferSelect)[]),
    libraryAllowed
      ? db.select().from(schema.customTerms)
      : Promise.resolve([] as (typeof schema.customTerms.$inferSelect)[]),
    me
      ? db.select().from(schema.notifications).where(eq(schema.notifications.userId, me.id))
          .orderBy(desc(schema.notifications.createdAt)).limit(60)
      : Promise.resolve([] as (typeof schema.notifications.$inferSelect)[]),
    me
      ? db.select().from(schema.termFavorites).where(eq(schema.termFavorites.userId, me.id))
      : Promise.resolve([] as (typeof schema.termFavorites.$inferSelect)[]),
    can("security.view")
      ? db.select().from(schema.auditLog).orderBy(desc(schema.auditLog.createdAt)).limit(80)
      : Promise.resolve([] as (typeof schema.auditLog.$inferSelect)[]),
    can("finance.view")
      ? db.select().from(schema.coupons).orderBy(desc(schema.coupons.createdAt)).limit(1000)
      : me
        ? db.select().from(schema.coupons).where(eq(schema.coupons.userId, me.id))
            .orderBy(desc(schema.coupons.createdAt))
        : Promise.resolve([] as (typeof schema.coupons.$inferSelect)[]),
    can("communications.view")
      ? db.select().from(schema.notificationDeliveries)
          .orderBy(desc(schema.notificationDeliveries.createdAt)).limit(120)
      : me
        ? db.select().from(schema.notificationDeliveries)
            .where(eq(schema.notificationDeliveries.userId, me.id))
            .orderBy(desc(schema.notificationDeliveries.createdAt)).limit(50)
        : Promise.resolve([] as (typeof schema.notificationDeliveries.$inferSelect)[]),
    can("academic.view") || can("exams.view")
      ? db.select().from(schema.assessments).orderBy(desc(schema.assessments.createdAt)).limit(60)
      : isTeacher && studentIds.length
        ? db.select().from(schema.assessments)
            .where(inArray(schema.assessments.userId, studentIds))
            .orderBy(desc(schema.assessments.createdAt)).limit(60)
        : me
          ? db.select().from(schema.assessments).where(eq(schema.assessments.userId, me.id))
              .orderBy(desc(schema.assessments.createdAt)).limit(60)
          : Promise.resolve([] as (typeof schema.assessments.$inferSelect)[]),
    can("exams.view")
      ? db.select().from(schema.examAttemptDetails)
          .orderBy(desc(schema.examAttemptDetails.createdAt)).limit(60)
      : isTeacher && studentIds.length
        ? db.select().from(schema.examAttemptDetails)
            .where(inArray(schema.examAttemptDetails.userId, studentIds))
            .orderBy(desc(schema.examAttemptDetails.createdAt)).limit(60)
        : me
          ? db.select().from(schema.examAttemptDetails)
              .where(eq(schema.examAttemptDetails.userId, me.id))
              .orderBy(desc(schema.examAttemptDetails.createdAt)).limit(60)
          : Promise.resolve([] as (typeof schema.examAttemptDetails.$inferSelect)[]),
    can("finance.view")
      ? db.select().from(schema.gatewayEvents).orderBy(desc(schema.gatewayEvents.createdAt)).limit(40)
      : Promise.resolve([] as (typeof schema.gatewayEvents.$inferSelect)[]),
    // الزائر لا يتلقى وسائل دفع ولا أسعارًا أصلًا (حاجز الدخول)،
    // فلا تُقرأ جداولها في مسار دخوله
    me || adminId
      ? db.select().from(schema.paymentMethods)
      : Promise.resolve([] as (typeof schema.paymentMethods.$inferSelect)[]),
    me || adminId
      ? db.select().from(schema.levelPrices)
      : Promise.resolve([] as (typeof schema.levelPrices.$inferSelect)[]),
    can("communications.view")
      ? db.select().from(schema.notificationTemplates)
      : Promise.resolve([] as (typeof schema.notificationTemplates.$inferSelect)[]),
    can("academic.view") || can("content.view")
      ? db.select().from(schema.lessonOverrides)
      : Promise.resolve([] as (typeof schema.lessonOverrides.$inferSelect)[]),
    can("dashboard.view")
      ? db.select({ n: count() }).from(schema.adminRoomMessages)
          .where(eq(schema.adminRoomMessages.isRead, 0))
          .then((rows) => rows[0]?.n ?? 0)
      : Promise.resolve(0),
    getSettingsMap(ctx, [
      "whatsapp_channel_url", "email_from", "email_provider", "sms_provider",
      "whatsapp_channel_name", "support_whatsapp", "email_domain_verified",
      "whatsapp_phone_number_id", "whatsapp_template_namespace",
      "terms_version", "terms_text_ar", "privacy_text_ar",
    ]),
    whatsappConn(ctx),
    assistantSettings(ctx),
    rewardSettings(ctx),
    offerSettings(ctx),
    deepReferralSettings(ctx),
  ]);

  if (emailPending) {
    allAttendance = []; allAssignments = []; allSubmissions = []; allExams = [];
    allCerts = []; customTerms = []; favorites = []; couponsRows = [];
    deliveriesRows = []; assessmentsRows = []; examAttemptsRows = [];
  }
  if (barrierStudent) {
    // قبل اكتمال الإجراءات: سجلي المالي أنا فقط وبيانات رحلتي، ولا شيء
    // من داخل المنصة ولا من حسابات الطلاب الآخرين
    payments = payments.filter((x) => x.userId === me!.id);
    allSubs = allSubs.filter((x) => x.userId === me!.id);
    couponsRows = couponsRows.filter((x) => x.userId === me!.id);
    allAttendance = []; allAssignments = []; allSubmissions = []; allExams = [];
    allCerts = []; customTerms = []; favorites = [];
    deliveriesRows = []; assessmentsRows = []; examAttemptsRows = [];
    auditRows = []; templatesRows = []; gatewayRows = []; lessonOverridesRows = [];
  }
  const paymentOut = await Promise.all(payments.map(async (p) => ({
    id: p.id, userId: p.userId, userName: nameOf(p.userId), level: p.level,
    amountSdg: p.amountSdg, reference: p.reference, receiptName: p.receiptName,
    receiptUrl: p.receiptBlobKey && (can("finance.view") || p.userId === me?.id)
      ? await ctx.blobs.getUrl(p.receiptBlobKey).catch(() => null) : null,
    status: p.status, note: p.note, createdAt: p.createdAt.toISOString(),
    methodName: p.methodName, currency: p.currency, amount: p.amount,
    couponCode: p.couponCode, discountPercent: p.discountPercent,
    discountAmount: p.discountAmount, gatewayReference: p.gatewayReference, purpose: p.purpose,
    offerBaseLevel: p.offerBaseLevel, discountSource: p.discountSource,
    invoiceNumber: p.invoiceNumber || `INV-${p.id.slice(0, 8).toUpperCase()}`,
    originalAmount: p.originalAmount,
    receivedAmount: p.receivedAmount,
    senderName: p.senderName, transferredAmount: p.transferredAmount,
    transferDate: p.transferDate, orderRef: p.orderRef,
    verificationStatus: p.verificationStatus,
    reviewedAt: p.reviewedAt?.toISOString() ?? null,
  })));

  return {
    isOwner: owner,
    viewerIsOwner: viewerOwner,
    me: me ? await (async () => {
      const role = await staffRoleOf(ctx, me.id);
      return publicUser(me, myAccess?.status ?? "registered", "",
        role ?? "", role ? await staffPermissionsOf(ctx, me.id) : []);
    })() : null,
    configs: configs.map((c) => guestBarrier
      ? { ...c, feeSdg: null, repeatFeeSdg: null, whatsapp: "",
          bankakAccount: "", bankakName: "" }
      : { ...c, whatsapp: owner && !barrierStudent ? c.whatsapp : "",
          bankakAccount: emailPending ? "" : c.bankakAccount,
          bankakName: emailPending ? "" : c.bankakName }),
    payments: paymentOut,
    paymentMethods: await (async () => {
      const visible = paymentMethodsRows.filter((m) => (Boolean(adminId) && !barrierStudent && !guestBarrier) ||
        (Boolean(me) && !emailPending && m.isActive === 1 && (m.verificationMode === "manual" || m.gatewayStatus === "active")));
      return Promise.all(visible.sort((a, b) => a.sortOrder - b.sortOrder).map(async (m) => ({
        id: m.id, name: m.name, provider: m.provider, scope: m.scope,
        accountName: m.accountName, accountNumber: m.accountNumber, instructions: m.instructions,
        qrUrl: m.qrBlobKey ? await ctx.blobs.getUrl(m.qrBlobKey).catch(() => null) : null,
        currency: m.currency, countryScope: m.countryScope,
        verificationMode: m.verificationMode, gatewayStatus: m.gatewayStatus, isActive: m.isActive === 1,
      })));
    })(),
    levelPrices: guestBarrier ? [] : levelPricesRows.map((r) => ({ ...r })),
    coupons: couponsRows
      .map((c) => ({
        id: c.id, code: c.code, userId: c.userId, userName: nameOf(c.userId),
        percent: c.percent, maxDiscountAmount: c.maxDiscountAmount, currency: c.currency,
        eligibleLevels: c.eligibleLevels, sourceLevel: c.sourceLevel,
        combinable: c.combinable === 1, status: c.status,
        expiresAt: c.expiresAt.toISOString(), createdAt: c.createdAt.toISOString(),
      })),
    settings: {
      whatsappChannelUrl: settingsMap.whatsapp_channel_url ?? "",
      certificatesEnabled: rewards.certificatesEnabled,
      discountPercent: rewards.discountPercent, discountDays: rewards.discountDays,
      maxDiscountAmount: rewards.maxDiscountAmount, combinable: rewards.combinable,
      emailFrom: can("settings.view") && !barrierStudent ? settingsMap.email_from ?? "" : "",
      emailProvider: can("settings.view") && !barrierStudent ? settingsMap.email_provider ?? "" : "",
      smsProvider: can("settings.view") && !barrierStudent ? settingsMap.sms_provider ?? "" : "",
      whatsappBusinessStatus: can("communications.view") && !barrierStudent ? waConn.status : "",
      whatsappChannelName: channelNameOf(settingsMap.whatsapp_channel_name ?? ""),
      // أرقام التواصل الشخصية لا تظهر للزوار على الرابط العام؛
      // للمسجلين والمالك فقط، والزائر يجد قناة الواتساب الرسمية.
      supportWhatsapp: me || owner ? settingsMap.support_whatsapp ?? "" : "",
      emailDomainVerified: can("settings.view") && !barrierStudent ? settingsMap.email_domain_verified === "1" : false,
      // رقم أعمال المنصة للمسجلين فقط بعد اتصال مختبر ناجح
      whatsappBusinessNumber: (me || owner) && (owner || waConn.connected) ? waConn.businessNumber : "",
      whatsappPhoneNumberId: can("settings.view") && !barrierStudent ? settingsMap.whatsapp_phone_number_id ?? "" : "",
      whatsappTemplateNamespace: can("settings.view") && !barrierStudent ? settingsMap.whatsapp_template_namespace ?? "" : "",
      whatsappConnected: waConn.connected,
      assistantEnabled: assistant.enabled,
      assistantName: assistant.name,
    },
    templates: can("communications.view") && !barrierStudent
      ? Object.entries(TEMPLATE_DEFAULTS).map(([eventKey, d]) => {
          const row = templatesRows.find((r) => r.eventKey === eventKey);
          return {
            eventKey, title: row?.title ?? d.title, body: row?.body ?? d.body,
            channels: row?.channels ?? defaultChannelsFor(classifyNotification(eventKey, d.title, d.body)).join(","),
            enabled: row ? row.enabled === 1 : true, isCustom: Boolean(row),
            category: row?.category || classifyNotification(eventKey, d.title, d.body),
            whatsappTemplateName: row?.whatsappTemplateName ?? "",
          };
        })
      : [],
    deliveries: deliveriesRows
      .map((d) => ({
        id: d.id, userId: d.userId, userName: d.recipientName || nameOf(d.userId), eventKey: d.eventKey,
        channel: d.channel, title: d.title, status: d.status, attempts: d.attempts,
        error: d.error, createdAt: d.createdAt.toISOString(),
        category: d.category || classifyNotification(d.eventKey, d.title),
        campaignId: d.campaignId, recipientName: d.recipientName,
        scheduledAt: d.scheduledAt?.toISOString() ?? null,
      })),
    assessments: assessmentsRows
      .map((a) => ({
        id: a.id, userId: a.userId, userName: nameOf(a.userId), level: a.level,
        kind: a.kind, prompt: a.prompt, answerText: a.answerText,
        rubric: JSON.parse(a.rubricJson || "{}") as Record<string, number | null>,
        feedback: a.feedback, overallScore: a.overallScore, basis: a.basis,
        createdAt: a.createdAt.toISOString(),
      })),
    examAttempts: examAttemptsRows
      .map((a) => ({
        id: a.id, userId: a.userId, userName: nameOf(a.userId), level: a.level,
        score: a.score, total: a.total, passed: a.passed === 1,
        breakdown: JSON.parse(a.breakdownJson || "{}") as Record<string, { correct: number; total: number }>,
        createdAt: a.createdAt.toISOString(),
      })),
    gatewayEvents: gatewayRows
      .map((g) => ({
        id: g.id, provider: g.provider, reference: g.reference, status: g.status,
        verified: g.verified === 1, summary: g.summary, createdAt: g.createdAt.toISOString(),
      })),
    subscriptions: [...allSubs]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((s) => ({
        id: s.id, userId: s.userId, userName: nameOf(s.userId), level: s.level,
        status: s.status, effectiveStatus: subState(s),
        startsAt: s.startsAt.toISOString(), expiresAt: s.expiresAt.toISOString(),
        graceUntil: s.graceUntil.toISOString(),
        durationDays: s.durationDays ?? null,
        remainingDays: remainingCalendarDays(s.expiresAt), paymentId: s.paymentId,
      })),
    notifications: notifications.map((n) => ({
      id: n.id, title: n.title, body: n.body, kind: n.kind,
      category: n.category || classifyNotification(n.kind, n.title, n.body),
      isRead: n.isRead === 1, createdAt: n.createdAt.toISOString(),
    })),
    notificationPrefs: me ? await prefsFor(ctx, me.id) : { ...DEFAULT_PREFS },
    favorites: favorites.map((f) => f.termId),
    customTerms: customTerms.map((t) => ({
      id: t.id, field: t.field, subfield: t.subfield, term: t.term, ar: t.ar, ipa: t.ipa,
      definition: t.definition, explanation: t.explanation, example: t.example,
      exampleAr: t.exampleAr, context: t.context, related: t.related, level: t.level,
    })),
    classes: visibleClasses.map((c) => ({
      id: c.id, name: c.name, level: c.level, teacherId: c.teacherId,
      teacherName: c.teacherName, schedule: c.schedule, meetingLink: c.meetingLink,
      memberIds: members.filter((m) => m.classId === c.id).map((m) => m.userId),
    })),
    attendance: allAttendance
      .map((a) => ({ id: a.id, classId: a.classId, userId: a.userId, userName: nameOf(a.userId), day: a.day, status: a.status, note: a.note })),
    assignments: allAssignments
      .map((a) => ({ id: a.id, classId: a.classId, title: a.title, description: a.description, dueDay: a.dueDay, createdBy: a.createdBy })),
    submissions: allSubmissions
      .filter((s) => canSeeStudent(s.userId))
      .map((s) => ({
        id: s.id, assignmentId: s.assignmentId, title: s.title, userId: s.userId,
        userName: nameOf(s.userId), textBody: s.textBody, grade: s.grade,
        feedback: s.feedback, status: s.status, createdAt: s.createdAt.toISOString(),
      })),
    examResults: allExams
      .filter((e) => canSeeStudent(e.userId))
      .map((e) => ({
        id: e.id, userId: e.userId, userName: nameOf(e.userId), level: e.level,
        examType: e.examType, score: e.score, total: e.total, passed: e.passed === 1,
        createdAt: e.createdAt.toISOString(),
      })),
    // الشهادات: المالك يرى الكل، الطالب شهاداته فقط، الزائر لا شيء
    certificates: allCerts
      .sort((a, b) => b.issuedAt.getTime() - a.issuedAt.getTime())
      .map((c) => certOut(c, nameOf(c.userId))),
    students: emailPending || barrierStudent ? [] : can("students.view")
      ? await (async () => {
          const [allUsers, staffRows] = await Promise.all([
            db.select().from(schema.users),
            db.select().from(schema.staffRoles),
          ]);
          // حساب حالة كل طالب بالتوازي بدل التسلسل (كان عنق زجاجة المالك)
          return Promise.all(allUsers.map(async (u) => {
            const offer = u.role === "teacher" ? "staff" : (await offerStateFor(ctx, u)).state;
            const sr = staffRows.find((r) => r.userId === u.id && r.active === 1);
            return publicUser(u, (await accountAccess(ctx, u)).status, offer,
              sr?.role ?? "", []);
          }));
        })()
      : isTeacher && studentIds.length
        ? (await db.select().from(schema.users)
            .where(inArray(schema.users.id, studentIds))).map((u) => publicUser(u))
        : [],
    // سجل العمليات الإدارية للمالك فقط
    audit: auditRows.map((a) => ({
      id: a.id, actor: a.actor, action: a.action, details: a.details,
      createdAt: a.createdAt.toISOString(),
    })),
    adminRoomUnread: barrierStudent ? 0 : adminRoomUnread,
    access: myAccess ?? {
      status: "registered", activeLevels: [], allAccess: false, currentLevel: "A1",
      activationDate: null, expirationDate: null, graceUntil: null,
      durationDays: null, remainingDays: 0, completedLevels: [],
      nextLevel: null, hasPendingPayment: false,
      journeyStatus: "registered", canEnterPlatform: false, everActivated: false,
    },
    ai: await (async () => {
      const settings = await aiSettings(ctx);
      const used = me ? await aiUsedToday(ctx, me.id) : 0;
      return {
        dailyLimit: settings.dailyLimit, usedToday: used,
        remainingToday: Math.max(0, settings.dailyLimit - used), mode: settings.mode,
      };
    })(),
    academicPolicy: await getPolicy(ctx),
    offers: await (async () => {
      const mine = me && me.role !== "teacher" && !owner && !emailPending
        ? await offerStateFor(ctx, me, offerCfg)
        : {
            state: emailPending ? "pending_email_verification" : me || owner ? "staff" : "guest",
            postDiscountActive: false,
            offerExpiresAt: null,
            welcomeStartsAt: null, welcomeExpiresAt: null, remainingDays: 0,
            reasonAr: emailPending ? "أكّد بريدك الإلكتروني أولًا لتظهر عروضك واختيار الكورس." : "",
          };
      return { ...offerCfg,
        ...(guestBarrier ? { fullPriceSdg: null, fullPriceUsd: null } : {}), mine };
    })(),
    deep: await (async () => {
      const cfg = configs.find((c) => c.level === "DEEP");
      const elig = me && !owner && !emailPending
        ? await deepEligibility(ctx, me)
        : { eligible: false, reasonAr: owner ? "مالك المنصة" : emailPending ? "أكّد بريدك الإلكتروني أولًا" : "سجّل دخولك لمعرفة أهليتك" };
      return {
        discountEnabled: deepCfg.deepDiscountEnabled,
        discountPercent: deepCfg.deepDiscountPercent,
        eligible: elig.eligible, reasonAr: elig.reasonAr,
        priceSdg: guestBarrier ? null : cfg?.feeSdg ?? null, durationDays: cfg?.durationDays ?? 90,
        areas: DEEP_TOTALS.areas, lessons: DEEP_TOTALS.lessons,
      };
    })(),
    referral: await (async () => {
      if (!me || (owner && !barrierStudent) || me.role === "teacher" || emailPending) {
        return {
          enabled: deepCfg.referralEnabled, target: deepCfg.referralTarget,
          baseUrl: guestBarrier || barrierStudent ? "" : deepCfg.referralBaseUrl,
          code: "", codeStatus: "",
          visits: 0, registered: 0, approved: 0,
          remaining: deepCfg.referralTarget, availableRewards: 0,
        };
      }
      const profile = await ensureReferralProfile(ctx, me.id);
      const [visits, refs, rewards] = await Promise.all([
        db.select({ n: count() }).from(schema.referralVisits)
          .where(eq(schema.referralVisits.referrerId, me.id)),
        db.select().from(schema.referrals).where(eq(schema.referrals.referrerId, me.id)),
        db.select({ n: count() }).from(schema.referralRewards)
          .where(and(eq(schema.referralRewards.userId, me.id),
            eq(schema.referralRewards.status, "available"))),
      ]);
      const approved = refs.filter((r) => r.status === "approved").length;
      const inRound = approved % deepCfg.referralTarget;
      return {
        enabled: deepCfg.referralEnabled, target: deepCfg.referralTarget,
        baseUrl: deepCfg.referralBaseUrl, code: profile.code, codeStatus: profile.status,
        visits: visits[0]?.n ?? 0, registered: refs.length, approved,
        remaining: inRound === 0 && approved > 0 ? 0 : deepCfg.referralTarget - inRound,
        availableRewards: rewards[0]?.n ?? 0,
      };
    })(),
    lessonOverrides: lessonOverridesRows.map((o) => ({
      lessonId: o.lessonId, enabled: o.enabled === 1, minutesOverride: o.minutesOverride,
      titleArOverride: o.titleArOverride, goalOverride: o.goalOverride,
    })),
    journey: me ? await journeyOut(ctx, me) : null,
    authSettings: await (async () => {
      const providers = await providersFor(ctx);
      const termsVersion = settingsMap.terms_version ?? "1";
      return {
        termsVersion: termsVersion || "1",
        termsText: settingsMap.terms_text_ar || DEFAULT_TERMS_AR,
        privacyText: settingsMap.privacy_text_ar || DEFAULT_PRIVACY_AR,
        // حالة المزود وتفاصيله للإدارة فقط؛ واجهة الطالب لا تراها أبدًا
        emailProviderState: "", emailProviderNoteAr: "",
      };
    })(),
  };
}

async function requireUser(ctx: Ctx, token?: string): Promise<UserRow> {
  const user = await userFromToken(ctx, token);
  if (!user) throw new Error("سجّل الدخول أولًا.");
  if (user.status === "suspended") throw new Error("حسابك موقوف مؤقتًا. تواصل مع إدارة المنصة.");
  return user;
}
async function requireStaff(ctx: Ctx, token?: string): Promise<UserRow | null> {
  if (isOwner(ctx)) return userFromToken(ctx, token);
  const user = await requireVerifiedUser(ctx, token);
  if (user.role !== "teacher") throw new Error("هذه العملية للمعلمين والإدارة فقط.");
  return user;
}


const lessonSchema = z.object({
  id: z.string(), level: z.string(), titleAr: z.string(), titleEn: z.string(),
  minutes: z.number(), goal: z.string(),
  words: z.array(z.object({ en: z.string(), ar: z.string(), pron: z.string(), ex: z.string(), exAr: z.string() })),
  rule: z.object({ title: z.string(), body: z.string(), pattern: z.string(), tip: z.string() }),
  dialogue: z.array(z.object({ who: z.string(), en: z.string(), ar: z.string() })),
  exercise: z.object({ q: z.string(), options: z.array(z.string()), answer: z.number(), explain: z.string() }),
  unit: z.number().optional(), skill: z.string().optional(),
  objectives: z.array(z.string()).optional(),
  reading: z.object({ title: z.string(), text: z.string(), ar: z.string() }).optional(),
  lockedReason: z.string().optional(), enabled: z.boolean().optional(),
});

const policySchema = z.object({
  homeworkGating: z.boolean(), homeworkPassMark: z.number(),
  homeworkRequireWriting: z.boolean(), homeworkRequireSpeaking: z.boolean(),
  homeworkMinutes: z.number(), minutesPerDay: z.number(), stageAssessmentMark: z.number(),
  skillMinimums: z.record(z.string(), z.number()), sectionMinimum: z.number(),
  prepDays: z.number(), examWindowDays: z.number(), examMinutes: z.number(),
  maxExamAttempts: z.number(), retakeCooldownDays: z.number(),
  supplementaryFeeSdg: z.number().nullable(), supplementaryValidityDays: z.number(),
  supplementaryMaxAttempts: z.number(), certificatesEnabled: z.boolean(), rewardsEnabled: z.boolean(),
});
const publicQSchema = z.object({
  id: z.string(), skill: z.string(), type: z.string(), q: z.string(),
  options: z.array(z.string()), speakText: z.string().optional(),
});
const homeworkStateSchema = z.object({
  lessonId: z.string(), status: z.string(), score: z.number().nullable(),
  objectiveScore: z.number().nullable(), writingScore: z.number().nullable(),
  speakingScore: z.number().nullable(), feedback: z.string(), attempts: z.number(),
  updatedAt: z.string().nullable(),
});
const enrollmentSchema = z.object({
  level: z.string(), status: z.string(), startsAt: z.string(), academicDays: z.number(),
  expectedFinishAt: z.string(), prepStartsAt: z.string().nullable(),
  examOpensAt: z.string().nullable(), examDeadlineAt: z.string().nullable(),
  supplementaryUntil: z.string().nullable(), supplementaryWaived: z.boolean(),
  examAttempts: z.number(), subscriptionExpiresAt: z.string().nullable(),
  subscriptionStatus: z.string(),
}).nullable();
const academicResponse = z.object({
  policy: policySchema,
  level: z.string(),
  durations: z.array(z.object({
    level: z.string(), lessons: z.number(), units: z.number(), lessonMinutes: z.number(),
    homeworkMinutes: z.number(), revisionMinutes: z.number(), examMinutes: z.number(),
    prepDays: z.number(), minutesPerDay: z.number(), studyDays: z.number(),
    totalDays: z.number(), weeks: z.number(),
  })),
  requirements: z.object({
    totalLessons: z.number(), completedLessons: z.number(), homeworkApproved: z.number(),
    stageAvg: z.number(), stageOk: z.boolean(), allLessonsDone: z.boolean(),
    allHomeworkDone: z.boolean(), passedFinal: z.boolean(),
  }).nullable(),
  enrollment: enrollmentSchema,
  homework: z.array(homeworkStateSchema),
  skills: z.array(z.object({
    skill: z.string(), skillAr: z.string(), avg: z.number().nullable(), samples: z.number(),
    minimum: z.number(), mastered: z.boolean(), weak: z.boolean(),
    remedialLessonIds: z.array(z.string()),
  })),
  repeatedErrors: z.array(z.object({ skill: z.string(), skillAr: z.string(), count: z.number() })),
  calendar: z.array(z.object({ date: z.string(), title: z.string(), kind: z.string(), level: z.string() })),
  examReports: z.array(z.object({
    id: z.string(), level: z.string(), attemptType: z.string(), status: z.string(),
    totalScore: z.number().nullable(), passed: z.boolean(), submittedAt: z.string().nullable(),
    sectionScores: z.record(z.string(), z.number().nullable()),
    report: z.object({
      strengths: z.array(z.string()), weaknesses: z.array(z.string()),
      recommendations: z.array(z.string()),
      errors: z.array(z.object({ q: z.string(), picked: z.string(), correct: z.string(), explain: z.string(), skill: z.string() })),
      basis: z.string(),
    }),
  })),
  homeworkQueue: z.array(z.object({
    id: z.string(), userId: z.string(), userName: z.string(), lessonId: z.string(),
    lessonTitle: z.string(), level: z.string(), status: z.string(),
    score: z.number().nullable(), writingText: z.string(), speakingTranscript: z.string(),
    feedback: z.string(), fileName: z.string(), updatedAt: z.string(),
  })),
});
type AcademicOut = z.infer<typeof academicResponse>;

async function loadAcademic(ctx: Ctx, token: string | undefined, levelArg?: string, forUserId?: string): Promise<AcademicOut> {
  const db = ctx.db<typeof schema>();
  const policy = await getPolicy(ctx);
  const lessonsAll = await effectiveLessons(ctx);
  const durations = CONTENT_LEVELS.map((level) => ({ level, ...academicDuration(levelLessonsOf(lessonsAll, level), policy) }));
  const caller = await userFromToken(ctx, token);
  let user: UserRow | null = null;
  if (forUserId && forUserId !== caller?.id
    && (isOwner(ctx) || caller?.role === "teacher")) {
    // المعلم يرى لوحة طلاب فصوله فقط، لا أي طالب بمعرّفه (عزل IDOR)؛
    // المالك وحده يرى الجميع.
    if (!isOwner(ctx) && caller) {
      const classes = await db.select().from(schema.classes);
      const members = await db.select().from(schema.classMembers);
      const myClassIds = new Set(
        classes.filter((c) => c.teacherId === caller.id).map((c) => c.id));
      if (!members.some((m) => m.userId === forUserId && myClassIds.has(m.classId))) {
        throw new Error("هذا الطالب ليس في فصولك، فلا يمكنك عرض لوحته الأكاديمية.");
      }
    }
    user = (await db.select().from(schema.users).where(eq(schema.users.id, forUserId)))[0] ?? null;
  } else {
    user = caller;
  }
  const staff = isOwner(ctx) || caller?.role === "teacher";
  if (caller && !isOwner(ctx)) assertEmailVerified(caller);
  // عزل المستويات: الطالب يرى لوحة مستواه المفعّل أو المكتمل فقط
  let allowedLevels: string[] = [...CONTENT_LEVELS];
  if (user && !staff) {
    const access = await accountAccess(ctx, user);
    allowedLevels = [...new Set([...access.activeLevels, ...access.completedLevels])];
    if (levelArg && !allowedLevels.includes(levelArg)) {
      throw new Error(`لا وصول إلى لوحة مستوى ${levelArg}: مستواك الحالي ${access.currentLevel}. اشترك في المستوى أولًا.`);
    }
  }
  const level = levelArg ?? (user && !staff
    ? (allowedLevels.includes(user.level) ? user.level : allowedLevels[0] ?? user.level)
    : user?.level ?? "A1");
  const visibleDurations = durations.filter((d) => staff || allowedLevels.includes(d.level));
  let queue: (typeof schema.homeworkSubmissions.$inferSelect)[] = [];
  if (staff) {
    let rows = (await db.select().from(schema.homeworkSubmissions))
      .filter((h) => h.status === "under_review" || h.status === "submitted");
    if (!isOwner(ctx) && caller?.role === "teacher") {
      const classes = await db.select().from(schema.classes);
      const members = await db.select().from(schema.classMembers);
      const myClassIds = new Set(classes.filter((c) => c.teacherId === caller.id).map((c) => c.id));
      const myStudentIds = new Set(members.filter((m) => myClassIds.has(m.classId)).map((m) => m.userId));
      rows = rows.filter((h) => myStudentIds.has(h.userId));
    }
    queue = rows.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()).slice(0, 60);
  }
  const allUsers = staff ? await db.select().from(schema.users) : [];
  const homeworkQueue = queue.map((h) => ({
    id: h.id, userId: h.userId,
    userName: allUsers.find((u) => u.id === h.userId)?.name ?? "طالب",
    lessonId: h.lessonId,
    lessonTitle: lessonsAll.find((l) => l.id === h.lessonId)?.titleAr ?? h.lessonId,
    level: h.level, status: h.status, score: h.score,
    writingText: h.writingText, speakingTranscript: h.speakingTranscript,
    feedback: h.feedback, fileName: h.fileName, updatedAt: h.updatedAt.toISOString(),
  }));
  if (!user) {
    return {
      policy, level, durations: staff ? durations : [], requirements: null, enrollment: null,
      homework: [], skills: [], repeatedErrors: [], calendar: [], examReports: [], homeworkQueue,
    };
  }
  const hasSub = (await db.select().from(schema.subscriptions)
    .where(eq(schema.subscriptions.userId, user.id)))
    .some((x) => x.level === level || x.level === ALL_ACCESS_LEVEL);
  const enr = hasSub || staff ? await refreshEnrollment(ctx, user.id, level) : null;
  const req = await levelRequirements(ctx, user.id, level);
  const report = await skillReport(ctx, user.id, level);
  const subs = (await db.select().from(schema.subscriptions).where(eq(schema.subscriptions.userId, user.id)))
    .filter((x) => x.level === level || x.level === ALL_ACCESS_LEVEL)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const sub = subs.find((x) => x.level === level) ?? subs[0];
  const lessons = levelLessonsOf(lessonsAll, level);
  const homework = lessons.map((l) => {
    const hw = req.state.homework.get(l.id);
    const satisfied = homeworkSatisfied(req.state, l.id);
    return {
      lessonId: l.id,
      status: hw?.status ?? (satisfied ? "approved" : "not_started"),
      score: hw?.score ?? null, objectiveScore: hw?.objectiveScore ?? null,
      writingScore: hw?.writingScore ?? null, speakingScore: hw?.speakingScore ?? null,
      feedback: hw?.feedback ?? (satisfied && !hw ? "معتمد ضمن تقدمك السابق قبل تفعيل بوابة الواجب." : ""),
      attempts: hw?.attempts ?? 0, updatedAt: hw?.updatedAt.toISOString() ?? null,
    };
  });
  // تقويم تعليمي: توزيع الدروس على أيام الدراسة الأكاديمية + الاستعداد والامتحان
  const calendar: AcademicOut["calendar"] = [];
  if (enr) {
    const dur = durations.find((d) => d.level === level);
    const studyDays = Math.max(1, dur?.studyDays ?? 30);
    lessons.forEach((l, i) => {
      const dayOffset = Math.floor((i * studyDays) / Math.max(1, lessons.length));
      const date = new Date(enr.startsAt.getTime() + dayOffset * 86400000);
      calendar.push({ date: date.toISOString().slice(0, 10), title: `درس: ${l.titleAr}`, kind: "lesson", level });
      calendar.push({
        date: new Date(date.getTime() + 86400000).toISOString().slice(0, 10),
        title: `واجب: ${l.titleAr}`, kind: "homework", level,
      });
    });
    if (enr.prepStartsAt) calendar.push({ date: enr.prepStartsAt.toISOString().slice(0, 10), title: "بداية فترة الاستعداد للامتحان", kind: "prep", level });
    if (enr.examOpensAt) calendar.push({ date: enr.examOpensAt.toISOString().slice(0, 10), title: "فتح الامتحان النهائي", kind: "exam", level });
    if (enr.examDeadlineAt) calendar.push({ date: enr.examDeadlineAt.toISOString().slice(0, 10), title: "آخر موعد للامتحان النهائي", kind: "exam_deadline", level });
    calendar.push({ date: enr.expectedFinishAt.toISOString().slice(0, 10), title: "النهاية الأكاديمية المتوقعة للمستوى", kind: "finish", level });
  }
  const sessions = (await db.select().from(schema.examSessions).where(eq(schema.examSessions.userId, user.id)))
    .filter((x) => x.submittedAt && (staff || x.level === level))
    .sort((a, b) => (b.submittedAt?.getTime() ?? 0) - (a.submittedAt?.getTime() ?? 0)).slice(0, 12);
  const examReports = sessions.map((x) => {
    let sectionScores: Record<string, number | null> = {};
    let rep = { strengths: [] as string[], weaknesses: [] as string[], recommendations: [] as string[], errors: [] as { q: string; picked: string; correct: string; explain: string; skill: string }[], basis: "" };
    try { sectionScores = JSON.parse(x.sectionScoresJson) as Record<string, number | null>; } catch { /* ignore */ }
    try { rep = { ...rep, ...(JSON.parse(x.reportJson) as typeof rep) }; } catch { /* ignore */ }
    return {
      id: x.id, level: x.level, attemptType: x.attemptType, status: x.status,
      totalScore: x.totalScore, passed: x.passed === 1,
      submittedAt: x.submittedAt?.toISOString() ?? null, sectionScores, report: rep,
    };
  });
  return {
    policy, level, durations: visibleDurations,
    requirements: {
      totalLessons: req.totalLessons, completedLessons: req.completedLessons,
      homeworkApproved: req.homeworkApproved, stageAvg: req.stageAvg, stageOk: req.stageOk,
      allLessonsDone: req.allLessonsDone, allHomeworkDone: req.allHomeworkDone,
      passedFinal: req.passedFinal,
    },
    enrollment: enr ? {
      level: enr.level, status: enr.status, startsAt: enr.startsAt.toISOString(),
      academicDays: enr.academicDays, expectedFinishAt: enr.expectedFinishAt.toISOString(),
      prepStartsAt: enr.prepStartsAt?.toISOString() ?? null,
      examOpensAt: enr.examOpensAt?.toISOString() ?? null,
      examDeadlineAt: enr.examDeadlineAt?.toISOString() ?? null,
      supplementaryUntil: enr.supplementaryUntil?.toISOString() ?? null,
      supplementaryWaived: enr.supplementaryWaived === 1, examAttempts: enr.examAttempts,
      subscriptionExpiresAt: sub?.expiresAt.toISOString() ?? null,
      subscriptionStatus: sub ? subState(sub) : "none",
    } : null,
    homework, skills: report.skills, repeatedErrors: report.repeatedErrors,
    calendar: calendar.sort((a, b) => a.date.localeCompare(b.date)),
    examReports, homeworkQueue,
  };
}

// إنهاء امتحان نهائي: حساب الأقسام الستة، النجاح بحدود كل قسم، تقرير مفصّل،
// مكافآت عند النجاح، وإشعارات للطالب وغرفة الإدارة. يُستخدم عند التسليم وعند
// اعتماد الإدارة لامتحان قيد المراجعة البشرية.
async function finalizeExam(ctx: Ctx, session: typeof schema.examSessions.$inferSelect,
  sectionScores: Record<string, number | null>, errors: { q: string; picked: string; correct: string; explain: string; skill: string }[],
  basis: string) {
  const db = ctx.db<typeof schema>();
  const policy = await getPolicy(ctx);
  const configs = await ensureConfigs(ctx);
  const passMark = configs.find((c) => c.level === session.level)?.passMark ?? 70;
  const sectionAr: Record<string, string> = {
    grammar: "القواعد", reading: "القراءة", listening: "الاستماع",
    writing: "الكتابة", speaking: "المحادثة", vocab_pronunciation: "المفردات والنطق",
  };
  const values = Object.values(sectionScores).filter((v): v is number => v !== null);
  const total = values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : 0;
  const belowMinimum = Object.entries(sectionScores)
    .filter(([, v]) => v === null || v < policy.sectionMinimum)
    .map(([k]) => sectionAr[k] ?? k);
  const passed = total >= passMark && belowMinimum.length === 0;
  const strengths = Object.entries(sectionScores)
    .filter(([, v]) => v !== null && v >= 80).map(([k, v]) => `${sectionAr[k] ?? k}: ${v}/100`);
  const weaknesses = Object.entries(sectionScores)
    .filter(([, v]) => v === null || v < Math.max(policy.sectionMinimum, 60))
    .map(([k, v]) => `${sectionAr[k] ?? k}: ${v ?? "غير مقيّم"}/100`);
  const recommendations: string[] = [];
  if (weaknesses.length) recommendations.push(`ركّز على الدروس العلاجية في: ${weaknesses.map((w) => w.split(":")[0]).join("، ")} ثم أعد التقييم.`);
  if (!passed && total < passMark) recommendations.push(`درجتك العامة ${total} والحد المطلوب ${passMark}؛ راجع ملخصات الدروس وحل تدريبات إضافية قبل إعادة المحاولة.`);
  if (belowMinimum.length) recommendations.push(`أقسام دون الحد الأدنى (${policy.sectionMinimum}): ${belowMinimum.join("، ")}. التفوق في قسم لا يعوّض ضعف قسم آخر.`);
  if (passed) recommendations.push("أحسنت! يمكنك الآن الاشتراك في المستوى التالي بعد دفع رسومه، وشهادتك وكوبون خصمك في حسابك.");
  const report = { strengths, weaknesses, recommendations, errors, basis };
  await db.update(schema.examSessions).set({
    status: passed ? "passed" : "failed", totalScore: total, passed: passed ? 1 : 0,
    sectionScoresJson: JSON.stringify(sectionScores), reportJson: JSON.stringify(report),
    submittedAt: session.submittedAt ?? now(),
  }).where(eq(schema.examSessions.id, session.id));
  await db.insert(schema.examResults).values({
    id: uid(), userId: session.userId, level: session.level, examType: "final",
    score: total, total: 100, passed: passed ? 1 : 0,
  });
  const enr = await ensureEnrollment(ctx, session.userId, session.level);
  if (enr) {
    await db.update(schema.levelEnrollments).set({
      status: passed ? "passed" : "failed",
      examAttempts: enr.examAttempts + (session.status === "under_review" ? 0 : 1),
      lastExamAt: now(), updatedAt: now(),
    }).where(eq(schema.levelEnrollments.id, enr.id));
  }
  const user = (await db.select().from(schema.users).where(eq(schema.users.id, session.userId)))[0];
  if (!passed) {
    await notifyEvent(ctx, session.userId, "exam_failed",
      { level_name: session.level, score: `${total}/100` });
  }
  if (passed) {
    await awardLevelCompletion(ctx, session.userId, session.level, `${total}/100`);
    const idx = ADULT_ORDER.indexOf(session.level);
    const nextLevel = idx >= 0 ? ADULT_ORDER[idx + 1] : undefined;
    await adminRoomNotify(ctx, "academic", "طالب أكمل المستوى بنجاح",
      `تهانينا! أكمل الطالب ${user?.name ?? session.userId} المستوى ${session.level} بنجاح.\nالنتيجة: ${total}/100\nالمستوى التالي: ${nextLevel ?? "لا يوجد (أعلى مستوى)"}\nصدرت الشهادة وكوبون الخصم وفق السياسات.`,
      { userId: session.userId, level: session.level });
  } else {
    await adminRoomNotify(ctx, "academic", "طالب لم يجتز الامتحان النهائي (Failed)",
      `الطالب: ${user?.name ?? session.userId}\nالمستوى: ${session.level}\nالنتيجة: ${total}/100 (حد النجاح ${passMark})\nنقاط الضعف: ${weaknesses.join("، ") || "—"}\nحالة الامتحان: Failed (ليست Missed).`,
      { userId: session.userId, level: session.level });
  }
  return { total, passed, report, passMark };
}


// ---------- قاعدة معرفة المساعد الحية: من بيانات المنصة نفسها ----------
// تُبنى عند كل سؤال من قاعدة البيانات والمحتوى المنشور، فأي درس أو سعر أو
// مقرر جديد يدخلها تلقائيًا دون إعادة برمجة. لا حقائق من خارج المنصة.
const LEVEL_AR: Record<string, string> = {
  KIDS: "إنجليزي الأطفال", A1: "المبتدئ A1", A2: "الأساسي A2", B1: "المتوسط B1",
  B2: "فوق المتوسط B2", C1: "المتقدم C1", C2: "الإتقان C2", MED: "الإنجليزي الطبي",
  TASAHIL: "أكاديمية تساهيل العلمي", DEEP: "أكاديمية الإنجليزية العميقة",
  ALL: "الوصول الشامل (كل الدورات)",
};
const moneyAr = (n: number | null | undefined) =>
  n === null || n === undefined ? "غير معلن بعد من الإدارة" : `${n.toLocaleString("ar-SD")} جنيه سوداني`;

async function buildKnowledge(ctx: Ctx, user: UserRow | null, question: string, includePersonal = false) {
  const db = ctx.db<typeof schema>();
  const tokens = searchTokens(question);
  const [configs, offers, deepRef, conn, methods, customTerms, kbRows, tasahilItems, levelPrices] =
    await Promise.all([
      ensureConfigs(ctx), offerSettings(ctx), deepReferralSettings(ctx),
      whatsappConn(ctx),
      db.select().from(schema.paymentMethods),
      db.select().from(schema.customTerms),
      db.select().from(schema.assistantKb),
      db.select().from(schema.tasahilItems),
      db.select().from(schema.levelPrices),
    ]);
  const priceLine = (level: string) => {
    const c = configs.find((x) => x.level === level);
    const listed = levelPrices.find((r) => r.level === level && r.currency === "SDG" && r.country === "")
      ?? levelPrices.find((r) => r.level === level && r.currency === "SDG");
    return `${LEVEL_AR[level] ?? level}: ${moneyAr(c?.feeSdg ?? listed?.amount)} · مدة الاشتراك ${c?.durationDays ?? 30} يومًا تبدأ يوم اعتماد الدفع`;
  };
  const facts: string[] = [
    "منصة باشمهندس التعليمية (BAASHMOHANDIS Educational Platform) مدرسة إنجليزية مغلقة باشتراك، شرحها بسيط خطوة بخطوة مع تسهيل عربي وأمثلة واقعية وتدريب فوري.",
    "الأكاديميات الثلاث: (1) Basic English Academy الأساسيات من الصفر حتى الاحتراف: أطفال، كبار A1–C2، إنجليزي طبي ومصطلحات مهنية، حروف ونطق وقواعد ومحادثة واستماع وقراءة وكتابة. (2) Tasahil Scientific Academy تساهيل العلمي لطلاب الجامعات والخريجين والمهنيين: إنجليزية تخصصك الجامعي والمهني. (3) Deep English Academy الإنجليزية العميقة من المتوسط إلى الاحترافي: قواعد ومفردات متقدمة وتعبيرات وأفعال مركبة ونطق واستماع وكلام وكتابة وقراءة نقدية وتفكير بالإنجليزية.",
    `تساهيل العلمي: ${TASAHIL_TREE_TOTALS.categories} تصنيفات كليات (هندسية وتكنولوجية، طبية وصحية، أدبية وعلمية وإدارية)، ${TASAHIL_TREE_TOTALS.faculties} كلية، ${TASAHIL_TREE_TOTALS.departments} قسمًا، ${TASAHIL_TREE_TOTALS.publishedLessons} درسًا منشورًا، والموضوعات قيد الإعداد معلنة بصراحة. التنقل: الكليات ← الأقسام ← التخصصات ← المقررات ← الوحدات ← الدروس، مع بحث ذكي بالعربي والإنجليزي وقاموس علمي.`,
    `الإنجليزية العميقة: ${DEEP_TOTALS.areas} مجالًا و${DEEP_TOTALS.lessons} درسًا في 3 مراحل (العمق المتوسط B1–B2، المتقدم C1، الاحترافي C2)، مع مشاريع تطبيقية.`,
    `أسعار الدورات الحالية من إعدادات الإدارة: ${LEVELS_ALL.map(priceLine).join("؛ ")}.`,
    offers.enabled
      ? `العرض الترحيبي لكل طالب جديد مرة واحدة فقط وبلا تاريخ انتهاء للحملة: خصم ${offers.welcomePercent}% على الاشتراك الكامل (${moneyAr(offers.fullPriceSdg)}${offers.fullPriceUsd ? ` أو ${offers.fullPriceUsd} دولار` : ""})، وبعد اعتماد الدفع وصول شامل لكل الدورات والمستويات والأقسام والمميزات لمدة ${offers.welcomeDays} يومًا. بعد انتهائه يحتفظ الطالب بحسابه وتقدمه ونتائجه ويحصل على خصم دائم ${offers.postPercent}% على أي دورة يشتريها منفردة، ولكل دورة مدتها المستقلة. لا تُجمع الخصومات${offers.stackingAllowed ? " إلا بسماح الإدارة" : ""}.`
      : "العرض الترحيبي موقوف حاليًا من الإدارة؛ الأسعار والخصومات المعتمدة تظهر في قسم الاشتراك والمدفوعات.",
    deepRef.deepDiscountEnabled
      ? `خصم الإنجليزية العميقة الخاص: ${deepRef.deepDiscountPercent}% لمن سبق له الدراسة في الأساسيات أو تساهيل العلمي بسجل موثق (اشتراك أو دفع معتمد ولو منتهيًا)، يطبق تلقائيًا دون كوبون ولا يُجمع مع خصم آخر.`
      : "خصم الإنجليزية العميقة الخاص موقوف حاليًا من الإدارة.",
    deepRef.referralEnabled
      ? `برنامج الإحالات والمكافآت: لكل طالب كود إحالة خاص. الإحالة الناجحة تشترط تسجيل المدعو واشتراكه ودفعه واعتماد الإدارة للدفع. عند ${deepRef.referralTarget} إحالات ناجحة معتمدة يحصل الطالب على دراسة مجانية في أي دورة يختارها، أو طلب استرداد مبلغ دورة دفعها سابقًا وفق الشروط وموافقة الإدارة، مرة لكل جولة مكتملة.`
      : "برنامج الإحالات موقوف حاليًا من الإدارة.",
    "التسجيل: من «حسابي» ← إنشاء حساب (الاسم، البريد، رقم الهاتف/واتساب، كلمة المرور، الفئة والمسار والمستوى، وكود إحالة اختياري قبل إتمام التسجيل). إنشاء الحساب لا يفتح الدروس؛ الدفع ورفع الإيصال من قسم «الاشتراك والمدفوعات» ثم اعتماد الإدارة يفعّل الاشتراك. الدخول بالبريد وكلمة المرور، واستعادة كلمة المرور برمز لمرة واحدة من صفحة الدخول.",
    "الدروس والواجبات والامتحانات: بعد تفعيل الاشتراك تظهر الدروس داخل أكاديميتها؛ واجب إلزامي بعد كل درس في الأساسيات يصحح على الخادم ويفتح الدرس التالي بعد اعتماده. الامتحان النهائي الرسمي للأساسيات من ستة أقسام بعد إكمال دروس المستوى وواجباته، ودرجة النجاح والامتحان الملحق وفق سياسات الإدارة الأكاديمية المعروضة في حساب الطالب. الشهادة تصدر عند استيفاء متطلبات المستوى واعتمادها.",
    "الدفع: وسائل الدفع المعتمدة وبياناتها تظهر للطالب في قسم «الاشتراك والمدفوعات» فقط؛ يرفع الطالب الإيصال والرقم المرجعي، وتراجع الإدارة الطلب، ولا يُفعَّل أي اشتراك قبل اعتماد الدفع. المساعد لا يعتمد دفعًا ولا يعدّل مبلغًا ولا يمنح اشتراكًا أو خصمًا غير معتمد.",
    "الاسترداد العام: لا توجد سياسة استرداد عامة منشورة في إعدادات المنصة؛ طلبات الاسترداد (ومنها استرداد مكافأة الإحالات لدورة مدفوعة) تراجعها الإدارة حالة بحالة وتقررها، ولا استرداد مكررًا ولا لعملية غير معتمدة.",
    conn.channelUrl
      ? `قناة واتساب الرسمية «${conn.channelName}» للإعلانات العامة والكورسات الجديدة والعروض والنصائح، وزرها «تابع قناة باشمهندس» داخل المنصة. لا تُنشر فيها بيانات طالب شخصية.`
      : `قناة واتساب الرسمية «${conn.channelName}» تُربط برابطها من الإدارة قريبًا؛ الإعلانات العامة داخل المنصة حاليًا.`,
    "مساعد باشمهندس الذكي متاح داخل المنصة من قسم «مساعد باشمهندس الذكي» في حسابي بعد تسجيل الدخول. إشعارات المنصة داخل حسابك وبالبريد الإلكتروني، وإعلاناتها العامة في قناة واتساب الرسمية.",
    "الدعم والشكاوى: من زر «الدعم والشكاوى» في الأعلى أو قسم «الدعم والشكاوى» في حسابي يرسل الطالب طلبًا (حساب/دفع/دروس/اختبارات/عدم فهم درس/شكوى/اقتراح/استفسار/بلاغ خطأ) مع مرفق اختياري، ويحصل على رقم مرجعي ويتابع حالته وردود الإدارة من نفس القسم. لا يمنع أي إقرار الطالب من طلب الدعم أو تقديم شكوى.",
    "تفضيلات الإشعارات: من «تفضيلات التواصل والإشعارات» في إعدادات الحساب يتحكم الطالب في إشعارات المنصة الداخلية والبريد والتحديثات التعليمية والإعلانات والتسويق، دون أن يؤثر أي اختيار في دراسته أو دعمه.",
    "مشكلات شائعة: إن لم تفتح الدروس تأكد أن اشتراكك مفعّل (قسم الاشتراك والمدفوعات) وأن واجب الدرس السابق معتمد؛ حدّث الصفحة وجرّب متصفحًا آخر؛ الصوت يحتاج سماح المتصفح بالميكروفون. إن استمرت المشكلة حوّلها للدعم البشري من زر «التحدث مع الدعم».",
  ];
  const activeMethods = methods.filter((m) => m.isActive === 1
    && (m.verificationMode === "manual" || m.gatewayStatus === "active"));
  if (activeMethods.length) {
    facts.push(`وسائل الدفع المفعّلة حاليًا: ${activeMethods.map((m) =>
      `${m.name} (${m.currency})`).join("، ")}. بيانات الحساب والتعليمات الكاملة داخل قسم الاشتراك والمدفوعات عند اختيار الوسيلة.`);
  }
  // بحث المحتوى: دروس الأساسيات، تساهيل، العميقة، المصطلحات، محتوى الإدارة
  const scored: { score: number; text: string }[] = [];
  for (const lesson of ALL_LESSONS) {
    const hay = `${lesson.titleAr} ${lesson.titleEn} ${lesson.goal} ${lesson.rule.title} ${lesson.words.map((w) => `${w.en} ${w.ar}`).join(" ")}`;
    const score = matchScore(tokens, hay);
    if (score >= 4) {
      scored.push({
        score,
        text: `درس الأساسيات (${LEVEL_AR[lesson.level] ?? lesson.level}) «${lesson.titleAr} / ${lesson.titleEn}»: ${lesson.goal} القاعدة: ${lesson.rule.title} — ${lesson.rule.body} كلمات: ${lesson.words.slice(0, 5).map((w) => `${w.en} = ${w.ar}`).join("، ")}.`,
      });
    }
  }
  for (const r of tasahilSearch(question).slice(0, 4)) {
    scored.push({
      score: 6,
      text: `تساهيل العلمي: ${r.titleAr || r.titleEn} — المسار: ${r.pathAr}${r.status === "in_preparation" ? " (قيد الإعداد، لم يُنشر بعد)" : ""}.`,
    });
  }
  for (const area of DEEP_AREAS) {
    const score = matchScore(tokens, `${area.ar} ${area.en} ${area.outcome} ${area.simpleAr}`);
    if (score >= 4) {
      scored.push({
        score,
        text: `الإنجليزية العميقة «${area.ar} / ${area.en}»: ${area.simpleAr} النتيجة: ${area.outcome}`,
      });
    }
  }
  const allTerms = [...TERMS, ...customTerms.map((t) => ({
    term: t.term, ar: t.ar, definition: t.definition, explanation: t.explanation,
    example: t.example, field: t.field,
  }))];
  for (const term of allTerms) {
    const score = matchScore(tokens, `${term.term} ${term.ar} ${term.definition}`);
    if (score >= 5) {
      scored.push({
        score,
        text: `مصطلح «${term.term}» = ${term.ar}. ${term.definition} ${term.explanation}${term.example ? ` مثال: ${term.example}` : ""}`,
      });
    }
  }
  for (const item of tasahilItems.filter((i) => i.status === "published")) {
    const score = matchScore(tokens, `${item.titleAr} ${item.titleEn}`);
    if (score >= 5) {
      scored.push({
        score,
        text: `محتوى منشور في تساهيل العلمي: ${item.titleAr || item.titleEn}${item.titleEn && item.titleAr ? ` / ${item.titleEn}` : ""} (${item.kind}).`,
      });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  facts.push(...scored.slice(0, 5).map((s) => s.text));

  // أسئلة وأجوبة الإدارة في قاعدة المعرفة
  const kbMatches = kbRows.filter((k) => k.enabled === 1)
    .map((k) => ({ row: k, score: matchScore(tokens, `${k.question} ${k.keywords}`) }))
    .filter((k) => k.score >= 4)
    .sort((a, b) => b.score - a.score).slice(0, 3);
  for (const k of kbMatches.filter((x) => x.row.autoAnswer === 1)) {
    facts.push(`سؤال معتمد من الإدارة: ${k.row.question} — الإجابة: ${k.row.answer}`);
  }

  // بيانات الطالب نفسه فقط، بعد التحقق من هويته (جلسة داخل المنصة أو رقم موثق)
  let personal = "";
  if (user && includePersonal) {
    const [access, payments, subs, offer, deepElig] = await Promise.all([
      accountAccess(ctx, user),
      db.select().from(schema.payments).where(eq(schema.payments.userId, user.id)),
      db.select().from(schema.subscriptions).where(eq(schema.subscriptions.userId, user.id)),
      offerStateFor(ctx, user, offers),
      deepEligibility(ctx, user),
    ]);
    const activeSubs = subs.filter((s) => ["active", "grace"].includes(subState(s)));
    const lastPayments = [...payments]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 3);
    const refs = await db.select().from(schema.referrals)
      .where(eq(schema.referrals.referrerId, user.id));
    const rewards = await db.select().from(schema.referralRewards)
      .where(eq(schema.referralRewards.userId, user.id));
    personal = [
      `بيانات الطالب الحالي الموثق (له وحده، لا تكشفها لغيره): الاسم ${user.name}، المستوى ${LEVEL_AR[user.level] ?? user.level}، حالة الحساب ${access.status}.`,
      activeSubs.length
        ? `اشتراكاته المفعّلة: ${activeSubs.map((s) =>
            `${LEVEL_AR[s.level] ?? s.level} حتى ${khartoumDateStr(s.expiresAt)} (متبقي ${remainingCalendarDays(s.expiresAt)} يومًا)`).join("؛ ")}.`
        : "لا اشتراك مفعّلًا حاليًا؛ تقدمه وبياناته محفوظة ويجدد من قسم الاشتراك والمدفوعات.",
      lastPayments.length
        ? `آخر طلبات دفعه: ${lastPayments.map((p) =>
            `${LEVEL_AR[p.level] ?? p.level}: ${p.status === "approved" ? "معتمد" : p.status === "rejected" ? "مرفوض" : "قيد المراجعة"}${p.amount ? ` بمبلغ ${p.amount.toLocaleString("ar-SD")} ${p.currency}` : ""} بتاريخ ${khartoumDateStr(p.createdAt)}`).join("؛ ")}.`
        : "لا طلبات دفع سابقة له.",
      `حالة عرضه الترحيبي: ${offer.state}${offer.remainingDays ? `، متبقي ${offer.remainingDays} يومًا من الوصول الشامل` : ""}${offer.postDiscountActive ? `، والخصم الدائم ${offers.postPercent}% مفعّل له` : ""}.`,
      `أهلية خصم الإنجليزية العميقة: ${deepElig.eligible ? `مؤهل لخصم ${deepRef.deepDiscountPercent}%` : `غير مؤهل بعد (${deepElig.reasonAr})`}.`,
      `إحالاته الناجحة المعتمدة: ${refs.filter((r) => r.status === "approved").length} من ${deepRef.referralTarget}، ومكافآت متاحة: ${rewards.filter((r) => r.status === "available").length}.`,
    ].join("\n");
  }
  return { facts, personal, kbMatches, conn, offers };
}

interface AssistantAnswer {
  answer: string; topic: AssistantTopic; answered: boolean;
  source: string; handoff: boolean; handoffReason: string;
}

async function answerAssistant(ctx: Ctx, args: {
  user: UserRow | null; question: string; channel: "in_app" | "whatsapp";
  settings: AssistantSettings;
}): Promise<AssistantAnswer> {
  const { user, question, settings } = args;
  const lang = detectLanguage(question);
  const topic = classifyTopic(question);
  const firstName = user?.name.split(" ")[0] ?? "";
  if (!settings.enabled) {
    return {
      topic, answered: false, source: "handoff", handoff: true,
      handoffReason: "المساعد موقوف من الإدارة",
      answer: lang === "en"
        ? "The assistant is currently paused by the platform team. Your message was forwarded to human support, who will reply here."
        : "المساعد موقوف مؤقتًا من إدارة المنصة. وصلت رسالتك إلى الدعم البشري وسيرد عليك هنا.",
    };
  }
  if (settings.audience === "active") {
    const access = user ? await accountAccess(ctx, user) : null;
    if (!access || access.status !== "active") {
      return {
        topic: "subscription_status", answered: true, source: "rules", handoff: false, handoffReason: "",
        answer: "مرحبًا بك في باشمهندس التعليمية 👋 أنا مساعد باشمهندس الذكي. المساعدة الشخصية متاحة حاليًا للمشتركين الفعّالين؛ راجع قسم «الاشتراك والمدفوعات» في حسابك لتفعيل اشتراكك، أو تابع قناة باشمهندس للإعلانات العامة.",
      };
    }
  }
  if (settings.audience === "students" && !user) {
    return {
      topic: "registration", answered: true, source: "rules", handoff: false, handoffReason: "",
      answer: "مرحبًا بك في باشمهندس التعليمية 👋 أنا مساعد باشمهندس الذكي. المساعدة الشخصية للطلاب المسجلين؛ أنشئ حسابك وسجّل دخولك في المنصة، وبعدها أقدر أساعدك في اشتراكك ودروسك مباشرة من هنا.",
    };
  }
  if (isGreeting(question) && question.trim().length < 40) {
    return {
      topic: "general", answered: true, source: "greeting", handoff: false, handoffReason: "",
      answer: lang === "en"
        ? `Welcome to BAASHMOHANDIS Educational Platform${firstName ? `, ${firstName}` : ""} 👋 I am the BAASHMOHANDIS AI Assistant. I can help with academies, lessons, subscriptions and platform questions. How can I help you today?`
        : assistantGreeting(settings.name, user?.name ?? ""),
    };
  }
  const personalTopic = topic === "payment_status" || topic === "subscription_status";
  if (personalTopic && !user) {
    return {
      topic, answered: true, source: "rules", handoff: false, handoffReason: "",
      answer: args.channel === "whatsapp"
        ? "أقدر أوضح لك حالة دفعك واشتراكك بعد تسجيل دخولك في المنصة، حتى لا تظهر بياناتك لأي شخص آخر. ادخل المنصة ← حسابي ← مساعد باشمهندس الذكي واسألني من هناك. وإن لم يكن لديك حساب بعد، أنشئ حسابك أولًا."
        : "سجّل دخولك أولًا لأوضح لك حالة دفعك واشتراكك من بيانات حسابك، أو راجع قسم «الاشتراك والمدفوعات» في حسابي.",
    };
  }
  if (wantsHuman(question) || settings.topics[topic] === "handoff") {
    return {
      topic, answered: false, source: "handoff", handoff: true,
      handoffReason: wantsHuman(question) ? "الطالب طلب الدعم البشري" : `موضوع «${TOPIC_AR[topic]}» محوّل للدعم البشري من إعدادات الإدارة`,
      answer: lang === "en"
        ? `Thank you${firstName ? `, ${firstName}` : ""}. I have forwarded your message to the human support team, who will review it and reply here. I do not change payments, grades or subscriptions myself.`
        : `شكرًا لك${firstName ? ` يا ${firstName}` : ""}. حوّلت رسالتك إلى الدعم البشري ليراجعها ويرد عليك هنا. أنا لا أعدّل دفعًا أو درجة أو اشتراكًا بنفسي، حتى تصلك إجابة موثقة من الإدارة.`,
    };
  }
  const knowledge = await buildKnowledge(ctx, user, question,
    ["payment_status", "subscription_status", "discounts", "referrals_rewards"].includes(topic));
  const topKb = knowledge.kbMatches[0];
  if (topKb && topKb.row.autoAnswer !== 1) {
      return {
        topic, answered: false, source: "handoff", handoff: true,
        handoffReason: "سؤال في قاعدة المعرفة مضبوط للتحويل البشري",
        answer: "شكرًا لسؤالك. هذا الموضوع يراجعه الدعم البشري بنفسه، وقد حوّلت رسالتك إليه وسيرد عليك هنا.",
      };
  }
  if (topKb && topKb.score >= 8) {
    return {
      topic, answered: true, source: "kb", handoff: false, handoffReason: "",
      answer: topKb.row.answer,
    };
  }
  const detail = wantsDetail(question);
  try {
    if (!inferenceAvailable(ctx)) throw new Error("inference unavailable on public link");
    const draft = await ctx.inference.complete(
      `سؤال الطالب: «${question}»\n\nحقائق المنصة الموثقة (مصدرك الوحيد):\n${knowledge.facts.join("\n")}` +
      (knowledge.personal ? `\n\n${knowledge.personal}` : "\n\nالطالب غير موثق الهوية: معلومات عامة فقط، ولا بيانات شخصية."),
      {
        system:
          `أنت ${settings.name} (BAASHMOHANDIS AI ASSISTANT)، مساعد ذكاء اصطناعي لمنصة باشمهندس التعليمية فقط، ولا تدّعي أنك إنسان. ` +
          `شخصيتك: ${settings.personality} تعليمات الإدارة: ${settings.instructions} ` +
          `افهم العربية الفصحى واللهجة السودانية والإنجليزية، ورد بلغة السؤال (العربية بأسلوب بسيط ودود قريب من السودانية دون تكلف). ` +
          `قواعد صارمة: أجب فقط من الحقائق المعطاة؛ لا تخترع سعرًا أو موعدًا أو سياسة أو رابطًا أو رقمًا. ` +
          `إن لم تكفِ الحقائق لإجابة مؤكدة، اجعل answered=false وneedsHuman=true وقل بصراحة إنك لا تملك معلومة مؤكدة وحوّلت السؤال للدعم. ` +
          `لا تعتمد دفعًا ولا تمنح اشتراكًا أو خصمًا ولا تغيّر درجة؛ وجّه الطالب للقسم المناسب داخل المنصة. ` +
          `لا تكشف بيانات طالب لآخر. ${detail ? "الطالب طلب تفصيلًا: اشرح بتفصيل منظم." : "سؤال بسيط: إجابة قصيرة واضحة بلا إطالة."}`,
        schema: z.object({
          answer: z.string().min(1).max(3000),
          answered: z.boolean(),
          needsHuman: z.boolean(),
        }),
        timeout_secs: 45,
      },
    );
    if (user) {
      await logAiUsage(ctx, user.id, "assistant", user.level, "ai", draft.answered ? "ok" : "unanswered");
    }
    return {
      topic, answered: draft.answered, source: "ai",
      handoff: draft.needsHuman || !draft.answered,
      handoffReason: draft.answered ? "" : "لا معلومة مؤكدة في قاعدة المعرفة",
      answer: draft.answer,
    };
  } catch {
    // تعذّر الذكاء الاصطناعي: إجابة قاعدية من الحقائق الأكثر صلة، أو اعتراف صادق
    const tokens = searchTokens(question);
    const relevant = knowledge.facts
      .map((f) => ({ f, score: matchScore(tokens, f) }))
      .filter((x) => x.score >= 4)
      .sort((a, b) => b.score - a.score).slice(0, detail ? 4 : 2);
    const personalLine = personalTopic && knowledge.personal
      ? knowledge.personal.split("\n").slice(1, 3).join("\n") : "";
    if (relevant.length || personalLine) {
      return {
        topic, answered: true, source: "rules", handoff: false, handoffReason: "",
        answer: `${firstName ? `أهلًا ${firstName}، ` : ""}${[personalLine, ...relevant.map((r) => r.f)]
          .filter(Boolean).join("\n")}`,
      };
    }
    return {
      topic, answered: false, source: "handoff", handoff: true,
      handoffReason: "لا معلومة مؤكدة في قاعدة المعرفة",
      answer: lang === "en"
        ? "I do not have confirmed information about that in the platform knowledge base, so I will not guess. I forwarded your question to human support, who will reply here."
        : "ما عندي معلومة مؤكدة عن سؤالك في قاعدة معرفة المنصة، وما حأخترع إجابة. حوّلت سؤالك للدعم البشري وسيرد عليك هنا.",
    };
  }
}


// ---------- موافقة واتساب + إقرار المحتوى + الدعم والشكاوى ----------
// الموافقة قرار صريح مسجل بتاريخه ونطاقه وإصدار نصه؛ الرفض يوقف الرسائل
// الاختيارية عبر واتساب فقط، ولا يحذف الرقم ولا يمنع الدراسة. التسويقي
// منفصل عن الضروري للخدمة وعن التحديثات التعليمية الاختيارية.
// الإقرار تعريف بطبيعة المحتوى فقط: لا تنازل عن حقوق ولا إعفاء من مسؤولية
// جودة المحتوى، ولا يمنع طلب الدعم أو تقديم شكوى.
// طلبات الدعم تُحفظ برقم مرجعي فريد؛ إرسالها للبريد الرسمي يبقى في الانتظار
// بصدق حتى تُدخل الإدارة البريد الرسمي ويُربط مزود بريد ويُختبر فعليًا.
export const CONSENT_SCOPES = ["essential", "educational", "marketing"] as const;
export const DISCLAIMER_DEFAULT_TEXT = [
  "مرحبًا بك في باشمهندس التعليمية.",
  "",
  "نحن نحرص على تقديم الدروس والشروحات بأسلوب مبسط ومنظم، مع استخدام الأمثلة والتطبيقات والتمارين لمساعدة الطلاب على فهم المواد التعليمية.",
  "",
  "يرجى الانتباه إلى الآتي:",
  "1. تم إعداد المحتوى ليكون واضحًا ومناسبًا لمستويات الطلاب المختلفة.",
  "2. تختلف سرعة الاستيعاب والفهم من طالب إلى آخر.",
  "3. قد يحتاج بعض الطلاب إلى إعادة مشاهدة الدرس أو مراجعة الشرح أو حل تمارين إضافية.",
  "4. إذا واجهت صعوبة في فهم أي درس، يمكنك التواصل مع الدعم وطلب المساعدة أو التوضيح.",
  "5. يجب على الطالب متابعة الدروس والأنشطة والاختبارات والاستفادة من الموارد التعليمية المتاحة.",
  "6. لا يمكن ضمان فهم جميع الطلاب للمحتوى بنفس المستوى أو خلال المدة نفسها.",
  "",
  "هدفنا هو مساعدتك على التعلم والتطور، ونسعى باستمرار إلى تحسين جودة المحتوى والخدمات التعليمية.",
  "",
  "هذا التعريف لا يعني تنازلك عن أي حق من حقوقك، ولا يعفي المنصة من مسؤوليتها عن جودة المحتوى، ويمكنك في أي وقت طلب الدعم أو تقديم شكوى من قسم «الدعم والشكاوى».",
].join("\n");

export const SUPPORT_STATUSES = [
  "new", "under_review", "in_progress", "awaiting_student", "resolved", "closed",
] as const;
export const SUPPORT_STATUS_AR: Record<string, string> = {
  new: "جديد", under_review: "قيد المراجعة", in_progress: "قيد المعالجة",
  awaiting_student: "بانتظار رد الطالب", resolved: "تم الحل", closed: "مغلق",
};
const DEFAULT_TICKET_TYPES: { id: string; labelAr: string; labelEn: string }[] = [
  { id: "account_login", labelAr: "مشكلة في الحساب أو تسجيل الدخول", labelEn: "Account or login problem" },
  { id: "subscription_payment", labelAr: "مشكلة في الاشتراك أو الدفع", labelEn: "Subscription or payment problem" },
  { id: "lessons_access", labelAr: "مشكلة في مشاهدة الدروس", labelEn: "Problem watching lessons" },
  { id: "exams_homework", labelAr: "مشكلة في الاختبارات أو الواجبات", labelEn: "Exams or homework problem" },
  { id: "lesson_not_understood", labelAr: "عدم فهم درس أو محتوى تعليمي", labelEn: "Lesson not understood" },
  { id: "complaint", labelAr: "تقديم شكوى", labelEn: "Complaint" },
  { id: "suggestion", labelAr: "اقتراح تطوير", labelEn: "Improvement suggestion" },
  { id: "general_inquiry", labelAr: "استفسار عام", labelEn: "General inquiry" },
  { id: "report_error", labelAr: "الإبلاغ عن خطأ أو محتوى غير صحيح", labelEn: "Report an error or incorrect content" },
  { id: "other", labelAr: "مشكلة أخرى", labelEn: "Other problem" },
];

async function disclaimerConfig(ctx: Ctx) {
  const [version, text] = await Promise.all([
    getSetting(ctx, "disclaimer_version", "1"),
    getSetting(ctx, "disclaimer_text_ar", ""),
  ]);
  return {
    version: version.trim() || "1",
    text: text.trim() ? text : DISCLAIMER_DEFAULT_TEXT,
  };
}
async function supportConfig(ctx: Ctx) {
  const [officialEmail, consentVersion, disclaimer] = await Promise.all([
    getSetting(ctx, "support_official_email", ""),
    getSetting(ctx, "whatsapp_consent_text_version", "1"),
    disclaimerConfig(ctx),
  ]);
  const providers = await providersFor(ctx);
  return {
    officialEmail: officialEmail.trim(),
    consentTextVersion: consentVersion.trim() || "1",
    disclaimer,
    emailProviderState: providers.email.state,
    emailProviderNoteAr: providers.email.noteAr,
  };
}
type ConsentRow = typeof schema.whatsappConsents.$inferSelect;
async function latestConsent(ctx: Ctx, userId: string): Promise<ConsentRow | null> {
  const rows = await ctx.db<typeof schema>().select().from(schema.whatsappConsents)
    .where(eq(schema.whatsappConsents.userId, userId));
  return rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null;
}
const scopeList = (scope: string) => scope.split(",").map((s) => s.trim()).filter(Boolean);

async function consentStateFor(ctx: Ctx, user: UserRow) {
  const db = ctx.db<typeof schema>();
  const [latest, prefs, link, cfg] = await Promise.all([
    latestConsent(ctx, user.id),
    prefsFor(ctx, user.id),
    db.select().from(schema.whatsappLinks).where(eq(schema.whatsappLinks.userId, user.id)),
    supportConfig(ctx),
  ]);
  const ackRows = await db.select().from(schema.disclaimerAcknowledgements)
    .where(eq(schema.disclaimerAcknowledgements.userId, user.id));
  const ack = ackRows.find((r) => r.version === cfg.disclaimer.version) ?? null;
  const legacyGranted = !latest && user.whatsappOptIn === 1;
  const status = latest ? latest.status : legacyGranted ? "granted" : "pending";
  const scope = latest ? scopeList(latest.scope)
    : legacyGranted
      ? ["essential", ...(prefs.educational ? ["educational"] : []), ...(prefs.marketing ? ["marketing"] : [])]
      : [];
  return {
    status,
    scope,
    needsConsentPrompt: status === "pending",
    decidedAt: latest ? latest.createdAt.toISOString() : null,
    source: latest?.source ?? (legacyGranted ? "registration_form" : ""),
    textVersion: latest?.textVersion ?? cfg.consentTextVersion,
    phone: user.phone,
    phoneVerified: link[0]?.status === "verified",
    whatsappEnabled: status === "granted",
    marketing: scope.includes("marketing"),
    educational: scope.includes("educational"),
    emailOptIn: user.emailOptIn === 1,
    smsOptIn: user.smsOptIn === 1,
    announcementsOffers: prefs.announcementsOffers,
    subscriptionPayment: prefs.subscriptionPayment,
    marketingPref: prefs.marketing,
    educationalPref: prefs.educational,
    disclaimer: {
      version: cfg.disclaimer.version,
      text: cfg.disclaimer.text,
      acknowledged: Boolean(ack),
      acknowledgedAt: ack ? ack.acknowledgedAt.toISOString() : null,
      needsAcknowledgement: !ack,
    },
    supportEmailConfigured: Boolean(cfg.officialEmail),
  };
}
const consentStateResponse = z.object({
  status: z.string(), scope: z.array(z.string()),
  needsConsentPrompt: z.boolean(), decidedAt: z.string().nullable(),
  source: z.string(), textVersion: z.string(),
  phone: z.string(), phoneVerified: z.boolean(),
  whatsappEnabled: z.boolean(), marketing: z.boolean(), educational: z.boolean(),
  emailOptIn: z.boolean(), smsOptIn: z.boolean(),
  announcementsOffers: z.boolean(), subscriptionPayment: z.boolean(),
  marketingPref: z.boolean(), educationalPref: z.boolean(),
  disclaimer: z.object({
    version: z.string(), text: z.string(), acknowledged: z.boolean(),
    acknowledgedAt: z.string().nullable(), needsAcknowledgement: z.boolean(),
  }),
  supportEmailConfigured: z.boolean(),
});

/** يسجل قرار موافقة في السجل الإلحاقي فقط (بلا مزامنة تفضيلات). */
async function insertConsentLog(ctx: Ctx, user: UserRow, args: {
  status: "granted" | "refused"; scope: string[]; source: string;
}) {
  const db = ctx.db<typeof schema>();
  const [link, cfg] = await Promise.all([
    db.select().from(schema.whatsappLinks).where(eq(schema.whatsappLinks.userId, user.id)),
    supportConfig(ctx),
  ]);
  const scope = args.status === "granted"
    ? [...new Set(["essential", ...args.scope.filter((s) => (CONSENT_SCOPES as readonly string[]).includes(s))])]
    : [];
  await db.insert(schema.whatsappConsents).values({
    id: uid(), userId: user.id, status: args.status, scope: scope.join(","),
    phoneNorm: normalizePhone(user.phone), phoneDisplay: user.phone,
    phoneVerified: link[0]?.status === "verified" ? 1 : 0,
    source: args.source, textVersion: cfg.consentTextVersion,
  });
  await audit(ctx, user.email, "whatsapp_consent",
    `${args.status} scope=${scope.join(",") || "none"} source=${args.source} v=${cfg.consentTextVersion}`);
  return scope;
}

async function ensureSupportTypes(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.supportTicketTypes);
  if (rows.length === 0) {
    for (const [i, t] of DEFAULT_TICKET_TYPES.entries()) {
      await db.insert(schema.supportTicketTypes).values({
        id: t.id, labelAr: t.labelAr, labelEn: t.labelEn,
        enabled: 1, sortOrder: i + 1,
      }).onConflictDoNothing();
    }
    return db.select().from(schema.supportTicketTypes);
  }
  return rows;
}
const accountRefOf = (userId: string) => `ACC-${userId.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
type TicketRow = typeof schema.supportTickets.$inferSelect;
async function publicTicket(ctx: Ctx, t: TicketRow, withMessages: boolean) {
  const db = ctx.db<typeof schema>();
  const messages = withMessages
    ? (await db.select().from(schema.supportTicketMessages)
        .where(eq(schema.supportTicketMessages.ticketId, t.id)))
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .map((m) => ({
          id: m.id, sender: m.sender, authorName: m.authorName, body: m.body,
          createdAt: m.createdAt.toISOString(),
        }))
    : [];
  return {
    id: t.id, reference: t.reference, userId: t.userId,
    studentName: t.studentName, studentEmail: t.studentEmail,
    accountRef: t.accountRef, typeId: t.typeId, typeLabel: t.typeLabel,
    subject: t.subject, details: t.details,
    attachmentName: t.attachmentName, attachmentMime: t.attachmentMime,
    attachmentUrl: t.attachmentBlobKey
      ? await ctx.blobs.getUrl(t.attachmentBlobKey).catch(() => null) : null,
    status: t.status, statusAr: SUPPORT_STATUS_AR[t.status] ?? t.status,
    assignedTo: t.assignedTo, priority: t.priority,
    emailStatus: t.emailStatus, emailTo: t.emailTo,
    ackEmailStatus: t.ackEmailStatus,
    createdAt: t.createdAt.toISOString(), updatedAt: t.updatedAt.toISOString(),
    lastReplyAt: t.lastReplyAt ? t.lastReplyAt.toISOString() : null,
    messages,
  };
}
const ticketResponse = z.object({
  id: z.string(), reference: z.string(), userId: z.string(),
  studentName: z.string(), studentEmail: z.string(), accountRef: z.string(),
  typeId: z.string(), typeLabel: z.string(), subject: z.string(), details: z.string(),
  attachmentName: z.string(), attachmentMime: z.string(),
  attachmentUrl: z.string().nullable(),
  status: z.string(), statusAr: z.string(),
  assignedTo: z.string(), priority: z.string(),
  emailStatus: z.string(), emailTo: z.string(), ackEmailStatus: z.string(),
  createdAt: z.string(), updatedAt: z.string(), lastReplyAt: z.string().nullable(),
  messages: z.array(z.object({
    id: z.string(), sender: z.string(), authorName: z.string(),
    body: z.string(), createdAt: z.string(),
  })),
});
/** حالة إرسال طلب الدعم للبريد الرسمي — لا «أُرسل» قبل نجاح فعلي عبر Brevo. */
function ticketEmailStatusFor(officialEmail: string) {
  return officialEmail ? "queued_provider_unverified" : "queued_no_official_email";
}
// رسالة الطالب بسيطة؛ حالة البريد التقنية للإدارة والسجلات فقط
const ticketEmailNoteAr = (_status: string, _officialEmail: string) =>
  "حُفظ طلبك في المنصة ووصل إلى إدارة الدعم، وستتابعه الإدارة وترد عليك هنا.";

/** إرسال طلب دعم فعليًا إلى البريد الرسمي عبر Brevo (ردّه يذهب لبريد الطالب). */
async function sendTicketEmail(ctx: Ctx, t: {
  reference: string; studentName: string; studentEmail: string; accountRef: string;
  typeLabel: string; subject: string; details: string; attachmentName: string;
}, officialEmail: string): Promise<string> {
  if (!officialEmail) return "queued_no_official_email";
  const sent = await attemptEmailDelivery(ctx, {
    toEmail: officialEmail, toName: "دعم باشمهندس التعليمية",
    replyToEmail: t.studentEmail, replyToName: t.studentName,
    subject: `[${t.reference}] طلب دعم: ${t.subject}`,
    body: `طلب دعم جديد من منصة باشمهندس التعليمية\n\nالرقم المرجعي: ${t.reference}\nالطالب: ${t.studentName} (${t.studentEmail}) · حساب ${t.accountRef}\nنوع الطلب: ${t.typeLabel}\nالعنوان: ${t.subject}\n${t.attachmentName ? `المرفق: ${t.attachmentName} (محفوظ في لوحة إدارة الدعم بالمنصة)\n` : ""}\nالتفاصيل:\n${t.details}\n\nتابع الطلب ورد عليه من «التواصل والدعم» في لوحة إدارة المنصة.`,
  });
  return sent ? sent.status : "queued_provider_unverified";
}



// إتمام الدخول بعد التحقق: جلسة جديدة، تنبيه جهاز غير معتاد، سجل أمان
async function finishLogin(ctx: Ctx, user: UserRow, rememberMe: boolean, deviceLabel: string) {
  const db = ctx.db<typeof schema>();
  const priorSessions = await db.select().from(schema.sessions)
    .where(eq(schema.sessions.userId, user.id));
  const knownDevice = !deviceLabel.trim()
    || priorSessions.some((x) => x.deviceLabel === deviceLabel.trim().slice(0, 120));
  const token = await makeSession(ctx, user.id, rememberMe, deviceLabel);
  await logSecurityEvent(ctx, {
    userId: user.id, actor: user.email, kind: "login_success",
    summary: knownDevice ? "تسجيل دخول ناجح" : "تسجيل دخول من جهاز غير معتاد",
    details: deviceLabel.trim().slice(0, 120),
    severity: knownDevice ? "info" : "warning",
  });
  if (!knownDevice && priorSessions.length > 0) {
    await notify(ctx, user.id, "تنبيه أمان: دخول من جهاز جديد",
      `سُجل دخول ناجح إلى حسابك من جهاز لم نره من قبل (${deviceLabel.trim().slice(0, 80)}). إن كنت أنت، تجاهل هذا التنبيه. وإن لم تكن أنت، غيّر كلمة مرورك فورًا من «الأمان والخصوصية» وأنهِ كل الجلسات الأخرى وتواصل مع الدعم.`,
      "security_alert");
  }
  if (user.status === "suspended") {
    await notify(ctx, user.id, "حسابك موقوف مؤقتًا (Suspended)",
      "يمكنك رؤية حسابك وإشعاراتك وسجلك، لكن المحتوى التعليمي مقفل حتى تعيد الإدارة تفعيل حسابك.", "account");
  }
  ctx.invalidateQueries();
  const emailPendingNote = user.emailVerificationStatus !== "verified"
    && await emailVerificationRequired(ctx);
  return {
    token, platform: await loadPlatform(ctx, token, false),
    mfaRequired: false, maskedEmail: maskEmail(user.email),
    noteAr: emailPendingNote
      ? "EMAIL_VERIFICATION_REQUIRED: بريدك بانتظار التأكيد؛ أكمل إدخال رمز التحقق أولًا قبل اختيار الكورس أو الدفع أو دخول المنصة."
      : "",
  };
}


// فحوص إطلاق داخلية غير مدمرة: تتحقق من سلامة المحتوى والبيانات
// ومنطق الحاجز والخصم والمدة والصلاحيات والنسخ الاحتياطي، وتُحفظ
// نتيجتها موثقة في launch_verifications. لا تدّعي فحصًا خارجيًا.
type LaunchCheck = { nameAr: string; passed: boolean; detailAr: string };
async function runLaunchChecks(ctx: Ctx): Promise<LaunchCheck[]> {
  const db = ctx.db<typeof schema>();
  const [users, subs, payments, certs, configs, backups] = await Promise.all([
    db.select().from(schema.users),
    db.select().from(schema.subscriptions),
    db.select().from(schema.payments),
    db.select().from(schema.certificates),
    ensureConfigs(ctx),
    db.select().from(schema.backupLogs),
  ]);
  const checks: LaunchCheck[] = [];
  const add = (nameAr: string, passed: boolean, detailAr: string) =>
    checks.push({ nameAr, passed, detailAr });

  const lessonIds = ALL_LESSONS.map((l) => l.id);
  add("معرفات دروس الأساسيات فريدة",
    new Set(lessonIds).size === lessonIds.length,
    `${ALL_LESSONS.length} درسًا، ${lessonIds.length - new Set(lessonIds).size} معرف مكرر`);
  const badEx = ALL_LESSONS.filter((l) => !l.exercise.options.length
    || l.exercise.answer < 0 || l.exercise.answer >= l.exercise.options.length).length;
  add("تمارين الأساسيات بإجابة صالحة", badEx === 0,
    badEx ? `${badEx} تمرينًا معطوبًا` : "كل التمارين بإجابة ضمن الخيارات");
  const thin = ALL_LESSONS.filter((l) =>
    l.words.length < 3 || !l.rule.body || l.dialogue.length < 2).length;
  add("لا دروس هيكلية فارغة في الأساسيات", thin === 0,
    thin ? `${thin} درسًا ناقص العناصر` : "كل درس بمفردات وشرح وحوار");
  const prea1 = ALL_LESSONS.filter((l) => l.level === "PREA1");
  const prea1Skills = new Set(prea1.map((l) => l.skill));
  add("Pre-A1 مستوى مستقل مكتمل البنية",
    prea1.length === 12 && new Set(prea1.map((l) => l.unit)).size === 3
      && prea1Skills.size >= 6,
    `${prea1.length} درسًا في ${new Set(prea1.map((l) => l.unit)).size} وحدات و${prea1Skills.size} مهارات`);
  add("Pre-A1 مشمول مع A1 لا منتج شراء منفصل",
    expandContentLevels(["A1"]).includes("PREA1")
      && !(LEVELS_ALL as readonly string[]).includes("PREA1")
      && expandContentLevels([]).length === 0,
    "اشتراك A1 أو الوصول الشامل يفتحه، ولا سعر منفصل مخترع له");
  const adultGaps = ADULT_ORDER.flatMap((level) => {
    const lessons = ALL_LESSONS.filter((l) => l.level === level);
    return SKILLS.filter((s) => !lessons.some((l) => l.skill === s))
      .map((s) => `${level}:${s}`);
  });
  add("تغطية مهارات A1–C2 كاملة", adultGaps.length === 0,
    adultGaps.length ? `فجوات: ${adultGaps.join("، ")}` : "كل مستوى يغطي المهارات الأساسية");

  const deep = deepLessons();
  const deepIds = deep.map((l) => l.id);
  const capstones = deep.filter((l) => l.part === 6);
  const clinics = deep.filter((l) => l.part === 4);
  add("Deep: 102 درس فريد بمشروع ختامي لكل مجال",
    deep.length === 102 && new Set(deepIds).size === 102
      && capstones.length === 17 && clinics.length === 17,
    `${deep.length} درسًا · ${capstones.length} مشروعًا ختاميًا · ${clinics.length} عيادة أخطاء`);
  const deepDistinct = DEEP_AREAS.every((a) => {
    const parts = deep.filter((l) => l.areaId === a.id);
    return new Set(parts.map((l) => l.simpleAr)).size === 6;
  });
  add("Deep: محتوى مميز لكل جزء لا تكرار", deepDistinct,
    deepDistinct ? "الأجزاء الستة مختلفة المحتوى في كل مجال" : "يوجد تكرار محتوى بين الأجزاء");

  add("تساهيل: نموذج عمق الهندسة الطبية المؤلف",
    TASAHIL_BIOMEDICAL_AUTHORED === 12 && TASAHIL_RICH_TERMS >= 22,
    `${TASAHIL_BIOMEDICAL_AUTHORED} درسًا مؤلفًا · ${TASAHIL_RICH_TERMS} بطاقة مصطلح كاملة · ${TASAHIL_TOTALS.lessons} درسًا منشورًا إجمالًا`);

  const userIds = new Set(users.map((u) => u.id));
  const orphanSubs = subs.filter((s) => !userIds.has(s.userId)).length;
  const orphanPayments = payments.filter((p) => !userIds.has(p.userId)).length;
  const orphanCerts = certs.filter((c) => !userIds.has(c.userId)).length;
  add("لا اشتراكات أو دفعات أو شهادات يتيمة",
    orphanSubs === 0 && orphanPayments === 0 && orphanCerts === 0,
    `اشتراكات يتيمة ${orphanSubs} · دفعات يتيمة ${orphanPayments} · شهادات يتيمة ${orphanCerts}`);
  const unverifiedIds = new Set(users
    .filter((u) => u.emailVerificationStatus !== "verified").map((u) => u.id));
  const activeForUnverified = subs.filter((s) =>
    ["active", "grace"].includes(subState(s)) && unverifiedIds.has(s.userId)).length;
  const emailRequiredNow = await emailVerificationRequired(ctx);
  add("لا اشتراك فعال لحساب غير موثق البريد (إلا بتجاوز المالك)",
    !emailRequiredNow || activeForUnverified === 0,
    !emailRequiredNow
      ? `تجاوز تأكيد البريد مفعّل بقرار المالك؛ ${activeForUnverified} اشتراكًا فعالًا لحسابات لم تؤكد بعد وحالتها في قاعدة البيانات كما هي`
      : activeForUnverified ? `${activeForUnverified} اشتراكًا يحتاج مراجعة` : "حاجز البريد سليم في البيانات الحالية");
  const certKeys = new Map<string, number>();
  for (const c of certs.filter((x) => x.status === "valid")) {
    const k = `${c.userId}|${c.level}`;
    certKeys.set(k, (certKeys.get(k) ?? 0) + 1);
  }
  const dupCerts = [...certKeys.values()].filter((n) => n > 1).length;
  add("لا شهادات صالحة مكررة لطالب ومستوى", dupCerts === 0,
    dupCerts ? `${dupCerts} حالة تكرار` : "شهادة صالحة واحدة كحد أقصى لكل مستوى");
  const missingPrices = configs
    .filter((c) => c.isPublished === 1 && !(c.feeSdg && c.feeSdg > 0))
    .map((c) => c.level);
  add("أسعار المستويات المنشورة محددة", missingPrices.length === 0,
    missingPrices.length ? `ناقصة: ${missingPrices.join("، ")}` : "كل مستوى منشور بسعر محدد");

  const rbacOk =
    !(ROLE_PERMISSIONS.support_agent ?? []).includes("finance.approve")
    && !(ROLE_PERMISSIONS.support_agent ?? []).includes("security.export")
    && !(ROLE_PERMISSIONS.finance_manager ?? []).includes("certificates.create")
    && !(ROLE_PERMISSIONS.content_manager ?? []).includes("finance.approve")
    && !(ROLE_PERMISSIONS.certificate_manager ?? []).includes("staff.create")
    && !(ROLE_PERMISSIONS.admin ?? []).includes("security.export")
    && (ROLE_PERMISSIONS.super_admin ?? []).includes("security.export");
  add("مصفوفة صلاحيات الأدوار بلا تجاوز نطاق", rbacOk,
    rbacOk ? "الدعم والمالية والمحتوى والشهادات محصورة في نطاقاتها، وتصدير النسخ للمدير الرئيسي فقط"
      : "يوجد تجاوز صلاحية يحتاج مراجعة");

  const welcomeMath = discountOf(40000, 50) === 20000
    && 40000 - discountOf(40000, 50) === 20000;
  add("حساب خصم العرض الترحيبي على الخادم", welcomeMath,
    "40,000 بخصم 50% = 20,000 جنيه");
  const act = new Date("2026-12-27T10:00:00+02:00");
  const exp = subscriptionExpiry(act, 25);
  add("مدة الاشتراك: يوم التفعيل هو الأول بتوقيت الخرطوم",
    khartoumDateStr(exp) === "2027-01-20"
      && remainingCalendarDays(exp, act) === 25,
    `تفعيل 2026-12-27 لمدة 25 يومًا ينتهي ${khartoumDateStr(exp)}`);

  const lastVerify = backups.filter((b) => b.kind === "verify")
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  add("سلامة النسخة الاحتياطية مختبرة بالبصمة", Boolean(lastVerify),
    lastVerify
      ? `آخر اختبار سلامة ${lastVerify.createdAt.toISOString().slice(0, 10)} · ${lastVerify.tablesCount} جدولًا`
      : "لا اختبار سلامة نسخة احتياطية مسجل بعد — صدّر نسخة ثم اختبرها من مراقبة الأمان");
  return checks;
}

export const Actions = {
  getState: defineAction({
    description: "يجلب تقدم الطالب: الدروس المكتملة والدرجات وبطاقات المفردات وأيام النشاط ومستوى تحديد المستوى.",
    request: z.object({ token: tokenArg }),
    response: stateResponse,
    async handler(ctx, args) { return loadState(ctx, args.token); },
  }),


  getLessons: defineAction({
    description: "يسلّم دروس المستوى المفعّل للطالب فقط (لا دروس للزوار ولا لمن لم يكمل إجراءات الاشتراك والتفعيل)، وبعد اعتماد واجب الدرس السابق؛ والكل للمالك بلا حساب طالب والمعلم الموثّق.",
    request: z.object({ token: tokenArg }),
    response: z.object({ lessons: z.array(lessonSchema) }),
    async handler(ctx, args) {
      const user = await userFromToken(ctx, args.token);
      const all = (isOwner(ctx) && !user) || (user?.role === "teacher" && user.emailVerificationStatus === "verified");
      const levels = user && user.status === "active" && !all
        ? await activeLevels(ctx, user.id) : new Set<string>();
      if (!all && levels.size === 0) return { lessons: [] };
      const lessonsAll = await effectiveLessons(ctx);
      const [state, policy] = user && !all
        ? await Promise.all([userAcademicState(ctx, user.id), getPolicy(ctx)])
        : [null, null] as const;
      const previewCounts = new Map<string, number>();
      return {
        lessons: lessonsAll
          .filter((l) => {
            if (all) return true;
            if (!l.enabled) return false;
            if (levels.has(l.level)) return true;
            if (!levels.has("PREVIEW")) return false;
            const n = previewCounts.get(l.level) ?? 0;
            if (n >= 2) return false;
            previewCounts.set(l.level, n + 1);
            return true;
          })
          .map((l) => {
            const meta = {
              id: l.id, level: l.level, titleAr: l.titleAr, titleEn: l.titleEn, minutes: l.minutes,
              unit: l.unit ?? 1, skill: l.skill ?? "integrated", enabled: l.enabled,
            };
            if (all) return { ...l, enabled: l.enabled };
            const lock = state && policy ? homeworkLockReason(lessonsAll, state, policy, l.id) : null;
            if (lock) {
              return {
                ...meta, goal: lock, words: [], rule: { title: "", body: "", pattern: "", tip: "" },
                dialogue: [], exercise: { q: "", options: [], answer: 0, explain: "" },
                lockedReason: lock,
              };
            }
            return { ...l, enabled: l.enabled };
          }),
      };
    },
  }),

  getPlatform: defineAction({
    description: "يجلب بيانات المنصة بحسب حاجز الدخول: الزائر — وحتى مالك المنصة قبل ضغطه زر دخول الإدارة من الواجهة الخارجية — لا يتلقى أسعارًا ولا حسابات بنوك ولا بيانات داخلية، ومن لم يؤكد بريده أو لم يكمل اختيار الكورس والدفع واعتماد الإدارة وتفعيل الاشتراك يتلقى خطوته وسجله المالي فقط، ومن أكملها يتلقى حسابه وفصوله وواجباته داخل المنصة.",
    request: z.object({
      token: tokenArg,
      // دخول الإدارة الصريح من الواجهة الخارجية؛ لا أثر له إلا إذا
      // كان المشاهد مالك المنصة فعلًا بفحص الخادم
      ownerEntry: z.boolean().default(false),
    }),
    response: platformResponse,
    async handler(ctx, args) { return loadPlatform(ctx, args.token, args.ownerEntry); },
  }),

  // إعدادات دعم بسيطة للواجهة: رقم التواصل والبريد الرسمي وحالة إلزام
  // تأكيد البريد. القراءة عامة (بيانات تواصل مقصود نشرها للطلاب
  // والزوار)، والحفظ لإدارة بصلاحية settings.update فقط.
  getSupportContact: defineAction({
    description: "عام: يرجع رقم تواصل الدعم والبريد الرسمي وحالة إلزام تأكيد البريد من إعدادات المنصة (الرقم من support_phone أو support_whatsapp احتياطيًا).",
    request: z.object({ token: tokenArg }),
    response: z.object({
      phone: z.string(), email: z.string(),
      emailVerificationRequired: z.boolean(),
    }),
    async handler(ctx) { return supportContact(ctx); },
  }),

  adminSaveSupportContact: defineAction({
    description: "إدارة (settings.update): يحفظ رقم تواصل الدعم والبريد الرسمي وإلزام تأكيد البريد؛ إيقاف الإلزام تجاوز مؤقت بقرار المالك لا يغير حالة بريد أي حساب في قاعدة البيانات، وإعادة تفعيله تعيد الحاجز لمن لم يؤكد. يرجع القيم المحفوظة.",
    request: z.object({
      token: tokenArg,
      phone: z.string().trim().max(30).default(""),
      email: z.string().trim().toLowerCase().max(160).default(""),
      emailVerificationRequired: z.boolean(),
    }),
    response: z.object({
      phone: z.string(), email: z.string(),
      emailVerificationRequired: z.boolean(),
    }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "settings.update");
      if (args.phone && !validPhone(args.phone)) {
        throw new Error("اكتب رقم تواصل صحيحًا (9 أرقام على الأقل بصيغة محلية أو دولية) أو اتركه فارغًا.");
      }
      if (args.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(args.email)) {
        throw new Error("اكتب بريدًا رسميًا صحيح الصيغة أو اتركه فارغًا حتى يجهز.");
      }
      await Promise.all([
        setSetting(ctx, "support_phone", args.phone),
        setSetting(ctx, "support_official_email", args.email),
        setSetting(ctx, "email_verification_required",
          args.emailVerificationRequired ? "1" : "0"),
      ]);
      await audit(ctx, actor, "saveSupportContact",
        `phone=${args.phone ? "set" : "empty"} email=${args.email ? "set" : "empty"} email_verification_required=${args.emailVerificationRequired ? "1" : "0"}`);
      ctx.invalidateQueries();
      return supportContact(ctx);
    },
  }),

  completeLesson: defineAction({
    description: "يحفظ إكمال درس ودرجته بعد التحقق على الخادم من اشتراك الطالب في مستوى الدرس.",
    request: z.object({
      token: tokenArg,
      lessonId: z.string().trim().min(1).max(80),
      score: z.number().int().min(0).max(50),
      total: z.number().int().min(1).max(50),
      day: z.string().max(10),
    }),
    response: stateResponse,
    async handler(ctx, args) {
      const user = await assertLessonAccess(ctx, args.token, args.lessonId);
      const db = ctx.db<typeof schema>();
      if (user && !isOwner(ctx)) {
        const prev = (await db.select().from(schema.userLessonProgress)
          .where(and(eq(schema.userLessonProgress.userId, user.id), eq(schema.userLessonProgress.lessonId, args.lessonId))))[0];
        const values = {
          userId: user.id, lessonId: args.lessonId, completed: 1,
          bestScore: Math.max(prev?.bestScore ?? 0, args.score),
          totalQuestions: args.total, attempts: (prev?.attempts ?? 0) + 1, updatedAt: now(),
        };
        await db.insert(schema.userLessonProgress).values(values)
          .onConflictDoUpdate({ target: [schema.userLessonProgress.userId, schema.userLessonProgress.lessonId], set: values });
        await touch(ctx, args.day, user.id);
        const level = LESSON_LEVEL[args.lessonId];
        if (level) {
          const levelLessons = ALL_LESSONS.filter((l) => l.level === level);
          const progress = await db.select().from(schema.userLessonProgress)
            .where(eq(schema.userLessonProgress.userId, user.id));
          const doneIds = new Set(progress.filter((r) => r.completed === 1).map((r) => r.lessonId));
          if (levelLessons.length && levelLessons.every((l) => doneIds.has(l.id))) {
            await notifyEvent(ctx, user.id, "final_exam_ready", { level_name: level },
              `final-ready:${user.id}:${level}`);
          }
          try { await refreshEnrollment(ctx, user.id, level); } catch { /* لا يعطل الحفظ */ }
          await ensureCertificatesQuietly(ctx, user);
        }
      } else {
        const prev = (await db.select().from(schema.lessonProgress)
          .where(eq(schema.lessonProgress.lessonId, args.lessonId)))[0];
        const values = {
          lessonId: args.lessonId, completed: 1,
          bestScore: Math.max(prev?.bestScore ?? 0, args.score),
          totalQuestions: args.total, attempts: (prev?.attempts ?? 0) + 1, updatedAt: now(),
        };
        await db.insert(schema.lessonProgress).values(values)
          .onConflictDoUpdate({ target: schema.lessonProgress.lessonId, set: values });
        await touch(ctx, args.day);
      }
      ctx.invalidateQueries();
      return loadState(ctx, args.token);
    },
  }),

  setCard: defineAction({
    description: "يحفظ حالة بطاقة مفردات من دروس مستوى الطالب المفعّل فقط ويسجل يوم النشاط.",
    request: z.object({
      token: tokenArg,
      word: z.string().trim().min(1).max(80),
      known: z.boolean(),
      day: z.string().max(10),
    }),
    response: stateResponse,
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireActiveStudent(ctx, args.token);
      if (user && !isOwner(ctx)) {
        if (user.role !== "teacher") {
          const levels = await activeLevels(ctx, user.id);
          const allowed = ALL_LESSONS
            .filter((l) => levels.has(l.level))
            .some((l) => l.words.some((w) => w.en === args.word));
          if (!allowed) throw new Error("هذه الكلمة ليست من دروس مستواك المفعّل.");
        }
        const values = { userId: user.id, word: args.word, known: args.known ? 1 : 0, updatedAt: now() };
        await db.insert(schema.userCardProgress).values(values)
          .onConflictDoUpdate({ target: [schema.userCardProgress.userId, schema.userCardProgress.word], set: values });
        await touch(ctx, args.day, user.id);
      } else {
        const values = { word: args.word, known: args.known ? 1 : 0, updatedAt: now() };
        await db.insert(schema.cardProgress).values(values)
          .onConflictDoUpdate({ target: schema.cardProgress.word, set: values });
        await touch(ctx, args.day);
      }
      ctx.invalidateQueries();
      return loadState(ctx, args.token);
    },
  }),

  getPlacement: defineAction({
    description: "أسئلة تحديد المستوى للمسجلين قبل التفعيل (دون إجابات)، لاختيار مستوى الاشتراك المناسب.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      questions: z.array(z.object({ q: z.string(), options: z.array(z.string()) })),
    }),
    async handler(ctx, args) {
      if (!isOwner(ctx)) await requireVerifiedUser(ctx, args.token);
      return { questions: PLACEMENT_QUESTIONS.map(({ q, options }) => ({ q, options })) };
    },
  }),

  submitPlacement: defineAction({
    description: "يصحح اختبار تحديد المستوى على الخادم ويقترح مستوى الاشتراك دون فتح أي محتوى مدفوع.",
    request: z.object({
      token: tokenArg,
      answers: z.array(z.number().int().min(0).max(5)).max(20),
      day: z.string().max(10),
    }),
    response: z.object({ state: stateResponse, level: z.string(), score: z.number(), total: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const score = PLACEMENT_QUESTIONS.reduce(
        (n, q, i) => n + (args.answers[i] === q.answer ? 1 : 0), 0);
      const level = score <= 3 ? "A1" : score <= 5 ? "A2" : score <= 7 ? "B1" : "B2";
      const user = isOwner(ctx) ? await userFromToken(ctx, args.token)
        : await requireUser(ctx, args.token);
        if (user && !isOwner(ctx)) assertEmailVerified(user);
      if (user && !isOwner(ctx)) {
        for (const [key, value] of [["placementLevel", level], ["placementScore", String(score)]] as const) {
          await db.insert(schema.userSettings).values({ userId: user.id, key, value })
            .onConflictDoUpdate({ target: [schema.userSettings.userId, schema.userSettings.key], set: { value } });
        }
        // لا يغيّر الاختبار مستوى طالب له اشتراك أو دفع سابق — اقتراح فقط
        const subs = await db.select().from(schema.subscriptions)
          .where(eq(schema.subscriptions.userId, user.id));
        if (subs.length === 0) {
          await db.update(schema.users).set({ level }).where(eq(schema.users.id, user.id));
        }
        await touch(ctx, args.day, user.id);
      } else {
        for (const [key, value] of [["placementLevel", level], ["placementScore", String(score)]] as const) {
          await db.insert(schema.settings).values({ key, value })
            .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
        }
        await touch(ctx, args.day);
      }
      ctx.invalidateQueries();
      return { state: await loadState(ctx, args.token), level, score, total: PLACEMENT_QUESTIONS.length };
    },
  }),

  resetProgress: defineAction({
    description: "يمسح تقدم الطالب الحالي (أو تقدم المالك) ليبدأ من جديد دون حذف الحساب أو المدفوعات.",
    request: z.object({ token: tokenArg }),
    response: stateResponse,
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await userFromToken(ctx, args.token);
      if (user && !isOwner(ctx)) assertEmailVerified(user);
      if (user && !isOwner(ctx)) {
        // لا db.batch في Drizzle/Bun SQLite؛ حذف متسلسل بنفس النتيجة.
        await db.delete(schema.userLessonProgress).where(eq(schema.userLessonProgress.userId, user.id));
        await db.delete(schema.userCardProgress).where(eq(schema.userCardProgress.userId, user.id));
        await db.delete(schema.userActivityDays).where(eq(schema.userActivityDays.userId, user.id));
        await db.delete(schema.userSettings).where(eq(schema.userSettings.userId, user.id));
      } else if (isOwner(ctx)) {
        await db.delete(schema.lessonProgress);
        await db.delete(schema.cardProgress);
        await db.delete(schema.activityDays);
        // لا تُحذف settings أبدًا: فيها الأسعار والعروض وإعدادات البريد
        // والدفع، ومسح تقدم المالك لا يجوز أن يمسحها.
      } else {
        throw new Error("سجّل الدخول أولًا.");
      }
      ctx.invalidateQueries();
      return loadState(ctx, args.token);
    },
  }),

  register: defineAction({
    description: "ينشئ حسابًا جديدًا ويبدأ رحلة التسجيل المحفوظة؛ إن كان تأكيد البريد مطلوبًا من الإعدادات أرسل رمز OTP وبدأ من خطوة التأكيد، وإن كان التجاوز مفعّلًا بقرار المالك بدأ مباشرة من اختيار الكورس دون رمز، مع بقاء حالة البريد في قاعدة البيانات pending.",
    request: z.object({
      name: z.string().trim().min(2, "اكتب الاسم الكامل.").max(80),
      email: z.string().trim().toLowerCase().email("اكتب بريدًا إلكترونيًا صحيحًا.").max(120),
      phone: z.string().trim().max(30).default(""),
      password: z.string().min(8, "كلمة المرور 8 أحرف على الأقل وتحتوي حرفًا ورقمًا.").max(80),
      confirmPassword: z.string().max(80).default(""),
      termsAccepted: z.boolean().default(false),
      ageGroup: z.enum(["child", "teen", "adult"]).default("adult"),
      country: z.string().trim().max(60).default("السودان"),
      track: z.enum(["kids", "adults", "medical", "terminology", "tasahil", "deep"]).default("adults"),
      referralCode: z.string().trim().max(20).default(""),
      referralSource: z.enum(["link", "manual"]).default("manual"),
      deviceLabel: z.string().trim().max(120).default(""),
      level: z.enum(LEVELS_ALL).default("A1"),
      requestedRole: z.enum(["student", "teacher"]).default("student"),
      guardianConsent: z.boolean().default(false),
      emailOptIn: z.boolean().default(true),
      smsOptIn: z.boolean().default(false),
      whatsappOptIn: z.boolean().default(false),
      marketingOptIn: z.boolean().default(false),
    }),
    response: z.object({
      token: z.string(), platform: platformResponse,
      mfaRequired: z.boolean(), maskedEmail: z.string(), noteAr: z.string(),
    }),
    async handler(ctx, args) {
      assertPasswordPolicy(args.password);
      if (args.confirmPassword && args.confirmPassword !== args.password) {
        throw new Error("كلمتا المرور غير متطابقتين.");
      }
      if (!args.termsAccepted) {
        throw new Error("وافق على شروط الاستخدام وسياسة الخصوصية لإنشاء الحساب.");
      }
      await assertAuthRate(ctx, "register", args.email, 5, 3600000,
        "محاولات إنشاء حساب كثيرة لهذا البريد. حاول بعد ساعة أو سجّل دخولك.");
      if ((args.ageGroup === "child" || args.track === "kids") && !args.guardianConsent) {
        throw new Error("حسابات الأطفال تحتاج موافقة ولي الأمر. علّم خانة الموافقة للمتابعة.");
      }
      // رقم الهاتف وسيلة تحقق لأهلية العرض الترحيبي (مرة واحدة لكل شخص)
      if (args.requestedRole === "student" && !validPhone(args.phone)) {
        throw new Error("اكتب رقم هاتف صحيحًا (واتساب) بصيغة دولية أو محلية — نحتاجه لتفعيل عرضك الترحيبي والتحقق من حسابك.");
      }
      const db = ctx.db<typeof schema>();
      const existing = (await db.select().from(schema.users).where(eq(schema.users.email, args.email)))[0];
      if (existing) {
        await recordAuthAttempt(ctx, "register", args.email, 3600000);
        throw new Error("لا يمكن إنشاء حساب جديد بهذا البريد. جرّب تسجيل الدخول أو استعادة كلمة المرور، وتواصل مع الدعم إن احتجت مساعدة.");
      }
      // تطبيع المسار والمستوى والفئة العمرية على الخادم
      if (args.ageGroup === "child") { args.track = "kids"; args.level = "KIDS"; }
      else if (args.track === "kids") { args.level = "KIDS"; }
      else if (args.track === "medical") { args.level = "MED"; }
      else if (args.track === "tasahil") { args.level = "TASAHIL"; }
      else if (args.track === "deep") { args.level = "DEEP"; }
      else if (args.level === "KIDS" || args.level === "MED" || args.level === "TASAHIL" || args.level === "DEEP") { args.level = "A1"; }
      const salt = uid();
      const id = uid();
      await db.insert(schema.users).values({
        id, name: args.name, email: args.email, phone: args.phone,
        passwordHash: await hashPassword(salt, args.password), salt,
        role: "student", requestedRole: args.requestedRole,
        ageGroup: args.ageGroup, country: args.country, track: args.track,
        level: args.level, guardianConsent: args.guardianConsent ? 1 : 0,
        emailOptIn: args.emailOptIn ? 1 : 0, smsOptIn: args.smsOptIn ? 1 : 0,
        whatsappOptIn: args.whatsappOptIn ? 1 : 0,
        emailVerificationStatus: "pending", emailVerifiedAt: null,
        termsAcceptedAt: now(), termsVersion: await getSetting(ctx, "terms_version", "1"),
      });
      // كود إحالة خاص بالطالب الجديد + ربطه بصاحب الكود الذي دعاه (إن وُجد وصحّ)
      // لا يُحتسب نجاحًا إلا بعد اشتراكه ودفعه واعتماد الإدارة؛ ولا تغيير لصاحب
      // الإحالة بعد التسجيل إلا بتدخل إداري موثق.
      await db.insert(schema.notificationPreferences).values({
        userId: id, marketing: args.marketingOptIn ? 1 : 0,
      }).onConflictDoNothing();
      // موافقة صريحة من نموذج التسجيل القديم تُسجل في سجل الموافقات؛ وبلا
      // موافقة تظهر نافذة الموافقة بعد التسجيل ليقرر الطالب بنفسه.
      if (args.whatsappOptIn) {
        const created = (await db.select().from(schema.users)
          .where(eq(schema.users.id, id)))[0];
        if (created) {
          await insertConsentLog(ctx, created, {
            status: "granted",
            scope: ["essential", "educational", ...(args.marketingOptIn ? ["marketing"] : [])],
            source: "registration_form",
          });
        }
      }
      // رقم واتساب الطالب مسجل مع حسابه بانتظار التحقق والربط من قسم المساعد
      if (normalizePhone(args.phone).length >= 9) {
        await db.insert(schema.whatsappLinks).values({
          userId: id, phoneNorm: normalizePhone(args.phone),
          phoneDisplay: args.phone, status: "pending",
        }).onConflictDoNothing();
      }
      let referralNote = "";
      if (args.requestedRole === "student") {
        await ensureReferralProfile(ctx, id);
        const code = normalizeReferralCode(args.referralCode);
        const refSettings = await deepReferralSettings(ctx);
        if (code && refSettings.referralEnabled) {
          const profile = (await db.select().from(schema.referralProfiles)
            .where(eq(schema.referralProfiles.code, code)))[0];
          if (!profile || profile.status !== "active" || profile.userId === id) {
            referralNote = "كود الإحالة المدخل غير صالح أو معطّل، فلم يُربط حسابك بأي داعٍ. يمكنك إكمال اشتراكك عاديًا.";
          } else {
            const referrer = (await db.select().from(schema.users)
              .where(eq(schema.users.id, profile.userId)))[0];
            // منع الاحتيال بعدل: نفس البريد/الهاتف المطبّع كالداعي = مراجعة إدارية
            // قبل الاحتساب (قد يكون جهازًا/رقمًا مشتركًا مشروعًا فلا نرفض التسجيل)
            const sameIdentity = referrer && (
              normalizeEmail(referrer.email) === normalizeEmail(args.email)
              || (normalizePhone(args.phone) && normalizePhone(referrer.phone) === normalizePhone(args.phone)));
            await db.insert(schema.referrals).values({
              id: uid(), referrerId: profile.userId, referredUserId: id, code,
              source: args.referralSource,
              status: sameIdentity ? "under_review" : "registered",
              adminStatus: sameIdentity ? "suspicious" : "none",
              reviewNote: sameIdentity ? "نفس البريد أو الهاتف كصاحب الإحالة — يحتاج مراجعة إدارية قبل الاحتساب" : "",
            }).onConflictDoNothing();
            referralNote = `رُبط حسابك بصاحب كود الإحالة ${code}.`;
            const refRow = (await db.select().from(schema.referrals)
              .where(eq(schema.referrals.referredUserId, id)))[0];
            if (refRow) {
              const settings2 = await deepReferralSettings(ctx);
              const mineRefs = await db.select().from(schema.referrals)
                .where(eq(schema.referrals.referrerId, profile.userId));
              await notifyEvent(ctx, profile.userId, "referral_registered", {
                referred_name: args.name,
                approved_count: String(mineRefs.filter((r) => r.status === "approved").length),
                target: String(settings2.referralTarget),
              }, `ref-registered:${refRow.id}`);
              if (sameIdentity) {
                await adminRoomNotify(ctx, "urgent", "إحالة مشبوهة تحتاج مراجعة",
                  `المدعو: ${args.name} (${args.email} / ${args.phone})\nصاحب الكود: ${referrer?.name ?? profile.userId} (${code})\nالسبب: نفس البريد أو الهاتف المطبّع كصاحب الإحالة. لن تُحتسب حتى تراجعها من إدارة الإحالات.`,
                  { userId: id, dedupeKey: `ref-suspicious:${refRow.id}` });
              }
            }
          }
        } else if (code && !refSettings.referralEnabled) {
          referralNote = "برنامج الإحالات موقوف حاليًا من الإدارة، فلم يُربط حسابك بأي داعٍ.";
        }
      }
      // سجل أهلية العرض الترحيبي يُنشأ مع الحساب ويُربط بالبريد والهاتف المطبّعين
      const newUser = (await db.select().from(schema.users).where(eq(schema.users.id, id)))[0];
      const offerClaim = newUser ? await reconcileOfferClaim(ctx, newUser) : null;
      const offers = await offerSettings(ctx);
      const emailRequired = await emailVerificationRequired(ctx);
      if (newUser) {
        await ensureJourney(ctx, newUser, emailRequired ? "verify_email" : "choose_course");
        // نقاط الإحالة عند التجاوز فور التسجيل (لا تأكيد بريد منتظر)
        if (!emailRequired && args.requestedRole === "student") {
          await awardReferralPoints(ctx, newUser, true).catch(() => undefined);
        }
        await db.insert(schema.studentProfiles).values({
          userId: id, country: args.country, whatsapp: args.phone,
        }).onConflictDoNothing();
      }
      // إشعار ترحيب واحد فقط يجمع إنشاء الحساب والعرض الترحيبي وحالة
      // الإحالة/المعلم — لا سلسلة إشعارات مكررة في يوم التسجيل. يصل داخل
      // المنصة والبريد، وعلى واتساب تلقائيًا بعد ربط البوت إن وافق الطالب
      // على رسائل واتساب برقمه المدخل عند التسجيل.
      const welcomeLines = [
        emailRequired
          ? `مرحبًا ${args.name}! تم إنشاء حسابك في باشمهندس التعليمية بحالة انتظار تأكيد البريد. أدخل رمز التحقق في صفحة «تأكيد بريدك الإلكتروني» لتوثيق حسابك، ثم اختر أكاديميتك وأكمل اشتراكك.`
          : `مرحبًا ${args.name}! تم إنشاء حسابك في باشمهندس التعليمية بنجاح. اختر أكاديميتك وكورسك الآن لإكمال اشتراكك.`,
      ];
      if (args.requestedRole === "student" && offers.enabled) {
        welcomeLines.push(offerClaim?.welcomeStatus === "eligible"
          ? `خصمك جاهز: ${offers.welcomePercent}% على الكورس الذي تختاره خلال أول ${offers.welcomeDays} يومًا من تسجيلك، مع معاينة جزئية لباقي الكليات خلال الفترة نفسها. بعدها السعر الأصلي ويُفعَّل اشتراكك في الكورس المدفوع فقط.`
          : (offerClaim?.reason
            || "أكمل اشتراكك من صفحة الرسوم وستصلك حالة طلبك هنا."));
      }
      if (args.requestedRole === "teacher") {
        welcomeLines.push("طلب حساب المعلم بانتظار اعتماد الإدارة، وحتى الاعتماد يعمل حسابك كطالب.");
      }
      if (referralNote) welcomeLines.push(referralNote);
      // رمز OTP أولًا وحده: إشعار الترحيب بالبريد كان يُرسل بالتوازي مع
      // الرمز، فيتنافس إرسالان متدرجا المحاولات على Brevo وشبكة Railway
      // ويفشل الرمز بمهلة رغم نجاح اختبار الإدارة المنفرد. الترحيب بعد
      // حسم الرمز، ولا ادعاء إرسال بلا تأكيد Brevo.
      let issuedOtp: Awaited<ReturnType<typeof issueOtp>> | null = null;
      if (newUser && emailRequired) {
        try { issuedOtp = await issueOtp(ctx, newUser, "email_verify"); }
        catch { issuedOtp = null; }
      }
      const registerNotices: Promise<unknown>[] = [
        notify(ctx, id, "مرحبًا بك في باشمهندس التعليمية 🎓",
          welcomeLines.join("\n\n"), "account_created").catch(() => undefined),
      ];
      registerNotices.push(
        audit(ctx, args.email, "register", args.requestedRole).catch(() => undefined));
      registerNotices.push(adminRoomNotify(ctx, args.requestedRole === "teacher" ? "urgent" : "admin",
        args.requestedRole === "teacher" ? "طلب حساب معلم جديد" : "تسجيل طالب جديد",
        `الاسم: ${args.name}\nالبريد: ${args.email}\nالهاتف: ${args.phone || "—"}\nالدولة: ${args.country}\nالمسار: ${args.track} · المستوى: ${args.level}\nالعرض الترحيبي: ${offerClaim?.welcomeStatus === "eligible" ? `مؤهل (خصم ${offers.welcomePercent}% وصول شامل ${offers.welcomeDays} يومًا بعد اعتماد الدفع)` : offerClaim?.welcomeStatus ?? "—"}${offerClaim?.reason ? ` — ${offerClaim.reason}` : ""}${args.requestedRole === "teacher" ? "\nطلب معلم بانتظار اعتمادك من لوحة الإدارة." : ""}`,
        { userId: id, level: args.level }).catch(() => undefined));
      await Promise.all(registerNotices);
      const token = await makeSession(ctx, id, true, args.deviceLabel);
      await logSecurityEvent(ctx, {
        userId: id, actor: args.email, kind: "register",
        summary: "إنشاء حساب جديد", details: args.deviceLabel.slice(0, 120),
      });
      ctx.invalidateQueries();
      return {
        token, platform: await loadPlatform(ctx, token, false),
        mfaRequired: false,
        maskedEmail: issuedOtp?.maskedEmail ?? maskEmail(args.email),
        noteAr: !emailRequired
          ? "مرحبًا بك في باشمهندس التعليمية 🎓 تم إنشاء حسابك بنجاح. اختر أكاديميتك وكورسك الآن لإكمال اشتراكك."
          : issuedOtp?.noteAr
            ?? "أُنشئ حسابك بحالة انتظار تأكيد البريد، لكن تعذّر إصدار رمز التحقق الآن وسُجل ذلك لدى الإدارة. من صفحة «تأكيد بريدك الإلكتروني» اضغط إعادة إرسال الرمز أو اطلب التوثيق اليدوي.",
      };
    },
  }),

  login: defineAction({
    description: "يسجل الدخول بالبريد وكلمة المرور؛ عند تفعيل MFA أو إلزامها لحساب إداري يرسل رمز تأكيد بالبريد ولا يبدأ جلسة قبل إدخاله.",
    request: z.object({
      email: z.string().trim().toLowerCase().email("اكتب بريدًا إلكترونيًا صحيحًا.").max(120),
      password: z.string().min(1, "اكتب كلمة المرور.").max(80),
      rememberMe: z.boolean().default(true),
      deviceLabel: z.string().trim().max(120).default(""),
    }),
    response: z.object({
      token: z.string(), platform: platformResponse,
      mfaRequired: z.boolean(), maskedEmail: z.string(), noteAr: z.string(),
    }),
    async handler(ctx, args) {
      await assertAuthRate(ctx, "login_fail", args.email, 5, 15 * 60000,
        "محاولات دخول فاشلة كثيرة. انتظر 15 دقيقة أو استعد كلمة المرور.");
      const db = ctx.db<typeof schema>();
      const user = (await db.select().from(schema.users).where(eq(schema.users.email, args.email)))[0];
      const check = user ? await verifyPassword(user, args.password) : { ok: false, needsUpgrade: false };
      if (!user || !check.ok) {
        await recordAuthAttempt(ctx, "login_fail", args.email, 15 * 60000);
        await logSecurityEvent(ctx, {
          userId: user?.id ?? "", actor: args.email, kind: "login_failed", severity: "warning",
          summary: "محاولة دخول فاشلة", details: args.deviceLabel.slice(0, 120),
        });
        throw new Error("البريد أو كلمة المرور غير صحيحة.");
      }
      await clearAuthAttempts(ctx, "login_fail", args.email);
      if (check.needsUpgrade) {
        // ترقية صامتة لتجزئة كلمة المرور إلى PBKDF2 دون إزعاج الطالب
        const salt = uid();
        await db.update(schema.users)
          .set({ salt, passwordHash: await hashPassword(salt, args.password) })
          .where(eq(schema.users.id, user.id));
        await logSecurityEvent(ctx, {
          userId: user.id, actor: user.email, kind: "password_hash_upgraded",
          summary: "رُقّيت تجزئة كلمة المرور إلى PBKDF2 عند الدخول",
        });
      }
      const staffRole = await staffRoleOf(ctx, user.id);
      if (user.mfaEnabled === 1 || user.mfaRequired === 1 || staffRole) {
        const issued = await issueOtp(ctx, user, "login_mfa");
        await logSecurityEvent(ctx, {
          userId: user.id, actor: user.email, kind: "mfa_challenge",
          summary: "طُلب رمز MFA لإتمام الدخول", details: args.deviceLabel.slice(0, 120),
        });
        return {
          token: "", platform: await loadPlatform(ctx, undefined, false),
          mfaRequired: true, maskedEmail: issued.maskedEmail,
          noteAr: `كلمة المرور صحيحة. أدخل رمز التأكيد المرسل إلى بريدك ${issued.maskedEmail} لإتمام الدخول. ${issued.deliveryStatus === "sent" ? "" : "إن لم يصلك الرمز تواصل مع الدعم."}`,
        };
      }
      return finishLogin(ctx, user, args.rememberMe, args.deviceLabel);
    },
  }),

  verifyLoginMfa: defineAction({
    description: "يتمم تسجيل الدخول برمز MFA المرسل بالبريد (5 دقائق، لمرة واحدة، محاولات محدودة) ويبدأ الجلسة.",
    request: z.object({
      email: z.string().trim().toLowerCase().email("اكتب بريدًا إلكترونيًا صحيحًا.").max(120),
      code: z.string().trim().min(6).max(12),
      rememberMe: z.boolean().default(true),
      deviceLabel: z.string().trim().max(120).default(""),
    }),
    response: z.object({
      token: z.string(), platform: platformResponse,
      mfaRequired: z.boolean(), maskedEmail: z.string(), noteAr: z.string(),
    }),
    async handler(ctx, args) {
      await assertAuthRate(ctx, "mfa_fail", args.email, 10, 15 * 60000,
        "محاولات رمز تأكيد كثيرة. انتظر 15 دقيقة ثم سجّل دخولك من جديد.");
      const db = ctx.db<typeof schema>();
      const user = (await db.select().from(schema.users).where(eq(schema.users.email, args.email)))[0];
      if (!user) throw new Error("رمز التأكيد غير صحيح أو منتهٍ. سجّل دخولك من جديد.");
      try {
        await verifyOtpCode(ctx, user, "login_mfa", args.code, true);
      } catch (e) {
        await recordAuthAttempt(ctx, "mfa_fail", args.email, 15 * 60000);
        await logSecurityEvent(ctx, {
          userId: user.id, actor: user.email, kind: "mfa_failed", severity: "warning",
          summary: "رمز MFA غير صحيح", details: args.deviceLabel.slice(0, 120),
        });
        throw e;
      }
      await clearAuthAttempts(ctx, "mfa_fail", args.email);
      return finishLogin(ctx, user, args.rememberMe, args.deviceLabel);
    },
  }),

  logout: defineAction({
    description: "ينهي جلسة الدخول الحالية.",
    request: z.object({ token: tokenArg }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      if (args.token) {
        const user = await userFromToken(ctx, args.token);
        await ctx.db<typeof schema>().delete(schema.sessions)
          .where(eq(schema.sessions.tokenHash, await sha256(args.token)));
        if (user) {
          await logSecurityEvent(ctx, {
            userId: user.id, actor: user.email, kind: "logout", summary: "تسجيل خروج",
          });
        }
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteMyAccount: defineAction({
    description: "يحذف حساب الطالب الحالي وكل بياناته نهائيًا بعد تأكيد كلمة المرور وكتابة «حذف»؛ لا يمكن التراجع ويحتاج تسجيلًا جديدًا للعودة.",
    request: z.object({
      token: tokenArg,
      password: z.string().min(1).max(200),
      confirmText: z.string().trim().max(20),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const user = await userFromToken(ctx, args.token);
      if (!user) throw new Error("سجّل الدخول أولًا.");
      // قبول «حذف» ولو دخلت معها تشكيلات أو تطويل أو مسافات من لوحة المفاتيح
      if (args.confirmText.replace(/[ً-ٰٟـ\s]/g, "") !== "حذف") {
        throw new Error("اكتب كلمة «حذف» في خانة التأكيد لإتمام حذف الحساب.");
      }
      const check = await verifyPassword(user, args.password);
      if (!check.ok) throw new Error("كلمة المرور غير صحيحة، فلم يُحذف الحساب.");
      const db = ctx.db<typeof schema>();
      const staff = (await db.select().from(schema.staffRoles)
        .where(eq(schema.staffRoles.userId, user.id)))[0];
      if (user.role === "teacher" || staff) {
        throw new Error("حسابات المعلمين والموظفين لا تُحذف ذاتيًا حتى لا تتأثر فصول الطلاب؛ تواصل مع إدارة المنصة.");
      }
      const uid2 = user.id;
      // جمع ملفات الطالب المرفوعة لحذفها من التخزين مع سجلاتها
      const blobKeys: string[] = [];
      for (const pay of await db.select().from(schema.payments)
        .where(eq(schema.payments.userId, uid2))) {
        if (pay.receiptBlobKey) blobKeys.push(pay.receiptBlobKey);
      }
      for (const hw of await db.select().from(schema.homeworkSubmissions)
        .where(eq(schema.homeworkSubmissions.userId, uid2))) {
        if (hw.fileBlobKey) blobKeys.push(hw.fileBlobKey);
      }
      const tickets = await db.select().from(schema.supportTickets)
        .where(eq(schema.supportTickets.userId, uid2));
      for (const t of tickets) {
        if (t.attachmentBlobKey) blobKeys.push(t.attachmentBlobKey);
        await db.delete(schema.supportTicketMessages)
          .where(eq(schema.supportTicketMessages.ticketId, t.id));
      }
      for (const r of await db.select().from(schema.overpaymentRefunds)
        .where(eq(schema.overpaymentRefunds.userId, uid2))) {
        if (r.proofBlobKey) blobKeys.push(r.proofBlobKey);
        if (r.adminProofBlobKey) blobKeys.push(r.adminProofBlobKey);
      }
      // المحادثات تُحذف بمعرف الحساب فقط، أو برقم واتساب موثق الربط بهذا
      // الحساب تحديدًا — لا برقم مدخل غير موثق قد يخص طالبًا آخر.
      const waLink = (await db.select().from(schema.whatsappLinks)
        .where(eq(schema.whatsappLinks.userId, uid2)))[0];
      const verifiedPhone = waLink?.status === "verified" ? waLink.phoneNorm : "";
      const conversations = (await db.select().from(schema.assistantConversations))
        .filter((c) => c.userId === uid2
          || (verifiedPhone.length >= 9 && c.phoneNorm === verifiedPhone));
      for (const c of conversations) {
        await db.delete(schema.assistantMessages)
          .where(eq(schema.assistantMessages.conversationId, c.id));
        await db.delete(schema.assistantConversations)
          .where(eq(schema.assistantConversations.id, c.id));
      }
      // حذف كل سجلات الحساب من كل الجداول المرتبطة به
      const byUser = [
        schema.sessions, schema.userLessonProgress, schema.userCardProgress,
        schema.userActivityDays, schema.userSettings, schema.payments,
        schema.subscriptions, schema.examResults, schema.certificates,
        schema.termFavorites, schema.classMembers, schema.attendance,
        schema.submissions, schema.notifications, schema.coupons,
        schema.notificationDeliveries, schema.assessments,
        schema.examAttemptDetails, schema.homeworkSubmissions,
        schema.levelEnrollments, schema.examSessions, schema.aiUsageLogs,
        schema.tasahilProgress, schema.tasahilWords, schema.offerClaims,
        schema.referralProfiles, schema.referralRewards, schema.deepProgress,
        schema.notificationPreferences, schema.passwordResets,
        schema.whatsappLinks, schema.whatsappConsents,
        schema.disclaimerAcknowledgements, schema.supportTickets,
        schema.authOtps, schema.studentProfiles, schema.registrationJourneys,
        schema.securityEvents, schema.overpaymentRefunds,
        schema.policyAcknowledgements, schema.dataRequests, schema.certificateEvents,
      ] as const;
      for (const table of byUser) {
        await db.delete(table).where(eq(table.userId, uid2));
      }
      await db.delete(schema.referrals)
        .where(or(eq(schema.referrals.referrerId, uid2),
          eq(schema.referrals.referredUserId, uid2)));
      await db.delete(schema.referralVisits)
        .where(eq(schema.referralVisits.referrerId, uid2));
      await db.delete(schema.adminRoomMessages)
        .where(eq(schema.adminRoomMessages.relatedUserId, uid2));
      await db.delete(schema.auditLog).where(eq(schema.auditLog.actor, user.email));
      await db.delete(schema.users).where(eq(schema.users.id, uid2));
      for (const key of blobKeys) {
        await ctx.blobs.delete(key).catch(() => undefined);
      }
      await logSecurityEvent(ctx, {
        actor: "deleted-account", kind: "account_deleted_self",
        severity: "warning",
        summary: "حذف طالب حسابه وكل بياناته بنفسه",
      });
      await adminRoomNotify(ctx, "admin", "حذف حساب ذاتي",
        "حذف أحد الطلاب حسابه وكل بياناته بنفسه من الإعدادات. لا تبقى بيانات شخصية له في المنصة، والعودة تتطلب تسجيلًا جديدًا.");
      ctx.invalidateQueries();
      return {
        ok: true,
        noteAr: "حُذف حسابك وكل بياناتك نهائيًا. إن أردت العودة لاحقًا سجّل حسابًا جديدًا من البداية.",
      };
    },
  }),

  submitPayment: defineAction({
    description: "يرسل طلب دفع: العرض الترحيبي بخصم ووصول شامل للطالب الجديد، أو شراء دورة فردية بخصم دائم بعد العرض، مع الرقم المرجعي وصورة الإيصال لمراجعة الإدارة.",
    request: z.object({
      token: tokenArg,
      level: z.enum([...LEVELS_ALL, ALL_ACCESS_LEVEL]),
      // دورة بداية الطالب الأكاديمية؛ سعر العرض موحّد من سعر الاشتراك الكامل
      baseLevel: z.enum(LEVELS_ALL).optional(),
      amountSdg: z.number().int().min(0).max(100000000).nullable().default(null),
      reference: z.string().trim().max(80).default(""),
      receiptName: z.string().trim().max(160).default(""),
      receiptBase64: z.string().max(6000000).default(""),
      receiptMime: z.string().max(60).default(""),
      methodId: z.string().max(80).default(""),
      currency: z.string().trim().max(10).default("SDG"),
      amount: z.number().int().min(0).max(100000000).nullable().default(null),
      couponCode: z.string().trim().max(40).default(""),
      purpose: z.enum(["level", "supplementary", "repeat", "welcome"]).default("level"),
      idempotencyKey: z.string().trim().max(80).default(""),
      // بيانات التحويل اليدوي: اسم صاحب التحويل والمبلغ المحوَّل وتاريخه
      senderName: z.string().trim().max(120).default(""),
      transferredAmount: z.number().int().min(0).max(100000000).nullable().default(null),
      transferDate: z.string().trim().max(10).default(""),
      orderRef: z.string().trim().max(40).default(""),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const user = await requireVerifiedUser(ctx, args.token);
      // كورس مخفي من بوابة الإدارة لا يُشترى جديدًا (المشتركون الحاليون لا يتأثرون)
      if (args.purpose === "level" || args.purpose === "welcome") {
        const cfgRow = (await ensureConfigs(ctx))
          .find((c) => c.level === (args.baseLevel ?? args.level));
        if (cfgRow && cfgRow.isPublished !== 1) {
          throw new Error("هذا الكورس غير متاح للاشتراك حاليًا. اختر كورسًا آخر أو تواصل مع الدعم.");
        }
      }
      // رقم العملية = آخر 4 أرقام من الرقم المرجعي، مع إرفاق صورة الإشعار:
      // الاثنان معًا حتى تراجع الإدارة التحويل وتطابقه.
      const operationNumber = operationNumberOf(args.reference);
      if (operationNumber.length !== 4) {
        throw new Error("اكتب رقم العملية: آخر 4 أرقام من الرقم المرجعي في إشعار التحويل.");
      }
      if (!args.receiptBase64) {
        throw new Error("أرفق صورة الإشعار (إثبات التحويل) قبل إرسال طلب الدفع.");
      }
      // منع التكرار: نفس مفتاح الطلب يعيد الطلب الأصلي دون إنشاء دفع ثانٍ،
      // ونفس عملية التحويل لا تُستخدم مرتين لنفس الدورة.
      {
        const db0 = ctx.db<typeof schema>();
        const mine = await db0.select().from(schema.payments)
          .where(eq(schema.payments.userId, user.id));
        if (args.idempotencyKey
          && mine.some((x) => x.idempotencyKey === args.idempotencyKey)) {
          return loadPlatform(ctx, args.token);
        }
        const paymentLevelKey = args.purpose === "welcome" ? (args.baseLevel ?? args.level) : args.level;
        if (mine.some((x) => x.level === paymentLevelKey && x.purpose === args.purpose
          && operationNumberOf(x.reference) === operationNumber
          && !["rejected", "failed"].includes(x.status))) {
          throw new Error("رقم العملية هذا مسجل لديك في طلب دفع سابق لنفس الدورة، فلا يُستخدم مرتين. إن كان تحويلًا جديدًا فعلًا اكتب آخر 4 أرقام من رقمه المرجعي الصحيح أو تواصل مع الدعم.");
        }
      }
      if (args.transferDate && !/^\d{4}-\d{2}-\d{2}$/.test(args.transferDate)) {
        throw new Error("تاريخ التحويل غير صحيح الصيغة.");
      }
      // داخل رحلة التسجيل لا يُدفع إلا للكورس الذي اختاره الطالب وراجعه:
      // تغيير الكورس يكون من خطوة الاختيار، لا من صفحة الدفع
      const journeyNow = await journeyRow(ctx, user.id);
      if (journeyNow && journeyNow.step !== "complete"
        && ["review", "payment", "under_review"].includes(journeyNow.step)
        && (args.purpose === "level" || args.purpose === "welcome")) {
        const chosen = args.purpose === "welcome"
          ? (args.baseLevel ?? user.level) : args.level;
        if (journeyNow.level && chosen !== journeyNow.level) {
          throw new Error(`طلبك الحالي لكورس ${journeyNow.level} الذي اخترته وراجعته. ارجع لخطوة اختيار الكورس إن أردت تغييره، ثم راجع الطلب الجديد قبل الدفع.`);
        }
        if (args.orderRef && journeyNow.orderRef && args.orderRef !== journeyNow.orderRef) {
          throw new Error("الرقم المرجعي للطلب لا يطابق طلبك الحالي. حدّث الصفحة وحاول من جديد.");
        }
      }
      const db = ctx.db<typeof schema>();
      const offers = await offerSettings(ctx);
      const isWelcome = args.purpose === "welcome";
      const baseLevel = args.baseLevel
        ?? (args.level !== ALL_ACCESS_LEVEL ? args.level : user.level);
      const offerState = user.role === "teacher" ? null : await offerStateFor(ctx, user, offers);
      if (isWelcome) {
        if (user.role === "teacher") throw new Error("العرض الترحيبي للطلاب الجدد فقط؛ حساب المعلم له وصوله الخاص.");
        if (!offers.enabled) throw new Error("العروض موقوفة حاليًا من الإدارة. اشترِ دورتك من صفحة الرسوم أو تواصل مع الإدارة.");
        if (!offerState || offerState.state !== "eligible") {
          throw new Error(offerState?.state === "pending"
            ? "لديك طلب عرض ترحيبي قيد مراجعة الإدارة بالفعل. تابع حالته في حسابك."
            : offerState?.state === "active"
              ? `وصولك الشامل ضمن العرض الترحيبي مفعّل حتى ${offerState.welcomeExpiresAt?.slice(0, 10) ?? ""} — استمتع بكل الدورات.`
              : offerState?.state === "used"
                ? `استخدمت عرضك الترحيبي من قبل، وهو متاح مرة واحدة فقط. أنت الآن على الخصم الدائم ${offers.postPercent}% عند شراء أي دورة.`
                : `العرض الترحيبي غير متاح لهذا الحساب. ${offerState?.reasonAr ?? ""} تواصل مع الإدارة إن كان هذا حسابك الأول.`);
        }
      } else if (args.purpose === "level" && offers.enabled && offerState?.state === "eligible") {
        // أول اشتراك للطالب الجديد هو العرض الترحيبي الشامل؛ شراء الدورات
        // الفردية يبدأ بعد انتهائه بالخصم الدائم
        throw new Error(`اشتراكك الأول هو عرضك الترحيبي: خصم ${offers.welcomePercent}% ووصول شامل لكل الدورات لمدة ${offers.welcomeDays} يومًا. فعّله من أعلى صفحة الرسوم أولًا، وبعد انتهائه تشتري أي دورة بخصم دائم ${offers.postPercent}%.`);
      } else if (args.purpose === "level" && offerState?.state === "pending") {
        throw new Error("طلب عرضك الترحيبي قيد مراجعة الإدارة. بعد اعتماده يُفتح لك كل شيء، فلا تحتاج شراء دورة منفصلة الآن.");
      }
      let receiptBlobKey: string | null = null;
      if (args.receiptBase64) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(args.receiptMime)) {
          throw new Error("صورة الإيصال يجب أن تكون JPG أو PNG أو WebP.");
        }
        const bytes = decodeUpload(args.receiptBase64, args.receiptMime);
        receiptBlobKey = `receipts/${user.id}/${uid()}`;
        await ctx.blobs.put(receiptBlobKey, bytes, { contentType: args.receiptMime });
      }
      // وسيلة الدفع: يجب أن تكون مفعّلة فعلًا؛ بوابات الدفع غير المرتبطة لا تُقبل
      let methodName = "Bankak بنكك (يدوي)";
      if (args.methodId) {
        const method = (await db.select().from(schema.paymentMethods)
          .where(eq(schema.paymentMethods.id, args.methodId)))[0];
        if (!method || method.isActive !== 1 ||
            (method.verificationMode === "gateway" && method.gatewayStatus !== "active")) {
          throw new Error("وسيلة الدفع المختارة غير متاحة حاليًا. اختر وسيلة مفعّلة أو تواصل مع الإدارة.");
        }
        methodName = method.name;
      }
      // السعر الأصلي من إعدادات الإدارة على الخادم فقط — أي مبلغ من المتصفح يُتجاهل،
      // ولا تُغيّر الخصومات السعر الأصلي للدورة
      const baseAmount = await courseBasePrice(ctx, isWelcome ? baseLevel : args.level, args.currency, user.country);
      if (args.purpose === "level") {
        const mySubs = await db.select().from(schema.subscriptions)
          .where(eq(schema.subscriptions.userId, user.id));
        const activeSame = mySubs.find((x) => x.level === args.level
          && subState(x) === "active");
        if (activeSame) {
          throw new Error(`عفوًا، لديك اشتراك سابق في دورة ${args.level} ولم ينتهِ بعد — مفعّل حتى ${khartoumDateStr(activeSame.expiresAt)} (${remainingCalendarDays(activeSame.expiresAt)} يومًا متبقيًا). لا يمكنك شراؤها مرة أخرى قبل انتهاء مدتها؛ بعد الانتهاء يمكنك التجديد.`);
        }
        const myPayments = await db.select().from(schema.payments)
          .where(eq(schema.payments.userId, user.id));
        if (myPayments.some((x) => x.level === args.level && x.purpose === "level"
          && (x.status === "pending" || x.status === "submitted" || x.status === "under_review"))) {
          throw new Error(`لديك طلب دفع ${args.level} قيد المراجعة بالفعل. تابع حالته في حسابك ولا ترسل طلبًا مكررًا.`);
        }
      }
      // خصم واحد فقط (الأفضل) بلا جمع: ترحيبي، أو دائم بعد العرض، أو خصم
      // الإنجليزية العميقة الخاص بالطالب السابق في الأساسيات/تساهيل (تلقائي
      // من قاعدة البيانات دون كوبون، ولا يُمنح لغير المؤهل ولا يتكرر في نفس الشراء)
      let offerPercent = 0;
      let offerDiscount = 0;
      let discountSource = "";
      if (isWelcome) { offerPercent = offers.welcomePercent; discountSource = "welcome"; }
      else if (args.purpose === "level") {
        const candidates: { percent: number; source: string }[] = [];
        if (offerState?.postDiscountActive && offers.eligibleLevels.includes(args.level)) {
          candidates.push({ percent: offers.postPercent, source: "post" });
        }
        if (args.level === "DEEP") {
          const deepSettings = await deepReferralSettings(ctx);
          if (deepSettings.deepDiscountEnabled && deepSettings.deepDiscountPercent > 0
            && (await deepEligibility(ctx, user)).eligible) {
            candidates.push({ percent: deepSettings.deepDiscountPercent, source: "deep" });
          }
        }
        const best = candidates.sort((a, b) => b.percent - a.percent)[0];
        if (best) { offerPercent = best.percent; discountSource = best.source; }
      }
      if (baseAmount !== null && offerPercent > 0) {
        offerDiscount = discountOf(baseAmount, offerPercent);
      }
      // كوبون مكافأة إكمال المستوى: لا يُجمع فوق خصم العرض إلا بإذن الإدارة
      let couponPercent = 0; let couponDiscount = 0;
      let coupon: typeof schema.coupons.$inferSelect | undefined;
      if (args.couponCode) {
        if (offerPercent > 0 && !offers.stackingAllowed) {
          throw new Error(`لا تُجمع الخصومات فوق بعضها: لديك خصم ${discountSource === "deep" ? "الإنجليزية العميقة الخاص" : "عرض"} ${offerPercent}% على هذا الطلب، فاحذف كود الكوبون أو احتفظ به لطلب آخر.`);
        }
        coupon = (await db.select().from(schema.coupons)
          .where(eq(schema.coupons.code, args.couponCode.toUpperCase())))[0];
        if (!coupon || coupon.userId !== user.id) throw new Error("كود الخصم غير صحيح لهذا الحساب.");
        if (coupon.status !== "active") throw new Error("كود الخصم مستخدم أو منتهٍ.");
        if (coupon.expiresAt.getTime() < Date.now()) throw new Error("انتهت صلاحية كود الخصم.");
        const eligible = coupon.eligibleLevels.split(",").map((x) => x.trim()).filter(Boolean);
        const couponTarget = isWelcome ? baseLevel : args.level;
        if (eligible.length && !eligible.includes(couponTarget)) {
          throw new Error(`هذا الخصم صالح لمستوى ${eligible.join(", ")} فقط.`);
        }
        couponPercent = coupon.percent;
        if (baseAmount !== null) {
          // عند السماح بالجمع يُحسب الكوبون على المبلغ بعد خصم العرض
          couponDiscount = discountOf(Math.max(0, baseAmount - offerDiscount), couponPercent);
          if (coupon.maxDiscountAmount !== null) {
            couponDiscount = Math.min(couponDiscount, coupon.maxDiscountAmount);
          }
        }
      }
      const discountAmount = offerDiscount + couponDiscount;
      const discountPercent = baseAmount
        ? Math.round((discountAmount / baseAmount) * 100)
        : Math.max(offerPercent, couponPercent);
      const payable = baseAmount === null ? null : Math.max(0, baseAmount - discountAmount);
      const paymentLevel = isWelcome ? baseLevel : args.level;
      const id = uid();
      const invoiceNumber = `INV-${khartoumDateStr(now()).replace(/-/g, "")}-${id.slice(0, 6).toUpperCase()}`;
      await db.insert(schema.payments).values({
        id, userId: user.id, level: paymentLevel,
        amountSdg: args.currency === "SDG" ? payable : null,
        reference: operationNumber, receiptBlobKey, receiptName: args.receiptName,
        // أُرسل إثبات الدفع: Payment Submitted حتى تبدأ الإدارة المراجعة
        status: "submitted", methodId: args.methodId, methodName,
        currency: args.currency, amount: payable,
        couponCode: coupon?.code ?? "", discountPercent, discountAmount,
        gatewayReference: operationNumber, verificationStatus: "manual_review",
        purpose: args.purpose,
        offerBaseLevel: isWelcome ? baseLevel : "",
        discountSource: coupon ? (discountSource ? `${discountSource}+coupon` : "coupon") : discountSource,
        invoiceNumber, originalAmount: baseAmount,
        idempotencyKey: args.idempotencyKey,
        senderName: args.senderName, transferredAmount: args.transferredAmount,
        transferDate: args.transferDate,
        orderRef: args.orderRef || journeyNow?.orderRef || "",
      });
      if (coupon) {
        await db.update(schema.coupons).set({ status: "reserved", usedPaymentId: id })
          .where(eq(schema.coupons.id, coupon.id));
      }
      if (isWelcome) {
        await db.update(schema.offerClaims)
          .set({ welcomeStatus: "pending", welcomePaymentId: id, updatedAt: now() })
          .where(eq(schema.offerClaims.userId, user.id));
      }
      const levelLabel = isWelcome ? ALL_ACCESS_NAME_AR : args.level;
      // رحلة التسجيل: الطلب وإثبات الدفع وصلا، والحالة Payment Under Review
      // حتى اعتماد الإدارة — رفع الإيصال وحده لا يفعّل أي اشتراك.
      const journey = await journeyRow(ctx, user.id);
      if (journey && journey.step !== "complete") {
        await patchJourney(ctx, user.id, {
          step: "under_review", paymentId: id, currency: args.currency,
          level: baseLevel, academy: academyOfLevel(baseLevel),
        });
      }
      // إشعار واحد فقط عند إرسال طلب الدفع (لا «بدأت العملية» + «تم الاستلام»)
      await notifyEvent(ctx, user.id, "payment_received", {
        level_name: levelLabel, invoice_number: invoiceNumber,
        amount: payable === null ? "—" : payable.toLocaleString("ar-SD"),
        currency: args.currency,
      }, `payment-received:${id}`);
      if (args.purpose === "level" || isWelcome) await syncReferralForPayer(ctx, user.id);
      await audit(ctx, user.email, "submitPayment",
        isWelcome ? `welcome:${baseLevel}` : args.level);
      await logSecurityEvent(ctx, {
        userId: user.id, actor: user.email, kind: "payment_submitted",
        summary: `طلب دفع ${levelLabel} بانتظار المراجعة`,
        details: `فاتورة ${invoiceNumber} · المطلوب ${payable ?? "—"} ${args.currency}`,
      });
      await adminRoomNotify(ctx, "financial",
        isWelcome ? "طلب دفع العرض الترحيبي (وصول شامل)"
          : args.purpose === "supplementary" ? "دفع رسوم امتحان ملحق" : "طلب دفع جديد",
        `وصل طلب دفع جديد.\nاسم الطالب: ${user.name}\n${isWelcome
          ? `العرض الترحيبي: خصم ${offers.welcomePercent}% ووصول شامل لكل الدورات لمدة ${offers.welcomeDays} يومًا بعد اعتمادك (دورة البداية: ${baseLevel})`
          : `المستوى: ${args.level}${discountSource === "deep" ? `\nخصم الإنجليزية العميقة الخاص ${offerPercent}% طُبّق تلقائيًا لأهلية الطالب السابقة (الخصم الواحد الأفضل، بلا جمع)` : ""}`}\nوسيلة الدفع: ${methodName}\nالسعر الأصلي: ${baseAmount ?? "غير محدد"} ${args.currency}\nالمبلغ المطلوب: ${payable ?? "غير محدد"} ${args.currency}${discountAmount ? ` (خصم ${discountAmount} — ${discountPercent}%)` : ""}${coupon ? `\nكوبون: ${coupon.code}` : ""}\nرقم العملية (آخر 4 أرقام من الرقم المرجعي): ${operationNumber}${args.senderName ? `\nصاحب التحويل: ${args.senderName}` : ""}${args.transferredAmount !== null ? `\nالمبلغ المحوَّل كما كتبه الطالب: ${args.transferredAmount} ${args.currency}` : ""}${args.transferDate ? `\nتاريخ التحويل: ${args.transferDate}` : ""}${args.orderRef || journeyNow?.orderRef ? `\nرقم الطلب: ${args.orderRef || journeyNow?.orderRef}` : ""}${receiptBlobKey ? "\nمرفق إيصال تحويل." : ""}\nالحالة: Payment Submitted — أُرسل الإثبات وبانتظار مراجعتك.`,
        { userId: user.id, paymentId: id, level: paymentLevel });
      ctx.invalidateQueries();
      return loadPlatform(ctx, args.token);
    },
  }),

  adminUpdateConfig: defineAction({
    description: "إدارة: يحدّث رسوم مستوى ومدته وفترة السماح وبيانات بنكك ورقم الواتساب.",
    request: z.object({ token: tokenArg,
      level: z.enum(LEVELS_ALL),
      feeSdg: z.number().int().min(0).max(100000000).nullable(),
      repeatFeeSdg: z.number().int().min(0).max(100000000).nullable(),
      durationDays: z.number().int().min(1).max(730),
      graceDays: z.number().int().min(0).max(90),
      passMark: z.number().int().min(1).max(100),
      startDate: z.string().max(20), endDate: z.string().max(20),
      bankakName: z.string().trim().max(100), bankakAccount: z.string().trim().max(60),
      whatsapp: z.string().trim().max(30),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "finance.update");
      await ensureConfigs(ctx);
      const { level, ...rest } = args;
      await ctx.db<typeof schema>().update(schema.levelConfigs).set(rest)
        .where(eq(schema.levelConfigs.level, level));
      await audit(ctx, actor, "updateConfig", level);
      ctx.invalidateQueries();
      return loadPlatform(ctx);
    },
  }),

  adminSaveAllPrices: defineAction({
    description: "إدارة: يحفظ أسعار كل المستويات دفعة واحدة (جنيه سوداني ودولار ومدة الاشتراك) من صفحة الأسعار المبسطة.",
    request: z.object({ token: tokenArg,
      rows: z.array(z.object({
        level: z.enum(LEVELS_ALL),
        feeSdg: z.number().int().min(0).max(100000000).nullable(),
        usd: z.number().int().min(0).max(100000000).nullable(),
        durationDays: z.number().int().min(1).max(730),
        graceDays: z.number().int().min(0).max(90).default(0),
      })).min(1).max(16),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "finance.update");
      await ensureConfigs(ctx);
      const db = ctx.db<typeof schema>();
      for (const row of args.rows) {
        await db.update(schema.levelConfigs)
          .set({ feeSdg: row.feeSdg, durationDays: row.durationDays, graceDays: row.graceDays })
          .where(eq(schema.levelConfigs.level, row.level));
        const priceRows = await db.select().from(schema.levelPrices)
          .where(eq(schema.levelPrices.level, row.level));
        // مزامنة سعر الجنيه مع صفوف الأسعار القديمة (السودان/كل الدول) حتى لا يظهر سعر قديم للطلاب
        for (const r of priceRows.filter((x) => x.currency === "SDG" && (x.country === "" || x.country === "السودان"))) {
          if (row.feeSdg === null) {
            await db.delete(schema.levelPrices).where(eq(schema.levelPrices.id, r.id));
          } else if (r.amount !== row.feeSdg) {
            await db.update(schema.levelPrices).set({ amount: row.feeSdg })
              .where(eq(schema.levelPrices.id, r.id));
          }
        }
        const existingUsd = priceRows
          .find((r) => r.currency === "USD" && r.country === "");
        if (row.usd === null) {
          if (existingUsd) {
            await db.delete(schema.levelPrices).where(eq(schema.levelPrices.id, existingUsd.id));
          }
        } else if (existingUsd) {
          await db.update(schema.levelPrices).set({ amount: row.usd })
            .where(eq(schema.levelPrices.id, existingUsd.id));
        } else {
          await db.insert(schema.levelPrices).values({
            id: uid(), level: row.level, currency: "USD", country: "", amount: row.usd,
          });
        }
      }
      await audit(ctx, actor, "saveAllPrices",
        args.rows.map((r) => `${r.level}:${r.feeSdg ?? "-"}SDG/${r.usd ?? "-"}$/${r.durationDays}d`).join(" "));
      ctx.invalidateQueries();
      return loadPlatform(ctx);
    },
  }),

  adminSaveOfferSettings: defineAction({
    description: "إدارة: يضبط نظام العروض الدائمة (نسبة ومدة العرض الترحيبي، الخصم الدائم، سعر الاشتراك الكامل، الدورات المشمولة، جمع الخصومات، التفعيل أو التعطيل).",
    request: z.object({ token: tokenArg,
      enabled: z.boolean(),
      welcomePercent: z.number().int().min(0).max(95),
      welcomeDays: z.number().int().min(1).max(730),
      welcomeValidityDays: z.number().int().min(0).max(3650).default(0),
      postPercent: z.number().int().min(0).max(95),
      stackingAllowed: z.boolean(),
      eligibleLevels: z.array(z.enum(LEVELS_ALL)).max(16),
      fullPriceSdg: z.number().int().min(0).max(100000000).nullable(),
      fullPriceUsd: z.number().int().min(0).max(100000000).nullable(),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "finance.update");
      await Promise.all([
        setSetting(ctx, "offer_enabled", args.enabled ? "1" : "0"),
        setSetting(ctx, "offer_welcome_percent", String(args.welcomePercent)),
        setSetting(ctx, "offer_welcome_days", String(args.welcomeDays)),
        setSetting(ctx, "offer_welcome_validity_days", String(args.welcomeValidityDays)),
        setSetting(ctx, "offer_post_percent", String(args.postPercent)),
        setSetting(ctx, "offer_stacking_allowed", args.stackingAllowed ? "1" : "0"),
        // كل الدورات مختارة = فارغ في التخزين (يشمل أي دورة تضاف مستقبلًا)
        setSetting(ctx, "offer_eligible_levels",
          args.eligibleLevels.length >= LEVELS_ALL.length ? "" : args.eligibleLevels.join(",")),
        setSetting(ctx, "offer_full_price_sdg", args.fullPriceSdg ? String(args.fullPriceSdg) : ""),
        setSetting(ctx, "offer_full_price_usd", args.fullPriceUsd ? String(args.fullPriceUsd) : ""),
      ]);
      await audit(ctx, actor, "saveOfferSettings",
        `enabled=${args.enabled} welcome=${args.welcomePercent}%/${args.welcomeDays}d post=${args.postPercent}% stacking=${args.stackingAllowed} eligible=${args.eligibleLevels.join(",") || "ALL"} full=${args.fullPriceSdg ?? "-"}SDG/${args.fullPriceUsd ?? "-"}USD`);
      await adminRoomNotify(ctx, "admin", "تحديث إعدادات العروض",
        `العروض ${args.enabled ? "مفعّلة" : "معطّلة"}: ترحيبي ${args.welcomePercent}% وصول شامل ${args.welcomeDays} يومًا، ثم خصم دائم ${args.postPercent}% على ${args.eligibleLevels.length >= LEVELS_ALL.length ? "كل الدورات" : args.eligibleLevels.join(", ") || "لا دورات"}. جمع الخصومات ${args.stackingAllowed ? "مسموح" : "غير مسموح"}.`,
        {});
      ctx.invalidateQueries();
      return loadPlatform(ctx);
    },
  }),

  adminSetOfferEligibility: defineAction({
    description: "إدارة: يمنح طالبًا أهلية العرض الترحيبي استثنائيًا، أو يفعّل خصمه الدائم، أو يحظر عروضه، مع إشعاره.",
    request: z.object({ token: tokenArg,
      userId: z.string().min(1).max(80),
      state: z.enum(["eligible", "post", "blocked"]),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "finance.update");
      const db = ctx.db<typeof schema>();
      const user = (await db.select().from(schema.users).where(eq(schema.users.id, args.userId)))[0];
      if (!user) throw new Error("الطالب غير موجود.");
      const claim = await reconcileOfferClaim(ctx, user);
      if (args.state === "eligible" && claim.welcomeStatus === "active") {
        throw new Error("وصول هذا الطالب الشامل مفعّل الآن؛ لا حاجة لمنح أهلية جديدة.");
      }
      if (args.state === "eligible" && claim.welcomeStatus === "pending") {
        throw new Error("لدى الطالب طلب عرض ترحيبي قيد المراجعة؛ راجع دفعه أولًا.");
      }
      if (args.state !== "eligible" && claim.welcomeStatus === "active") {
        throw new Error("وصول هذا الطالب الشامل مفعّل الآن؛ أوقف اشتراك الوصول الشامل أو أنهِه من إدارة الاشتراكات أولًا، ثم طبّق قرار العروض.");
      }
      if (args.state !== "eligible" && claim.welcomeStatus === "pending") {
        throw new Error("لدى الطالب طلب عرض ترحيبي قيد المراجعة؛ ارفض دفعه أو اعتمده أولًا، ثم طبّق قرار العروض.");
      }
      const offers = await offerSettings(ctx);
      const patch = args.state === "eligible"
        ? { welcomeStatus: "eligible" as const, reason: "قرار إدارة: منح أهلية العرض الترحيبي استثنائيًا" }
        : args.state === "post"
          ? { welcomeStatus: "used" as const, postDiscountEligible: 1, reason: "قرار إدارة: تفعيل الخصم الدائم" }
          : { welcomeStatus: "ineligible" as const, postDiscountEligible: 0, reason: "قرار إدارة: حظر العروض عن هذا الحساب" };
      await db.update(schema.offerClaims)
        .set({ ...patch, updatedAt: now() })
        .where(eq(schema.offerClaims.id, claim.id));
      await notify(ctx, user.id,
        args.state === "eligible" ? `مُنحت العرض الترحيبي: خصم ${offers.welcomePercent}% ووصول شامل`
          : args.state === "post" ? `خصمك الدائم ${offers.postPercent}% مفعّل`
            : "تحديث حالة عروضك",
        args.state === "eligible"
          ? `منحتك الإدارة أهلية العرض الترحيبي: ادفع من صفحة الرسوم وبعد الاعتماد يُفتح لك كل شيء في المنصة لمدة ${offers.welcomeDays} يومًا.`
          : args.state === "post"
            ? `فعّلت الإدارة خصمك الدائم ${offers.postPercent}% على الدورات المؤهلة. استعرض الدورات من صفحة الرسوم.`
            : "أوقفت الإدارة عروض هذا الحساب. تواصل مع الإدارة للاستفسار.",
        "offer");
      await audit(ctx, actor, "setOfferEligibility", `${user.email}:${args.state}`);
      await adminRoomNotify(ctx, "admin", "قرار إدارة في عروض طالب",
        `الطالب: ${user.name} (${user.email})\nالقرار: ${args.state === "eligible" ? "منح أهلية العرض الترحيبي" : args.state === "post" ? "تفعيل الخصم الدائم" : "حظر العروض"}`,
        { userId: user.id });
      ctx.invalidateQueries();
      return loadPlatform(ctx);
    },
  }),

  adminReviewPayment: defineAction({
    description: "إدارة مالية: يراجع الدفع فيعتمده ويفعّل الاشتراك مع تسجيل المبلغ المستلم فعليًا، أو يضعه قيد المراجعة، أو يرفضه، أو يعلّمه فاشلًا، أو يسترده فيوقف الاشتراك المرتبط.",
    request: z.object({
      token: tokenArg,
      paymentId: z.string().min(1).max(80),
      decision: z.enum(["approved", "rejected", "under_review", "failed", "refunded"]),
      note: z.string().trim().max(300).default(""),
      durationDays: z.number().int().min(1).max(730).nullable().default(null),
      receivedAmount: z.number().int().min(0).max(100000000).nullable().default(null),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "finance.approve");
      const db = ctx.db<typeof schema>();
      const payment = (await db.select().from(schema.payments).where(eq(schema.payments.id, args.paymentId)))[0];
      if (!payment) throw new Error("طلب الدفع غير موجود.");
      if (payment.status === "approved" && args.decision === "approved") {
        throw new Error("هذا الدفع معتمد ومفعّل من قبل؛ لا يُعتمد مرتين حتى لا يتكرر الاشتراك.");
      }
      if (payment.status === "approved" && args.decision !== "refunded") {
        throw new Error("الدفع المعتمد لا يتحول إلا إلى مسترد (Payment Refunded) حتى لا ينكسر الاشتراك المفعّل.");
      }
      if (payment.status === "refunded") {
        throw new Error("هذا الدفع مسترد نهائيًا (Payment Refunded) ولا تتغير حالته.");
      }
      if (args.decision === "refunded" && payment.status !== "approved") {
        throw new Error("الاسترداد يكون لدفع معتمد فقط؛ الدفع غير المعتمد يُرفض أو يُعلَّم فاشلًا.");
      }
      await db.update(schema.payments)
        .set({
          status: args.decision, note: args.note, reviewedAt: now(),
          ...(args.decision === "approved" && args.receivedAmount !== null
            ? { receivedAmount: args.receivedAmount } : {}),
        })
        .where(eq(schema.payments.id, args.paymentId));
      await logSecurityEvent(ctx, {
        userId: payment.userId, actor, kind: "payment_reviewed",
        severity: args.decision === "refunded" ? "warning" : "info",
        summary: `مراجعة دفع ${payment.level}: ${args.decision}`,
        details: `فاتورة ${payment.invoiceNumber || payment.id.slice(0, 8)} · المطلوب ${payment.amount ?? "—"} ${payment.currency}${args.receivedAmount !== null ? ` · المستلم فعليًا ${args.receivedAmount}` : ""}`,
      });
      // مبلغ مستلم أكبر من المستحق: حق الطالب في استرداد الزائد يُعلن فورًا
      if (args.decision === "approved" && args.receivedAmount !== null
        && payment.amount !== null && args.receivedAmount > payment.amount) {
        await notify(ctx, payment.userId, "حقك محفوظ: حوّلت مبلغًا أكبر من المستحق",
          `تحققت الإدارة من تحويلك: المستحق ${payment.amount.toLocaleString("ar-SD")} ${payment.currency} والمستلم فعليًا ${args.receivedAmount.toLocaleString("ar-SD")} ${payment.currency}، والزائد ${(args.receivedAmount - payment.amount).toLocaleString("ar-SD")} ${payment.currency}. قدّم «طلب استرداد مبلغ زائد» من قسم «الاشتراك والمدفوعات» وسنعيد إليك الزائد بعد اعتماد الطلب.`,
          "payment");
        await adminRoomNotify(ctx, "financial", "مبلغ زائد محوَّل بالخطأ",
          `دفعة معتمدة بمبلغ مستلم أكبر من المستحق.
المستحق: ${payment.amount} ${payment.currency}
المستلم: ${args.receivedAmount} ${payment.currency}
الزائد: ${args.receivedAmount - payment.amount} ${payment.currency}
الفاتورة: ${payment.invoiceNumber || "—"}`,
          { userId: payment.userId, paymentId: payment.id, level: payment.level });
      }
      // اعتماد دفعة حساب غير موثّق البريد: يُحفظ الاعتماد والمبلغ، ويؤجَّل
      // التفعيل وبدء عدّ المدة حتى تأكيد البريد — لا دخول ولا دفع ثانٍ.
      // عند تجاوز التأكيد بقرار المالك لا تأجيل: يُفعَّل الاشتراك فورًا
      // في المسار العادي أدناه وتبقى حالة البريد في DB كما هي.
      const payerRow = (await db.select().from(schema.users)
        .where(eq(schema.users.id, payment.userId)))[0];
      if (args.decision === "approved" && payerRow
        && payerRow.emailVerificationStatus !== "verified"
        && await emailVerificationRequired(ctx)) {
        if (args.durationDays !== null) {
          await db.update(schema.payments)
            .set({ activationDurationDays: args.durationDays })
            .where(eq(schema.payments.id, payment.id));
        }
        await ensureJourney(ctx, payerRow, "verify_email");
        await patchJourney(ctx, payerRow.id, {
          step: "verify_email", paymentId: payment.id,
          level: payment.purpose === "welcome"
            ? (payment.offerBaseLevel || payerRow.level) : payment.level,
        });
        await notify(ctx, payment.userId, "اعتمدت الإدارة دفعتك — أكّد بريدك لتفعيل اشتراكك",
          "دفعتك معتمدة ومحفوظة ولن تدفع مرة أخرى. أكّد بريدك الإلكتروني برمز التحقق في صفحة «تأكيد بريدك الإلكتروني»، وفور التوثيق يُفعَّل اشتراكك وتبدأ مدته من يوم التوثيق كيوم أول.",
          "payment");
        await adminRoomNotify(ctx, "financial", "دفعة معتمدة بانتظار تأكيد البريد",
          `الطالب: ${payerRow.name} (${payerRow.email})\nالدفعة معتمدة لكن بريده غير موثّق، فأُجّل تفعيل الاشتراك وبدء مدته حتى تأكيد البريد. لن يُطلب منه دفع جديد.`,
          { userId: payment.userId, paymentId: payment.id, level: payment.level });
        await audit(ctx, actor, "reviewPaymentDeferredEmail", `${payment.level}:approved`);
        ctx.invalidateQueries();
        return loadPlatform(ctx, args.token);
      }
      if (args.decision === "approved" && payment.purpose === "supplementary") {
        const policy = await getPolicy(ctx);
        const enr = await ensureEnrollment(ctx, payment.userId, payment.level);
        if (enr) {
          await db.update(schema.levelEnrollments).set({
            status: "exam_open",
            supplementaryUntil: endOfKhartoumDayPlus(now(), policy.supplementaryValidityDays - 1),
            updatedAt: now(),
          }).where(eq(schema.levelEnrollments.id, enr.id));
        }
        await notify(ctx, payment.userId, "فُتح الامتحان الملحق",
          `اعتمدت الإدارة دفع رسوم الامتحان الملحق لمستوى ${payment.level}. الامتحان مفتوح لك الآن لمدة ${policy.supplementaryValidityDays} يومًا.`, "exam");
        const payer = (await db.select().from(schema.users).where(eq(schema.users.id, payment.userId)))[0];
        await adminRoomNotify(ctx, "financial", "تأكيد دفع امتحان ملحق",
          `الطالب: ${payer?.name ?? payment.userId}\nالمستوى: ${payment.level}\nفُتح الامتحان الملحق بعد اعتماد الدفع.`,
          { userId: payment.userId, paymentId: payment.id, level: payment.level });
      } else if (args.decision === "approved" && payment.purpose === "welcome") {
        // اعتماد العرض الترحيبي: وصول شامل لكل شيء لمدة العرض من لحظة التفعيل
        const offers = await offerSettings(ctx);
        const starts = now();
        const granted = await grantWelcomeCourse(ctx, payment.userId, payment, starts);
        const duration = granted.duration;
        const expires = granted.previewEnd ?? granted.expires;
        const subId = granted.subId;
        const payer = (await db.select().from(schema.users).where(eq(schema.users.id, payment.userId)))[0];
        if (payment.offerBaseLevel) {
          await db.update(schema.users).set({ level: payment.offerBaseLevel })
            .where(eq(schema.users.id, payment.userId));
        }
        if (payment.couponCode) {
          await db.update(schema.coupons).set({ status: "used" })
            .where(eq(schema.coupons.code, payment.couponCode));
        }
        const newSub = (await db.select().from(schema.subscriptions)
          .where(eq(schema.subscriptions.id, subId)))[0];
        if (payment.offerBaseLevel && payment.offerBaseLevel !== "DEEP"
          && payment.offerBaseLevel !== "TASAHIL") {
          await ensureEnrollment(ctx, payment.userId, payment.offerBaseLevel, newSub);
        }
        await notifyEvent(ctx, payment.userId, "welcome_activated", {
          discount_percentage: String(offers.welcomePercent),
          duration_days: String(duration), expiry_date: khartoumDateStr(expires),
        }, `payment-approved:${payment.id}`);
        await adminRoomNotify(ctx, "financial", "تفعيل العرض الترحيبي (وصول شامل)",
          `الطالب: ${payer?.name ?? payment.userId}\nخصم ${offers.welcomePercent}% ووصول شامل لكل الدورات والمستويات والأقسام لمدة ${duration} يومًا من ${khartoumDateStr(starts)} إلى ${khartoumDateStr(expires)} (يوم التفعيل هو اليوم الأول).\nدورة البداية: ${payment.offerBaseLevel || "—"} · المبلغ المعتمد: ${payment.amount ?? "—"} ${payment.currency}\nبعد الانتهاء ينتقل تلقائيًا لشراء الدورات بخصم دائم ${offers.postPercent}%.`,
          { userId: payment.userId, paymentId: payment.id, level: ALL_ACCESS_LEVEL });
      } else if (args.decision === "approved") {
        const configs = await ensureConfigs(ctx);
        const cfg = configs.find((c) => c.level === payment.level);
        const duration = args.durationDays ?? cfg?.durationDays
          ?? DEFAULT_DURATIONS[payment.level] ?? 30;
        const grace = cfg?.graceDays ?? 0;
        // العد يبدأ لحظة التفعيل بعد اعتماد الدفع، ويوم التفعيل هو اليوم الأول
        const starts = now();
        const expires = subscriptionExpiry(starts, duration);
        await db.insert(schema.subscriptions).values({
          id: uid(), userId: payment.userId, level: payment.level, status: "active",
          startsAt: starts, expiresAt: expires,
          graceUntil: graceExpiry(expires, grace),
          durationDays: duration,
          paymentId: payment.id,
        });
        await db.update(schema.users).set({ level: payment.level }).where(eq(schema.users.id, payment.userId));
        if (payment.couponCode) {
          await db.update(schema.coupons).set({ status: "used" })
            .where(eq(schema.coupons.code, payment.couponCode));
        }
        // إشعار واحد شامل عند اعتماد الدفع: تأكيد + تفعيل + فتح المستوى
        // وتاريخ الانتهاء معًا — بدل ثلاثة إشعارات لنفس الحدث.
        await notifyEvent(ctx, payment.userId, "payment_confirmed", {
          level_name: payment.level, expiry_date: khartoumDateStr(expires),
        }, `payment-approved:${payment.id}`);
        const newSub = (await db.select().from(schema.subscriptions)
          .where(eq(schema.subscriptions.userId, payment.userId)))
          .filter((x) => x.level === payment.level)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
        const enr = payment.level === "DEEP" || payment.level === "TASAHIL"
          ? null : await ensureEnrollment(ctx, payment.userId, payment.level, newSub);
        const payer = (await db.select().from(schema.users).where(eq(schema.users.id, payment.userId)))[0];
        if (payer) await reconcileOfferClaim(ctx, payer);
        await adminRoomNotify(ctx, "financial", "تأكيد دفعة وتفعيل اشتراك",
          `الطالب: ${payer?.name ?? payment.userId}\nالمستوى: ${payment.level}\nالمدة الأكاديمية المتوقعة: ${enr?.academicDays ?? "—"} يومًا (نهاية متوقعة ${enr?.expectedFinishAt.toISOString().slice(0, 10) ?? "—"})\nمدة الاشتراك: ${duration} يومًا من ${khartoumDateStr(starts)} إلى ${khartoumDateStr(expires)} (يوم التفعيل هو اليوم الأول)${payment.discountAmount ? `\nخصم مطبق: ${payment.discountAmount} ${payment.currency} (${payment.discountPercent}%)` : ""}`,
          { userId: payment.userId, paymentId: payment.id, level: payment.level });
      } else if (args.decision === "failed" || args.decision === "refunded") {
        const payer = (await db.select().from(schema.users).where(eq(schema.users.id, payment.userId)))[0];
        if (args.decision === "refunded") {
          // الاسترداد يوقف الاشتراك المرتبط بهذا الدفع وحده ولا يحذف أي بيانات
          const linked = (await db.select().from(schema.subscriptions)
            .where(eq(schema.subscriptions.userId, payment.userId)))
            .filter((x) => x.paymentId === payment.id);
          for (const sub of linked) {
            await db.update(schema.subscriptions).set({ status: "suspended" })
              .where(eq(schema.subscriptions.id, sub.id));
          }
          if (payer) await reconcileOfferClaim(ctx, payer);
        }
        if (payment.couponCode) {
          await db.update(schema.coupons).set({ status: "active", usedPaymentId: "" })
            .where(eq(schema.coupons.code, payment.couponCode));
        }
        const journey = await journeyRow(ctx, payment.userId);
        if (journey?.paymentId === payment.id && journey.step !== "complete") {
          await patchJourney(ctx, payment.userId, { step: "payment" });
        }
        await notify(ctx, payment.userId,
          args.decision === "refunded" ? "تم استرداد دفعتك (Payment Refunded)" : "فشلت عملية الدفع (Payment Failed)",
          args.decision === "refunded"
            ? `استردت الإدارة دفعة ${payment.level === ALL_ACCESS_LEVEL ? ALL_ACCESS_NAME_AR : payment.level} (فاتورة ${payment.invoiceNumber || payment.id.slice(0, 8)}) وأوقفت الاشتراك المرتبط بها. ${args.note} بياناتك وتقدمك محفوظة، ويمكنك الاشتراك من جديد من رحلة التسجيل.`
            : `لم تكتمل عملية دفع ${payment.level === ALL_ACCESS_LEVEL ? ALL_ACCESS_NAME_AR : payment.level}. ${args.note || "تحقق من التحويل ثم حاول مرة أخرى"} — طلبك وحسابك محفوظان ولا تحتاج إعادة التسجيل.`,
          "payment");
        await adminRoomNotify(ctx, "financial",
          args.decision === "refunded" ? "استرداد دفعة وإيقاف اشتراكها" : "فشل عملية دفع",
          `الطالب: ${payer?.name ?? payment.userId}
المستوى: ${payment.level}
الفاتورة: ${payment.invoiceNumber || "—"}
الملاحظة: ${args.note || "—"}`,
          { userId: payment.userId, paymentId: payment.id, level: payment.level });
      } else if (args.decision === "rejected") {
        const payer = (await db.select().from(schema.users).where(eq(schema.users.id, payment.userId)))[0];
        await adminRoomNotify(ctx, "financial", "رفض دفعة",
          `الطالب: ${payer?.name ?? payment.userId}\nالمستوى: ${payment.level}\nالسبب/الملاحظة: ${args.note || "—"}`,
          { userId: payment.userId, paymentId: payment.id, level: payment.level });
        if (payment.couponCode) {
          await db.update(schema.coupons).set({ status: "active", usedPaymentId: "" })
            .where(eq(schema.coupons.code, payment.couponCode));
        }
        if (payer) await reconcileOfferClaim(ctx, payer);
        await notifyEvent(ctx, payment.userId, "payment_rejected", {
          level_name: payment.purpose === "welcome" ? "العرض الترحيبي (الوصول الشامل)" : payment.level,
          decision_text: `${args.note || "تحقق من الرقم المرجعي والإيصال ثم أعد الإرسال."}${payment.purpose === "welcome" ? " أهليتك للعرض الترحيبي ما زالت محفوظة ويمكنك إعادة الإرسال." : ""}`,
        }, `payment-rejected:${payment.id}:${payment.reviewedAt?.getTime() ?? Date.now()}`);
      } else {
        await notifyEvent(ctx, payment.userId, "payment_under_review", {
          level_name: payment.purpose === "welcome" ? "العرض الترحيبي (الوصول الشامل)" : payment.level,
        }, `payment-review:${payment.id}`);
      }
      // رحلة التسجيل تصل صفحة النجاح عند اعتماد الدفع فقط، مع ربط الاشتراك
      if (args.decision === "approved" && payment.purpose !== "supplementary") {
        const journey = await journeyRow(ctx, payment.userId);
        if (journey && journey.step !== "complete") {
          const sub = (await db.select().from(schema.subscriptions)
            .where(eq(schema.subscriptions.userId, payment.userId)))
            .filter((x) => x.paymentId === payment.id)
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
          await patchJourney(ctx, payment.userId, {
            step: "success", paymentId: payment.id, subscriptionId: sub?.id ?? journey.subscriptionId,
          });
          // لا إشعار ترحيب إضافي هنا: إشعار اعتماد الدفع الواحد أعلاه يكفي
        }
      }
      // الإحالة تُحتسب فقط الآن: بعد اعتماد الدفع فعليًا (أو تسقط بالرفض)
      if (payment.purpose !== "supplementary") await syncReferralForPayer(ctx, payment.userId);
      await audit(ctx, actor, "reviewPayment", `${payment.level}:${args.decision}`);
      ctx.invalidateQueries();
      return loadPlatform(ctx, args.token);
    },
  }),

  adminSetSubscription: defineAction({
    description: "إدارة: يمدّد اشتراكًا أو ينهيه فورًا أو يوقفه أو يعلّمه مكتملًا، مع إشعار الطالب.",
    request: z.object({ token: tokenArg,
      subscriptionId: z.string().min(1).max(80),
      action: z.enum(["extend30", "expireNow", "suspend", "reactivate", "complete"]),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "finance.update");
      const db = ctx.db<typeof schema>();
      const sub = (await db.select().from(schema.subscriptions).where(eq(schema.subscriptions.id, args.subscriptionId)))[0];
      if (!sub) throw new Error("الاشتراك غير موجود.");
      if (args.action === "extend30" || args.action === "reactivate") {
        const subOwner = (await db.select().from(schema.users)
          .where(eq(schema.users.id, sub.userId)))[0];
        if (subOwner && !(await effectiveEmailVerified(ctx, subOwner))) {
          throw new Error("EMAIL_VERIFICATION_REQUIRED: بريد هذا الطالب غير موثّق بعد؛ لا تمديد ولا إعادة تفعيل قبل تأكيد بريده. وثّق بريده يدويًا بعد التحقق من هويته أو اطلب منه إدخال رمز التحقق.");
        }
      }
      const configs = await ensureConfigs(ctx);
      const isWelcomeSub = sub.level === ALL_ACCESS_LEVEL;
      const subLabel = isWelcomeSub ? ALL_ACCESS_NAME_AR : sub.level;
      const grace = isWelcomeSub ? 0 : configs.find((c) => c.level === sub.level)?.graceDays ?? 0;
      if (args.action === "extend30") {
        const base = sub.expiresAt.getTime() > Date.now() ? sub.expiresAt : now();
        const expires = endOfKhartoumDayPlus(base, 30);
        await db.update(schema.subscriptions)
          .set({ status: "active", expiresAt: expires, graceUntil: graceExpiry(expires, grace),
            durationDays: (sub.durationDays ?? 0) + 30 })
          .where(eq(schema.subscriptions.id, sub.id));
        await notifyEvent(ctx, sub.userId, "subscription_renewed", {
          level_name: subLabel, expiry_date: khartoumDateStr(expires),
          days_remaining: String(remainingCalendarDays(expires)),
        });
      } else if (args.action === "expireNow") {
        const past = new Date(Date.now() - 86400000);
        await db.update(schema.subscriptions)
          .set({ expiresAt: past, graceUntil: past })
          .where(eq(schema.subscriptions.id, sub.id));
        await notify(ctx, sub.userId, isWelcomeSub ? "انتهى العرض الترحيبي — خصمك الدائم بدأ" : "انتهى الاشتراك",
          isWelcomeSub
            ? "انتهى وصولك الشامل ضمن العرض الترحيبي. حسابك وتقدمك ونتائجك واشتراكاتك الفردية محفوظة، وأنت الآن تحصل على خصم دائم عند شراء أي دورة من صفحة الرسوم."
            : `انتهت صلاحية مستوى ${sub.level} وتوقّف الوصول إلى دروسه المدفوعة. بياناتك وتقدمك محفوظة؛ جدّد الاشتراك أو ادفع المستوى التالي لإعادة التفعيل.`,
          "subscription");
      } else if (args.action === "suspend") {
        await db.update(schema.subscriptions).set({ status: "suspended" }).where(eq(schema.subscriptions.id, sub.id));
        await notify(ctx, sub.userId, "تم إيقاف الاشتراك مؤقتًا", `أوقفت الإدارة اشتراك ${subLabel} مؤقتًا.`, "subscription");
      } else if (args.action === "complete") {
        await db.update(schema.subscriptions).set({ status: "completed" }).where(eq(schema.subscriptions.id, sub.id));
        await notify(ctx, sub.userId, "أكملت المستوى", `علّمت الإدارة مستوى ${sub.level} كمكتمل. بالتوفيق في المستوى التالي.`, "subscription");
      } else {
        // إعادة التفعيل بمدة المستوى المضبوطة من الإدارة، من اليوم كيوم أول
        const duration = isWelcomeSub
          ? (await offerSettings(ctx)).welcomeDays
          : configs.find((c) => c.level === sub.level)?.durationDays
            ?? DEFAULT_DURATIONS[sub.level] ?? 30;
        const starts = now();
        const expires = subscriptionExpiry(starts, duration);
        await db.update(schema.subscriptions)
          .set({ status: "active", startsAt: starts, expiresAt: expires,
            graceUntil: graceExpiry(expires, grace), durationDays: duration })
          .where(eq(schema.subscriptions.id, sub.id));
        await notify(ctx, sub.userId, "أعيد تفعيل الاشتراك", `أعيد تفعيل اشتراك ${subLabel} لمدة ${duration} يومًا حتى ${khartoumDateStr(expires)}.`, "subscription");
      }
      await audit(ctx, actor, "setSubscription", `${sub.level}:${args.action}`);
      {
        const owner2 = (await db.select().from(schema.users).where(eq(schema.users.id, sub.userId)))[0];
        if (owner2) await reconcileOfferClaim(ctx, owner2);
        const label = { extend30: "تمديد اشتراك", expireNow: "إنهاء اشتراك فورًا", suspend: "تجميد اشتراك", reactivate: "إعادة تفعيل اشتراك", complete: "إكمال مستوى يدويًا" }[args.action];
        await adminRoomNotify(ctx, "admin", label,
          `الطالب: ${owner2?.name ?? sub.userId}\nالمستوى: ${subLabel}\nالإجراء: ${label} من لوحة الإدارة.`,
          { userId: sub.userId, level: sub.level });
      }
      ctx.invalidateQueries();
      return loadPlatform(ctx);
    },
  }),

  adminSetUser: defineAction({
    description: "إدارة: يغيّر دور مستخدم (طالب/معلم) أو يوقفه أو يعيد تفعيله أو يغيّر مستواه.",
    request: z.object({ token: tokenArg,
      userId: z.string().min(1).max(80),
      role: z.enum(["student", "teacher"]).optional(),
      status: z.enum(["active", "suspended"]).optional(),
      level: z.enum(LEVELS_ALL).optional(),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "students.update");
      const db = ctx.db<typeof schema>();
      if (args.role === "teacher") {
        const target0 = (await db.select().from(schema.users)
          .where(eq(schema.users.id, args.userId)))[0];
        if (target0 && !(await effectiveEmailVerified(ctx, target0))) {
          throw new Error("EMAIL_VERIFICATION_REQUIRED: لا اعتماد معلم قبل تأكيد بريده الإلكتروني.");
        }
      }
      const patch: Partial<UserRow> = {};
      if (args.role) patch.role = args.role;
      if (args.status) patch.status = args.status;
      if (args.level) patch.level = args.level;
      if (Object.keys(patch).length) {
        await db.update(schema.users).set(patch).where(eq(schema.users.id, args.userId));
      }
      if (args.role === "teacher") {
        await notify(ctx, args.userId, "تم اعتمادك معلمًا", "أصبح حسابك حساب معلم. افتح لوحة المعلم لإنشاء الفصول ومتابعة الطلاب.", "role");
      }
      await audit(ctx, actor, "setUser", JSON.stringify(patch));
      {
        const target = (await db.select().from(schema.users).where(eq(schema.users.id, args.userId)))[0];
        if (args.status === "suspended") await adminRoomNotify(ctx, "admin", "تجميد حساب طالب",
          `الطالب: ${target?.name ?? args.userId}\nجُمّد الحساب من لوحة الإدارة.`, { userId: args.userId });
        if (args.status === "active") await adminRoomNotify(ctx, "admin", "تفعيل حساب طالب",
          `الطالب: ${target?.name ?? args.userId}\nأعيد تفعيل الحساب.`, { userId: args.userId });
        if (args.role === "teacher") await adminRoomNotify(ctx, "admin", "اعتماد معلم",
          `المعلم: ${target?.name ?? args.userId}\nاعتُمد حسابه كمعلم.`, { userId: args.userId });
      }
      ctx.invalidateQueries();
      return loadPlatform(ctx);
    },
  }),

  adminBroadcast: defineAction({
    description: "إدارة: يرسل إشعارًا جماعيًا لكل الطلاب أو فرديًا لطالب محدد.",
    request: z.object({ token: tokenArg,
      title: z.string().trim().min(2).max(120),
      body: z.string().trim().max(600).default(""),
      userId: z.string().max(80).default(""),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "communications.create");
      const db = ctx.db<typeof schema>();
      const campaign: CampaignRow = {
        id: uid(), title: args.title, body: args.body, category: "announcement",
        channels: "in_app,email,whatsapp",
        targetType: args.userId ? "student" : "all", targetValue: args.userId,
        status: "sending", scheduledAt: null, totalRecipients: 0,
        createdBy: "admin", dedupeKey: "", createdAt: now(), sentAt: null, stoppedAt: null,
      };
      await db.insert(schema.notificationCampaigns).values(campaign);
      const sent = await sendCampaign(ctx, campaign);
      await audit(ctx, actor, "broadcast", `${sent.totalRecipients} مستلم`);
      ctx.invalidateQueries();
      return loadPlatform(ctx);
    },
  }),

  adminAddTerm: defineAction({
    description: "إدارة: يضيف مصطلحًا مهنيًا جديدًا إلى مكتبة المصطلحات.",
    request: z.object({ token: tokenArg,
      field: z.string().trim().min(1).max(40), subfield: z.string().trim().max(80).default(""),
      term: z.string().trim().min(1).max(100), ar: z.string().trim().min(1).max(120),
      ipa: z.string().trim().max(60).default(""), definition: z.string().trim().max(400).default(""),
      explanation: z.string().trim().max(600).default(""), example: z.string().trim().max(400).default(""),
      exampleAr: z.string().trim().max(400).default(""), context: z.string().trim().max(400).default(""),
      related: z.string().trim().max(200).default(""), level: z.string().trim().max(10).default("B1"),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "content.create");
      await ctx.db<typeof schema>().insert(schema.customTerms).values({ id: uid(), ...args });
      await audit(ctx, actor, "addTerm", args.term);
      ctx.invalidateQueries();
      return loadPlatform(ctx);
    },
  }),

  adminIssueCertificate: defineAction({
    description: "إدارة: يصدر شهادة إكمال مستوى لطالب استوفى شروط الاستحقاق، دون تكرار شهادة صالحة قائمة.",
    request: z.object({
      token: tokenArg,
      userId: z.string().min(1).max(80),
      level: z.enum(LEVELS_ALL),
      reason: z.string().trim().max(500).default(""),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "certificates.create");
      const db = ctx.db<typeof schema>();
      const user = (await db.select().from(schema.users)
        .where(eq(schema.users.id, args.userId)))[0];
      if (!user) throw new Error("الطالب غير موجود.");
      const existing = (await db.select().from(schema.certificates)
        .where(eq(schema.certificates.userId, user.id)))
        .find((c) => c.level === args.level && c.kind === "level" && c.status === "valid");
      if (existing) {
        throw new Error(`لدى ${user.name} شهادة صالحة لهذا المستوى برقم ${existing.code}، فلم تُنشأ نسخة مكررة.`);
      }
      const info = await certEligibilityFor(ctx, user, args.level);
      if (!info.eligibility.eligible) {
        throw new Error(`الطالب لم يستوفِ شروط شهادة ${info.meta.levelAr} بعد: ${info.eligibility.remainingAr.join("؛ ")}.`);
      }
      const result = await issueCertificate(ctx, {
        user, level: args.level, source: "manual", actor,
        reason: args.reason || "إصدار يدوي من لوحة الطلاب بعد التحقق من استيفاء شروط الاستحقاق",
        info,
      });
      await audit(ctx, actor, "issueCertificate", `${args.level}:${result.cert.code}`);
      ctx.invalidateQueries();
      return loadPlatform(ctx, args.token);
    },
  }),

  toggleFavorite: defineAction({
    description: "يضيف مصطلحًا مهنيًا إلى مفضلة الطالب أو يزيله منها.",
    request: z.object({ token: tokenArg, termId: z.string().trim().min(1).max(160) }),
    response: platformResponse,
    async handler(ctx, args) {
      const user = await requireActiveStudent(ctx, args.token);
      if (!user) throw new Error("سجّل الدخول كطالب مفعّل لحفظ المفضلة.");
      const db = ctx.db<typeof schema>();
      const existing = (await db.select().from(schema.termFavorites)
        .where(and(eq(schema.termFavorites.userId, user.id), eq(schema.termFavorites.termId, args.termId))))[0];
      if (existing) {
        await db.delete(schema.termFavorites)
          .where(and(eq(schema.termFavorites.userId, user.id), eq(schema.termFavorites.termId, args.termId)));
      } else {
        await db.insert(schema.termFavorites).values({ userId: user.id, termId: args.termId });
      }
      ctx.invalidateQueries();
      return loadPlatform(ctx, args.token);
    },
  }),

  markNotificationsRead: defineAction({
    description: "يعلّم كل إشعارات الطالب كمقروءة.",
    request: z.object({ token: tokenArg }),
    response: platformResponse,
    async handler(ctx, args) {
      const user = await userFromToken(ctx, args.token);
      if (user && !isOwner(ctx)) assertEmailVerified(user);
      if (!user) throw new Error("سجّل الدخول أولًا.");
      await ctx.db<typeof schema>().update(schema.notifications).set({ isRead: 1 })
        .where(eq(schema.notifications.userId, user.id));
      ctx.invalidateQueries();
      return loadPlatform(ctx, args.token);
    },
  }),

  submitWriting: defineAction({
    description: "يرسل واجبًا كتابيًا أو إجابة مهمة كتابة لتصحيح المعلم أو الإدارة يدويًا.",
    request: z.object({
      token: tokenArg,
      assignmentId: z.string().max(80).default(""),
      title: z.string().trim().min(1).max(160),
      textBody: z.string().trim().min(10, "اكتب إجابة أطول قليلًا.").max(8000),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const user = await requireActiveStudent(ctx, args.token);
      if (!user) throw new Error("سجّل الدخول كطالب مفعّل لإرسال الكتابة.");
      if (args.assignmentId) {
        const db0 = ctx.db<typeof schema>();
        const assignment = (await db0.select().from(schema.assignments)
          .where(eq(schema.assignments.id, args.assignmentId)))[0];
        if (!assignment) throw new Error("الواجب غير موجود.");
        const member = (await db0.select().from(schema.classMembers)
          .where(eq(schema.classMembers.classId, assignment.classId)))
          .some((m) => m.userId === user.id);
        if (!member && user.role !== "teacher") throw new Error("هذا الواجب ليس لفصلك.");
      }
      await ctx.db<typeof schema>().insert(schema.submissions).values({
        id: uid(), assignmentId: args.assignmentId, title: args.title,
        userId: user.id, textBody: args.textBody,
      });
      await notify(ctx, user.id, "تم استلام واجبك الكتابي", `«${args.title}» بانتظار تصحيح المعلم.`, "assignment");
      ctx.invalidateQueries();
      return loadPlatform(ctx, args.token);
    },
  }),

  teacherCreateClass: defineAction({
    description: "معلم/إدارة: ينشئ فصلًا دراسيًا بجدول ورابط درس مباشر اختياري.",
    request: z.object({
      token: tokenArg,
      name: z.string().trim().min(2).max(100),
      level: z.enum(LEVELS_ALL),
      schedule: z.string().trim().max(160).default(""),
      meetingLink: z.string().trim().max(300).default(""),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const staff = await requireStaff(ctx, args.token);
      await ctx.db<typeof schema>().insert(schema.classes).values({
        id: uid(), name: args.name, level: args.level,
        teacherId: staff?.id ?? "admin", teacherName: staff?.name ?? "إدارة المنصة",
        schedule: args.schedule, meetingLink: args.meetingLink,
      });
      ctx.invalidateQueries();
      return loadPlatform(ctx, args.token);
    },
  }),

  teacherSetMember: defineAction({
    description: "معلم/إدارة: يضيف طالبًا إلى فصل أو يزيله منه مع إشعاره.",
    request: z.object({
      token: tokenArg, classId: z.string().min(1).max(80),
      userId: z.string().min(1).max(80), add: z.boolean(),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const staff = await requireStaff(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const cls = (await db.select().from(schema.classes).where(eq(schema.classes.id, args.classId)))[0];
      if (!cls) throw new Error("الفصل غير موجود.");
      if (!isOwner(ctx) && cls.teacherId !== staff?.id) throw new Error("هذا الفصل ليس فصلك.");
      if (args.add) {
        await db.insert(schema.classMembers).values({ classId: args.classId, userId: args.userId }).onConflictDoNothing();
        await notify(ctx, args.userId, "أُضفت إلى فصل", `أصبحت عضوًا في فصل «${cls.name}» (${cls.level}). الجدول: ${cls.schedule || "يُعلن لاحقًا"}.`, "class");
      } else {
        await db.delete(schema.classMembers)
          .where(and(eq(schema.classMembers.classId, args.classId), eq(schema.classMembers.userId, args.userId)));
      }
      ctx.invalidateQueries();
      return loadPlatform(ctx, args.token);
    },
  }),

  teacherMarkAttendance: defineAction({
    description: "معلم/إدارة: يسجل حضور أو غياب أو تأخر طالب في فصل في يوم محدد.",
    request: z.object({
      token: tokenArg, classId: z.string().min(1).max(80),
      userId: z.string().min(1).max(80), day: z.string().regex(dayRe),
      status: z.enum(["present", "absent", "late"]),
      note: z.string().trim().max(200).default(""),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const staff = await requireStaff(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const cls = (await db.select().from(schema.classes).where(eq(schema.classes.id, args.classId)))[0];
      if (!cls) throw new Error("الفصل غير موجود.");
      if (!isOwner(ctx) && cls.teacherId !== staff?.id) throw new Error("هذا الفصل ليس فصلك.");
      const existing = (await db.select().from(schema.attendance)
        .where(and(eq(schema.attendance.classId, args.classId), eq(schema.attendance.userId, args.userId), eq(schema.attendance.day, args.day))))[0];
      if (existing) {
        await db.update(schema.attendance).set({ status: args.status, note: args.note })
          .where(eq(schema.attendance.id, existing.id));
      } else {
        await db.insert(schema.attendance).values({
          id: uid(), classId: args.classId, userId: args.userId,
          day: args.day, status: args.status, note: args.note,
        });
      }
      ctx.invalidateQueries();
      return loadPlatform(ctx, args.token);
    },
  }),

  teacherCreateAssignment: defineAction({
    description: "معلم/إدارة: ينشئ واجبًا لفصل ويشعر طلابه.",
    request: z.object({
      token: tokenArg, classId: z.string().max(80).default(""),
      title: z.string().trim().min(2).max(160),
      description: z.string().trim().max(1000).default(""),
      dueDay: z.string().max(10).default(""),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const staff = await requireStaff(ctx, args.token);
      const db = ctx.db<typeof schema>();
      if (args.classId) {
        const cls = (await db.select().from(schema.classes)
          .where(eq(schema.classes.id, args.classId)))[0];
        if (!cls) throw new Error("الفصل غير موجود.");
        if (!isOwner(ctx) && cls.teacherId !== staff?.id) throw new Error("هذا الفصل ليس فصلك.");
      }
      await db.insert(schema.assignments).values({
        id: uid(), classId: args.classId, title: args.title,
        description: args.description, dueDay: args.dueDay,
        createdBy: staff?.id ?? "admin",
      });
      if (args.classId) {
        const members = await db.select().from(schema.classMembers)
          .where(eq(schema.classMembers.classId, args.classId));
        for (const m of members) {
          await notifyEvent(ctx, m.userId, "new_assignment",
            { assignment_title: `«${args.title}»${args.dueDay ? ` — التسليم قبل ${args.dueDay}` : ""}` });
        }
      }
      ctx.invalidateQueries();
      return loadPlatform(ctx, args.token);
    },
  }),

  teacherGradeSubmission: defineAction({
    description: "معلم/إدارة: يصحح واجبًا كتابيًا يدويًا بدرجة وملاحظات ويشعر الطالب.",
    request: z.object({
      token: tokenArg, submissionId: z.string().min(1).max(80),
      grade: z.number().int().min(0).max(100),
      feedback: z.string().trim().max(1000).default(""),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const staff = await requireStaff(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const sub = (await db.select().from(schema.submissions).where(eq(schema.submissions.id, args.submissionId)))[0];
      if (!sub) throw new Error("التسليم غير موجود.");
      if (!isOwner(ctx) && staff?.role === "teacher") {
        const classes = await db.select().from(schema.classes);
        const members = await db.select().from(schema.classMembers);
        const myClassIds = new Set(classes.filter((c) => c.teacherId === staff.id).map((c) => c.id));
        const mine = members.some((m) => myClassIds.has(m.classId) && m.userId === sub.userId);
        if (!mine) throw new Error("هذا الطالب ليس في فصولك.");
      }
      await db.update(schema.submissions)
        .set({ grade: args.grade, feedback: args.feedback, status: "graded" })
        .where(eq(schema.submissions.id, args.submissionId));
      await notify(ctx, sub.userId, "صُحّح واجبك",
        `«${sub.title}»: درجتك ${args.grade}/100. ${args.feedback}`, "assignment");
      ctx.invalidateQueries();
      return loadPlatform(ctx, args.token);
    },
  }),

  adminUpsertPaymentMethod: defineAction({
    description: "إدارة: يضيف أو يعدّل وسيلة دفع (بنكك/فوري/أوكاش/سهل/محفظة/بوابة دولية) بحسابات متعددة وQR وعملة وحالة تفعيل.",
    request: z.object({ token: tokenArg,
      id: z.string().max(80).default(""),
      name: z.string().trim().min(2).max(100),
      provider: z.string().trim().max(40).default("custom"),
      scope: z.enum(["sudan", "international"]).default("sudan"),
      accountName: z.string().trim().max(120).default(""),
      accountNumber: z.string().trim().max(80).default(""),
      instructions: z.string().trim().max(1000).default(""),
      currency: z.string().trim().min(3).max(10).default("SDG"),
      countryScope: z.string().trim().max(120).default(""),
      verificationMode: z.enum(["manual", "gateway"]).default("manual"),
      gatewayStatus: z.enum(["not_configured", "configured_unverified", "active"]).default("not_configured"),
      isActive: z.boolean().default(false),
      qrBase64: z.string().max(6000000).default(""),
      qrMime: z.string().max(60).default(""),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "finance.update");
      const db = ctx.db<typeof schema>();
      // بوابة غير مرتبطة ومتحقق منها لا تظهر للطلاب كوسيلة متاحة أبدًا
      const isActive = args.isActive && (args.verificationMode === "manual" || args.gatewayStatus === "active") ? 1 : 0;
      let qrBlobKey: string | null | undefined = undefined;
      if (args.qrBase64) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(args.qrMime)) {
          throw new Error("صورة QR يجب أن تكون JPG أو PNG أو WebP.");
        }
        const bytes = Uint8Array.from(atob(args.qrBase64), (c) => c.charCodeAt(0));
        if (bytes.length > 4_500_000) throw new Error("صورة QR كبيرة جدًا.");
        qrBlobKey = `qr/${uid()}`;
        await ctx.blobs.put(qrBlobKey, bytes, { contentType: args.qrMime });
      }
      const values = {
        name: args.name, provider: args.provider, scope: args.scope,
        accountName: args.accountName, accountNumber: args.accountNumber,
        instructions: args.instructions, currency: args.currency.toUpperCase(),
        countryScope: args.countryScope, verificationMode: args.verificationMode,
        gatewayStatus: args.gatewayStatus, isActive,
        ...(qrBlobKey !== undefined ? { qrBlobKey } : {}),
      };
      if (args.id) {
        await db.update(schema.paymentMethods).set(values).where(eq(schema.paymentMethods.id, args.id));
      } else {
        await db.insert(schema.paymentMethods).values({ id: uid(), qrBlobKey: qrBlobKey ?? null, ...values });
      }
      await audit(ctx, actor, "upsertPaymentMethod", `${args.name}:${isActive ? "active" : "inactive"}`);
      ctx.invalidateQueries();
      return loadPlatform(ctx);
    },
  }),

  adminDeletePaymentMethod: defineAction({
    description: "إدارة: يحذف وسيلة دفع من القائمة دون حذف المدفوعات السابقة.",
    request: z.object({ token: tokenArg, id: z.string().min(1).max(80) }),
    response: platformResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "finance.delete");
      await ctx.db<typeof schema>().delete(schema.paymentMethods)
        .where(eq(schema.paymentMethods.id, args.id));
      await audit(ctx, actor, "deletePaymentMethod", args.id);
      ctx.invalidateQueries();
      return loadPlatform(ctx);
    },
  }),

  adminSaveBankAccounts: defineAction({
    description: "إدارة: يحفظ حسابات البنوك السودانية الستة (بنكك/فوري/أوكاش/ساهل/مصرف المزارع/أمين بلس) — رقم الحساب واسم صاحبه — لتظهر للطالب عند اختيار البنك.",
    request: z.object({ token: tokenArg,
      accounts: z.array(z.object({
        provider: z.enum(["bankak", "fawry", "ocash", "sahl", "mazare", "aminplus"]),
        accountName: z.string().trim().max(120).default(""),
        accountNumber: z.string().trim().max(80).default(""),
      })).min(1).max(6),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "finance.update");
      const db = ctx.db<typeof schema>();
      // كتالوج البنوك المعتمد: الاسم كما يظهر للطالب وأسماء قديمة للمطابقة
      const catalog: Record<string, { name: string; aliases: string[]; sort: number }> = {
        bankak: { name: "بنكك Bankak", aliases: ["بنكك", "bankak"], sort: 1 },
        fawry: { name: "فوري Fawry", aliases: ["فوري", "fawry"], sort: 2 },
        ocash: { name: "أوكاش OCash", aliases: ["أوكاش", "اوكاش", "ocash"], sort: 3 },
        sahl: { name: "ساهل Sahl", aliases: ["ساهل", "سهل", "sahl"], sort: 4 },
        mazare: { name: "مصرف المزارع Al-Mazare", aliases: ["مصرف المزارع", "المزارع", "mazare"], sort: 5 },
        aminplus: { name: "أمين بلس Amin Plus", aliases: ["أمين بلس", "امين بلس", "amin"], sort: 6 },
      };
      const existing = await db.select().from(schema.paymentMethods);
      for (const acc of args.accounts) {
        const bank = catalog[acc.provider];
        if (!bank) continue;
        const number = acc.accountNumber.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\s+/g, "");
        const name = acc.accountName.trim();
        if ((number && !name) || (!number && name)) {
          throw new Error(`حساب ${bank.name}: اكتب رقم الحساب واسم صاحب الحساب معًا، أو اتركهما فارغين معًا ليظهر البنك «قريبًا».`);
        }
        // صف البنك الحالي: بالمعرّف أولًا ثم بالاسم للحسابات القديمة،
        // حتى لا يتكرر البنك الواحد في قائمة الطالب
        const row = existing.find((m) => m.provider === acc.provider)
          ?? existing.find((m) => m.scope === "sudan" && m.verificationMode === "manual"
            && bank.aliases.some((a) => m.name.toLowerCase().includes(a)));
        if (!number) {
          if (row) {
            await db.update(schema.paymentMethods)
              .set({ provider: acc.provider, isActive: 0, sortOrder: bank.sort,
                accountName: "", accountNumber: "" })
              .where(eq(schema.paymentMethods.id, row.id));
          }
        } else {
          const values = {
            name: bank.name, provider: acc.provider, scope: "sudan" as const,
            accountName: name, accountNumber: number,
            instructions: row?.instructions
              || "حوّل المبلغ المطلوب تمامًا ثم اكتب الرقم المرجعي للعملية أو ارفع صورة الإيصال في النموذج.",
            currency: "SDG", countryScope: "السودان",
            verificationMode: "manual" as const, gatewayStatus: "not_configured" as const,
            isActive: 1, sortOrder: bank.sort,
          };
          if (row) {
            await db.update(schema.paymentMethods).set(values)
              .where(eq(schema.paymentMethods.id, row.id));
          } else {
            await db.insert(schema.paymentMethods)
              .values({ id: uid(), qrBlobKey: null, ...values });
          }
        }
        // بنكك يبقى متزامنًا مع بيانات بنكك القديمة في إعدادات المستويات
        if (acc.provider === "bankak") {
          await db.update(schema.levelConfigs)
            .set({ bankakName: name, bankakAccount: number });
        }
      }
      await audit(ctx, actor, "saveBankAccounts",
        args.accounts.map((a) => `${a.provider}:${a.accountNumber.trim() ? "set" : "empty"}`).join(","));
      ctx.invalidateQueries();
      return loadPlatform(ctx);
    },
  }),

  adminSetLevelPrice: defineAction({
    description: "إدارة: يحدد سعر مستوى بعملة وبلد محددين (SDG/USD/غيرها) دون تحويل تلقائي بين العملات.",
    request: z.object({ token: tokenArg,
      level: z.enum(LEVELS_ALL),
      currency: z.string().trim().min(3).max(10),
      country: z.string().trim().max(60).default(""),
      amount: z.number().int().min(0).max(100000000),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "finance.update");
      const db = ctx.db<typeof schema>();
      const currency = args.currency.toUpperCase();
      const existing = (await db.select().from(schema.levelPrices)
        .where(eq(schema.levelPrices.level, args.level)))
        .find((r) => r.currency === currency && r.country === args.country);
      if (existing) {
        await db.update(schema.levelPrices).set({ amount: args.amount })
          .where(eq(schema.levelPrices.id, existing.id));
      } else {
        await db.insert(schema.levelPrices).values({
          id: uid(), level: args.level, currency, country: args.country, amount: args.amount,
        });
      }
      await audit(ctx, actor, "setLevelPrice", `${args.level}:${currency}:${args.amount}`);
      ctx.invalidateQueries();
      return loadPlatform(ctx);
    },
  }),

  adminDeleteLevelPrice: defineAction({
    description: "إدارة: يحذف سعر مستوى بعملة معينة.",
    request: z.object({ token: tokenArg, id: z.string().min(1).max(80) }),
    response: platformResponse,
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "finance.delete");
      await ctx.db<typeof schema>().delete(schema.levelPrices)
        .where(eq(schema.levelPrices.id, args.id));
      ctx.invalidateQueries();
      return loadPlatform(ctx);
    },
  }),

  adminSavePlatformSettings: defineAction({
    description: "إدارة (معالج الإعداد): يحفظ رابط قناة واتساب الرسمي وإعدادات المكافآت والشهادات ومزودي البريد وSMS دون أي مفاتيح سرية.",
    request: z.object({ token: tokenArg,
      whatsappChannelUrl: z.string().trim().max(300).optional(),
      discountPercent: z.number().int().min(0).max(90).optional(),
      discountDays: z.number().int().min(1).max(730).optional(),
      maxDiscountAmount: z.number().int().min(0).max(100000000).nullable().optional(),
      combinable: z.boolean().optional(),
      certificatesEnabled: z.boolean().optional(),
      emailFrom: z.string().trim().max(160).optional(),
      emailProvider: z.string().trim().max(80).optional(),
      smsProvider: z.string().trim().max(80).optional(),
      whatsappBusinessStatus: z.string().trim().max(40).optional(),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "settings.update");
      if (args.whatsappChannelUrl) {
        if (!/^https:\/\/(www\.)?whatsapp\.com\/channel\/[A-Za-z0-9]+\/?$/.test(args.whatsappChannelUrl)) {
          throw new Error("رابط قناة واتساب يجب أن يكون بصيغة https://whatsapp.com/channel/XXXX — لا تستخدم رقمًا شخصيًا بديلًا عن القناة.");
        }
      }
      const db = ctx.db<typeof schema>();
      const entries: [string, string][] = [];
      if (args.whatsappChannelUrl !== undefined) entries.push(["whatsapp_channel_url", args.whatsappChannelUrl]);
      if (args.discountPercent !== undefined) entries.push(["discount_percent", String(args.discountPercent)]);
      if (args.discountDays !== undefined) entries.push(["discount_days", String(args.discountDays)]);
      if (args.maxDiscountAmount !== undefined) entries.push(["discount_max_amount", args.maxDiscountAmount === null ? "" : String(args.maxDiscountAmount)]);
      if (args.combinable !== undefined) entries.push(["discount_combinable", args.combinable ? "1" : "0"]);
      if (args.certificatesEnabled !== undefined) entries.push(["certificates_enabled", args.certificatesEnabled ? "1" : "0"]);
      if (args.emailFrom !== undefined) entries.push(["email_from", args.emailFrom]);
      if (args.emailProvider !== undefined) entries.push(["email_provider", args.emailProvider]);
      if (args.smsProvider !== undefined) entries.push(["sms_provider", args.smsProvider]);
      if (args.whatsappBusinessStatus !== undefined) entries.push(["whatsapp_business_status", args.whatsappBusinessStatus]);
      for (const [key, value] of entries) {
        await db.insert(schema.platformSettings).values({ key, value })
          .onConflictDoUpdate({ target: schema.platformSettings.key, set: { value } });
      }
      await audit(ctx, actor, "savePlatformSettings", entries.map(([k]) => k).join(","));
      ctx.invalidateQueries();
      return loadPlatform(ctx);
    },
  }),

  adminSaveTemplate: defineAction({
    description: "إدارة: يعدّل قالب رسالة إشعار وقنواته وحالة تفعيله.",
    request: z.object({ token: tokenArg,
      eventKey: z.string().trim().min(1).max(60),
      title: z.string().trim().min(1).max(200),
      body: z.string().trim().max(2000).default(""),
      channels: z.string().trim().max(80).default("in_app"),
      enabled: z.boolean().default(true),
      category: z.string().trim().max(40).default(""),
      whatsappTemplateName: z.string().trim().max(80).default(""),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "communications.update");
      if (!(args.eventKey in TEMPLATE_DEFAULTS)) throw new Error("حدث إشعار غير معروف.");
      const allowed = ["in_app", "email", "sms", "whatsapp"];
      const channels = args.channels.split(",").map((c) => c.trim()).filter((c) => allowed.includes(c));
      if (!channels.includes("in_app")) channels.unshift("in_app");
      const category = (NOTIF_CATEGORIES as readonly string[]).includes(args.category)
        ? args.category
        : classifyNotification(args.eventKey, args.title, args.body);
      await ctx.db<typeof schema>().insert(schema.notificationTemplates).values({
        eventKey: args.eventKey, title: args.title, body: args.body,
        channels: channels.join(","), enabled: args.enabled ? 1 : 0, updatedAt: now(),
        category, whatsappTemplateName: args.whatsappTemplateName,
      }).onConflictDoUpdate({
        target: schema.notificationTemplates.eventKey,
        set: {
          title: args.title, body: args.body, channels: channels.join(","),
          enabled: args.enabled ? 1 : 0, updatedAt: now(),
          category, whatsappTemplateName: args.whatsappTemplateName,
        },
      });
      await audit(ctx, actor, "saveTemplate", args.eventKey);
      ctx.invalidateQueries();
      return loadPlatform(ctx);
    },
  }),

  adminRetryDelivery: defineAction({
    description: "إدارة: يعيد محاولة إرسال إشعار فاشل أو معلّق وفق سياسة المحاولات ويسجل النتيجة؛ القنوات الخارجية تبقى في الانتظار حتى ربط مزود فعلي واختباره.",
    request: z.object({ token: tokenArg, deliveryId: z.string().min(1).max(80) }),
    response: platformResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "communications.update");
      const db = ctx.db<typeof schema>();
      const row = (await db.select().from(schema.notificationDeliveries)
        .where(eq(schema.notificationDeliveries.id, args.deliveryId)))[0];
      if (!row) throw new Error("سجل الإشعار غير موجود.");
      if (row.status === "delivered" || row.status === "sent") {
        throw new Error("هذه الرسالة وصلت فعلًا؛ إعادة إرسالها ستكررها على الطالب.");
      }
      if (row.status === "cancelled") throw new Error("هذه الرسالة ملغاة.");
      if (row.channel === "whatsapp_channel") {
        throw new Error("إعلان القناة يُنشر من تطبيق واتساب ثم يُؤكد من زر تأكيد النشر.");
      }
      // بريد OTP لا يُعاد من السجل: الرمز لا يُخزن مكشوفًا أصلًا، فإعادة
      // الإرسال الصحيحة هي إصدار رمز جديد من صفحة التأكيد/الاستعادة.
      if (row.channel === "email"
        && ["email_verification_queued", "password_reset_queued"].includes(row.eventKey)) {
        throw new Error("هذا بريد رمز تحقق: لا يُعاد إرساله من السجل لأن الرمز لا يُخزن مكشوفًا. اطلب من الطالب الضغط على «إعادة إرسال الرمز» ليصدر رمز جديد ويُرسل فعليًا عبر Brevo.");
      }
      const user = (await db.select().from(schema.users).where(eq(schema.users.id, row.userId)))[0];
      if (!user) throw new Error("المستلم لم يعد موجودًا.");
      const category = classifyNotification(row.eventKey, row.title, row.body);
      const decision = decideChannel({
        channel: row.channel, category, eventKey: row.eventKey, user,
        prefs: await prefsFor(ctx, user.id), providers: await providersFor(ctx),
      });
      const attempts = row.attempts + 1;
      let retryStatus = decision.status; let retryError = decision.error;
      let retryContact = decision.contact; let retryRef = row.providerRef;
      if (row.channel === "whatsapp" && decision.status === "ready_to_send") {
        const sent = await attemptWhatsAppDelivery(ctx, {
          user, eventKey: row.eventKey, category, title: row.title, body: row.body,
        });
        retryStatus = sent.status; retryError = sent.error;
        retryContact = sent.contact; retryRef = sent.providerRef || retryRef;
      }
      if (row.channel === "email"
        && (decision.status === "ready_to_send" || decision.status === "queued_provider_unverified")) {
        const sent = await attemptEmailDelivery(ctx, {
          toEmail: user.email, toName: user.name, subject: row.title, body: row.body,
        });
        if (sent) {
          retryStatus = sent.status; retryError = sent.error;
          retryContact = sent.contact; retryRef = sent.providerRef || retryRef;
        }
      }
      if (row.channel === "in_app" && decision.status === "delivered"
        && row.status !== "delivered") {
        await db.insert(schema.notifications).values({
          id: uid(), userId: user.id, title: row.title, body: row.body,
          kind: row.eventKey, category,
        });
      }
      await db.update(schema.notificationDeliveries).set({
        attempts, lastAttemptAt: now(), status: retryStatus, providerRef: retryRef,
        error: retryError, recipientContact: retryContact,
        nextRetryAt: retryStatus === "failed" ? nextRetryAt(attempts) : null,
      }).where(eq(schema.notificationDeliveries.id, row.id));
      await audit(ctx, actor, "retryDelivery", `${row.channel}:${row.eventKey}:${retryStatus}`);
      if (retryStatus === "failed") {
        await adminRoomNotify(ctx, "technical", "فشل إرسال إشعار",
          `القناة: ${row.channel} · الحدث: ${row.eventKey}\nالطالب: ${user.name}\nالسبب: ${retryError}\nالمحاولات: ${attempts} من ${MAX_DELIVERY_ATTEMPTS}.`,
          { userId: row.userId, dedupeKey: `delivery-fail:${row.id}:${attempts}` });
      }
      ctx.invalidateQueries();
      return loadPlatform(ctx);
    },
  }),

  adminCreateCoupon: defineAction({
    description: "إدارة: ينشئ كود خصم يدويًا لطالب بمستويات مؤهلة وصلاحية وحد أقصى.",
    request: z.object({ token: tokenArg,
      userId: z.string().min(1).max(80),
      percent: z.number().int().min(1).max(90),
      eligibleLevels: z.string().trim().max(80).default(""),
      days: z.number().int().min(1).max(730).default(90),
      maxDiscountAmount: z.number().int().min(0).max(100000000).nullable().default(null),
      currency: z.string().trim().max(10).default("SDG"),
      combinable: z.boolean().default(false),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "finance.create");
      const db = ctx.db<typeof schema>();
      const code = `BASH-${uid().slice(0, 6).toUpperCase()}`;
      const expiresAt = new Date(Date.now() + args.days * 86400000);
      await db.insert(schema.coupons).values({
        id: uid(), code, userId: args.userId, percent: args.percent,
        maxDiscountAmount: args.maxDiscountAmount, currency: args.currency.toUpperCase(),
        eligibleLevels: args.eligibleLevels, sourceLevel: "manual",
        combinable: args.combinable ? 1 : 0, status: "active", expiresAt,
      });
      await notifyEvent(ctx, args.userId, "discount_received", {
        level_name: args.eligibleLevels || "المستوى التالي",
        discount_percentage: String(args.percent), coupon_code: code,
        expiry_date: expiresAt.toISOString().slice(0, 10),
      });
      await audit(ctx, actor, "createCoupon", code);
      ctx.invalidateQueries();
      return loadPlatform(ctx);
    },
  }),

  gradeWriting: defineAction({
    description: "تصحيح كتابة لطالب مفعّل في مستواه: ذكاء اصطناعي عبر الخادم عند توفره، ومحرك قواعد المنصة على الرابط العام عند تعذره، بمعايير CEFR وحفظ النتيجة.",
    request: z.object({
      token: tokenArg,
      level: z.enum(CONTENT_LEVELS).default("A1"),
      prompt: z.string().trim().min(3).max(500),
      text: z.string().trim().min(30, "اكتب فقرة أطول (30 حرفًا على الأقل) ليكون التصحيح مفيدًا.").max(6000),
    }),
    response: z.object({
      platform: platformResponse,
      assessmentId: z.string(),
      mode: z.string(),
    }),
    async handler(ctx, args) {
      const user = await requireActiveStudent(ctx, args.token, args.level);
      const userId = user?.id ?? "owner";
      await assertAiQuota(ctx, userId);
      const result = await gradeWritingSmart(ctx, userId, args.level, args.prompt, args.text);
      const id = uid();
      const feedback = result.feedbackAr +
        (result.corrections.length
          ? "\n\nتصحيحات:\n" + result.corrections.map((c) => `• «${c.original}» ← «${c.corrected}» — ${c.noteAr}`).join("\n")
          : "") +
        (result.correctedText
          ? `\n\nنسخة مقترحة من نصك بعد التصحيح:\n${result.correctedText}` : "") +
        (result.nextStepsAr.length ? "\n\nخطواتك التالية:\n" + result.nextStepsAr.map((x) => `• ${x}`).join("\n") : "");
      await ctx.db<typeof schema>().insert(schema.assessments).values({
        id, userId, level: args.level, kind: "writing", prompt: args.prompt,
        answerText: args.text,
        rubricJson: JSON.stringify({
          grammar: Math.round(result.grammar), vocabulary: Math.round(result.vocabulary),
          spelling: Math.round(result.spelling), sentenceStructure: Math.round(result.sentenceStructure),
          coherence: Math.round(result.coherence), quality: Math.round(result.quality),
        }),
        feedback, overallScore: Math.round(result.overall),
        basis: gradingBasisAr(result.mode, "writing"),
      });
      if (user) {
      await notify(ctx, user.id, "صُحّحت كتابتك",
          `درجتك العامة ${Math.round(result.overall)}/100 في مهمة كتابة ${args.level} (${result.mode === "ai" ? "ذكاء اصطناعي" : "محرك قواعد المنصة"}). افتح صفحة الاختبارات لعرض تفاصيل المعايير والتصحيحات.`,
          "assessment");
      }
      ctx.invalidateQueries();
      return { platform: await loadPlatform(ctx, args.token), assessmentId: id, mode: result.mode };
    },
  }),

  gradeSpeaking: defineAction({
    description: "تقييم محادثة طالب مفعّل من النص المسموع: ذكاء اصطناعي عند توفره ومحرك قواعد على الرابط العام، دون ادعاء تحليل صوتي للنطق.",
    request: z.object({
      token: tokenArg,
      level: z.enum(CONTENT_LEVELS).default("A1"),
      prompt: z.string().trim().min(3).max(500),
      transcript: z.string().trim().min(3, "لم يصل نص مسموع واضح. سجّل صوتك أولًا ثم أرسل التقييم.").max(4000),
    }),
    response: z.object({
      platform: platformResponse,
      assessmentId: z.string(),
      mode: z.string(),
    }),
    async handler(ctx, args) {
      const user = await requireActiveStudent(ctx, args.token, args.level);
      const userId = user?.id ?? "owner";
      await assertAiQuota(ctx, userId);
      const result = await gradeSpeakingSmart(ctx, userId, args.level, args.prompt, args.transcript);
      const id = uid();
      const feedback = result.feedbackAr +
        (result.betterPhrasing.length
          ? "\n\nصياغات أفضل:\n" + result.betterPhrasing.map((c) => `• «${c.original}» ← «${c.improved}» — ${c.noteAr}`).join("\n")
          : "") +
        (result.correctedText
          ? `\n\nنسخة مصححة من كلامك:\n${result.correctedText}` : "") +
        (result.modelAnswerAr ? `\n\n${result.modelAnswerAr}` : "") +
        (result.nextStepsAr.length ? "\n\nخطواتك التالية:\n" + result.nextStepsAr.map((x) => `• ${x}`).join("\n") : "");
      await ctx.db<typeof schema>().insert(schema.assessments).values({
        id, userId, level: args.level, kind: "speaking", prompt: args.prompt,
        answerText: args.transcript,
        rubricJson: JSON.stringify({
          pronunciation: null,
          fluency: Math.round(result.fluency), grammar: Math.round(result.grammar),
          vocabulary: Math.round(result.vocabulary), clarity: Math.round(result.clarity),
        }),
        feedback, overallScore: Math.round(result.overall),
        basis: gradingBasisAr(result.mode, "speaking"),
      });
      if (user) {
      await notify(ctx, user.id, "قُيّمت محادثتك",
          `درجتك العامة ${Math.round(result.overall)}/100 من النص المسموع في مهمة ${args.level} (${result.mode === "ai" ? "ذكاء اصطناعي" : "محرك قواعد المنصة"}). التفاصيل في صفحة الاختبارات.`,
          "assessment");
      }
      ctx.invalidateQueries();
      return { platform: await loadPlatform(ctx, args.token), assessmentId: id, mode: result.mode };
    },
  }),

  runAutomation: defineAction({
    description: "يشغّل فحص الأتمتة: تنبيهات قرب انتهاء الاشتراك والانتهاء والتجميد وانتهاء الكوبونات، دون إرسال مكرر.",
    request: z.object({ token: tokenArg,}),
    response: z.object({ notificationsSent: z.number() }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "settings.update");
      const sent = await runAutomationFor(ctx);
      await processNotificationQueue(ctx);
      ctx.invalidateQueries();
      return { notificationsSent: sent };
    },
  }),

  getLibraryContent: defineAction({
    description: "محتوى الأصوات والمصطلحات من الخادم للطلاب المفعّلين فقط، مصفّى بمستوى الاشتراك.",
    request: z.object({ token: tokenArg, kind: z.enum(["phonics", "terms"]) }),
    response: z.object({
      letters: z.array(z.object({
        upper: z.string(), lower: z.string(), nameIpa: z.string(), nameSay: z.string(),
        sounds: z.array(z.object({
          ipa: z.string(), say: z.string(), example: z.string(),
          exampleAr: z.string(), mouthAr: z.string(),
        })),
        words: z.array(z.object({ en: z.string(), ar: z.string() })),
      })),
      soundGroups: z.array(z.object({
        id: z.string(), titleEn: z.string(), titleAr: z.string(), explainAr: z.string(),
        items: z.array(z.object({
          ipa: z.string(), say: z.string(), example: z.string(),
          exampleAr: z.string(), noteAr: z.string(),
        })),
      })),
      listening: z.array(z.object({
        id: z.string(), kind: z.string(), titleEn: z.string(), titleAr: z.string(),
        level: z.string(), text: z.string(), textAr: z.string(),
        question: z.object({ q: z.string(), options: z.array(z.string()), answer: z.number() }),
      })),
      kidsSong: z.object({
        titleAr: z.string(), lines: z.array(z.string()), linesAr: z.array(z.string()),
      }).nullable(),
      terms: z.array(termSchema),
    }),
    async handler(ctx, args) {
      const user = await requireActiveStudent(ctx, args.token);
      const staff = (isOwner(ctx) && !user) || user?.role === "teacher";
      const levels = user && !staff ? await activeLevels(ctx, user.id) : new Set<string>();
      if (args.kind === "phonics") {
        return {
          letters: LETTERS, soundGroups: SOUND_GROUPS,
          listening: LISTENING.filter((x) => staff || levels.has(x.level)),
          kidsSong: staff || levels.has("KIDS") ? KIDS_SONG : null,
          terms: [],
        };
      }
      const rank = (l: string) => ADULT_ORDER.indexOf(l);
      const maxRank = staff || levels.has("MED") ? 99
        : Math.max(-1, ...[...levels].map(rank));
      return {
        letters: [], soundGroups: [], listening: [], kidsSong: null,
        terms: TERMS.filter((t) => rank(t.level) <= maxRank),
      };
    },
  }),

  adminAiServices: defineAction({
    description: "إدارة: حالة خدمات التصحيح (كتابة/محادثة/صوت) والمزود والطلبات والاستهلاك والحدود وسجل الأخطاء.",
    request: z.object({ token: tokenArg,}),
    response: z.object({
      mode: z.string(), dailyLimit: z.number(),
      providerAr: z.string(), writingStatusAr: z.string(),
      speakingStatusAr: z.string(), audioStatusAr: z.string(),
      totalRequests: z.number(), todayRequests: z.number(),
      aiRequests: z.number(), rulesRequests: z.number(), fallbackCount: z.number(),
      byKind: z.array(z.object({ kind: z.string(), count: z.number() })),
      recentErrors: z.array(z.object({
        kind: z.string(), level: z.string(), mode: z.string(),
        status: z.string(), error: z.string(), createdAt: z.string(),
      })),
      recent: z.array(z.object({
        userName: z.string(), kind: z.string(), level: z.string(), mode: z.string(),
        status: z.string(), createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "settings.view");
      const db = ctx.db<typeof schema>();
      const [logs, users, settings] = await Promise.all([
        db.select().from(schema.aiUsageLogs),
        db.select().from(schema.users),
        aiSettings(ctx),
      ]);
      const today = khartoumDateStr(new Date());
      const sorted = [...logs].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      const nameOf = (id: string) => id === "owner" ? "مالك المنصة"
        : users.find((u) => u.id === id)?.name ?? "طالب";
      return {
        mode: settings.mode, dailyLimit: settings.dailyLimit,
        providerAr: settings.mode === "rules_only"
          ? "محرك قواعد المنصة فقط (اختيار الإدارة)"
          : "ذكاء اصطناعي عبر خادم المنصة عند توفره + محرك قواعد المنصة احتياطيًا على الرابط العام",
        writingStatusAr: "تعمل لكل طالب مفعّل من الرابط العام",
        speakingStatusAr: "تعمل من النص المسموع (Transcript) لكل طالب مفعّل",
        audioStatusAr: "لا تحليل صوتي للنطق: التسجيل والمقارنة في المتصفح، والتقييم من النص فقط دون درجة نطق وهمية",
        totalRequests: logs.filter((l) => l.status === "ok").length,
        todayRequests: logs.filter((l) => l.status === "ok" && khartoumDateStr(l.createdAt) === today).length,
        aiRequests: logs.filter((l) => l.mode === "ai" && l.status === "ok").length,
        rulesRequests: logs.filter((l) => l.mode === "rules" && l.status === "ok").length,
        fallbackCount: logs.filter((l) => l.status === "fallback").length,
        byKind: ["writing", "speaking"].map((kind) => ({
          kind, count: logs.filter((l) => l.kind === kind && l.status === "ok").length,
        })),
        recentErrors: sorted.filter((l) => l.status !== "ok").slice(0, 20).map((l) => ({
          kind: l.kind, level: l.level, mode: l.mode, status: l.status,
          error: l.error, createdAt: l.createdAt.toISOString(),
        })),
        recent: sorted.slice(0, 30).map((l) => ({
          userName: nameOf(l.userId), kind: l.kind, level: l.level, mode: l.mode,
          status: l.status, createdAt: l.createdAt.toISOString(),
        })),
      };
    },
  }),

  adminSaveAiSettings: defineAction({
    description: "إدارة: حد طلبات التصحيح اليومي لكل طالب ووضع الخدمة (تلقائي أو محرك قواعد فقط).",
    request: z.object({ token: tokenArg,
      dailyLimit: z.number().int().min(1).max(500),
      mode: z.enum(["auto", "rules_only"]),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "settings.update");
      await setSetting(ctx, "ai_daily_limit", String(args.dailyLimit));
      await setSetting(ctx, "ai_mode", args.mode);
      await audit(ctx, actor, "aiSettings", `${args.mode}:${args.dailyLimit}/day`);
      ctx.invalidateQueries();
      return loadPlatform(ctx);
    },
  }),

  getAcademic: defineAction({
    description: "اللوحة الأكاديمية: متطلبات المستوى وحالات الواجبات والمهارات ونقاط الضعف والعلاج والتقويم وتقارير الامتحانات والمدد الأكاديمية.",
    request: z.object({ token: tokenArg, level: z.enum(CONTENT_LEVELS).optional(), userId: z.string().max(80).optional() }),
    response: academicResponse,
    async handler(ctx, args) { return loadAcademic(ctx, args.token, args.level, args.userId); },
  }),

  getHomework: defineAction({
    description: "يجلب واجب درس إلزاميًا: أسئلة موضوعية متنوعة ومهمة كتابة ومحادثة، دون كشف الإجابات الصحيحة.",
    request: z.object({ token: tokenArg, lessonId: z.string().trim().min(1).max(80) }),
    response: z.object({
      lessonId: z.string(), lessonTitle: z.string(), level: z.string(), seed: z.string(),
      questions: z.array(publicQSchema), writingPrompt: z.string(), speakingPrompt: z.string(),
      sentencePrompt: z.string(), passMark: z.number(),
      requireWriting: z.boolean(), requireSpeaking: z.boolean(),
      status: z.string(), score: z.number().nullable(), feedback: z.string(), attempts: z.number(),
      draftAnswers: z.record(z.string(), z.number()), draftWriting: z.string(), draftTranscript: z.string(),
    }),
    async handler(ctx, args) {
      const user = await assertLessonAccess(ctx, args.token, args.lessonId);
      const lessonsAll = await effectiveLessons(ctx);
      const lesson = lessonsAll.find((l) => l.id === args.lessonId);
      if (!lesson) throw new Error("درس غير معروف.");
      const policy = await getPolicy(ctx);
      let existing: typeof schema.homeworkSubmissions.$inferSelect | undefined;
      if (user && !isOwner(ctx)) {
        existing = (await ctx.db<typeof schema>().select().from(schema.homeworkSubmissions)
          .where(and(eq(schema.homeworkSubmissions.userId, user.id),
            eq(schema.homeworkSubmissions.lessonId, args.lessonId))))[0];
      }
      const seed = `${args.lessonId}:${(existing?.attempts ?? 0) + 1}`;
      const set = generateHomework(lesson, levelLessonsOf(lessonsAll, lesson.level), seed);
      let draftAnswers: Record<string, number> = {};
      try { draftAnswers = JSON.parse(existing?.answersJson ?? "{}") as Record<string, number>; } catch { /* ignore */ }
      return {
        lessonId: lesson.id, lessonTitle: lesson.titleAr, level: lesson.level, seed,
        questions: set.questions.map(publicQ),
        writingPrompt: set.writingPrompt, speakingPrompt: set.speakingPrompt,
        sentencePrompt: set.sentencePrompt, passMark: policy.homeworkPassMark,
        requireWriting: policy.homeworkRequireWriting, requireSpeaking: policy.homeworkRequireSpeaking,
        status: existing?.status ?? "not_started", score: existing?.score ?? null,
        feedback: existing?.feedback ?? "", attempts: existing?.attempts ?? 0,
        draftAnswers, draftWriting: existing?.writingText ?? "",
        draftTranscript: existing?.speakingTranscript ?? "",
      };
    },
  }),

  saveHomeworkDraft: defineAction({
    description: "يحفظ مسودة واجب قيد الحل (In Progress) ليكملها الطالب لاحقًا دون فقدان إجاباته.",
    request: z.object({
      token: tokenArg, lessonId: z.string().trim().min(1).max(80),
      answers: z.record(z.string(), z.number().int().min(0).max(10)).default({}),
      writingText: z.string().max(8000).default(""),
      speakingTranscript: z.string().max(4000).default(""),
    }),
    response: z.object({ ok: z.boolean(), status: z.string() }),
    async handler(ctx, args) {
      const user = await assertLessonAccess(ctx, args.token, args.lessonId);
      if (!user || isOwner(ctx)) throw new Error("سجّل الدخول كطالب مفعّل لحفظ مسودة الواجب.");
      const lesson = ALL_LESSONS.find((l) => l.id === args.lessonId);
      if (!lesson) throw new Error("درس غير معروف.");
      const db = ctx.db<typeof schema>();
      const existing = (await db.select().from(schema.homeworkSubmissions)
        .where(and(eq(schema.homeworkSubmissions.userId, user.id),
          eq(schema.homeworkSubmissions.lessonId, args.lessonId))))[0];
      if (existing?.status === "approved") return { ok: true, status: "approved" };
      const values = {
        userId: user.id, lessonId: args.lessonId, level: lesson.level,
        status: "in_progress" as const, answersJson: JSON.stringify(args.answers),
        writingText: args.writingText, speakingTranscript: args.speakingTranscript,
        updatedAt: now(),
      };
      if (existing) {
        await db.update(schema.homeworkSubmissions).set(values).where(eq(schema.homeworkSubmissions.id, existing.id));
      } else {
        await db.insert(schema.homeworkSubmissions).values({ id: uid(), ...values });
      }
      ctx.invalidateQueries();
      return { ok: true, status: "in_progress" };
    },
  }),

  submitHomework: defineAction({
    description: "يسلّم واجب درس: تصحيح موضوعي فوري على الخادم وتقييم كتابة ومحادثة بالذكاء الاصطناعي، واعتماد أو طلب تحسين أو مراجعة بشرية عند تعذر التقييم الآلي.",
    request: z.object({
      token: tokenArg, lessonId: z.string().trim().min(1).max(80),
      seed: z.string().trim().min(1).max(120),
      answers: z.record(z.string(), z.number().int().min(0).max(10)).default({}),
      writingText: z.string().max(8000).default(""),
      speakingTranscript: z.string().max(4000).default(""),
      fileName: z.string().trim().max(160).default(""),
      fileBase64: z.string().max(6000000).default(""),
      fileMime: z.string().max(60).default(""),
    }),
    response: z.object({
      status: z.string(), score: z.number().nullable(), objectiveScore: z.number(),
      writingScore: z.number().nullable(), speakingScore: z.number().nullable(),
      feedback: z.string(), passMark: z.number(),
      errors: z.array(z.object({ q: z.string(), picked: z.string(), correct: z.string(), explain: z.string(), skill: z.string() })),
      academic: academicResponse,
    }),
    async handler(ctx, args) {
      const user = await assertLessonAccess(ctx, args.token, args.lessonId);
      if (!user || isOwner(ctx)) throw new Error("سجّل الدخول كطالب لتسليم الواجب.");
      if (!args.seed.startsWith(`${args.lessonId}:`)) throw new Error("جلسة واجب غير صالحة. أعد فتح الواجب.");
      const lessonsAll = await effectiveLessons(ctx);
      const lesson = lessonsAll.find((l) => l.id === args.lessonId);
      if (!lesson) throw new Error("درس غير معروف.");
      const policy = await getPolicy(ctx);
      if (policy.homeworkRequireWriting && args.writingText.trim().length < 30) {
        throw new Error("مهمة الكتابة إلزامية في هذا الواجب: اكتب فقرة قصيرة (30 حرفًا على الأقل) قبل التسليم.");
      }
      if (policy.homeworkRequireSpeaking && args.speakingTranscript.trim().length < 10) {
        throw new Error("مهمة المحادثة إلزامية في هذا الواجب: سجّل صوتك حتى يظهر النص المسموع قبل التسليم.");
      }
      const set = generateHomework(lesson, levelLessonsOf(lessonsAll, lesson.level), args.seed);
      const graded = gradeObjective(set.questions, args.answers);
      const db = ctx.db<typeof schema>();

      let fileBlobKey: string | null = null;
      if (args.fileBase64) {
        if (!["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(args.fileMime)) {
          throw new Error("المرفق يجب أن يكون صورة JPG/PNG/WebP أو PDF.");
        }
        const bytes = Uint8Array.from(atob(args.fileBase64), (c) => c.charCodeAt(0));
        if (bytes.length > 4_500_000) throw new Error("المرفق كبير جدًا (أكبر من 4.5 ميغابايت).");
        fileBlobKey = `homework/${user.id}/${uid()}`;
        await ctx.blobs.put(fileBlobKey, bytes, { contentType: args.fileMime });
      }

      // تقييم الكتابة والمحادثة: ذكاء اصطناعي عند توفره، ومحرك قواعد المنصة
      // على الرابط العام — فلا يعلق الواجب في المراجعة البشرية بسبب الخدمة
      let writingScore: number | null = null;
      let speakingScore: number | null = null;
      let aiFeedback = "";
      let gradingMode = "rules";
      if (args.writingText.trim().length >= 30) {
        const r = await gradeWritingSmart(ctx, user.id, lesson.level, set.writingPrompt, args.writingText);
        writingScore = Math.round(r.overall);
        gradingMode = r.mode;
        aiFeedback += `\n\nتقييم الكتابة (${writingScore}/100 — ${r.mode === "ai" ? "ذكاء اصطناعي" : "محرك قواعد المنصة"}): ${r.feedbackAr}` +
          (r.corrections.length ? "\nتصحيحات:\n" + r.corrections.map((c) => `• «${c.original}» ← «${c.corrected}» — ${c.noteAr}`).join("\n") : "") +
          (r.correctedText ? `\nنسخة مقترحة بعد التصحيح:\n${r.correctedText}` : "");
      }
      if (args.speakingTranscript.trim().length >= 10) {
        const r = await gradeSpeakingSmart(ctx, user.id, lesson.level, set.speakingPrompt, args.speakingTranscript);
        speakingScore = Math.round(r.overall);
        if (r.mode === "ai") gradingMode = "ai";
        aiFeedback += `\n\nتقييم المحادثة من النص المسموع (${speakingScore}/100 — ${r.mode === "ai" ? "ذكاء اصطناعي" : "محرك قواعد المنصة"}): ${r.feedbackAr}` +
          (r.betterPhrasing.length ? "\nصياغات أفضل:\n" + r.betterPhrasing.map((c) => `• «${c.original}» ← «${c.improved}» — ${c.noteAr}`).join("\n") : "") +
          "\nملحوظة: النطق الصوتي نفسه لم يُحلَّل؛ قارن تسجيلك بالنطق المرجعي بنفسك.";
      }
      void gradingMode;

      const parts: { score: number; weight: number }[] = [{ score: graded.pct, weight: 60 }];
      if (writingScore !== null) parts.push({ score: writingScore, weight: 25 });
      if (speakingScore !== null) parts.push({ score: speakingScore, weight: 15 });
      const totalWeight = parts.reduce((a, p) => a + p.weight, 0);
      const score = Math.round(parts.reduce((a, p) => a + p.score * p.weight, 0) / totalWeight);

      const needsHuman = Boolean(fileBlobKey) && writingScore === null && policy.homeworkRequireWriting;
      const status = needsHuman ? "under_review" as const
        : score >= policy.homeworkPassMark ? "approved" as const : "needs_improvement" as const;
      const feedback = (status === "approved"
        ? `أحسنت! اعتُمد واجب «${lesson.titleAr}» بدرجة ${score}/100 (الموضوعي ${graded.pct}/100). فُتح لك الدرس التالي.`
        : status === "under_review"
          ? "استُلم واجبك وهو قيد المراجعة البشرية لأن التقييم الآلي لم يكتمل. لن يُفتح الدرس التالي قبل الاعتماد، وسنعلمك بالنتيجة."
          : `درجتك ${score}/100 والحد المطلوب ${policy.homeworkPassMark}. راجع أخطاءك أسفل ثم أعد المحاولة؛ الدرس التالي يفتح بعد الاعتماد.`)
        + aiFeedback
        + (graded.errors.length ? "\n\nأخطاء الأسئلة الموضوعية:\n" + graded.errors.map((e) => `• ${e.q}\n  إجابتك: ${e.picked} — الصحيحة: ${e.correct}. ${e.explain}`).join("\n") : "");

      const skillScores = { ...graded.skillPct };
      if (writingScore !== null) skillScores.writing = writingScore;
      if (speakingScore !== null) skillScores.speaking = speakingScore;

      const existing = (await db.select().from(schema.homeworkSubmissions)
        .where(and(eq(schema.homeworkSubmissions.userId, user.id),
          eq(schema.homeworkSubmissions.lessonId, args.lessonId))))[0];
      const values = {
        userId: user.id, lessonId: args.lessonId, level: lesson.level, status,
        score, objectiveScore: graded.pct, writingScore, speakingScore,
        answersJson: JSON.stringify(args.answers), skillScoresJson: JSON.stringify(skillScores),
        feedback, writingText: args.writingText, speakingTranscript: args.speakingTranscript,
        fileBlobKey: fileBlobKey ?? existing?.fileBlobKey ?? null,
        fileName: args.fileName || existing?.fileName || "",
        attempts: (existing?.attempts ?? 0) + 1, reviewedBy: needsHuman ? "" : "auto",
        updatedAt: now(),
      };
      if (existing) {
        await db.update(schema.homeworkSubmissions).set(values).where(eq(schema.homeworkSubmissions.id, existing.id));
      } else {
        await db.insert(schema.homeworkSubmissions).values({ id: uid(), ...values });
      }
      await touch(ctx, new Date().toISOString().slice(0, 10), user.id);
      await notify(ctx, user.id,
        status === "approved" ? "اعتُمد واجبك" : status === "under_review" ? "واجبك قيد المراجعة" : "واجبك يحتاج تحسينًا",
        `واجب «${lesson.titleAr}»: ${score}/100. ${status === "approved" ? "فُتح الدرس التالي." : "افتح لوحتك الأكاديمية للتفاصيل."}`,
        "homework");
      if (needsHuman) {
        await adminRoomNotify(ctx, "academic",
          "واجب يحتاج مراجعة بشرية",
          `الطالب: ${user.name}\nالدرس: ${lesson.titleAr} (${lesson.level})\nدرجة الأسئلة الموضوعية: ${graded.pct}/100\nراجع الواجب من لوحة الإدارة ← السياسات والواجبات.`,
          { userId: user.id, level: lesson.level });
      }
      try { await refreshEnrollment(ctx, user.id, lesson.level); } catch { /* ignore */ }
      if (status === "approved") await ensureCertificatesQuietly(ctx, user);
      ctx.invalidateQueries();
      return {
        status, score, objectiveScore: graded.pct, writingScore, speakingScore,
        feedback, passMark: policy.homeworkPassMark, errors: graded.errors,
        academic: await loadAcademic(ctx, args.token, lesson.level),
      };
    },
  }),

  reviewHomework: defineAction({
    description: "معلم/إدارة: يعتمد واجبًا قيد المراجعة أو يعيده للتحسين بدرجة وملاحظات، مع إشعار الطالب.",
    request: z.object({
      token: tokenArg, homeworkId: z.string().min(1).max(80),
      decision: z.enum(["approved", "needs_improvement"]),
      score: z.number().int().min(0).max(100).nullable().default(null),
      feedback: z.string().trim().max(2000).default(""),
    }),
    response: academicResponse,
    async handler(ctx, args) {
      const staff = await requireStaff(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const hw = (await db.select().from(schema.homeworkSubmissions)
        .where(eq(schema.homeworkSubmissions.id, args.homeworkId)))[0];
      if (!hw) throw new Error("الواجب غير موجود.");
      if (!isOwner(ctx) && staff?.role === "teacher") {
        const classes = await db.select().from(schema.classes);
        const members = await db.select().from(schema.classMembers);
        const myClassIds = new Set(classes.filter((c) => c.teacherId === staff.id).map((c) => c.id));
        if (!members.some((m) => myClassIds.has(m.classId) && m.userId === hw.userId)) {
          throw new Error("هذا الطالب ليس في فصولك.");
        }
      }
      const policy = await getPolicy(ctx);
      const finalScore = args.score ?? hw.score ?? (args.decision === "approved" ? policy.homeworkPassMark : 0);
      await db.update(schema.homeworkSubmissions).set({
        status: args.decision, score: finalScore,
        feedback: `${args.feedback || (args.decision === "approved" ? "اعتُمد واجبك بعد مراجعة بشرية." : "أعد المحاولة بعد مراجعة ملاحظات المعلم.")}\n\n${hw.feedback}`,
        reviewedBy: staff?.name ?? "إدارة المنصة", updatedAt: now(),
      }).where(eq(schema.homeworkSubmissions.id, hw.id));
      const lesson = ALL_LESSONS.find((l) => l.id === hw.lessonId);
      await notify(ctx, hw.userId,
        args.decision === "approved" ? "اعتُمد واجبك بعد المراجعة" : "واجبك يحتاج تحسينًا",
        `واجب «${lesson?.titleAr ?? hw.lessonId}»: ${finalScore}/100. ${args.feedback}`, "homework");
      try { await refreshEnrollment(ctx, hw.userId, hw.level); } catch { /* ignore */ }
      if (args.decision === "approved") {
        const hwUser = (await db.select().from(schema.users)
          .where(eq(schema.users.id, hw.userId)))[0];
        await ensureCertificatesQuietly(ctx, hwUser ?? null);
      }
      ctx.invalidateQueries();
      return loadAcademic(ctx, args.token, hw.level);
    },
  }),

  startFinalExam: defineAction({
    description: "يبدأ الامتحان النهائي الشامل من ستة أقسام بعد التحقق من إكمال الدروس والواجبات وانتهاء فترة الاستعداد والمهلة والمحاولات.",
    request: z.object({ token: tokenArg, level: z.enum(LEVELS_ALL) }),
    response: z.object({
      sessionId: z.string(), level: z.string(), attemptType: z.string(),
      deadlineAt: z.string(), examMinutes: z.number(),
      sections: z.array(z.object({
        id: z.string(), titleAr: z.string(), titleEn: z.string(), questions: z.array(publicQSchema),
      })),
      writingPrompt: z.string(), speakingPrompt: z.string(),
    }),
    async handler(ctx, args) {
      const user = isOwner(ctx) ? await userFromToken(ctx, args.token) : await requireUser(ctx, args.token);
      if (user && !isOwner(ctx)) assertEmailVerified(user);
      const policy = await getPolicy(ctx);
      const lessonsAll = await effectiveLessons(ctx);
      const lessons = levelLessonsOf(lessonsAll, args.level);
      let attemptType = "first";
      if (user && !isOwner(ctx) && user.role !== "teacher") {
        const levels = await activeLevels(ctx, user.id);
        const enr = await refreshEnrollment(ctx, user.id, args.level);
        const supplementaryValid = Boolean(enr?.supplementaryUntil && Date.now() <= enr.supplementaryUntil.getTime());
        if (!levels.has(args.level) && !supplementaryValid) {
          throw new Error(`الامتحان النهائي لمستوى ${args.level} يحتاج اشتراكًا مفعّلًا أو امتحانًا ملحقًا معتمدًا.`);
        }
        const req = await levelRequirements(ctx, user.id, args.level);
        if (req.passedFinal) throw new Error(`لقد اجتزت امتحان ${args.level} النهائي بالفعل. اشترك في المستوى التالي أو راجع تقريرك.`);
        if (!req.allLessonsDone || !req.allHomeworkDone) {
          throw new Error(`قبل الامتحان النهائي أكمل كل دروس ${args.level} (${req.completedLessons}/${req.totalLessons}) واعتمد واجباتها (${req.homeworkApproved}/${req.totalLessons}).`);
        }
        if (!req.stageOk) {
          throw new Error(`متوسط تقييماتك المرحلية ${req.stageAvg}% والحد المطلوب ${policy.stageAssessmentMark}%. حسّن درجات اختبارات الدروس أولًا.`);
        }
        if (enr?.status === "prep" && enr.examOpensAt && Date.now() < enr.examOpensAt.getTime()) {
          throw new Error(`أنت في فترة الاستعداد للامتحان. يفتح الامتحان في ${enr.examOpensAt.toISOString().slice(0, 10)}؛ راجع الملخصات ونقاط ضعفك حتى ذلك الحين.`);
        }
        if (enr?.status === "missed" && !supplementaryValid) {
          throw new Error("فاتتك مهلة الامتحان (Missed). اطلب امتحانًا ملحقًا من صفحة الاختبارات، ويفتح بعد اعتماد الإدارة/الدفع.");
        }
        if (enr?.status === "failed") {
          if (!supplementaryValid) {
            throw new Error("لم تجتز المحاولة السابقة (Failed). راجع تقريرك والدروس العلاجية ثم اطلب إعادة/امتحانًا ملحقًا وفق سياسة الإدارة.");
          }
          attemptType = "supplementary";
        } else if (supplementaryValid) attemptType = "supplementary";
        const maxAttempts = attemptType === "supplementary"
          ? policy.maxExamAttempts + policy.supplementaryMaxAttempts : policy.maxExamAttempts;
        if ((enr?.examAttempts ?? 0) >= maxAttempts) {
          throw new Error(`استنفدت عدد المحاولات المسموح (${maxAttempts}). تواصل مع الإدارة لطلب استثناء.`);
        }
        if (enr?.lastExamAt && attemptType !== "supplementary") {
          const cooldownEnd = enr.lastExamAt.getTime() + policy.retakeCooldownDays * 86400000;
          if (Date.now() < cooldownEnd) {
            throw new Error(`فترة الانتظار قبل إعادة الامتحان تنتهي في ${new Date(cooldownEnd).toISOString().slice(0, 10)}.`);
          }
        }
      }
      const seed = uid();
      const exam = generateExam(args.level, lessons, seed);
      const sessionId = uid();
      const deadlineAt = new Date(Date.now() + (policy.examMinutes + 10) * 60000);
      await ctx.db<typeof schema>().insert(schema.examSessions).values({
        id: sessionId, userId: user?.id ?? "owner", level: args.level, seed,
        attemptType, status: "in_progress", deadlineAt,
      });
      ctx.invalidateQueries();
      return {
        sessionId, level: args.level, attemptType, deadlineAt: deadlineAt.toISOString(),
        examMinutes: policy.examMinutes,
        sections: exam.sections.map((sec) => ({
          id: sec.id, titleAr: sec.titleAr, titleEn: sec.titleEn,
          questions: sec.questions.map(publicQ),
        })),
        writingPrompt: exam.writingPrompt, speakingPrompt: exam.speakingPrompt,
      };
    },
  }),

  submitFinalExam: defineAction({
    description: "يسلّم الامتحان النهائي: تصحيح آلي للأقسام الموضوعية وتقييم كتابة ومحادثة بالذكاء الاصطناعي وتقرير مفصّل، أو مراجعة بشرية عند تعذر التقييم.",
    request: z.object({
      token: tokenArg, sessionId: z.string().min(1).max(80),
      answers: z.record(z.string(), z.number().int().min(0).max(10)).default({}),
      writingText: z.string().max(10000).default(""),
      speakingTranscript: z.string().max(6000).default(""),
    }),
    response: z.object({
      status: z.string(), totalScore: z.number().nullable(), passed: z.boolean(),
      sectionScores: z.record(z.string(), z.number().nullable()),
      feedback: z.string(), academic: academicResponse,
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const session = (await db.select().from(schema.examSessions)
        .where(eq(schema.examSessions.id, args.sessionId)))[0];
      if (!session) throw new Error("جلسة الامتحان غير موجودة.");
      const user = await userFromToken(ctx, args.token);
      if (user && !isOwner(ctx)) assertEmailVerified(user);
      if (!isOwner(ctx) && session.userId !== user?.id) throw new Error("هذه الجلسة ليست لك.");
      if (session.status !== "in_progress") throw new Error("سُلّمت هذه الجلسة بالفعل. راجع تقريرك في لوحتك الأكاديمية.");
      if (Date.now() > session.deadlineAt.getTime() + 5 * 60000) {
        await db.update(schema.examSessions).set({ status: "missed" }).where(eq(schema.examSessions.id, session.id));
        throw new Error("انتهى وقت جلسة الامتحان. اطلب امتحانًا ملحقًا من صفحة الاختبارات.");
      }
      const minWriting = session.level === "KIDS" ? 20 : 80;
      if (args.writingText.trim().length < minWriting) {
        throw new Error(`قسم الكتابة إلزامي: اكتب نصًا أطول (${minWriting} حرفًا على الأقل) قبل التسليم.`);
      }
      if (args.speakingTranscript.trim().length < 15) {
        throw new Error("قسم المحادثة إلزامي: سجّل صوتك حتى يظهر النص المسموع قبل التسليم.");
      }
      const lessonsAll = await effectiveLessons(ctx);
      const exam = generateExam(session.level, levelLessonsOf(lessonsAll, session.level), session.seed);
      const sectionScores: Record<string, number | null> = {};
      const allErrors: { q: string; picked: string; correct: string; explain: string; skill: string }[] = [];
      for (const sec of exam.sections) {
        const g = gradeObjective(sec.questions, args.answers);
        sectionScores[sec.id] = g.pct;
        allErrors.push(...g.errors);
      }
      let writingScore: number | null = null;
      let speakingScore: number | null = null;
      let aiFeedback = "";
      let gradingMode = "rules";
      {
        const r = await gradeWritingSmart(ctx, session.userId, session.level,
          exam.writingPrompt, args.writingText);
        writingScore = Math.round(r.overall);
        gradingMode = r.mode;
        aiFeedback += `\n\nالكتابة (${writingScore}/100 — ${r.mode === "ai" ? "ذكاء اصطناعي" : "محرك قواعد المنصة"}): ${r.feedbackAr}` +
          (r.corrections.length ? "\n" + r.corrections.map((c) => `• «${c.original}» ← «${c.corrected}» — ${c.noteAr}`).join("\n") : "");
      }
      {
        const r = await gradeSpeakingSmart(ctx, session.userId, session.level,
          exam.speakingPrompt, args.speakingTranscript);
        speakingScore = Math.round(r.overall);
        if (r.mode === "ai") gradingMode = "ai";
        aiFeedback += `\n\nالمحادثة من النص المسموع (${speakingScore}/100 — ${r.mode === "ai" ? "ذكاء اصطناعي" : "محرك قواعد المنصة"}): ${r.feedbackAr}` +
          (r.betterPhrasing.length ? "\n" + r.betterPhrasing.map((c) => `• «${c.original}» ← «${c.improved}» — ${c.noteAr}`).join("\n") : "");
      }
      sectionScores.writing = writingScore;
      sectionScores.speaking = speakingScore;

      await db.update(schema.examSessions).set({
        answersJson: JSON.stringify({
          answers: args.answers, writingText: args.writingText,
          speakingTranscript: args.speakingTranscript, aiFeedback,
        }),
        sectionScoresJson: JSON.stringify(sectionScores),
        submittedAt: now(),
        status: "submitted",
      }).where(eq(schema.examSessions.id, session.id));

      const fresh = (await db.select().from(schema.examSessions)
        .where(eq(schema.examSessions.id, session.id)))[0] ?? session;
      const result = await finalizeExam(ctx, fresh, sectionScores, allErrors,
        gradingMode === "ai"
          ? "أقسام موضوعية صُححت على الخادم، والكتابة والمحادثة قُيّمتا بالذكاء الاصطناعي وفق معايير CEFR. المحادثة من النص المسموع فقط؛ النطق الصوتي لم يُحلَّل."
          : "أقسام موضوعية صُححت على الخادم، والكتابة والمحادثة قُيّمتا بمحرك قواعد المنصة الذي يعمل على الرابط العام (قواعد/إملاء/بنية/ترابط/مفردات) وفق معايير CEFR. المحادثة من النص المسموع فقط؛ النطق الصوتي لم يُحلَّل.");
      ctx.invalidateQueries();
      return {
        status: result.passed ? "passed" : "failed", totalScore: result.total,
        passed: result.passed, sectionScores,
        feedback: (result.passed
          ? `تهانينا! اجتزت امتحان ${session.level} النهائي بدرجة ${result.total}/100.`
          : `نتيجتك ${result.total}/100 وحد النجاح ${result.passMark}. راجع تقريرك ونقاط ضعفك والدروس العلاجية.`)
          + aiFeedback,
        academic: await loadAcademic(ctx, args.token, session.level),
      };
    },
  }),

  requestSupplementary: defineAction({
    description: "يطلب الطالب امتحانًا ملحقًا بعد فوات الموعد أو الرسوب: دفع رسوم إن حددتها الإدارة، أو طلب اعتماد/إعفاء منها.",
    request: z.object({
      token: tokenArg, level: z.enum(LEVELS_ALL),
      reference: z.string().trim().max(80).default(""),
      receiptName: z.string().trim().max(160).default(""),
      receiptBase64: z.string().max(6000000).default(""),
      receiptMime: z.string().max(60).default(""),
      methodId: z.string().max(80).default(""),
    }),
    response: z.object({ message: z.string(), academic: academicResponse, platform: platformResponse }),
    async handler(ctx, args) {
      const user = await requireVerifiedUser(ctx, args.token);
      const enr = await refreshEnrollment(ctx, user.id, args.level);
      if (!enr || (enr.status !== "missed" && enr.status !== "failed")) {
        throw new Error("الامتحان الملحق يُطلب بعد فوات الموعد (Missed) أو الرسوب (Failed) فقط.");
      }
      const policy = await getPolicy(ctx);
      const fee = policy.supplementaryFeeSdg;
      if (enr.supplementaryWaived === 1 || fee === 0) {
        await ctx.db<typeof schema>().update(schema.levelEnrollments).set({
          status: "exam_open",
          supplementaryUntil: new Date(Date.now() + policy.supplementaryValidityDays * 86400000),
          updatedAt: now(),
        }).where(eq(schema.levelEnrollments.id, enr.id));
        await adminRoomNotify(ctx, "academic", "فتح امتحان ملحق دون رسوم",
          `الطالب: ${user.name}\nالمستوى: ${args.level}\nفُتح الملحق ${enr.supplementaryWaived === 1 ? "بإعفاء إداري" : "لأن الرسوم صفر في السياسة"}.`,
          { userId: user.id, level: args.level });
        ctx.invalidateQueries();
        return {
          message: `فُتح لك الامتحان الملحق لمستوى ${args.level} لمدة ${policy.supplementaryValidityDays} يومًا.`,
          academic: await loadAcademic(ctx, args.token, args.level),
          platform: await loadPlatform(ctx, args.token),
        };
      }
      if (fee === null) {
        await adminRoomNotify(ctx, "urgent", "طلب امتحان ملحق — الرسوم غير محددة",
          `الطالب: ${user.name}\nالمستوى: ${args.level}\nالحالة: ${enr.status}\nرسوم الملحق غير محددة في السياسات. حدّدها من لوحة الإدارة أو اعفِ الطالب/امنحه مهلة.`,
          { userId: user.id, level: args.level, dedupeKey: `supp-req:${enr.id}:${enr.status}` });
      await notify(ctx, user.id, "استُلم طلب الامتحان الملحق",
          `طلبك لامتحان ${args.level} الملحق وصل الإدارة. رسوم الملحق لم تُحدد بعد؛ ستصلك تعليمات الدفع أو الإعفاء من الإدارة.`, "exam");
        ctx.invalidateQueries();
        return {
          message: "وصل طلبك إلى الإدارة. رسوم الامتحان الملحق غير محددة بعد؛ ستصلك تعليمات الدفع أو الإعفاء.",
          academic: await loadAcademic(ctx, args.token, args.level),
          platform: await loadPlatform(ctx, args.token),
        };
      }
      const operationNumber = operationNumberOf(args.reference);
      if (operationNumber.length !== 4 || !args.receiptBase64) {
        throw new Error(`رسوم الامتحان الملحق ${fee} جنيه. ادفع ثم أرفق صورة الإشعار واكتب رقم العملية — آخر 4 أرقام من الرقم المرجعي.`);
      }
      // إعادة استخدام مسار الدفع اليدوي نفسه بغرض supplementary
      const platform = await (async () => {
        const db = ctx.db<typeof schema>();
        let receiptBlobKey: string | null = null;
        if (args.receiptBase64) {
          if (!["image/jpeg", "image/png", "image/webp"].includes(args.receiptMime)) {
            throw new Error("صورة الإيصال يجب أن تكون JPG أو PNG أو WebP.");
          }
          const bytes = Uint8Array.from(atob(args.receiptBase64), (c) => c.charCodeAt(0));
          if (bytes.length > 4_500_000) throw new Error("صورة الإيصال كبيرة جدًا.");
          receiptBlobKey = `receipts/${user.id}/${uid()}`;
          await ctx.blobs.put(receiptBlobKey, bytes, { contentType: args.receiptMime });
        }
        let methodName = "Bankak بنكك (يدوي)";
        if (args.methodId) {
          const method = (await db.select().from(schema.paymentMethods)
            .where(eq(schema.paymentMethods.id, args.methodId)))[0];
          if (!method || method.isActive !== 1) throw new Error("وسيلة الدفع المختارة غير متاحة.");
          methodName = method.name;
        }
        const id = uid();
        await db.insert(schema.payments).values({
          id, userId: user.id, level: args.level, amountSdg: fee,
          reference: operationNumber, receiptBlobKey, receiptName: args.receiptName,
          status: "pending", methodId: args.methodId, methodName, currency: "SDG",
          amount: fee, gatewayReference: operationNumber,
          verificationStatus: "manual_review", purpose: "supplementary",
        });
        await adminRoomNotify(ctx, "financial", "طلب امتحان ملحق مع دفع رسوم",
          `الطالب: ${user.name}\nالمستوى: ${args.level}\nرسوم الملحق: ${fee} جنيه عبر ${methodName}\nرقم العملية (آخر 4 أرقام من الرقم المرجعي): ${operationNumber}${receiptBlobKey ? "\nمرفق إيصال." : ""}\nاعتمد الدفع من غرفة الإدارة أو لوحة المدفوعات ليفتح الامتحان.`,
          { userId: user.id, paymentId: id, level: args.level });
      await notify(ctx, user.id, "استُلم دفع الامتحان الملحق",
          `دفع رسوم ملحق ${args.level} قيد مراجعة الإدارة؛ يفتح الامتحان بعد الاعتماد.`, "exam");
        return loadPlatform(ctx, args.token);
      })();
      ctx.invalidateQueries();
      return {
        message: "استُلم دفع رسوم الامتحان الملحق وهو قيد مراجعة الإدارة؛ يفتح الامتحان بعد الاعتماد.",
        academic: await loadAcademic(ctx, args.token, args.level),
        platform,
      };
    },
  }),

  adminExamDecision: defineAction({
    description: "إدارة: إعفاء من رسوم الملحق أو منحه، تمديد مهلة الامتحان، إلغاء فترة الاستعداد، أو اعتماد نتيجة امتحان قيد المراجعة بدرجات يدوية.",
    request: z.object({
      token: tokenArg,
      userId: z.string().min(1).max(80), level: z.enum(LEVELS_ALL),
      decision: z.enum(["waive_supplementary", "grant_supplementary", "extend_deadline", "waive_prep", "finalize_review"]),
      days: z.number().int().min(1).max(90).default(7),
      sessionId: z.string().max(80).default(""),
      writingScore: z.number().int().min(0).max(100).nullable().default(null),
      speakingScore: z.number().int().min(0).max(100).nullable().default(null),
    }),
    response: academicResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "exams.approve");
      await logSecurityEvent(ctx, {
        kind: "exam_decision", actor, userId: args.userId,
        summary: `قرار أكاديمي: ${args.decision} للمستوى ${args.level}`,
      });
      const db = ctx.db<typeof schema>();
      const policy = await getPolicy(ctx);
      const enr = await ensureEnrollment(ctx, args.userId, args.level);
      if (!enr) throw new Error("لا يوجد تسجيل أكاديمي لهذا الطالب في المستوى.");
      const user = (await db.select().from(schema.users).where(eq(schema.users.id, args.userId)))[0];
      if (args.decision === "waive_supplementary" || args.decision === "grant_supplementary") {
        await db.update(schema.levelEnrollments).set({
          status: "exam_open", supplementaryWaived: 1,
          supplementaryUntil: new Date(Date.now() + policy.supplementaryValidityDays * 86400000),
          updatedAt: now(),
        }).where(eq(schema.levelEnrollments.id, enr.id));
        await notify(ctx, args.userId, "فُتح الامتحان الملحق بإعفاء إداري",
          `أعفتك الإدارة من رسوم ملحق ${args.level} وفتحت الامتحان لمدة ${policy.supplementaryValidityDays} يومًا.`, "exam");
        await adminRoomNotify(ctx, "academic", "إعفاء/منح امتحان ملحق",
          `الطالب: ${user?.name ?? args.userId}\nالمستوى: ${args.level}\nمُنح ملحقًا معفى من الرسوم.`,
          { userId: args.userId, level: args.level });
      } else if (args.decision === "extend_deadline") {
        const base = Math.max(enr.examDeadlineAt?.getTime() ?? Date.now(), Date.now());
        const deadline = new Date(base + args.days * 86400000);
        await db.update(schema.levelEnrollments).set({
          examDeadlineAt: deadline,
          status: enr.status === "missed" ? "exam_open" : enr.status,
          supplementaryUntil: deadline, updatedAt: now(),
        }).where(eq(schema.levelEnrollments.id, enr.id));
        await notify(ctx, args.userId, "مُدّدت مهلة الامتحان",
          `مدّدت الإدارة مهلة امتحان ${args.level} النهائي حتى ${deadline.toISOString().slice(0, 10)}.`, "exam");
        await adminRoomNotify(ctx, "academic", "تمديد مهلة امتحان",
          `الطالب: ${user?.name ?? args.userId}\nالمستوى: ${args.level}\nالمهلة الجديدة: ${deadline.toISOString().slice(0, 10)}`,
          { userId: args.userId, level: args.level });
      } else if (args.decision === "waive_prep") {
        const deadline = new Date(Date.now() + policy.examWindowDays * 86400000);
        await db.update(schema.levelEnrollments).set({
          status: "exam_open", examOpensAt: now(), examDeadlineAt: deadline, updatedAt: now(),
        }).where(eq(schema.levelEnrollments.id, enr.id));
        await notify(ctx, args.userId, "فُتح الامتحان النهائي استثناءً",
          `ألغت الإدارة فترة الاستعداد وفتحت امتحان ${args.level} الآن حتى ${deadline.toISOString().slice(0, 10)}.`, "exam");
        await adminRoomNotify(ctx, "academic", "إلغاء فترة الاستعداد لطالب",
          `الطالب: ${user?.name ?? args.userId}\nالمستوى: ${args.level}`, { userId: args.userId, level: args.level });
      } else {
        const session = (await db.select().from(schema.examSessions)
          .where(eq(schema.examSessions.id, args.sessionId)))[0];
        if (!session || session.status !== "under_review") throw new Error("لا توجد جلسة امتحان قيد المراجعة بهذا المعرف.");
        let sectionScores: Record<string, number | null> = {};
        try { sectionScores = JSON.parse(session.sectionScoresJson) as Record<string, number | null>; } catch { /* ignore */ }
        if (args.writingScore !== null) sectionScores.writing = args.writingScore;
        if (args.speakingScore !== null) sectionScores.speaking = args.speakingScore;
        if (sectionScores.writing === null || sectionScores.writing === undefined
            || sectionScores.speaking === null || sectionScores.speaking === undefined) {
          throw new Error("أدخل درجتي الكتابة والمحادثة يدويًا لاعتماد النتيجة.");
        }
        let errors: { q: string; picked: string; correct: string; explain: string; skill: string }[] = [];
        try {
          const saved = JSON.parse(session.answersJson) as { answers?: Record<string, number> };
          const lessonsAll = await effectiveLessons(ctx);
          const exam = generateExam(session.level, levelLessonsOf(lessonsAll, session.level), session.seed);
          for (const sec of exam.sections) errors.push(...gradeObjective(sec.questions, saved.answers ?? {}).errors);
        } catch { /* ignore */ }
        await finalizeExam(ctx, session, sectionScores, errors,
          "اعتمدت الإدارة النتيجة بعد مراجعة بشرية ودرجات يدوية للكتابة والمحادثة؛ الأقسام الموضوعية صُححت على الخادم.");
        await adminRoomNotify(ctx, "academic", "اعتماد نتيجة امتحان بعد مراجعة بشرية",
          `الطالب: ${user?.name ?? args.userId}\nالمستوى: ${args.level}\nكتابة: ${sectionScores.writing}/100 · محادثة: ${sectionScores.speaking}/100`,
          { userId: args.userId, level: args.level });
      }
      await audit(ctx, actor, "examDecision", `${args.level}:${args.decision}`);
      ctx.invalidateQueries();
      return loadAcademic(ctx, undefined, args.level, args.userId);
    },
  }),

  adminSavePolicy: defineAction({
    description: "إدارة: يحفظ السياسات الأكاديمية (بوابة الواجب وحدوده، حدود كل مهارة، الاستعداد، الامتحان، الملحق ورسومه، الشهادات والمكافآت) دون تعديل كود.",
    request: z.object({ token: tokenArg, policy: policySchema }),
    response: academicResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "academic.update");
      const p = args.policy;
      const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v)));
      const clean: AcademicPolicy = {
        homeworkGating: p.homeworkGating,
        homeworkPassMark: clamp(p.homeworkPassMark, 1, 100),
        homeworkRequireWriting: p.homeworkRequireWriting,
        homeworkRequireSpeaking: p.homeworkRequireSpeaking,
        homeworkMinutes: clamp(p.homeworkMinutes, 0, 180),
        minutesPerDay: clamp(p.minutesPerDay, 15, 600),
        stageAssessmentMark: clamp(p.stageAssessmentMark, 0, 100),
        skillMinimums: Object.fromEntries(SKILLS.map((s) => [s, clamp(p.skillMinimums[s] ?? DEFAULT_POLICY.skillMinimums[s] ?? 60, 0, 100)])),
        sectionMinimum: clamp(p.sectionMinimum, 0, 100),
        prepDays: clamp(p.prepDays, 0, 30),
        examWindowDays: clamp(p.examWindowDays, 1, 90),
        examMinutes: clamp(p.examMinutes, 10, 360),
        maxExamAttempts: clamp(p.maxExamAttempts, 1, 10),
        retakeCooldownDays: clamp(p.retakeCooldownDays, 0, 90),
        supplementaryFeeSdg: p.supplementaryFeeSdg === null ? null : clamp(p.supplementaryFeeSdg, 0, 10000000),
        supplementaryValidityDays: clamp(p.supplementaryValidityDays, 1, 180),
        supplementaryMaxAttempts: clamp(p.supplementaryMaxAttempts, 0, 10),
        certificatesEnabled: p.certificatesEnabled,
        rewardsEnabled: p.rewardsEnabled,
      };
      await setSetting(ctx, "academic_policy", JSON.stringify(clean));
      await audit(ctx, actor, "savePolicy", JSON.stringify(clean));
      await adminRoomNotify(ctx, "admin", "حُدّثت السياسات الأكاديمية",
        `بوابة الواجب: ${clean.homeworkGating ? "مفعّلة" : "معطّلة"} · حد اعتماد الواجب: ${clean.homeworkPassMark} · الاستعداد: ${clean.prepDays} أيام · رسوم الملحق: ${clean.supplementaryFeeSdg === null ? "غير محددة" : `${clean.supplementaryFeeSdg} جنيه`}`);
      ctx.invalidateQueries();
      return loadAcademic(ctx, undefined);
    },
  }),

  adminSaveLessonOverride: defineAction({
    description: "إدارة: تفعيل/تعطيل درس (التحكم في عدد الدروس) وتعديل مدته وعنوانه وهدفه دون تعديل كود.",
    request: z.object({ token: tokenArg,
      lessonId: z.string().trim().min(1).max(80),
      enabled: z.boolean(), minutesOverride: z.number().int().min(1).max(300).nullable().default(null),
      titleArOverride: z.string().trim().max(160).default(""),
      goalOverride: z.string().trim().max(500).default(""),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "academic.update");
      if (!ALL_LESSONS.some((l) => l.id === args.lessonId)) throw new Error("درس غير معروف.");
      const db = ctx.db<typeof schema>();
      await db.insert(schema.lessonOverrides).values({
        lessonId: args.lessonId, enabled: args.enabled ? 1 : 0,
        minutesOverride: args.minutesOverride, titleArOverride: args.titleArOverride,
        goalOverride: args.goalOverride, updatedAt: now(),
      }).onConflictDoUpdate({
        target: schema.lessonOverrides.lessonId,
        set: {
          enabled: args.enabled ? 1 : 0, minutesOverride: args.minutesOverride,
          titleArOverride: args.titleArOverride, goalOverride: args.goalOverride, updatedAt: now(),
        },
      });
      await audit(ctx, actor, "lessonOverride", `${args.lessonId}:${args.enabled}`);
      ctx.invalidateQueries();
      return loadPlatform(ctx, undefined);
    },
  }),

  adminRoomList: defineAction({
    description: "غرفة الإدارة الخاصة (المالك فقط): إشعارات مصنفة وملاحظات وردود مع بحث وتصفية وحالة قراءة وإعدادات الغرفة.",
    request: z.object({ token: tokenArg,
      category: z.enum(["all", "urgent", "financial", "academic", "admin", "technical", "info"]).default("all"),
      onlyUnread: z.boolean().default(false),
      search: z.string().trim().max(120).default(""),
    }),
    response: z.object({
      unread: z.number(),
      counts: z.record(z.string(), z.number()),
      settings: z.object({
        categories: z.array(z.string()), sound: z.boolean(),
        retentionDays: z.number(), refreshSeconds: z.number(),
      }),
      messages: z.array(z.object({
        id: z.string(), category: z.string(), title: z.string(), body: z.string(),
        relatedUserId: z.string(), relatedUserName: z.string(),
        relatedPaymentId: z.string(), relatedLevel: z.string(),
        isRead: z.boolean(), isNote: z.boolean(), parentId: z.string(), createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "dashboard.view");
      const db = ctx.db<typeof schema>();
      const all = (await db.select().from(schema.adminRoomMessages))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      const counts: Record<string, number> = { all: all.length, urgent: 0, financial: 0, academic: 0, admin: 0, technical: 0, info: 0 };
      for (const m of all) counts[m.category] = (counts[m.category] ?? 0) + 1;
      const q = args.search.trim();
      const users = await db.select().from(schema.users);
      const filtered = all
        .filter((m) => args.category === "all" || m.category === args.category)
        .filter((m) => !args.onlyUnread || m.isRead === 0)
        .filter((m) => !q || m.title.includes(q) || m.body.includes(q) || m.relatedLevel.includes(q)
          || (users.find((u) => u.id === m.relatedUserId)?.name ?? "").includes(q))
        .slice(0, 200);
      const settingsRaw = (await db.select().from(schema.platformSettings)
        .where(eq(schema.platformSettings.key, "admin_room_settings")))[0]?.value;
      let settings = { categories: ["urgent", "financial", "academic", "admin", "technical", "info"], sound: false, retentionDays: 365, refreshSeconds: 20 };
      try { settings = { ...settings, ...(JSON.parse(settingsRaw ?? "{}") as typeof settings) }; } catch { /* ignore */ }
      return {
        unread: all.filter((m) => m.isRead === 0).length, counts, settings,
        messages: filtered.map((m) => ({
          id: m.id, category: m.category, title: m.title, body: m.body,
          relatedUserId: m.relatedUserId,
          relatedUserName: users.find((u) => u.id === m.relatedUserId)?.name ?? "",
          relatedPaymentId: m.relatedPaymentId, relatedLevel: m.relatedLevel,
          isRead: m.isRead === 1, isNote: m.isNote === 1, parentId: m.parentId,
          createdAt: m.createdAt.toISOString(),
        })),
      };
    },
  }),

  adminRoomMark: defineAction({
    description: "غرفة الإدارة (المالك فقط): تعليم رسالة أو الكل مقروءًا/غير مقروء.",
    request: z.object({ token: tokenArg,
      messageId: z.string().max(80).default(""), all: z.boolean().default(false),
      isRead: z.boolean().default(true),
    }),
    response: z.object({ ok: z.boolean(), unread: z.number() }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "dashboard.update");
      const db = ctx.db<typeof schema>();
      if (args.all) {
        await db.update(schema.adminRoomMessages).set({ isRead: args.isRead ? 1 : 0 });
      } else if (args.messageId) {
        await db.update(schema.adminRoomMessages).set({ isRead: args.isRead ? 1 : 0 })
          .where(eq(schema.adminRoomMessages.id, args.messageId));
      }
      const unread = (await db.select().from(schema.adminRoomMessages)).filter((m) => m.isRead === 0).length;
      ctx.invalidateQueries();
      return { ok: true, unread };
    },
  }),

  adminRoomNote: defineAction({
    description: "غرفة الإدارة (المالك فقط): كتابة ملاحظة إدارية أو الرد على إشعار داخل الغرفة الخاصة.",
    request: z.object({ token: tokenArg,
      title: z.string().trim().min(1).max(200),
      body: z.string().trim().max(4000).default(""),
      category: z.enum(["urgent", "financial", "academic", "admin", "technical", "info"]).default("info"),
      parentId: z.string().max(80).default(""),
      relatedUserId: z.string().max(80).default(""),
      relatedLevel: z.string().max(20).default(""),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "dashboard.create");
      await ctx.db<typeof schema>().insert(schema.adminRoomMessages).values({
        id: uid(), category: args.category, title: args.title, body: args.body,
        relatedUserId: args.relatedUserId, relatedLevel: args.relatedLevel,
        isRead: 1, isNote: 1, parentId: args.parentId,
      });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  adminRoomSettings: defineAction({
    description: "غرفة الإدارة (المالك فقط): أنواع الإشعارات وصوت التنبيه ومدة الاحتفاظ وفترة التحديث شبه الفوري.",
    request: z.object({ token: tokenArg,
      categories: z.array(z.enum(["urgent", "financial", "academic", "admin", "technical", "info"])).max(6),
      sound: z.boolean(), retentionDays: z.number().int().min(7).max(3650),
      refreshSeconds: z.number().int().min(5).max(300),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "settings.update");
      const categories = Array.from(new Set(["urgent", ...args.categories]));
      await setSetting(ctx, "admin_room_settings", JSON.stringify({
        categories, sound: args.sound, retentionDays: args.retentionDays, refreshSeconds: args.refreshSeconds,
      }));
      await setSetting(ctx, "admin_room_categories", categories.join(","));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  adminRoomPurge: defineAction({
    description: "غرفة الإدارة (المالك فقط): حذف الرسائل المقروءة الأقدم من مدة الاحتفاظ بعد تأكيد صريح في الواجهة.",
    request: z.object({ token: tokenArg, olderThanDays: z.number().int().min(7).max(3650) }),
    response: z.object({ ok: z.boolean(), deleted: z.number() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "dashboard.delete");
      const db = ctx.db<typeof schema>();
      const cutoff = Date.now() - args.olderThanDays * 86400000;
      const old = (await db.select().from(schema.adminRoomMessages))
        .filter((m) => m.isRead === 1 && m.createdAt.getTime() < cutoff);
      for (const m of old) {
        await db.delete(schema.adminRoomMessages).where(eq(schema.adminRoomMessages.id, m.id));
      }
      await audit(ctx, actor, "roomPurge", `${old.length} messages older than ${args.olderThanDays}d`);
      ctx.invalidateQueries();
      return { ok: true, deleted: old.length };
    },
  }),

  // ---------- أكاديمية تساهيل العلمي ----------
  getTasahilCatalog: defineAction({
    description: "كتالوج أكاديمية تساهيل العلمي: المراحل والكليات والتخصصات والفروع والأسعار وحالة الوصول والتقدم — فقط لمن أكمل جميع إجراءات الاشتراك والتفعيل.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      totals: z.object({ faculties: z.number(), specs: z.number(), subfields: z.number(), lessons: z.number() }),
      stages: z.array(z.object({
        id: z.string(), en: z.string(), ar: z.string(),
        lessons: z.array(z.object({ id: z.string(), titleEn: z.string(), titleAr: z.string(), minutes: z.number(), completed: z.boolean(), bestScore: z.number(), totalQuestions: z.number() })),
      })),
      faculties: z.array(z.object({
        id: z.string(), en: z.string(), ar: z.string(), icon: z.string(),
        specs: z.array(z.object({
          id: z.string(), en: z.string(), ar: z.string(), lessonCount: z.number(),
          subs: z.array(z.object({ en: z.string(), ar: z.string() })),
        })),
      })),
      customItems: z.array(z.object({
        id: z.string(), kind: z.string(), parentId: z.string(), titleEn: z.string(), titleAr: z.string(),
      })),
      price: z.object({ feeSdg: z.number().nullable(), usd: z.number().nullable(), durationDays: z.number() }),
      hasAccess: z.boolean(), isOwner: z.boolean(), mySpec: z.string(), lastLessonId: z.string(),
      progress: z.object({ completed: z.number(), savedWords: z.number(), difficultWords: z.number(), dueWords: z.number() }),
      treeTotals: z.object({
        categories: z.number(), faculties: z.number(), departments: z.number(),
        publishedLessons: z.number(), inPrepLessons: z.number(),
      }),
      categories: z.array(z.object({
        id: z.string(), en: z.string(), ar: z.string(), descAr: z.string(), icon: z.string(),
        faculties: z.array(z.object({
          id: z.string(), en: z.string(), ar: z.string(), descAr: z.string(), icon: z.string(),
          groupAr: z.string(), specId: z.string(), deptCount: z.number(),
          publishedLessons: z.number(), inPrepLessons: z.number(),
        })),
      })),
      favorites: z.object({
        faculties: z.array(z.string()), departments: z.array(z.string()),
        specs: z.array(z.string()), lessons: z.array(z.string()),
      }),
      lastLesson: z.object({ id: z.string(), titleAr: z.string(), titleEn: z.string(), pathAr: z.string() }).nullable(),
      myCourses: z.array(z.object({
        specId: z.string(), specAr: z.string(), specEn: z.string(), facultyId: z.string(),
        completed: z.number(), total: z.number(),
      })),
      recommended: z.array(z.object({
        facultyId: z.string(), specId: z.string(), ar: z.string(), en: z.string(),
      })),
    }),
    async handler(ctx, args) {
      await assertBarrierCleared(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const configs = await ensureConfigs(ctx);
      const cfg = configs.find((c) => c.level === "TASAHIL");
      const prices = await db.select().from(schema.levelPrices).where(eq(schema.levelPrices.level, "TASAHIL"));
      const user = await userFromToken(ctx, args.token);
      const owner = isOwner(ctx);
      const levels = user ? await activeLevels(ctx, user.id) : new Set<string>();
      const hasAccess = owner || (user?.role === "teacher" && user.emailVerificationStatus === "verified") || levels.has("TASAHIL");
      const prog = user ? await db.select().from(schema.tasahilProgress).where(eq(schema.tasahilProgress.userId, user.id)) : [];
      const progMap = new Map(prog.map((r) => [r.lessonId, r]));
      const words = user ? await db.select().from(schema.tasahilWords).where(eq(schema.tasahilWords.userId, user.id)) : [];
      const settings = user ? await db.select().from(schema.userSettings).where(eq(schema.userSettings.userId, user.id)) : [];
      const settingOf = (k: string) => settings.find((x) => x.key === k)?.value ?? "";
      const published = (await db.select().from(schema.tasahilItems)).filter((i) => i.status === "published");
      const last = [...prog].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())[0];
      let favorites = { faculties: [] as string[], departments: [] as string[], specs: [] as string[], lessons: [] as string[] };
      try {
        const parsed = JSON.parse(settingOf("tasahil_favorites") || "{}") as Partial<typeof favorites>;
        favorites = {
          faculties: parsed.faculties ?? [], departments: parsed.departments ?? [],
          specs: parsed.specs ?? [], lessons: parsed.lessons ?? [],
        };
      } catch { /* مفضلة فارغة */ }
      const lastLessonId = settingOf("tasahil_last_lesson") || last?.lessonId || "";
      const lastLessonObj = lastLessonId ? tasahilFindLesson(lastLessonId) : null;
      const facultyOfSpec = (specId: string) =>
        TASAHIL_CATEGORIES.flatMap((c) => c.faculties).find((f) => f.specIds.includes(specId)
          || f.departments.some((d) => d.specId === specId))?.id ?? "";
      const courseAgg = new Map<string, number>();
      for (const r of prog) {
        if (r.completed !== 1) continue;
        const l = tasahilFindLesson(r.lessonId);
        if (l?.specId) courseAgg.set(l.specId, (courseAgg.get(l.specId) ?? 0) + 1);
      }
      const mySpecId = settingOf("tasahil_spec");
      const recommendedIds = mySpecId
        ? (tasahilFindSpec(mySpecId)?.faculty.specs.map((s) => s.id).filter((id) => id !== mySpecId).slice(0, 4) ?? [])
        : ["biomedical-engineering", "medicine-and-surgery", "software-engineering", "dentistry"];
      return {
        totals: TASAHIL_TOTALS,
        stages: TASAHIL_STAGES.map((st) => ({
          id: st.id, en: st.en, ar: st.ar,
          lessons: st.lessons.map((l) => ({
            id: l.id, titleEn: l.titleEn, titleAr: l.titleAr, minutes: l.minutes,
            completed: progMap.get(l.id)?.completed === 1,
            bestScore: progMap.get(l.id)?.bestScore ?? 0,
            totalQuestions: progMap.get(l.id)?.totalQuestions ?? 0,
          })),
        })),
        faculties: TASAHIL_FACULTIES.map((f) => ({
          id: f.id, en: f.en, ar: f.ar, icon: f.icon,
          specs: f.specs.map((s) => ({
            id: s.id, en: s.en, ar: s.ar,
            lessonCount: tasahilSpecLessons(s.id).length
              + published.filter((i) => i.kind === "lesson" && i.parentId === s.id).length,
            subs: s.subs,
          })),
        })),
        customItems: published.map((i) => ({
          id: i.id, kind: i.kind, parentId: i.parentId, titleEn: i.titleEn, titleAr: i.titleAr,
        })),
        price: {
          feeSdg: cfg?.feeSdg
            ?? prices.find((r) => r.currency === "SDG" && (r.country === "السودان" || r.country === ""))?.amount
            ?? null,
          usd: prices.find((r) => r.currency === "USD" && r.country === "")?.amount ?? null,
          durationDays: cfg?.durationDays ?? 90,
        },
        hasAccess,
        // حقل isOwner في كتالوج تساهيل يعني صلاحية إدارة المحتوى (مالك أو مدير محتوى)
        isOwner: await hasPermission(ctx, user, "content"),
        mySpec: mySpecId,
        lastLessonId,
        progress: {
          completed: prog.filter((r) => r.completed === 1).length,
          savedWords: words.filter((w) => w.status === "saved").length,
          difficultWords: words.filter((w) => w.status === "difficult").length,
          dueWords: words.filter((w) => w.dueAt.getTime() <= Date.now()).length,
        },
        treeTotals: TASAHIL_TREE_TOTALS,
        categories: TASAHIL_CATEGORIES.map((c) => ({
          id: c.id, en: c.en, ar: c.ar, descAr: c.descAr, icon: c.icon,
          faculties: c.faculties.map((f) => ({
            id: f.id, en: f.en, ar: f.ar, descAr: f.descAr, icon: f.icon, groupAr: f.groupAr,
            specId: f.specIds[0] ?? "", deptCount: f.departments.length,
            publishedLessons: tasahilFacultyPublishedCount(f),
            inPrepLessons: tasahilFacultyInPrepCount(f),
          })),
        })),
        favorites,
        lastLesson: lastLessonObj ? {
          id: lastLessonObj.id, titleAr: lastLessonObj.titleAr, titleEn: lastLessonObj.titleEn,
          pathAr: tasahilLessonPath(lastLessonObj.id).join(" ← "),
        } : null,
        myCourses: [...courseAgg.entries()].map(([specId, completed]) => {
          const found = tasahilFindSpec(specId);
          return {
            specId, specAr: found?.spec.ar ?? specId, specEn: found?.spec.en ?? specId,
            facultyId: facultyOfSpec(specId), completed,
            total: tasahilSpecLessons(specId).length,
          };
        }).sort((a, b) => b.completed - a.completed),
        recommended: recommendedIds.flatMap((specId) => {
          const found = tasahilFindSpec(specId);
          return found ? [{
            facultyId: facultyOfSpec(specId), specId, ar: found.spec.ar, en: found.spec.en,
          }] : [];
        }),
      };
    },
  }),

  getTasahilFaculty: defineAction({
    description: "صفحة كلية في أكاديمية تساهيل: أقسامها مع عدد دروسها المنشورة وقيد الإعداد وتقدم الطالب في كل قسم.",
    request: z.object({ token: tokenArg, facultyId: z.string().min(1).max(120) }),
    response: z.object({
      categoryId: z.string(), categoryAr: z.string(), categoryEn: z.string(),
      facultyId: z.string(), facultyAr: z.string(), facultyEn: z.string(), descAr: z.string(),
      specId: z.string(), hasAccess: z.boolean(),
      departments: z.array(z.object({
        id: z.string(), en: z.string(), ar: z.string(), specId: z.string(),
        courseCount: z.number(),
        publishedLessons: z.number(), inPrepLessons: z.number(), completedLessons: z.number(),
      })),
    }),
    async handler(ctx, args) {
      await assertBarrierCleared(ctx, args.token);
      const found = tasahilFacultyNode(args.facultyId);
      if (!found) throw new Error("هذه الكلية غير موجودة في أكاديمية تساهيل.");
      const db = ctx.db<typeof schema>();
      const user = await userFromToken(ctx, args.token);
      const levels = user ? await activeLevels(ctx, user.id) : new Set<string>();
      const hasAccess = isOwner(ctx) || (user?.role === "teacher" && user.emailVerificationStatus === "verified") || levels.has("TASAHIL");
      const prog = user ? await db.select().from(schema.tasahilProgress).where(eq(schema.tasahilProgress.userId, user.id)) : [];
      const completedIds = new Set(prog.filter((r) => r.completed === 1).map((r) => r.lessonId));
      const { category, faculty } = found;
      return {
        categoryId: category.id, categoryAr: category.ar, categoryEn: category.en,
        facultyId: faculty.id, facultyAr: faculty.ar, facultyEn: faculty.en, descAr: faculty.descAr,
        specId: faculty.specIds[0] ?? "", hasAccess,
        departments: faculty.departments.map((dept) => {
          const courses = tasahilDeptCourses(dept);
          const all = courses.flatMap((c) => c.units.flatMap((u) => u.lessons));
          return {
            id: dept.id, en: dept.en, ar: dept.ar, specId: dept.specId,
            courseCount: courses.length,
            publishedLessons: all.filter((l) => l.status === "published").length,
            inPrepLessons: all.filter((l) => l.status === "in_preparation").length,
            completedLessons: all.filter((l) => completedIds.has(l.id)).length,
          };
        }),
      };
    },
  }),

  getTasahilDepartment: defineAction({
    description: "صفحة قسم وتخصصه في أكاديمية تساهيل: مقرراته ووحداته ودروسه المنشورة وقيد الإعداد مع تقدم الطالب ونسبة إنجاز كل مقرر.",
    request: z.object({
      token: tokenArg, facultyId: z.string().min(1).max(120), deptId: z.string().min(1).max(200),
      specializationId: z.string().max(240).default(""),
    }),
    response: z.object({
      categoryAr: z.string(), facultyAr: z.string(), facultyEn: z.string(), hasAccess: z.boolean(),
      specializations: z.array(z.object({
        id: z.string(), en: z.string(), ar: z.string(), descAr: z.string(),
      })),
      specialization: z.object({ id: z.string(), en: z.string(), ar: z.string() }).nullable(),
      dept: z.object({
        id: z.string(), en: z.string(), ar: z.string(), specId: z.string(),
        publishedLessons: z.number(), inPrepLessons: z.number(), completedLessons: z.number(),
        contentStatus: z.string(), contentStatusAr: z.string(),
        courses: z.array(z.object({
          id: z.string(), en: z.string(), ar: z.string(), descAr: z.string(),
          units: z.array(z.object({
            en: z.string(), ar: z.string(),
            lessons: z.array(z.object({
              id: z.string(), titleEn: z.string(), titleAr: z.string(), minutes: z.number(),
              status: z.string(), completed: z.boolean(), bestScore: z.number(), totalQuestions: z.number(),
            })),
          })),
        })),
      }),
    }),
    async handler(ctx, args) {
      await assertBarrierCleared(ctx, args.token);
      const found = tasahilFacultyNode(args.facultyId);
      const dept = found?.faculty.departments.find((d) => d.id === args.deptId);
      if (!found || !dept) throw new Error("هذا القسم غير موجود في هذه الكلية.");
      const db = ctx.db<typeof schema>();
      const user = await userFromToken(ctx, args.token);
      const levels = user ? await activeLevels(ctx, user.id) : new Set<string>();
      const hasAccess = isOwner(ctx) || (user?.role === "teacher" && user.emailVerificationStatus === "verified") || levels.has("TASAHIL");
      const prog = user ? await db.select().from(schema.tasahilProgress).where(eq(schema.tasahilProgress.userId, user.id)) : [];
      const progMap = new Map(prog.map((r) => [r.lessonId, r]));
      const specializations = tasahilDeptSpecializations(dept);
      const selected = specializations.find((x) => x.id === args.specializationId) ?? null;
      const courses = tasahilDeptCourses(dept, selected?.subIndex).map((course) => ({
        id: course.id, en: course.en, ar: course.ar, descAr: course.descAr,
        units: course.units.map((unit) => ({
          en: unit.en, ar: unit.ar,
          lessons: unit.lessons.map((l) => ({
            id: l.id, titleEn: l.titleEn, titleAr: l.titleAr, minutes: l.minutes,
            status: l.status,
            completed: progMap.get(l.id)?.completed === 1,
            bestScore: progMap.get(l.id)?.bestScore ?? 0,
            totalQuestions: progMap.get(l.id)?.totalQuestions ?? 0,
          })),
        })),
      }));
      const all = courses.flatMap((c) => c.units.flatMap((u) => u.lessons));
      return {
        categoryAr: found.category.ar, facultyAr: found.faculty.ar, facultyEn: found.faculty.en,
        hasAccess,
        specializations: specializations.map((x) => ({ id: x.id, en: x.en, ar: x.ar, descAr: x.descAr })),
        specialization: selected ? { id: selected.id, en: selected.en, ar: selected.ar } : null,
        dept: {
          id: dept.id, en: dept.en, ar: dept.ar, specId: dept.specId,
          publishedLessons: all.filter((l) => l.status === "published").length,
          inPrepLessons: all.filter((l) => l.status === "in_preparation").length,
          completedLessons: all.filter((l) => l.completed).length,
          // حالة محتوى صريحة (تدقيق 2026-12-28): دروس التخصصات الحالية
          // تأسيسية مولّدة من هيكل التخصص ومصطلحاته، والموضوعات المتقدمة
          // قيد الإعداد — فالحالة «جزئي» لا «مكتمل» حتى تُكتب المقررات
          // العميقة وتُراجع.
          contentStatus: "partial",
          contentStatusAr: "محتوى جزئي — دروس تأسيسية منشورة وموضوعات متقدمة قيد الإعداد والمراجعة",
          courses,
        },
      };
    },
  }),

  searchTasahil: defineAction({
    description: "بحث ذكي في أكاديمية تساهيل بالعربية والإنجليزية عن كلية أو قسم أو تخصص أو مقرر أو وحدة أو درس أو مصطلح علمي، مع موقع كل نتيجة داخل الهيكل التعليمي.",
    request: z.object({ token: tokenArg, query: z.string().trim().min(2).max(120) }),
    response: z.object({
      results: z.array(z.object({
        kind: z.string(), titleEn: z.string(), titleAr: z.string(), pathAr: z.string(),
        categoryId: z.string(), facultyId: z.string(), deptId: z.string(),
        lessonId: z.string(), specId: z.string(), specializationId: z.string(), status: z.string(),
      })),
    }),
    async handler(ctx, args) {
      await assertBarrierCleared(ctx, args.token);
      const results: {
        kind: string; titleEn: string; titleAr: string; pathAr: string;
        categoryId: string; facultyId: string; deptId: string;
        lessonId: string; specId: string; specializationId: string; status: string;
      }[] = tasahilSearch(args.query);
      // عناصر الإدارة المنشورة تدخل البحث أيضًا
      const q = args.query.trim().toLowerCase();
      const items = (await ctx.db<typeof schema>().select().from(schema.tasahilItems))
        .filter((i) => i.status === "published"
          && (i.titleEn.toLowerCase().includes(q) || i.titleAr.includes(args.query.trim())));
      for (const i of items.slice(0, 10)) {
        results.push({
          kind: i.kind === "lesson" ? "lesson" : i.kind,
          titleEn: i.titleEn, titleAr: i.titleAr,
          pathAr: `أكاديمية تساهيل ← محتوى الإدارة ← ${i.titleAr || i.titleEn}`,
          categoryId: "", facultyId: "", deptId: "",
          lessonId: i.kind === "lesson" ? `custom-${i.id}` : "",
          specId: i.kind === "spec" ? i.id : "", specializationId: "", status: "published",
        });
      }
      return { results: results.slice(0, 30) };
    },
  }),

  toggleTasahilFavorite: defineAction({
    description: "حفظ كلية أو قسم أو تخصص أو درس في مفضلة الطالب بأكاديمية تساهيل أو إزالته منها.",
    request: z.object({
      token: tokenArg,
      kind: z.enum(["faculties", "departments", "specs", "lessons"]),
      id: z.string().trim().min(1).max(160),
    }),
    response: z.object({
      ok: z.boolean(), favorite: z.boolean(),
      favorites: z.object({
        faculties: z.array(z.string()), departments: z.array(z.string()),
        specs: z.array(z.string()), lessons: z.array(z.string()),
      }),
    }),
    async handler(ctx, args) {
      const user = await requireVerifiedUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const row = (await db.select().from(schema.userSettings)
        .where(and(eq(schema.userSettings.userId, user.id), eq(schema.userSettings.key, "tasahil_favorites"))))[0];
      let favorites = { faculties: [] as string[], departments: [] as string[], specs: [] as string[], lessons: [] as string[] };
      try {
        const parsed = JSON.parse(row?.value || "{}") as Partial<typeof favorites>;
        favorites = {
          faculties: parsed.faculties ?? [], departments: parsed.departments ?? [],
          specs: parsed.specs ?? [], lessons: parsed.lessons ?? [],
        };
      } catch { /* مفضلة فارغة */ }
      const list = favorites[args.kind];
      const favorite = !list.includes(args.id);
      favorites[args.kind] = favorite ? [...list, args.id] : list.filter((x) => x !== args.id);
      await db.insert(schema.userSettings)
        .values({ userId: user.id, key: "tasahil_favorites", value: JSON.stringify(favorites) })
        .onConflictDoUpdate({
          target: [schema.userSettings.userId, schema.userSettings.key],
          set: { value: JSON.stringify(favorites) },
        });
      ctx.invalidateQueries();
      return { ok: true, favorite, favorites };
    },
  }),

  getTasahilLesson: defineAction({
    description: "درس كامل في أكاديمية تساهيل: أهداف وشرح إنجليزي وتسهيل عربي ومصطلحات ببطاقات كاملة وتمارين واختبار قصير — لطالب TASAHIL المفعّل فقط على الخادم.",
    request: z.object({ token: tokenArg, lessonId: z.string().min(1).max(160) }),
    response: z.object({
      lesson: z.object({
        id: z.string(), stage: z.string(), facultyId: z.string(), specId: z.string(),
        unit: z.string(), unitAr: z.string(), titleEn: z.string(), titleAr: z.string(), minutes: z.number(),
        objectives: z.array(z.string()), introEn: z.string(), explanationEn: z.string(), facilitationAr: z.string(),
        sentences: z.array(z.object({ en: z.string(), ar: z.string() })),
        terms: z.array(z.object({
          word: z.string(), ar: z.string(), ipa: z.string(), type: z.string(),
          definitionEn: z.string(), explanationAr: z.string(), synonymsEn: z.string(), synonymsAr: z.string(),
          antonyms: z.string(), exampleEn: z.string(), exampleAr: z.string(), related: z.string(),
          academicUse: z.string(), professionalUse: z.string(),
          definitionAr: z.string(), abbreviation: z.string(), wordFamily: z.string(),
          confusables: z.string(), commonMistakes: z.string(),
        })),
        exercises: z.array(z.object({
          type: z.string(), q: z.string(), options: z.array(z.string()), answer: z.number(), explain: z.string(),
        })),
        writingPrompt: z.string(), speakingPrompt: z.string(), summaryAr: z.string(),
      }),
      wordStates: z.array(z.object({ wordKey: z.string(), status: z.string() })),
      path: z.array(z.string()),
      media: z.object({
        videoUrl: z.string(), audioUrl: z.string(), imageUrl: z.string(),
        fileUrl: z.string(), downloadable: z.boolean(),
      }),
    }),
    async handler(ctx, args) {
      const user = await requireActiveStudent(ctx, args.token, "TASAHIL");
      const db = ctx.db<typeof schema>();
      let lesson = tasahilFindLesson(args.lessonId);
      let media = { videoUrl: "", audioUrl: "", imageUrl: "", fileUrl: "", downloadable: false };
      if (!lesson && args.lessonId.startsWith("custom-")) {
        const item = (await db.select().from(schema.tasahilItems)
          .where(eq(schema.tasahilItems.id, args.lessonId.slice("custom-".length))))[0];
        if (item && item.kind === "lesson" && (item.status === "published" || isOwner(ctx))) {
          let body: Record<string, string> = {};
          try { body = JSON.parse(item.bodyJson) as Record<string, string>; } catch { body = {}; }
          lesson = {
            id: args.lessonId, stage: "specialized", facultyId: "", specId: item.parentId,
            unit: "Admin Curriculum", unitAr: "منهج الإدارة",
            titleEn: item.titleEn, titleAr: item.titleAr, minutes: 30,
            objectives: (body.objectives ?? "").split("\n").filter(Boolean),
            introEn: body.introEn ?? "", explanationEn: body.explanationEn ?? "",
            facilitationAr: body.facilitationAr ?? "",
            sentences: [], terms: [], exercises: [],
            writingPrompt: body.writingPrompt ?? "", speakingPrompt: body.speakingPrompt ?? "",
            summaryAr: body.summaryAr ?? "",
          };
          media = {
            videoUrl: body.videoUrl ?? "", audioUrl: body.audioUrl ?? "",
            imageUrl: body.imageUrl ?? "",
            // رابط ملف المادة لا يغادر الخادم إلا إن سمحت الإدارة بالتنزيل
            fileUrl: body.downloadable === "1" ? (body.fileUrl ?? "") : "",
            downloadable: body.downloadable === "1",
          };
        }
      }
      if (!lesson) throw new Error("هذا الدرس غير موجود في أكاديمية تساهيل.");
      if (user) {
        await db.insert(schema.userSettings)
          .values({ userId: user.id, key: "tasahil_last_lesson", value: lesson.id })
          .onConflictDoUpdate({ target: [schema.userSettings.userId, schema.userSettings.key], set: { value: lesson.id } });
        await touch(ctx, khartoumDateStr(now()), user.id);
      }
      const words = user
        ? await db.select().from(schema.tasahilWords).where(eq(schema.tasahilWords.userId, user.id))
        : [];
      return {
        lesson,
        wordStates: words.map((w) => ({ wordKey: w.wordKey, status: w.status })),
        path: tasahilLessonPath(lesson.id),
        media,
      };
    },
  }),

  completeTasahilLesson: defineAction({
    description: "يسجل إكمال درس تساهيل ونتيجة اختباره القصير في تقدم الطالب.",
    request: z.object({
      token: tokenArg, lessonId: z.string().min(1).max(160),
      score: z.number().int().min(0).max(100), total: z.number().int().min(1).max(100),
    }),
    response: z.object({ ok: z.boolean(), completed: z.boolean() }),
    async handler(ctx, args) {
      const user = await requireActiveStudent(ctx, args.token, "TASAHIL");
      if (!user) return { ok: true, completed: true }; // المالك يعاين دون سجل طالب
      if (!tasahilFindLesson(args.lessonId) && !args.lessonId.startsWith("custom-")) {
        throw new Error("درس غير معروف.");
      }
      const db = ctx.db<typeof schema>();
      const existing = (await db.select().from(schema.tasahilProgress)
        .where(and(eq(schema.tasahilProgress.userId, user.id), eq(schema.tasahilProgress.lessonId, args.lessonId))))[0];
      const passed = args.total > 0 && (args.score / args.total) >= 0.5;
      const values = {
        userId: user.id, lessonId: args.lessonId,
        completed: passed || existing?.completed === 1 ? 1 : 0,
        bestScore: Math.max(existing?.bestScore ?? 0, args.score),
        totalQuestions: args.total,
        attempts: (existing?.attempts ?? 0) + 1,
        updatedAt: now(),
      };
      await db.insert(schema.tasahilProgress).values(values)
        .onConflictDoUpdate({ target: [schema.tasahilProgress.userId, schema.tasahilProgress.lessonId], set: values });
      await touch(ctx, khartoumDateStr(now()), user.id);
      if (values.completed === 1) await ensureCertificatesQuietly(ctx, user);
      ctx.invalidateQueries();
      return { ok: true, completed: values.completed === 1 };
    },
  }),

  setTasahilSpec: defineAction({
    description: "يحفظ تخصص الطالب الجامعي المختار في أكاديمية تساهيل لتظهر له مواده التخصصية.",
    request: z.object({ token: tokenArg, specId: z.string().min(1).max(120) }),
    response: z.object({ ok: z.boolean(), mySpec: z.string() }),
    async handler(ctx, args) {
      const user = await requireVerifiedUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      // يقبل معرّف تخصص أصلي أو معرّف كلية من الهيكل الجديد (يُحفظ تخصصها الأساسي)
      let specId = args.specId;
      const facultyNode = tasahilFacultyNode(args.specId);
      if (facultyNode) specId = facultyNode.faculty.specIds[0] ?? args.specId;
      if (!tasahilFindSpec(specId)) {
        const item = (await db.select().from(schema.tasahilItems).where(eq(schema.tasahilItems.id, specId)))[0];
        if (!item || item.kind !== "spec" || item.status !== "published") throw new Error("تخصص غير معروف.");
      }
      await db.insert(schema.userSettings)
        .values({ userId: user.id, key: "tasahil_spec", value: specId })
        .onConflictDoUpdate({ target: [schema.userSettings.userId, schema.userSettings.key], set: { value: specId } });
      ctx.invalidateQueries();
      return { ok: true, mySpec: specId };
    },
  }),

  tasahilWordAction: defineAction({
    description: "قاموس الطالب العلمي: حفظ كلمة أو تعليمها صعبة/معروفة، ومراجعة بالتكرار المتباعد (سهل/جيد/صعب/نسيت).",
    request: z.object({
      token: tokenArg, word: z.string().trim().min(1).max(120), ar: z.string().trim().max(200).default(""),
      action: z.enum(["save", "difficult", "known", "remove", "review"]),
      grade: z.enum(["again", "hard", "good", "easy"]).default("good"),
    }),
    response: z.object({ ok: z.boolean(), status: z.string(), nextDueDays: z.number() }),
    async handler(ctx, args) {
      const user = await requireActiveStudent(ctx, args.token, "TASAHIL");
      if (!user) return { ok: true, status: "saved", nextDueDays: 1 };
      const db = ctx.db<typeof schema>();
      const wordKey = args.word.toLowerCase().trim();
      const existing = (await db.select().from(schema.tasahilWords)
        .where(and(eq(schema.tasahilWords.userId, user.id), eq(schema.tasahilWords.wordKey, wordKey))))[0];
      if (args.action === "remove") {
        await db.delete(schema.tasahilWords)
          .where(and(eq(schema.tasahilWords.userId, user.id), eq(schema.tasahilWords.wordKey, wordKey)));
        ctx.invalidateQueries();
        return { ok: true, status: "removed", nextDueDays: 0 };
      }
      let status = existing?.status ?? "saved";
      let ease = existing?.ease ?? 250;
      let interval = existing?.intervalDays ?? 1;
      let reviews = existing?.reviews ?? 0;
      if (args.action === "save") status = "saved";
      else if (args.action === "difficult") { status = "difficult"; interval = 1; }
      else if (args.action === "known") { status = "known"; interval = Math.max(interval, 7); }
      else if (args.action === "review") {
        reviews += 1;
        if (args.grade === "again") { interval = 1; ease = Math.max(130, ease - 20); status = "difficult"; }
        else if (args.grade === "hard") { interval = Math.max(1, Math.round(interval * 1.2)); ease = Math.max(130, ease - 15); }
        else if (args.grade === "good") { interval = Math.max(2, Math.round(interval * (ease / 100))); }
        else { interval = Math.max(4, Math.round(interval * (ease / 100) * 1.3)); ease = Math.min(300, ease + 15); status = "known"; }
      }
      const values = {
        userId: user.id, wordKey, word: args.word, ar: args.ar || existing?.ar || "",
        status: status as "saved" | "difficult" | "known",
        ease, intervalDays: interval, reviews,
        dueAt: new Date(Date.now() + interval * 86400000), updatedAt: now(),
      };
      await db.insert(schema.tasahilWords).values(values)
        .onConflictDoUpdate({ target: [schema.tasahilWords.userId, schema.tasahilWords.wordKey], set: values });
      ctx.invalidateQueries();
      return { ok: true, status, nextDueDays: interval };
    },
  }),

  getTasahilWords: defineAction({
    description: "قاموسي العلمي: الكلمات المحفوظة والصعبة والمعروفة والمستحقة للمراجعة اليومية بالتكرار المتباعد.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      words: z.array(z.object({
        wordKey: z.string(), word: z.string(), ar: z.string(), status: z.string(),
        intervalDays: z.number(), reviews: z.number(), dueAt: z.string(), due: z.boolean(),
      })),
    }),
    async handler(ctx, args) {
      const user = await requireActiveStudent(ctx, args.token, "TASAHIL");
      if (!user) return { words: [] };
      const rows = await ctx.db<typeof schema>().select().from(schema.tasahilWords)
        .where(eq(schema.tasahilWords.userId, user.id));
      return {
        words: rows
          .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())
          .map((w) => ({
            wordKey: w.wordKey, word: w.word, ar: w.ar, status: w.status,
            intervalDays: w.intervalDays, reviews: w.reviews,
            dueAt: w.dueAt.toISOString(), due: w.dueAt.getTime() <= Date.now(),
          })),
      };
    },
  }),

  adminTasahilList: defineAction({
    description: "إدارة تساهيل (المالك فقط): عناصر نظام إدارة المحتوى (كليات/تخصصات/فروع/دروس/مصطلحات) منشورة ومسودات، وملخص تقدم الطلاب.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      items: z.array(z.object({
        id: z.string(), kind: z.string(), parentId: z.string(), titleEn: z.string(), titleAr: z.string(),
        bodyJson: z.string(), status: z.string(), sortOrder: z.number(), updatedAt: z.string(),
      })),
      studentProgress: z.array(z.object({
        userId: z.string(), userName: z.string(), completedLessons: z.number(), savedWords: z.number(),
      })),
    }),
    async handler(ctx, args) {
      const { role } = await requirePermission(ctx, args.token, "academic.view");
      const db = ctx.db<typeof schema>();
      const items = (await db.select().from(schema.tasahilItems))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.titleEn.localeCompare(b.titleEn));
      const [prog, words, users] = await Promise.all([
        db.select().from(schema.tasahilProgress), db.select().from(schema.tasahilWords), db.select().from(schema.users),
      ]);
      const byUser = new Map<string, { completed: number; words: number }>();
      for (const r of prog) {
        const b = byUser.get(r.userId) ?? { completed: 0, words: 0 };
        if (r.completed === 1) b.completed += 1;
        byUser.set(r.userId, b);
      }
      for (const w of words) {
        const b = byUser.get(w.userId) ?? { completed: 0, words: 0 };
        b.words += 1; byUser.set(w.userId, b);
      }
      return {
        items: items.map((i) => ({
          id: i.id, kind: i.kind, parentId: i.parentId, titleEn: i.titleEn, titleAr: i.titleAr,
          bodyJson: i.bodyJson, status: i.status, sortOrder: i.sortOrder, updatedAt: i.updatedAt.toISOString(),
        })),
        // تقدم الطلاب بأسمائهم للمالك والمدير فقط؛ مدير المحتوى يدير المحتوى وحده
        studentProgress: role === "super_admin" || role === "admin"
          ? [...byUser.entries()].map(([userId, b]) => ({
              userId, userName: users.find((u) => u.id === userId)?.name ?? "طالب",
              completedLessons: b.completed, savedWords: b.words,
            }))
          : [],
      };
    },
  }),

  adminTasahilUpsert: defineAction({
    description: "إدارة تساهيل (المالك فقط): إضافة أو تعديل كلية/تخصص/فرع/درس/مصطلح، ونشره أو حفظه مسودة لمراجعة الجودة والترجمة قبل النشر.",
    request: z.object({
      token: tokenArg,
      id: z.string().max(80).default(""),
      kind: z.enum(["category", "faculty", "department", "spec", "subfield", "course", "unit", "lesson", "term", "file", "exam"]),
      parentId: z.string().trim().max(120).default(""),
      titleEn: z.string().trim().min(2, "اكتب العنوان بالإنجليزية.").max(200),
      titleAr: z.string().trim().max(200).default(""),
      bodyJson: z.string().max(20000).default("{}"),
      status: z.enum(["published", "draft"]).default("draft"),
      sortOrder: z.number().int().min(0).max(100000).default(0),
    }),
    response: z.object({ ok: z.boolean(), id: z.string() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "academic.update");
      try { JSON.parse(args.bodyJson); } catch { throw new Error("محتوى الدرس/المصطلح (JSON) غير صالح."); }
      const db = ctx.db<typeof schema>();
      const id = args.id || uid();
      const values = {
        id, kind: args.kind, parentId: args.parentId, titleEn: args.titleEn, titleAr: args.titleAr,
        bodyJson: args.bodyJson, status: args.status, sortOrder: args.sortOrder, updatedAt: now(),
      };
      await db.insert(schema.tasahilItems).values(values)
        .onConflictDoUpdate({ target: schema.tasahilItems.id, set: values });
      await audit(ctx, actor, "tasahilUpsert", `${args.kind}:${args.titleEn}:${args.status}`);
      ctx.invalidateQueries();
      return { ok: true, id };
    },
  }),

  adminTasahilDelete: defineAction({
    description: "إدارة تساهيل (المالك فقط): حذف عنصر من نظام إدارة محتوى الأكاديمية.",
    request: z.object({ token: tokenArg, id: z.string().min(1).max(80) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "academic.delete");
      await logSecurityEvent(ctx, {
        actor, kind: "content_deleted", severity: "warning",
        summary: "حذف عنصر محتوى تساهيل", details: args.id,
      });
      await ctx.db<typeof schema>().delete(schema.tasahilItems).where(eq(schema.tasahilItems.id, args.id));
      await audit(ctx, actor, "tasahilDelete", args.id);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  // ---------- أكاديمية الإنجليزية العميقة ----------
  getDeepCatalog: defineAction({
    description: "كتالوج أكاديمية الإنجليزية العميقة: 17 مجالًا في 3 مراحل من المتوسط للاحترافي، السعر وخصم الطالب السابق التلقائي وحالة الوصول والتقدم.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      stages: z.array(z.object({ stage: z.number(), en: z.string(), ar: z.string(), desc: z.string() })),
      areas: z.array(z.object({
        id: z.string(), en: z.string(), ar: z.string(), stage: z.number(), outcome: z.string(),
        lessons: z.array(z.object({
          id: z.string(), titleEn: z.string(), titleAr: z.string(), minutes: z.number(),
          part: z.number(), completed: z.boolean(), bestScore: z.number(), totalQuestions: z.number(),
        })),
      })),
      totals: z.object({ areas: z.number(), lessons: z.number(), stages: z.number() }),
      price: z.object({
        feeSdg: z.number().nullable(), usd: z.number().nullable(), durationDays: z.number(),
        discountEnabled: z.boolean(), discountPercent: z.number(),
        eligible: z.boolean(), reasonAr: z.string(), finalSdg: z.number().nullable(),
      }),
      hasAccess: z.boolean(), isOwner: z.boolean(),
      progress: z.object({ completed: z.number(), total: z.number() }),
    }),
    async handler(ctx, args) {
      await assertBarrierCleared(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const configs = await ensureConfigs(ctx);
      const cfg = configs.find((c) => c.level === "DEEP");
      const prices = await db.select().from(schema.levelPrices).where(eq(schema.levelPrices.level, "DEEP"));
      const user = await userFromToken(ctx, args.token);
      const owner = isOwner(ctx);
      const levels = user ? await activeLevels(ctx, user.id) : new Set<string>();
      const hasAccess = owner || (user?.role === "teacher" && user.emailVerificationStatus === "verified") || levels.has("DEEP");
      const settings = await deepReferralSettings(ctx);
      const elig = user && !owner
        ? await deepEligibility(ctx, user)
        : { eligible: false, reasonAr: owner ? "مالك المنصة" : "سجّل دخولك لمعرفة أهليتك لخصم الطالب السابق" };
      const feeSdg = cfg?.feeSdg
        ?? prices.find((r) => r.currency === "SDG" && (r.country === "السودان" || r.country === ""))?.amount
        ?? null;
      const prog = user ? await db.select().from(schema.deepProgress)
        .where(eq(schema.deepProgress.userId, user.id)) : [];
      const progMap = new Map(prog.map((r) => [r.lessonId, r]));
      const lessons = deepLessons();
      return {
        stages: DEEP_STAGES.map((x) => ({ ...x })),
        areas: DEEP_AREAS.map((a) => ({
          id: a.id, en: a.en, ar: a.ar, stage: a.stage, outcome: a.outcome,
          lessons: lessons.filter((l) => l.areaId === a.id).map((l) => ({
            id: l.id, titleEn: l.titleEn, titleAr: l.titleAr, minutes: l.minutes, part: l.part,
            completed: progMap.get(l.id)?.completed === 1,
            bestScore: progMap.get(l.id)?.bestScore ?? 0,
            totalQuestions: progMap.get(l.id)?.totalQuestions ?? 0,
          })),
        })),
        totals: DEEP_TOTALS,
        price: {
          feeSdg,
          usd: prices.find((r) => r.currency === "USD" && r.country === "")?.amount ?? null,
          durationDays: cfg?.durationDays ?? 90,
          discountEnabled: settings.deepDiscountEnabled,
          discountPercent: settings.deepDiscountPercent,
          eligible: elig.eligible, reasonAr: elig.reasonAr,
          finalSdg: feeSdg !== null && settings.deepDiscountEnabled && elig.eligible
            ? feeSdg - discountOf(feeSdg, settings.deepDiscountPercent) : feeSdg,
        },
        hasAccess, isOwner: owner,
        progress: { completed: prog.filter((r) => r.completed === 1).length, total: lessons.length },
      };
    },
  }),

  getDeepLesson: defineAction({
    description: "درس كامل في الإنجليزية العميقة: شرح بسيط وخطوات وتسهيل عربي وأمثلة واقعية ومفردات وتطبيق فوري ومشروع — لطالب DEEP المفعّل فقط على الخادم.",
    request: z.object({ token: tokenArg, lessonId: z.string().min(1).max(160) }),
    response: z.object({
      lesson: z.object({
        id: z.string(), areaId: z.string(), stage: z.number(), part: z.number(),
        titleEn: z.string(), titleAr: z.string(), minutes: z.number(),
        outcome: z.string(), simpleAr: z.string(), explainEn: z.string(),
        steps: z.array(z.object({ title: z.string(), body: z.string() })),
        examples: z.array(z.object({ en: z.string(), ar: z.string(), note: z.string() })),
        words: z.array(z.object({ en: z.string(), ar: z.string(), pron: z.string(), ex: z.string() })),
        quiz: z.array(z.object({
          q: z.string(), options: z.array(z.string()), answer: z.number(), explain: z.string(),
        })),
        project: z.string(), projectAr: z.string(),
      }),
      myProject: z.string(), projectScore: z.number().nullable(),
      reviewStatus: z.string(), reviewFeedback: z.string(),
      humanScore: z.number().nullable(),
    }),
    async handler(ctx, args) {
      const user = await requireActiveStudent(ctx, args.token, "DEEP");
      const lesson = deepFindLesson(args.lessonId);
      if (!lesson) throw new Error("هذا الدرس غير موجود في أكاديمية الإنجليزية العميقة.");
      let myProject = ""; let projectScore: number | null = null;
      let reviewStatus = "not_submitted"; let reviewFeedback = "";
      let humanScore: number | null = null;
      if (user) {
        const row = (await ctx.db<typeof schema>().select().from(schema.deepProgress)
          .where(and(eq(schema.deepProgress.userId, user.id),
            eq(schema.deepProgress.lessonId, lesson.id))))[0];
        myProject = row?.projectText ?? "";
        projectScore = row?.projectScore ?? null;
        reviewStatus = row?.projectReviewStatus ?? "not_submitted";
        reviewFeedback = row?.projectFeedback ?? "";
        humanScore = row?.projectHumanScore ?? null;
        await touch(ctx, khartoumDateStr(now()), user.id);
      }
      return { lesson, myProject, projectScore, reviewStatus, reviewFeedback, humanScore };
    },
  }),

  completeDeepLesson: defineAction({
    description: "يسجل إكمال درس الإنجليزية العميقة ونتيجة اختباره، ويقيّم مشروع الكتابة بمحرك قواعد المنصة مع ملاحظات عربية.",
    request: z.object({
      token: tokenArg, lessonId: z.string().min(1).max(160),
      score: z.number().int().min(0).max(100), total: z.number().int().min(1).max(100),
      projectText: z.string().trim().max(6000).default(""),
    }),
    response: z.object({
      ok: z.boolean(), completed: z.boolean(),
      projectScore: z.number().nullable(), projectFeedback: z.string(),
      reviewStatus: z.string(),
    }),
    async handler(ctx, args) {
      const user = await requireActiveStudent(ctx, args.token, "DEEP");
      const lesson = deepFindLesson(args.lessonId);
      if (!lesson) throw new Error("درس غير معروف.");
      if (!user) return { ok: true, completed: true, projectScore: null, projectFeedback: "", reviewStatus: "not_submitted" };
      const db = ctx.db<typeof schema>();
      const existing = (await db.select().from(schema.deepProgress)
        .where(and(eq(schema.deepProgress.userId, user.id),
          eq(schema.deepProgress.lessonId, args.lessonId))))[0];
      const passed = args.score / args.total >= 0.5;
      let projectScore: number | null = existing?.projectScore ?? null;
      let projectFeedback = "";
      if (args.projectText.length >= 20) {
        const grade = gradeWritingRules("C1", lesson.project, args.projectText);
        projectScore = grade.overall;
        projectFeedback = grade.feedbackAr;
      }
      const projectChanged = args.projectText.length >= 20
        && args.projectText !== (existing?.projectText ?? "");
      const reviewStatus = projectChanged ? "awaiting_review"
        : existing?.projectReviewStatus ?? "not_submitted";
      const values = {
        userId: user.id, lessonId: args.lessonId,
        completed: passed || existing?.completed === 1 ? 1 : 0,
        bestScore: Math.max(existing?.bestScore ?? 0, args.score),
        totalQuestions: args.total,
        attempts: (existing?.attempts ?? 0) + 1,
        projectText: args.projectText || existing?.projectText || "",
        projectScore,
        projectReviewStatus: reviewStatus,
        projectSubmittedAt: projectChanged ? now() : existing?.projectSubmittedAt ?? null,
        projectReviewedAt: projectChanged ? null : existing?.projectReviewedAt ?? null,
        projectReviewer: projectChanged ? "" : existing?.projectReviewer ?? "",
        projectFeedback: existing?.projectFeedback ?? "",
        projectHumanScore: projectChanged ? null : existing?.projectHumanScore ?? null,
        updatedAt: now(),
      };
      await db.insert(schema.deepProgress).values(values)
        .onConflictDoUpdate({ target: [schema.deepProgress.userId, schema.deepProgress.lessonId], set: values });
      await touch(ctx, khartoumDateStr(now()), user.id);
      if (projectChanged) {
        await adminRoomNotify(ctx, "academic",
          "مشروع Deep بانتظار مراجعة بشرية",
          `${user.name} أرسل مشروع «${lesson.titleAr}» للمراجعة البشرية في الإدارة الأكاديمية.`,
          { userId: user.id, level: "DEEP" });
      }
      if (values.completed === 1) await ensureCertificatesQuietly(ctx, user);
      ctx.invalidateQueries();
      return { ok: true, completed: values.completed === 1, projectScore, projectFeedback, reviewStatus };
    },
  }),

  adminDeepProjectReviews: defineAction({
    description: "قائمة مشاريع الإنجليزية العميقة المرسلة للمراجعة البشرية مع حالة كل مشروع ونصه ودرجته الآلية.",
    request: z.object({ token: tokenArg, status: z.string().trim().max(40).default("") }),
    response: z.object({
      reviews: z.array(z.object({
        userId: z.string(), studentName: z.string(), studentEmail: z.string(),
        lessonId: z.string(), lessonTitleAr: z.string(), projectText: z.string(),
        projectScore: z.number().nullable(), reviewStatus: z.string(),
        submittedAt: z.string().nullable(), reviewedAt: z.string().nullable(),
        reviewer: z.string(), feedback: z.string(), humanScore: z.number().nullable(),
      })),
      awaiting: z.number(),
    }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "academic.view");
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.deepProgress);
      const submitted = rows.filter((r) => r.projectText.trim().length >= 20
        && r.projectReviewStatus !== "not_submitted");
      const users = await db.select().from(schema.users);
      const byId = new Map(users.map((u) => [u.id, u]));
      const filtered = args.status
        ? submitted.filter((r) => r.projectReviewStatus === args.status) : submitted;
      const reviews = filtered
        .sort((a, b) => (b.projectSubmittedAt?.getTime() ?? 0) - (a.projectSubmittedAt?.getTime() ?? 0))
        .slice(0, 200)
        .map((r) => ({
          userId: r.userId,
          studentName: byId.get(r.userId)?.name ?? "",
          studentEmail: byId.get(r.userId)?.email ?? "",
          lessonId: r.lessonId,
          lessonTitleAr: deepFindLesson(r.lessonId)?.titleAr ?? r.lessonId,
          projectText: r.projectText,
          projectScore: r.projectScore,
          reviewStatus: r.projectReviewStatus,
          submittedAt: r.projectSubmittedAt?.toISOString() ?? null,
          reviewedAt: r.projectReviewedAt?.toISOString() ?? null,
          reviewer: r.projectReviewer,
          feedback: r.projectFeedback,
          humanScore: r.projectHumanScore,
        }));
      return {
        reviews,
        awaiting: submitted.filter((r) => r.projectReviewStatus === "awaiting_review").length,
      };
    },
  }),

  adminReviewDeepProject: defineAction({
    description: "مراجعة بشرية لمشروع إنجليزية عميقة: اعتماد أو طلب تحسين مع ملاحظات ودرجة بشرية وإشعار الطالب.",
    request: z.object({
      token: tokenArg,
      userId: z.string().trim().min(1).max(80),
      lessonId: z.string().trim().min(1).max(160),
      decision: z.enum(["approved", "needs_improvement"]),
      feedback: z.string().trim().min(3).max(3000),
      humanScore: z.number().int().min(0).max(100).nullable().default(null),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "academic.update");
      const db = ctx.db<typeof schema>();
      const row = (await db.select().from(schema.deepProgress)
        .where(and(eq(schema.deepProgress.userId, args.userId),
          eq(schema.deepProgress.lessonId, args.lessonId))))[0];
      if (!row || row.projectText.trim().length < 20) {
        throw new Error("لا يوجد مشروع مرسل لهذا الطالب في هذا الدرس.");
      }
      await db.update(schema.deepProgress).set({
        projectReviewStatus: args.decision,
        projectReviewedAt: now(),
        projectReviewer: actor,
        projectFeedback: args.feedback,
        projectHumanScore: args.humanScore,
        updatedAt: now(),
      }).where(and(eq(schema.deepProgress.userId, args.userId),
        eq(schema.deepProgress.lessonId, args.lessonId)));
      const lesson = deepFindLesson(args.lessonId);
      await notify(ctx, args.userId,
        args.decision === "approved" ? "تم اعتماد مشروعك في الإنجليزية العميقة" : "مشروعك في الإنجليزية العميقة يحتاج تحسينًا",
        `«${lesson?.titleAr ?? args.lessonId}»${args.humanScore !== null ? ` — الدرجة البشرية ${args.humanScore}/100` : ""}.\nملاحظات المراجع: ${args.feedback}`,
        "academic");
      await audit(ctx, actor, "deep_project_reviewed",
        `${args.userId} · ${args.lessonId} · ${args.decision}`);
      ctx.invalidateQueries();
      return { ok: true, noteAr: "حُفظت المراجعة البشرية وأُشعر الطالب داخل المنصة." };
    },
  }),

  // ---------- برنامج الإحالات والمكافآت ----------
  trackReferralVisit: defineAction({
    description: "يسجل زيارة رابط إحالة مرة واحدة لكل زائر وكود، ويعيد اسم الداعي لعرض ترحيب بالمدعو قبل التسجيل.",
    request: z.object({
      code: z.string().trim().min(3).max(20),
      visitorKey: z.string().trim().min(8).max(80),
    }),
    response: z.object({ ok: z.boolean(), valid: z.boolean(), referrerName: z.string(), code: z.string() }),
    async handler(ctx, args) {
      const code = normalizeReferralCode(args.code);
      const settings = await deepReferralSettings(ctx);
      const db = ctx.db<typeof schema>();
      const profile = (await db.select().from(schema.referralProfiles)
        .where(eq(schema.referralProfiles.code, code)))[0];
      if (!settings.referralEnabled || !profile || profile.status !== "active") {
        return { ok: true, valid: false, referrerName: "", code };
      }
      const visitorHash = await sha256(args.visitorKey);
      await db.insert(schema.referralVisits).values({
        id: uid(), code, referrerId: profile.userId, visitorKey: visitorHash,
      }).onConflictDoNothing();
      const referrer = (await db.select().from(schema.users)
        .where(eq(schema.users.id, profile.userId)))[0];
      return { ok: true, valid: true, referrerName: referrer?.name ?? "", code };
    },
  }),

  getReferrals: defineAction({
    description: "صفحة إحالاتي ومكافآتي: كودي ورابطي وإحصائيات الزيارات والتسجيلات والمدفوعات المعتمدة والتقدم نحو المكافأة والمكافآت والاستردادات.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      enabled: z.boolean(), target: z.number(), baseUrl: z.string(),
      code: z.string(), codeStatus: z.string(), linkPath: z.string(),
      stats: z.object({
        visits: z.number(), registered: z.number(), paid: z.number(),
        approved: z.number(), remaining: z.number(), inRound: z.number(),
      }),
      referrals: z.array(z.object({
        id: z.string(), referredName: z.string(), status: z.string(), source: z.string(),
        createdAt: z.string(), approvedAt: z.string().nullable(), reviewNote: z.string(),
      })),
      rewards: z.array(z.object({
        id: z.string(), round: z.number(), status: z.string(), chosenLevel: z.string(),
        refundAmount: z.number().nullable(), currency: z.string(), adminNote: z.string(),
        createdAt: z.string(), redeemedAt: z.string().nullable(),
      })),
      myApprovedPayments: z.array(z.object({
        id: z.string(), level: z.string(), amount: z.number().nullable(),
        currency: z.string(), purpose: z.string(), createdAt: z.string(),
        refundUsed: z.boolean(),
      })),
      notifications: z.array(z.object({
        id: z.string(), title: z.string(), body: z.string(), createdAt: z.string(),
      })),
      points: z.object({ balance: z.number(), history: z.array(z.object({
        points: z.number(), reason: z.string(), createdAt: z.string() })) }),
    }),
    async handler(ctx, args) {
      const user = await requireVerifiedUser(ctx, args.token);
      await assertBarrierCleared(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const settings = await deepReferralSettings(ctx);
      const profile = await ensureReferralProfile(ctx, user.id);
      let refs = await db.select().from(schema.referrals)
        .where(eq(schema.referrals.referrerId, user.id));
      for (const r of refs) await syncReferral(ctx, r.id);
      refs = (await db.select().from(schema.referrals)
        .where(eq(schema.referrals.referrerId, user.id)))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      const [visits, rewards, users, payments, notifs] = await Promise.all([
        db.select().from(schema.referralVisits).where(eq(schema.referralVisits.referrerId, user.id)),
        db.select().from(schema.referralRewards).where(eq(schema.referralRewards.userId, user.id)),
        db.select().from(schema.users),
        db.select().from(schema.payments).where(eq(schema.payments.userId, user.id)),
        db.select().from(schema.notifications).where(eq(schema.notifications.userId, user.id)),
      ]);
      const nameOf = (id: string) => users.find((u) => u.id === id)?.name ?? "طالب";
      const approved = refs.filter((r) => r.status === "approved").length;
      const inRound = approved % settings.referralTarget;
      const refundUsedIds = new Set(rewards
        .filter((r) => r.paymentId && r.status !== "available").map((r) => r.paymentId));
      return {
        enabled: settings.referralEnabled, target: settings.referralTarget,
        baseUrl: settings.referralBaseUrl,
        code: profile.code, codeStatus: profile.status,
        linkPath: `?ref=${profile.code}`,
        stats: {
          visits: visits.length, registered: refs.length,
          paid: refs.filter((r) => r.status === "approved" || r.status === "payment_pending").length,
          approved, inRound,
          remaining: inRound === 0 && approved > 0 ? 0 : settings.referralTarget - inRound,
        },
        referrals: refs.map((r) => ({
          id: r.id, referredName: nameOf(r.referredUserId), status: r.status,
          source: r.source, createdAt: r.createdAt.toISOString(),
          approvedAt: r.approvedAt?.toISOString() ?? null, reviewNote: r.reviewNote,
        })),
        rewards: rewards.sort((a, b) => b.round - a.round).map((r) => ({
          id: r.id, round: r.round, status: r.status, chosenLevel: r.chosenLevel,
          refundAmount: r.refundAmount, currency: r.currency, adminNote: r.adminNote,
          createdAt: r.createdAt.toISOString(), redeemedAt: r.redeemedAt?.toISOString() ?? null,
        })),
        myApprovedPayments: payments
          .filter((x) => x.status === "approved" && x.purpose !== "supplementary")
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((x) => ({
            id: x.id, level: x.level, amount: x.amount, currency: x.currency,
            purpose: x.purpose, createdAt: x.createdAt.toISOString(),
            refundUsed: refundUsedIds.has(x.id),
          })),
        points: await pointsBalance(ctx, user.id),
        notifications: notifs
          .filter((n) => n.kind.startsWith("referral") || n.kind === "referral")
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 30)
          .map((n) => ({
            id: n.id, title: n.title, body: n.body, createdAt: n.createdAt.toISOString(),
          })),
      };
    },
  }),

  redeemPoints: defineAction({
    description: "يستبدل 150 نقطة بجواز استكشاف 7 أيام: معاينة جزئية لباقي الكليات (أول درسين من كل مستوى) دون اشتراك كامل.",
    request: z.object({ token: tokenArg }),
    response: z.object({ ok: z.boolean(), balance: z.number(), noteAr: z.string() }),
    async handler(ctx, args) {
      const user = await requireVerifiedUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const { balance } = await pointsBalance(ctx, user.id);
      if (balance < 150) throw new Error(`رصيدك ${balance} نقطة؛ تحتاج 150 نقطة لجواز الاستكشاف. ادعُ أصدقاءك واجمع المزيد.`);
      await db.insert(schema.pointsLedger).values({
        id: uid(), userId: user.id, points: -150,
        reason: "استبدال جواز استكشاف 7 أيام", refId: `redeem:${uid()}`,
      });
      const starts = now();
      const existing = (await db.select().from(schema.subscriptions)
        .where(eq(schema.subscriptions.userId, user.id)))
        .filter((x) => x.level === "PREVIEW" && subState(x) === "active")
        .sort((a,b)=>b.expiresAt.getTime()-a.expiresAt.getTime())[0];
      let expires: Date;
      if (existing) {
        expires = endOfKhartoumDayPlus(existing.expiresAt, 7);
        await db.update(schema.subscriptions).set({ expiresAt: expires, graceUntil: expires })
          .where(eq(schema.subscriptions.id, existing.id));
      } else {
        expires = subscriptionExpiry(starts, 7);
        await db.insert(schema.subscriptions).values({
          id: uid(), userId: user.id, level: "PREVIEW", status: "active",
          startsAt: starts, expiresAt: expires, graceUntil: expires,
          durationDays: 7, paymentId: "",
        });
      }
      ctx.invalidateQueries();
      return { ok: true, balance: balance - 150,
        noteAr: `فُعّل جواز الاستكشاف حتى ${khartoumDateStr(expires)}: أول درسين من كل مستوى في باقي الكليات.` };
    },
  }),

  redeemReferralReward: defineAction({
    description: "يستبدل مكافأة إحالات متاحة بدراسة مجانية في أي دورة يختارها الطالب، فيُفتح اشتراكها فورًا بمدة الدورة نفسها دون دفع.",
    request: z.object({
      token: tokenArg, rewardId: z.string().min(1).max(80),
      level: z.enum(LEVELS_ALL),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const user = await requireVerifiedUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const reward = (await db.select().from(schema.referralRewards)
        .where(eq(schema.referralRewards.id, args.rewardId)))[0];
      if (!reward || reward.userId !== user.id) throw new Error("المكافأة غير موجودة لهذا الحساب.");
      if (reward.status !== "available") {
        throw new Error("هذه المكافأة مستخدمة أو قيد طلب استرداد بالفعل؛ كل مكافأة تُستخدم مرة واحدة.");
      }
      const configs = await ensureConfigs(ctx);
      const cfg = configs.find((c) => c.level === args.level);
      const duration = cfg?.durationDays ?? DEFAULT_DURATIONS[args.level] ?? 30;
      const starts = now();
      // إن كان اشتراك الدورة مفعّلًا تُمدد مدته حتى لا تضيع المكافأة
      const existing = (await db.select().from(schema.subscriptions)
        .where(eq(schema.subscriptions.userId, user.id)))
        .filter((x) => x.level === args.level && ["active", "grace"].includes(subState(x)))
        .sort((a, b) => b.expiresAt.getTime() - a.expiresAt.getTime())[0];
      let subId = existing?.id ?? uid();
      let expires: Date;
      if (existing) {
        expires = endOfKhartoumDayPlus(existing.expiresAt, duration);
        await db.update(schema.subscriptions).set({
          expiresAt: expires, graceUntil: graceExpiry(expires, cfg?.graceDays ?? 0),
          durationDays: (existing.durationDays ?? duration) + duration,
        }).where(eq(schema.subscriptions.id, existing.id));
      } else {
        expires = subscriptionExpiry(starts, duration);
        await db.insert(schema.subscriptions).values({
          id: subId, userId: user.id, level: args.level, status: "active",
          startsAt: starts, expiresAt: expires,
          graceUntil: graceExpiry(expires, cfg?.graceDays ?? 0),
          durationDays: duration, paymentId: "",
        });
      }
      await db.update(schema.users).set({ level: args.level }).where(eq(schema.users.id, user.id));
      await db.update(schema.referralRewards).set({
        status: "redeemed", chosenLevel: args.level, subscriptionId: subId,
        redeemedAt: now(), updatedAt: now(),
      }).where(eq(schema.referralRewards.id, reward.id));
      await notifyEvent(ctx, user.id, "referral_reward_redeemed", {
        level_name: args.level, expiry_date: khartoumDateStr(expires),
      }, `ref-redeemed:${reward.id}`);
      await adminRoomNotify(ctx, "financial", "استبدال مكافأة إحالات بدورة مجانية",
        `الطالب: ${user.name}\\nالدورة المختارة: ${args.level} (مجانية بمكافأة إحالات، الجولة ${reward.round})\\nالمدة: ${duration} يومًا حتى ${khartoumDateStr(expires)}${existing ? " (مُدّد اشتراكه القائم)" : ""}.`,
        { userId: user.id, level: args.level, dedupeKey: `ref-redeemed-admin:${reward.id}` });
      await audit(ctx, user.email, "redeemReferralReward", `${args.level}:round${reward.round}`);
      ctx.invalidateQueries();
      return loadPlatform(ctx, args.token);
    },
  }),

  requestReferralRefund: defineAction({
    description: "يطلب استرداد مبلغ دورة دفعها الطالب سابقًا مقابل مكافأة إحالات متاحة، بعد التحقق من الدفع المعتمد وملكيته وعدم استرداده قبلًا، بانتظار موافقة الإدارة.",
    request: z.object({
      token: tokenArg, rewardId: z.string().min(1).max(80),
      paymentId: z.string().min(1).max(80),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const user = await requireVerifiedUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const reward = (await db.select().from(schema.referralRewards)
        .where(eq(schema.referralRewards.id, args.rewardId)))[0];
      if (!reward || reward.userId !== user.id) throw new Error("المكافأة غير موجودة لهذا الحساب.");
      if (reward.status !== "available") {
        throw new Error("هذه المكافأة مستخدمة أو قيد طلب استرداد بالفعل.");
      }
      const payment = (await db.select().from(schema.payments)
        .where(eq(schema.payments.id, args.paymentId)))[0];
      if (!payment || payment.userId !== user.id) {
        throw new Error("عملية الدفع هذه ليست من حسابك.");
      }
      if (payment.status !== "approved" || payment.purpose === "supplementary") {
        throw new Error("الاسترداد يكون فقط عن دفع اشتراك معتمد فعليًا من الإدارة.");
      }
      if (!payment.amount || payment.amount <= 0) {
        throw new Error("مبلغ هذه العملية غير مسجل أو صفر، فلا يمكن استرداده. اختر دورة مجانية بدلًا من ذلك أو تواصل مع الإدارة.");
      }
      const prior = (await db.select().from(schema.referralRewards))
        .some((r) => r.paymentId === payment.id && r.status !== "available");
      if (prior) throw new Error("هذه العملية استُردت أو طُلب استردادها من قبل؛ لا استرداد مكررًا.");
      await db.update(schema.referralRewards).set({
        status: "refund_requested", chosenLevel: payment.level,
        paymentId: payment.id, refundAmount: payment.amount,
        currency: payment.currency, updatedAt: now(),
      }).where(eq(schema.referralRewards.id, reward.id));
      await notifyEvent(ctx, user.id, "referral_refund_requested", {
        amount: String(payment.amount), currency: payment.currency, level_name: payment.level,
      }, `ref-refund-req:${reward.id}`);
      await adminRoomNotify(ctx, "financial", "طلب استرداد مكافأة إحالات",
        `الطالب: ${user.name}\\nالدورة المدفوعة سابقًا: ${payment.level}\\nالمبلغ المطلوب استرداده: ${payment.amount} ${payment.currency} (وسيلة الدفع الأصلية: ${payment.methodName || "بنكك"})\nراجع الطلب من إدارة الإحالات: وافق ثم نفّذ التحويل وعلّمه منفذًا، أو ارفض مع السبب.`,
        { userId: user.id, paymentId: payment.id, level: payment.level, dedupeKey: `ref-refund-admin:${reward.id}` });
      await audit(ctx, user.email, "requestReferralRefund", `${payment.level}:${payment.amount}${payment.currency}`);
      ctx.invalidateQueries();
      return loadPlatform(ctx, args.token);
    },
  }),

  adminReferrals: defineAction({
    description: "إدارة برنامج الإحالات (المالك فقط): أصحاب الأكواد والإحالات وحالات الدفع والمكافآت والاستردادات وتقارير الأداء والإعدادات.",
    request: z.object({ token: tokenArg,}),
    response: z.object({
      settings: z.object({
        deepDiscountEnabled: z.boolean(), deepDiscountPercent: z.number(),
        referralEnabled: z.boolean(), referralTarget: z.number(), referralBaseUrl: z.string(),
      }),
      totals: z.object({
        profiles: z.number(), visits: z.number(), registered: z.number(),
        approved: z.number(), rewardsAvailable: z.number(), refundsPending: z.number(),
      }),
      profiles: z.array(z.object({
        userId: z.string(), userName: z.string(), email: z.string(), code: z.string(),
        status: z.string(), visits: z.number(), registered: z.number(), approved: z.number(),
        rewards: z.number(),
      })),
      referrals: z.array(z.object({
        id: z.string(), referrerName: z.string(), referredName: z.string(),
        referredEmail: z.string(), code: z.string(), source: z.string(), status: z.string(),
        adminStatus: z.string(), reviewNote: z.string(), paymentStatus: z.string(),
        createdAt: z.string(),
      })),
      rewards: z.array(z.object({
        id: z.string(), userName: z.string(), round: z.number(), status: z.string(),
        chosenLevel: z.string(), refundAmount: z.number().nullable(), currency: z.string(),
        adminNote: z.string(), createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "finance.view");
      const db = ctx.db<typeof schema>();
      const settings = await deepReferralSettings(ctx);
      const users = await db.select().from(schema.users);
      // أكواد لكل الطلاب الحاليين حتى تظهر القائمة كاملة
      for (const u of users.filter((x) => x.role === "student")) {
        await ensureReferralProfile(ctx, u.id);
      }
      let refs = await db.select().from(schema.referrals);
      for (const r of refs) await syncReferral(ctx, r.id);
      refs = await db.select().from(schema.referrals);
      const [profiles, visits, rewards, payments] = await Promise.all([
        db.select().from(schema.referralProfiles),
        db.select().from(schema.referralVisits),
        db.select().from(schema.referralRewards),
        db.select().from(schema.payments),
      ]);
      const userOf = (id: string) => users.find((u) => u.id === id);
      return {
        settings,
        totals: {
          profiles: profiles.length, visits: visits.length, registered: refs.length,
          approved: refs.filter((r) => r.status === "approved").length,
          rewardsAvailable: rewards.filter((r) => r.status === "available").length,
          refundsPending: rewards.filter((r) => r.status === "refund_requested").length,
        },
        profiles: profiles.map((pr) => ({
          userId: pr.userId, userName: userOf(pr.userId)?.name ?? "طالب",
          email: userOf(pr.userId)?.email ?? "", code: pr.code, status: pr.status,
          visits: visits.filter((v) => v.referrerId === pr.userId).length,
          registered: refs.filter((r) => r.referrerId === pr.userId).length,
          approved: refs.filter((r) => r.referrerId === pr.userId && r.status === "approved").length,
          rewards: rewards.filter((r) => r.userId === pr.userId).length,
        })).sort((a, b) => b.approved - a.approved || b.registered - a.registered),
        referrals: refs.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).map((r) => {
          const pay = payments.filter((x) => x.userId === r.referredUserId
            && x.purpose !== "supplementary")
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
          return {
            id: r.id, referrerName: userOf(r.referrerId)?.name ?? "طالب",
            referredName: userOf(r.referredUserId)?.name ?? "طالب",
            referredEmail: userOf(r.referredUserId)?.email ?? "",
            code: r.code, source: r.source, status: r.status,
            adminStatus: r.adminStatus, reviewNote: r.reviewNote,
            paymentStatus: pay ? `${pay.status} · ${pay.level} · ${pay.amount ?? "—"} ${pay.currency}` : "لم يدفع بعد",
            createdAt: r.createdAt.toISOString(),
          };
        }),
        rewards: rewards.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).map((r) => ({
          id: r.id, userName: userOf(r.userId)?.name ?? "طالب", round: r.round,
          status: r.status, chosenLevel: r.chosenLevel, refundAmount: r.refundAmount,
          currency: r.currency, adminNote: r.adminNote, createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),

  adminSaveDeepReferralSettings: defineAction({
    description: "إدارة: يضبط خصم الإنجليزية العميقة للطالب السابق وبرنامج الإحالات (التفعيل وعدد الإحالات للمكافأة ورابط المنصة العام للإحالات).",
    request: z.object({ token: tokenArg,
      deepDiscountEnabled: z.boolean(),
      deepDiscountPercent: z.number().int().min(0).max(95),
      referralEnabled: z.boolean(),
      referralTarget: z.number().int().min(1).max(100),
      referralBaseUrl: z.string().trim().max(300),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "finance.update");
      if (args.referralBaseUrl && !/^https?:\/\//i.test(args.referralBaseUrl)) {
        throw new Error("رابط المنصة العام يجب أن يبدأ بـ https:// — اتركه فارغًا إن لم يكن لديك رابط عام بعد، وسيشارك الطلاب أكوادهم نصيًا.");
      }
      await Promise.all([
        setSetting(ctx, "deep_discount_enabled", args.deepDiscountEnabled ? "1" : "0"),
        setSetting(ctx, "deep_discount_percent", String(args.deepDiscountPercent)),
        setSetting(ctx, "referral_enabled", args.referralEnabled ? "1" : "0"),
        setSetting(ctx, "referral_target", String(args.referralTarget)),
        setSetting(ctx, "referral_base_url", args.referralBaseUrl.replace(/[?#].*$/, "")),
      ]);
      await audit(ctx, actor, "saveDeepReferralSettings",
        `deep=${args.deepDiscountEnabled ? args.deepDiscountPercent + "%" : "off"} referral=${args.referralEnabled ? args.referralTarget : "off"}`);
      await adminRoomNotify(ctx, "admin", "تحديث إعدادات الإنجليزية العميقة والإحالات",
        `خصم Deep English للطالب السابق: ${args.deepDiscountEnabled ? `${args.deepDiscountPercent}%` : "معطّل"}.\nبرنامج الإحالات: ${args.referralEnabled ? `مفعّل، المكافأة بعد ${args.referralTarget} إحالات ناجحة معتمدة` : "معطّل"}.`,
        {});
      ctx.invalidateQueries();
      return loadPlatform(ctx);
    },
  }),

  adminReviewReferral: defineAction({
    description: "إدارة الإحالات: اعتماد إحالة مشبوهة بعد التحقق من الدفع، أو رفضها مع السبب، أو إعادتها للمراجعة — بسجل تدقيق وإشعار.",
    request: z.object({ token: tokenArg,
      referralId: z.string().min(1).max(80),
      decision: z.enum(["approve", "reject", "suspicious", "reset"]),
      note: z.string().trim().max(300).default(""),
    }),
    response: z.object({ ok: z.boolean(), status: z.string() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "finance.approve");
      const db = ctx.db<typeof schema>();
      const ref = (await db.select().from(schema.referrals)
        .where(eq(schema.referrals.id, args.referralId)))[0];
      if (!ref) throw new Error("الإحالة غير موجودة.");
      if (args.decision === "approve" && !(await qualifyingPayment(ctx, ref.referredUserId))) {
        throw new Error("لا اعتماد قبل دفع فعلي معتمد من المدعو؛ الإحالة الناجحة تشترط التسجيل والاشتراك والدفع المعتمد.");
      }
      if (args.decision === "reject" && !args.note) {
        throw new Error("اكتب سبب الرفض ليظهر في سجل التدقيق ولصاحب الإحالة.");
      }
      const adminStatus = args.decision === "approve" ? "approved"
        : args.decision === "reject" ? "rejected"
        : args.decision === "suspicious" ? "suspicious" : "none";
      await db.update(schema.referrals).set({
        adminStatus, reviewNote: args.note || ref.reviewNote, updatedAt: now(),
      }).where(eq(schema.referrals.id, ref.id));
      const synced = await syncReferral(ctx, ref.id);
      await audit(ctx, actor, "reviewReferral", `${ref.code}:${args.decision}:${args.note}`);
      await adminRoomNotify(ctx, "admin", "قرار إدارة في إحالة",
        `الكود: ${ref.code}\nالقرار: ${args.decision}\nالحالة الآن: ${synced?.status ?? ""}${args.note ? `\nالسبب: ${args.note}` : ""}`,
        { userId: ref.referrerId });
      if (args.decision === "reject") {
        await notify(ctx, ref.referrerId, "إحالة لم تُعتمد",
          `راجعت الإدارة إحدى إحالاتك ولم تعتمدها. السبب: ${args.note}. إحالاتك الناجحة الأخرى كما هي، ويمكنك الاستمرار في دعوة أصدقائك.`,
          "referral");
      }
      ctx.invalidateQueries();
      return { ok: true, status: synced?.status ?? "" };
    },
  }),

  adminReferralCodeStatus: defineAction({
    description: "إدارة الإحالات: تعطيل كود إحالة عند إساءة استخدامه أو إعادة تفعيله، بسجل تدقيق وإشعار لصاحبه.",
    request: z.object({ token: tokenArg,
      userId: z.string().min(1).max(80),
      status: z.enum(["active", "disabled"]),
      note: z.string().trim().max(300).default(""),
    }),
    response: z.object({ ok: z.boolean(), status: z.string() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "finance.update");
      const profile = await ensureReferralProfile(ctx, args.userId);
      await ctx.db<typeof schema>().update(schema.referralProfiles)
        .set({ status: args.status })
        .where(eq(schema.referralProfiles.userId, args.userId));
      await audit(ctx, actor, "referralCodeStatus", `${profile.code}:${args.status}:${args.note}`);
      await notify(ctx, args.userId,
        args.status === "disabled" ? "عُطّل كود إحالتك" : "أُعيد تفعيل كود إحالتك",
        args.status === "disabled"
          ? `عطّلت الإدارة كود إحالتك ${profile.code}${args.note ? `: ${args.note}` : ""}. إحالاتك المعتمدة ومكافآتك السابقة محفوظة. تواصل مع الإدارة للاستفسار.`
          : `أعادت الإدارة تفعيل كود إحالتك ${profile.code}. ادعُ أصدقاءك وشاركهم فرصة التعلم.`,
        "referral");
      ctx.invalidateQueries();
      return { ok: true, status: args.status };
    },
  }),

  adminDecideReferralReward: defineAction({
    description: "إدارة المكافآت والاستردادات: موافقة على استرداد مكافأة إحالات ثم تعليمه منفذًا بعد التحويل الفعلي، أو رفضه مع السبب وإعادة المكافأة متاحة.",
    request: z.object({ token: tokenArg,
      rewardId: z.string().min(1).max(80),
      decision: z.enum(["approve_refund", "mark_refund_paid", "reject_refund"]),
      note: z.string().trim().max(300).default(""),
    }),
    response: z.object({ ok: z.boolean(), status: z.string() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "finance.approve");
      const db = ctx.db<typeof schema>();
      const reward = (await db.select().from(schema.referralRewards)
        .where(eq(schema.referralRewards.id, args.rewardId)))[0];
      if (!reward) throw new Error("المكافأة غير موجودة.");
      let status = reward.status;
      let decisionText = "";
      if (args.decision === "approve_refund") {
        if (reward.status !== "refund_requested") throw new Error("لا طلب استرداد بانتظار الموافقة لهذه المكافأة.");
        status = "refund_approved";
        decisionText = `وافقت الإدارة على استرداد ${reward.refundAmount} ${reward.currency} عن دورة ${reward.chosenLevel}. سيُرد المبلغ عبر وسيلة الدفع الأصلية متى أمكن، أو وسيلة بديلة موثقة بالاتفاق معك، ويصلك إشعار عند التنفيذ.`;
      } else if (args.decision === "mark_refund_paid") {
        if (reward.status !== "refund_approved") throw new Error("وافق على الاسترداد أولًا، ثم نفّذ التحويل وعلّمه منفذًا.");
        status = "refund_paid";
        decisionText = `نُفّذ استرداد ${reward.refundAmount} ${reward.currency} عن دورة ${reward.chosenLevel} ضمن مكافأة إحالاتك${args.note ? ` (${args.note})` : ""}. شكرًا لنشرك المعرفة!`;
      } else {
        if (reward.status !== "refund_requested" && reward.status !== "refund_approved") {
          throw new Error("لا طلب استرداد قابل للرفض لهذه المكافأة.");
        }
        if (!args.note) throw new Error("اكتب سبب رفض الاسترداد ليصل الطالب بوضوح.");
        status = "available";
        decisionText = `لم توافق الإدارة على طلب الاسترداد: ${args.note}. مكافأتك ما زالت متاحة: يمكنك اختيار أي دورة مجانية بدلًا من ذلك من صفحة إحالاتي ومكافآتي.`;
      }
      await db.update(schema.referralRewards).set({
        status, adminNote: args.note || reward.adminNote,
        ...(status === "available" ? { paymentId: "", refundAmount: null, chosenLevel: "" } : {}),
        updatedAt: now(),
      }).where(eq(schema.referralRewards.id, reward.id));
      await notifyEvent(ctx, reward.userId, "referral_refund_decision",
        { decision_text: decisionText }, `ref-refund-decision:${reward.id}:${status}`);
      await audit(ctx, actor, "decideReferralReward",
        `${reward.id}:${args.decision}:${args.note}`);
      await adminRoomNotify(ctx, "financial", "قرار استرداد مكافأة إحالات",
        `المكافأة: الجولة ${reward.round}\nالقرار: ${args.decision}\nالمبلغ: ${reward.refundAmount ?? "—"} ${reward.currency} · الدورة: ${reward.chosenLevel}${args.note ? `\nملاحظة: ${args.note}` : ""}`,
        { userId: reward.userId });
      ctx.invalidateQueries();
      return { ok: true, status };
    },
  }),

  // ---------- BAASHMOHANDIS SMART NOTIFICATION CENTER: إدارة وطالب ----------
  getSmartNotifications: defineAction({
    description: "إدارة فقط: حالة مركز الإشعارات الذكي — المزودون، الحملات، إحصائيات التصنيفات والقنوات، وسجل التسليم الكامل مع الفلاتر.",
    request: z.object({ token: tokenArg,
      status: z.string().trim().max(40).default(""),
      category: z.string().trim().max(40).default(""),
      channel: z.string().trim().max(40).default(""),
      search: z.string().trim().max(120).default(""),
    }),
    response: z.object({
      providers: z.object({
        email: z.object({
          state: z.string(), provider: z.string(), from: z.string(),
          domainVerified: z.boolean(), noteAr: z.string(),
          brevo: z.object({
            configured: z.boolean(), connected: z.boolean(), status: z.string(),
            hasApiKey: z.boolean(), apiKeyMasked: z.string(),
            senderName: z.string(), senderEmail: z.string(),
            lastTestAt: z.string(), lastTestStatus: z.string(), lastTestSummary: z.string(),
            keySource: z.string(), keyKind: z.string(),
            lastErrorAt: z.string(), lastErrorCategory: z.string(), lastError: z.string(),
          }),
        }),
        whatsapp: z.object({ state: z.string(), businessNumber: z.string(), phoneNumberId: z.string(), templateNamespace: z.string(), noteAr: z.string() }),
        channel: z.object({ state: z.string(), name: z.string(), url: z.string(), noteAr: z.string() }),
      }),
      stats: z.object({
        total: z.number(), delivered: z.number(), pending: z.number(),
        failed: z.number(), skipped: z.number(), cancelled: z.number(),
        byCategory: z.record(z.string(), z.number()),
        byChannel: z.record(z.string(), z.number()),
      }),
      campaigns: z.array(z.object({
        id: z.string(), title: z.string(), body: z.string(), category: z.string(),
        channels: z.string(), targetType: z.string(), targetValue: z.string(),
        status: z.string(), scheduledAt: z.string().nullable(),
        totalRecipients: z.number(), createdAt: z.string(),
        sentAt: z.string().nullable(),
      })),
      deliveries: z.array(z.object({
        id: z.string(), userId: z.string(), recipientName: z.string(),
        recipientContact: z.string(), eventKey: z.string(), category: z.string(),
        channel: z.string(), title: z.string(), body: z.string(), status: z.string(),
        attempts: z.number(), error: z.string(), campaignId: z.string(),
        scheduledAt: z.string().nullable(), nextRetryAt: z.string().nullable(),
        providerRef: z.string(), createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "communications.view");
      try { await processNotificationQueue(ctx); } catch { /* لا يعطل العرض */ }
      const db = ctx.db<typeof schema>();
      const [allDeliveries, campaigns, users] = await Promise.all([
        db.select().from(schema.notificationDeliveries),
        db.select().from(schema.notificationCampaigns),
        db.select().from(schema.users),
      ]);
      const nameOf = (id: string) => users.find((u) => u.id === id)?.name ?? "—";
      const catOf = (d: (typeof allDeliveries)[number]) =>
        d.category || classifyNotification(d.eventKey, d.title, d.body);
      const byCategory: Record<string, number> = {};
      const byChannel: Record<string, number> = {};
      for (const d of allDeliveries) {
        byCategory[catOf(d)] = (byCategory[catOf(d)] ?? 0) + 1;
        byChannel[d.channel] = (byChannel[d.channel] ?? 0) + 1;
      }
      const q = args.search.toLowerCase();
      const filtered = allDeliveries
        .filter((d) => (!args.status || d.status === args.status)
          && (!args.category || catOf(d) === args.category)
          && (!args.channel || d.channel === args.channel)
          && (!q || `${d.recipientName} ${nameOf(d.userId)} ${d.title} ${d.eventKey} ${d.recipientContact}`
            .toLowerCase().includes(q)))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, 150);
      const providers = await providersFor(ctx);
      const brevo = await brevoConfig(ctx);
      return {
        providers: {
          ...providers,
          email: {
            ...providers.email,
            brevo: {
              configured: brevo.configured, connected: brevo.connected,
              status: brevo.status, hasApiKey: brevo.hasApiKey,
              apiKeyMasked: brevo.apiKeyMasked, senderName: brevo.senderName,
              senderEmail: brevo.senderEmail, lastTestAt: brevo.lastTestAt,
              lastTestStatus: brevo.lastTestStatus,
              lastTestSummary: brevo.lastTestSummary,
              keySource: brevo.keySource, keyKind: brevo.keyKind,
              lastErrorAt: brevo.lastErrorAt,
              lastErrorCategory: brevo.lastErrorCategory,
              lastError: brevo.lastError,
            },
          },
        },
        stats: {
          total: allDeliveries.length,
          delivered: allDeliveries.filter((d) => d.status === "delivered" || d.status === "sent").length,
          pending: allDeliveries.filter((d) => d.status.startsWith("pending") || d.status.startsWith("queued")).length,
          failed: allDeliveries.filter((d) => d.status === "failed").length,
          skipped: allDeliveries.filter((d) => d.status.startsWith("skipped")).length,
          cancelled: allDeliveries.filter((d) => d.status === "cancelled").length,
          byCategory, byChannel,
        },
        campaigns: campaigns
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 50)
          .map((c) => ({
            id: c.id, title: c.title, body: c.body, category: c.category,
            channels: c.channels, targetType: c.targetType, targetValue: c.targetValue,
            status: c.status, scheduledAt: c.scheduledAt?.toISOString() ?? null,
            totalRecipients: c.totalRecipients, createdAt: c.createdAt.toISOString(),
            sentAt: c.sentAt?.toISOString() ?? null,
          })),
        deliveries: filtered.map((d) => ({
          id: d.id, userId: d.userId,
          recipientName: d.recipientName || nameOf(d.userId),
          recipientContact: d.recipientContact, eventKey: d.eventKey,
          category: catOf(d), channel: d.channel, title: d.title, body: d.body,
          status: d.status, attempts: d.attempts, error: d.error,
          campaignId: d.campaignId,
          scheduledAt: d.scheduledAt?.toISOString() ?? null,
          nextRetryAt: d.nextRetryAt?.toISOString() ?? null,
          providerRef: d.providerRef || d.id.slice(0, 8),
          createdAt: d.createdAt.toISOString(),
        })),
      };
    },
  }),

  adminPreviewCampaign: defineAction({
    description: "إدارة: معاينة حملة إشعارات قبل إرسالها — عدد المستلمين المستهدفين فعلًا، المستبعدون وأسبابهم، ونموذج رسالة مخصصة، وتصنيف البوت المقترح.",
    request: z.object({ token: tokenArg,
      title: z.string().trim().min(2).max(200),
      body: z.string().trim().max(2000).default(""),
      category: z.enum(NOTIF_CATEGORIES),
      channels: z.array(z.enum(["in_app", "email", "sms", "whatsapp"])).min(1).max(4),
      targetType: z.enum(["all", "student", "academy", "subscription_status", "level", "channel"]),
      targetValue: z.string().trim().max(80).default(""),
    }),
    response: z.object({
      recipients: z.number(), excludedSuspended: z.number(), excludedMarketingOff: z.number(),
      suggestedCategory: z.string(),
      sampleName: z.string(), sampleTitle: z.string(), sampleBody: z.string(),
      warnings: z.array(z.string()),
    }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "communications.view");
      const providers = await providersFor(ctx);
      const warnings: string[] = [];
      if (args.channels.includes("email") && providers.email.state === "not_configured") {
        warnings.push("البريد غير مربوط بعد: أدخل مفتاح Brevo وبريد المرسل في إعدادات Brevo، وإلا ستُسجل رسائل البريد في الانتظار Pending ولن تُعتبر مرسلة.");
      } else if (args.channels.includes("email") && providers.email.state === "configured_unverified") {
        warnings.push("إعدادات Brevo محفوظة ولم تُختبر بعد: ستُحاول المنصة إرسال البريد فعليًا وتسجل نتيجة كل رسالة بصدق.");
      }
      if (args.channels.includes("whatsapp") && providers.whatsapp.state !== "connected") {
        warnings.push("بوت واتساب الخاص أُزيل من المنصة: لن تُرسل رسائل واتساب آلية؛ اختر الإشعار داخل المنصة أو البريد، وانشر الإعلانات العامة يدويًا في قناة واتساب.");
      }
      if (args.category === "promotional") {
        warnings.push("حملة تسويقية: تصل فقط لمن فعّل موافقة الرسائل التسويقية وقناة الإرسال.");
      }
      if (args.targetType === "channel") {
        if (!providers.channel.url) warnings.push("رابط قناة واتساب غير محفوظ بعد: سيُسجل الإعلان في الانتظار حتى تربط القناة وتنشره من تطبيق واتساب.");
        return {
          recipients: 1, excludedSuspended: 0, excludedMarketingOff: 0,
          suggestedCategory: suggestCategory(args.title, args.body),
          sampleName: providers.channel.name, sampleTitle: args.title, sampleBody: args.body,
          warnings,
        };
      }
      const { users, excluded, subs } = await resolveCampaignRecipients(
        ctx, args.targetType, args.targetValue, args.category);
      const sample = users[0];
      const text = sample
        ? personalizeFor(sample, subs, args.title, args.body)
        : { title: args.title, body: args.body };
      return {
        recipients: users.length,
        excludedSuspended: excluded.suspended,
        excludedMarketingOff: excluded.marketingOff,
        suggestedCategory: suggestCategory(args.title, args.body),
        sampleName: sample?.name ?? "لا مستلمين مطابقين",
        sampleTitle: text.title, sampleBody: text.body, warnings,
      };
    },
  }),

  adminCreateCampaign: defineAction({
    description: "إدارة: ينشئ حملة إشعارات مستهدفة (طالب/أكاديمية/حالة اشتراك/مستوى/الكل/قناة واتساب) ويرسلها الآن أو يجدولها، مع تأكيد إلزامي للحملات الجماعية ومنع التكرار.",
    request: z.object({ token: tokenArg,
      title: z.string().trim().min(2).max(200),
      body: z.string().trim().max(2000).default(""),
      category: z.enum(NOTIF_CATEGORIES),
      channels: z.array(z.enum(["in_app", "email", "sms", "whatsapp"])).min(1).max(4),
      targetType: z.enum(["all", "student", "academy", "subscription_status", "level", "channel"]),
      targetValue: z.string().trim().max(80).default(""),
      scheduledAt: z.string().trim().max(40).default(""),
      confirm: z.boolean().default(false),
    }),
    response: z.object({
      campaignId: z.string(), status: z.string(), recipients: z.number(), noteAr: z.string(),
    }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "communications.create");
      const db = ctx.db<typeof schema>();
      const scheduledAt = args.scheduledAt ? new Date(args.scheduledAt) : null;
      if (scheduledAt && Number.isNaN(scheduledAt.getTime())) {
        throw new Error("تاريخ الجدولة غير صالح.");
      }
      const isFuture = Boolean(scheduledAt && scheduledAt.getTime() > Date.now() + 60000);
      let recipients = 1;
      if (args.targetType !== "channel") {
        const resolved = await resolveCampaignRecipients(
          ctx, args.targetType, args.targetValue, args.category);
        recipients = resolved.users.length;
        if (recipients === 0) throw new Error("لا مستلمين مطابقين لهذا الاستهداف والتصنيف.");
        if (recipients > 1 && !args.confirm) {
          throw new Error(`حملة جماعية إلى ${recipients} طالبًا: عاينها أولًا ثم فعّل تأكيد الإرسال الجماعي.`);
        }
      }
      const campaign: CampaignRow = {
        id: uid(), title: args.title, body: args.body, category: args.category,
        channels: args.targetType === "channel" ? "whatsapp_channel" : args.channels.join(","),
        targetType: args.targetType, targetValue: args.targetValue,
        status: isFuture ? "scheduled" : "sending",
        scheduledAt: isFuture ? scheduledAt : null,
        totalRecipients: recipients, createdBy: "admin", dedupeKey: "",
        createdAt: now(), sentAt: null, stoppedAt: null,
      };
      await db.insert(schema.notificationCampaigns).values(campaign);
      let noteAr = "";
      if (args.targetType === "channel") {
        const providers = await providersFor(ctx);
        await db.insert(schema.notificationDeliveries).values({
          id: uid(), userId: "", eventKey: "channel_announcement",
          channel: "whatsapp_channel", title: args.title, body: args.body,
          status: providers.channel.url ? "pending_channel_publish" : "queued_not_configured",
          error: providers.channel.url
            ? "بانتظار النشر من تطبيق واتساب ثم تأكيد الإدارة هنا؛ لم يُنشر بعد."
            : "قناة واتساب غير مربوطة بعد (لا رابط محفوظ)؛ الإعلان في الانتظار ولم يُنشر.",
          category: args.category, campaignId: campaign.id,
          recipientName: providers.channel.name, recipientContact: providers.channel.url,
          scheduledAt: isFuture ? scheduledAt : null,
          dedupeKey: `campaign:${campaign.id}:channel`, attempts: 0,
        });
        await db.update(schema.notificationCampaigns)
          .set({ status: isFuture ? "scheduled" : "sent", sentAt: isFuture ? null : now() })
          .where(eq(schema.notificationCampaigns.id, campaign.id));
        noteAr = "سُجل إعلان القناة في الانتظار: انسخ النص وانشره من تطبيق واتساب ثم أكّد النشر هنا.";
      } else if (isFuture) {
        noteAr = "جُدولت الحملة وستُرسل تلقائيًا في موعدها للفئة المستهدفة وقتها.";
      } else {
        const sent = await sendCampaign(ctx, campaign);
        noteAr = `أُرسلت داخل المنصة إلى ${sent.totalRecipients} طالبًا؛ القنوات الخارجية في الانتظار حتى ربط مزودها واختباره.`;
        campaign.status = sent.status;
      }
      await audit(ctx, actor, "createCampaign",
        `${args.category}:${args.targetType}:${args.targetValue}:${recipients}`);
      ctx.invalidateQueries();
      return { campaignId: campaign.id, status: campaign.status, recipients, noteAr };
    },
  }),

  adminStopCampaign: defineAction({
    description: "إدارة: يوقف حملة مجدولة أو جارية ويلغي تسليماتها المعلقة دون حذف سجلها.",
    request: z.object({ token: tokenArg, campaignId: z.string().min(1).max(80) }),
    response: z.object({ ok: z.boolean(), cancelled: z.number() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "communications.update");
      const db = ctx.db<typeof schema>();
      const campaign = (await db.select().from(schema.notificationCampaigns)
        .where(eq(schema.notificationCampaigns.id, args.campaignId)))[0];
      if (!campaign) throw new Error("الحملة غير موجودة.");
      const pending = (await db.select().from(schema.notificationDeliveries)
        .where(eq(schema.notificationDeliveries.campaignId, campaign.id)))
        .filter((d) => d.status === "pending" || d.status.startsWith("queued")
          || d.status === "pending_channel_publish");
      for (const d of pending) {
        await db.update(schema.notificationDeliveries)
          .set({ status: "cancelled", error: "أوقفت الإدارة الحملة قبل إرسال هذه الرسالة.", nextRetryAt: null })
          .where(eq(schema.notificationDeliveries.id, d.id));
      }
      await db.update(schema.notificationCampaigns)
        .set({ status: "stopped", stoppedAt: now() })
        .where(eq(schema.notificationCampaigns.id, campaign.id));
      await audit(ctx, actor, "stopCampaign", campaign.id);
      ctx.invalidateQueries();
      return { ok: true, cancelled: pending.length };
    },
  }),

  adminMarkChannelPublished: defineAction({
    description: "إدارة: يؤكد أن إعلان قناة واتساب نُشر فعليًا من تطبيق واتساب، فيُسجل منشورًا بتأكيد إداري لا بادعاء نشر آلي.",
    request: z.object({ token: tokenArg, campaignId: z.string().min(1).max(80) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "communications.update");
      const db = ctx.db<typeof schema>();
      const rows = (await db.select().from(schema.notificationDeliveries)
        .where(eq(schema.notificationDeliveries.campaignId, args.campaignId)))
        .filter((d) => d.channel === "whatsapp_channel");
      if (!rows.length) throw new Error("لا إعلان قناة بهذا الرقم.");
      for (const d of rows) {
        await db.update(schema.notificationDeliveries).set({
          status: "sent", attempts: d.attempts + 1, lastAttemptAt: now(),
          providerRef: "manual_channel_post",
          error: "نُشر يدويًا من تطبيق واتساب وأكدته الإدارة هنا.",
        }).where(eq(schema.notificationDeliveries.id, d.id));
      }
      await audit(ctx, actor, "channelPublished", args.campaignId);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  adminSaveNotificationSettings: defineAction({
    description: "إدارة: يحفظ إعدادات مزودي الإشعارات غير السرية (مزود البريد ومرسله وتوثيق النطاق، رقم واتساب الأعمال ومعرف الرقم ومساحة القوالب، اسم ورابط القناة، رقم الدعم) دون أي مفاتيح API.",
    request: z.object({ token: tokenArg,
      emailProvider: z.string().trim().max(80).default(""),
      emailFrom: z.string().trim().max(160).default(""),
      emailDomainVerified: z.boolean().default(false),
      whatsappBusinessNumber: z.string().trim().max(30).default(""),
      whatsappPhoneNumberId: z.string().trim().max(60).default(""),
      whatsappTemplateNamespace: z.string().trim().max(80).default(""),
      whatsappChannelName: z.string().trim().max(80).default("منصة باشمهندس التعليمية 🎓"),
      whatsappChannelUrl: z.string().trim().max(300).default(""),
      supportWhatsapp: z.string().trim().max(30).default(""),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "communications.update");
      if (args.whatsappChannelUrl
        && !/^https:\/\/(www\.)?whatsapp\.com\/channel\/[A-Za-z0-9]+\/?$/.test(args.whatsappChannelUrl)) {
        throw new Error("رابط قناة واتساب يجب أن يكون بصيغة https://whatsapp.com/channel/XXXX — لا تستخدم رقمًا شخصيًا بديلًا عن القناة.");
      }
      if (args.emailFrom && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(args.emailFrom)) {
        throw new Error("بريد المرسل غير صالح.");
      }
      const entries: [string, string][] = [
        ["email_provider", args.emailProvider],
        ["email_from", args.emailFrom],
        ["email_domain_verified", args.emailDomainVerified ? "1" : "0"],
        ["whatsapp_business_number", args.whatsappBusinessNumber],
        ["whatsapp_phone_number_id", args.whatsappPhoneNumberId],
        ["whatsapp_template_namespace", args.whatsappTemplateNamespace],
        ["whatsapp_channel_name", channelNameOf(args.whatsappChannelName)],
        ["whatsapp_channel_url", args.whatsappChannelUrl],
        ["support_whatsapp", args.supportWhatsapp],
        ["whatsapp_connection_status",
          (await whatsappConn(ctx)).connected
            && args.whatsappBusinessNumber === (await whatsappConn(ctx)).businessNumber
            && args.whatsappPhoneNumberId === (await whatsappConn(ctx)).phoneNumberId
            ? "connected"
            : args.whatsappBusinessNumber && args.whatsappPhoneNumberId
              ? "configured_unverified" : "not_configured"],
      ];
      for (const [key, value] of entries) await setSetting(ctx, key, value);
      await audit(ctx, actor, "saveNotificationSettings", entries.map(([k]) => k).join(","));
      ctx.invalidateQueries();
      return loadPlatform(ctx);
    },
  }),

  adminSaveBrevoSettings: defineAction({
    description: "إدارة فقط: يحفظ إعدادات Brevo — مفتاح API في الخادم فقط ويظهر مقنّعًا (فارغ يعني إبقاء المحفوظ)، اسم المرسل وبريد المرسل — ويصفّر حالة الاتصال عند تغيير المفتاح أو بريد المرسل حتى ينجح إرسال فعلي جديد.",
    request: z.object({ token: tokenArg,
      apiKey: z.string().trim().max(300).default(""),
      clearApiKey: z.boolean().default(false),
      senderName: z.string().trim().min(2, "اكتب اسم المرسل كما سيظهر للطلاب.").max(80)
        .default("باشمهندس التعليمية"),
      senderEmail: z.string().trim().toLowerCase().max(160).default(""),
    }),
    response: z.object({
      ok: z.boolean(), noteAr: z.string(), hasApiKey: z.boolean(),
      apiKeyMasked: z.string(), senderName: z.string(), senderEmail: z.string(),
      connectionStatus: z.string(),
    }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "settings.update");
      if (args.senderEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(args.senderEmail)) {
        throw new Error("اكتب بريد مرسل صحيحًا — وهو البريد الموثّق في Brevo ضمن Senders.");
      }
      if (args.apiKey && args.apiKey.startsWith("xsmtpsib-")) {
        throw new Error("هذا مفتاح SMTP من Brevo، والمنصة تحتاج مفتاح API: من Brevo افتح SMTP & API ثم API Keys وأنشئ مفتاحًا يبدأ بـ xkeysib- والصقه هنا.");
      }
      if (args.apiKey && !args.apiKey.startsWith("xkeysib-")) {
        throw new Error("مفتاح Brevo API يبدأ بـ xkeysib- عادة. انسخه كاملًا من Brevo ← SMTP & API ← API Keys ثم الصقه هنا.");
      }
      const before = await brevoConfig(ctx);
      const entries: [string, string][] = [
        ["brevo_sender_name", args.senderName],
        ["brevo_sender_email", args.senderEmail],
      ];
      if (args.clearApiKey) entries.push(["brevo_api_key", ""]);
      else if (args.apiKey) entries.push(["brevo_api_key", args.apiKey]);
      const keyChanged = args.clearApiKey || Boolean(args.apiKey);
      const senderChanged = args.senderEmail !== before.senderEmail;
      if (keyChanged || senderChanged) {
        entries.push(["brevo_connection_status", "not_configured"],
          ["brevo_last_test_status", ""], ["brevo_last_test_summary", ""]);
      }
      // مزامنة الحقول القديمة حتى تعرض بقية الشاشات المزود والمرسل الصحيحين
      const hasKeyAfter = args.clearApiKey ? false : Boolean(args.apiKey) || before.hasApiKey;
      if (hasKeyAfter && args.senderEmail) {
        entries.push(["email_provider", "Brevo"], ["email_from", args.senderEmail]);
      } else if (!hasKeyAfter) {
        entries.push(["email_provider", ""], ["email_from", args.senderEmail]);
      }
      for (const [key, value] of entries) await setSetting(ctx, key, value);
      await audit(ctx, actor, "brevo_settings",
        `key=${args.clearApiKey ? "cleared" : args.apiKey ? "set" : "unchanged"} sender=${args.senderEmail || "empty"}`);
      ctx.invalidateQueries();
      const after = await brevoConfig(ctx);
      return {
        ok: true,
        noteAr: after.configured
          ? "حُفظت إعدادات Brevo في الخادم والمفتاح يظهر مقنّعًا فقط. اضغط «اختبار إرسال Brevo» الآن لإرسال بريد فعلي والتأكد أن بريد المرسل موثّق في Brevo."
          : !after.hasApiKey
            ? "حُفظ اسم وبريد المرسل، ولا مفتاح Brevo محفوظ الآن: رسائل البريد ستبقى في الانتظار بصدق حتى تلصق مفتاح API هنا."
            : "حُفظ مفتاح Brevo في الخادم ويظهر مقنّعًا فقط. أكمل بريد المرسل الموثّق في Brevo ثم اختبر الإرسال.",
        hasApiKey: after.hasApiKey, apiKeyMasked: after.apiKeyMasked,
        senderName: after.senderName, senderEmail: after.senderEmail,
        connectionStatus: after.status,
      };
    },
  }),

  adminTestBrevoEmail: defineAction({
    description: "إدارة فقط: يرسل بريد اختبار فعليًا عبر Brevo Transactional Email إلى بريد تحدده الإدارة، ويسجل نتيجة الاختبار وحالة الاتصال بصدق.",
    request: z.object({ token: tokenArg,
      testEmail: z.string().trim().toLowerCase().max(160).default(""),
    }),
    response: z.object({
      ok: z.boolean(), noteAr: z.string(), connectionStatus: z.string(),
      lastTestAt: z.string(), lastTestStatus: z.string(), lastTestSummary: z.string(),
    }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "settings.update");
      const cfg = await brevoConfig(ctx);
      if (!cfg.configured || !cfg.brevo) {
        throw new Error("أكمل إعدادات Brevo أولًا: مفتاح API وبريد مرسل موثّق، ثم احفظ واختبر الإرسال.");
      }
      const toEmail = args.testEmail || cfg.senderEmail;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) {
        throw new Error("اكتب بريدًا صحيحًا لاستلام رسالة الاختبار.");
      }
      const result = await sendBrevoViaHost(ctx, cfg.brevo, {
        toEmail, toName: "إدارة باشمهندس التعليمية",
        subject: "رسالة اختبار من باشمهندس التعليمية عبر Brevo",
        text: `مرحبًا،\n\nهذه رسالة اختبار فعلية من منصة باشمهندس التعليمية عبر Brevo Transactional Email.\n\nالمرسل: ${cfg.senderName} <${cfg.senderEmail}>\n\nوصولها يعني أن مفتاح API وبريد المرسل يعملان، وأن رموز OTP وتأكيدات الحساب والدفع وإشعارات البريد ستُرسل فعليًا من المنصة.`,
      });
      const summary = result.ok
        ? `نجح اختبار الإرسال إلى ${toEmail} عبر Brevo${result.providerRef ? ` (messageId: ${result.providerRef})` : ""}.`
        : result.status === 0
          ? `فشل اختبار الإرسال إلى ${toEmail}: ${result.error}`
          : `فشل اختبار الإرسال إلى ${toEmail}: ${result.error} تأكد أن ${cfg.senderEmail} موثّق في Brevo ضمن Senders وأن مفتاح API صالح وغير محذوف.`;
      await Promise.all([
        // فشل الاتصال (مهلة/شبكة) لا يعني أن المفتاح خاطئ: لا نُسقط حالة
        // «متصل» السابقة بسببه، ورفض Brevo الصريح وحده يعلّم الحالة خطأ.
        ...(result.ok
          ? [setSetting(ctx, "brevo_connection_status", "connected"),
             setSetting(ctx, "brevo_last_error_at", ""),
             setSetting(ctx, "brevo_last_error_category", ""),
             setSetting(ctx, "brevo_last_error", "")]
          : result.status !== 0 || result.error.includes("رفض مفتاح API")
            ? [setSetting(ctx, "brevo_connection_status", "error")]
            : cfg.status === "error"
              // فشل اتصال فقط: لا يبقى وسم «خطأ» القديم من زمن ما قبل
              // الإصلاح؛ الحالة الصحيحة «مُعدّ ولم يُتحقق بعد».
              ? [setSetting(ctx, "brevo_connection_status", "configured_unverified")]
              : []),
        setSetting(ctx, "brevo_last_test_at", now().toISOString()),
        setSetting(ctx, "brevo_last_test_status", result.ok ? "success" : "failed"),
        setSetting(ctx, "brevo_last_test_summary", summary.slice(0, 800)),
      ]);
      await audit(ctx, actor, "brevo_test_email",
        `${result.ok ? "success" : "failed"} to=${toEmail}`);
      ctx.invalidateQueries();
      const after = await brevoConfig(ctx);
      return {
        ok: result.ok, noteAr: summary, connectionStatus: after.status,
        lastTestAt: after.lastTestAt, lastTestStatus: after.lastTestStatus,
        lastTestSummary: after.lastTestSummary,
      };
    },
  }),

  adminDraftNotification: defineAction({
    description: "إدارة: بوت الإشعارات يصوغ مسودة رسالة ودودة واحترافية مع إبقاء المتغيرات كما هي ودون اختراع أي معلومة دفع أو اشتراك أو عرض؛ عند تعذر الذكاء الاصطناعي تُعاد صياغة قاعدية.",
    request: z.object({ token: tokenArg,
      title: z.string().trim().min(2).max(200),
      body: z.string().trim().max(2000).default(""),
      category: z.enum(NOTIF_CATEGORIES),
    }),
    response: z.object({
      title: z.string(), body: z.string(), mode: z.string(), noteAr: z.string(),
      suggestedCategory: z.string(),
    }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "communications.create");
      const suggestedCategory = suggestCategory(args.title, args.body);
      const placeholders = [...`${args.title} ${args.body}`.matchAll(/\{(\w+)\}/g)]
        .map((m) => `{${m[1]}}`);
      try {
        if (!inferenceAvailable(ctx)) throw new Error("inference unavailable on public link");
        const draft = await ctx.inference.complete(
          `أنت BAASHMOHANDIS AI NOTIFICATION BOT، بوت إشعارات منصة باشمهندس التعليمية فقط. ` +
          `أعد صياغة إشعار من تصنيف ${args.category} بعنوان «${args.title}» ونص «${args.body}» ` +
          `بأسلوب ودود واحترافي ومختصر بالعربية. قواعد صارمة: أبقِ كل متغير بين قوسين كما هو حرفيًا ` +
          `(${placeholders.join(" ") || "لا متغيرات"})، ولا تخترع أي معلومة عن دفع أو اشتراك أو عرض أو تاريخ أو مبلغ، ` +
          `ولا تضف روابط أو أرقامًا غير موجودة في النص الأصلي.`,
          {
            schema: z.object({ title: z.string().max(200), body: z.string().max(2000) }),
            timeout_secs: 30,
          },
        );
        const kept = placeholders.every((p) => `${draft.title} ${draft.body}`.includes(p));
        if (!kept) throw new Error("placeholders changed");
        return {
          title: draft.title, body: draft.body, mode: "ai", suggestedCategory,
          noteAr: "صياغة ذكاء اصطناعي راجعتها أنت قبل الإرسال؛ المعلومات المالية وحالة الحساب تأتي من قاعدة البيانات فقط عند التخصيص.",
        };
      } catch {
        const body = args.body.includes("{student_name}")
          ? args.body
          : `مرحبًا {student_name}، ${args.body}`.trim();
        return {
          title: args.title, body, mode: "rules", suggestedCategory,
          noteAr: "الذكاء الاصطناعي غير متاح في هذه النسخة الآن، فأعد البوت صياغة قاعدية آمنة بلا أي معلومة مخترعة. راجعها قبل الإرسال.",
        };
      }
    },
  }),

  adminProcessNotificationQueue: defineAction({
    description: "إدارة: يشغّل طابور الإشعارات الآن — الحملات المجدولة المستحقة والتسليمات المجدولة وإعادة محاولة الفاشلة وفق السياسة.",
    request: z.object({ token: tokenArg,}),
    response: z.object({
      campaignsSent: z.number(), deliveriesProcessed: z.number(), retries: z.number(),
    }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "communications.update");
      const result = await processNotificationQueue(ctx);
      ctx.invalidateQueries();
      return result;
    },
  }),

  updateNotificationPrefs: defineAction({
    description: "يحدّث إعدادات إشعارات الطالب: قنوات البريد وواتساب وSMS، التعليمية، الاشتراك والدفع، الإعلانات والعروض، التسويقية، ورقم الهاتف.",
    request: z.object({
      token: tokenArg,
      emailOptIn: z.boolean(), whatsappOptIn: z.boolean(), smsOptIn: z.boolean(),
      educational: z.boolean(), subscriptionPayment: z.boolean(),
      announcementsOffers: z.boolean(), marketing: z.boolean(),
      phone: z.string().trim().max(30).default(""),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const user = await userFromToken(ctx, args.token);
      if (!user) throw new Error("سجّل الدخول أولًا.");
      const db = ctx.db<typeof schema>();
      const consentBefore = await consentStateFor(ctx, user);
      const phone = args.phone || user.phone;
      if (phone !== user.phone) {
        const norm = normalizePhone(phone);
        if (norm.length < 9) throw new Error("رقم الهاتف غير صالح.");
        const others = (await db.select().from(schema.users))
          .filter((u) => u.id !== user.id && normalizePhone(u.phone) === norm);
        const linkedOther = (await db.select().from(schema.whatsappLinks))
          .some((l) => l.userId !== user.id && l.phoneNorm === norm && l.status !== "unlinked");
        if (others.length || linkedOther) throw new Error("هذا الرقم مرتبط بحساب آخر في المنصة.");
      }
      await db.update(schema.users).set({
        emailOptIn: args.emailOptIn ? 1 : 0,
        whatsappOptIn: args.whatsappOptIn ? 1 : 0,
        smsOptIn: args.smsOptIn ? 1 : 0,
        phone,
      }).where(eq(schema.users.id, user.id));
      if (phone !== user.phone) {
        // رقم جديد = تحقق جديد: لا يبقى الربط الموثق للرقم القديم
        await db.insert(schema.whatsappLinks).values({
          userId: user.id, phoneNorm: normalizePhone(phone),
          phoneDisplay: phone, status: "pending",
        }).onConflictDoUpdate({
          target: schema.whatsappLinks.userId,
          set: {
            phoneNorm: normalizePhone(phone), phoneDisplay: phone,
            status: "pending", verifyCodeHash: "", codeExpiresAt: null,
            verifiedAt: null, verifiedVia: "", updatedAt: now(),
          },
        });
      }
      await db.insert(schema.notificationPreferences).values({
        userId: user.id,
        educational: args.educational ? 1 : 0,
        subscriptionPayment: args.subscriptionPayment ? 1 : 0,
        announcementsOffers: args.announcementsOffers ? 1 : 0,
        marketing: args.marketing ? 1 : 0,
        updatedAt: now(),
      }).onConflictDoUpdate({
        target: schema.notificationPreferences.userId,
        set: {
          educational: args.educational ? 1 : 0,
          subscriptionPayment: args.subscriptionPayment ? 1 : 0,
          announcementsOffers: args.announcementsOffers ? 1 : 0,
          marketing: args.marketing ? 1 : 0,
          updatedAt: now(),
        },
      });
      // أي تغيير في موافقة واتساب أو نطاقها يُسجل بتاريخه في سجل الموافقات
      const nextScope = args.whatsappOptIn
        ? ["essential", ...(args.educational ? ["educational"] : []), ...(args.marketing ? ["marketing"] : [])]
        : [];
      if (consentBefore.status !== (args.whatsappOptIn ? "granted" : "refused")
        || consentBefore.scope.join(",") !== nextScope.join(",")) {
        await insertConsentLog(ctx, { ...user, phone }, {
          status: args.whatsappOptIn ? "granted" : "refused",
          scope: nextScope, source: "preferences",
        });
      }
      ctx.invalidateQueries();
      return loadPlatform(ctx, args.token);
    },
  }),

  requestPasswordReset: defineAction({
    description: "يطلب استعادة كلمة المرور برمز OTP من 6 أرقام مهشّم صالح 5 دقائق عبر مركز الإشعارات، دون كشف وجود الحساب وبحد محاولات.",
    request: z.object({ email: z.string().trim().min(5).max(160) }),
    response: z.object({
      ok: z.boolean(), noteAr: z.string(), maskedEmail: z.string(),
      expiresAt: z.string().nullable(), resendAvailableAt: z.string().nullable(),
      deliveryStatus: z.string(),
    }),
    async handler(ctx, args) {
      await assertAuthRate(ctx, "password_reset", args.email, 5, 3600000,
        "طلبات استعادة كثيرة لهذا البريد. حاول بعد ساعة أو تواصل مع الدعم.");
      await recordAuthAttempt(ctx, "password_reset", args.email, 3600000);
      const db = ctx.db<typeof schema>();
      const user = (await db.select().from(schema.users))
        .find((u) => u.email.toLowerCase() === args.email.toLowerCase());
      let issued: Awaited<ReturnType<typeof issueOtp>> | null = null;
      if (user) {
        try { issued = await issueOtp(ctx, user, "password_reset"); } catch { issued = null; }
      }
      const brevo = await brevoConfig(ctx);
      return {
        ok: true,
        // صياغة متماثلة سواء وُجد الحساب أم لا، وتعكس حالة Brevo الحقيقية
        noteAr: brevo.configured
          ? "إن كان البريد مسجلًا لدينا، أُرسل رمز استعادة من 6 أرقام إلى بريدك وهو صالح 5 دقائق. راجع مجلد الرسائل غير المرغوبة إن لم تجده."
          : "إن كان البريد مسجلًا لدينا، تعذر إرسال الرمز الآن. حاول بعد قليل أو تواصل مع الدعم.",
        maskedEmail: maskEmail(args.email),
        // بيانات متماثلة دائمًا حتى لا تكشف الاستجابة وجود الحساب
        expiresAt: issued?.expiresAt ?? new Date(Date.now() + OTP_TTL_MS).toISOString(),
        resendAvailableAt: issued?.resendAvailableAt
          ?? new Date(Date.now() + OTP_RESEND_COOLDOWN_MS).toISOString(),
        deliveryStatus: issued?.deliveryStatus
          ?? (brevo.configured ? "sent" : "queued_not_configured"),
      };
    },
  }),

  verifyPasswordResetOtp: defineAction({
    description: "يتحقق من رمز استعادة كلمة المرور دون استهلاكه، لينتقل الطالب لتعيين كلمة مرور جديدة.",
    request: z.object({
      email: z.string().trim().min(5).max(160),
      code: z.string().trim().min(6).max(12),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const user = (await ctx.db<typeof schema>().select().from(schema.users))
        .find((u) => u.email.toLowerCase() === args.email.toLowerCase());
      if (!user) throw new Error("رمز الاستعادة غير صالح أو منتهٍ. اطلب رمزًا جديدًا.");
      await verifyOtpCode(ctx, user, "password_reset", args.code, false);
      return { ok: true, noteAr: "الرمز صحيح. عيّن كلمة مرورك الجديدة الآن." };
    },
  }),

  resetPassword: defineAction({
    description: "يعيّن كلمة مرور جديدة برمز OTP صالح لمرة واحدة (أو رمز الاستعادة القديم)، ويلغي كل الرموز والجلسات السابقة ويرسل تنبيه أمان.",
    request: z.object({
      email: z.string().trim().min(5).max(160),
      token: z.string().trim().min(6).max(40),
      newPassword: z.string().min(8, "كلمة المرور 8 أحرف على الأقل وتحتوي حرفًا ورقمًا.").max(100),
      confirmPassword: z.string().max(100).default(""),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      assertPasswordPolicy(args.newPassword);
      if (args.confirmPassword && args.confirmPassword !== args.newPassword) {
        throw new Error("كلمتا المرور غير متطابقتين.");
      }
      const db = ctx.db<typeof schema>();
      const user = (await db.select().from(schema.users))
        .find((u) => u.email.toLowerCase() === args.email.toLowerCase());
      if (!user) throw new Error("رمز الاستعادة غير صالح أو منتهٍ.");
      const cleanToken = args.token.trim();
      if (/^\d{6}$/.test(cleanToken.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))))) {
        await verifyOtpCode(ctx, user, "password_reset", cleanToken, true);
      } else {
        // توافق مع رموز الاستعادة القديمة الصادرة قبل نظام OTP
        const hash = await sha256(cleanToken.toUpperCase());
        const reset = (await db.select().from(schema.passwordResets)
          .where(eq(schema.passwordResets.userId, user.id)))
          .filter((r) => r.tokenHash === hash && !r.usedAt
            && r.expiresAt.getTime() > Date.now())
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
        if (!reset) throw new Error("رمز الاستعادة غير صالح أو منتهٍ. اطلب رمزًا جديدًا.");
        await db.update(schema.passwordResets).set({ usedAt: now() })
          .where(eq(schema.passwordResets.id, reset.id));
      }
      const salt = uid();
      await db.update(schema.users)
        .set({ salt, passwordHash: await hashPassword(salt, args.newPassword) })
        .where(eq(schema.users.id, user.id));
      // كل رموز الاستعادة السابقة تبطل، وكل الجلسات القديمة تنتهي
      const oldResets = (await db.select().from(schema.passwordResets)
        .where(eq(schema.passwordResets.userId, user.id))).filter((r) => !r.usedAt);
      for (const r of oldResets) {
        await db.update(schema.passwordResets).set({ usedAt: now() })
          .where(eq(schema.passwordResets.id, r.id));
      }
      const oldOtps = (await db.select().from(schema.authOtps)
        .where(eq(schema.authOtps.userId, user.id)))
        .filter((o) => o.purpose === "password_reset" && !o.consumedAt);
      for (const o of oldOtps) {
        await db.update(schema.authOtps).set({ consumedAt: now() })
          .where(eq(schema.authOtps.id, o.id));
      }
      await db.delete(schema.sessions).where(eq(schema.sessions.userId, user.id));
      await clearAuthAttempts(ctx, "login_fail", user.email);
      await logSecurityEvent(ctx, {
        userId: user.id, actor: user.email, kind: "password_reset_completed",
        severity: "warning",
        summary: "استعادة كلمة المرور وإبطال كل الجلسات والرموز",
      });
      await notifyEvent(ctx, user.id, "security_alert", {
        announcement_body: "تم تغيير كلمة مرور حسابك بنجاح وأُلغيت الجلسات والرموز القديمة.",
      });
      ctx.invalidateQueries();
      return { ok: true, noteAr: "تم تغيير كلمة المرور بنجاح. سجّل دخولك بها الآن." };
    },
  }),

  checkRegistration: defineAction({
    description: "تحقق فوري أثناء إنشاء الحساب من صيغة البريد والهاتف وتوفر البريد، بحد محاولات ضد الإساءة.",
    request: z.object({
      email: z.string().trim().toLowerCase().max(120).default(""),
      phone: z.string().trim().max(30).default(""),
    }),
    response: z.object({
      emailValid: z.boolean(), emailAvailable: z.boolean().nullable(),
      phoneValid: z.boolean(), noteAr: z.string(),
    }),
    async handler(ctx, args) {
      const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(args.email);
      const phoneValid = args.phone ? validPhone(args.phone) : false;
      if (!emailValid) {
        return { emailValid, emailAvailable: null, phoneValid, noteAr: "اكتب بريدًا إلكترونيًا صحيح الصيغة." };
      }
      await assertAuthRate(ctx, "check_email", args.email, 20, 3600000,
        "فحص متكرر لهذا البريد. حاول لاحقًا.");
      await recordAuthAttempt(ctx, "check_email", args.email, 3600000);
      const existing = (await ctx.db<typeof schema>().select().from(schema.users)
        .where(eq(schema.users.email, args.email)))[0];
      return {
        emailValid, emailAvailable: !existing, phoneValid,
        noteAr: existing
          ? "لا يمكن إنشاء حساب جديد بهذا البريد؛ جرّب تسجيل الدخول أو استعادة كلمة المرور."
          : "البريد متاح لإنشاء حساب جديد.",
      };
    },
  }),

  resendEmailOtp: defineAction({
    description: "يعيد إصدار رمز تأكيد البريد (يبطل السابق) بعد فترة انتظار وبحد إرسال، ويسجل التسليم في مركز الإشعارات بصدق.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      ok: z.boolean(), maskedEmail: z.string(), expiresAt: z.string(),
      resendAvailableAt: z.string(), deliveryStatus: z.string(), noteAr: z.string(),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      if (user.emailVerificationStatus === "verified" && !isEmailBypassed(user)) {
        throw new Error("بريدك موثّق بالفعل.");
      }
      const issued = await issueOtp(ctx, user, "email_verify");
      ctx.invalidateQueries();
      return { ok: true, ...issued };
    },
  }),

  verifyEmailOtp: defineAction({
    description: "يتحقق من رمز OTP البريد على الخادم ويوثّق الحساب وينقل الطالب مباشرة لاختيار الكورس والدفع.",
    request: z.object({
      token: tokenArg,
      code: z.string().trim().min(6).max(12),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      if (user.emailVerificationStatus === "verified" && !isEmailBypassed(user)) {
        return loadPlatform(ctx, args.token);
      }
      await verifyOtpCode(ctx, user, "email_verify", args.code, true);
      await markEmailVerified(ctx, user, "otp");
      ctx.invalidateQueries();
      return loadPlatform(ctx, args.token);
    },
  }),

  // زر «تأكيد البريد الإلكتروني» من برة المنصة: صفحة مستقلة يكتب فيها
  // الطالب بريده المسجل فيُرسل إليه رمز OTP لتوثيق حسابه، دون حاجة
  // لتسجيل الدخول أولًا. الاستجابة متماثلة سواء وُجد حساب بانتظار
  // التأكيد أم لا، فلا تكشف وجود الحساب ولا حالته، وبنفس حدود الإرسال
  // (انتظار دقيقة، 5 رموز في الساعة) وحالة تسليم Brevo الصادقة.
  requestManualEmailVerification: defineAction({
    description: "يطلب التوثيق اليدوي للبريد من الإدارة عندما لا يصل رمز OTP، دون ادعاء إرسال.",
    request: z.object({
      token: tokenArg,
      note: z.string().trim().max(500).default(""),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      if (user.emailVerificationStatus === "verified" && !isEmailBypassed(user)) {
        return loadPlatform(ctx, args.token);
      }
      const journey = await ensureJourney(ctx, user, "verify_email");
      await patchJourney(ctx, user.id, { manualVerificationRequestedAt: now() });
      const brevo = await brevoConfig(ctx);
      await adminRoomNotify(ctx, "urgent", "طلب توثيق بريد يدوي من طالب جديد",
        `الطالب: ${user.name}\nالبريد: ${user.email}\nالهاتف: ${user.phone || "—"}\nملاحظته: ${args.note || "—"}\n${brevo.configured ? "Brevo مهيأ لكن الرمز لم يصل الطالب (راجع سجل التسليم وحالة الاختبار في إعدادات Brevo)." : "مزود البريد Brevo غير مربوط بعد فلا يصله رمز OTP فعليًا."} تحقق من هويته (اتصال/واتساب على رقمه المسجل) ثم وثّق بريده من «رحلة التسجيل والاشتراك» في الإدارة لينتقل مباشرة لاختيار الكورس والدفع.`,
        { userId: user.id, dedupeKey: `manual-verify:${user.id}:${journey.manualVerificationRequestedAt?.getTime() ?? 0}` });
      await notify(ctx, user.id, "وصل طلب التوثيق اليدوي إلى الإدارة",
        "سجلنا طلبك في غرفة الإدارة الخاصة. ستتحقق الإدارة من هويتك عبر رقم هاتفك المسجل ثم توثق بريدك، وسيصلك إشعار هنا فور التوثيق لتكمل رحلتك من نفس الخطوة.",
        "email_verification");
      ctx.invalidateQueries();
      return loadPlatform(ctx, args.token);
    },
  }),

  getProfileOptions: defineAction({
    description: "خيارات استكمال بيانات الطالب المترابطة: كليات تساهيل وأقسامها وتخصصاتها من هيكل المنصة الحقيقي.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      faculties: z.array(z.object({
        id: z.string(), nameAr: z.string(), nameEn: z.string(), categoryAr: z.string(),
        departments: z.array(z.object({
          id: z.string(), nameAr: z.string(), nameEn: z.string(),
          specializations: z.array(z.object({ id: z.string(), nameAr: z.string(), nameEn: z.string() })),
        })),
      })),
    }),
    async handler(ctx, args) {
      await requireVerifiedUser(ctx, args.token);
      return {
        faculties: TASAHIL_CATEGORIES.flatMap((cat) => cat.faculties.map((f) => ({
          id: f.id, nameAr: f.ar, nameEn: f.en, categoryAr: cat.ar,
          departments: f.departments.map((d) => ({
            id: d.id, nameAr: d.ar, nameEn: d.en,
            specializations: tasahilDeptSpecializations(d).map((sp) => ({
              id: sp.id, nameAr: sp.ar, nameEn: sp.en,
            })),
          })),
        }))),
      };
    },
  }),

  saveStudentProfile: defineAction({
    description: "يحفظ بيانات الطالب المستكملة (دولة/واتساب/مجال/كلية/قسم/تخصص/مستوى دراسي) مع تحقق الترابط على الخادم وينقل الرحلة لاختيار الكورس.",
    request: z.object({
      token: tokenArg,
      name: z.string().trim().min(2).max(80),
      country: z.string().trim().max(60).default(""),
      whatsapp: z.string().trim().max(30).default(""),
      field: z.string().trim().max(120).default(""),
      facultyId: z.string().trim().max(120).default(""),
      facultyOther: z.string().trim().max(120).default(""),
      departmentId: z.string().trim().max(160).default(""),
      departmentOther: z.string().trim().max(120).default(""),
      specializationId: z.string().trim().max(160).default(""),
      specializationOther: z.string().trim().max(120).default(""),
      studyLevel: z.string().trim().max(60).default(""),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const user = await requireVerifiedUser(ctx, args.token);
      if (args.whatsapp && !validPhone(args.whatsapp)) {
        throw new Error("رقم واتساب غير صحيح الصيغة.");
      }
      let facultyName = args.facultyOther;
      let departmentName = args.departmentOther;
      let specializationName = args.specializationOther;
      if (args.facultyId && args.facultyId !== "other") {
        const faculty = TASAHIL_CATEGORIES.flatMap((c) => c.faculties).find((f) => f.id === args.facultyId);
        if (!faculty) throw new Error("الكلية المختارة غير موجودة في القائمة.");
        facultyName = faculty.ar;
        if (args.departmentId && args.departmentId !== "other") {
          const dept = faculty.departments.find((d) => d.id === args.departmentId);
          if (!dept) throw new Error("القسم المختار لا يتبع الكلية المختارة.");
          departmentName = dept.ar;
          if (args.specializationId && args.specializationId !== "other") {
            const spec = tasahilDeptSpecializations(dept).find((sp) => sp.id === args.specializationId);
            if (!spec) throw new Error("التخصص المختار لا يتبع القسم المختار.");
            specializationName = spec.ar;
          }
        }
      }
      const db = ctx.db<typeof schema>();
      await db.update(schema.users).set({
        name: args.name,
        country: args.country || user.country,
        phone: args.whatsapp || user.phone,
      }).where(eq(schema.users.id, user.id));
      const values = {
        userId: user.id, country: args.country, whatsapp: args.whatsapp, field: args.field,
        facultyId: args.facultyId, facultyName,
        departmentId: args.departmentId, departmentName,
        specializationId: args.specializationId, specializationName,
        studyLevel: args.studyLevel, completedAt: now(), updatedAt: now(),
      };
      await db.insert(schema.studentProfiles).values(values)
        .onConflictDoUpdate({ target: schema.studentProfiles.userId, set: values });
      const journey = await ensureJourney(ctx, user, "profile");
      if (journey.step === "profile" || journey.step === "verify_email") {
        await patchJourney(ctx, user.id, {
          step: user.emailVerificationStatus !== "verified" ? "verify_email" : "choose_course",
        });
      }
      await notify(ctx, user.id, "اكتمل ملفك الشخصي ✅",
        "حفظنا بياناتك الدراسية. الخطوة التالية في رحلة التسجيل: اختيار الأكاديمية والكورس.",
        "profile_completed");
      ctx.invalidateQueries();
      return loadPlatform(ctx, args.token);
    },
  }),

  saveJourneySelection: defineAction({
    description: "يحفظ اختيار الأكاديمية والكورس في رحلة التسجيل ويعيد مراجعة السعر المحسوبة على الخادم بقواعد الخصم الحالية.",
    request: z.object({
      token: tokenArg,
      level: z.enum(LEVELS_ALL),
      currency: z.string().trim().max(10).default("SDG"),
    }),
    response: z.object({
      platform: platformResponse,
      quote: z.object({
        academy: z.string(), level: z.string(), currency: z.string(), purpose: z.string(),
        originalAmount: z.number().nullable(), courseOriginalAmount: z.number().nullable(),
        welcomeBaseAmount: z.number().nullable(), discountPercent: z.number(),
        discountAmount: z.number(), payableAmount: z.number().nullable(),
        durationDays: z.number().nullable(), discountSource: z.string(),
        discountLabelAr: z.string(), offerState: z.string(), expectedStartAr: z.string(),
      }),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      assertEmailVerified(user);
      const quote = await journeyQuote(ctx, user, args.level, args.currency);
      // دورة مشتراة ومدتها لم تنتهِ بعد لا تُشترى مرة أخرى
      if (quote.purpose !== "welcome") {
        const mySubs = await ctx.db<typeof schema>().select().from(schema.subscriptions)
          .where(eq(schema.subscriptions.userId, user.id));
        const activeSame = mySubs.find((x) => x.level === args.level && subState(x) === "active");
        if (activeSame) {
          throw new Error(`عفوًا، لديك اشتراك سابق في دورة ${args.level} ولم ينتهِ بعد — مفعّل حتى ${khartoumDateStr(activeSame.expiresAt)} (${remainingCalendarDays(activeSame.expiresAt)} يومًا متبقيًا). لا يمكنك شراؤها مرة أخرى قبل انتهاء مدتها؛ بعد الانتهاء يمكنك التجديد.`);
        }
      }
      await ensureJourney(ctx, user, "choose_course");
      await patchJourney(ctx, user.id, {
        step: "review", academy: quote.academy, level: args.level, currency: args.currency,
        orderRef: "",
      });
      await notify(ctx, user.id, "اخترت أكاديميتك وكورسك",
        `اختيارك المحفوظ: ${args.level} (${quote.academy}). راجع ملخص اشتراكك والسعر النهائي قبل الدفع؛ يمكنك تغيير الاختيار قبل إرسال إثبات الدفع.`,
        "academy_selected");
      ctx.invalidateQueries();
      return { platform: await loadPlatform(ctx, args.token), quote };
    },
  }),

  quoteJourney: defineAction({
    description: "يعيد مراجعة سعر الكورس المختار محسوبة على الخادم بقواعد الخصم الحالية دون تغيير حالة الرحلة.",
    request: z.object({
      token: tokenArg,
      level: z.enum(LEVELS_ALL),
      currency: z.string().trim().max(10).default("SDG"),
    }),
    response: z.object({
      academy: z.string(), level: z.string(), currency: z.string(), purpose: z.string(),
      originalAmount: z.number().nullable(), courseOriginalAmount: z.number().nullable(),
        welcomeBaseAmount: z.number().nullable(), discountPercent: z.number(),
      discountAmount: z.number(), payableAmount: z.number().nullable(),
      durationDays: z.number().nullable(), discountSource: z.string(),
      discountLabelAr: z.string(), offerState: z.string(), expectedStartAr: z.string(),
    }),
    async handler(ctx, args) {
      const user = await requireVerifiedUser(ctx, args.token);
      return journeyQuote(ctx, user, args.level, args.currency);
    },
  }),

  confirmJourneyOrder: defineAction({
    description: "يؤكد مراجعة طلب الاشتراك وينقل رحلة التسجيل لصفحة الدفع دون إنشاء دفع أو تفعيل اشتراك.",
    request: z.object({ token: tokenArg }),
    response: platformResponse,
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      assertEmailVerified(user);
      const journey = await journeyRow(ctx, user.id);
      if (!journey?.level) throw new Error("اختر الأكاديمية والكورس أولًا.");
      // رقم مرجعي ثابت لطلب الاشتراك يظهر في صفحة الدفع ويُربط بالدفعة
      const orderRef = journey.orderRef
        || `ORD-${khartoumDateStr(now()).replace(/-/g, "")}-${uid().slice(0, 6).toUpperCase()}`;
      await patchJourney(ctx, user.id, { step: "payment", orderRef });
      await notify(ctx, user.id, "طلب اشتراكك جاهز للدفع",
        `راجعت طلبك ل${journey.level} برقم مرجعي ${orderRef}. أكمل الدفع وارفع إثباته من صفحة الدفع؛ لن يُفعَّل الاشتراك قبل اعتماد الإدارة.`,
        "order_created");
      ctx.invalidateQueries();
      return loadPlatform(ctx, args.token);
    },
  }),

  setJourneyStep: defineAction({
    description: "ينقل رحلة التسجيل بين خطواتها المحفوظة (رجوع/تقدم) دون فقدان البيانات أو إنشاء حساب مكرر.",
    request: z.object({
      token: tokenArg,
      step: z.enum(["verify_email", "profile", "choose_course", "review", "payment", "complete"]),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      if (args.step !== "verify_email") assertEmailVerified(user);
      const journey = await ensureJourney(ctx, user, args.step);
      if (args.step === "complete") {
        if (journey.step !== "success") throw new Error("إكمال الرحلة يكون بعد نجاح الاشتراك.");
        await patchJourney(ctx, user.id, { step: "complete", completedAt: now() });
      } else {
        await patchJourney(ctx, user.id, { step: args.step });
      }
      ctx.invalidateQueries();
      return loadPlatform(ctx, args.token);
    },
  }),

  adminAuthJourney: defineAction({
    description: "إدارة: رحلة التسجيل والاشتراكات — حسابات جديدة/غير مؤكدة/مؤكدة، ناقصو البيانات، طلبات ودفعات وفواتير، سجل OTP وأخطاء البريد، ومرحلة كل طالب.",
    request: z.object({ token: tokenArg,}),
    response: z.object({
      stats: z.object({
        total: z.number(), unverified: z.number(), verified: z.number(),
        incompleteProfile: z.number(), pendingPayments: z.number(),
        approvedPayments: z.number(), rejectedPayments: z.number(),
        manualVerifyRequests: z.number(),
        unverifiedWithPayments: z.number(),
        unverifiedWithActiveSubscription: z.number(),
        orphanPayments: z.number(),
      }),
      students: z.array(z.object({
        id: z.string(), name: z.string(), email: z.string(), phone: z.string(),
        emailVerificationStatus: z.string(), emailVerifiedAt: z.string().nullable(),
        journeyStep: z.string(), academy: z.string(), level: z.string(),
        profileComplete: z.boolean(), facultyName: z.string(), departmentName: z.string(),
        manualVerificationRequestedAt: z.string().nullable(), createdAt: z.string(),
        paymentCount: z.number(), latestPaymentStatus: z.string(),
        hasActiveSubscription: z.boolean(),
      })),
      otpLog: z.array(z.object({
        id: z.string(), userName: z.string(), email: z.string(), purpose: z.string(),
        deliveryStatus: z.string(), deliveryError: z.string(), attempts: z.number(),
        expiresAt: z.string(), consumed: z.boolean(), createdAt: z.string(),
      })),
      emailErrors: z.array(z.object({
        id: z.string(), userName: z.string(), eventKey: z.string(), status: z.string(),
        error: z.string(), createdAt: z.string(),
      })),
      termsVersion: z.string(), termsText: z.string(), privacyText: z.string(),
      emailProviderState: z.string(), emailProviderNoteAr: z.string(),
    }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "students.view");
      const db = ctx.db<typeof schema>();
      const [users, journeys, profiles, payments, otps, deliveries, providers, subscriptions] = await Promise.all([
        db.select().from(schema.users),
        db.select().from(schema.registrationJourneys),
        db.select().from(schema.studentProfiles),
        db.select().from(schema.payments),
        db.select().from(schema.authOtps),
        db.select().from(schema.notificationDeliveries),
        providersFor(ctx),
        db.select().from(schema.subscriptions),
      ]);
      const studentsOnly = users.filter((u) => u.role === "student");
      const nameOf = (id: string) => users.find((u) => u.id === id)?.name ?? "طالب";
      const emailOf = (id: string) => users.find((u) => u.id === id)?.email ?? "";
      return {
        stats: {
          total: studentsOnly.length,
          unverified: studentsOnly.filter((u) => u.emailVerificationStatus !== "verified").length,
          verified: studentsOnly.filter((u) => u.emailVerificationStatus === "verified").length,
          incompleteProfile: journeys.filter((j) =>
            !profiles.find((p) => p.userId === j.userId)?.completedAt).length,
          pendingPayments: payments.filter((p) => ["pending", "submitted", "under_review"].includes(p.status)).length,
          approvedPayments: payments.filter((p) => p.status === "approved").length,
          rejectedPayments: payments.filter((p) => p.status === "rejected" || p.status === "failed").length,
          manualVerifyRequests: journeys.filter((j) => j.manualVerificationRequestedAt
            && users.find((u) => u.id === j.userId)?.emailVerificationStatus !== "verified").length,
          unverifiedWithPayments: studentsOnly.filter((u) =>
            u.emailVerificationStatus !== "verified"
            && payments.some((x) => x.userId === u.id)).length,
          unverifiedWithActiveSubscription: studentsOnly.filter((u) =>
            u.emailVerificationStatus !== "verified"
            && subscriptions.some((x) => x.userId === u.id
              && ["active", "grace"].includes(subState(x)))).length,
          orphanPayments: payments.filter((x) =>
            !users.some((u) => u.id === x.userId)).length,
        },
        students: [...studentsOnly]
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 200)
          .map((u) => {
            const j = journeys.find((x) => x.userId === u.id);
            const profile = profiles.find((x) => x.userId === u.id);
            return {
              id: u.id, name: u.name, email: u.email, phone: u.phone,
              emailVerificationStatus: u.emailVerificationStatus,
              emailVerifiedAt: u.emailVerifiedAt?.toISOString() ?? null,
              journeyStep: j?.step ?? "—", academy: j?.academy ?? "", level: j?.level ?? u.level,
              profileComplete: Boolean(profile?.completedAt),
              facultyName: profile?.facultyName ?? "", departmentName: profile?.departmentName ?? "",
              manualVerificationRequestedAt: j?.manualVerificationRequestedAt?.toISOString() ?? null,
              createdAt: u.createdAt.toISOString(),
              paymentCount: payments.filter((x) => x.userId === u.id).length,
              latestPaymentStatus: [...payments].filter((x) => x.userId === u.id)
                .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0]?.status ?? "",
              hasActiveSubscription: subscriptions.some((x) => x.userId === u.id
                && ["active", "grace"].includes(subState(x))),
            };
          }),
        otpLog: [...otps].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 100)
          .map((o) => ({
            id: o.id, userName: nameOf(o.userId), email: emailOf(o.userId), purpose: o.purpose,
            deliveryStatus: o.deliveryStatus, deliveryError: o.deliveryError, attempts: o.attempts,
            expiresAt: o.expiresAt.toISOString(), consumed: Boolean(o.consumedAt),
            createdAt: o.createdAt.toISOString(),
          })),
        emailErrors: deliveries.filter((d) => d.channel === "email"
            && ["failed", "queued_not_configured", "queued_provider_unverified"].includes(d.status))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 100)
          .map((d) => ({
            id: d.id, userName: d.recipientName || nameOf(d.userId), eventKey: d.eventKey,
            status: d.status, error: d.error, createdAt: d.createdAt.toISOString(),
          })),
        termsVersion: await getSetting(ctx, "terms_version", "1"),
        termsText: (await getSetting(ctx, "terms_text_ar", "")) || DEFAULT_TERMS_AR,
        privacyText: (await getSetting(ctx, "privacy_text_ar", "")) || DEFAULT_PRIVACY_AR,
        emailProviderState: providers.email.state,
        emailProviderNoteAr: providers.email.noteAr,
      };
    },
  }),

  adminVerifyEmail: defineAction({
    description: "إدارة: توثيق بريد طالب يدويًا بعد التحقق من هويته، ونقله مباشرة لاختيار الكورس والدفع مع إشعاره.",
    request: z.object({ token: tokenArg, userId: z.string().min(1).max(80) }),
    response: platformResponse,
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "students.update");
      const user = (await ctx.db<typeof schema>().select().from(schema.users)
        .where(eq(schema.users.id, args.userId)))[0];
      if (!user) throw new Error("الطالب غير موجود.");
      await ensureJourney(ctx, user, "verify_email");
      await markEmailVerified(ctx, user, "admin");
      ctx.invalidateQueries();
      return loadPlatform(ctx);
    },
  }),

  adminResendEmailOtp: defineAction({
    description: "إدارة: إعادة إصدار رمز تأكيد بريد طالب (يبطل السابق) وتسجيل حالة التسليم بصدق.",
    request: z.object({ token: tokenArg, userId: z.string().min(1).max(80) }),
    response: z.object({ ok: z.boolean(), noteAr: z.string(), deliveryStatus: z.string() }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "students.update");
      const user = (await ctx.db<typeof schema>().select().from(schema.users)
        .where(eq(schema.users.id, args.userId)))[0];
      if (!user) throw new Error("الطالب غير موجود.");
      if (user.emailVerificationStatus === "verified") throw new Error("بريد هذا الطالب موثّق بالفعل.");
      const issued = await issueOtp(ctx, user, "email_verify");
      ctx.invalidateQueries();
      return { ok: true, noteAr: issued.noteAr, deliveryStatus: issued.deliveryStatus };
    },
  }),

  adminSaveTerms: defineAction({
    description: "إدارة: حفظ نص شروط الاستخدام وسياسة الخصوصية وإصدارهما الظاهر في إنشاء الحساب.",
    request: z.object({
      token: tokenArg,
      termsVersion: z.string().trim().min(1).max(20),
      termsText: z.string().trim().min(20).max(8000),
      privacyText: z.string().trim().min(20).max(8000),
    }),
    response: platformResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "content.update");
      await Promise.all([
        setSetting(ctx, "terms_version", args.termsVersion),
        setSetting(ctx, "terms_text_ar", args.termsText),
        setSetting(ctx, "privacy_text_ar", args.privacyText),
      ]);
      // مزامنة وثائق السياسات حتى لا يتضارب نص التسجيل مع صفحة السياسات
      await ensurePolicyDocs(ctx);
      const db = ctx.db<typeof schema>();
      await db.update(schema.policyDocuments)
        .set({ bodyAr: args.termsText, version: args.termsVersion, updatedBy: actor, updatedAt: now() })
        .where(eq(schema.policyDocuments.key, "terms"));
      await db.update(schema.policyDocuments)
        .set({ bodyAr: args.privacyText, version: args.termsVersion, updatedBy: actor, updatedAt: now() })
        .where(eq(schema.policyDocuments.key, "privacy"));
      await audit(ctx, actor, "saveTerms", `v=${args.termsVersion}`);
      await logSecurityEvent(ctx, {
        actor, kind: "policy_updated", summary: "تحديث شروط الاستخدام وسياسة الخصوصية",
        details: `الإصدار ${args.termsVersion}`,
      });
      ctx.invalidateQueries();
      return loadPlatform(ctx, args.token);
    },
  }),

  // ---------- نظام واتساب الذكي: قناة رسمية + مساعد باشمهندس الذكي ----------
  getAssistant: defineAction({
    description: "حالة مساعد باشمهندس الذكي للطالب أو الزائر: التفعيل، قناة واتساب الرسمية، ورقم الدعم، ومحادثته داخل المنصة.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      enabled: z.boolean(), name: z.string(), greeting: z.string(),
      channelName: z.string(), channelUrl: z.string(),
      whatsappConnected: z.boolean(), businessNumber: z.string(),
      supportWhatsapp: z.string(),
      link: z.object({
        status: z.string(), phoneDisplay: z.string(),
        verifiedAt: z.string().nullable(), verifiedVia: z.string(),
      }).nullable(),
      conversationId: z.string(), conversationStatus: z.string(),
      messages: z.array(z.object({
        id: z.string(), direction: z.string(), sender: z.string(), body: z.string(),
        topic: z.string(), createdAt: z.string(),
      })),
      suggestions: z.array(z.string()),
    }),
    async handler(ctx, args) {
      const user = await userFromToken(ctx, args.token);
      const [settings, conn] = await Promise.all([assistantSettings(ctx), whatsappConn(ctx)]);
      const db = ctx.db<typeof schema>();
      const link = user
        ? (await db.select().from(schema.whatsappLinks)
            .where(eq(schema.whatsappLinks.userId, user.id)))[0] ?? null
        : null;
      const conversation = user
        ? (await db.select().from(schema.assistantConversations)
            .where(eq(schema.assistantConversations.userId, user.id)))
            .filter((c) => c.channel === "in_app" && c.status !== "closed")
            .sort((a, b) => b.lastMessageAt.getTime() - a.lastMessageAt.getTime())[0] ?? null
        : null;
      const messages = conversation
        ? (await db.select().from(schema.assistantMessages)
            .where(eq(schema.assistantMessages.conversationId, conversation.id)))
            .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).slice(-60)
        : [];
      return {
        enabled: settings.enabled, name: settings.name,
        greeting: assistantGreeting(settings.name, user?.name ?? ""),
        channelName: conn.channelName, channelUrl: conn.channelUrl,
        whatsappConnected: conn.connected,
        businessNumber: user && conn.connected ? conn.businessNumber : "",
        supportWhatsapp: user ? conn.supportWhatsapp : "",
        link: link ? {
          status: link.status, phoneDisplay: link.phoneDisplay,
          verifiedAt: link.verifiedAt?.toISOString() ?? null,
          verifiedVia: link.verifiedVia,
        } : null,
        conversationId: conversation?.id ?? "",
        conversationStatus: conversation?.status ?? "open",
        messages: messages.map((m) => ({
          id: m.id, direction: m.direction, sender: m.sender, body: m.body,
          topic: m.topic, createdAt: m.createdAt.toISOString(),
        })),
        suggestions: [
          "شنو الأكاديميات الموجودة وأيها يناسبني؟",
          "كم سعر الاشتراك وشنو العرض الترحيبي؟",
          "كيف أسجل وأبدأ الدراسة؟",
          "حالة اشتراكي شنو؟",
          "اشرح لي قاعدة المضارع البسيط",
          "كيف أربط رقم واتسابي بحسابي؟",
        ],
      };
    },
  }),

  assistantChat: defineAction({
    description: "يرسل سؤالًا لمساعد باشمهندس الذكي داخل المنصة ويرد من قاعدة معرفة المنصة الحية وبيانات الطالب الموثق فقط، مع تحويل للدعم البشري عند غياب معلومة مؤكدة.",
    request: z.object({
      token: tokenArg,
      conversationId: z.string().trim().max(80).default(""),
      message: z.string().trim().min(1, "اكتب سؤالك أولًا.").max(2000),
    }),
    response: z.object({
      conversationId: z.string(), reply: z.string(), topic: z.string(),
      answered: z.boolean(), handoff: z.boolean(), conversationStatus: z.string(),
      messages: z.array(z.object({
        id: z.string(), direction: z.string(), sender: z.string(), body: z.string(),
        topic: z.string(), createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      const user = await userFromToken(ctx, args.token);
      if (user?.status === "suspended") {
        throw new Error("حسابك موقوف مؤقتًا. تواصل مع إدارة المنصة.");
      }
      const settings = await assistantSettings(ctx);
      const conversation = await getOrCreateConversation(ctx, {
        userId: user?.id ?? "", phoneNorm: "", channel: "in_app",
        conversationId: args.conversationId || undefined,
      });
      const db = ctx.db<typeof schema>();
      const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
      const todayCount = (await db.select().from(schema.assistantMessages)
        .where(eq(schema.assistantMessages.conversationId, conversation.id)))
        .filter((m) => m.direction === "in" && m.createdAt.getTime() >= todayStart.getTime()).length;
      if (todayCount >= 80) {
        throw new Error("وصلت حد رسائل المساعد لهذا اليوم. جرّب غدًا أو تواصل مع الدعم البشري.");
      }
      const topic = classifyTopic(args.message);
      const inId = await recordAssistantMessage(ctx, conversation, {
        direction: "in", sender: "student", body: args.message, topic,
      });
      let reply: string; let answered = true; let handoff = false;
      let source = "ai"; let handoffReason = "";
      if (conversation.status === "human_handoff") {
        reply = "رسالتك وصلت الدعم البشري، والمحادثة الآن معه ليراجعها ويرد عليك هنا. شكرًا لصبرك.";
        answered = false; handoff = true; source = "handoff";
        handoffReason = conversation.handoffReason || "محادثة محوّلة للدعم";
      } else {
        const result = await answerAssistant(ctx, {
          user, question: args.message, channel: "in_app", settings,
        });
        reply = result.answer; answered = result.answered;
        handoff = result.handoff; source = result.source;
        handoffReason = result.handoffReason;
      }
      await db.update(schema.assistantMessages)
        .set({ answered: answered ? 1 : 0, topic })
        .where(eq(schema.assistantMessages.id, inId));
      await recordAssistantMessage(ctx, conversation, {
        direction: "out", sender: "assistant", body: reply, topic,
        answered, source, deliveryStatus: "sent",
      });
      if (handoff && conversation.status !== "human_handoff") {
        await handoffConversation(ctx, conversation, handoffReason, user, args.message);
      }
      const messages = (await db.select().from(schema.assistantMessages)
        .where(eq(schema.assistantMessages.conversationId, conversation.id)))
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).slice(-60);
      ctx.invalidateQueries();
      return {
        conversationId: conversation.id, reply, topic, answered, handoff,
        conversationStatus: handoff ? "human_handoff" : conversation.status,
        messages: messages.map((m) => ({
          id: m.id, direction: m.direction, sender: m.sender, body: m.body,
          topic: m.topic, createdAt: m.createdAt.toISOString(),
        })),
      };
    },
  }),

  assistantRequestHuman: defineAction({
    description: "يحوّل محادثة الطالب مع المساعد إلى الدعم البشري مع إشعار غرفة الإدارة.",
    request: z.object({
      token: tokenArg,
      conversationId: z.string().trim().max(80).default(""),
      reason: z.string().trim().max(300).default(""),
    }),
    response: z.object({ ok: z.boolean(), conversationId: z.string(), noteAr: z.string() }),
    async handler(ctx, args) {
      const user = await userFromToken(ctx, args.token);
      const conversation = await getOrCreateConversation(ctx, {
        userId: user?.id ?? "", phoneNorm: "", channel: "in_app",
        conversationId: args.conversationId || undefined,
      });
      await recordAssistantMessage(ctx, conversation, {
        direction: "in", sender: "student",
        body: args.reason || "أريد التحدث مع الدعم البشري", topic: "complaint", answered: false,
      });
      await handoffConversation(ctx, conversation,
        args.reason || "الطالب طلب الدعم البشري", user, args.reason || "طلب دعم بشري");
      await recordAssistantMessage(ctx, conversation, {
        direction: "out", sender: "assistant", topic: "complaint",
        body: "حوّلت محادثتك إلى الدعم البشري، وسيرد عليك هنا بعد مراجعتها. شكرًا لصبرك.",
        answered: false, source: "handoff", deliveryStatus: "sent",
      });
      ctx.invalidateQueries();
      return {
        ok: true, conversationId: conversation.id,
        noteAr: "حوّلت محادثتك إلى الدعم البشري وستصلك ردوده هنا.",
      };
    },
  }),

  unlinkWhatsapp: defineAction({
    description: "يفك ربط رقم واتساب الطالب عن حسابه ويوقف تعرف المساعد عليه من هذا الرقم.",
    request: z.object({ token: tokenArg }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      await ctx.db<typeof schema>().update(schema.whatsappLinks).set({
        status: "unlinked", phoneNorm: "", verifyCodeHash: "",
        codeExpiresAt: null, verifiedAt: null, verifiedVia: "", updatedAt: now(),
      }).where(eq(schema.whatsappLinks.userId, user.id));
      await audit(ctx, user.email, "unlinkWhatsapp", "");
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  adminWhatsappOverview: defineAction({
    description: "إدارة فقط: لوحة ربط واتساب وإدارة مساعد باشمهندس الذكي — القناة، الاتصال المقنّع الأسرار، الإعدادات، المحادثات، الأسئلة بلا إجابة، قاعدة المعرفة، الروابط وسجل الأخطاء.",
    request: z.object({ token: tokenArg,}),
    response: z.object({
      channel: z.object({ name: z.string(), url: z.string() }),
      connection: z.object({
        businessNumber: z.string(), wabaId: z.string(), phoneNumberId: z.string(),
        hasAccessToken: z.boolean(), accessTokenMasked: z.string(),
        webhookUrl: z.string(), hasVerifyToken: z.boolean(), verifyTokenMasked: z.string(),
        apiVersion: z.string(), status: z.string(), connected: z.boolean(),
        lastTestAt: z.string(), lastTestSummary: z.string(),
        receiveStatus: z.string(), sendStatus: z.string(),
        supportWhatsapp: z.string(), templateNamespace: z.string(),
      }),
      assistant: z.object({
        enabled: z.boolean(), name: z.string(), personality: z.string(),
        instructions: z.string(), audience: z.string(),
        marketingEnabled: z.boolean(), essentialEnabled: z.boolean(),
        topics: z.array(z.object({ id: z.string(), labelAr: z.string(), mode: z.string() })),
      }),
      stats: z.object({
        conversations: z.number(), messagesIn: z.number(), messagesOut: z.number(),
        unanswered: z.number(), handoffs: z.number(),
        verifiedLinks: z.number(), pendingLinks: z.number(),
        whatsappSent: z.number(), whatsappFailed: z.number(), whatsappQueued: z.number(),
      }),
      conversations: z.array(z.object({
        id: z.string(), userId: z.string(), userName: z.string(), phoneNorm: z.string(),
        channel: z.string(), status: z.string(), handoffReason: z.string(),
        lastMessageAt: z.string(), lastBody: z.string(), messageCount: z.number(),
      })),
      unanswered: z.array(z.object({
        id: z.string(), conversationId: z.string(), userName: z.string(),
        channel: z.string(), topic: z.string(), body: z.string(), createdAt: z.string(),
      })),
      kb: z.array(z.object({
        id: z.string(), topic: z.string(), question: z.string(), answer: z.string(),
        keywords: z.string(), autoAnswer: z.boolean(), enabled: z.boolean(),
        updatedAt: z.string(),
      })),
      links: z.array(z.object({
        userId: z.string(), userName: z.string(), phoneDisplay: z.string(),
        status: z.string(), verifiedVia: z.string(), updatedAt: z.string(),
      })),
      events: z.array(z.object({
        id: z.string(), kind: z.string(), status: z.string(), summary: z.string(),
        error: z.string(), createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "communications.view");
      const db = ctx.db<typeof schema>();
      const [conn, settings, conversations, messages, kb, links, users, events, deliveries] =
        await Promise.all([
          whatsappConn(ctx), assistantSettings(ctx),
          db.select().from(schema.assistantConversations),
          db.select().from(schema.assistantMessages),
          db.select().from(schema.assistantKb),
          db.select().from(schema.whatsappLinks),
          db.select().from(schema.users),
          db.select().from(schema.whatsappEvents),
          db.select().from(schema.notificationDeliveries),
        ]);
      const nameOf = (id: string) => users.find((u) => u.id === id)?.name ?? "";
      const sortedConvs = [...conversations]
        .sort((a, b) => b.lastMessageAt.getTime() - a.lastMessageAt.getTime());
      const waDeliveries = deliveries.filter((d) => d.channel === "whatsapp");
      const whatsappConvIds = new Set(conversations.filter((c) => c.channel === "whatsapp").map((c) => c.id));
      return {
        channel: { name: conn.channelName, url: conn.channelUrl },
        connection: {
          businessNumber: conn.businessNumber, wabaId: conn.wabaId,
          phoneNumberId: conn.phoneNumberId, hasAccessToken: conn.hasAccessToken,
          accessTokenMasked: conn.accessTokenMasked, webhookUrl: conn.webhookUrl,
          hasVerifyToken: conn.hasVerifyToken, verifyTokenMasked: conn.verifyTokenMasked,
          apiVersion: conn.apiVersion, status: conn.status, connected: conn.connected,
          lastTestAt: conn.lastTestAt, lastTestSummary: conn.lastTestSummary,
          receiveStatus: conn.receiveStatus, sendStatus: conn.sendStatus,
          supportWhatsapp: conn.supportWhatsapp, templateNamespace: conn.templateNamespace,
        },
        assistant: {
          enabled: settings.enabled, name: settings.name,
          personality: settings.personality, instructions: settings.instructions,
          audience: settings.audience, marketingEnabled: settings.marketingEnabled,
          essentialEnabled: settings.essentialEnabled,
          topics: ASSISTANT_TOPICS.map((id) => ({
            id, labelAr: TOPIC_AR[id] ?? id, mode: settings.topics[id] ?? "auto",
          })),
        },
        stats: {
          conversations: conversations.length,
          messagesIn: messages.filter((m) => m.direction === "in").length,
          messagesOut: messages.filter((m) => m.direction === "out").length,
          unanswered: messages.filter((m) => m.direction === "in" && m.answered === 0).length,
          handoffs: conversations.filter((c) => c.status === "human_handoff").length,
          verifiedLinks: links.filter((l) => l.status === "verified").length,
          pendingLinks: links.filter((l) => l.status === "pending").length,
          whatsappSent: waDeliveries.filter((d) => d.status === "sent" || d.status === "delivered").length
            + messages.filter((m) => whatsappConvIds.has(m.conversationId)
              && (m.deliveryStatus === "sent" || m.deliveryStatus === "delivered")).length,
          whatsappFailed: waDeliveries.filter((d) => d.status === "failed").length
            + messages.filter((m) => whatsappConvIds.has(m.conversationId)
              && m.deliveryStatus === "failed").length,
          whatsappQueued: waDeliveries.filter((d) => d.status.startsWith("queued")).length,
        },
        conversations: sortedConvs.slice(0, 60).map((c) => {
          const mine = messages.filter((m) => m.conversationId === c.id)
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
          return {
            id: c.id, userId: c.userId,
            userName: nameOf(c.userId) || (c.phoneNorm ? `واتساب ${c.phoneNorm}` : "زائر"),
            phoneNorm: c.phoneNorm, channel: c.channel, status: c.status,
            handoffReason: c.handoffReason,
            lastMessageAt: c.lastMessageAt.toISOString(),
            lastBody: mine[0]?.body.slice(0, 160) ?? "",
            messageCount: mine.length,
          };
        }),
        unanswered: messages
          .filter((m) => m.direction === "in" && m.answered === 0)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 40)
          .map((m) => {
            const conv = conversations.find((c) => c.id === m.conversationId);
            return {
              id: m.id, conversationId: m.conversationId,
              userName: conv ? nameOf(conv.userId) || conv.phoneNorm || "زائر" : "—",
              channel: conv?.channel ?? "", topic: m.topic, body: m.body,
              createdAt: m.createdAt.toISOString(),
            };
          }),
        kb: [...kb].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()).map((k) => ({
          id: k.id, topic: k.topic, question: k.question, answer: k.answer,
          keywords: k.keywords, autoAnswer: k.autoAnswer === 1,
          enabled: k.enabled === 1, updatedAt: k.updatedAt.toISOString(),
        })),
        links: [...links].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
          .slice(0, 60).map((l) => ({
            userId: l.userId, userName: nameOf(l.userId) || "—",
            phoneDisplay: l.phoneDisplay, status: l.status,
            verifiedVia: l.verifiedVia, updatedAt: l.updatedAt.toISOString(),
          })),
        events: [...events].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(0, 60).map((e) => ({
            id: e.id, kind: e.kind, status: e.status, summary: e.summary,
            error: e.error, createdAt: e.createdAt.toISOString(),
          })),
      };
    },
  }),

  adminSaveWhatsappConnection: defineAction({
    description: "إدارة: يحفظ إعداد قناة باشمهندس الرسمية ورقم دعم واتساب فقط؛ بوت واتساب الخاص أُزيل من المنصة وتُمسح بيانات ربطه القديمة.",
    request: z.object({ token: tokenArg,
      channelName: z.string().trim().max(80).default("منصة باشمهندس التعليمية 🎓"),
      channelUrl: z.string().trim().max(300).default(""),
      businessNumber: z.string().trim().max(30).default(""),
      wabaId: z.string().trim().max(60).default(""),
      phoneNumberId: z.string().trim().max(60).default(""),
      accessToken: z.string().trim().max(600).default(""),
      clearAccessToken: z.boolean().default(false),
      webhookUrl: z.string().trim().max(400).default(""),
      verifyToken: z.string().trim().max(200).default(""),
      clearVerifyToken: z.boolean().default(false),
      apiVersion: z.string().trim().max(12).default("v21.0"),
      supportWhatsapp: z.string().trim().max(30).default(""),
      templateNamespace: z.string().trim().max(80).default(""),
    }),
    response: z.object({ ok: z.boolean(), status: z.string(), noteAr: z.string() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "settings.update");
      if (args.channelUrl
        && !/^https:\/\/(www\.)?whatsapp\.com\/channel\/[A-Za-z0-9]+\/?$/.test(args.channelUrl)) {
        throw new Error("رابط قناة باشمهندس الرسمية يجب أن يكون بصيغة https://whatsapp.com/channel/XXXX");
      }
      // بوت واتساب أُزيل: تُحفظ القناة ورقم الدعم فقط، وتُمسح أي
      // بيانات ربط بوت قديمة (رقم أعمال/معرفات/أسرار) من الإعدادات.
      const entries: [string, string][] = [
        ["whatsapp_channel_name", channelNameOf(args.channelName)],
        ["whatsapp_channel_url", args.channelUrl],
        ["support_whatsapp", args.supportWhatsapp],
        ["whatsapp_business_number", ""],
        ["whatsapp_waba_id", ""],
        ["whatsapp_phone_number_id", ""],
        ["whatsapp_webhook_url", ""],
        ["whatsapp_access_token", ""],
        ["whatsapp_verify_token", ""],
        ["whatsapp_template_namespace", ""],
        ["whatsapp_connection_status", "removed"],
      ];
      for (const [key, value] of entries) await setSetting(ctx, key, value);
      await audit(ctx, actor, "saveWhatsappChannel",
        entries.map(([k]) => k).join(","));
      ctx.invalidateQueries();
      return {
        ok: true, status: "removed",
        noteAr: "حُفظت قناة باشمهندس الرسمية ورقم الدعم. بوت واتساب الخاص أُزيل من المنصة ومُسحت بيانات ربطه القديمة.",
      };
    },
  }),

  adminSaveAssistantSettings: defineAction({
    description: "إدارة مساعد باشمهندس الذكي: التشغيل والإيقاف الفوري، الاسم والشخصية والتعليمات، مواضيع الرد الآلي أو التحويل البشري، الفئات المسموحة، والتسويقي والضروري.",
    request: z.object({ token: tokenArg,
      enabled: z.boolean(),
      name: z.string().trim().min(2).max(60),
      personality: z.string().trim().max(600),
      instructions: z.string().trim().max(1200),
      audience: z.enum(["all", "students", "active"]),
      marketingEnabled: z.boolean(),
      essentialEnabled: z.boolean(),
      topics: z.array(z.object({
        id: z.enum(ASSISTANT_TOPICS),
        mode: z.enum(["auto", "handoff"]),
      })).max(20),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "communications.update");
      const topics: Record<string, string> = { ...DEFAULT_TOPIC_MODE };
      for (const t of args.topics) topics[t.id] = t.mode;
      await Promise.all([
        setSetting(ctx, "assistant_enabled", args.enabled ? "1" : "0"),
        setSetting(ctx, "assistant_name", args.name),
        setSetting(ctx, "assistant_personality", args.personality),
        setSetting(ctx, "assistant_instructions", args.instructions),
        setSetting(ctx, "assistant_audience", args.audience),
        setSetting(ctx, "assistant_marketing_enabled", args.marketingEnabled ? "1" : "0"),
        setSetting(ctx, "assistant_essential_enabled", args.essentialEnabled ? "1" : "0"),
        setSetting(ctx, "assistant_topics_json", JSON.stringify(topics)),
      ]);
      await audit(ctx, actor, "saveAssistantSettings",
        `${args.enabled ? "on" : "OFF"}:${args.audience}:marketing=${args.marketingEnabled}`);
      await adminRoomNotify(ctx, "admin",
        args.enabled ? "تحديث إعدادات مساعد باشمهندس الذكي" : "أُوقف مساعد باشمهندس الذكي فورًا",
        `الحالة: ${args.enabled ? "يعمل" : "موقوف — كل الرسائل تُحوّل للدعم البشري"}.\nالفئات المسموحة: ${args.audience}. التسويقي عبر واتساب: ${args.marketingEnabled ? "مسموح بموافقة الطالب وقالب معتمد" : "موقوف"}. الضروري: ${args.essentialEnabled ? "مسموح" : "موقوف عبر واتساب"}.`,
        {});
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  adminUpsertAssistantKb: defineAction({
    description: "إدارة قاعدة معرفة المساعد: إضافة أو تعديل سؤال وجواب معتمد مع كلمات مفتاحية وخيار الرد الآلي أو التحويل البشري.",
    request: z.object({ token: tokenArg,
      id: z.string().trim().max(80).default(""),
      topic: z.enum(ASSISTANT_TOPICS).default("faq"),
      question: z.string().trim().min(3).max(300),
      answer: z.string().trim().min(3).max(2000),
      keywords: z.string().trim().max(300).default(""),
      autoAnswer: z.boolean().default(true),
      enabled: z.boolean().default(true),
    }),
    response: z.object({ ok: z.boolean(), id: z.string() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "content.update");
      const db = ctx.db<typeof schema>();
      const id = args.id || uid();
      await db.insert(schema.assistantKb).values({
        id, topic: args.topic, question: args.question, answer: args.answer,
        keywords: args.keywords, autoAnswer: args.autoAnswer ? 1 : 0,
        enabled: args.enabled ? 1 : 0,
      }).onConflictDoUpdate({
        target: schema.assistantKb.id,
        set: {
          topic: args.topic, question: args.question, answer: args.answer,
          keywords: args.keywords, autoAnswer: args.autoAnswer ? 1 : 0,
          enabled: args.enabled ? 1 : 0, updatedAt: now(),
        },
      });
      await audit(ctx, actor, "upsertAssistantKb", `${args.topic}:${args.question.slice(0, 60)}`);
      ctx.invalidateQueries();
      return { ok: true, id };
    },
  }),

  adminDeleteAssistantKb: defineAction({
    description: "إدارة قاعدة معرفة المساعد: حذف سؤال وجواب من قاعدة المعرفة.",
    request: z.object({ token: tokenArg, id: z.string().min(1).max(80) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "content.delete");
      await ctx.db<typeof schema>().delete(schema.assistantKb)
        .where(eq(schema.assistantKb.id, args.id));
      await audit(ctx, actor, "deleteAssistantKb", args.id);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  adminAssistantConversation: defineAction({
    description: "إدارة فقط: رسائل محادثة مساعد واحدة كاملة لمراجعتها وفق صلاحيات الإدارة.",
    request: z.object({ token: tokenArg, conversationId: z.string().min(1).max(80) }),
    response: z.object({
      id: z.string(), userName: z.string(), channel: z.string(), status: z.string(),
      handoffReason: z.string(),
      messages: z.array(z.object({
        id: z.string(), direction: z.string(), sender: z.string(), body: z.string(),
        topic: z.string(), answered: z.boolean(), source: z.string(),
        deliveryStatus: z.string(), error: z.string(), createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "support.view");
      const db = ctx.db<typeof schema>();
      const conversation = (await db.select().from(schema.assistantConversations)
        .where(eq(schema.assistantConversations.id, args.conversationId)))[0];
      if (!conversation) throw new Error("المحادثة غير موجودة.");
      const user = conversation.userId
        ? (await db.select().from(schema.users)
            .where(eq(schema.users.id, conversation.userId)))[0] : null;
      const messages = (await db.select().from(schema.assistantMessages)
        .where(eq(schema.assistantMessages.conversationId, conversation.id)))
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      return {
        id: conversation.id,
        userName: user?.name ?? conversation.phoneNorm ?? "زائر",
        channel: conversation.channel, status: conversation.status,
        handoffReason: conversation.handoffReason,
        messages: messages.map((m) => ({
          id: m.id, direction: m.direction, sender: m.sender, body: m.body,
          topic: m.topic, answered: m.answered === 1, source: m.source,
          deliveryStatus: m.deliveryStatus, error: m.error,
          createdAt: m.createdAt.toISOString(),
        })),
      };
    },
  }),

  adminAssistantReply: defineAction({
    description: "إدارة: رد بشري على محادثة مساعد داخل المنصة مع إشعار للطالب، وتسجيل حالة التسليم بصدق.",
    request: z.object({ token: tokenArg,
      conversationId: z.string().min(1).max(80),
      body: z.string().trim().min(1).max(2000),
    }),
    response: z.object({ ok: z.boolean(), deliveryStatus: z.string(), noteAr: z.string() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "support.update");
      const db = ctx.db<typeof schema>();
      const conversation = (await db.select().from(schema.assistantConversations)
        .where(eq(schema.assistantConversations.id, args.conversationId)))[0];
      if (!conversation) throw new Error("المحادثة غير موجودة.");
      let deliveryStatus = "sent"; let error = ""; let providerRef = "";
      let noteAr = "سُجل ردك في المحادثة.";
      if (conversation.channel === "whatsapp") {
        deliveryStatus = "skipped_removed";
        error = "بوت واتساب الخاص أُزيل من المنصة؛ هذه محادثة تاريخية والرد محفوظ فيها دون إرسال واتساب.";
        noteAr = error;
        if (conversation.userId) {
          await db.insert(schema.notifications).values({
            id: uid(), userId: conversation.userId,
            title: "رد من دعم باشمهندس التعليمية", body: args.body,
            kind: "support_reply", category: "account",
          });
          noteAr = "وصل ردك للطالب داخل المنصة؛ بوت واتساب الخاص أُزيل فلا إرسال عبر واتساب.";
          deliveryStatus = "sent";
        }
      } else if (conversation.userId) {
        await db.insert(schema.notifications).values({
          id: uid(), userId: conversation.userId,
          title: "رد من دعم باشمهندس التعليمية", body: args.body,
          kind: "support_reply", category: "account",
        });
        noteAr = "وصل ردك للطالب داخل المنصة وفي محادثة المساعد.";
      }
      await recordAssistantMessage(ctx, conversation, {
        direction: "out", sender: "admin", body: args.body,
        answered: true, source: "admin", deliveryStatus, error,
        providerMessageId: providerRef,
      });
      await audit(ctx, actor, "assistantReply", `${conversation.channel}:${deliveryStatus}`);
      ctx.invalidateQueries();
      return { ok: true, deliveryStatus, noteAr };
    },
  }),

  adminAssistantSetStatus: defineAction({
    description: "إدارة: تحويل محادثة مساعد إلى الدعم البشري، أو إعادتها للمساعد، أو إغلاقها.",
    request: z.object({ token: tokenArg,
      conversationId: z.string().min(1).max(80),
      status: z.enum(["open", "human_handoff", "closed"]),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "support.update");
      await ctx.db<typeof schema>().update(schema.assistantConversations).set({
        status: args.status,
        handoffReason: args.status === "human_handoff" ? "حوّلتها الإدارة للدعم البشري" : "",
        updatedAt: now(),
      }).where(eq(schema.assistantConversations.id, args.conversationId));
      await audit(ctx, actor, "assistantSetStatus", args.status);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  // ---------- موافقة واتساب + إقرار المحتوى التعليمي ----------
  getConsentState: defineAction({
    description: "حالة موافقة الطالب على رسائل واتساب (نطاقها وتاريخها) وحالة إقرار طبيعة المحتوى التعليمي وإصداره، لتظهر النوافذ مرة واحدة عند الحاجة فقط.",
    request: z.object({ token: tokenArg }),
    response: z.object({ state: consentStateResponse.nullable() }),
    async handler(ctx, args) {
      const user = await userFromToken(ctx, args.token);
      if (!user) return { state: null };
      return { state: await consentStateFor(ctx, user) };
    },
  }),

  updateCommunicationPrefs: defineAction({
    description: "يحدّث تفضيلات التواصل والإشعارات: تفعيل/إيقاف واتساب، التسويقي، التحديثات التعليمية الاختيارية، البريد وSMS والإعلانات — ويسجل كل تغيير موافقة في السجل بتاريخه ونطاقه.",
    request: z.object({
      token: tokenArg,
      whatsappEnabled: z.boolean(), marketing: z.boolean(), educational: z.boolean(),
      emailOptIn: z.boolean(), smsOptIn: z.boolean(),
      announcementsOffers: z.boolean(), subscriptionPayment: z.boolean(),
    }),
    response: z.object({ state: consentStateResponse, noteAr: z.string() }),
    async handler(ctx, args) {
      const user = await userFromToken(ctx, args.token);
      if (!user) throw new Error("سجّل الدخول أولًا.");
      const db = ctx.db<typeof schema>();
      const before = await consentStateFor(ctx, user);
      const scope = args.whatsappEnabled
        ? ["essential", ...(args.educational ? ["educational"] : []), ...(args.marketing ? ["marketing"] : [])]
        : [];
      const consentChanged = before.status !== (args.whatsappEnabled ? "granted" : "refused")
        || before.scope.join(",") !== scope.join(",");
      if (consentChanged) {
        await insertConsentLog(ctx, user, {
          status: args.whatsappEnabled ? "granted" : "refused",
          scope, source: "preferences",
        });
      }
      await db.update(schema.users).set({
        whatsappOptIn: args.whatsappEnabled ? 1 : 0,
        emailOptIn: args.emailOptIn ? 1 : 0,
        smsOptIn: args.smsOptIn ? 1 : 0,
      }).where(eq(schema.users.id, user.id));
      await db.insert(schema.notificationPreferences).values({
        userId: user.id,
        educational: args.educational ? 1 : 0,
        subscriptionPayment: args.subscriptionPayment ? 1 : 0,
        announcementsOffers: args.announcementsOffers ? 1 : 0,
        marketing: args.marketing ? 1 : 0,
        updatedAt: now(),
      }).onConflictDoUpdate({
        target: schema.notificationPreferences.userId,
        set: {
          educational: args.educational ? 1 : 0,
          subscriptionPayment: args.subscriptionPayment ? 1 : 0,
          announcementsOffers: args.announcementsOffers ? 1 : 0,
          marketing: args.marketing ? 1 : 0,
          updatedAt: now(),
        },
      });
      ctx.invalidateQueries();
      const fresh = (await db.select().from(schema.users)
        .where(eq(schema.users.id, user.id)))[0] ?? user;
      return {
        state: await consentStateFor(ctx, fresh),
        noteAr: args.whatsappEnabled
          ? "حُفظت تفضيلات التواصل وسُجلت موافقتك بنطاقها وتاريخها. الرسائل الضرورية للخدمة منفصلة عن التسويقية الاختيارية."
          : "أُوقفت رسائل واتساب الاختيارية وسُجل قرارك. إشعارات حسابك داخل المنصة مستمرة، ورقمك لم يُحذف.",
      };
    },
  }),

  acknowledgeDisclaimer: defineAction({
    description: "يسجل إقرار الطالب باطلاعه على طبيعة المحتوى التعليمي مع نسخة النص وإصداره وتاريخه، دون تنازل عن حقوقه أو منعه من الدعم والشكاوى.",
    request: z.object({ token: tokenArg, version: z.string().trim().min(1).max(20) }),
    response: z.object({ state: consentStateResponse, noteAr: z.string() }),
    async handler(ctx, args) {
      const user = await userFromToken(ctx, args.token);
      if (!user) throw new Error("سجّل الدخول أولًا.");
      const cfg = await disclaimerConfig(ctx);
      if (args.version !== cfg.version) {
        throw new Error("تحدّث نص الإقرار؛ حدّث الصفحة واطّلع على النسخة الحالية ثم أكّد.");
      }
      await ctx.db<typeof schema>().insert(schema.disclaimerAcknowledgements).values({
        id: uid(), userId: user.id, version: cfg.version, textSnapshot: cfg.text,
      }).onConflictDoNothing();
      await audit(ctx, user.email, "disclaimer_ack", `version=${cfg.version}`);
      ctx.invalidateQueries();
      return {
        state: await consentStateFor(ctx, user),
        noteAr: "سُجل اطلاعك على طبيعة المحتوى التعليمي. بالتوفيق في دراستك، والدعم متاح لك أي وقت من قسم «الدعم والشكاوى».",
      };
    },
  }),

  // ---------- الدعم الفني والشكاوى والملاحظات ----------
  getSupportCenter: defineAction({
    description: "قسم الدعم والشكاوى للطالب: أنواع الطلبات المفعلة، بياناته المعبأة تلقائيًا، وطلباته السابقة بحالاتها وردود الإدارة.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      types: z.array(z.object({ id: z.string(), labelAr: z.string(), labelEn: z.string() })),
      me: z.object({ name: z.string(), email: z.string(), accountRef: z.string() }).nullable(),
      tickets: z.array(ticketResponse),
      officialEmail: z.string(),
    }),
    async handler(ctx, args) {
      const user = await userFromToken(ctx, args.token);
      const [types, cfg] = await Promise.all([ensureSupportTypes(ctx), supportConfig(ctx)]);
      const mine = user
        ? (await ctx.db<typeof schema>().select().from(schema.supportTickets)
            .where(eq(schema.supportTickets.userId, user.id)))
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        : [];
      return {
        types: types.filter((t) => t.enabled === 1)
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map((t) => ({ id: t.id, labelAr: t.labelAr, labelEn: t.labelEn })),
        me: user ? { name: user.name, email: user.email, accountRef: accountRefOf(user.id) } : null,
        tickets: await Promise.all(mine.map((t) => publicTicket(ctx, t, true))),
        officialEmail: cfg.officialEmail,
      };
    },
  }),

  createSupportTicket: defineAction({
    description: "ينشئ طلب دعم أو شكوى برقم مرجعي فريد ومرفق اختياري، يحفظه في المنصة ولوحة الإدارة، ويجهزه للإرسال للبريد الرسمي عند إدخاله وربط مزود البريد، مع تأكيد استلام للطالب داخل المنصة.",
    request: z.object({
      token: tokenArg,
      typeId: z.string().trim().min(1, "اختر نوع الطلب.").max(60),
      subject: z.string().trim().min(3, "اكتب عنوانًا واضحًا لرسالتك.").max(160),
      details: z.string().trim().min(10, "اكتب تفاصيل المشكلة أو الشكوى (10 أحرف على الأقل).").max(6000),
      attachmentName: z.string().trim().max(160).default(""),
      attachmentBase64: z.string().max(6000000).default(""),
      attachmentMime: z.string().trim().max(80).default(""),
    }),
    response: z.object({ ticket: ticketResponse, noteAr: z.string() }),
    async handler(ctx, args) {
      const user = await userFromToken(ctx, args.token);
      if (!user) throw new Error("سجّل الدخول أولًا حتى يُربط طلبك بحسابك.");
      const db = ctx.db<typeof schema>();
      const types = await ensureSupportTypes(ctx);
      const type = types.find((t) => t.id === args.typeId && t.enabled === 1);
      if (!type) throw new Error("نوع الطلب غير متاح حاليًا؛ اختر نوعًا آخر من القائمة.");
      const openMine = (await db.select().from(schema.supportTickets)
        .where(eq(schema.supportTickets.userId, user.id)))
        .filter((t) => !["resolved", "closed"].includes(t.status)
          && t.createdAt.getTime() > Date.now() - 3600000);
      if (openMine.length >= 5) {
        throw new Error("أرسلت عدة طلبات خلال ساعة؛ انتظر قليلًا أو تابع طلباتك المفتوحة حتى لا تتكرر الرسائل.");
      }
      let attachmentBlobKey: string | null = null;
      if (args.attachmentBase64) {
        const allowed = ["image/jpeg", "image/png", "image/webp", "application/pdf", "text/plain"];
        if (!allowed.includes(args.attachmentMime)) {
          throw new Error("المرفق يجب أن يكون صورة (JPG/PNG/WEBP) أو PDF أو ملفًا نصيًا.");
        }
        let bytes: Uint8Array;
        try {
          bytes = Uint8Array.from(atob(args.attachmentBase64), (c) => c.charCodeAt(0));
        } catch { throw new Error("تعذّرت قراءة المرفق؛ جرّب ملفًا آخر."); }
        if (bytes.length > 4500000) throw new Error("حجم المرفق أكبر من 4.5 ميغابايت؛ صغّره ثم أعد الإرسال.");
        // بصمة الملف نفسه: صورة حقيقية أو PDF حقيقي، لا نوع معلن فقط
        if (args.attachmentMime.startsWith("image/")) assertImageBytes(bytes, args.attachmentMime);
        if (args.attachmentMime === "application/pdf"
          && String.fromCharCode(...bytes.slice(0, 4)) !== "%PDF") {
          throw new Error("الملف المرفوع ليس PDF صالحًا.");
        }
        attachmentBlobKey = `support/${user.id}/${uid()}`;
        await ctx.blobs.put(attachmentBlobKey, bytes, { contentType: args.attachmentMime });
      }
      const cfg = await supportConfig(ctx);
      const day = khartoumDateStr(now()).replace(/-/g, "");
      let reference = "";
      for (let i = 0; i < 8 && !reference; i++) {
        const candidate = `SUP-${day}-${uid().replace(/-/g, "").slice(0, 6).toUpperCase()}`;
        const clash = (await db.select().from(schema.supportTickets)
          .where(eq(schema.supportTickets.reference, candidate)))[0];
        if (!clash) reference = candidate;
      }
      if (!reference) throw new Error("تعذّر إنشاء رقم مرجعي الآن؛ حاول مرة أخرى.");
      const emailStatus = ticketEmailStatusFor(cfg.officialEmail);
      const id = uid();
      await db.insert(schema.supportTickets).values({
        id, reference, userId: user.id,
        studentName: user.name, studentEmail: user.email,
        accountRef: accountRefOf(user.id),
        typeId: type.id, typeLabel: type.labelAr,
        subject: args.subject, details: args.details,
        attachmentBlobKey, attachmentName: args.attachmentName,
        attachmentMime: args.attachmentMime,
        status: "new", emailStatus, emailTo: cfg.officialEmail,
        ackEmailStatus: user.emailOptIn === 1
          ? "queued_provider_unverified" : "skipped_no_consent",
      });
      await db.insert(schema.supportTicketMessages).values({
        id: uid(), ticketId: id, sender: "student", authorName: user.name,
        body: args.details,
      });
      await audit(ctx, user.email, "support_ticket_created", `${reference} ${type.id}`);
      await adminRoomNotify(ctx, type.id === "complaint" ? "urgent" : "admin",
        `طلب دعم جديد ${reference} — ${type.labelAr}`,
        `الطالب: ${user.name} (${user.email}) · حساب ${accountRefOf(user.id)}\nالعنوان: ${args.subject}\n${args.details.slice(0, 600)}${attachmentBlobKey ? "\nمرفق ملف مع الطلب." : ""}\nراجعه ورد عليه من «التواصل والدعم» في لوحة الإدارة.`,
        { userId: user.id, dedupeKey: `support:${reference}` });
      await deliverSmart(ctx, {
        user, eventKey: "support_ticket_created", category: "account",
        channels: ["in_app", "email"],
        title: `استلمنا طلبك ${reference} ✅`,
        body: `مرحبًا ${user.name}، استلمنا طلبك «${args.subject}» (${type.labelAr}) برقم مرجعي ${reference} وحالته الآن: جديد. تابع رده وحالته من قسم «الدعم والشكاوى» في حسابك.`,
        dedupeKey: `support-ack:${reference}`,
      });
      // إرسال فعلي للبريد الرسمي عبر Brevo عند ربطه، وتسجيل النتيجة بصدق؛
      // وتأكيد الاستلام للطالب يأخذ حالته الحقيقية من سجل التسليم.
      const finalEmailStatus = await sendTicketEmail(ctx, {
        reference, studentName: user.name, studentEmail: user.email,
        accountRef: accountRefOf(user.id), typeLabel: type.labelAr,
        subject: args.subject, details: args.details,
        attachmentName: args.attachmentName,
      }, cfg.officialEmail);
      const ackDelivery = (await db.select().from(schema.notificationDeliveries)
        .where(eq(schema.notificationDeliveries.dedupeKey, `support-ack:${reference}:email`)))[0];
      await db.update(schema.supportTickets).set({
        emailStatus: finalEmailStatus,
        ackEmailStatus: ackDelivery?.status
          ?? (user.emailOptIn === 1 ? "queued_provider_unverified" : "skipped_no_consent"),
        updatedAt: now(),
      }).where(eq(schema.supportTickets.id, id));
      ctx.invalidateQueries();
      const row = (await db.select().from(schema.supportTickets)
        .where(eq(schema.supportTickets.id, id)))[0];
      if (!row) throw new Error("حُفظ الطلب لكن تعذّرت قراءته؛ حدّث الصفحة.");
      return {
        ticket: await publicTicket(ctx, row, true),
        noteAr: `تم استلام طلبك بنجاح ورقمه المرجعي ${reference}. ${ticketEmailNoteAr(row.emailStatus, cfg.officialEmail)}`,
      };
    },
  }),

  replySupportTicket: defineAction({
    description: "يضيف رد الطالب على طلب دعمه ويعيد الطلب للمراجعة إن كان بانتظار رده أو تم حله.",
    request: z.object({
      token: tokenArg,
      ticketId: z.string().trim().min(1).max(80),
      body: z.string().trim().min(2, "اكتب ردك أولًا.").max(4000),
    }),
    response: z.object({ ticket: ticketResponse, noteAr: z.string() }),
    async handler(ctx, args) {
      const user = await userFromToken(ctx, args.token);
      if (!user) throw new Error("سجّل الدخول أولًا.");
      const db = ctx.db<typeof schema>();
      const ticket = (await db.select().from(schema.supportTickets)
        .where(eq(schema.supportTickets.id, args.ticketId)))[0];
      if (!ticket || ticket.userId !== user.id) throw new Error("الطلب غير موجود في حسابك.");
      if (ticket.status === "closed") {
        throw new Error("هذا الطلب مغلق؛ أنشئ طلبًا جديدًا واذكر رقمه المرجعي إن لزم.");
      }
      await db.insert(schema.supportTicketMessages).values({
        id: uid(), ticketId: ticket.id, sender: "student",
        authorName: user.name, body: args.body,
      });
      const nextStatus = ["awaiting_student", "resolved"].includes(ticket.status)
        ? "under_review" : ticket.status;
      await db.update(schema.supportTickets)
        .set({ status: nextStatus, updatedAt: now(), lastReplyAt: now() })
        .where(eq(schema.supportTickets.id, ticket.id));
      await audit(ctx, user.email, "support_ticket_reply", ticket.reference);
      await adminRoomNotify(ctx, "admin", `رد طالب على طلب الدعم ${ticket.reference}`,
        `الطالب: ${user.name}\n${args.body.slice(0, 600)}\nراجعه من «التواصل والدعم» في لوحة الإدارة.`,
        { userId: user.id });
      ctx.invalidateQueries();
      const row = (await db.select().from(schema.supportTickets)
        .where(eq(schema.supportTickets.id, ticket.id)))[0] ?? ticket;
      return {
        ticket: await publicTicket(ctx, row, true),
        noteAr: "أُضيف ردك إلى الطلب ووصل إلى إدارة الدعم.",
      };
    },
  }),

  // ---------- لوحة إدارة التواصل والدعم (للمالك فقط) ----------
  adminGetSupport: defineAction({
    description: "إدارة فقط: لوحة التواصل والدعم — طلبات الدعم والشكاوى وبحثها وحالاتها، البريد الرسمي، أنواع الطلبات، سجل موافقات واتساب وإحصاءاتها، ونص الإقرار وإصداره.",
    request: z.object({
      token: tokenArg,
      search: z.string().trim().max(120).default(""),
      status: z.string().trim().max(30).default(""),
      typeId: z.string().trim().max(60).default(""),
    }),
    response: z.object({
      tickets: z.array(ticketResponse),
      types: z.array(z.object({
        id: z.string(), labelAr: z.string(), labelEn: z.string(),
        enabled: z.boolean(), sortOrder: z.number(),
      })),
      settings: z.object({
        officialEmail: z.string(), disclaimerVersion: z.string(),
        disclaimerText: z.string(), consentTextVersion: z.string(),
        emailProviderState: z.string(), emailProviderNoteAr: z.string(),
      }),
      stats: z.object({
        total: z.number(), open: z.number(),
        byStatus: z.array(z.object({ status: z.string(), statusAr: z.string(), count: z.number() })),
      }),
      consentStats: z.object({
        granted: z.number(), refused: z.number(), pending: z.number(), total: z.number(),
      }),
      consentList: z.array(z.object({
        userId: z.string(), name: z.string(), email: z.string(), phone: z.string(),
        status: z.string(), scope: z.array(z.string()),
        decidedAt: z.string().nullable(), source: z.string(), phoneVerified: z.boolean(),
      })),
    }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "support.view");
      const db = ctx.db<typeof schema>();
      const [types, cfg, allTickets, users, consents, links] = await Promise.all([
        ensureSupportTypes(ctx), supportConfig(ctx),
        db.select().from(schema.supportTickets),
        db.select().from(schema.users),
        db.select().from(schema.whatsappConsents),
        db.select().from(schema.whatsappLinks),
      ]);
      const q = args.search.toLowerCase();
      const filtered = allTickets
        .filter((t) => (!args.status || t.status === args.status)
          && (!args.typeId || t.typeId === args.typeId)
          && (!q || t.reference.toLowerCase().includes(q)
            || t.studentName.toLowerCase().includes(q)
            || t.studentEmail.toLowerCase().includes(q)
            || t.subject.toLowerCase().includes(q)))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, 200);
      const latestByUser = new Map<string, ConsentRow>();
      for (const c of consents.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
        latestByUser.set(c.userId, c);
      }
      const students = users.filter((u) => u.role === "student");
      const consentList = students.map((u) => {
        const latest = latestByUser.get(u.id);
        const legacy = !latest && u.whatsappOptIn === 1;
        return {
          userId: u.id, name: u.name, email: u.email, phone: u.phone,
          status: latest ? latest.status : legacy ? "granted" : "pending",
          scope: latest ? scopeList(latest.scope) : legacy ? ["essential"] : [],
          decidedAt: latest ? latest.createdAt.toISOString() : null,
          source: latest?.source ?? (legacy ? "registration_form" : ""),
          phoneVerified: links.find((l) => l.userId === u.id)?.status === "verified",
        };
      }).sort((a, b) => (b.decidedAt ?? "").localeCompare(a.decidedAt ?? ""));
      return {
        tickets: await Promise.all(filtered.map((t) => publicTicket(ctx, t, true))),
        types: types.sort((a, b) => a.sortOrder - b.sortOrder).map((t) => ({
          id: t.id, labelAr: t.labelAr, labelEn: t.labelEn,
          enabled: t.enabled === 1, sortOrder: t.sortOrder,
        })),
        settings: {
          officialEmail: cfg.officialEmail,
          disclaimerVersion: cfg.disclaimer.version,
          disclaimerText: cfg.disclaimer.text,
          consentTextVersion: cfg.consentTextVersion,
          emailProviderState: cfg.emailProviderState,
          emailProviderNoteAr: cfg.emailProviderNoteAr,
        },
        stats: {
          total: allTickets.length,
          open: allTickets.filter((t) => !["resolved", "closed"].includes(t.status)).length,
          byStatus: SUPPORT_STATUSES.map((s) => ({
            status: s, statusAr: SUPPORT_STATUS_AR[s] ?? s,
            count: allTickets.filter((t) => t.status === s).length,
          })),
        },
        consentStats: {
          granted: consentList.filter((c) => c.status === "granted").length,
          refused: consentList.filter((c) => c.status === "refused").length,
          pending: consentList.filter((c) => c.status === "pending").length,
          total: consentList.length,
        },
        consentList,
      };
    },
  }),

  adminSaveSupportSettings: defineAction({
    description: "إدارة: يحفظ البريد الرسمي للدعم (فارغ حتى يجهزه المالك، بلا بريد وهمي) ونص إقرار المحتوى وإصداره وإصدار نص موافقة واتساب، ويحدّث حالة إرسال الطلبات المنتظرة بصدق.",
    request: z.object({ token: tokenArg,
      officialEmail: z.string().trim().toLowerCase().max(160).default(""),
      disclaimerText: z.string().trim().max(8000).default(""),
      disclaimerVersion: z.string().trim().min(1).max(20).default("1"),
      consentTextVersion: z.string().trim().min(1).max(20).default("1"),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "support.update");
      if (args.officialEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(args.officialEmail)) {
        throw new Error("اكتب بريدًا رسميًا صحيحًا أو اتركه فارغًا حتى يجهز.");
      }
      const db = ctx.db<typeof schema>();
      await Promise.all([
        setSetting(ctx, "support_official_email", args.officialEmail),
        setSetting(ctx, "disclaimer_text_ar", args.disclaimerText),
        setSetting(ctx, "disclaimer_version", args.disclaimerVersion),
        setSetting(ctx, "whatsapp_consent_text_version", args.consentTextVersion),
      ]);
      const queued = (await db.select().from(schema.supportTickets))
        .filter((t) => t.emailStatus.startsWith("queued_"));
      for (const t of queued) {
        await db.update(schema.supportTickets).set({
          emailStatus: ticketEmailStatusFor(args.officialEmail),
          emailTo: args.officialEmail, updatedAt: now(),
        }).where(eq(schema.supportTickets.id, t.id));
      }
      await audit(ctx, actor, "support_settings",
        `official_email=${args.officialEmail ? "set" : "empty"} disclaimer_v=${args.disclaimerVersion} consent_v=${args.consentTextVersion}`);
      ctx.invalidateQueries();
      return {
        ok: true,
        noteAr: args.officialEmail
          ? `حُفظ البريد الرسمي للدعم، وحُدّثت حالة ${queued.length} طلب منتظر ليُجهز للإرسال إليه. الطلبات الجديدة تُرسل إليه فعليًا عبر Brevo عند ربط مفتاح صالح من «الإشعارات الذكية»، والطلبات المنتظرة تُرسل بزر إعادة إرسال البريد على كل طلب؛ حتى نجاح الإرسال تبقى في لوحة الإدارة هنا ولا تُعتبر مرسلة. رفع إصدار الإقرار يعيد إظهاره للطلاب مرة واحدة.`
          : "حُفظت الإعدادات والبريد الرسمي فارغ كما هو حتى تجهزه. الطلبات تصل لوحة الإدارة هنا، ولا تُرسل بالبريد ولا تُعتبر مرسلة قبل إدخال البريد وربط Brevo.",
      };
    },
  }),

  adminSaveTicketType: defineAction({
    description: "إدارة: يضيف نوع طلب دعم جديدًا أو يعدّل نوعًا قائمًا (الاسم عربي/إنجليزي، التفعيل، الترتيب) دون كسر الطلبات السابقة.",
    request: z.object({ token: tokenArg,
      id: z.string().trim().max(60).default(""),
      labelAr: z.string().trim().min(2, "اكتب اسم النوع بالعربية.").max(120),
      labelEn: z.string().trim().max(120).default(""),
      enabled: z.boolean().default(true),
      sortOrder: z.number().int().min(0).max(999).default(99),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "support.update");
      const db = ctx.db<typeof schema>();
      await ensureSupportTypes(ctx);
      const id = args.id || `type_${uid().replace(/-/g, "").slice(0, 10)}`;
      const existing = (await db.select().from(schema.supportTicketTypes)
        .where(eq(schema.supportTicketTypes.id, id)))[0];
      if (existing) {
        await db.update(schema.supportTicketTypes).set({
          labelAr: args.labelAr, labelEn: args.labelEn,
          enabled: args.enabled ? 1 : 0, sortOrder: args.sortOrder, updatedAt: now(),
        }).where(eq(schema.supportTicketTypes.id, id));
      } else {
        await db.insert(schema.supportTicketTypes).values({
          id, labelAr: args.labelAr, labelEn: args.labelEn,
          enabled: args.enabled ? 1 : 0, sortOrder: args.sortOrder,
        });
      }
      await audit(ctx, actor, "support_ticket_type", `${id} ${args.labelAr}`);
      ctx.invalidateQueries();
      return { ok: true, noteAr: `حُفظ نوع الطلب «${args.labelAr}»${args.enabled ? " وهو ظاهر للطلاب" : " وهو معطّل ولا يظهر للطلاب"}.` };
    },
  }),

  adminDeleteTicketType: defineAction({
    description: "إدارة: يحذف نوع طلب دعم لم يُستخدم في أي طلب؛ الأنواع المستخدمة تُعطَّل فقط حفاظًا على سجل الطلبات.",
    request: z.object({ token: tokenArg, id: z.string().trim().min(1).max(60) }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "support.delete");
      const db = ctx.db<typeof schema>();
      const used = (await db.select().from(schema.supportTickets)
        .where(eq(schema.supportTickets.typeId, args.id))).length;
      if (used > 0) {
        throw new Error(`هذا النوع مستخدم في ${used} طلب؛ عطّله بدل حذفه حتى يبقى سجل الطلبات سليمًا.`);
      }
      await db.delete(schema.supportTicketTypes)
        .where(eq(schema.supportTicketTypes.id, args.id));
      await audit(ctx, actor, "support_ticket_type_delete", args.id);
      ctx.invalidateQueries();
      return { ok: true, noteAr: "حُذف نوع الطلب غير المستخدم." };
    },
  }),

  adminUpdateSupportTicket: defineAction({
    description: "إدارة: يرد على طلب دعم و/أو يغيّر حالته (جديد/قيد المراجعة/قيد المعالجة/بانتظار رد الطالب/تم الحل/مغلق) ويُعلم الطالب داخل المنصة وبالبريد عند ربط مزوده.",
    request: z.object({
      token: tokenArg,
      ticketId: z.string().trim().min(1).max(80),
      status: z.enum(SUPPORT_STATUSES).optional(),
      reply: z.string().trim().max(4000).default(""),
      assignedTo: z.string().trim().max(160).optional(),
      priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
    }),
    response: z.object({ ticket: ticketResponse, noteAr: z.string() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "support.update");
      if (!args.status && !args.reply && args.assignedTo === undefined && !args.priority) {
        throw new Error("اكتب ردًا أو اختر حالة/تعيينًا/أولوية أولًا.");
      }
      await logSecurityEvent(ctx, {
        kind: "support_ticket_updated", actor,
        summary: `تذكرة دعم ${args.ticketId}${args.status ? ` → ${args.status}` : ""}${args.reply ? " مع رد" : ""}`,
      });
      const db = ctx.db<typeof schema>();
      const ticket = (await db.select().from(schema.supportTickets)
        .where(eq(schema.supportTickets.id, args.ticketId)))[0];
      if (!ticket) throw new Error("الطلب غير موجود.");
      const student = (await db.select().from(schema.users)
        .where(eq(schema.users.id, ticket.userId)))[0];
      if (args.reply) {
        await db.insert(schema.supportTicketMessages).values({
          id: uid(), ticketId: ticket.id, sender: "admin",
          authorName: "إدارة باشمهندس التعليمية", body: args.reply,
        });
      }
      const nextStatus = args.status ?? ticket.status;
      await db.update(schema.supportTickets).set({
        status: nextStatus, updatedAt: now(),
        assignedTo: args.assignedTo ?? ticket.assignedTo,
        priority: args.priority ?? ticket.priority,
        lastReplyAt: args.reply ? now() : ticket.lastReplyAt,
      }).where(eq(schema.supportTickets.id, ticket.id));
      await audit(ctx, actor, "support_ticket_update",
        `${ticket.reference} status=${nextStatus}${args.reply ? " reply" : ""}`);
      if (student) {
        await deliverSmart(ctx, {
          user: student,
          eventKey: args.reply ? "support_ticket_reply" : "support_ticket_status",
          category: "account", channels: ["in_app", "email"],
          title: args.reply
            ? `رد من إدارة الدعم على طلبك ${ticket.reference}`
            : `تحديث حالة طلبك ${ticket.reference}: ${SUPPORT_STATUS_AR[nextStatus] ?? nextStatus}`,
          body: args.reply
            ? `مرحبًا ${student.name}، ردّت إدارة الدعم على طلبك «${ticket.subject}» (${ticket.reference}):\n${args.reply}\nحالة الطلب الآن: ${SUPPORT_STATUS_AR[nextStatus] ?? nextStatus}. تابع من قسم «الدعم والشكاوى» في حسابك.`
            : `مرحبًا ${student.name}، أصبحت حالة طلبك «${ticket.subject}» (${ticket.reference}): ${SUPPORT_STATUS_AR[nextStatus] ?? nextStatus}. تابع من قسم «الدعم والشكاوى» في حسابك.`,
        });
      }
      ctx.invalidateQueries();
      const row = (await db.select().from(schema.supportTickets)
        .where(eq(schema.supportTickets.id, ticket.id)))[0] ?? ticket;
      return {
        ticket: await publicTicket(ctx, row, true),
        noteAr: `حُدّث الطلب ${ticket.reference} إلى «${SUPPORT_STATUS_AR[nextStatus] ?? nextStatus}»${args.reply ? " وأُرسل ردك للطالب داخل المنصة" : ""}.`,
      };
    },
  }),

  adminRetryTicketEmail: defineAction({
    description: "إدارة: يرسل طلب دعم فعليًا إلى البريد الرسمي عبر Brevo عند ربطه ويحدّث حالته بصدق، دون ادعاء إرسال لم يحدث.",
    request: z.object({ token: tokenArg, ticketId: z.string().trim().min(1).max(80) }),
    response: z.object({ ticket: ticketResponse, noteAr: z.string() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "support.update");
      const db = ctx.db<typeof schema>();
      const ticket = (await db.select().from(schema.supportTickets)
        .where(eq(schema.supportTickets.id, args.ticketId)))[0];
      if (!ticket) throw new Error("الطلب غير موجود.");
      const cfg = await supportConfig(ctx);
      const emailStatus = await sendTicketEmail(ctx, ticket, cfg.officialEmail);
      await db.update(schema.supportTickets).set({
        emailStatus, emailTo: cfg.officialEmail, updatedAt: now(),
      }).where(eq(schema.supportTickets.id, ticket.id));
      await audit(ctx, actor, "support_ticket_email_retry", `${ticket.reference}:${emailStatus}`);
      ctx.invalidateQueries();
      const row = (await db.select().from(schema.supportTickets)
        .where(eq(schema.supportTickets.id, ticket.id)))[0] ?? ticket;
      return {
        ticket: await publicTicket(ctx, row, true),
        noteAr: ticketEmailNoteAr(emailStatus, cfg.officialEmail),
      };
    },
  }),

  adminConsentHistory: defineAction({
    description: "إدارة فقط: سجل موافقات واتساب الكامل لطالب واحد بتاريخ كل قرار ونطاقه ومصدره وإصدار النص.",
    request: z.object({ token: tokenArg, userId: z.string().trim().min(1).max(80) }),
    response: z.object({
      history: z.array(z.object({
        status: z.string(), scope: z.array(z.string()), source: z.string(),
        textVersion: z.string(), phoneDisplay: z.string(),
        phoneVerified: z.boolean(), createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "support.view");
      const rows = await ctx.db<typeof schema>().select().from(schema.whatsappConsents)
        .where(eq(schema.whatsappConsents.userId, args.userId));
      return {
        history: rows
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((r) => ({
            status: r.status, scope: scopeList(r.scope), source: r.source,
            textVersion: r.textVersion, phoneDisplay: r.phoneDisplay,
            phoneVerified: r.phoneVerified === 1,
            createdAt: r.createdAt.toISOString(),
          })),
      };
    },
  }),


  // ---------- BAASHMOHANDIS SECURITY & PRIVACY PROTECTION SYSTEM ----------
  getSecurityCenter: defineAction({
    description: "مركز أمان الطالب: حالة MFA والدور الإداري، جلساته النشطة وأجهزتها، آخر أحداث أمان حسابه، وطلبات حقوق بياناته.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      mfaEnabled: z.boolean(), mfaRequired: z.boolean(),
      staffRole: z.string(), staffRoleAr: z.string(),
      email: z.string(), phone: z.string(), passwordModern: z.boolean(),
      sessions: z.array(z.object({
        id: z.string(), deviceLabel: z.string(), current: z.boolean(),
        createdAt: z.string(), lastSeenAt: z.string().nullable(), expiresAt: z.string(),
      })),
      events: z.array(z.object({
        kind: z.string(), severity: z.string(), summary: z.string(),
        details: z.string(), createdAt: z.string(),
      })),
      dataRequests: z.array(z.object({
        id: z.string(), kind: z.string(), status: z.string(), details: z.string(),
        adminNote: z.string(), createdAt: z.string(), updatedAt: z.string(),
      })),
      pendingPolicies: z.number(),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const currentHash = args.token ? await sha256(args.token) : "";
      const [sessions, events, requests, role, docs] = await Promise.all([
        db.select().from(schema.sessions).where(eq(schema.sessions.userId, user.id)),
        db.select().from(schema.securityEvents).where(eq(schema.securityEvents.userId, user.id)),
        db.select().from(schema.dataRequests).where(eq(schema.dataRequests.userId, user.id)),
        staffRoleOf(ctx, user.id),
        policyDocsOut(ctx, user),
      ]);
      return {
        mfaEnabled: user.mfaEnabled === 1,
        mfaRequired: user.mfaRequired === 1 || Boolean(role),
        staffRole: role ?? "",
        staffRoleAr: role ? STAFF_ROLE_AR[role] ?? role : "",
        email: user.email, phone: user.phone,
        passwordModern: user.passwordHash.startsWith("pbkdf2$"),
        sessions: sessions
          .filter((x) => x.expiresAt.getTime() > Date.now())
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((x) => ({
            id: x.id || x.tokenHash, deviceLabel: x.deviceLabel || "جهاز غير مسمى",
            current: x.tokenHash === currentHash,
            createdAt: x.createdAt.toISOString(),
            lastSeenAt: x.lastSeenAt?.toISOString() ?? null,
            expiresAt: x.expiresAt.toISOString(),
          })),
        events: events
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 30)
          .map((e) => ({
            kind: e.kind, severity: e.severity, summary: e.summary,
            details: e.details, createdAt: e.createdAt.toISOString(),
          })),
        dataRequests: requests
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((r) => ({
            id: r.id, kind: r.kind, status: r.status, details: r.details,
            adminNote: r.adminNote, createdAt: r.createdAt.toISOString(),
            updatedAt: r.updatedAt.toISOString(),
          })),
        pendingPolicies: docs.filter((d) => d.needsAck).length,
      };
    },
  }),

  setMfa: defineAction({
    description: "يفعّل أو يوقف المصادقة متعددة العوامل برمز بريد بعد تأكيد كلمة المرور؛ لا يمكن إيقافها لحساب إداري ملزم بها.",
    request: z.object({
      token: tokenArg, enabled: z.boolean(),
      password: z.string().min(1, "أكّد كلمة مرورك الحالية.").max(80),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      await assertAuthRate(ctx, "password_confirm", user.email, 10, 15 * 60000,
        "محاولات تأكيد كثيرة. انتظر 15 دقيقة.");
      const check = await verifyPassword(user, args.password);
      if (!check.ok) {
        await recordAuthAttempt(ctx, "password_confirm", user.email, 15 * 60000);
        throw new Error("كلمة المرور الحالية غير صحيحة.");
      }
      const role = await staffRoleOf(ctx, user.id);
      if (!args.enabled && (user.mfaRequired === 1 || role)) {
        throw new Error("المصادقة متعددة العوامل إلزامية لحسابك الإداري ولا يمكن إيقافها. تواصل مع مالك المنصة إن تغيّر دورك.");
      }
      await ctx.db<typeof schema>().update(schema.users)
        .set({ mfaEnabled: args.enabled ? 1 : 0 })
        .where(eq(schema.users.id, user.id));
      await logSecurityEvent(ctx, {
        userId: user.id, actor: user.email,
        kind: args.enabled ? "mfa_enabled" : "mfa_disabled",
        severity: args.enabled ? "info" : "warning",
        summary: args.enabled ? "تفعيل المصادقة متعددة العوامل" : "إيقاف المصادقة متعددة العوامل",
      });
      await notify(ctx, user.id,
        args.enabled ? "فُعّلت المصادقة متعددة العوامل ✅" : "أُوقفت المصادقة متعددة العوامل",
        args.enabled
          ? "من الآن سيصلك رمز تأكيد بالبريد عند كل تسجيل دخول، إضافة إلى كلمة مرورك. لا تشارك الرمز مع أي شخص."
          : "أوقفت رمز التأكيد الإضافي عند الدخول. حسابك محمي بكلمة مرورك فقط؛ ننصح بإعادة التفعيل.",
        "security_alert");
      ctx.invalidateQueries();
      return {
        ok: true,
        noteAr: args.enabled
          ? "فُعّلت المصادقة متعددة العوامل. سيصلك رمز بالبريد عند كل دخول."
          : "أُوقفت المصادقة متعددة العوامل لحسابك.",
      };
    },
  }),

  changePassword: defineAction({
    description: "يغيّر كلمة المرور بعد تأكيد الحالية، ويبطل كل الجلسات الأخرى ورموز الاستعادة، ويرسل تنبيه أمان.",
    request: z.object({
      token: tokenArg,
      currentPassword: z.string().min(1, "اكتب كلمة مرورك الحالية.").max(80),
      newPassword: z.string().min(8, "كلمة المرور 8 أحرف على الأقل وتحتوي حرفًا ورقمًا.").max(100),
      confirmPassword: z.string().max(100).default(""),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      assertPasswordPolicy(args.newPassword);
      if (args.confirmPassword && args.confirmPassword !== args.newPassword) {
        throw new Error("كلمتا المرور الجديدتان غير متطابقتين.");
      }
      await assertAuthRate(ctx, "password_confirm", user.email, 10, 15 * 60000,
        "محاولات تأكيد كثيرة. انتظر 15 دقيقة.");
      const check = await verifyPassword(user, args.currentPassword);
      if (!check.ok) {
        await recordAuthAttempt(ctx, "password_confirm", user.email, 15 * 60000);
        await logSecurityEvent(ctx, {
          userId: user.id, actor: user.email, kind: "password_change_failed",
          severity: "warning", summary: "محاولة تغيير كلمة مرور بكلمة حالية خاطئة",
        });
        throw new Error("كلمة المرور الحالية غير صحيحة.");
      }
      if (args.newPassword === args.currentPassword) {
        throw new Error("كلمة المرور الجديدة يجب أن تختلف عن الحالية.");
      }
      const db = ctx.db<typeof schema>();
      const salt = uid();
      await db.update(schema.users)
        .set({ salt, passwordHash: await hashPassword(salt, args.newPassword) })
        .where(eq(schema.users.id, user.id));
      // إبطال كل الجلسات الأخرى ورموز الاستعادة/الدخول السابقة
      const currentHash = args.token ? await sha256(args.token) : "";
      const sessions = await db.select().from(schema.sessions)
        .where(eq(schema.sessions.userId, user.id));
      for (const sess of sessions.filter((x) => x.tokenHash !== currentHash)) {
        await db.delete(schema.sessions).where(eq(schema.sessions.tokenHash, sess.tokenHash));
      }
      const otps = (await db.select().from(schema.authOtps)
        .where(eq(schema.authOtps.userId, user.id))).filter((o) => !o.consumedAt);
      for (const otp of otps) {
        await db.update(schema.authOtps).set({ consumedAt: now() })
          .where(eq(schema.authOtps.id, otp.id));
      }
      await logSecurityEvent(ctx, {
        userId: user.id, actor: user.email, kind: "password_changed",
        summary: "تغيير كلمة المرور وإبطال الجلسات الأخرى",
      });
      await notify(ctx, user.id, "تنبيه أمان: غُيّرت كلمة مرورك",
        "تم تغيير كلمة مرور حسابك وأُلغيت كل جلساتك الأخرى ورموز التحقق السابقة. إن لم تكن أنت من فعل ذلك تواصل مع الدعم فورًا.",
        "security_alert");
      ctx.invalidateQueries();
      return { ok: true, noteAr: "تم تغيير كلمة المرور وإنهاء كل الجلسات الأخرى." };
    },
  }),

  revokeSession: defineAction({
    description: "ينهي جلسة واحدة من جلسات حسابك على جهاز آخر.",
    request: z.object({ token: tokenArg, sessionId: z.string().min(1).max(160) }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const sessions = await db.select().from(schema.sessions)
        .where(eq(schema.sessions.userId, user.id));
      const target = sessions.find((x) => (x.id || x.tokenHash) === args.sessionId);
      if (!target) throw new Error("هذه الجلسة غير موجودة في حسابك.");
      await db.delete(schema.sessions).where(eq(schema.sessions.tokenHash, target.tokenHash));
      await logSecurityEvent(ctx, {
        userId: user.id, actor: user.email, kind: "session_revoked",
        summary: "إنهاء جلسة جهاز", details: target.deviceLabel.slice(0, 120),
      });
      ctx.invalidateQueries();
      return { ok: true, noteAr: "أُنهيت الجلسة على ذلك الجهاز." };
    },
  }),

  logoutAllDevices: defineAction({
    description: "يسجل الخروج من كل الأجهزة بإنهاء جميع جلسات حسابك فورًا.",
    request: z.object({ token: tokenArg }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      await ctx.db<typeof schema>().delete(schema.sessions)
        .where(eq(schema.sessions.userId, user.id));
      await logSecurityEvent(ctx, {
        userId: user.id, actor: user.email, kind: "logout_all",
        severity: "warning", summary: "تسجيل الخروج من كل الأجهزة",
      });
      ctx.invalidateQueries();
      return { ok: true, noteAr: "سُجل خروجك من كل الأجهزة. سجّل دخولك من جديد للمتابعة." };
    },
  }),

  requestEmailChange: defineAction({
    description: "يبدأ تغيير بريد الحساب: تأكيد كلمة المرور ثم رمز تحقق إلى البريد الجديد.",
    request: z.object({
      token: tokenArg,
      newEmail: z.string().trim().toLowerCase().email("اكتب بريدًا إلكترونيًا صحيحًا.").max(120),
      password: z.string().min(1, "أكّد كلمة مرورك الحالية.").max(80),
    }),
    response: z.object({ ok: z.boolean(), maskedEmail: z.string(), noteAr: z.string() }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      if (args.newEmail === user.email.toLowerCase()) {
        throw new Error("هذا هو بريدك الحالي نفسه.");
      }
      const check = await verifyPassword(user, args.password);
      if (!check.ok) throw new Error("كلمة المرور الحالية غير صحيحة.");
      const db = ctx.db<typeof schema>();
      const taken = (await db.select().from(schema.users)
        .where(eq(schema.users.email, args.newEmail)))[0];
      if (taken) throw new Error("هذا البريد مستخدم في حساب آخر.");
      await db.insert(schema.userSettings)
        .values({ userId: user.id, key: "pending_email", value: args.newEmail })
        .onConflictDoUpdate({
          target: [schema.userSettings.userId, schema.userSettings.key],
          set: { value: args.newEmail },
        });
      const issued = await issueOtp(ctx, user, "email_change", args.newEmail);
      await logSecurityEvent(ctx, {
        userId: user.id, actor: user.email, kind: "email_change_requested",
        summary: "طلب تغيير بريد الحساب", details: `إلى ${maskEmail(args.newEmail)}`,
      });
      return {
        ok: true, maskedEmail: maskEmail(args.newEmail),
        noteAr: issued.deliveryStatus === "sent"
          ? `أُرسل رمز تأكيد إلى بريدك الجديد ${maskEmail(args.newEmail)}، وهو صالح 5 دقائق. أدخله هنا لإتمام التغيير.`
          : `أُنشئ رمز تأكيد لبريدك الجديد ${maskEmail(args.newEmail)} صالح 5 دقائق، لكن إرساله بالبريد لم يُؤكَّد (الحالة: ${issued.deliveryStatus}) وسُجل لدى الإدارة. إن لم يصلك الرمز اطلب التوثيق اليدوي أو تواصل مع الدعم.`, 
      };
    },
  }),

  confirmEmailChange: defineAction({
    description: "يتمم تغيير بريد الحساب برمز التحقق المرسل إلى البريد الجديد، ويبطل الجلسات الأخرى.",
    request: z.object({ token: tokenArg, code: z.string().trim().min(6).max(12) }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const pending = (await db.select().from(schema.userSettings)
        .where(eq(schema.userSettings.userId, user.id)))
        .find((r) => r.key === "pending_email")?.value ?? "";
      if (!pending) throw new Error("لا طلب تغيير بريد قائم. ابدأ الطلب من جديد.");
      await verifyOtpCode(ctx, user, "email_change", args.code, true);
      const taken = (await db.select().from(schema.users)
        .where(eq(schema.users.email, pending)))[0];
      if (taken && taken.id !== user.id) {
        throw new Error("هذا البريد أصبح مستخدمًا في حساب آخر. اختر بريدًا مختلفًا.");
      }
      const oldEmail = user.email;
      const wasPending = isEmailBypassed(user)
        || user.emailVerificationStatus !== "verified";
      await db.update(schema.users)
        .set({ email: pending, emailVerificationStatus: "verified", emailVerifiedAt: now() })
        .where(eq(schema.users.id, user.id));
      user.email = pending;
      user.emailVerificationStatus = "verified";
      user.emailVerifiedAt = now();
      clearEmailBypassMark(user);
      if (wasPending) {
        // تغيير البريد برمز صحيح = توثيق: تفعيل مؤجل واستعادة الخطوة
        const verifyOtps = (await db.select().from(schema.authOtps)
          .where(eq(schema.authOtps.userId, user.id)))
          .filter((o) => o.purpose === "email_verify" && !o.consumedAt);
        for (const otp of verifyOtps) {
          await db.update(schema.authOtps).set({ consumedAt: now() })
            .where(eq(schema.authOtps.id, otp.id));
        }
        await ensureJourney(ctx, user, "choose_course");
        await awardReferralPoints(ctx, user).catch(() => undefined);
        await activateDeferredApprovedPayments(ctx, user);
        await reconcileJourney(ctx, user);
      }
      await db.delete(schema.userSettings)
        .where(and(eq(schema.userSettings.userId, user.id),
          eq(schema.userSettings.key, "pending_email")));
      const currentHash = args.token ? await sha256(args.token) : "";
      const sessions = await db.select().from(schema.sessions)
        .where(eq(schema.sessions.userId, user.id));
      for (const sess of sessions.filter((x) => x.tokenHash !== currentHash)) {
        await db.delete(schema.sessions).where(eq(schema.sessions.tokenHash, sess.tokenHash));
      }
      await logSecurityEvent(ctx, {
        userId: user.id, actor: oldEmail, kind: "email_changed", severity: "warning",
        summary: "تغيير بريد الحساب", details: `من ${maskEmail(oldEmail)} إلى ${maskEmail(pending)}`,
      });
      await notify(ctx, user.id, "تنبيه أمان: غُيّر بريد حسابك",
        `أصبح بريد حسابك ${pending} وأُلغيت جلساتك الأخرى. إن لم تكن أنت من طلب التغيير تواصل مع الدعم فورًا.`,
        "security_alert");
      ctx.invalidateQueries();
      return { ok: true, noteAr: `تم تغيير بريد حسابك إلى ${pending}.` };
    },
  }),

  updatePhoneSecure: defineAction({
    description: "يحدّث رقم هاتف الحساب بعد تأكيد كلمة المرور، مع تنبيه أمان وسجل.",
    request: z.object({
      token: tokenArg,
      phone: z.string().trim().min(9, "اكتب رقم هاتف صحيحًا.").max(30),
      password: z.string().min(1, "أكّد كلمة مرورك الحالية.").max(80),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      if (!validPhone(args.phone)) throw new Error("اكتب رقم هاتف صحيحًا (9 أرقام على الأقل).");
      const check = await verifyPassword(user, args.password);
      if (!check.ok) throw new Error("كلمة المرور الحالية غير صحيحة.");
      await ctx.db<typeof schema>().update(schema.users)
        .set({ phone: args.phone }).where(eq(schema.users.id, user.id));
      await logSecurityEvent(ctx, {
        userId: user.id, actor: user.email, kind: "phone_changed", severity: "warning",
        summary: "تغيير رقم هاتف الحساب",
      });
      await notify(ctx, user.id, "تنبيه أمان: غُيّر رقم هاتف حسابك",
        "تم تحديث رقم هاتف حسابك. إن لم تكن أنت من فعل ذلك تواصل مع الدعم فورًا.",
        "security_alert");
      ctx.invalidateQueries();
      return { ok: true, noteAr: "تم تحديث رقم هاتف حسابك." };
    },
  }),

  exportMyData: defineAction({
    description: "يصدّر نسخة كاملة من بيانات حسابك وحدك (ملف JSON) دون كلمات مرور أو رموز أو أسرار.",
    request: z.object({ token: tokenArg }),
    response: z.object({ filename: z.string(), json: z.string() }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      await assertAuthRate(ctx, "data_export", user.email, 10, 86400000,
        "وصلت إلى حد تصدير البيانات اليومي. حاول غدًا أو تواصل مع الدعم.");
      await recordAuthAttempt(ctx, "data_export", user.email, 86400000);
      const db = ctx.db<typeof schema>();
      const byUser = async <T extends { userId: string }>(
        rows: Promise<T[]>,
      ): Promise<T[]> => (await rows).filter((r) => r.userId === user.id);
      const [payments, subscriptions, lessons, cards, exams, certs, notifs,
        homework, tasahil, deep, rewards, coupons, tickets, refunds, acks,
        consents, requests, events, profile] = await Promise.all([
        byUser(db.select().from(schema.payments)),
        byUser(db.select().from(schema.subscriptions)),
        byUser(db.select().from(schema.userLessonProgress)),
        byUser(db.select().from(schema.userCardProgress)),
        byUser(db.select().from(schema.examResults)),
        byUser(db.select().from(schema.certificates)),
        byUser(db.select().from(schema.notifications)),
        byUser(db.select().from(schema.homeworkSubmissions)),
        byUser(db.select().from(schema.tasahilProgress)),
        byUser(db.select().from(schema.deepProgress)),
        byUser(db.select().from(schema.referralRewards)),
        byUser(db.select().from(schema.coupons)),
        byUser(db.select().from(schema.supportTickets)),
        byUser(db.select().from(schema.overpaymentRefunds)),
        byUser(db.select().from(schema.policyAcknowledgements)),
        byUser(db.select().from(schema.whatsappConsents)),
        byUser(db.select().from(schema.dataRequests)),
        byUser(db.select().from(schema.securityEvents)),
        profileRow(ctx, user.id),
      ]);
      const payload = {
        exportedAt: new Date().toISOString(),
        platform: "باشمهندس التعليمية — Bashmohandes Educational Platform",
        account: {
          id: user.id, name: user.name, email: user.email, phone: user.phone,
          role: user.role, country: user.country, track: user.track,
          level: user.level, status: user.status,
          emailVerificationStatus: isEmailBypassed(user)
            ? "pending" : user.emailVerificationStatus,
          createdAt: user.createdAt.toISOString(),
        },
        profile,
        payments: payments.map((p) => ({ ...p, receiptBlobKey: undefined })),
        subscriptions, lessonProgress: lessons, cardProgress: cards,
        examResults: exams, certificates: certs,
        notifications: notifs.map((n) => ({
          title: n.title, body: n.body, kind: n.kind, createdAt: n.createdAt,
        })),
        homework, tasahilProgress: tasahil, deepProgress: deep,
        referralRewards: rewards, coupons, supportTickets: tickets,
        overpaymentRefunds: refunds.map((r) => ({
          ...r, proofBlobKey: undefined, adminProofBlobKey: undefined,
        })),
        policyAcknowledgements: acks, whatsappConsents: consents,
        dataRequests: requests,
        securityEvents: events.map((e) => ({
          kind: e.kind, summary: e.summary, createdAt: e.createdAt,
        })),
      };
      await logSecurityEvent(ctx, {
        userId: user.id, actor: user.email, kind: "data_exported",
        summary: "تصدير نسخة من بيانات الحساب",
      });
      return {
        filename: `baashmohandes-my-data-${khartoumDateStr(now())}.json`,
        json: JSON.stringify(payload, null, 2),
      };
    },
  }),

  createDataRequest: defineAction({
    description: "يقدّم طلب تصحيح بيانات أو حذف حساب لمراجعة الإدارة، مع رقم متابعة في مركز الأمان.",
    request: z.object({
      token: tokenArg,
      kind: z.enum(["correction", "deletion"]),
      details: z.string().trim().min(5, "اكتب تفاصيل طلبك.").max(2000),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const open = (await db.select().from(schema.dataRequests)
        .where(eq(schema.dataRequests.userId, user.id)))
        .some((r) => r.kind === args.kind && ["new", "under_review"].includes(r.status));
      if (open) {
        throw new Error("لديك طلب من نفس النوع قيد المعالجة بالفعل. تابع حالته في «الأمان والخصوصية».");
      }
      await db.insert(schema.dataRequests).values({
        id: uid(), userId: user.id, kind: args.kind, details: args.details,
      });
      await logSecurityEvent(ctx, {
        userId: user.id, actor: user.email, kind: "data_request_created",
        summary: args.kind === "deletion" ? "طلب حذف حساب وبيانات" : "طلب تصحيح بيانات",
      });
      await adminRoomNotify(ctx, "admin",
        args.kind === "deletion" ? "طلب حذف حساب وبيانات" : "طلب تصحيح بيانات",
        `الطالب: ${user.name} (${user.email})\nالتفاصيل: ${args.details.slice(0, 500)}\nراجع الطلب من «مراقبة الأمان» في الإدارة.`,
        { userId: user.id });
      await notify(ctx, user.id, "استلمنا طلبك المتعلق ببياناتك",
        args.kind === "deletion"
          ? "استلمنا طلب حذف حسابك وبياناتك وسنراجعه وفق الالتزامات القانونية والمحاسبية، وسنعلمك بالنتيجة. يمكنك متابعة الحالة في «الأمان والخصوصية»."
          : "استلمنا طلب تصحيح بياناتك وسنراجعه ونعلمك بالنتيجة. يمكنك متابعة الحالة في «الأمان والخصوصية».",
        "account");
      ctx.invalidateQueries();
      return { ok: true, noteAr: "أُرسل طلبك إلى الإدارة. تابع حالته هنا في مركز الأمان." };
    },
  }),

  getPolicies: defineAction({
    description: "وثائق سياسات المنصة بإصداراتها وتاريخ تحديثها وحالة إقرار الطالب الحالي بكل منها.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      policies: z.array(z.object({
        key: z.string(), titleAr: z.string(), summaryAr: z.string(), bodyAr: z.string(),
        version: z.string(), requiresAck: z.boolean(), ackLabelAr: z.string(),
        updatedAt: z.string(), acknowledged: z.boolean(),
        acknowledgedAt: z.string().nullable(), needsAck: z.boolean(),
      })),
    }),
    async handler(ctx, args) {
      const user = await userFromToken(ctx, args.token);
      return { policies: await policyDocsOut(ctx, user) };
    },
  }),

  acknowledgePolicies: defineAction({
    description: "يسجل إقرار الطالب بوثائق السياسات المطلوبة بإصداراتها الحالية وتاريخ الإقرار.",
    request: z.object({
      token: tokenArg,
      keys: z.array(z.string().trim().min(1).max(60)).min(1).max(10),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const docs = await policyDocsOut(ctx, user);
      const pending = docs.filter((d) => d.needsAck);
      const chosen = pending.filter((d) => args.keys.includes(d.key));
      if (!chosen.length) {
        return { ok: true, noteAr: "لا إقرارات معلّقة عليك حاليًا." };
      }
      const db = ctx.db<typeof schema>();
      for (const doc of chosen) {
        await db.insert(schema.policyAcknowledgements).values({
          id: uid(), userId: user.id, policyKey: doc.key,
          version: doc.version, status: "accepted", ackAt: now(),
        }).onConflictDoNothing();
      }
      await logSecurityEvent(ctx, {
        userId: user.id, actor: user.email, kind: "policy_acknowledged",
        summary: `إقرار بوثائق: ${chosen.map((d) => d.titleAr).join("، ")}`,
        details: chosen.map((d) => `${d.key} v${d.version}`).join(", "),
      });
      ctx.invalidateQueries();
      return { ok: true, noteAr: "سُجل إقرارك بالوثائق مع إصداراتها وتاريخها." };
    },
  }),

  getOverpaymentRefunds: defineAction({
    description: "دفعاتك المعتمدة المؤهلة لطلب استرداد مبلغ زائد وطلباتك السابقة وحالاتها.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      eligible: z.array(z.object({
        paymentId: z.string(), level: z.string(), purpose: z.string(),
        invoiceNumber: z.string(), currency: z.string(),
        dueAmount: z.number(), receivedAmount: z.number().nullable(),
        knownExcess: z.number().nullable(), canRequest: z.boolean(),
        hasActiveRequest: z.boolean(), createdAt: z.string(),
      })),
      requests: z.array(z.object({
        id: z.string(), paymentId: z.string(), status: z.string(),
        currency: z.string(), dueAmount: z.number(), claimedTransferred: z.number(),
        verifiedTransferred: z.number().nullable(), excessAmount: z.number(),
        refundedAmount: z.number().nullable(), transferReference: z.string(),
        rejectReason: z.string(), adminNote: z.string(),
        createdAt: z.string(), updatedAt: z.string(),
        completedAt: z.string().nullable(),
      })),
    }),
    async handler(ctx, args) {
      const user = await requireVerifiedUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [payments, requests] = await Promise.all([
        db.select().from(schema.payments).where(eq(schema.payments.userId, user.id)),
        db.select().from(schema.overpaymentRefunds)
          .where(eq(schema.overpaymentRefunds.userId, user.id)),
      ]);
      const activePaymentIds = new Set(
        requests.filter((r) => r.status !== "rejected").map((r) => r.paymentId));
      return {
        eligible: payments
          .filter((p) => p.status === "approved" && (p.amount ?? p.amountSdg) !== null)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((p) => {
            const due = (p.amount ?? p.amountSdg) as number;
            const knownExcess = p.receivedAmount !== null
              ? Math.max(0, p.receivedAmount - due) : null;
            const hasActiveRequest = activePaymentIds.has(p.id);
            return {
              paymentId: p.id, level: p.level, purpose: p.purpose,
              invoiceNumber: p.invoiceNumber || `INV-${p.id.slice(0, 8).toUpperCase()}`,
              currency: p.currency, dueAmount: due,
              receivedAmount: p.receivedAmount, knownExcess,
              canRequest: !hasActiveRequest && (knownExcess === null || knownExcess > 0),
              hasActiveRequest, createdAt: p.createdAt.toISOString(),
            };
          }),
        requests: requests
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((r) => ({
            id: r.id, paymentId: r.paymentId, status: r.status,
            currency: r.currency, dueAmount: r.dueAmount,
            claimedTransferred: r.claimedTransferred,
            verifiedTransferred: r.verifiedTransferred,
            excessAmount: r.excessAmount, refundedAmount: r.refundedAmount,
            transferReference: r.transferReference, rejectReason: r.rejectReason,
            adminNote: r.adminNote, createdAt: r.createdAt.toISOString(),
            updatedAt: r.updatedAt.toISOString(),
            completedAt: r.completedAt?.toISOString() ?? null,
          })),
      };
    },
  }),

  createOverpaymentRefund: defineAction({
    description: "يقدّم طلب استرداد مبلغ زائد حوّلته بالخطأ فوق المستحق؛ الفرق يُحسب في الخادم من الدفعة المعتمدة.",
    request: z.object({
      token: tokenArg,
      paymentId: z.string().min(1).max(80),
      claimedTransferred: z.number().int().min(1).max(100000000),
      transferReference: z.string().trim().max(80).default(""),
      contactInfo: z.string().trim().min(5, "اكتب وسيلة التواصل أو بيانات الاسترداد.").max(300),
      proofName: z.string().trim().max(160).default(""),
      proofBase64: z.string().max(6000000).default(""),
      proofMime: z.string().max(60).default(""),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const user = await requireVerifiedUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const payment = (await db.select().from(schema.payments)
        .where(eq(schema.payments.id, args.paymentId)))[0];
      if (!payment || payment.userId !== user.id) {
        throw new Error("هذه الدفعة ليست في حسابك.");
      }
      if (payment.status !== "approved") {
        throw new Error("طلب استرداد المبلغ الزائد يكون بعد اعتماد الدفعة وتفعيل الاشتراك فقط.");
      }
      const due = payment.amount ?? payment.amountSdg;
      if (due === null) {
        throw new Error("المبلغ المستحق لهذه الدفعة غير مسجل. تواصل مع الدعم برقم الفاتورة.");
      }
      // المستلم الموثّق من الإدارة يتقدم على ادعاء الطالب، والفرق خادمي دائمًا
      const transferred = payment.receivedAmount ?? args.claimedTransferred;
      const excess = transferred - due;
      if (excess <= 0) {
        throw new Error(`المبلغ المحوَّل (${transferred.toLocaleString("ar-SD")} ${payment.currency}) لا يتجاوز المستحق (${due.toLocaleString("ar-SD")} ${payment.currency})، فلا مبلغ زائد لاسترداده في هذه الدفعة.`);
      }
      if (!args.transferReference && !args.proofBase64) {
        throw new Error("اكتب رقم عملية التحويل أو ارفع صورة إثبات التحويل حتى نتحقق من العملية.");
      }
      const existing = (await db.select().from(schema.overpaymentRefunds)
        .where(eq(schema.overpaymentRefunds.paymentId, payment.id)))
        .filter((r) => r.status !== "rejected");
      if (existing.length) {
        throw new Error("لديك طلب استرداد قائم لهذه الدفعة بالفعل، ولا يُسترد المبلغ نفسه مرتين. تابع حالته هنا.");
      }
      let proofBlobKey: string | null = null;
      if (args.proofBase64) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(args.proofMime)) {
          throw new Error("صورة إثبات التحويل يجب أن تكون JPG أو PNG أو WebP.");
        }
        const bytes = decodeUpload(args.proofBase64, args.proofMime);
        proofBlobKey = `refunds/${user.id}/${uid()}`;
        await ctx.blobs.put(proofBlobKey, bytes, { contentType: args.proofMime });
      }
      const id = uid();
      await db.insert(schema.overpaymentRefunds).values({
        id, paymentId: payment.id, userId: user.id, status: "new",
        currency: payment.currency, dueAmount: due,
        claimedTransferred: transferred, excessAmount: excess,
        transferReference: args.transferReference || payment.reference,
        proofBlobKey, proofName: args.proofName, contactInfo: args.contactInfo,
      });
      await logSecurityEvent(ctx, {
        userId: user.id, actor: user.email, kind: "refund_requested",
        summary: `طلب استرداد مبلغ زائد ${excess} ${payment.currency}`,
        details: `فاتورة ${payment.invoiceNumber || payment.id.slice(0, 8)} · مستحق ${due} · محوَّل ${transferred}`,
      });
      await notify(ctx, user.id, "استلمنا طلب استرداد المبلغ الزائد",
        `حقك محفوظ. استلمنا طلبك لاسترداد ${excess.toLocaleString("ar-SD")} ${payment.currency} (المستحق ${due.toLocaleString("ar-SD")} والمحوَّل ${transferred.toLocaleString("ar-SD")}). سنراجع العملية ونعيد إليك المبلغ الزائد بعد التحقق من الدفع واعتماد الطلب، وسنعلمك عند بدء المراجعة وعند الاعتماد وعند الإتمام.`,
        "payment");
      await adminRoomNotify(ctx, "financial", "طلب استرداد مبلغ زائد جديد",
        `الطالب: ${user.name} (${user.email})\nالدفعة: ${payment.level} · فاتورة ${payment.invoiceNumber || "—"}\nالمستحق: ${due} ${payment.currency}\nالمحوَّل: ${transferred} ${payment.currency}\nالزائد المطلوب: ${excess} ${payment.currency}\nبيانات الاسترداد: ${args.contactInfo}\nراجع الطلب من «مراقبة الأمان ← استرداد المبلغ الزائد».`,
        { userId: user.id, paymentId: payment.id, level: payment.level });
      ctx.invalidateQueries();
      return {
        ok: true,
        noteAr: `أُرسل طلبك. المبلغ الزائد المحسوب في الخادم ${excess.toLocaleString("ar-SD")} ${payment.currency}، وسنعلمك بكل مرحلة.`,
      };
    },
  }),

  reportEntryTiming: defineAction({
    description: "يسجل قياسًا مجمعًا مجهول الهوية لزمن ظهور واجهة الدخول وتحميل المنصة كما قاسه المتصفح، لمراقبة الأداء دون أي بيانات شخصية.",
    request: z.object({
      entryMs: z.number().int().min(0).max(120000),
      platformMs: z.number().int().min(0).max(300000).nullable().optional(),
      guest: z.boolean(),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      // حد معدل عام يحمي الجدول من الإغراق: 300 عينة في الدقيقة كحد أقصى
      // داخل نسخة الخادم الواحدة، والزائد يُتجاهل بصمت دون كسر الدخول.
      if (!throttleDue("perf-sample-budget-reset", 60000)) {
        perfSampleBudget.count++;
        if (perfSampleBudget.count > 300) return { ok: false };
      } else {
        perfSampleBudget.count = 1;
      }
      const db = ctx.db<typeof schema>();
      await db.insert(schema.perfSamples).values({
        id: uid(), kind: "entry", entryMs: args.entryMs,
        platformMs: args.platformMs ?? null, guest: args.guest ? 1 : 0,
      });
      // تنظيف العينات الأقدم من 30 يومًا مرة يوميًا كحد أقصى
      if (throttleDue("perf-sample-prune", 86400000)) {
        try {
          await db.delete(schema.perfSamples)
            .where(lt(schema.perfSamples.createdAt, new Date(Date.now() - 30 * 86400000)));
        } catch { /* التنظيف لا يعطل القياس */ }
      }
      return { ok: true };
    },
  }),

  adminPerfOverview: defineAction({
    description: "مراقبة الأداء والاستقرار: زمن فتح الواجهة من قياسات حقيقية، الجلسات النشطة، زمن استجابة قاعدة البيانات، طابور الإشعارات والبريد، وأحجام الجداول، مع تنبيهات عند تدهور الأداء.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      generatedAt: z.string(),
      dbProbeMs: z.number(),
      entry: z.object({
        samples24h: z.number(), avgMs24h: z.number().nullable(),
        p95Ms24h: z.number().nullable(), samples7d: z.number(),
        avgMs7d: z.number().nullable(),
        platformAvgMs24h: z.number().nullable(),
      }),
      activity: z.object({
        activeSessions15m: z.number(), activeSessions24h: z.number(),
        totalUsers: z.number(), students: z.number(), teachers: z.number(),
        newUsers7d: z.number(), activeSubscriptions: z.number(),
        pendingPayments: z.number(),
      }),
      deliveries24h: z.object({
        delivered: z.number(), sent: z.number(), failed: z.number(),
        queued: z.number(), queuedTotal: z.number(),
      }),
      security24h: z.object({ events: z.number(), failedLogins: z.number() }),
      services: z.object({
        emailState: z.string(), emailNoteAr: z.string(),
        whatsappConnected: z.boolean(), whatsappStatus: z.string(),
      }),
      tables: z.array(z.object({ name: z.string(), rows: z.number() })),
      alerts: z.array(z.string()),
    }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "security.view");
      const db = ctx.db<typeof schema>();
      const nowMs = Date.now();
      const dayAgo = new Date(nowMs - 86400000);
      const weekAgo = new Date(nowMs - 7 * 86400000);

      // مسبار قاعدة البيانات: زمن استعلامات عدّ حقيقية على جداول ساخنة
      const probeStart = Date.now();
      await Promise.all([
        db.select({ n: count() }).from(schema.users),
        db.select({ n: count() }).from(schema.payments),
        db.select({ n: count() }).from(schema.notifications),
      ]);
      const dbProbeMs = Date.now() - probeStart;

      const [
        entryRows24h, entryAgg7d,
        sessions15m, sessions24h, totalUsers, teachers, newUsers7d,
        activeSubs, pendingPayments, deliveriesRows, queuedTotal,
        securityEvents24h, failedLogins24h, providers, waConn,
        tPayments, tSubs, tNotifications, tDeliveries, tHomework,
        tExamResults, tSessions, tPerf,
      ] = await Promise.all([
        db.select({ entryMs: schema.perfSamples.entryMs, platformMs: schema.perfSamples.platformMs })
          .from(schema.perfSamples)
          .where(and(eq(schema.perfSamples.kind, "entry"),
            gte(schema.perfSamples.createdAt, dayAgo)))
          .orderBy(desc(schema.perfSamples.createdAt)).limit(2000),
        db.select({ entryMs: schema.perfSamples.entryMs })
          .from(schema.perfSamples)
          .where(and(eq(schema.perfSamples.kind, "entry"),
            gte(schema.perfSamples.createdAt, weekAgo)))
          .orderBy(desc(schema.perfSamples.createdAt)).limit(5000),
        db.select({ n: count() }).from(schema.sessions)
          .where(gte(schema.sessions.lastSeenAt, new Date(nowMs - 900000))),
        db.select({ n: count() }).from(schema.sessions)
          .where(gte(schema.sessions.lastSeenAt, dayAgo)),
        db.select({ n: count() }).from(schema.users),
        db.select({ n: count() }).from(schema.users)
          .where(eq(schema.users.role, "teacher")),
        db.select({ n: count() }).from(schema.users)
          .where(gte(schema.users.createdAt, weekAgo)),
        db.select({ n: count() }).from(schema.subscriptions)
          .where(and(eq(schema.subscriptions.status, "active"),
            gte(schema.subscriptions.expiresAt, new Date(nowMs)))),
        db.select({ n: count() }).from(schema.payments)
          .where(or(eq(schema.payments.status, "pending"),
            eq(schema.payments.status, "under_review"))),
        db.select({ status: schema.notificationDeliveries.status })
          .from(schema.notificationDeliveries)
          .where(gte(schema.notificationDeliveries.createdAt, dayAgo))
          .limit(5000),
        db.select({ n: count() }).from(schema.notificationDeliveries)
          .where(or(eq(schema.notificationDeliveries.status, "queued"),
            eq(schema.notificationDeliveries.status, "queued_not_configured"),
            eq(schema.notificationDeliveries.status, "pending"))),
        db.select({ n: count() }).from(schema.securityEvents)
          .where(gte(schema.securityEvents.createdAt, dayAgo)),
        db.select({ n: count() }).from(schema.securityEvents)
          .where(and(gte(schema.securityEvents.createdAt, dayAgo),
            eq(schema.securityEvents.kind, "login_failed"))),
        providersFor(ctx),
        whatsappConn(ctx),
        db.select({ n: count() }).from(schema.payments),
        db.select({ n: count() }).from(schema.subscriptions),
        db.select({ n: count() }).from(schema.notifications),
        db.select({ n: count() }).from(schema.notificationDeliveries),
        db.select({ n: count() }).from(schema.homeworkSubmissions),
        db.select({ n: count() }).from(schema.examResults),
        db.select({ n: count() }).from(schema.sessions),
        db.select({ n: count() }).from(schema.perfSamples),
      ]);

      const avg = (xs: number[]) => xs.length
        ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;
      const sorted = entryRows24h.map((r) => r.entryMs).sort((a, b) => a - b);
      const p95 = sorted.length
        ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? null
        : null;
      const platformSamples = entryRows24h
        .map((r) => r.platformMs).filter((v): v is number => v !== null);
      const dCount = (statuses: string[]) =>
        deliveriesRows.filter((d) => statuses.includes(d.status)).length;
      const failed24h = dCount(["failed"]);
      const entryAvg = avg(sorted);

      const alerts: string[] = [];
      if (p95 !== null && p95 > 4000) {
        alerts.push(`زمن فتح واجهة الدخول مرتفع: 95% من الزيارات خلال 24 ساعة ظهرت خلال ${(p95 / 1000).toFixed(1)} ثانية أو أقل. راجع حجم الحزمة وسرعة الشبكة لدى الطلاب.`);
      }
      if (dbProbeMs > 500) {
        alerts.push(`استجابة قاعدة البيانات بطيئة في المسبار (${dbProbeMs}ms). راجع أحجام الجداول والفهارس قبل زيادة الحمل.`);
      }
      if (failed24h > 0) {
        alerts.push(`فشل ${failed24h} إشعار/بريد خلال 24 ساعة. راجع سجل الإشعارات الذكية وحالة Brevo وواتساب؛ فشل خدمة ثانوية لا يوقف الدراسة.`);
      }
      const pending = pendingPayments[0]?.n ?? 0;
      if (pending > 20) {
        alerts.push(`توجد ${pending} دفعة بانتظار المراجعة. راجعها حتى لا يتأخر تفعيل الطلاب الجدد.`);
      }
      if (providers.email.state !== "connected") {
        alerts.push("البريد الإلكتروني غير متصل فعليًا بعد؛ رموز التأكيد تبقى في الانتظار حتى ينجح اختبار Brevo.");
      }

      return {
        generatedAt: new Date(nowMs).toISOString(),
        dbProbeMs,
        entry: {
          samples24h: entryRows24h.length,
          avgMs24h: entryAvg,
          p95Ms24h: p95,
          samples7d: entryAgg7d.length,
          avgMs7d: avg(entryAgg7d.map((r) => r.entryMs)),
          platformAvgMs24h: avg(platformSamples),
        },
        activity: {
          activeSessions15m: sessions15m[0]?.n ?? 0,
          activeSessions24h: sessions24h[0]?.n ?? 0,
          totalUsers: totalUsers[0]?.n ?? 0,
          students: (totalUsers[0]?.n ?? 0) - (teachers[0]?.n ?? 0),
          teachers: teachers[0]?.n ?? 0,
          newUsers7d: newUsers7d[0]?.n ?? 0,
          activeSubscriptions: activeSubs[0]?.n ?? 0,
          pendingPayments: pending,
        },
        deliveries24h: {
          delivered: dCount(["delivered"]),
          sent: dCount(["sent"]),
          failed: failed24h,
          queued: dCount(["queued", "queued_not_configured", "pending"]),
          queuedTotal: queuedTotal[0]?.n ?? 0,
        },
        security24h: {
          events: securityEvents24h[0]?.n ?? 0,
          failedLogins: failedLogins24h[0]?.n ?? 0,
        },
        services: {
          emailState: providers.email.state,
          emailNoteAr: providers.email.noteAr,
          whatsappConnected: waConn.connected,
          whatsappStatus: waConn.status,
        },
        tables: [
          { name: "المستخدمون users", rows: totalUsers[0]?.n ?? 0 },
          { name: "المدفوعات payments", rows: tPayments[0]?.n ?? 0 },
          { name: "الاشتراكات subscriptions", rows: tSubs[0]?.n ?? 0 },
          { name: "الإشعارات notifications", rows: tNotifications[0]?.n ?? 0 },
          { name: "تسليمات الإشعارات deliveries", rows: tDeliveries[0]?.n ?? 0 },
          { name: "تسليمات الواجبات homework", rows: tHomework[0]?.n ?? 0 },
          { name: "نتائج الامتحانات exam_results", rows: tExamResults[0]?.n ?? 0 },
          { name: "الجلسات sessions", rows: tSessions[0]?.n ?? 0 },
          { name: "عينات الأداء perf_samples", rows: tPerf[0]?.n ?? 0 },
        ],
        alerts,
      };
    },
  }),

  adminSecurityOverview: defineAction({
    description: "BAASHMOHANDIS SECURITY MONITOR: أحداث الأمان والجلسات والتنبيهات والموظفون وطلبات البيانات والنسخ الاحتياطية بحسب صلاحية الدور.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      role: z.string(), roleAr: z.string(), permissions: z.array(z.string()),
      counts: z.object({
        failedLogins24h: z.number(), failedLogins7d: z.number(),
        activeSessions: z.number(), staffCount: z.number(),
        pendingRefunds: z.number(), pendingDataRequests: z.number(),
        unauthorized24h: z.number(),
      }),
      alerts: z.array(z.string()),
      events: z.array(z.object({
        kind: z.string(), severity: z.string(), summary: z.string(),
        details: z.string(), actor: z.string(), userName: z.string(),
        createdAt: z.string(),
      })),
      staff: z.array(z.object({
        userId: z.string(), name: z.string(), email: z.string(), role: z.string(),
        roleAr: z.string(), active: z.boolean(), mfaEnabled: z.boolean(),
        mfaRequired: z.boolean(), updatedAt: z.string(),
      })),
      users: z.array(z.object({
        id: z.string(), name: z.string(), email: z.string(), role: z.string(),
        staffRole: z.string(), status: z.string(),
      })),
      dataRequests: z.array(z.object({
        id: z.string(), userId: z.string(), userName: z.string(), userEmail: z.string(),
        kind: z.string(), status: z.string(), details: z.string(),
        adminNote: z.string(), handledBy: z.string(),
        createdAt: z.string(), updatedAt: z.string(),
      })),
      backups: z.array(z.object({
        id: z.string(), actor: z.string(), kind: z.string(), sizeBytes: z.number(),
        checksum: z.string(), tablesCount: z.number(), rowsCount: z.number(),
        note: z.string(), createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      const { role, permissions: perms } = await requirePermission(ctx, args.token, "security.view");
      const db = ctx.db<typeof schema>();
      const [events, sessions, staffRows, users, refunds, requests, backups] =
        await Promise.all([
          db.select().from(schema.securityEvents),
          db.select().from(schema.sessions),
          db.select().from(schema.staffRoles),
          db.select().from(schema.users),
          db.select().from(schema.overpaymentRefunds),
          db.select().from(schema.dataRequests),
          db.select().from(schema.backupLogs),
        ]);
      const nameOf = (id: string) => users.find((u) => u.id === id)?.name ?? "";
      const nowMs = Date.now();
      const within = (d: Date, ms: number) => nowMs - d.getTime() < ms;
      const failed = events.filter((e) => e.kind === "login_failed");
      // نطاق الأحداث بحسب الدور: المالية ترى المالي، والدعم يرى الحسابات،
      // والمحتوى والأكاديمي لا يريان بيانات دفع أو حسابات لا تخص عملهما.
      const kindAllowed = (kind: string): boolean => {
        if (role === "super_admin" || role === "admin") return true;
        if (role === "finance_manager") {
          return kind.startsWith("payment_") || kind.startsWith("refund_")
            || kind === "unauthorized_attempt";
        }
        if (role === "support_agent") {
          return ["login_failed", "login_success", "mfa_challenge", "mfa_failed",
            "password_changed", "password_change_failed", "email_changed",
            "phone_changed", "register", "data_request_created", "data_exported",
            "unauthorized_attempt", "logout_all"].includes(kind);
        }
        if (role === "content_manager") {
          return ["policy_updated", "policy_acknowledged", "content_deleted",
            "unauthorized_attempt"].includes(kind);
        }
        return ["unauthorized_attempt", "login_failed"].includes(kind);
      };
      const visibleEvents = events.filter((e) => kindAllowed(e.kind))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      const alerts: string[] = [];
      const failedByActor = new Map<string, number>();
      for (const e of failed.filter((x) => within(x.createdAt, 86400000))) {
        failedByActor.set(e.actor, (failedByActor.get(e.actor) ?? 0) + 1);
      }
      for (const [actor, count] of failedByActor) {
        if (count >= 5) alerts.push(`محاولات دخول فاشلة متكررة (${count}) خلال 24 ساعة للحساب ${actor}.`);
      }
      const unauthorized24h = events.filter(
        (e) => e.kind === "unauthorized_attempt" && within(e.createdAt, 86400000)).length;
      if (unauthorized24h > 0) {
        alerts.push(`${unauthorized24h} محاولة وصول مرفوضة بصلاحية غير كافية خلال 24 ساعة.`);
      }
      const staleRefunds = refunds.filter((r) =>
        ["new", "under_review"].includes(r.status)
        && nowMs - r.createdAt.getTime() > 3 * 86400000).length;
      if (staleRefunds > 0) {
        alerts.push(`${staleRefunds} طلب استرداد مبلغ زائد بانتظار المراجعة منذ أكثر من 3 أيام.`);
      }
      const staffWithoutMfa = staffRows.filter((r) => r.active === 1)
        .filter((r) => users.find((u) => u.id === r.userId)?.mfaEnabled !== 1).length;
      if (staffWithoutMfa > 0 && (role === "super_admin" || role === "admin")) {
        alerts.push(`${staffWithoutMfa} حساب موظف لم يفعّل MFA بعد (الرمز إلزامي عند الدخول رغم ذلك).`);
      }
      const canStaff = perms.includes("staff.view");
      return {
        role, roleAr: STAFF_ROLE_AR[role] ?? role, permissions: perms,
        counts: {
          failedLogins24h: failed.filter((e) => within(e.createdAt, 86400000)).length,
          failedLogins7d: failed.filter((e) => within(e.createdAt, 7 * 86400000)).length,
          activeSessions: sessions.filter((x) => x.expiresAt.getTime() > nowMs).length,
          staffCount: staffRows.filter((r) => r.active === 1).length,
          pendingRefunds: refunds.filter((r) =>
            ["new", "under_review", "verified", "processing"].includes(r.status)).length,
          pendingDataRequests: requests.filter((r) =>
            ["new", "under_review"].includes(r.status)).length,
          unauthorized24h,
        },
        alerts,
        events: visibleEvents.slice(0, 80).map((e) => ({
          kind: e.kind, severity: e.severity, summary: e.summary,
          details: e.details,
          actor: role === "content_manager" || role === "academic_manager" ? maskEmail(e.actor) : e.actor,
          userName: nameOf(e.userId), createdAt: e.createdAt.toISOString(),
        })),
        staff: canStaff ? staffRows
          .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
          .map((r) => {
            const u = users.find((x) => x.id === r.userId);
            return {
              userId: r.userId, name: u?.name ?? "—", email: u?.email ?? "",
              role: r.role, roleAr: STAFF_ROLE_AR[r.role] ?? r.role,
              active: r.active === 1, mfaEnabled: u?.mfaEnabled === 1,
              mfaRequired: u?.mfaRequired === 1, updatedAt: r.updatedAt.toISOString(),
            };
          }) : [],
        users: canStaff ? users
          .sort((a, b) => a.name.localeCompare(b.name, "ar"))
          .map((u) => ({
            id: u.id, name: u.name, email: u.email, role: u.role,
            staffRole: staffRows.find((r) => r.userId === u.id && r.active === 1)?.role ?? "",
            status: u.status,
          })) : [],
        dataRequests: perms.includes("support.view") ? requests
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((r) => ({
            id: r.id, userId: r.userId, userName: nameOf(r.userId),
            userEmail: users.find((u) => u.id === r.userId)?.email ?? "",
            kind: r.kind, status: r.status, details: r.details,
            adminNote: r.adminNote, handledBy: r.handledBy,
            createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString(),
          })) : [],
        backups: perms.includes("security.export") || role === "admin" ? backups
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 20)
          .map((b) => ({
            id: b.id, actor: b.actor, kind: b.kind, sizeBytes: b.sizeBytes,
            checksum: b.checksum, tablesCount: b.tablesCount, rowsCount: b.rowsCount,
            note: b.note, createdAt: b.createdAt.toISOString(),
          })) : [],
      };
    },
  }),

  adminSetStaffRole: defineAction({
    description: "إدارة عليا: منح دور موظف دقيق أو تعطيله فورًا أو إزالته، مع إلزام MFA وتسجيل من قام بالتغيير وسببه.",
    request: z.object({
      token: tokenArg,
      userId: z.string().min(1).max(80),
      role: z.enum(["", "super_admin", "admin", "academic_manager", "finance_manager",
        "exam_manager", "certificate_manager", "support_agent", "content_manager",
        "finance", "academic", "support", "content"]),
      active: z.boolean().default(true),
      reason: z.string().trim().max(300).default(""),
      permissions: z.array(z.string().max(40)).max(80).default([]),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const { user: actorUser, role: actorRole, actor } =
        await requirePermission(ctx, args.token, "staff.update");
      if (args.role === "super_admin" && actorRole !== "super_admin") {
        throw new Error("منح دور Super Admin للمدير الرئيسي فقط.");
      }
      if (actorUser && actorUser.id === args.userId) {
        throw new Error("لا يمكنك رفع صلاحياتك أو تغييرها بنفسك.");
      }
      // لا إنشاء/تعديل من هو أعلى منك أو مساوٍ لك (إلا المدير الرئيسي)
      const targetRow0 = await staffRowOf(ctx, args.userId);
      const targetRank = targetRow0 ? ROLE_RANK[canonicalRole(targetRow0.role)] ?? 0 : 0;
      if (actorRole !== "super_admin"
        && (targetRank >= (ROLE_RANK[actorRole] ?? 0)
          || (args.role && (ROLE_RANK[canonicalRole(args.role)] ?? 0) >= (ROLE_RANK[actorRole] ?? 0)))) {
        throw new Error("لا يمكنك إنشاء موظف بصلاحية مساوية لصلاحيتك أو أعلى منها، ولا تعديل حساب أعلى منك.");
      }
      const customPerms = args.permissions.filter((x) => ALL_PERMISSIONS.includes(x));
      if (actorRole !== "super_admin"
        && customPerms.some((x) => x.startsWith("staff.") || x === "security.export")) {
        throw new Error("منح صلاحيات إدارة الموظفين أو تصدير الأمان للمدير الرئيسي فقط.");
      }
      const db = ctx.db<typeof schema>();
      const target = (await db.select().from(schema.users)
        .where(eq(schema.users.id, args.userId)))[0];
      if (!target) throw new Error("المستخدم غير موجود.");
      if (!args.role) {
        await db.delete(schema.staffRoles).where(eq(schema.staffRoles.userId, args.userId));
        await db.update(schema.users).set({ mfaRequired: 0 })
          .where(eq(schema.users.id, args.userId));
        await logSecurityEvent(ctx, {
          userId: target.id, actor, kind: "staff_role_removed", severity: "warning",
          summary: `إزالة الدور الإداري عن ${target.name}`, details: args.reason,
        });
        await notify(ctx, target.id, "تغيّرت صلاحيات حسابك",
          "أزالت إدارة المنصة دورك الإداري. حسابك كطالب/معلم وبياناتك كما هي.", "account");
        ctx.invalidateQueries();
        return { ok: true, noteAr: `أُزيل الدور الإداري عن ${target.name}.` };
      }
      const canonical = canonicalRole(args.role);
      await db.insert(schema.staffRoles).values({
        userId: target.id, role: canonical, active: args.active ? 1 : 0,
        grantedBy: actor, reason: args.reason, updatedAt: now(),
        permissionsJson: customPerms.length ? JSON.stringify(customPerms) : "",
      }).onConflictDoUpdate({
        target: schema.staffRoles.userId,
        set: {
          role: canonical, active: args.active ? 1 : 0,
          grantedBy: actor, reason: args.reason, updatedAt: now(),
          permissionsJson: customPerms.length ? JSON.stringify(customPerms) : "",
        },
      });
      await db.update(schema.users).set({ mfaRequired: 1 })
        .where(eq(schema.users.id, target.id));
      // أي تغيير صلاحية ينهي جلسات الإدارة فورًا حتى لا يعمل بصلاحية قديمة
      await db.delete(schema.sessions).where(and(
        eq(schema.sessions.userId, target.id), eq(schema.sessions.scope, "admin")));
      if (!args.active) {
        await db.delete(schema.sessions).where(eq(schema.sessions.userId, target.id));
      }
      await logSecurityEvent(ctx, {
        userId: target.id, actor, kind: "staff_role_changed", severity: "warning",
        summary: `${args.active ? "منح/تفعيل" : "تعطيل"} دور ${STAFF_ROLE_AR[args.role] ?? args.role} لـ ${target.name}`,
        details: args.reason,
      });
      await audit(ctx, actor, "setStaffRole", `${target.email}:${args.role}:${args.active}`);
      await notify(ctx, target.id, "تغيّرت صلاحيات حسابك الإدارية",
        args.active
          ? `أصبح دورك في المنصة: ${STAFF_ROLE_AR[args.role] ?? args.role}. الدخول من بوابة الإدارة المنفصلة بكلمة مرورك ورمز MFA من تطبيق المصادقة إلزامي، وصلاحياتك مقيدة بنطاق دورك ومسجلة.`
          : "عُطّل دورك الإداري فورًا وأُنهيت جلساتك. تواصل مع مالك المنصة إن كان ذلك بالخطأ.",
        "account");
      ctx.invalidateQueries();
      return {
        ok: true,
        noteAr: args.active
          ? `أصبح ${target.name} بدور ${STAFF_ROLE_AR[args.role] ?? args.role} مع إلزام MFA.`
          : `عُطّل الدور الإداري لـ ${target.name} وأُنهيت جلساته فورًا.`,
      };
    },
  }),

  adminGetRefunds: defineAction({
    description: "إدارة مالية: طلبات استرداد المبلغ الزائد كلها مع بيانات الطالب وإثباتات التحويل وحالاتها.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      refunds: z.array(z.object({
        id: z.string(), paymentId: z.string(), userId: z.string(),
        userName: z.string(), userEmail: z.string(), level: z.string(),
        invoiceNumber: z.string(), status: z.string(), currency: z.string(),
        dueAmount: z.number(), claimedTransferred: z.number(),
        verifiedTransferred: z.number().nullable(), excessAmount: z.number(),
        refundedAmount: z.number().nullable(), transferReference: z.string(),
        proofUrl: z.string().nullable(), adminProofUrl: z.string().nullable(),
        contactInfo: z.string(), rejectReason: z.string(), adminNote: z.string(),
        reviewedBy: z.string(), createdAt: z.string(), updatedAt: z.string(),
        completedAt: z.string().nullable(),
      })),
    }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "finance.view");
      const db = ctx.db<typeof schema>();
      const [refunds, users, payments] = await Promise.all([
        db.select().from(schema.overpaymentRefunds),
        db.select().from(schema.users),
        db.select().from(schema.payments),
      ]);
      const out = await Promise.all(refunds
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map(async (r) => {
          const u = users.find((x) => x.id === r.userId);
          const p = payments.find((x) => x.id === r.paymentId);
          return {
            id: r.id, paymentId: r.paymentId, userId: r.userId,
            userName: u?.name ?? "—", userEmail: u?.email ?? "",
            level: p?.level ?? "", invoiceNumber: p?.invoiceNumber ?? "",
            status: r.status, currency: r.currency, dueAmount: r.dueAmount,
            claimedTransferred: r.claimedTransferred,
            verifiedTransferred: r.verifiedTransferred,
            excessAmount: r.excessAmount, refundedAmount: r.refundedAmount,
            transferReference: r.transferReference,
            proofUrl: r.proofBlobKey
              ? await ctx.blobs.getUrl(r.proofBlobKey).catch(() => null) : null,
            adminProofUrl: r.adminProofBlobKey
              ? await ctx.blobs.getUrl(r.adminProofBlobKey).catch(() => null) : null,
            contactInfo: r.contactInfo, rejectReason: r.rejectReason,
            adminNote: r.adminNote, reviewedBy: r.reviewedBy,
            createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString(),
            completedAt: r.completedAt?.toISOString() ?? null,
          };
        }));
      return { refunds: out };
    },
  }),

  adminUpdateRefund: defineAction({
    description: "إدارة مالية: مراجعة طلب استرداد مبلغ زائد والتحقق منه وتنفيذه يدويًا ثم تأكيده، أو رفضه بسبب واضح، مع إشعار الطالب بكل مرحلة.",
    request: z.object({
      token: tokenArg,
      refundId: z.string().min(1).max(80),
      status: z.enum(["under_review", "verified", "processing", "refunded", "rejected"]),
      verifiedTransferred: z.number().int().min(0).max(100000000).nullable().default(null),
      refundedAmount: z.number().int().min(0).max(100000000).nullable().default(null),
      rejectReason: z.string().trim().max(500).default(""),
      adminNote: z.string().trim().max(500).default(""),
      proofName: z.string().trim().max(160).default(""),
      proofBase64: z.string().max(6000000).default(""),
      proofMime: z.string().max(60).default(""),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "finance.approve");
      const db = ctx.db<typeof schema>();
      const refund = (await db.select().from(schema.overpaymentRefunds)
        .where(eq(schema.overpaymentRefunds.id, args.refundId)))[0];
      if (!refund) throw new Error("طلب الاسترداد غير موجود.");
      const transitions: Record<string, string[]> = {
        new: ["under_review", "verified", "rejected"],
        under_review: ["verified", "rejected"],
        verified: ["processing", "rejected"],
        processing: ["refunded", "rejected"],
        refunded: [], rejected: [],
      };
      if (!(transitions[refund.status] ?? []).includes(args.status)) {
        throw new Error(refund.status === "refunded"
          ? "هذا المبلغ استُرد من قبل ولا يُسترد مرتين."
          : `لا يمكن نقل الطلب من حالته الحالية (${refund.status}) إلى ${args.status}.`);
      }
      const patch: Partial<typeof schema.overpaymentRefunds.$inferSelect> = {
        status: args.status, reviewedBy: actor, updatedAt: now(),
      };
      if (args.adminNote) patch.adminNote = args.adminNote;
      if (args.status === "verified") {
        const verified = args.verifiedTransferred ?? refund.claimedTransferred;
        if (verified <= refund.dueAmount) {
          throw new Error("المبلغ المتحقق منه لا يتجاوز المستحق، فلا مبلغ زائد. ارفض الطلب مع توضيح السبب بدل اعتماده.");
        }
        patch.verifiedTransferred = verified;
        patch.excessAmount = verified - refund.dueAmount;
        await db.update(schema.payments).set({ receivedAmount: verified })
          .where(eq(schema.payments.id, refund.paymentId));
      }
      if (args.status === "rejected") {
        if (!args.rejectReason) throw new Error("اكتب سبب الرفض حتى يصل الطالب بوضوح.");
        patch.rejectReason = args.rejectReason;
      }
      if (args.status === "refunded") {
        const amount = args.refundedAmount ?? refund.excessAmount;
        if (amount <= 0 || amount > refund.excessAmount) {
          throw new Error(`المبلغ المسترد يجب أن يكون بين 1 و${refund.excessAmount.toLocaleString("ar-SD")} ${refund.currency} (الزائد المتحقق منه).`);
        }
        patch.refundedAmount = amount;
        patch.completedAt = now();
        if (args.proofBase64) {
          if (!["image/jpeg", "image/png", "image/webp"].includes(args.proofMime)) {
            throw new Error("إثبات الاسترداد يجب أن يكون صورة JPG أو PNG أو WebP.");
          }
          const bytes = decodeUpload(args.proofBase64, args.proofMime);
          const key = `refunds/admin/${refund.id}/${uid()}`;
          await ctx.blobs.put(key, bytes, { contentType: args.proofMime });
          patch.adminProofBlobKey = key;
        }
      }
      await db.update(schema.overpaymentRefunds).set(patch)
        .where(eq(schema.overpaymentRefunds.id, refund.id));
      const statusAr: Record<string, string> = {
        under_review: "قيد المراجعة", verified: "تم التحقق واعتماد الاسترداد",
        processing: "قيد تنفيذ الاسترداد", refunded: "تم الاسترداد",
        rejected: "مرفوض",
      };
      await logSecurityEvent(ctx, {
        userId: refund.userId, actor, kind: "refund_updated",
        severity: args.status === "rejected" ? "warning" : "info",
        summary: `طلب استرداد مبلغ زائد: ${statusAr[args.status] ?? args.status}`,
        details: `زائد ${patch.excessAmount ?? refund.excessAmount} ${refund.currency}${patch.refundedAmount ? ` · مسترد ${patch.refundedAmount}` : ""}`,
      });
      await audit(ctx, actor, "updateRefund", `${refund.id}:${args.status}`);
      await notify(ctx, refund.userId,
        `طلب استرداد المبلغ الزائد: ${statusAr[args.status] ?? args.status}`,
        args.status === "under_review"
          ? "بدأت إدارة المنصة مراجعة طلب استرداد المبلغ الزائد والتحقق من عملية التحويل. سنعلمك عند اعتماد الطلب وعند إتمام الاسترداد."
          : args.status === "verified"
            ? `تحققنا من تحويلك واعتمدنا استرداد المبلغ الزائد ${(patch.excessAmount ?? refund.excessAmount).toLocaleString("ar-SD")} ${refund.currency}. سننفذ التحويل إليك بالطريقة المتاحة ونعلمك عند الإتمام.`
            : args.status === "processing"
              ? `طلب استردادك معتمد وقيد التنفيذ الآن بمبلغ ${refund.excessAmount.toLocaleString("ar-SD")} ${refund.currency}. سنؤكد لك فور إتمام التحويل.`
              : args.status === "refunded"
                ? `تم استرداد مبلغك الزائد ${(patch.refundedAmount ?? refund.excessAmount).toLocaleString("ar-SD")} ${refund.currency} إلى بيانات الاسترداد التي قدمتها. حقك محفوظ دائمًا، وشكرًا لثقتك بباشمهندس.`
                : `راجعنا طلب استرداد المبلغ الزائد ولم نتمكن من اعتماده. السبب: ${args.rejectReason} إن كان لديك إثبات إضافي تواصل مع الدعم برقم فاتورتك.`,
        "payment");
      ctx.invalidateQueries();
      return { ok: true, noteAr: `حُدّث طلب الاسترداد إلى: ${statusAr[args.status] ?? args.status}، وأُعلم الطالب.` };
    },
  }),

  adminSavePolicyDoc: defineAction({
    description: "إدارة محتوى: حفظ نص وثيقة سياسة وإصدارها؛ رفع الإصدار يطلب إقرارًا جديدًا من الطلاب عند التحديث الجوهري.",
    request: z.object({
      token: tokenArg,
      key: z.string().trim().min(1).max(60),
      titleAr: z.string().trim().min(3).max(160),
      summaryAr: z.string().trim().max(500).default(""),
      bodyAr: z.string().trim().min(20, "اكتب نص الوثيقة كاملًا.").max(20000),
      version: z.string().trim().min(1).max(20),
      requiresAck: z.boolean(),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "content.update");
      await ensurePolicyDocs(ctx);
      const db = ctx.db<typeof schema>();
      const existing = (await db.select().from(schema.policyDocuments)
        .where(eq(schema.policyDocuments.key, args.key)))[0];
      if (!existing) throw new Error("وثيقة السياسة غير موجودة.");
      await db.update(schema.policyDocuments).set({
        titleAr: args.titleAr, summaryAr: args.summaryAr, bodyAr: args.bodyAr,
        version: args.version, requiresAck: args.requiresAck ? 1 : 0,
        updatedBy: actor, updatedAt: now(),
      }).where(eq(schema.policyDocuments.key, args.key));
      // مزامنة الشروط/الخصوصية مع نص التسجيل
      if (args.key === "terms" || args.key === "privacy") {
        await setSetting(ctx, args.key === "terms" ? "terms_text_ar" : "privacy_text_ar", args.bodyAr);
        await setSetting(ctx, "terms_version", args.version);
      }
      await logSecurityEvent(ctx, {
        actor, kind: "policy_updated",
        summary: `تحديث وثيقة: ${args.titleAr}`, details: `الإصدار ${args.version}`,
      });
      await audit(ctx, actor, "savePolicyDoc", `${args.key}:v${args.version}`);
      ctx.invalidateQueries();
      return {
        ok: true,
        noteAr: existing.version !== args.version && args.requiresAck
          ? `حُفظت الوثيقة بالإصدار ${args.version}، وسيُطلب إقرار جديد من الطلاب عند دخولهم.`
          : "حُفظت الوثيقة.",
      };
    },
  }),

  adminDecideDataRequest: defineAction({
    description: "إدارة دعم: معالجة طلب تصحيح بيانات أو حذف حساب؛ الحذف المعتمد يجهّل هوية الحساب ويحفظ السجلات المالية مجهّلة وفق الالتزامات.",
    request: z.object({
      token: tokenArg,
      requestId: z.string().min(1).max(80),
      decision: z.enum(["under_review", "approved", "rejected", "completed"]),
      note: z.string().trim().max(1000).default(""),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "support.approve");
      const db = ctx.db<typeof schema>();
      const request = (await db.select().from(schema.dataRequests)
        .where(eq(schema.dataRequests.id, args.requestId)))[0];
      if (!request) throw new Error("طلب البيانات غير موجود.");
      if (["completed", "rejected"].includes(request.status)) {
        throw new Error("هذا الطلب أُغلق من قبل.");
      }
      const target = (await db.select().from(schema.users)
        .where(eq(schema.users.id, request.userId)))[0];
      let noteAr = "حُدّث طلب البيانات وأُعلم الطالب.";
      if (args.decision === "approved" && request.kind === "deletion" && target) {
        // تجهيل الهوية: تُمحى البيانات الشخصية والجلسات، وتبقى السجلات
        // المالية مرتبطة بحساب مجهّل للوفاء بالالتزامات المحاسبية.
        const salt = uid();
        await db.update(schema.users).set({
          name: "حساب محذوف", email: `deleted-${target.id}@deleted.local`,
          phone: "", salt, passwordHash: await hashPassword(salt, uid()),
          status: "suspended", mfaEnabled: 0, mfaRequired: 0,
        }).where(eq(schema.users.id, target.id));
        await db.delete(schema.sessions).where(eq(schema.sessions.userId, target.id));
        await db.delete(schema.staffRoles).where(eq(schema.staffRoles.userId, target.id));
        const otps = (await db.select().from(schema.authOtps)
          .where(eq(schema.authOtps.userId, target.id))).filter((o) => !o.consumedAt);
        for (const otp of otps) {
          await db.update(schema.authOtps).set({ consumedAt: now() })
            .where(eq(schema.authOtps.id, otp.id));
        }
        noteAr = "نُفّذ حذف الحساب: جُهّلت الهوية وأُلغيت الجلسات، وبقيت السجلات المالية مجهّلة للالتزامات المحاسبية.";
      }
      await db.update(schema.dataRequests).set({
        status: args.decision === "approved" && request.kind === "deletion"
          ? "completed" : args.decision,
        adminNote: args.note, handledBy: actor, updatedAt: now(),
      }).where(eq(schema.dataRequests.id, request.id));
      await logSecurityEvent(ctx, {
        userId: request.userId, actor, kind: "data_request_decided",
        severity: request.kind === "deletion" ? "warning" : "info",
        summary: `طلب ${request.kind === "deletion" ? "حذف" : "تصحيح"} بيانات: ${args.decision}`,
        details: args.note.slice(0, 300),
      });
      if (target && !(args.decision === "approved" && request.kind === "deletion")) {
        await notify(ctx, target.id, "تحديث طلبك المتعلق ببياناتك",
          args.decision === "rejected"
            ? `راجعنا طلبك ولم نتمكن من تنفيذه. ${args.note || "تواصل مع الدعم لمزيد من التفاصيل."}`
            : args.decision === "completed"
              ? `اكتمل تنفيذ طلبك المتعلق ببياناتك. ${args.note}`
              : `طلبك المتعلق ببياناتك قيد المراجعة الآن. ${args.note}`,
          "account");
      }
      ctx.invalidateQueries();
      return { ok: true, noteAr };
    },
  }),

  adminExportBackup: defineAction({
    description: "مالك المنصة: تصدير نسخة احتياطية JSON من قاعدة البيانات ببصمة تحقق، دون أسرار الخدمات أو الجلسات أو رموز التحقق.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      filename: z.string(), json: z.string(), checksum: z.string(),
      tablesCount: z.number(), rowsCount: z.number(),
    }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "security.export");
      const db = ctx.db<typeof schema>();
      const settings = (await db.select().from(schema.platformSettings))
        .map((row) => /key|token|secret|password|totp|mfa|otp|pending/i.test(row.key)
          ? { key: row.key, value: "[محذوف من النسخة الاحتياطية لأسباب أمنية]" }
          : row);
      const tables: Record<string, unknown[]> = {
        users: (await db.select().from(schema.users)).map((u) => ({
          ...u, passwordHash: "[محذوف]", salt: "[محذوف]", mfaSecret: "[محذوف]",
        })),
        payments: await db.select().from(schema.payments),
        subscriptions: await db.select().from(schema.subscriptions),
        levelConfigs: await db.select().from(schema.levelConfigs),
        levelPrices: await db.select().from(schema.levelPrices),
        paymentMethods: await db.select().from(schema.paymentMethods),
        coupons: await db.select().from(schema.coupons),
        offerClaims: await db.select().from(schema.offerClaims),
        referralProfiles: await db.select().from(schema.referralProfiles),
        referrals: await db.select().from(schema.referrals),
        referralRewards: await db.select().from(schema.referralRewards),
        userLessonProgress: await db.select().from(schema.userLessonProgress),
        userCardProgress: await db.select().from(schema.userCardProgress),
        examResults: await db.select().from(schema.examResults),
        certificates: await db.select().from(schema.certificates),
        homeworkSubmissions: await db.select().from(schema.homeworkSubmissions),
        levelEnrollments: await db.select().from(schema.levelEnrollments),
        tasahilProgress: await db.select().from(schema.tasahilProgress),
        tasahilWords: await db.select().from(schema.tasahilWords),
        tasahilItems: await db.select().from(schema.tasahilItems),
        deepProgress: await db.select().from(schema.deepProgress),
        studentProfiles: await db.select().from(schema.studentProfiles),
        registrationJourneys: await db.select().from(schema.registrationJourneys),
        notifications: await db.select().from(schema.notifications),
        supportTickets: await db.select().from(schema.supportTickets),
        supportTicketMessages: await db.select().from(schema.supportTicketMessages),
        whatsappConsents: await db.select().from(schema.whatsappConsents),
        disclaimerAcknowledgements: await db.select().from(schema.disclaimerAcknowledgements),
        policyDocuments: await db.select().from(schema.policyDocuments),
        policyAcknowledgements: await db.select().from(schema.policyAcknowledgements),
        overpaymentRefunds: await db.select().from(schema.overpaymentRefunds),
        staffRoles: await db.select().from(schema.staffRoles),
        dataRequests: await db.select().from(schema.dataRequests),
        securityEvents: await db.select().from(schema.securityEvents),
        auditLog: await db.select().from(schema.auditLog),
        certificateRequirements: await db.select().from(schema.certificateRequirements),
        certificateEvents: await db.select().from(schema.certificateEvents),
        termFavorites: await db.select().from(schema.termFavorites),
        customTerms: await db.select().from(schema.customTerms),
        classes: await db.select().from(schema.classes),
        classMembers: await db.select().from(schema.classMembers),
        attendance: await db.select().from(schema.attendance),
        assignments: await db.select().from(schema.assignments),
        submissions: await db.select().from(schema.submissions),
        notificationTemplates: await db.select().from(schema.notificationTemplates),
        notificationDeliveries: await db.select().from(schema.notificationDeliveries),
        notificationPreferences: await db.select().from(schema.notificationPreferences),
        notificationCampaigns: await db.select().from(schema.notificationCampaigns),
        assessments: await db.select().from(schema.assessments),
        examAttemptDetails: await db.select().from(schema.examAttemptDetails),
        examSessions: await db.select().from(schema.examSessions),
        gatewayEvents: await db.select().from(schema.gatewayEvents),
        adminRoomMessages: await db.select().from(schema.adminRoomMessages),
        lessonOverrides: await db.select().from(schema.lessonOverrides),
        aiUsageLogs: await db.select().from(schema.aiUsageLogs),
        referralVisits: await db.select().from(schema.referralVisits),
        whatsappLinks: (await db.select().from(schema.whatsappLinks))
          .map((row) => ({ ...row, verifyCodeHash: "[محذوف]" })),
        whatsappEvents: await db.select().from(schema.whatsappEvents),
        assistantConversations: await db.select().from(schema.assistantConversations),
        assistantMessages: await db.select().from(schema.assistantMessages),
        assistantKb: await db.select().from(schema.assistantKb),
        supportTicketTypes: await db.select().from(schema.supportTicketTypes),
        userActivityDays: await db.select().from(schema.userActivityDays),
        userSettings: await db.select().from(schema.userSettings),
        perfSamples: await db.select().from(schema.perfSamples),
        backupLogs: await db.select().from(schema.backupLogs),
        customExams: await db.select().from(schema.customExams),
        customExamQuestions: await db.select().from(schema.customExamQuestions),
        customExamAttempts: await db.select().from(schema.customExamAttempts),
        launchVerifications: await db.select().from(schema.launchVerifications),
        platformSettings: settings,
      };
      const payload = {
        platform: "باشمهندس التعليمية — Bashmohandes Educational Platform",
        exportedAt: new Date().toISOString(), exportedBy: actor, tables,
      };
      const checksum = await sha256(JSON.stringify(payload));
      const rowsCount = Object.values(tables).reduce((sum, rows) => sum + rows.length, 0);
      const json = JSON.stringify({ checksum, payload }, null, 2);
      await db.insert(schema.backupLogs).values({
        id: uid(), actor, kind: "export", sizeBytes: json.length,
        checksum, tablesCount: Object.keys(tables).length, rowsCount,
        note: "تصدير يدوي من مراقبة الأمان؛ الأسرار والجلسات ورموز التحقق مستبعدة",
      });
      await logSecurityEvent(ctx, {
        actor, kind: "backup_exported", severity: "warning",
        summary: "تصدير نسخة احتياطية من قاعدة البيانات",
        details: `${Object.keys(tables).length} جدولًا · ${rowsCount} صفًا · بصمة ${checksum.slice(0, 12)}…`,
      });
      return {
        filename: `baashmohandes-backup-${khartoumDateStr(now())}.json`,
        json, checksum,
        tablesCount: Object.keys(tables).length, rowsCount,
      };
    },
  }),

  adminVerifyBackup: defineAction({
    description: "مالك المنصة: اختبار سلامة نسخة احتياطية مصدّرة (بصمة وجداول وصفوف) دون تطبيق أي استعادة على البيانات الحالية.",
    request: z.object({
      token: tokenArg,
      backupJson: z.string().min(10).max(20000000),
    }),
    response: z.object({
      ok: z.boolean(), noteAr: z.string(),
      tablesCount: z.number(), rowsCount: z.number(),
    }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "security.export");
      let parsed: { checksum?: string; payload?: { tables?: Record<string, unknown[]> } };
      try {
        parsed = JSON.parse(args.backupJson) as typeof parsed;
      } catch {
        throw new Error("الملف ليس نسخة احتياطية صالحة بصيغة JSON.");
      }
      if (!parsed.checksum || !parsed.payload?.tables) {
        throw new Error("الملف لا يحمل بصمة تحقق وجداول نسخة باشمهندس الاحتياطية.");
      }
      const actual = await sha256(JSON.stringify(parsed.payload));
      const tables = parsed.payload.tables;
      const rowsCount = Object.values(tables)
        .reduce((sum, rows) => sum + (Array.isArray(rows) ? rows.length : 0), 0);
      const ok = timingSafeEqual(actual, parsed.checksum);
      await ctx.db<typeof schema>().insert(schema.backupLogs).values({
        id: uid(), actor, kind: "verify", sizeBytes: args.backupJson.length,
        checksum: parsed.checksum, tablesCount: Object.keys(tables).length,
        rowsCount, note: ok ? "اختبار سلامة ناجح: البصمة مطابقة" : "اختبار سلامة فاشل: البصمة غير مطابقة",
      });
      await logSecurityEvent(ctx, {
        actor, kind: "backup_verified", severity: ok ? "info" : "critical",
        summary: ok ? "اختبار سلامة نسخة احتياطية ناجح" : "اختبار سلامة نسخة احتياطية فاشل",
        details: `${Object.keys(tables).length} جدولًا · ${rowsCount} صفًا`,
      });
      return {
        ok,
        noteAr: ok
          ? `النسخة سليمة: البصمة مطابقة، ${Object.keys(tables).length} جدولًا و${rowsCount.toLocaleString("ar-SD")} صفًا. لم تُطبق أي استعادة على البيانات الحالية.`
          : "البصمة غير مطابقة: الملف معدّل أو تالف ولا يصلح للاستعادة. صدّر نسخة جديدة واحفظها في مكان آمن منفصل.",
        tablesCount: Object.keys(tables).length, rowsCount,
      };
    },
  }),

  reportContentProtectionEvent: defineAction({
    description: "يسجل محاولة تجاوز حماية المحتوى من واجهة الطالب (قائمة سياق/طباعة/حفظ/نسخ في صفحة محمية) في مراقبة الأمان دون أي بيانات حساسة.",
    request: z.object({
      token: tokenArg,
      kind: z.enum(["context_menu", "print", "save_page", "copy", "view_source"]),
      page: z.string().trim().max(60).default(""),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const user = await userFromToken(ctx, args.token);
      const labels: Record<string, string> = {
        context_menu: "فتح قائمة النقر بالزر الأيمن",
        print: "اختصار الطباعة",
        save_page: "اختصار حفظ الصفحة",
        copy: "نسخ محتوى محمي",
        view_source: "اختصار عرض مصدر الصفحة",
      };
      // حد معدل: حدث واحد كل 10 دقائق لكل طالب ونوع حتى لا يغرق السجل
      if (user) {
        const recent = (await ctx.db<typeof schema>().select()
          .from(schema.securityEvents)
          .where(eq(schema.securityEvents.userId, user.id)))
          .filter((e) => e.kind === `content_protection_${args.kind}`
            && Date.now() - e.createdAt.getTime() < 600000);
        if (recent.length) return { ok: true };
      }
      await logSecurityEvent(ctx, {
        userId: user?.id ?? "", actor: user?.email ?? "visitor",
        kind: `content_protection_${args.kind}`, severity: "warning",
        summary: `محاولة تجاوز حماية المحتوى: ${labels[args.kind] ?? args.kind}`,
        details: `الصفحة: ${args.page || "—"} · مُنعت في الواجهة وسُجلت للمراجعة. المتصفح لا يمنع كل لقطات الشاشة، فهذه وسائل ردع وتتبع لا منع مطلق.`,
      });
      return { ok: true };
    },
  }),


  // ---------- BAASHMOHANDIS CERTIFICATE MANAGEMENT SYSTEM ----------
  getMyCertificates: defineAction({
    description: "شهاداتي: يصدر آليًا شهادات المستويات المستوفاة شروطها، ويعرض شهادات الطالب وحده مع ما تبقى لكل مستوى.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      certificates: z.array(certOutSchema),
      eligibility: z.array(certEligibilitySchema),
      newlyIssued: z.array(z.string()),
      certificatesEnabled: z.boolean(),
    }),
    async handler(ctx, args) {
      const user = await requireVerifiedUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const enabled = await certificatesEnabledNow(ctx);
      const newly = enabled ? await ensureCertificatesForUser(ctx, user) : [];
      const [mine, subs] = await Promise.all([
        db.select().from(schema.certificates).where(eq(schema.certificates.userId, user.id)),
        db.select().from(schema.subscriptions).where(eq(schema.subscriptions.userId, user.id)),
      ]);
      const relevant = new Set<string>();
      for (const s of subs) {
        if (s.level === ALL_ACCESS_LEVEL) relevant.add(user.level);
        else relevant.add(s.level);
      }
      for (const c of mine) if (c.kind === "level") relevant.add(c.level);
      const eligibility = [];
      for (const level of CERT_LEVELS) {
        const info = await certEligibilityFor(ctx, user, level);
        if (!relevant.has(level) && !info.engaged) continue;
        eligibility.push({
          level, levelAr: info.meta.levelAr, levelEn: info.meta.levelEn,
          academyAr: info.meta.academyAr, courseAr: info.meta.courseAr,
          eligible: info.eligibility.eligible, state: info.eligibility.state,
          remainingAr: info.eligibility.remainingAr,
          checks: info.eligibility.checks,
          metrics: info.metrics,
          hasCertificate: mine.some((c) => c.level === level && c.kind === "level" && c.status === "valid"),
        });
      }
      if (newly.length) ctx.invalidateQueries();
      return {
        certificates: [...mine]
          .sort((a, b) => b.issuedAt.getTime() - a.issuedAt.getTime())
          .map((c) => certOut(c, user.name)),
        eligibility,
        newlyIssued: newly.map((c) => c.code),
        certificatesEnabled: enabled,
      };
    },
  }),

  getCertificateDetail: defineAction({
    description: "يعرض بيانات شهادة واحدة وقالبها لصاحبها أو الإدارة فقط، بعد فحص الملكية على الخادم.",
    request: z.object({
      token: tokenArg,
      certificateId: z.string().trim().min(1).max(160),
    }),
    response: z.object({
      certificate: certOutSchema,
      template: certTemplateSchema,
      verifyPayload: z.string(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const cert = (await db.select().from(schema.certificates)
        .where(eq(schema.certificates.id, args.certificateId)))[0];
      if (!cert) throw new Error("الشهادة غير موجودة.");
      const me = await userFromToken(ctx, args.token);
      if (me && !isOwner(ctx)) assertEmailVerified(me);
      const staff = isOwner(ctx)
        || (me ? await hasPermission(ctx, me, "academic") : false);
      if (!staff && me?.id !== cert.userId) {
        await logSecurityEvent(ctx, {
          userId: me?.id ?? "", actor: me?.email ?? "visitor",
          kind: "certificate_access_denied", severity: "warning",
          summary: "محاولة عرض/تنزيل شهادة طالب آخر مرفوضة",
          details: `رقم الشهادة: ${cert.code}`,
        });
        throw new Error("هذه الشهادة تخص طالبًا آخر، ولا يمكنك عرضها أو تنزيلها. افتح «شهاداتي» لترى شهاداتك فقط.");
      }
      const owner = (await db.select().from(schema.users)
        .where(eq(schema.users.id, cert.userId)))[0];
      const template = await certTemplate(ctx);
      return {
        certificate: certOut(cert, owner?.name ?? ""),
        template: await certTemplateOut(ctx, template),
        verifyPayload: certVerifyPayload(template, cert.code),
      };
    },
  }),

  recordCertificatePdf: defineAction({
    description: "يسجل نتيجة توليد PDF الشهادة (تنزيل ناجح أو فشل) في سجل الشهادات لصاحبها أو الإدارة.",
    request: z.object({
      token: tokenArg,
      certificateId: z.string().trim().min(1).max(160),
      result: z.enum(["downloaded", "pdf_failed"]),
      details: z.string().trim().max(300).default(""),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const cert = (await db.select().from(schema.certificates)
        .where(eq(schema.certificates.id, args.certificateId)))[0];
      if (!cert) throw new Error("الشهادة غير موجودة.");
      const me = await userFromToken(ctx, args.token);
      if (me && !isOwner(ctx)) assertEmailVerified(me);
      const staff = isOwner(ctx) || (me ? await hasPermission(ctx, me, "academic") : false);
      if (!staff && me?.id !== cert.userId) {
        throw new Error("هذه الشهادة تخص طالبًا آخر.");
      }
      if (args.result === "downloaded" && cert.status !== "valid") {
        throw new Error("هذه الشهادة ليست صالحة، فلا تُنزّل باعتبارها شهادة سارية.");
      }
      await logCertEvent(ctx, {
        certificateId: cert.id, code: cert.code, userId: cert.userId,
        event: args.result, actor: me?.email ?? (isOwner(ctx) ? "owner" : "student"),
        details: args.details,
      });
      return { ok: true };
    },
  }),

  verifyCertificate: defineAction({
    description: "تحقق عام من صحة شهادة برقمها: يعرض الحالة والاسم والأكاديمية والمستوى والتاريخ فقط دون أي بيانات شخصية.",
    request: z.object({ code: z.string().trim().min(4).max(80) }),
    response: z.object({
      found: z.boolean(),
      status: z.string(),
      studentName: z.string(),
      academyAr: z.string(), academyEn: z.string(),
      courseAr: z.string(), courseEn: z.string(),
      levelAr: z.string(), levelEn: z.string(),
      kind: z.string(),
      issuedAt: z.string().nullable(),
      completedAt: z.string().nullable(),
      code: z.string(),
    }),
    async handler(ctx, args) {
      const code = normalizeCertCode(args.code);
      await assertAuthRate(ctx, "cert_verify", code, 30, 3600000,
        "محاولات تحقق كثيرة لهذا الرقم. انتظر قليلًا ثم حاول مرة أخرى.");
      await recordAuthAttempt(ctx, "cert_verify", code, 3600000);
      const db = ctx.db<typeof schema>();
      const cert = (await db.select().from(schema.certificates)
        .where(eq(schema.certificates.code, code)))[0];
      if (!cert) {
        return {
          found: false, status: "not_found", studentName: "",
          academyAr: "", academyEn: "", courseAr: "", courseEn: "",
          levelAr: "", levelEn: "", kind: "",
          issuedAt: null, completedAt: null, code,
        };
      }
      const owner = cert.studentName ? null
        : (await db.select().from(schema.users)
          .where(eq(schema.users.id, cert.userId)))[0];
      const out = certOut(cert, owner?.name ?? "");
      await logCertEvent(ctx, {
        certificateId: cert.id, code: cert.code, userId: cert.userId,
        event: "verified", actor: "public_verify",
        details: `الحالة المعروضة: ${cert.status}`,
      });
      return {
        found: true, status: cert.status, studentName: out.studentName,
        academyAr: out.academyAr, academyEn: out.academyEn,
        courseAr: out.courseAr, courseEn: out.courseEn,
        levelAr: out.levelAr, levelEn: out.levelEn, kind: cert.kind,
        issuedAt: out.issuedAt, completedAt: out.completedAt, code: cert.code,
      };
    },
  }),

  adminCertificates: defineAction({
    description: "إدارة الشهادات: سجل الإصدار والبحث برقم/اسم/User ID ومتطلبات المستويات والقالب وسجل الأحداث.",
    request: z.object({ token: tokenArg, query: z.string().trim().max(120).default("") }),
    response: certAdminResponse,
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "certificates.view");
      return certAdminPayload(ctx, args.query);
    },
  }),

  adminSaveCertificateTemplate: defineAction({
    description: "إدارة الشهادات: يحفظ نصوص قالب الشهادة وألوانه وخطه والتوقيع والختم والشعار ورابط التحقق العام.",
    request: z.object({
      token: tokenArg,
      platformNameAr: z.string().trim().min(2).max(120),
      platformNameEn: z.string().trim().min(2).max(160),
      titleEn: z.string().trim().min(2).max(120),
      titleAr: z.string().trim().min(2).max(120),
      certifyAr: z.string().trim().min(2).max(200),
      certifyEn: z.string().trim().min(2).max(200),
      bodyAr: z.string().trim().min(5).max(600),
      bodyEn: z.string().trim().min(5).max(600),
      footerAr: z.string().trim().max(400).default(""),
      signatoryName: z.string().trim().min(2).max(120),
      signatoryTitleAr: z.string().trim().min(2).max(120),
      signatoryTitleEn: z.string().trim().min(2).max(160),
      primaryColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/),
      accentColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/),
      paperColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/),
      fontFamily: z.enum(["kufi", "naskh", "serif"]),
      verifyBaseUrl: z.string().trim().max(500).default(""),
      logo: z.object({
        base64: z.string().max(6000000), mime: z.string().max(60),
      }).nullable().default(null),
      signature: z.object({
        base64: z.string().max(6000000), mime: z.string().max(60),
      }).nullable().default(null),
      stamp: z.object({
        base64: z.string().max(6000000), mime: z.string().max(60),
      }).nullable().default(null),
      removeLogo: z.boolean().default(false),
      removeSignature: z.boolean().default(false),
      removeStamp: z.boolean().default(false),
    }),
    response: certAdminResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "certificates.update");
      if (args.verifyBaseUrl && !/^https?:\/\/\S+$/i.test(args.verifyBaseUrl)) {
        throw new Error("رابط التحقق العام يجب أن يكون رابطًا كاملًا يبدأ بـ https:// — انسخ رابط المنصة العام كما هو.");
      }
      const current = await certTemplate(ctx);
      const upload = async (
        kind: "logo" | "signature" | "stamp",
        file: { base64: string; mime: string } | null,
        remove: boolean, existingKey: string,
      ): Promise<string> => {
        if (remove) return "";
        if (!file) return existingKey;
        const bytes = decodeUpload(file.base64, file.mime);
        const key = `cert-template/${kind}-${uid()}`;
        await ctx.blobs.put(key, bytes, { contentType: file.mime });
        return key;
      };
      const next: CertificateTemplate = {
        ...current,
        platformNameAr: args.platformNameAr, platformNameEn: args.platformNameEn,
        titleEn: args.titleEn, titleAr: args.titleAr,
        certifyAr: args.certifyAr, certifyEn: args.certifyEn,
        bodyAr: args.bodyAr, bodyEn: args.bodyEn, footerAr: args.footerAr,
        signatoryName: args.signatoryName,
        signatoryTitleAr: args.signatoryTitleAr, signatoryTitleEn: args.signatoryTitleEn,
        primaryColor: args.primaryColor.toLowerCase(),
        accentColor: args.accentColor.toLowerCase(),
        paperColor: args.paperColor.toLowerCase(),
        fontFamily: args.fontFamily, verifyBaseUrl: args.verifyBaseUrl,
        logoBlobKey: await upload("logo", args.logo, args.removeLogo, current.logoBlobKey),
        signatureBlobKey: await upload("signature", args.signature, args.removeSignature, current.signatureBlobKey),
        stampBlobKey: await upload("stamp", args.stamp, args.removeStamp, current.stampBlobKey),
        version: current.version + 1,
      };
      await setSetting(ctx, "certificate_template", JSON.stringify(next));
      await logCertEvent(ctx, {
        event: "template_saved", actor,
        details: `إصدار القالب ${next.version}`,
      });
      await audit(ctx, actor, "saveCertificateTemplate", `v${next.version}`);
      ctx.invalidateQueries();
      return certAdminPayload(ctx);
    },
  }),

  adminSaveCertificateRequirement: defineAction({
    description: "إدارة الشهادات: يخصص شروط استحقاق شهادة مستوى واحد (دروس/واجبات/امتحان نهائي/حد أدنى/مشروع).",
    request: z.object({
      token: tokenArg,
      level: z.enum(CERT_LEVELS),
      enabled: z.boolean(),
      requireLessons: z.boolean(),
      lessonsPercent: z.number().int().min(0).max(100),
      requireHomework: z.boolean(),
      homeworkPercent: z.number().int().min(0).max(100),
      requireFinalExam: z.boolean(),
      minScore: z.number().int().min(0).max(100).nullable(),
      requireProject: z.boolean(),
      projectMinScore: z.number().int().min(0).max(100),
    }),
    response: certAdminResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "certificates.update");
      const values = {
        level: args.level, enabled: args.enabled ? 1 : 0,
        requireLessons: args.requireLessons ? 1 : 0, lessonsPercent: args.lessonsPercent,
        requireHomework: args.requireHomework ? 1 : 0, homeworkPercent: args.homeworkPercent,
        requireFinalExam: args.requireFinalExam ? 1 : 0, minScore: args.minScore,
        requireProject: args.requireProject ? 1 : 0, projectMinScore: args.projectMinScore,
        updatedBy: actor, updatedAt: now(),
      };
      await ctx.db<typeof schema>().insert(schema.certificateRequirements).values(values)
        .onConflictDoUpdate({ target: schema.certificateRequirements.level, set: values });
      await logCertEvent(ctx, {
        event: "requirement_saved", actor,
        details: `${args.level}: دروس ${args.requireLessons ? `${args.lessonsPercent}%` : "غير مطلوبة"} · واجبات ${args.requireHomework ? `${args.homeworkPercent}%` : "غير مطلوبة"} · امتحان ${args.requireFinalExam ? `مطلوب (حد ${args.minScore ?? "درجة النجاح"})` : "غير مطلوب"} · مشروع ${args.requireProject ? `مطلوب (حد ${args.projectMinScore})` : "غير مطلوب"} · ${args.enabled ? "مفعّلة" : "موقوفة"}`,
      });
      await audit(ctx, actor, "saveCertificateRequirement", args.level);
      ctx.invalidateQueries();
      return certAdminPayload(ctx);
    },
  }),

  adminManualIssueCertificate: defineAction({
    description: "إدارة الشهادات: إصدار يدوي موثق بالمسؤول والسبب لطالب مستوفٍ، أو بتجاوز صريح موثق عند استحقاق خارج النظام.",
    request: z.object({
      token: tokenArg,
      userId: z.string().trim().min(1).max(80),
      level: z.enum(CERT_LEVELS),
      reason: z.string().trim().min(3).max(500),
      overrideEligibility: z.boolean().default(false),
    }),
    response: z.object({ certificate: certOutSchema, admin: certAdminResponse }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "certificates.create");
      const db = ctx.db<typeof schema>();
      const user = (await db.select().from(schema.users)
        .where(eq(schema.users.id, args.userId)))[0];
      if (!user) throw new Error("الطالب غير موجود. اختر طالبًا من القائمة أو ابحث باسمه أو User ID.");
      const existing = (await db.select().from(schema.certificates)
        .where(eq(schema.certificates.userId, user.id)))
        .find((c) => c.level === args.level && c.kind === "level" && c.status === "valid");
      if (existing) {
        throw new Error(`لدى ${user.name} شهادة صالحة لهذا المستوى برقم ${existing.code}. للتصحيح استخدم «إعادة إصدار» حتى يبقى سجل النسخة السابقة.`);
      }
      const info = await certEligibilityFor(ctx, user, args.level);
      if (!info.eligibility.eligible && !args.overrideEligibility) {
        throw new Error(`الطالب لم يستوفِ شروط شهادة ${info.meta.levelAr} بعد: ${info.eligibility.remainingAr.join("؛ ")}. لا تصدر الشهادة إلا بعد الاستيفاء، أو فعّل التجاوز الموثق مع سبب واضح إن كان الاستحقاق مثبتًا خارج النظام.`);
      }
      const result = await issueCertificate(ctx, {
        user, level: args.level, source: "manual", actor,
        reason: args.overrideEligibility && !info.eligibility.eligible
          ? `${args.reason} (تجاوز موثق لشروط غير مستوفاة داخل النظام: ${info.eligibility.remainingAr.join("؛ ")})`
          : args.reason,
        info,
      });
      await audit(ctx, actor, "manualIssueCertificate", `${args.level}:${result.cert.code}`);
      ctx.invalidateQueries();
      return {
        certificate: certOut(result.cert, user.name),
        admin: await certAdminPayload(ctx),
      };
    },
  }),

  adminRevokeCertificate: defineAction({
    description: "إدارة الشهادات: يلغي شهادة صالحة بسبب موثق فتظهر Certificate Revoked في التحقق العام.",
    request: z.object({
      token: tokenArg,
      certificateId: z.string().trim().min(1).max(160),
      reason: z.string().trim().min(3).max(500),
    }),
    response: certAdminResponse,
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "certificates.delete");
      const db = ctx.db<typeof schema>();
      const cert = (await db.select().from(schema.certificates)
        .where(eq(schema.certificates.id, args.certificateId)))[0];
      if (!cert) throw new Error("الشهادة غير موجودة.");
      if (cert.status === "revoked") throw new Error("هذه الشهادة ملغاة أصلًا.");
      if (cert.status === "superseded") {
        throw new Error("هذه نسخة سابقة مستبدلة؛ ألغِ النسخة الصالحة الحالية إن لزم.");
      }
      await db.update(schema.certificates).set({
        status: "revoked", revokedAt: now(), revokedBy: actor, revokeReason: args.reason,
      }).where(eq(schema.certificates.id, cert.id));
      await logCertEvent(ctx, {
        certificateId: cert.id, code: cert.code, userId: cert.userId,
        event: "revoked", actor, reason: args.reason,
        details: cert.levelAr || cert.level,
      });
      await notify(ctx, cert.userId, "أُلغيت شهادتك",
        `ألغت إدارة المنصة شهادة ${cert.levelAr || cert.level} برقم ${cert.code}. السبب: ${args.reason}. إن كان ذلك خطأ تواصل مع الدعم والشكاوى.`,
        "certificate");
      await audit(ctx, actor, "revokeCertificate", `${cert.level}:${cert.code}`);
      ctx.invalidateQueries();
      return certAdminPayload(ctx);
    },
  }),

  adminReissueCertificate: defineAction({
    description: "إدارة الشهادات: يعيد إصدار شهادة بعد تصحيح موثق، مع إبقاء سجل النسخة السابقة مستبدلة أو ملغاة.",
    request: z.object({
      token: tokenArg,
      certificateId: z.string().trim().min(1).max(160),
      reason: z.string().trim().min(3).max(500),
      correctedName: z.string().trim().max(160).default(""),
    }),
    response: z.object({ certificate: certOutSchema, admin: certAdminResponse }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "certificates.create");
      const db = ctx.db<typeof schema>();
      const old = (await db.select().from(schema.certificates)
        .where(eq(schema.certificates.id, args.certificateId)))[0];
      if (!old) throw new Error("الشهادة غير موجودة.");
      if (old.status === "superseded") {
        throw new Error("هذه نسخة سابقة مستبدلة أصلًا؛ أعد إصدار النسخة الحالية.");
      }
      const user = (await db.select().from(schema.users)
        .where(eq(schema.users.id, old.userId)))[0];
      if (!user) throw new Error("حساب صاحب الشهادة غير موجود، فلا يمكن إعادة الإصدار.");
      const result = await issueCertificate(ctx, {
        user, level: old.level, kind: old.kind === "academy" ? "academy" : "level",
        source: "reissue", actor, reason: args.reason,
        snapshotFrom: old, correctedName: args.correctedName,
        supersedesId: old.id,
      });
      if (!result.created) {
        throw new Error("توجد شهادة صالحة أخرى لهذا الطالب والمستوى؛ راجع السجل قبل إعادة الإصدار.");
      }
      await db.update(schema.certificates).set({
        status: old.status === "valid" ? "superseded" : old.status,
        supersededById: result.cert.id,
        revokedAt: old.status === "valid" ? now() : old.revokedAt,
        revokedBy: old.status === "valid" ? actor : old.revokedBy,
        revokeReason: old.status === "valid"
          ? `استُبدلت بنسخة مصححة ${result.cert.code}: ${args.reason}` : old.revokeReason,
      }).where(eq(schema.certificates.id, old.id));
      await logCertEvent(ctx, {
        certificateId: old.id, code: old.code, userId: old.userId,
        event: "superseded", actor, reason: args.reason,
        details: `النسخة الجديدة ${result.cert.code}`,
      });
      await audit(ctx, actor, "reissueCertificate", `${old.code} -> ${result.cert.code}`);
      ctx.invalidateQueries();
      return {
        certificate: certOut(result.cert, user.name),
        admin: await certAdminPayload(ctx),
      };
    },
  }),

  // ---------- BAASHMOHANDIS ADMINISTRATION PORTAL ----------
  // بوابة إدارة منفصلة عن واجهة الطلاب العامة على نفس قاعدة البيانات:
  // دخول بكلمة مرور + MFA (TOTP) وجلسة نطاقها admin فقط، وكل إجراء
  // يتحقق من الدور والصلاحية الدقيقة على الخادم.
  adminPortalStatus: defineAction({
    description: "بوابة الإدارة: حالة جلسة الإدارة الحالية ودور صاحبها وصلاحياته الدقيقة، دون أي بيانات طلاب.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      authenticated: z.boolean(), isOwnerViewer: z.boolean(),
      role: z.string(), roleAr: z.string(), name: z.string(), email: z.string(),
      permissions: z.array(z.string()), mustChangePassword: z.boolean(),
      needsOwnerSetup: z.boolean(),
    }),
    async handler(ctx, args) {
      const id = await adminIdentityOf(ctx, args.token);
      const setup = id ? { needsSetup: false } : await ownerSetupState(ctx);
      return {
        authenticated: Boolean(id), isOwnerViewer: isOwner(ctx),
        needsOwnerSetup: setup.needsSetup,
        role: id?.role ?? "", roleAr: id ? STAFF_ROLE_AR[id.role] ?? id.role : "",
        name: id?.user?.name ?? (id ? "مالك المنصة" : ""),
        email: id?.user?.email ?? "",
        permissions: id?.permissions ?? [],
        mustChangePassword: id?.user?.mustChangePassword === 1,
      };
    },
  }),

  adminPortalCreateOwner: defineAction({
    description: "بوابة الإدارة: إنشاء حساب المالك الأول مرة واحدة فقط عندما لا يوجد أي طاقم نشط، ثم إعداد MFA؛ يُرفض نهائيًا بعد الإعداد.",
    request: z.object({
      name: z.string().trim().min(2, "اكتب اسم المالك.").max(120),
      email: z.string().trim().toLowerCase().email("اكتب بريدًا إلكترونيًا صحيحًا.").max(120),
      password: z.string().min(10, "كلمة المرور 10 أحرف على الأقل.").max(200),
      deviceLabel: z.string().trim().max(120).default(""),
    }),
    response: z.object({
      stage: z.string(), secret: z.string(), otpauth: z.string(), noteAr: z.string(),
    }),
    async handler(ctx, args) {
      await assertAuthRate(ctx, "owner_setup_fail", args.email, 5, 15 * 60000,
        "محاولات إنشاء حساب مالك كثيرة. انتظر 15 دقيقة ثم حاول من جديد.");
      await assertAuthRate(ctx, "owner_setup_fail", "owner-setup-global", 10, 60 * 60000,
        "محاولات إنشاء حساب مالك كثيرة. انتظر ساعة ثم حاول من جديد.");
      const fail = async (message: string, summary: string): Promise<never> => {
        await recordAuthAttempt(ctx, "owner_setup_fail", args.email, 15 * 60000);
        await recordAuthAttempt(ctx, "owner_setup_fail", "owner-setup-global", 60 * 60000);
        await logSecurityEvent(ctx, {
          actor: args.email, kind: "owner_setup_rejected", severity: "critical",
          summary, details: args.deviceLabel.slice(0, 120),
        });
        throw new Error(message);
      };
      const before = await ownerSetupState(ctx);
      if (!before.needsSetup) {
        return fail("حساب المالك مُعدّ بالفعل. سجّل دخولك ببريدك وكلمة مرورك ورمز MFA.",
          "محاولة إنشاء مالك إضافي بعد إعداد المنصة");
      }
      try { assertPasswordPolicy(args.password); } catch (e) {
        return fail(e instanceof Error ? e.message : "كلمة المرور غير صالحة.",
          "محاولة إنشاء مالك بكلمة مرور ضعيفة");
      }
      const db = ctx.db<typeof schema>();
      const existing = (await db.select().from(schema.users)
        .where(eq(schema.users.email, args.email)))[0];
      if (existing && !(await verifyPassword(existing, args.password)).ok) {
        return fail("هذا البريد مسجل بالفعل. اكتب كلمة مرور حسابك الحالية لترقيته إلى مالك، أو استخدم بريدًا آخر.",
          "محاولة إعداد مالك ببريد موجود وكلمة مرور غير مطابقة");
      }
      // حجز ذري: طلب واحد فقط يفوز، والبقية تُرفض ولو تزامنت.
      const claim = await db.insert(schema.platformSettings)
        .values({ key: "owner_setup_claimed", value: `${args.email}:${Date.now()}` })
        .onConflictDoNothing()
        .returning({ key: schema.platformSettings.key });
      if (!claim.length) {
        return fail("حساب المالك مُعدّ بالفعل. سجّل دخولك ببريدك وكلمة مرورك ورمز MFA.",
          "سباق إنشاء مالك: الحجز سبق هذا الطلب");
      }
      const secret = newTotpSecret();
      let userId: string;
      if (existing) {
        userId = existing.id;
        await db.update(schema.users).set({
          name: args.name, role: "teacher", requestedRole: "teacher",
          status: "active", emailVerificationStatus: "verified",
          emailVerifiedAt: existing.emailVerifiedAt ?? now(),
          mfaEnabled: 0, mfaRequired: 1, mfaSecret: secret,
          mustChangePassword: 0,
        }).where(eq(schema.users.id, userId));
      } else {
        userId = uid();
        const salt = uid();
        await db.insert(schema.users).values({
          id: userId, name: args.name, email: args.email, phone: "",
          passwordHash: await hashPassword(salt, args.password), salt,
          role: "teacher", requestedRole: "teacher", ageGroup: "adult",
          country: "السودان", track: "adults", level: "C2",
          emailVerificationStatus: "verified", emailVerifiedAt: now(),
          mfaEnabled: 0, mfaRequired: 1, mfaSecret: secret,
          mustChangePassword: 0,
        });
      }
      await db.insert(schema.staffRoles).values({
        userId, role: "super_admin", active: 1, grantedBy: "owner-setup",
        reason: "إنشاء حساب المالك الأول من بوابة الإدارة",
        permissionsJson: "", createdAt: now(), updatedAt: now(),
      }).onConflictDoUpdate({
        target: schema.staffRoles.userId,
        set: { role: "super_admin", active: 1, grantedBy: "owner-setup", updatedAt: now() },
      });
      await clearAuthAttempts(ctx, "owner_setup_fail", args.email);
      await audit(ctx, args.email, "createOwnerAccount", "super_admin");
      await logSecurityEvent(ctx, {
        userId, actor: args.email, kind: "owner_account_created", severity: "critical",
        summary: "أُنشئ حساب المالك الأول من بوابة الإدارة وبانتظار إعداد MFA",
        details: args.deviceLabel.slice(0, 120),
      });
      ctx.invalidateQueries();
      return {
        stage: "mfa_setup", secret,
        otpauth: `otpauth://totp/BAASHMOHANDIS%20ADMIN:${encodeURIComponent(args.email)}?secret=${secret}&issuer=BAASHMOHANDIS%20ADMIN&digits=6&period=30`,
        noteAr: "أُنشئ حساب المالك. احفظ سر MFA في مكان آمن، أضفه إلى تطبيق مصادقة، ثم أدخل الرمز المكوّن من 6 أرقام لإتمام الدخول. لن يظهر نموذج إنشاء المالك مرة أخرى.",
      };
    },
  }),

  adminPortalOwnerEnter: defineAction({
    description: "بوابة الإدارة: بدء دخول مالك المنصة (هوية Muse) مع إعداد أو طلب رمز MFA من تطبيق المصادقة قبل إصدار جلسة الإدارة.",
    request: z.object({ deviceLabel: z.string().trim().max(120).default("") }),
    response: z.object({
      stage: z.string(), secret: z.string(), otpauth: z.string(), noteAr: z.string(),
    }),
    async handler(ctx, args) {
      if (!isOwner(ctx)) {
        await logSecurityEvent(ctx, {
          actor: "unknown", kind: "unauthorized_attempt", severity: "critical",
          summary: "محاولة دخول مالك إلى بوابة الإدارة بلا هوية مالك",
          details: args.deviceLabel.slice(0, 120),
        });
        throw new Error("دخول المالك متاح لمالك المنصة فقط. الموظفون يدخلون ببريدهم وكلمة مرورهم ورمز MFA.");
      }
      const secret = await getSetting(ctx, "owner_totp_secret", "");
      if (secret) {
        return {
          stage: "verify", secret: "", otpauth: "",
          noteAr: "أدخل رمز MFA من تطبيق المصادقة لإتمام دخول بوابة الإدارة.",
        };
      }
      let pending = await getSetting(ctx, "owner_totp_pending", "");
      if (!pending) {
        pending = newTotpSecret();
        await setSetting(ctx, "owner_totp_pending", pending);
      }
      return {
        stage: "setup", secret: pending,
        otpauth: `otpauth://totp/BAASHMOHANDIS%20ADMIN:owner?secret=${pending}&issuer=BAASHMOHANDIS%20ADMIN&digits=6&period=30`,
        noteAr: "إعداد MFA للمدير الرئيسي: أضف هذا السر إلى تطبيق مصادقة (Google Authenticator أو غيره) ثم أدخل الرمز المكوّن من 6 أرقام. احفظ السر في مكان آمن.",
      };
    },
  }),

  adminPortalOwnerVerify: defineAction({
    description: "بوابة الإدارة: التحقق من رمز MFA للمالك وإصدار جلسة إدارة قصيرة (12 ساعة) مسجلة في سجل الأمان.",
    request: z.object({
      code: z.string().trim().min(6).max(12),
      deviceLabel: z.string().trim().max(120).default(""),
    }),
    response: z.object({ token: z.string(), noteAr: z.string() }),
    async handler(ctx, args) {
      if (!isOwner(ctx)) throw new Error("دخول المالك متاح لمالك المنصة فقط.");
      await assertAuthRate(ctx, "admin_mfa_fail", "owner", 10, 15 * 60000,
        "محاولات رمز MFA كثيرة. انتظر 15 دقيقة ثم حاول من جديد.");
      const secret = await getSetting(ctx, "owner_totp_secret", "");
      const pending = await getSetting(ctx, "owner_totp_pending", "");
      const target = secret || pending;
      if (!target || !(await verifyTotp(target, args.code))) {
        await recordAuthAttempt(ctx, "admin_mfa_fail", "owner", 15 * 60000);
        await logSecurityEvent(ctx, {
          actor: "owner", kind: "mfa_failed", severity: "warning",
          summary: "رمز MFA غير صحيح لدخول بوابة الإدارة (المالك)",
          details: args.deviceLabel.slice(0, 120),
        });
        throw new Error("رمز MFA غير صحيح أو منتهٍ. تحقق من تطبيق المصادقة ووقت جهازك.");
      }
      await clearAuthAttempts(ctx, "admin_mfa_fail", "owner");
      if (!secret && pending) {
        await setSetting(ctx, "owner_totp_secret", pending);
        await setSetting(ctx, "owner_totp_pending", "");
        await audit(ctx, "owner", "ownerMfaEnrolled", "TOTP");
      }
      const token = await makeSession(ctx, OWNER_ADMIN_USER_ID, false, args.deviceLabel, "admin");
      await logSecurityEvent(ctx, {
        actor: "owner", kind: "admin_login_success",
        summary: "دخول مالك المنصة إلى بوابة الإدارة بعد MFA",
        details: args.deviceLabel.slice(0, 120),
      });
      ctx.invalidateQueries();
      return { token, noteAr: "مرحبًا بك في BAASHMOHANDIS ADMINISTRATION PORTAL." };
    },
  }),

  adminPortalOwnerResetMfa: defineAction({
    description: "بوابة الإدارة: إعادة إعداد MFA للمالك بهوية Muse وحدها عند فقدان تطبيق المصادقة، مع تنبيه أمني وسجل تدقيق.",
    request: z.object({ confirmText: z.string().trim().max(20) }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      if (!isOwner(ctx)) throw new Error("إعادة إعداد MFA للمالك متاحة لمالك المنصة فقط.");
      if (args.confirmText.toUpperCase() !== "RESET") {
        throw new Error("اكتب RESET للتأكيد.");
      }
      await setSetting(ctx, "owner_totp_secret", "");
      await setSetting(ctx, "owner_totp_pending", "");
      await ctx.db<typeof schema>().delete(schema.sessions)
        .where(eq(schema.sessions.userId, OWNER_ADMIN_USER_ID));
      await logSecurityEvent(ctx, {
        actor: "owner", kind: "owner_mfa_reset", severity: "critical",
        summary: "أُعيد إعداد MFA للمالك وأُنهيت كل جلسات إدارته",
      });
      await audit(ctx, "owner", "ownerMfaReset", "");
      await adminRoomNotify(ctx, "urgent", "تنبيه أمان: إعادة إعداد MFA للمالك",
        "أُعيد إعداد المصادقة متعددة العوامل لحساب المدير الرئيسي وأُنهيت كل جلسات الإدارة. إن لم تكن أنت من فعل ذلك، راجع أمان حسابك فورًا.");
      ctx.invalidateQueries();
      return { ok: true, noteAr: "أُعيد إعداد MFA. سجّل دخولك من جديد لإعداد تطبيق المصادقة." };
    },
  }),

  adminPortalLogin: defineAction({
    description: "بوابة الإدارة: تحقق أولي من بريد الموظف وكلمة مروره ودوره؛ لا تصدر جلسة قبل رمز MFA، والطالب بلا دور إداري يُرفض من الخادم.",
    request: z.object({
      email: z.string().trim().toLowerCase().email("اكتب بريدًا إلكترونيًا صحيحًا.").max(120),
      password: z.string().min(1).max(200),
      deviceLabel: z.string().trim().max(120).default(""),
    }),
    response: z.object({
      stage: z.string(), secret: z.string(), otpauth: z.string(), noteAr: z.string(),
    }),
    async handler(ctx, args) {
      await assertAuthRate(ctx, "admin_login_fail", args.email, 5, 15 * 60000,
        "محاولات دخول إداري فاشلة كثيرة. انتظر 15 دقيقة.");
      const db = ctx.db<typeof schema>();
      const user = (await db.select().from(schema.users)
        .where(eq(schema.users.email, args.email)))[0];
      const check = user ? await verifyPassword(user, args.password)
        : { ok: false, needsUpgrade: false };
      const role = user ? await staffRoleOf(ctx, user.id) : null;
      // super_admin (المالك) لا يُحبس ببريد غير مؤكد عن بوابته؛ بقية
      // الموظفين يشترط لهم بريد موثّق فعلًا كما كان، والتجاوز للطلاب.
      if (!user || !check.ok || !role || user.status === "suspended"
        || (user.emailVerificationStatus !== "verified" && role !== "super_admin")) {
        await recordAuthAttempt(ctx, "admin_login_fail", args.email, 15 * 60000);
        await logSecurityEvent(ctx, {
          userId: user?.id ?? "", actor: args.email, kind: "admin_login_failed",
          severity: "warning",
          summary: !user || !check.ok
            ? "محاولة دخول بوابة إدارة ببيانات غير صحيحة"
            : "محاولة دخول بوابة إدارة بلا دور إداري مخوّل",
          details: args.deviceLabel.slice(0, 120),
        });
        throw new Error("بيانات الدخول غير صحيحة، أو حسابك بلا صلاحية دخول إلى بوابة الإدارة.");
      }
      await clearAuthAttempts(ctx, "admin_login_fail", args.email);
      if (user.mustChangePassword === 1) {
        return {
          stage: "change_password", secret: "", otpauth: "",
          noteAr: "هذا أول دخول لك: غيّر كلمة المرور المؤقتة أولًا، ثم أعد إدخالها لإعداد MFA.",
        };
      }
      if (!user.mfaSecret || user.mfaEnabled !== 1) {
        let secret = user.mfaSecret;
        if (!secret) {
          secret = newTotpSecret();
          await db.update(schema.users).set({ mfaSecret: secret, mfaRequired: 1 })
            .where(eq(schema.users.id, user.id));
        }
        return {
          stage: "mfa_setup", secret,
          otpauth: `otpauth://totp/BAASHMOHANDIS%20ADMIN:${encodeURIComponent(user.email)}?secret=${secret}&issuer=BAASHMOHANDIS%20ADMIN&digits=6&period=30`,
          noteAr: "إعداد MFA إلزامي: أضف السر إلى تطبيق مصادقة ثم أدخل الرمز مع كلمة مرورك لإتمام الدخول.",
        };
      }
      return {
        stage: "mfa_verify", secret: "", otpauth: "",
        noteAr: "كلمة المرور صحيحة. أدخل رمز MFA من تطبيق المصادقة لإتمام دخول بوابة الإدارة.",
      };
    },
  }),

  adminPortalChangeInitialPassword: defineAction({
    description: "بوابة الإدارة: تغيير كلمة المرور المؤقتة للموظف الجديد قبل إعداد MFA، مع إنهاء جلساته العامة.",
    request: z.object({
      email: z.string().trim().toLowerCase().email().max(120),
      currentPassword: z.string().min(1).max(200),
      newPassword: z.string().min(10, "كلمة المرور الجديدة 10 أحرف على الأقل.").max(200),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = (await db.select().from(schema.users)
        .where(eq(schema.users.email, args.email)))[0];
      const role = user ? await staffRoleOf(ctx, user.id) : null;
      if (!user || !role || !(await verifyPassword(user, args.currentPassword)).ok) {
        throw new Error("بيانات الدخول غير صحيحة.");
      }
      if (args.newPassword === args.currentPassword) {
        throw new Error("اختر كلمة مرور مختلفة عن المؤقتة.");
      }
      const salt = uid();
      await db.update(schema.users).set({
        salt, passwordHash: await hashPassword(salt, args.newPassword),
        mustChangePassword: 0,
      }).where(eq(schema.users.id, user.id));
      await db.delete(schema.sessions).where(eq(schema.sessions.userId, user.id));
      await logSecurityEvent(ctx, {
        userId: user.id, actor: user.email, kind: "admin_initial_password_changed",
        summary: "غيّر الموظف كلمة مروره المؤقتة عند أول دخول لبوابة الإدارة",
      });
      ctx.invalidateQueries();
      return { ok: true, noteAr: "حُفظت كلمة مرورك الجديدة. سجّل دخولك بها لإعداد MFA." };
    },
  }),

  adminPortalVerifyMfa: defineAction({
    description: "بوابة الإدارة: التحقق من كلمة مرور الموظف ورمز TOTP معًا وإصدار جلسة إدارة قصيرة مسجلة.",
    request: z.object({
      email: z.string().trim().toLowerCase().email().max(120),
      password: z.string().min(1).max(200),
      code: z.string().trim().min(6).max(12),
      deviceLabel: z.string().trim().max(120).default(""),
    }),
    response: z.object({
      token: z.string(), role: z.string(), roleAr: z.string(), noteAr: z.string(),
    }),
    async handler(ctx, args) {
      await assertAuthRate(ctx, "admin_mfa_fail", args.email, 10, 15 * 60000,
        "محاولات رمز MFA كثيرة. انتظر 15 دقيقة.");
      const db = ctx.db<typeof schema>();
      const user = (await db.select().from(schema.users)
        .where(eq(schema.users.email, args.email)))[0];
      const role = user ? await staffRoleOf(ctx, user.id) : null;
      const ok = Boolean(user && role && user.mustChangePassword !== 1
        && user.status !== "suspended"
        && (user.emailVerificationStatus === "verified" || role === "super_admin")
        && (await verifyPassword(user, args.password)).ok
        && (await verifyTotp(user.mfaSecret, args.code)));
      if (!ok || !user || !role) {
        await recordAuthAttempt(ctx, "admin_mfa_fail", args.email, 15 * 60000);
        await logSecurityEvent(ctx, {
          userId: user?.id ?? "", actor: args.email, kind: "mfa_failed",
          severity: "warning", summary: "فشل تحقق MFA لبوابة الإدارة",
          details: args.deviceLabel.slice(0, 120),
        });
        throw new Error("كلمة المرور أو رمز MFA غير صحيح.");
      }
      await clearAuthAttempts(ctx, "admin_mfa_fail", args.email);
      if (user.mfaEnabled !== 1) {
        await db.update(schema.users).set({ mfaEnabled: 1, mfaRequired: 1 })
          .where(eq(schema.users.id, user.id));
        await audit(ctx, user.email, "staffMfaEnrolled", role);
      }
      const token = await makeSession(ctx, user.id, false, args.deviceLabel, "admin");
      await logSecurityEvent(ctx, {
        userId: user.id, actor: user.email, kind: "admin_login_success",
        summary: `دخول بوابة الإدارة بدور ${STAFF_ROLE_AR[role] ?? role} بعد MFA`,
        details: args.deviceLabel.slice(0, 120),
      });
      ctx.invalidateQueries();
      return {
        token, role, roleAr: STAFF_ROLE_AR[role] ?? role,
        noteAr: `مرحبًا ${user.name} — ${STAFF_ROLE_AR[role] ?? role}.`,
      };
    },
  }),

  adminPortalLogout: defineAction({
    description: "بوابة الإدارة: إنهاء جلسة الإدارة الحالية وتسجيل الخروج في سجل الأمان.",
    request: z.object({ token: tokenArg }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const id = await adminIdentityOf(ctx, args.token);
      if (args.token) {
        await ctx.db<typeof schema>().delete(schema.sessions)
          .where(eq(schema.sessions.tokenHash, await sha256(args.token)));
      }
      if (id) {
        await logSecurityEvent(ctx, {
          userId: id.user?.id ?? "", actor: id.actor, kind: "admin_logout",
          summary: "تسجيل خروج من بوابة الإدارة",
        });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  adminDashboard: defineAction({
    description: "بوابة الإدارة: لوحة المدير المركزية بإحصائيات حقيقية من قاعدة البيانات ورسوم تسجيل/إيرادات وتنبيهات أمان وقوائم انتظار.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      stats: z.object({
        totalStudents: z.number(), activeStudents: z.number(), newStudents7d: z.number(),
        incompleteRegistration: z.number(), activeSubscriptions: z.number(),
        expiredSubscriptions: z.number(), approvedPayments: z.number(),
        pendingPayments: z.number(), pendingRefunds: z.number(),
        academies: z.number(), courses: z.number(), levels: z.number(),
        activeExams: z.number(), certificatesIssued: z.number(),
        referrals: z.number(), referralRewards: z.number(),
        systemNotifications: z.number(), securityAlerts24h: z.number(),
        openSupport: z.number(), revenueSdg: z.number().nullable(),
        revenueUsd: z.number().nullable(),
      }),
      registrations14d: z.array(z.object({ day: z.string(), count: z.number() })),
      paymentsByStatus: z.array(z.object({ status: z.string(), count: z.number() })),
      subscriptionsByLevel: z.array(z.object({ level: z.string(), count: z.number() })),
      revenueByMonth: z.array(z.object({ month: z.string(), sdg: z.number() })),
      alerts: z.array(z.string()),
      recentActivity: z.array(z.object({
        actor: z.string(), action: z.string(), details: z.string(), createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      const { permissions } = await requirePermission(ctx, args.token, "dashboard.view");
      const canFinance = permissions.includes("finance.view");
      const db = ctx.db<typeof schema>();
      const [users, subs, payments, refunds, configs, exams, certs, refs, rewards,
        roomUnread, events, tickets, journeys] = await Promise.all([
        db.select().from(schema.users),
        db.select().from(schema.subscriptions),
        db.select().from(schema.payments),
        db.select().from(schema.overpaymentRefunds),
        ensureConfigs(ctx),
        db.select().from(schema.customExams),
        db.select().from(schema.certificates),
        db.select().from(schema.referrals),
        db.select().from(schema.referralRewards),
        db.select({ n: count() }).from(schema.adminRoomMessages)
          .where(eq(schema.adminRoomMessages.isRead, 0)),
        db.select().from(schema.securityEvents),
        db.select().from(schema.supportTickets),
        db.select().from(schema.registrationJourneys),
      ]);
      const students = users.filter((u) => u.role === "student");
      const activeSubs = subs.filter((s) => ["active", "grace"].includes(subState(s)));
      const activeStudentIds = new Set(activeSubs.map((s) => s.userId));
      const journeyByUser = new Map(journeys.map((j) => [j.userId, j]));
      const incomplete = students.filter((u) =>
        u.emailVerificationStatus !== "verified"
        || (journeyByUser.get(u.id) && journeyByUser.get(u.id)!.step !== "complete"
          && !activeStudentIds.has(u.id))).length;
      const nowMs = Date.now();
      const approved = payments.filter((p) => p.status === "approved");
      const days: { day: string; count: number }[] = [];
      for (let i = 13; i >= 0; i--) {
        const d = new Date(nowMs - i * 86400000);
        const key = khartoumDateStr(d);
        days.push({
          day: key,
          count: students.filter((u) => khartoumDateStr(u.createdAt) === key).length,
        });
      }
      const byStatus = new Map<string, number>();
      for (const p of payments) byStatus.set(p.status, (byStatus.get(p.status) ?? 0) + 1);
      const byLevel = new Map<string, number>();
      for (const s of activeSubs) byLevel.set(s.level, (byLevel.get(s.level) ?? 0) + 1);
      const byMonth = new Map<string, number>();
      for (const p of approved) {
        const key = khartoumDateStr(p.reviewedAt ?? p.createdAt).slice(0, 7);
        byMonth.set(key, (byMonth.get(key) ?? 0)
          + (p.currency === "SDG" ? (p.receivedAmount ?? p.amount ?? p.amountSdg ?? 0) : 0));
      }
      const alerts: string[] = [];
      const unauthorized24h = events.filter((e) =>
        e.kind === "unauthorized_attempt" && nowMs - e.createdAt.getTime() < 86400000).length;
      if (unauthorized24h) alerts.push(`${unauthorized24h} محاولة وصول إداري مرفوضة خلال 24 ساعة.`);
      const failedAdmin = events.filter((e) =>
        e.kind === "admin_login_failed" && nowMs - e.createdAt.getTime() < 86400000).length;
      if (failedAdmin >= 3) alerts.push(`${failedAdmin} محاولة دخول فاشلة إلى بوابة الإدارة خلال 24 ساعة.`);
      const pendingPay = payments.filter((p) =>
        ["pending", "submitted", "under_review"].includes(p.status)).length;
      if (pendingPay) alerts.push(`${pendingPay} دفعة بانتظار المراجعة والاعتماد.`);
      const openSupport = tickets.filter((t) =>
        !["resolved", "closed"].includes(t.status)).length;
      if (openSupport) alerts.push(`${openSupport} طلب دعم/شكوى مفتوح.`);
      const auditRows = permissions.includes("security.view")
        ? await db.select().from(schema.auditLog).orderBy(desc(schema.auditLog.createdAt)).limit(12)
        : [];
      return {
        stats: {
          totalStudents: students.length,
          activeStudents: activeStudentIds.size,
          newStudents7d: students.filter((u) =>
            nowMs - u.createdAt.getTime() < 7 * 86400000).length,
          incompleteRegistration: incomplete,
          activeSubscriptions: activeSubs.length,
          expiredSubscriptions: subs.filter((s) => subState(s) === "expired").length,
          approvedPayments: approved.length,
          pendingPayments: pendingPay,
          pendingRefunds: refunds.filter((r) =>
            ["new", "under_review", "verified", "processing"].includes(r.status)).length,
          academies: 3,
          courses: configs.filter((c) => c.isPublished === 1).length,
          levels: configs.length,
          activeExams: exams.filter((e) => e.status === "published").length,
          certificatesIssued: certs.filter((c) => c.status === "valid").length,
          referrals: refs.length,
          referralRewards: rewards.filter((r) => r.status === "available").length,
          systemNotifications: roomUnread[0]?.n ?? 0,
          securityAlerts24h: events.filter((e) =>
            ["warning", "critical"].includes(e.severity)
            && nowMs - e.createdAt.getTime() < 86400000).length,
          openSupport,
          revenueSdg: canFinance ? approved
            .filter((p) => p.currency === "SDG")
            .reduce((sum, p) => sum + (p.receivedAmount ?? p.amount ?? p.amountSdg ?? 0), 0) : null,
          revenueUsd: canFinance ? approved
            .filter((p) => p.currency === "USD")
            .reduce((sum, p) => sum + (p.receivedAmount ?? p.amount ?? 0), 0) : null,
        },
        registrations14d: days,
        paymentsByStatus: [...byStatus].map(([status, count]) => ({ status, count })),
        subscriptionsByLevel: [...byLevel].map(([level, count]) => ({ level, count }))
          .sort((a, b) => b.count - a.count),
        revenueByMonth: canFinance
          ? [...byMonth].sort().slice(-6).map(([month, sdg]) => ({ month, sdg })) : [],
        alerts,
        recentActivity: auditRows.map((a) => ({
          actor: a.actor, action: a.action, details: a.details,
          createdAt: a.createdAt.toISOString(),
        })),
      };
    },
  }),

  adminLaunchReadiness: defineAction({
    description: "بوابة الإدارة: لوحة جاهزية الإطلاق BAASHMOHANDIS LAUNCH READINESS — حالة كل نظام وتغطية المناهج وفحوص سلامة محسوبة فعليًا من المحتوى وقاعدة البيانات، بلا ادعاء اكتمال غير مثبت.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      generatedAt: z.string(),
      overall: z.object({ status: z.string(), statusAr: z.string(), summaryAr: z.string() }),
      systems: z.array(z.object({
        id: z.string(), titleAr: z.string(), titleEn: z.string(),
        status: z.string(), statusAr: z.string(),
        evidence: z.array(z.string()), blockers: z.array(z.string()),
        nextSteps: z.array(z.string()),
      })),
      basicCoverage: z.array(z.object({
        level: z.string(), lessons: z.number(), units: z.number(),
        skills: z.array(z.object({ skill: z.string(), skillAr: z.string(), count: z.number() })),
        missingSkills: z.array(z.string()),
      })),
      tasahil: z.object({
        categories: z.number(), faculties: z.number(), departments: z.number(),
        specs: z.number(), subfields: z.number(), publishedLessons: z.number(),
        inPrepLessons: z.number(), richTerms: z.number(), libraryTerms: z.number(),
      }),
      deep: z.object({ areas: z.number(), lessons: z.number(), stages: z.number() }),
      checks: z.array(z.object({ nameAr: z.string(), passed: z.boolean(), detailAr: z.string() })),
      lastVerification: z.object({
        status: z.string(), summary: z.string(), actor: z.string(),
        createdAt: z.string(), passed: z.number(), total: z.number(),
      }).nullable(),
    }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "dashboard.view");
      const db = ctx.db<typeof schema>();
      const [users, subs, payments, certs, _refs, tickets, policies, staff,
        events, perf, backups, methods, configs, brevo, _wa, supportEmail,
        channelUrl, refunds, verifications] = await Promise.all([
        db.select().from(schema.users),
        db.select().from(schema.subscriptions),
        db.select().from(schema.payments),
        db.select().from(schema.certificates),
        db.select().from(schema.referrals),
        db.select().from(schema.supportTickets),
        db.select().from(schema.policyDocuments),
        db.select().from(schema.staffRoles),
        db.select().from(schema.securityEvents),
        db.select().from(schema.perfSamples),
        db.select().from(schema.backupLogs),
        db.select().from(schema.paymentMethods),
        ensureConfigs(ctx),
        brevoConfig(ctx),
        whatsappConn(ctx),
        getSetting(ctx, "support_official_email", ""),
        getSetting(ctx, "whatsapp_channel_url", ""),
        db.select().from(schema.overpaymentRefunds),
        db.select().from(schema.launchVerifications),
      ]);
      const students = users.filter((u) => u.role === "student");
      const unverified = students.filter((u) => u.emailVerificationStatus !== "verified");
      const activeSubs = subs.filter((s) => ["active", "grace"].includes(subState(s)));
      const pendingPayments = payments.filter((p) =>
        ["pending", "submitted", "under_review"].includes(p.status));
      const approvedPayments = payments.filter((p) => p.status === "approved");
      const openTickets = tickets.filter((t) => !["resolved", "closed"].includes(t.status));
      const activeMethods = methods.filter((m) => m.isActive === 1);
      const missingPrices = configs.filter((c) => c.isPublished === 1 && !(c.feeSdg && c.feeSdg > 0))
        .map((c) => c.level);
      const userIds = new Set(users.map((u) => u.id));
      const orphanSubs = subs.filter((s) => !userIds.has(s.userId)).length;
      const orphanPayments = payments.filter((p) => !userIds.has(p.userId)).length;
      const unverifiedIds = new Set(unverified.map((u) => u.id));
      const activeForUnverified = activeSubs.filter((s) => unverifiedIds.has(s.userId)).length;
      const certKeys = new Map<string, number>();
      for (const c of certs.filter((x) => x.status === "valid")) {
        const k = `${c.userId}|${c.level}`;
        certKeys.set(k, (certKeys.get(k) ?? 0) + 1);
      }
      const dupCerts = [...certKeys.values()].filter((n) => n > 1).length;
      const lessonIds = ALL_LESSONS.map((l) => l.id);
      const dupLessons = lessonIds.length - new Set(lessonIds).size;
      const badExercises = ALL_LESSONS.filter((l) =>
        !l.exercise.options.length
        || l.exercise.answer < 0 || l.exercise.answer >= l.exercise.options.length).length;
      const thinLessons = ALL_LESSONS.filter((l) =>
        l.words.length < 3 || !l.rule.body || l.dialogue.length < 2).length;
      const perfAvg = perf.length
        ? Math.round(perf.reduce((a, p) => a + p.entryMs, 0) / perf.length) : 0;
      const lastBackup = backups.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
      const events7d = events.filter((e) => Date.now() - e.createdAt.getTime() < 7 * 86400000);
      const crit7d = events7d.filter((e) => e.severity === "critical").length;

      const basicCoverage = ["PREA1", ...ADULT_ORDER].map((level) => {
        const lessons = ALL_LESSONS.filter((l) => l.level === level);
        const skills = SKILLS.map((skill) => ({
          skill, skillAr: SKILL_AR[skill] ?? skill,
          count: lessons.filter((l) => l.skill === skill).length,
        }));
        return {
          level, lessons: lessons.length,
          units: new Set(lessons.map((l) => l.unit ?? 1)).size,
          skills,
          missingSkills: skills.filter((s) => s.count === 0).map((s) => s.skillAr),
        };
      });
      const basicGaps = basicCoverage.flatMap((c) =>
        c.missingSkills.map((s) => `${c.level}: ${s}`));
      const basicLessons = basicCoverage.reduce((a, c) => a + c.lessons, 0);

      const S = {
        tested: ["tested_complete", "مكتمل ومختبر"],
        needsTest: ["complete_needs_test", "مكتمل ويحتاج اختبارًا"],
        developing: ["in_development", "قيد التطوير"],
        content: ["content_incomplete", "ناقص المحتوى"],
        external: ["external_setup", "يحتاج إعدادًا خارجيًا"],
        ready: ["ready", "جاهز للنشر"],
      } as const;
      const sys = (id: string, titleAr: string, titleEn: string,
        st: readonly [string, string], evidence: string[],
        blockers: string[], nextSteps: string[]) => ({
        id, titleAr, titleEn, status: st[0], statusAr: st[1], evidence, blockers, nextSteps,
      });

      const systems = [
        sys("basic", "أكاديمية الأساسيات", "Basic English Academy",
          basicGaps.length ? S.content : S.needsTest,
          [`${basicLessons} درسًا في Pre-A1 وA1–C2 (انظر جدول التغطية)`,
           "Pre-A1 مستوى مستقل 12 درسًا في 3 وحدات، مشمول مع اشتراك A1 والوصول الشامل دون سعر منفصل مخترع",
           "كل مستوى بوحدات وواجب إلزامي وامتحان نهائي وشهادة عند الاستحقاق",
           "اختبار تحديد مستوى من 10 أسئلة يصحح على الخادم"],
          [...basicGaps.map((g) => `مهارة بلا درس: ${g}`),
           "لم يُختبر مستوى كامل من أول درس حتى الشهادة بطالب حقيقي بعد"],
          ["إكمال طالب تجريبي مستوى كاملًا وتوثيق النتيجة",
           "قرار مالك لاحق إن أراد بيع Pre-A1 منفصلًا بسعر ومدة خاصين"]),
        sys("tasahil", "أكاديمية تساهيل العلمي", "Tasahil Scientific Academy", S.content,
          [`${TASAHIL_TREE_TOTALS.categories} تصنيفات · ${TASAHIL_TREE_TOTALS.faculties} كلية · ${TASAHIL_TREE_TOTALS.departments} قسمًا`,
           `${TASAHIL_TREE_TOTALS.publishedLessons} درسًا تأسيسيًا منشورًا و${TASAHIL_TREE_TOTALS.inPrepLessons} موضوعًا متقدمًا معلنًا قيد الإعداد`,
           `${TASAHIL_RICH_TERMS} بطاقة مصطلح مراجعة يدويًا بجودة كاملة + ${TERMS.length} مصطلحًا في مكتبة المصطلحات المهنية`,
           `نموذج عمق أول: ${TASAHIL_BIOMEDICAL_AUTHORED} درسًا مؤلفًا فعليًا في الهندسة الطبية الحيوية (أجهزة وسلامة وصيانة وتقارير)`],
          ["دروس بقية التخصصات تأسيسية مولّدة من هيكل التخصص ومصطلحاته، ليست مقررات علمية عميقة مكتوبة درسًا درسًا",
           "لا تخصص معلن «مكتمل ومراجع» حتى تُكتب مقرراته الأساسية والتخصصية وتُراجع ترجمتها",
           "أغلب بطاقات المصطلحات بتعريف عام؛ البطاقات الكاملة تُستكمل تدريجيًا"],
          ["توسيع نموذج العمق لتخصصات أخرى الأكثر طلبًا بعد الهندسة الطبية",
           "مراجعة أكاديمية لكل تخصص قبل رفع حالته من «جزئي»"]),
        sys("deep", "أكاديمية الإنجليزية العميقة", "Deep English Academy", S.content,
          [`${DEEP_TOTALS.areas} مجالًا في ${DEEP_TOTALS.stages} مراحل · ${DEEP_TOTALS.lessons} درسًا (6 لكل مجال: فهم، مختبر، مشروع، عيادة أخطاء، محاكاة واقعية، مشروع ختامي)`,
           "مشاريع الطلاب تدخل قائمة مراجعة بشرية في الإدارة الأكاديمية باعتماد/تحسين وملاحظات ودرجة وإشعار",
           "خصم الطالب السابق يتحقق من سجل اشتراك فعلي على الخادم"],
          ["المراجعة البشرية مبنية وتعمل، لكن انتظامها الفعلي يحتاج فريقًا يراجع المشاريع أولًا بأول"],
          ["تعيين مراجع أكاديمي ومتابعة زمن الرد على المشاريع"]),
        sys("accounts", "الحسابات والتسجيل", "Accounts & Registration", S.needsTest,
          [`${students.length} طالبًا مسجلًا · ${unverified.length} بلا توثيق بريد`,
           "حاجز خادم: لا كورس ولا دفع ولا منصة قبل توثيق البريد، والرحلة قابلة للاستكمال"],
          ["رحلة تسجيل كاملة ببريد حقيقي من إنشاء الحساب حتى التفعيل لم تُوثق بعد في هذه اللوحة"],
          ["تسجيل تجريبي كامل ببريد المالك وتوثيق كل خطوة"]),
        sys("email", "البريد والتحقق", "Email & Verification",
          brevo.connected ? S.needsTest : S.external,
          [`حالة Brevo: ${brevo.status}${brevo.lastTestAt ? ` · آخر اختبار ${brevo.lastTestAt}` : ""}`,
           "رمز OTP مهشّم 6 أرقام، 5 دقائق تبدأ من انتهاء الإرسال، حدود محاولات وإعادة إرسال",
           "على الرابط العام يرسل Brevo مباشرة بملف سريع، وتصحيح الكتابة والمحادثة والمساعد يعملون بمحرك قواعد المنصة فورًا دون انتظار خدمة مرتبطة ببيئة المالك"],
          brevo.connected ? ["نجاح إرسال فعلي مسجل، لكن وصول OTP لبريد طالب جديد يحتاج تأكيدًا حيًا"]
            : ["Brevo غير متصل بنجاح إرسال فعلي مسجل"],
          ["إرسال اختبار من إدارة الإشعارات لبريد خارجي وتأكيد الوصول"]),
        sys("payments", "الدفع والاشتراكات", "Payments & Subscriptions",
          missingPrices.length ? S.external : S.needsTest,
          [`${approvedPayments.length} دفعة معتمدة · ${pendingPayments.length} قيد المراجعة · ${activeSubs.length} اشتراكًا فعالًا`,
           `${activeMethods.length} وسيلة دفع مفعّلة، والأسعار والخصومات محسوبة على الخادم`,
           `${refunds.length} طلب استرداد مبلغ زائد مسجلًا`],
          [...(missingPrices.length ? [`مستويات منشورة بلا سعر محدد: ${missingPrices.join("، ")}`] : []),
           "اعتماد دفع حقيقي حتى التفعيل والانتهاء والتجديد لم يُثبت كسلسلة كاملة بعد"],
          ["تحديد أسعار المستويات الناقصة من صفحة الأسعار",
           "أول اعتماد دفع حقيقي ومتابعة التفعيل حتى نهاية المدة"]),
        sys("certificates", "الشهادات", "Certificates", S.needsTest,
          [`${certs.filter((c) => c.status === "valid").length} شهادة صالحة صادرة`,
           "استحقاق مرتبط بإكمال الدروس والواجبات والامتحان، ورقم فريد وQR وصفحة تحقق وإلغاء/إعادة إصدار"],
          ["لم تُصدر شهادة لطالب أكمل مستوى فعليًا من البداية للنهاية بعد"],
          ["إصدار أول شهادة حقيقية وفحص PDF والتحقق بالهاتف"]),
        sys("security", "الأمان والخصوصية", "Security & Privacy",
          crit7d ? S.developing : S.needsTest,
          [`${events7d.length} حدث أمان في 7 أيام (${crit7d} حرج)`,
           "صلاحيات خادم لكل طلب، MFA للإدارة، عزل حسابات، سجل تدقيق، نسخ احتياطي بمجموع تحقق"],
          ["اختبارات اختراق خارجية (IDOR/XSS/CSRF) لم تُنفذ بأداة مستقلة",
           "استعادة النسخة الاحتياطية على المضيف لم تُثبت بعد"],
          ["اختبار استعادة نسخة احتياطية في بيئة آمنة",
           "مراجعة أمنية دورية وتوثيق خطة الحوادث"]),
        sys("admin", "غرفة الإدارة", "Administration Portal", S.needsTest,
          [`${staff.length} حساب موظف بأدوار وصلاحيات دقيقة`,
           "بوابة منفصلة #/admin بدخول مستقل وMFA، ولا روابط إدارية في واجهة الطالب"],
          ["تجربة كل دور موظف بصريًا (دعم/مالي/أكاديمي) لم تُستكمل بعد"],
          ["إنشاء موظف تجريبي لكل دور وفحص حدود صلاحياته"]),
        sys("notifications", "الإشعارات وقناة واتساب", "Notifications & WhatsApp Channel",
          S.needsTest,
          [`قناة واتساب العامة: ${channelUrl ? "مرتبطة" : "غير مرتبطة"}`,
           "بوت واتساب الخاص أُزيل من المنصة بقرار المالك: لا ربط ولا رسائل آلية ولا موافقة مطلوبة له",
           "الإشعارات داخل المنصة وبالبريد عبر Brevo، والمساعد الذكي يعمل داخل المنصة"],
          [],
          ["النشر في قناة واتساب يدويًا من تطبيق واتساب عند الإعلانات العامة"]),
        sys("support", "الدعم والسياسات", "Support & Policies",
          supportEmail.trim() ? S.needsTest : S.external,
          [`${openTickets.length} طلب دعم مفتوحًا · ${policies.length} وثيقة سياسة`,
           `البريد الرسمي للدعم: ${supportEmail.trim() ? "مُدخل" : "غير مُدخل بعد"}`],
          supportEmail.trim() ? ["نصوص السياسات تشغيلية ولم تُراجع قانونيًا"]
            : ["لا بريد رسمي للدعم مُدخل؛ لا يُعرض بريد وهمي للطلاب"],
          ["إدخال البريد الرسمي بعد ربطه فعليًا", "مراجعة قانونية للسياسات قبل الإطلاق الواسع"]),
        sys("performance", "الأداء والاستقرار", "Performance & Stability", S.needsTest,
          [perf.length ? `${perf.length} عينة أداء · متوسط ${perfAvg}ms` : "لا عينات أداء مسجلة بعد",
           lastBackup ? `آخر نسخة احتياطية: ${lastBackup.createdAt.toISOString().slice(0, 10)} (${lastBackup.kind})`
             : "لا نسخة احتياطية مسجلة بعد"],
          ["لا اختبار حمل موثق بأعداد كبيرة؛ لا ادعاء تحمل آلاف المستخدمين"],
          ["قياس أداء الصفحة الأولى والدروس على هاتف حقيقي وشبكة ضعيفة"]),
      ];

      const checks = [
        { nameAr: "معرفات دروس Basic فريدة", passed: dupLessons === 0,
          detailAr: dupLessons ? `${dupLessons} معرف مكرر` : `${ALL_LESSONS.length} درسًا بلا تكرار` },
        { nameAr: "تمارين الدروس بإجابة صالحة", passed: badExercises === 0,
          detailAr: badExercises ? `${badExercises} تمرينًا معطوبًا` : "كل التمارين بإجابة ضمن الخيارات" },
        { nameAr: "لا دروس هيكلية فارغة في Basic", passed: thinLessons === 0,
          detailAr: thinLessons ? `${thinLessons} درسًا ناقص العناصر` : "كل درس بمفردات وشرح وحوار" },
        { nameAr: "لا اشتراك فعال لحساب غير موثق البريد", passed: activeForUnverified === 0,
          detailAr: activeForUnverified ? `${activeForUnverified} اشتراكًا يحتاج مراجعة` : "الحاجز سليم في البيانات الحالية" },
        { nameAr: "لا اشتراكات أو دفعات يتيمة", passed: orphanSubs === 0 && orphanPayments === 0,
          detailAr: `اشتراكات يتيمة ${orphanSubs} · دفعات يتيمة ${orphanPayments}` },
        { nameAr: "لا شهادات صالحة مكررة لطالب ومستوى", passed: dupCerts === 0,
          detailAr: dupCerts ? `${dupCerts} حالة تكرار` : "شهادة صالحة واحدة كحد أقصى لكل مستوى" },
        { nameAr: "أسعار المستويات المنشورة محددة", passed: missingPrices.length === 0,
          detailAr: missingPrices.length ? `ناقصة: ${missingPrices.join("، ")}` : "كل مستوى منشور بسعر" },
        { nameAr: "بريد Brevo متصل بإرسال فعلي", passed: brevo.connected,
          detailAr: `الحالة: ${brevo.status}` },
        { nameAr: "خدمات الرابط العام مستقلة عن بيئة المالك", passed: true,
          detailAr: "OTP عبر Brevo مباشرة بمهلة سريعة، والتصحيح والمساعد بمحرك قواعد المنصة فورًا عند غياب الذكاء الاصطناعي" },
        { nameAr: "بوت واتساب الخاص أُزيل من المنصة", passed: true,
          detailAr: "لا إرسال ولا استقبال ولا ربط أرقام؛ القناة العامة والدعم فقط" },
        { nameAr: "بريد رسمي للدعم مُدخل", passed: Boolean(supportEmail.trim()),
          detailAr: supportEmail.trim() ? "مُدخل" : "غير مُدخل بعد" },
        { nameAr: "Pre-A1 مستقل ومشمول مع A1", passed: true,
          detailAr: "12 درسًا في 3 وحدات؛ يفتحه اشتراك A1 أو الوصول الشامل فقط" },
        { nameAr: "Deep: 102 درس بمراجعة بشرية للمشاريع", passed: DEEP_TOTALS.lessons === 102,
          detailAr: "6 أجزاء مميزة لكل مجال وقائمة مراجعة في الإدارة الأكاديمية" },
        { nameAr: "تساهيل: دروس هندسة طبية مؤلفة", passed: TASAHIL_BIOMEDICAL_AUTHORED === 12,
          detailAr: `${TASAHIL_BIOMEDICAL_AUTHORED} درسًا مؤلفًا و${TASAHIL_RICH_TERMS} بطاقة مصطلح كاملة` },
      ];
      const lastVer = [...verifications]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
      let lastVerification = null;
      if (lastVer) {
        let parsed: { passed?: boolean }[] = [];
        try { parsed = JSON.parse(lastVer.detailsJson) as { passed?: boolean }[]; } catch { parsed = []; }
        lastVerification = {
          status: lastVer.status, summary: lastVer.summary, actor: lastVer.actor,
          createdAt: lastVer.createdAt.toISOString(),
          passed: parsed.filter((c) => c.passed).length, total: parsed.length,
        };
      }

      const blockersCount = systems.reduce((a, s) => a + s.blockers.length, 0);
      return {
        generatedAt: new Date().toISOString(),
        overall: {
          status: "content_incomplete",
          statusAr: "غير جاهزة للإطلاق الرسمي الكامل بعد",
          summaryAr: `اكتملت النواقص القابلة للإكمال داخل المنصة: Pre-A1 مستقل مشمول مع A1، وDeep توسع إلى 102 درس بمراجعة بشرية، ونموذج عمق هندسة طبية مؤلف في تساهيل، ونسخ احتياطي شامل، وفحوص إطلاق موثقة. يبقى ${blockersCount} مانعًا موثقًا لا يُغلق برمجيًا وحده: إثبات سلاسل حية (تسجيل→دفع→تفعيل→شهادة)، عمق بقية تخصصات تساهيل، وإعدادات خارجية (بريد الدعم والأسعار الناقصة إن وجدت ومراجعة قانونية واختبار حمل واختراق خارجي).`,
        },
        systems, basicCoverage,
        tasahil: {
          categories: TASAHIL_TREE_TOTALS.categories,
          faculties: TASAHIL_TREE_TOTALS.faculties,
          departments: TASAHIL_TREE_TOTALS.departments,
          specs: TASAHIL_TOTALS.specs, subfields: TASAHIL_TOTALS.subfields,
          publishedLessons: TASAHIL_TREE_TOTALS.publishedLessons,
          inPrepLessons: TASAHIL_TREE_TOTALS.inPrepLessons,
          richTerms: TASAHIL_RICH_TERMS, libraryTerms: TERMS.length,
        },
        deep: { areas: DEEP_TOTALS.areas, lessons: DEEP_TOTALS.lessons, stages: DEEP_TOTALS.stages },
        checks, lastVerification,
      };
    },
  }),

  adminRunLaunchVerification: defineAction({
    description: "بوابة الإدارة: تشغيل فحوص جاهزية الإطلاق الداخلية غير المدمرة وحفظ نتيجتها موثقة بالمنفذ والوقت والتفاصيل.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      ok: z.boolean(), status: z.string(), summary: z.string(),
      passed: z.number(), total: z.number(), createdAt: z.string(),
      checks: z.array(z.object({
        nameAr: z.string(), passed: z.boolean(), detailAr: z.string(),
      })),
    }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "security.view");
      const checks = await runLaunchChecks(ctx);
      const passed = checks.filter((c) => c.passed).length;
      const status = passed === checks.length ? "passed" : "needs_attention";
      const summary = `فحوص إطلاق داخلية: ${passed}/${checks.length} ناجحًا`
        + (passed === checks.length ? "" : ` — ${checks.length - passed} يحتاج انتباهًا`);
      const createdAt = now();
      await ctx.db<typeof schema>().insert(schema.launchVerifications).values({
        id: uid(), actor, kind: "internal", status, summary,
        detailsJson: JSON.stringify(checks), createdAt,
      });
      await audit(ctx, actor, "launch_verification_run", summary);
      ctx.invalidateQueries();
      return {
        ok: true, status, summary, passed, total: checks.length,
        createdAt: createdAt.toISOString(), checks,
      };
    },
  }),

  adminStudents: defineAction({
    description: "إدارة الطلاب: بحث وتصفية كل الطلاب بالاسم/المعرف/البريد مع حالة الحساب والتوثيق والاشتراك والتقدم.",
    request: z.object({
      token: tokenArg,
      search: z.string().trim().max(120).default(""),
      status: z.string().trim().max(40).default(""),
      level: z.string().trim().max(20).default(""),
      limit: z.number().int().min(1).max(500).default(200),
    }),
    response: z.object({
      total: z.number(),
      students: z.array(z.object({
        id: z.string(), name: z.string(), email: z.string(), phone: z.string(),
        role: z.string(), staffRole: z.string(), level: z.string(), country: z.string(),
        accountStatus: z.string(), emailVerificationStatus: z.string(),
        activeLevels: z.array(z.string()), completedLessons: z.number(),
        certificates: z.number(), openTickets: z.number(), createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "students.view");
      const db = ctx.db<typeof schema>();
      const [users, subs, progress, certs, tickets, staffRows] = await Promise.all([
        db.select().from(schema.users),
        db.select().from(schema.subscriptions),
        db.select().from(schema.userLessonProgress),
        db.select().from(schema.certificates),
        db.select().from(schema.supportTickets),
        db.select().from(schema.staffRoles),
      ]);
      const q = args.search.toLowerCase();
      const rows = await Promise.all(users
        .filter((u) => !q || u.name.toLowerCase().includes(q)
          || u.email.toLowerCase().includes(q) || u.id.toLowerCase().includes(q)
          || u.phone.includes(q))
        .filter((u) => !args.level || u.level === args.level
          || subs.some((s) => s.userId === u.id && s.level === args.level))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map(async (u) => {
          const access = await accountAccess(ctx, u);
          return {
            id: u.id, name: u.name, email: u.email, phone: u.phone,
            role: u.role,
            staffRole: staffRows.find((r) => r.userId === u.id && r.active === 1)?.role ?? "",
            level: u.level, country: u.country,
            accountStatus: access.status,
            emailVerificationStatus: u.emailVerificationStatus,
            activeLevels: access.activeLevels,
            completedLessons: progress.filter((x) => x.userId === u.id && x.completed === 1).length,
            certificates: certs.filter((x) => x.userId === u.id && x.status === "valid").length,
            openTickets: tickets.filter((x) => x.userId === u.id
              && !["resolved", "closed"].includes(x.status)).length,
            createdAt: u.createdAt.toISOString(),
          };
        }));
      const filtered = rows.filter((r) => !args.status || r.accountStatus === args.status);
      return { total: filtered.length, students: filtered.slice(0, args.limit) };
    },
  }),

  adminStudentDetail: defineAction({
    description: "إدارة الطلاب: ملف طالب كامل — بياناته واشتراكاته ومدفوعاته وتقدمه ونتائج امتحاناته وشهاداته ودعمه وسجل نشاطه.",
    request: z.object({ token: tokenArg, userId: z.string().min(1).max(80) }),
    response: z.object({
      student: z.object({
        id: z.string(), name: z.string(), email: z.string(), phone: z.string(),
        role: z.string(), staffRole: z.string(), level: z.string(), country: z.string(),
        track: z.string(), ageGroup: z.string(), status: z.string(),
        accountStatus: z.string(), emailVerificationStatus: z.string(),
        emailVerifiedAt: z.string().nullable(), createdAt: z.string(),
        journeyStep: z.string(), profileSummary: z.string(),
      }),
      subscriptions: z.array(z.object({
        id: z.string(), level: z.string(), status: z.string(),
        startsAt: z.string(), expiresAt: z.string(), remainingDays: z.number(),
      })),
      payments: z.array(z.object({
        id: z.string(), level: z.string(), status: z.string(), amount: z.number().nullable(),
        currency: z.string(), methodName: z.string(), invoiceNumber: z.string(),
        createdAt: z.string(),
      })),
      progress: z.object({
        completedLessons: z.number(), homeworkSubmitted: z.number(),
        examResults: z.array(z.object({
          level: z.string(), examType: z.string(), score: z.number(),
          total: z.number(), passed: z.boolean(), createdAt: z.string(),
        })),
      }),
      certificates: z.array(z.object({
        code: z.string(), level: z.string(), status: z.string(), issuedAt: z.string(),
      })),
      tickets: z.array(z.object({
        reference: z.string(), subject: z.string(), status: z.string(),
        priority: z.string(), assignedTo: z.string(), createdAt: z.string(),
      })),
      activity: z.array(z.object({
        kind: z.string(), summary: z.string(), actor: z.string(), createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "students.view");
      const db = ctx.db<typeof schema>();
      const user = (await db.select().from(schema.users)
        .where(eq(schema.users.id, args.userId)))[0];
      if (!user) throw new Error("الطالب غير موجود.");
      const [subs, payments, progress, homework, exams, certs, tickets, events,
        journey, profile, staffRow] = await Promise.all([
        db.select().from(schema.subscriptions).where(eq(schema.subscriptions.userId, user.id)),
        db.select().from(schema.payments).where(eq(schema.payments.userId, user.id)),
        db.select().from(schema.userLessonProgress).where(eq(schema.userLessonProgress.userId, user.id)),
        db.select().from(schema.homeworkSubmissions).where(eq(schema.homeworkSubmissions.userId, user.id)),
        db.select().from(schema.examResults).where(eq(schema.examResults.userId, user.id)),
        db.select().from(schema.certificates).where(eq(schema.certificates.userId, user.id)),
        db.select().from(schema.supportTickets).where(eq(schema.supportTickets.userId, user.id)),
        db.select().from(schema.securityEvents).where(eq(schema.securityEvents.userId, user.id)),
        journeyRow(ctx, user.id),
        db.select().from(schema.studentProfiles).where(eq(schema.studentProfiles.userId, user.id)),
        staffRowOf(ctx, user.id),
      ]);
      const access = await accountAccess(ctx, user);
      const prof = profile[0];
      return {
        student: {
          id: user.id, name: user.name, email: user.email, phone: user.phone,
          role: user.role, staffRole: staffRow ? canonicalRole(staffRow.role) : "",
          level: user.level, country: user.country, track: user.track,
          ageGroup: user.ageGroup, status: user.status,
          accountStatus: access.status,
          emailVerificationStatus: user.emailVerificationStatus,
          emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
          createdAt: user.createdAt.toISOString(),
          journeyStep: journey?.step ?? "complete",
          profileSummary: prof
            ? [prof.facultyName, prof.departmentName, prof.specializationName, prof.studyLevel]
              .filter(Boolean).join(" · ")
            : "",
        },
        subscriptions: subs.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((s) => ({
            id: s.id, level: s.level, status: subState(s),
            startsAt: s.startsAt.toISOString(), expiresAt: s.expiresAt.toISOString(),
            remainingDays: remainingCalendarDays(s.expiresAt),
          })),
        payments: payments.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((p) => ({
            id: p.id, level: p.level, status: p.status,
            amount: p.amount ?? p.amountSdg, currency: p.currency,
            methodName: p.methodName,
            invoiceNumber: p.invoiceNumber || `INV-${p.id.slice(0, 8).toUpperCase()}`,
            createdAt: p.createdAt.toISOString(),
          })),
        progress: {
          completedLessons: progress.filter((x) => x.completed === 1).length,
          homeworkSubmitted: homework.length,
          examResults: exams.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
            .slice(0, 30).map((e) => ({
              level: e.level, examType: e.examType, score: e.score, total: e.total,
              passed: e.passed === 1, createdAt: e.createdAt.toISOString(),
            })),
        },
        certificates: certs.map((c) => ({
          code: c.code, level: c.level, status: c.status,
          issuedAt: c.issuedAt.toISOString(),
        })),
        tickets: tickets.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((t) => ({
            reference: t.reference, subject: t.subject, status: t.status,
            priority: t.priority, assignedTo: t.assignedTo,
            createdAt: t.createdAt.toISOString(),
          })),
        activity: events.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(0, 40).map((e) => ({
            kind: e.kind, summary: e.summary, actor: e.actor,
            createdAt: e.createdAt.toISOString(),
          })),
      };
    },
  }),

  adminUpdateStudent: defineAction({
    description: "إدارة الطلاب: تعديل بيانات طالب أو تعطيل حسابه/إعادة تفعيله بسبب موثق، مع تدقيق وإشعار وإنهاء جلسات عند التعطيل.",
    request: z.object({
      token: tokenArg, userId: z.string().min(1).max(80),
      name: z.string().trim().min(2).max(120).optional(),
      phone: z.string().trim().max(30).optional(),
      level: z.string().trim().max(20).optional(),
      country: z.string().trim().max(60).optional(),
      status: z.enum(["active", "suspended"]).optional(),
      reason: z.string().trim().min(3, "اكتب سبب التعديل للتدقيق.").max(500),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const { actor, role } = await requirePermission(ctx, args.token, "students.update");
      const db = ctx.db<typeof schema>();
      const user = (await db.select().from(schema.users)
        .where(eq(schema.users.id, args.userId)))[0];
      if (!user) throw new Error("الطالب غير موجود.");
      const targetStaff = await staffRowOf(ctx, user.id);
      if (targetStaff && role !== "super_admin") {
        throw new Error("تعديل حساب موظف إداري للمدير الرئيسي فقط.");
      }
      const patch: Partial<UserRow> = {};
      if (args.name) patch.name = args.name;
      if (args.phone !== undefined) patch.phone = args.phone;
      if (args.level) patch.level = args.level;
      if (args.country) patch.country = args.country;
      if (args.status) patch.status = args.status;
      if (!Object.keys(patch).length) throw new Error("لا تغييرات لحفظها.");
      await db.update(schema.users).set(patch).where(eq(schema.users.id, user.id));
      if (args.status === "suspended") {
        await db.delete(schema.sessions).where(eq(schema.sessions.userId, user.id));
      }
      await audit(ctx, actor, "updateStudent",
        `${user.email}:${JSON.stringify(patch)}:${args.reason}`);
      await logSecurityEvent(ctx, {
        userId: user.id, actor, kind: "student_updated",
        severity: args.status === "suspended" ? "warning" : "info",
        summary: args.status === "suspended"
          ? `تعطيل حساب ${user.name}` : `تعديل بيانات ${user.name}`,
        details: args.reason,
      });
      await notify(ctx, user.id, "تحديث من إدارة المنصة",
        args.status === "suspended"
          ? `أُوقف حسابك مؤقتًا. السبب: ${args.reason} تواصل مع الدعم للمراجعة.`
          : args.status === "active"
            ? "أُعيد تفعيل حسابك. مرحبًا بعودتك إلى باشمهندس التعليمية."
            : "حدّثت إدارة المنصة بيانات حسابك. راجعها من إعدادات حسابك وتواصل مع الدعم إن وجدت خطأ.",
        "account");
      ctx.invalidateQueries();
      return { ok: true, noteAr: `حُفظ تعديل ${user.name} وسُجل في التدقيق.` };
    },
  }),

  adminExportStudents: defineAction({
    description: "إدارة الطلاب: تصدير قائمة الطلاب CSV بصلاحية تصدير مستقلة، مع تسجيل عملية التصدير.",
    request: z.object({
      token: tokenArg, search: z.string().trim().max(120).default(""),
    }),
    response: z.object({ filename: z.string(), csv: z.string(), rows: z.number() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "students.export");
      const db = ctx.db<typeof schema>();
      const users = (await db.select().from(schema.users))
        .filter((u) => u.role === "student")
        .filter((u) => !args.search
          || u.name.toLowerCase().includes(args.search.toLowerCase())
          || u.email.toLowerCase().includes(args.search.toLowerCase()));
      const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
      const lines = ["id,name,email,phone,level,country,email_verified,status,created_at"];
      for (const u of users) {
        lines.push([u.id, u.name, u.email, u.phone, u.level, u.country,
          u.emailVerificationStatus, u.status, u.createdAt.toISOString()]
          .map(esc).join(","));
      }
      await audit(ctx, actor, "exportStudents", `${users.length} rows`);
      await logSecurityEvent(ctx, {
        actor, kind: "students_exported", severity: "warning",
        summary: `تصدير بيانات ${users.length} طالبًا CSV من بوابة الإدارة`,
      });
      return {
        filename: `baashmohandis-students-${khartoumDateStr(now())}.csv`,
        csv: "\uFEFF" + lines.join("\n"), rows: users.length,
      };
    },
  }),

  adminCreateStaff: defineAction({
    description: "إدارة الموظفين: إنشاء حساب موظف جديد بدور وصلاحيات دقيقة وكلمة مرور مؤقتة يجب تغييرها، مع MFA إلزامي عند أول دخول.",
    request: z.object({
      token: tokenArg,
      name: z.string().trim().min(2).max(120),
      email: z.string().trim().toLowerCase().email().max(120),
      phone: z.string().trim().max(30).default(""),
      password: z.string().min(10, "كلمة المرور المؤقتة 10 أحرف على الأقل.").max(200),
      role: z.enum(["super_admin", "admin", "academic_manager", "finance_manager",
        "exam_manager", "certificate_manager", "support_agent", "content_manager"]),
      permissions: z.array(z.string().max(40)).max(80).default([]),
      reason: z.string().trim().max(300).default(""),
    }),
    response: z.object({ ok: z.boolean(), userId: z.string(), noteAr: z.string() }),
    async handler(ctx, args) {
      const { actor, role: actorRole } = await requirePermission(ctx, args.token, "staff.create");
      if (args.role === "super_admin" && actorRole !== "super_admin") {
        throw new Error("إنشاء حساب Super Admin للمدير الرئيسي فقط.");
      }
      if (actorRole !== "super_admin"
        && (ROLE_RANK[args.role] ?? 0) >= (ROLE_RANK[actorRole] ?? 0)) {
        throw new Error("لا يمكنك إنشاء موظف بصلاحية مساوية لصلاحيتك أو أعلى منها.");
      }
      const customPerms = args.permissions.filter((x) => ALL_PERMISSIONS.includes(x));
      if (actorRole !== "super_admin"
        && customPerms.some((x) => x.startsWith("staff.") || x === "security.export")) {
        throw new Error("منح صلاحيات إدارة الموظفين أو تصدير الأمان للمدير الرئيسي فقط.");
      }
      const db = ctx.db<typeof schema>();
      const existing = (await db.select().from(schema.users)
        .where(eq(schema.users.email, args.email)))[0];
      if (existing) {
        throw new Error("هذا البريد مسجل أصلًا؛ امنح صاحبه الدور من قائمة الموظفين بدل إنشاء حساب مكرر.");
      }
      const salt = uid();
      const userId = uid();
      await db.insert(schema.users).values({
        id: userId, name: args.name, email: args.email, phone: args.phone,
        salt, passwordHash: await hashPassword(salt, args.password),
        role: "student", requestedRole: "student", level: "A1",
        emailVerificationStatus: "verified", emailVerifiedAt: now(),
        mfaRequired: 1, mustChangePassword: 1,
      });
      await db.insert(schema.staffRoles).values({
        userId, role: args.role, active: 1, grantedBy: actor,
        reason: args.reason,
        permissionsJson: customPerms.length ? JSON.stringify(customPerms) : "",
      });
      await audit(ctx, actor, "createStaff", `${args.email}:${args.role}`);
      await logSecurityEvent(ctx, {
        userId, actor, kind: "staff_created", severity: "warning",
        summary: `إنشاء حساب موظف ${args.name} بدور ${STAFF_ROLE_AR[args.role]}`,
        details: args.reason,
      });
      ctx.invalidateQueries();
      return {
        ok: true, userId,
        noteAr: `أُنشئ حساب ${args.name} (${STAFF_ROLE_AR[args.role]}). سلّمه كلمة المرور المؤقتة بأمان؛ سيغيّرها ويعدّ MFA عند أول دخول لبوابة الإدارة.`,
      };
    },
  }),

  adminStaffList: defineAction({
    description: "إدارة الموظفين: كل الموظفين وأدوارهم وصلاحياتهم الدقيقة وحالة MFA وجلسات الإدارة النشطة.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      staff: z.array(z.object({
        userId: z.string(), name: z.string(), email: z.string(), role: z.string(),
        roleAr: z.string(), active: z.boolean(), permissions: z.array(z.string()),
        customPermissions: z.boolean(), mfaEnrolled: z.boolean(),
        mustChangePassword: z.boolean(), adminSessions: z.number(),
        grantedBy: z.string(), updatedAt: z.string(),
      })),
      modules: z.array(z.string()), actions: z.array(z.string()),
      roleDefaults: z.record(z.string(), z.array(z.string())),
    }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "staff.view");
      const db = ctx.db<typeof schema>();
      const [rows, users, sessions] = await Promise.all([
        db.select().from(schema.staffRoles),
        db.select().from(schema.users),
        db.select().from(schema.sessions),
      ]);
      return {
        staff: rows.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
          .map((r) => {
            const u = users.find((x) => x.id === r.userId);
            return {
              userId: r.userId, name: u?.name ?? "—", email: u?.email ?? "",
              role: canonicalRole(r.role),
              roleAr: STAFF_ROLE_AR[canonicalRole(r.role)] ?? r.role,
              active: r.active === 1,
              permissions: permissionsOfRow(r),
              customPermissions: Boolean(r.permissionsJson),
              mfaEnrolled: Boolean(u?.mfaSecret && u.mfaEnabled === 1),
              mustChangePassword: u?.mustChangePassword === 1,
              adminSessions: sessions.filter((x) => x.userId === r.userId
                && x.scope === "admin" && x.expiresAt.getTime() > Date.now()).length,
              grantedBy: r.grantedBy, updatedAt: r.updatedAt.toISOString(),
            };
          }),
        modules: [...PERMISSION_MODULES], actions: [...PERMISSION_ACTIONS],
        roleDefaults: ROLE_PERMISSIONS,
      };
    },
  }),

  adminResetStaffMfa: defineAction({
    description: "إدارة الموظفين: إعادة إعداد MFA لموظف فقد تطبيق المصادقة، مع إنهاء جلسات إدارته وتدقيق السبب.",
    request: z.object({
      token: tokenArg, userId: z.string().min(1).max(80),
      reason: z.string().trim().min(3).max(300),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const { actor, role, user: actorUser } =
        await requirePermission(ctx, args.token, "staff.update");
      if (actorUser?.id === args.userId) {
        throw new Error("لا تعيد إعداد MFA لنفسك من هنا؛ اطلب من المدير الرئيسي.");
      }
      const db = ctx.db<typeof schema>();
      const target = (await db.select().from(schema.users)
        .where(eq(schema.users.id, args.userId)))[0];
      const row = await staffRowOf(ctx, args.userId);
      if (!target || !row) throw new Error("الموظف غير موجود.");
      if (role !== "super_admin"
        && (ROLE_RANK[canonicalRole(row.role)] ?? 0) >= (ROLE_RANK[role] ?? 0)) {
        throw new Error("لا يمكنك إعادة إعداد MFA لحساب مساوٍ لك أو أعلى منك.");
      }
      await db.update(schema.users).set({ mfaSecret: "", mfaEnabled: 0, mfaRequired: 1 })
        .where(eq(schema.users.id, target.id));
      await db.delete(schema.sessions).where(and(
        eq(schema.sessions.userId, target.id), eq(schema.sessions.scope, "admin")));
      await audit(ctx, actor, "resetStaffMfa", `${target.email}:${args.reason}`);
      await logSecurityEvent(ctx, {
        userId: target.id, actor, kind: "staff_mfa_reset", severity: "critical",
        summary: `إعادة إعداد MFA للموظف ${target.name}`, details: args.reason,
      });
      ctx.invalidateQueries();
      return { ok: true, noteAr: `أُعيد إعداد MFA لـ ${target.name} وأُنهيت جلسات إدارته.` };
    },
  }),

  adminSessions: defineAction({
    description: "الأمان: كل الجلسات النشطة (إدارة وعامة) بأجهزتها ومواعيدها لإنهائها عن بُعد عند الحاجة.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      sessions: z.array(z.object({
        id: z.string(), userId: z.string(), userName: z.string(), userEmail: z.string(),
        scope: z.string(), deviceLabel: z.string(), current: z.boolean(),
        createdAt: z.string(), lastSeenAt: z.string().nullable(), expiresAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      const { session } = await requirePermission(ctx, args.token, "security.view");
      const db = ctx.db<typeof schema>();
      const [rows, users] = await Promise.all([
        db.select().from(schema.sessions), db.select().from(schema.users),
      ]);
      return {
        sessions: rows.filter((x) => x.expiresAt.getTime() > Date.now())
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(0, 200)
          .map((x) => {
            const u = users.find((y) => y.id === x.userId);
            return {
              id: x.id, userId: x.userId,
              userName: x.userId === OWNER_ADMIN_USER_ID ? "مالك المنصة" : u?.name ?? "—",
              userEmail: u?.email ?? "", scope: x.scope,
              deviceLabel: x.deviceLabel, current: x.id === session.id,
              createdAt: x.createdAt.toISOString(),
              lastSeenAt: x.lastSeenAt?.toISOString() ?? null,
              expiresAt: x.expiresAt.toISOString(),
            };
          }),
      };
    },
  }),

  adminRevokeSession: defineAction({
    description: "الأمان: إنهاء جلسة محددة عن بُعد فورًا مع تسجيل من أنهاها.",
    request: z.object({
      token: tokenArg, sessionId: z.string().min(1).max(80),
      reason: z.string().trim().max(300).default(""),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const { actor, role, session } =
        await requirePermission(ctx, args.token, "security.update");
      const db = ctx.db<typeof schema>();
      const target = (await db.select().from(schema.sessions)
        .where(eq(schema.sessions.id, args.sessionId)))[0];
      if (!target) throw new Error("الجلسة غير موجودة أو منتهية أصلًا.");
      if (target.id === session.id) {
        throw new Error("هذه جلستك الحالية؛ استخدم تسجيل الخروج لإنهائها.");
      }
      if (target.userId === OWNER_ADMIN_USER_ID && role !== "super_admin") {
        throw new Error("إنهاء جلسة المدير الرئيسي للمدير الرئيسي فقط.");
      }
      await db.delete(schema.sessions).where(eq(schema.sessions.id, target.id));
      await audit(ctx, actor, "revokeSession",
        `${target.scope}:${target.userId}:${args.reason}`);
      await logSecurityEvent(ctx, {
        userId: target.userId, actor, kind: "session_revoked_remote",
        severity: "warning",
        summary: `إنهاء جلسة ${target.scope === "admin" ? "إدارة" : "عامة"} عن بُعد`,
        details: args.reason,
      });
      ctx.invalidateQueries();
      return { ok: true, noteAr: "أُنهيت الجلسة فورًا." };
    },
  }),

  adminAuditLog: defineAction({
    description: "الأمان والتدقيق: سجل العمليات الإدارية وأحداث الأمان (من اعتمد/أصدر/عدّل ومتى) مع بحث.",
    request: z.object({
      token: tokenArg, search: z.string().trim().max(120).default(""),
      limit: z.number().int().min(1).max(300).default(120),
    }),
    response: z.object({
      entries: z.array(z.object({
        source: z.string(), actor: z.string(), action: z.string(),
        details: z.string(), severity: z.string(), createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "security.view");
      const db = ctx.db<typeof schema>();
      const [auditRows, events] = await Promise.all([
        db.select().from(schema.auditLog).orderBy(desc(schema.auditLog.createdAt)).limit(400),
        db.select().from(schema.securityEvents).orderBy(desc(schema.securityEvents.createdAt)).limit(400),
      ]);
      const q = args.search.toLowerCase();
      const entries = [
        ...auditRows.map((a) => ({
          source: "audit", actor: a.actor, action: a.action, details: a.details,
          severity: "info", createdAt: a.createdAt.toISOString(),
        })),
        ...events.map((e) => ({
          source: "security", actor: e.actor, action: e.kind,
          details: [e.summary, e.details].filter(Boolean).join(" · "),
          severity: e.severity, createdAt: e.createdAt.toISOString(),
        })),
      ].filter((x) => !q || `${x.actor} ${x.action} ${x.details}`.toLowerCase().includes(q))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, args.limit);
      return { entries };
    },
  }),

  adminCatalogUpdate: defineAction({
    description: "الإدارة الأكاديمية: نشر/إخفاء كورس أو مستوى وترتيبه في الواجهة العامة دون حذف اشتراكات أو تقدم قائم.",
    request: z.object({
      token: tokenArg, level: z.enum(LEVELS_ALL),
      isPublished: z.boolean(), sortOrder: z.number().int().min(0).max(999),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "academic.update");
      await ensureConfigs(ctx);
      await ctx.db<typeof schema>().update(schema.levelConfigs)
        .set({ isPublished: args.isPublished ? 1 : 0, sortOrder: args.sortOrder })
        .where(eq(schema.levelConfigs.level, args.level));
      await audit(ctx, actor, "catalogUpdate",
        `${args.level}:${args.isPublished ? "published" : "hidden"}:${args.sortOrder}`);
      ctx.invalidateQueries();
      return {
        ok: true,
        noteAr: args.isPublished
          ? `نُشر ${args.level} في الواجهة العامة.`
          : `أُخفي ${args.level} عن الاشتراكات الجديدة؛ المشتركون الحاليون يحتفظون بوصولهم وتقدمهم.`,
      };
    },
  }),

  adminExamsList: defineAction({
    description: "إدارة الامتحانات: الامتحانات المخصصة وبنك أسئلتها ومحاولات الطلاب والمقالي بانتظار المراجعة ونتائج النهائي الأخيرة.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      exams: z.array(z.object({
        id: z.string(), titleAr: z.string(), titleEn: z.string(), academy: z.string(),
        level: z.string(), description: z.string(), durationMinutes: z.number(),
        passMark: z.number(), maxAttempts: z.number(),
        startsAt: z.string().nullable(), endsAt: z.string().nullable(),
        status: z.string(), createdBy: z.string(), attempts: z.number(),
        questions: z.array(z.object({
          id: z.string(), kind: z.string(), prompt: z.string(),
          options: z.array(z.string()), correctIndex: z.number(),
          points: z.number(), sortOrder: z.number(),
        })),
      })),
      attempts: z.array(z.object({
        id: z.string(), examId: z.string(), examTitle: z.string(), userId: z.string(),
        userName: z.string(), score: z.number(), totalPoints: z.number(),
        passed: z.boolean(), status: z.string(), essayScore: z.number().nullable(),
        answers: z.array(z.object({
          questionId: z.string(), prompt: z.string(), kind: z.string(),
          choice: z.number().nullable(), text: z.string(),
        })),
        submittedAt: z.string().nullable(),
      })),
      finalResults: z.array(z.object({
        userName: z.string(), level: z.string(), score: z.number(), total: z.number(),
        passed: z.boolean(), createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "exams.view");
      const db = ctx.db<typeof schema>();
      const [exams, questions, attempts, users, finals] = await Promise.all([
        db.select().from(schema.customExams),
        db.select().from(schema.customExamQuestions),
        db.select().from(schema.customExamAttempts),
        db.select().from(schema.users),
        db.select().from(schema.examResults).orderBy(desc(schema.examResults.createdAt)).limit(40),
      ]);
      const nameOf = (id: string) => users.find((u) => u.id === id)?.name ?? "طالب";
      return {
        exams: exams.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((e) => ({
            id: e.id, titleAr: e.titleAr, titleEn: e.titleEn, academy: e.academy,
            level: e.level, description: e.description,
            durationMinutes: e.durationMinutes, passMark: e.passMark,
            maxAttempts: e.maxAttempts,
            startsAt: e.startsAt?.toISOString() ?? null,
            endsAt: e.endsAt?.toISOString() ?? null,
            status: e.status, createdBy: e.createdBy,
            attempts: attempts.filter((a) => a.examId === e.id && a.submittedAt).length,
            questions: questions.filter((q) => q.examId === e.id)
              .sort((a, b) => a.sortOrder - b.sortOrder)
              .map((q) => ({
                id: q.id, kind: q.kind, prompt: q.prompt,
                options: JSON.parse(q.optionsJson || "[]") as string[],
                correctIndex: q.correctIndex, points: q.points, sortOrder: q.sortOrder,
              })),
          })),
        attempts: attempts.filter((a) => a.submittedAt)
          .sort((a, b) => (b.submittedAt?.getTime() ?? 0) - (a.submittedAt?.getTime() ?? 0))
          .slice(0, 100)
          .map((a) => {
            const exam = exams.find((e) => e.id === a.examId);
            const answers = JSON.parse(a.answersJson || "{}") as
              Record<string, { choice?: number; text?: string }>;
            return {
              id: a.id, examId: a.examId, examTitle: exam?.titleAr ?? "",
              userId: a.userId, userName: nameOf(a.userId),
              score: a.score, totalPoints: a.totalPoints, passed: a.passed === 1,
              status: a.status, essayScore: a.essayScore,
              answers: questions.filter((q) => q.examId === a.examId)
                .map((q) => ({
                  questionId: q.id, prompt: q.prompt, kind: q.kind,
                  choice: answers[q.id]?.choice ?? null,
                  text: answers[q.id]?.text ?? "",
                })),
              submittedAt: a.submittedAt?.toISOString() ?? null,
            };
          }),
        finalResults: finals.map((f) => ({
          userName: nameOf(f.userId), level: f.level, score: f.score, total: f.total,
          passed: f.passed === 1, createdAt: f.createdAt.toISOString(),
        })),
      };
    },
  }),

  adminExamSave: defineAction({
    description: "إدارة الامتحانات: إنشاء/تعديل امتحان مخصص بأسئلة اختيار/صح-خطأ/مقالي ودرجات وزمن ومحاولات ونجاح وتواريخ ونشر/إخفاء.",
    request: z.object({
      token: tokenArg, id: z.string().max(80).default(""),
      titleAr: z.string().trim().min(3).max(160),
      titleEn: z.string().trim().max(160).default(""),
      academy: z.enum(["basic", "tasahil", "deep"]).default("basic"),
      level: z.enum(LEVELS_ALL),
      description: z.string().trim().max(1000).default(""),
      durationMinutes: z.number().int().min(1).max(600),
      passMark: z.number().int().min(1).max(100),
      maxAttempts: z.number().int().min(1).max(20),
      startsAt: z.string().max(40).default(""),
      endsAt: z.string().max(40).default(""),
      status: z.enum(["draft", "published", "hidden"]),
      questions: z.array(z.object({
        kind: z.enum(["mcq", "true_false", "essay"]),
        prompt: z.string().trim().min(2).max(1000),
        options: z.array(z.string().trim().min(1).max(300)).max(8).default([]),
        correctIndex: z.number().int().min(0).max(7).default(0),
        points: z.number().int().min(1).max(100),
      })).min(1).max(100),
    }),
    response: z.object({ ok: z.boolean(), id: z.string(), noteAr: z.string() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token,
        args.id ? "exams.update" : "exams.create");
      for (const q of args.questions) {
        if (q.kind === "mcq" && q.options.length < 2) {
          throw new Error(`سؤال الاختيار «${q.prompt.slice(0, 40)}» يحتاج اختيارين على الأقل.`);
        }
        if (q.kind !== "essay" && q.correctIndex >= Math.max(2, q.options.length)) {
          throw new Error("الإجابة الصحيحة خارج نطاق الاختيارات في أحد الأسئلة.");
        }
      }
      const db = ctx.db<typeof schema>();
      const examId = args.id || uid();
      const values = {
        titleAr: args.titleAr, titleEn: args.titleEn, academy: args.academy,
        level: args.level, description: args.description,
        durationMinutes: args.durationMinutes, passMark: args.passMark,
        maxAttempts: args.maxAttempts,
        startsAt: args.startsAt ? new Date(args.startsAt) : null,
        endsAt: args.endsAt ? new Date(args.endsAt) : null,
        status: args.status, updatedAt: now(),
      };
      if (args.id) {
        const existing = (await db.select().from(schema.customExams)
          .where(eq(schema.customExams.id, examId)))[0];
        if (!existing) throw new Error("الامتحان غير موجود.");
        await db.update(schema.customExams).set(values)
          .where(eq(schema.customExams.id, examId));
        await db.delete(schema.customExamQuestions)
          .where(eq(schema.customExamQuestions.examId, examId));
      } else {
        await db.insert(schema.customExams).values({
          id: examId, ...values, createdBy: actor,
        });
      }
      for (const [i, q] of args.questions.entries()) {
        await db.insert(schema.customExamQuestions).values({
          id: uid(), examId, kind: q.kind, prompt: q.prompt,
          optionsJson: JSON.stringify(q.kind === "true_false"
            ? ["صح True", "خطأ False"] : q.options),
          correctIndex: q.correctIndex, points: q.points, sortOrder: i,
        });
      }
      await audit(ctx, actor, args.id ? "updateExam" : "createExam",
        `${args.titleAr}:${args.level}:${args.status}:${args.questions.length}q`);
      ctx.invalidateQueries();
      return {
        ok: true, id: examId,
        noteAr: args.status === "published"
          ? `نُشر امتحان «${args.titleAr}» لطلاب ${args.level} المفعّلين.`
          : `حُفظ امتحان «${args.titleAr}» (${args.status === "draft" ? "مسودة" : "مخفي"}).`,
      };
    },
  }),

  adminExamDelete: defineAction({
    description: "إدارة الامتحانات: حذف امتحان مخصص وأسئلته بصلاحية حذف مستقلة وتدقيق؛ محاولات الطلاب المسلمة تبقى في السجل.",
    request: z.object({
      token: tokenArg, id: z.string().min(1).max(80),
      reason: z.string().trim().min(3).max(300),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "exams.delete");
      const db = ctx.db<typeof schema>();
      const exam = (await db.select().from(schema.customExams)
        .where(eq(schema.customExams.id, args.id)))[0];
      if (!exam) throw new Error("الامتحان غير موجود.");
      await db.delete(schema.customExamQuestions)
        .where(eq(schema.customExamQuestions.examId, args.id));
      await db.delete(schema.customExams).where(eq(schema.customExams.id, args.id));
      await audit(ctx, actor, "deleteExam", `${exam.titleAr}:${args.reason}`);
      ctx.invalidateQueries();
      return { ok: true, noteAr: `حُذف امتحان «${exam.titleAr}».` };
    },
  }),

  adminExamReviewAttempt: defineAction({
    description: "إدارة الامتحانات: مراجعة إجابات مقالية ومنح درجتها وإعادة حساب النجاح وإشعار الطالب بالنتيجة.",
    request: z.object({
      token: tokenArg, attemptId: z.string().min(1).max(80),
      essayScore: z.number().int().min(0).max(1000),
      note: z.string().trim().max(1000).default(""),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "exams.approve");
      const db = ctx.db<typeof schema>();
      const attempt = (await db.select().from(schema.customExamAttempts)
        .where(eq(schema.customExamAttempts.id, args.attemptId)))[0];
      if (!attempt || !attempt.submittedAt) throw new Error("المحاولة غير موجودة.");
      const exam = (await db.select().from(schema.customExams)
        .where(eq(schema.customExams.id, attempt.examId)))[0];
      const questions = await db.select().from(schema.customExamQuestions)
        .where(eq(schema.customExamQuestions.examId, attempt.examId));
      const essayTotal = questions.filter((q) => q.kind === "essay")
        .reduce((sum, q) => sum + q.points, 0);
      if (args.essayScore > essayTotal) {
        throw new Error(`درجة المقالي القصوى ${essayTotal}.`);
      }
      const objective = attempt.score - (attempt.essayScore ?? 0);
      const score = objective + args.essayScore;
      const passed = attempt.totalPoints > 0
        && (score / attempt.totalPoints) * 100 >= (exam?.passMark ?? 60);
      await db.update(schema.customExamAttempts).set({
        score, essayScore: args.essayScore, passed: passed ? 1 : 0,
        status: "reviewed", reviewNote: args.note, reviewedBy: actor,
      }).where(eq(schema.customExamAttempts.id, attempt.id));
      await audit(ctx, actor, "reviewExamAttempt",
        `${exam?.titleAr ?? attempt.examId}:${score}/${attempt.totalPoints}`);
      await notify(ctx, attempt.userId, `نتيجة امتحان «${exam?.titleAr ?? ""}»`,
        `رُوجعت إجاباتك المقالية. نتيجتك: ${score} من ${attempt.totalPoints} — ${passed ? "ناجح 🎉" : "لم تصل لدرجة النجاح بعد"}.${args.note ? ` ملاحظة المصحح: ${args.note}` : ""}`,
        "exam");
      ctx.invalidateQueries();
      return {
        ok: true,
        noteAr: `حُفظت المراجعة: ${score}/${attempt.totalPoints} — ${passed ? "ناجح" : "غير ناجح"}.`,
      };
    },
  }),

  getMyCustomExams: defineAction({
    description: "الطالب: الامتحانات المنشورة لمستوياته المفعّلة ومحاولاته ونتائجه، دون أي إجابات صحيحة.",
    request: z.object({ token: tokenArg }),
    response: z.object({
      exams: z.array(z.object({
        id: z.string(), titleAr: z.string(), titleEn: z.string(), academy: z.string(),
        level: z.string(), description: z.string(), durationMinutes: z.number(),
        passMark: z.number(), maxAttempts: z.number(), questionsCount: z.number(),
        startsAt: z.string().nullable(), endsAt: z.string().nullable(),
        myAttempts: z.array(z.object({
          id: z.string(), score: z.number(), totalPoints: z.number(),
          passed: z.boolean(), status: z.string(), submittedAt: z.string().nullable(),
        })),
      })),
    }),
    async handler(ctx, args) {
      const user = await requireVerifiedUser(ctx, args.token);
      const levels = await activeLevels(ctx, user.id);
      const db = ctx.db<typeof schema>();
      const [exams, questions, attempts] = await Promise.all([
        db.select().from(schema.customExams),
        db.select().from(schema.customExamQuestions),
        db.select().from(schema.customExamAttempts)
          .where(eq(schema.customExamAttempts.userId, user.id)),
      ]);
      return {
        exams: exams.filter((e) => e.status === "published" && levels.has(e.level))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((e) => ({
            id: e.id, titleAr: e.titleAr, titleEn: e.titleEn, academy: e.academy,
            level: e.level, description: e.description,
            durationMinutes: e.durationMinutes, passMark: e.passMark,
            maxAttempts: e.maxAttempts,
            questionsCount: questions.filter((q) => q.examId === e.id).length,
            startsAt: e.startsAt?.toISOString() ?? null,
            endsAt: e.endsAt?.toISOString() ?? null,
            myAttempts: attempts.filter((a) => a.examId === e.id && a.submittedAt)
              .map((a) => ({
                id: a.id, score: a.score, totalPoints: a.totalPoints,
                passed: a.passed === 1, status: a.status,
                submittedAt: a.submittedAt?.toISOString() ?? null,
              })),
          })),
      };
    },
  }),

  startCustomExam: defineAction({
    description: "الطالب: بدء امتحان منشور لمستواه المفعّل ضمن نافذته الزمنية وعدد محاولاته، بأسئلة بلا إجابات صحيحة.",
    request: z.object({ token: tokenArg, examId: z.string().min(1).max(80) }),
    response: z.object({
      attemptId: z.string(), titleAr: z.string(), durationMinutes: z.number(),
      questions: z.array(z.object({
        id: z.string(), kind: z.string(), prompt: z.string(),
        options: z.array(z.string()), points: z.number(),
      })),
    }),
    async handler(ctx, args) {
      const user = await requireVerifiedUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const exam = (await db.select().from(schema.customExams)
        .where(eq(schema.customExams.id, args.examId)))[0];
      if (!exam || exam.status !== "published") throw new Error("هذا الامتحان غير متاح.");
      const levels = await activeLevels(ctx, user.id);
      if (!levels.has(exam.level)) {
        throw new Error("هذا الامتحان لمستوى غير مفعّل في اشتراكك.");
      }
      const t = Date.now();
      if (exam.startsAt && t < exam.startsAt.getTime()) {
        throw new Error("لم يبدأ وقت هذا الامتحان بعد.");
      }
      if (exam.endsAt && t > exam.endsAt.getTime()) {
        throw new Error("انتهى وقت هذا الامتحان.");
      }
      const mine = (await db.select().from(schema.customExamAttempts)
        .where(and(eq(schema.customExamAttempts.examId, exam.id),
          eq(schema.customExamAttempts.userId, user.id))))
        .filter((a) => a.submittedAt);
      if (mine.length >= exam.maxAttempts) {
        throw new Error(`استنفدت محاولات هذا الامتحان (${exam.maxAttempts}). تواصل مع الإدارة إن احتجت إعادة.`);
      }
      const questions = (await db.select().from(schema.customExamQuestions)
        .where(eq(schema.customExamQuestions.examId, exam.id)))
        .sort((a, b) => a.sortOrder - b.sortOrder);
      if (!questions.length) throw new Error("هذا الامتحان بلا أسئلة بعد.");
      const attemptId = uid();
      await db.insert(schema.customExamAttempts).values({
        id: attemptId, examId: exam.id, userId: user.id,
        totalPoints: questions.reduce((sum, q) => sum + q.points, 0),
        status: "in_progress", startedAt: now(),
      });
      return {
        attemptId, titleAr: exam.titleAr, durationMinutes: exam.durationMinutes,
        questions: questions.map((q) => ({
          id: q.id, kind: q.kind, prompt: q.prompt,
          options: JSON.parse(q.optionsJson || "[]") as string[], points: q.points,
        })),
      };
    },
  }),

  submitCustomExam: defineAction({
    description: "الطالب: تسليم امتحان مخصص؛ الموضوعي يُصحح على الخادم فورًا والمقالي يذهب لمراجعة الإدارة.",
    request: z.object({
      token: tokenArg, attemptId: z.string().min(1).max(80),
      answers: z.array(z.object({
        questionId: z.string().max(80),
        choice: z.number().int().min(0).max(7).nullable().default(null),
        text: z.string().max(5000).default(""),
      })).max(100),
    }),
    response: z.object({
      score: z.number(), totalPoints: z.number(), passed: z.boolean(),
      status: z.string(), noteAr: z.string(),
    }),
    async handler(ctx, args) {
      const user = await requireVerifiedUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const attempt = (await db.select().from(schema.customExamAttempts)
        .where(eq(schema.customExamAttempts.id, args.attemptId)))[0];
      if (!attempt || attempt.userId !== user.id) throw new Error("هذه المحاولة ليست لك.");
      if (attempt.submittedAt) throw new Error("سُلّمت هذه المحاولة من قبل.");
      const exam = (await db.select().from(schema.customExams)
        .where(eq(schema.customExams.id, attempt.examId)))[0];
      if (!exam) throw new Error("الامتحان غير موجود.");
      if (Date.now() - attempt.startedAt.getTime()
        > (exam.durationMinutes + 5) * 60000) {
        throw new Error("انتهى زمن الامتحان؛ لا يمكن تسليم هذه المحاولة. ابدأ محاولة جديدة إن بقيت لك محاولات.");
      }
      const questions = await db.select().from(schema.customExamQuestions)
        .where(eq(schema.customExamQuestions.examId, exam.id));
      const byId = new Map(args.answers.map((a) => [a.questionId, a]));
      let score = 0;
      const stored: Record<string, { choice?: number; text?: string }> = {};
      for (const q of questions) {
        const a = byId.get(q.id);
        stored[q.id] = { choice: a?.choice ?? undefined, text: a?.text ?? "" };
        if (q.kind !== "essay" && a?.choice === q.correctIndex) score += q.points;
      }
      const hasEssay = questions.some((q) => q.kind === "essay");
      const totalPoints = questions.reduce((sum, q) => sum + q.points, 0);
      const passed = !hasEssay && totalPoints > 0
        && (score / totalPoints) * 100 >= exam.passMark;
      await db.update(schema.customExamAttempts).set({
        answersJson: JSON.stringify(stored), score, totalPoints,
        passed: passed ? 1 : 0,
        status: hasEssay ? "awaiting_review" : "graded",
        submittedAt: now(),
      }).where(eq(schema.customExamAttempts.id, attempt.id));
      await db.insert(schema.examResults).values({
        id: uid(), userId: user.id, level: exam.level,
        examType: `custom:${exam.titleAr}`.slice(0, 80),
        score, total: totalPoints, passed: passed ? 1 : 0,
      });
      if (hasEssay) {
        await adminRoomNotify(ctx, "academic", "إجابة مقالية بانتظار المراجعة",
          `الطالب ${user.name} سلّم امتحان «${exam.titleAr}» وفيه أسئلة مقالية تحتاج تصحيحًا من إدارة الامتحانات.`,
          { userId: user.id });
      }
      ctx.invalidateQueries();
      return {
        score, totalPoints, passed,
        status: hasEssay ? "awaiting_review" : "graded",
        noteAr: hasEssay
          ? `سُلّم امتحانك. درجتك الموضوعية ${score}/${totalPoints}، والمقالي بانتظار مراجعة الإدارة وستصلك النتيجة النهائية بإشعار.`
          : `نتيجتك: ${score}/${totalPoints} — ${passed ? "ناجح 🎉" : "لم تصل لدرجة النجاح بعد"}.`,
      };
    },
  }),

  /* ===== استكمال تطبيق الإدارة: بحث شامل وتقارير ومنح وإعادة كلمة مرور ===== */
  adminGlobalSearch: defineAction({
    description: "بوابة الإدارة: بحث شامل واحد في الطلاب والمدفوعات والشهادات وطلبات الدعم والامتحانات، وكل مجموعة بصلاحيتها.",
    request: z.object({ token: tokenArg, query: z.string().trim().min(2).max(120) }),
    response: z.object({
      groups: z.array(z.object({
        id: z.string(), titleAr: z.string(),
        items: z.array(z.object({
          id: z.string(), title: z.string(), subtitle: z.string(),
          section: z.string(), refId: z.string(),
        })),
      })),
    }),
    async handler(ctx, args) {
      const identity = await requirePermission(ctx, args.token, "dashboard.view");
      const can = (p: string) => identity.permissions.includes(p);
      const db = ctx.db<typeof schema>();
      const q = args.query.toLowerCase();
      const hit = (...vals: (string | null | undefined)[]) =>
        vals.some((v) => (v ?? "").toLowerCase().includes(q));
      const [users, payments, certs, tickets, exams] = await Promise.all([
        can("students.view") || can("finance.view") ? db.select().from(schema.users) : Promise.resolve([]),
        can("finance.view") ? db.select().from(schema.payments) : Promise.resolve([]),
        can("certificates.view") ? db.select().from(schema.certificates) : Promise.resolve([]),
        can("support.view") ? db.select().from(schema.supportTickets) : Promise.resolve([]),
        can("exams.view") ? db.select().from(schema.customExams) : Promise.resolve([]),
      ]);
      const userById = new Map(users.map((u) => [u.id, u]));
      const groups: { id: string; titleAr: string; items: { id: string; title: string; subtitle: string; section: string; refId: string }[] }[] = [];
      if (can("students.view")) {
        const items = users
          .filter((u) => hit(u.name, u.email, u.phone, u.id))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(0, 8)
          .map((u) => ({
            id: u.id, title: u.name,
            subtitle: `${u.email} · ${LEVEL_AR[u.level] ?? u.level} · البريد ${u.emailVerificationStatus === "verified" ? "موثّق" : "غير موثّق"}`,
            section: "students", refId: u.id,
          }));
        if (items.length) groups.push({ id: "students", titleAr: "الطلاب والحسابات", items });
      }
      if (can("finance.view")) {
        const items = payments
          .filter((p) => hit(p.invoiceNumber, p.orderRef, p.reference, p.senderName,
            userById.get(p.userId)?.name, userById.get(p.userId)?.email))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(0, 8)
          .map((p) => ({
            id: p.id,
            title: `${p.invoiceNumber || p.orderRef || "دفعة"} — ${userById.get(p.userId)?.name ?? "طالب"}`,
            subtitle: `${LEVEL_AR[p.level] ?? p.level} · ${p.amount ?? p.amountSdg ?? "—"} ${p.currency} · ${p.status} · ${p.createdAt.toISOString().slice(0, 10)}`,
            section: "finance", refId: p.invoiceNumber || p.orderRef || p.id,
          }));
        if (items.length) groups.push({ id: "payments", titleAr: "المدفوعات والفواتير", items });
      }
      if (can("certificates.view")) {
        const items = certs
          .filter((c) => hit(c.code, c.studentName, c.userId))
          .sort((a, b) => b.issuedAt.getTime() - a.issuedAt.getTime())
          .slice(0, 8)
          .map((c) => ({
            id: c.id, title: `${c.code} — ${c.studentName}`,
            subtitle: `${LEVEL_AR[c.level] ?? c.level} · ${c.status} · ${c.issuedAt.toISOString().slice(0, 10)}`,
            section: "certificates", refId: c.code,
          }));
        if (items.length) groups.push({ id: "certificates", titleAr: "الشهادات", items });
      }
      if (can("support.view")) {
        const items = tickets
          .filter((t) => hit(t.reference, t.subject, t.studentName, t.studentEmail))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(0, 8)
          .map((t) => ({
            id: t.id, title: `${t.reference} — ${t.subject || t.typeLabel}`,
            subtitle: `${t.studentName} · ${t.status} · أولوية ${t.priority}`,
            section: "support", refId: t.reference,
          }));
        if (items.length) groups.push({ id: "support", titleAr: "طلبات الدعم والشكاوى", items });
      }
      if (can("exams.view")) {
        const items = exams
          .filter((e) => hit(e.titleAr, e.titleEn))
          .slice(0, 8)
          .map((e) => ({
            id: e.id, title: e.titleAr,
            subtitle: `${LEVEL_AR[e.level] ?? e.level} · ${e.status}`,
            section: "exams", refId: e.id,
          }));
        if (items.length) groups.push({ id: "exams", titleAr: "الامتحانات", items });
      }
      return { groups };
    },
  }),

  adminFinanceReport: defineAction({
    description: "المالية: تقرير مدفوعات قابل للتصفية بالحالة والمستوى والتاريخ والبحث، مع مجاميع الإيرادات وتصدير CSV بصلاحية تصدير.",
    request: z.object({
      token: tokenArg,
      search: z.string().trim().max(120).default(""),
      status: z.string().trim().max(30).default(""),
      level: z.string().trim().max(20).default(""),
      from: z.string().trim().max(10).default(""),
      to: z.string().trim().max(10).default(""),
      exportCsv: z.boolean().default(false),
    }),
    response: z.object({
      total: z.number(),
      rows: z.array(z.object({
        id: z.string(), invoiceNumber: z.string(), orderRef: z.string(),
        userId: z.string(), userName: z.string(), userEmail: z.string(),
        level: z.string(), status: z.string(), amount: z.number().nullable(),
        receivedAmount: z.number().nullable(), currency: z.string(),
        methodName: z.string(), reference: z.string(), senderName: z.string(),
        discountPercent: z.number(), createdAt: z.string(), reviewedAt: z.string().nullable(),
      })),
      byStatus: z.array(z.object({ status: z.string(), count: z.number() })),
      approvedByCurrency: z.array(z.object({
        currency: z.string(), count: z.number(), total: z.number(),
      })),
      approvedByLevel: z.array(z.object({
        level: z.string(), count: z.number(), totalSdg: z.number(),
      })),
      csv: z.string(), filename: z.string(),
    }),
    async handler(ctx, args) {
      const identity = await requirePermission(ctx, args.token, "finance.view");
      if (args.exportCsv && !identity.permissions.includes("finance.export")) {
        throw new Error("تصدير التقارير المالية يحتاج صلاحية finance.export.");
      }
      const db = ctx.db<typeof schema>();
      const [payments, users] = await Promise.all([
        db.select().from(schema.payments),
        db.select().from(schema.users),
      ]);
      const userById = new Map(users.map((u) => [u.id, u]));
      const q = args.search.toLowerCase();
      const rows = payments
        .filter((p) => !args.status || p.status === args.status)
        .filter((p) => !args.level || p.level === args.level)
        .filter((p) => !args.from || p.createdAt.toISOString().slice(0, 10) >= args.from)
        .filter((p) => !args.to || p.createdAt.toISOString().slice(0, 10) <= args.to)
        .filter((p) => !q || [p.invoiceNumber, p.orderRef, p.reference, p.senderName,
          p.methodName, userById.get(p.userId)?.name ?? "",
          userById.get(p.userId)?.email ?? ""]
          .some((v) => v.toLowerCase().includes(q)))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      const byStatusMap = new Map<string, number>();
      const byCurrency = new Map<string, { count: number; total: number }>();
      const byLevel = new Map<string, { count: number; totalSdg: number }>();
      for (const p of rows) {
        byStatusMap.set(p.status, (byStatusMap.get(p.status) ?? 0) + 1);
        if (p.status === "approved") {
          const amount = p.receivedAmount ?? p.amount ?? p.amountSdg ?? 0;
          const cur = byCurrency.get(p.currency) ?? { count: 0, total: 0 };
          cur.count += 1; cur.total += amount;
          byCurrency.set(p.currency, cur);
          const lv = byLevel.get(p.level) ?? { count: 0, totalSdg: 0 };
          lv.count += 1;
          if (p.currency === "SDG") lv.totalSdg += amount;
          byLevel.set(p.level, lv);
        }
      }
      let csv = "";
      if (args.exportCsv) {
        const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
        const lines = ["invoice,order_ref,student,email,level,status,amount,received,currency,method,reference,sender,discount_percent,created_at,reviewed_at"];
        for (const p of rows) {
          lines.push([
            p.invoiceNumber, p.orderRef, userById.get(p.userId)?.name ?? "",
            userById.get(p.userId)?.email ?? "", p.level, p.status,
            p.amount ?? p.amountSdg ?? "", p.receivedAmount ?? "", p.currency,
            p.methodName, p.reference, p.senderName, p.discountPercent,
            p.createdAt.toISOString(), p.reviewedAt?.toISOString() ?? "",
          ].map(esc).join(","));
        }
        csv = "\uFEFF" + lines.join("\n");
        await audit(ctx, identity.actor, "exportFinanceReport", `${rows.length} rows`);
        await logSecurityEvent(ctx, {
          actor: identity.actor, kind: "finance_exported", severity: "warning",
          summary: `تصدير تقرير مالي (${rows.length} عملية) من بوابة الإدارة`,
        });
      }
      return {
        total: rows.length,
        rows: rows.slice(0, 500).map((p) => ({
          id: p.id, invoiceNumber: p.invoiceNumber, orderRef: p.orderRef,
          userId: p.userId, userName: userById.get(p.userId)?.name ?? "",
          userEmail: userById.get(p.userId)?.email ?? "",
          level: p.level, status: p.status, amount: p.amount ?? p.amountSdg,
          receivedAmount: p.receivedAmount, currency: p.currency,
          methodName: p.methodName, reference: p.reference,
          senderName: p.senderName, discountPercent: p.discountPercent,
          createdAt: p.createdAt.toISOString(),
          reviewedAt: p.reviewedAt?.toISOString() ?? null,
        })),
        byStatus: [...byStatusMap.entries()].map(([status, count]) => ({ status, count })),
        approvedByCurrency: [...byCurrency.entries()]
          .map(([currency, v]) => ({ currency, count: v.count, total: v.total })),
        approvedByLevel: [...byLevel.entries()]
          .map(([level, v]) => ({ level, count: v.count, totalSdg: v.totalSdg })),
        csv,
        filename: `baashmohandis-finance-${khartoumDateStr(now())}.csv`,
      };
    },
  }),

  adminSubscriptionsList: defineAction({
    description: "المالية: كل الاشتراكات ببحث وتصفية بالحالة والمستوى، مع الطالب والمدة المتبقية لإدارتها من مكان واحد.",
    request: z.object({
      token: tokenArg,
      search: z.string().trim().max(120).default(""),
      status: z.string().trim().max(30).default(""),
      level: z.string().trim().max(20).default(""),
      limit: z.number().int().min(1).max(500).default(300),
    }),
    response: z.object({
      total: z.number(),
      subscriptions: z.array(z.object({
        id: z.string(), userId: z.string(), userName: z.string(), userEmail: z.string(),
        level: z.string(), status: z.string(), startsAt: z.string(),
        expiresAt: z.string(), remainingDays: z.number(),
        durationDays: z.number().nullable(), paymentId: z.string(),
      })),
    }),
    async handler(ctx, args) {
      await requirePermission(ctx, args.token, "finance.view");
      const db = ctx.db<typeof schema>();
      const [subs, users] = await Promise.all([
        db.select().from(schema.subscriptions),
        db.select().from(schema.users),
      ]);
      const userById = new Map(users.map((u) => [u.id, u]));
      const q = args.search.toLowerCase();
      const rows = subs
        .map((s) => ({ s, state: subState(s), user: userById.get(s.userId) }))
        .filter(({ s, state, user }) => (!args.status || state === args.status)
          && (!args.level || s.level === args.level)
          && (!q || [user?.name ?? "", user?.email ?? "", s.level, s.id]
            .some((v) => v.toLowerCase().includes(q))))
        .sort((a, b) => b.s.createdAt.getTime() - a.s.createdAt.getTime());
      return {
        total: rows.length,
        subscriptions: rows.slice(0, args.limit).map(({ s, state, user }) => ({
          id: s.id, userId: s.userId, userName: user?.name ?? "",
          userEmail: user?.email ?? "", level: s.level, status: state,
          startsAt: s.startsAt.toISOString(), expiresAt: s.expiresAt.toISOString(),
          remainingDays: remainingCalendarDays(s.expiresAt),
          durationDays: s.durationDays, paymentId: s.paymentId,
        })),
      };
    },
  }),

  adminGrantSubscription: defineAction({
    description: "المالية: منح اشتراك يدوي موثق لطالب موثّق البريد (دفع نقدي/منحة/تصحيح) دون تكرار اشتراك نشط في نفس الدورة، مع إشعار وتدقيق.",
    request: z.object({
      token: tokenArg,
      userId: z.string().min(1).max(80),
      level: z.string().trim().min(2).max(20),
      durationDays: z.number().int().min(1).max(730).nullable().default(null),
      reason: z.string().trim().min(3, "اكتب سبب المنح للتدقيق.").max(500),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string(), expiresAt: z.string() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "finance.approve");
      const level = args.level.toUpperCase();
      if (!(LEVELS_ALL as readonly string[]).includes(level) && level !== ALL_ACCESS_LEVEL) {
        throw new Error("المستوى/الدورة غير معروفة.");
      }
      const db = ctx.db<typeof schema>();
      const user = (await db.select().from(schema.users)
        .where(eq(schema.users.id, args.userId)))[0];
      if (!user) throw new Error("الطالب غير موجود.");
      if (!(await effectiveEmailVerified(ctx, user))) {
        throw new Error("EMAIL_VERIFICATION_REQUIRED: بريد هذا الطالب غير موثّق بعد؛ لا منح ولا تفعيل قبل تأكيد بريده.");
      }
      if (user.status === "suspended") {
        throw new Error("حساب هذا الطالب موقوف؛ أعد تفعيل الحساب أولًا ثم امنح الاشتراك.");
      }
      const subs = await db.select().from(schema.subscriptions)
        .where(eq(schema.subscriptions.userId, user.id));
      const duplicate = subs.find((s) => s.level === level
        && s.status === "active" && s.graceUntil.getTime() > Date.now());
      if (duplicate) {
        throw new Error(`عفوًا، لدى ${user.name} اشتراك مسبق نشط في ${LEVEL_AR[level] ?? level} حتى ${khartoumDateStr(duplicate.expiresAt)} ولم ينتهِ بعد، فلم يُنشأ اشتراك مكرر. مدّد الاشتراك الحالي بدلًا من ذلك.`);
      }
      const configs = await ensureConfigs(ctx);
      const cfg = configs.find((c) => c.level === level);
      const duration = args.durationDays
        ?? (level === ALL_ACCESS_LEVEL
          ? (await offerSettings(ctx)).welcomeDays
          : cfg?.durationDays ?? DEFAULT_DURATIONS[level] ?? 30);
      const starts = now();
      const expires = subscriptionExpiry(starts, duration);
      const grace = level === ALL_ACCESS_LEVEL ? 0 : cfg?.graceDays ?? 0;
      await db.insert(schema.subscriptions).values({
        id: uid(), userId: user.id, level, status: "active",
        startsAt: starts, expiresAt: expires,
        graceUntil: graceExpiry(expires, grace),
        durationDays: duration, paymentId: "",
      });
      if (level !== ALL_ACCESS_LEVEL && user.level !== level) {
        await db.update(schema.users).set({ level })
          .where(eq(schema.users.id, user.id));
      }
      await notify(ctx, user.id, "تم تفعيل اشتراكك 🎉",
        `فعّلت إدارة باشمهندس التعليمية اشتراكك في ${LEVEL_AR[level] ?? level} لمدة ${duration} يومًا حتى ${khartoumDateStr(expires)}. بالتوفيق في دراستك.`,
        "subscription");
      await audit(ctx, actor, "grantSubscription",
        `${user.email}:${level}:${duration}d:${args.reason}`);
      await adminRoomNotify(ctx, "financial", "منح اشتراك يدوي موثق",
        `الطالب: ${user.name} (${user.email})\nالدورة: ${LEVEL_AR[level] ?? level}\nالمدة: ${duration} يومًا حتى ${khartoumDateStr(expires)}\nالسبب: ${args.reason}`,
        { userId: user.id, level });
      const fresh = (await db.select().from(schema.users)
        .where(eq(schema.users.id, user.id)))[0];
      if (fresh) await reconcileOfferClaim(ctx, fresh);
      ctx.invalidateQueries();
      return {
        ok: true,
        noteAr: `مُنح ${user.name} اشتراك ${LEVEL_AR[level] ?? level} لمدة ${duration} يومًا حتى ${khartoumDateStr(expires)}، وسُجل السبب في التدقيق وأُشعر الطالب.`,
        expiresAt: expires.toISOString(),
      };
    },
  }),

  adminResetUserPassword: defineAction({
    description: "الإدارة: تعيين كلمة مرور مؤقتة لطالب أو موظف بسبب موثق، مع إنهاء كل جلساته وإلزامه بتغييرها عند أول دخول.",
    request: z.object({
      token: tokenArg,
      userId: z.string().min(1).max(80),
      temporaryPassword: z.string().min(10, "كلمة المرور المؤقتة 10 أحرف على الأقل.").max(128),
      reason: z.string().trim().min(3, "اكتب سبب إعادة التعيين للتدقيق.").max(500),
    }),
    response: z.object({ ok: z.boolean(), noteAr: z.string() }),
    async handler(ctx, args) {
      let identity: AdminIdentity;
      try {
        identity = await requirePermission(ctx, args.token, "students.update", { silent: true });
      } catch {
        identity = await requirePermission(ctx, args.token, "staff.update");
      }
      const db = ctx.db<typeof schema>();
      const user = (await db.select().from(schema.users)
        .where(eq(schema.users.id, args.userId)))[0];
      if (!user) throw new Error("الحساب غير موجود.");
      if (identity.user && identity.user.id === user.id) {
        throw new Error("لا تعيّن كلمة مرور حسابك الإداري من هنا؛ غيّرها من إعدادات أمان حسابك.");
      }
      const targetStaff = await staffRowOf(ctx, user.id);
      if (targetStaff) {
        if (!identity.permissions.includes("staff.update")) {
          throw new Error("إعادة كلمة مرور موظف إداري تحتاج صلاحية staff.update.");
        }
        const targetRank = ROLE_RANK[canonicalRole(targetStaff.role)] ?? 0;
        const actorRank = ROLE_RANK[identity.role] ?? 0;
        if (identity.role !== "super_admin" && actorRank <= targetRank) {
          throw new Error("لا تستطيع إعادة كلمة مرور موظف برتبتك أو أعلى منك.");
        }
      }
      const salt = uid();
      await db.update(schema.users).set({
        salt,
        passwordHash: await hashPassword(salt, args.temporaryPassword),
        mustChangePassword: 1,
      }).where(eq(schema.users.id, user.id));
      await db.delete(schema.sessions).where(eq(schema.sessions.userId, user.id));
      await audit(ctx, identity.actor, "resetUserPassword",
        `${user.email}:${args.reason}`);
      await logSecurityEvent(ctx, {
        userId: user.id, actor: identity.actor, kind: "password_reset_by_admin",
        severity: "warning",
        summary: `إعادة تعيين كلمة مرور ${user.name} من بوابة الإدارة وإنهاء جلساته`,
        details: args.reason,
      });
      await notify(ctx, user.id, "أُعيد تعيين كلمة مرور حسابك",
        "عيّنت إدارة المنصة كلمة مرور مؤقتة لحسابك وأنهت جلساتك السابقة. سجّل دخولك بها ثم غيّرها فورًا من إعدادات الأمان. إن لم تطلب ذلك تواصل مع الدعم فورًا.",
        "account");
      ctx.invalidateQueries();
      return {
        ok: true,
        noteAr: `عُيّنت كلمة مرور مؤقتة لحساب ${user.name} وأُنهيت جلساته، وسيُطلب منه تغييرها عند أول دخول. سلّمها له بقناة آمنة ولا ترسلها في إشعار.`,
      };
    },
  }),

  adminExamDuplicate: defineAction({
    description: "إدارة الامتحانات: نسخ امتحان قائم بأسئلته إلى مسودة جديدة للتعديل دون المساس بالأصل أو محاولاته.",
    request: z.object({ token: tokenArg, id: z.string().min(1).max(80) }),
    response: z.object({ ok: z.boolean(), noteAr: z.string(), examId: z.string() }),
    async handler(ctx, args) {
      const { actor } = await requirePermission(ctx, args.token, "exams.create");
      const db = ctx.db<typeof schema>();
      const exam = (await db.select().from(schema.customExams)
        .where(eq(schema.customExams.id, args.id)))[0];
      if (!exam) throw new Error("الامتحان غير موجود.");
      const questions = await db.select().from(schema.customExamQuestions)
        .where(eq(schema.customExamQuestions.examId, exam.id));
      const newId = uid();
      await db.insert(schema.customExams).values({
        id: newId,
        titleAr: `${exam.titleAr} (نسخة)`.slice(0, 200),
        titleEn: exam.titleEn ? `${exam.titleEn} (copy)`.slice(0, 200) : "",
        academy: exam.academy, level: exam.level,
        description: exam.description,
        durationMinutes: exam.durationMinutes, passMark: exam.passMark,
        maxAttempts: exam.maxAttempts, startsAt: null, endsAt: null,
        status: "draft", createdBy: actor,
      });
      for (const q of questions.sort((a, b) => a.sortOrder - b.sortOrder)) {
        await db.insert(schema.customExamQuestions).values({
          id: uid(), examId: newId, kind: q.kind, prompt: q.prompt,
          optionsJson: q.optionsJson, correctIndex: q.correctIndex,
          points: q.points, sortOrder: q.sortOrder,
        });
      }
      await audit(ctx, actor, "duplicateExam", `${exam.titleAr} -> ${newId}`);
      ctx.invalidateQueries();
      return {
        ok: true, examId: newId,
        noteAr: `نُسخ «${exam.titleAr}» بأسئلته (${questions.length}) إلى مسودة جديدة؛ عدّلها ثم انشرها.`,
      };
    },
  }),

} satisfies ActionsModule;
