// BAASHMOHANDIS AI ASSISTANT — مساعد باشمهندس الذكي (منطق نقي + عميل Cloud API)
// المساعد يجيب فقط من قاعدة معرفة حية مستمدة من بيانات المنصة (أكاديميات،
// أسعار، خصومات، دروس، مصطلحات، أسئلة إدارة) ومن بيانات الطالب نفسه بعد
// التحقق من هويته. لا اختراع أسعار أو سياسات، ولا صلاحية اعتماد دفع أو منح
// اشتراك أو تعديل درجات أو خصومات. القناة العامة منفصلة تمامًا عن المحادثات
// الخاصة، والنشر فيها يدوي من تطبيق واتساب فقط.

export const ASSISTANT_TOPICS = [
  "general", "academies", "registration", "pricing", "discounts",
  "lessons", "exams_homework", "payment_status", "subscription_status",
  "referrals_rewards", "technical", "refund", "grades", "complaint", "faq",
] as const;
export type AssistantTopic = (typeof ASSISTANT_TOPICS)[number];

export const TOPIC_AR: Record<string, string> = {
  general: "عام والتعريف بالمنصة",
  academies: "الأكاديميات والكورسات المناسبة",
  registration: "التسجيل والدخول وربط الرقم",
  pricing: "الأسعار والاشتراكات",
  discounts: "الخصومات والعروض",
  lessons: "الدروس والمحتوى التعليمي",
  exams_homework: "الامتحانات والواجبات",
  payment_status: "حالة طلب الدفع (شخصي)",
  subscription_status: "حالة الاشتراك (شخصي)",
  referrals_rewards: "الإحالات والمكافآت",
  technical: "مشكلات تقنية",
  refund: "الاسترداد",
  grades: "الدرجات والنتائج",
  complaint: "شكوى أو اعتراض",
  faq: "أسئلة شائعة",
};

// مواضيع حساسة افتراضيًا: تُحال للدعم البشري ما لم تفعّل الإدارة الرد الآلي
export const DEFAULT_TOPIC_MODE: Record<string, "auto" | "handoff"> = {
  general: "auto", academies: "auto", registration: "auto", pricing: "auto",
  discounts: "auto", lessons: "auto", exams_homework: "auto",
  payment_status: "auto", subscription_status: "auto",
  referrals_rewards: "auto", technical: "auto", faq: "auto",
  refund: "handoff", grades: "handoff", complaint: "handoff",
};

const TOPIC_RULES: [AssistantTopic, string[]][] = [
  ["refund", ["استرداد", "أرجع فلوسي", "ارجع فلوسي", "رجع لي", "refund", "money back"]],
  ["complaint", ["شكوى", "اشتكي", "أشتكي", "complaint", "زعلان", "ما راضي", "ظلم"]],
  ["grades", ["درجتي", "نتيجتي", "علامتي", "grade", "my score", "my result", "غيروا الدرجة", "تعديل درجة"]],
  ["payment_status", ["دفعت", "حالة الدفع", "طلب الدفع", "الإيصال وصل", "الايصال وصل", "payment status", "did you receive", "وصل الدفع", "اعتمدتوا الدفع", "اعتمدتو"]],
  ["subscription_status", ["اشتراكي", "متى ينتهي", "متين بينتهي", "بينتهي متين", "أيام متبقية", "ايام متبقية", "my subscription", "expiry", "expire", "مفعّل اشتراكي", "مفعل اشتراكي"]],
  ["pricing", ["سعر", "بكم", "بى كم", "كم الرسوم", "الرسوم", "price", "how much", "cost", "تكلفة", "الاشتراك بكم"]],
  ["discounts", ["خصم", "عرض", "discount", "offer", "ترحيبي", "69", "خصم دائم"]],
  ["referrals_rewards", ["إحالة", "احالة", "مكافأة", "مكافاة", "ادعو", "أدعو", "referral", "reward", "كودي"]],
  ["registration", ["أسجل", "اسجل", "تسجيل", "إنشاء حساب", "انشاء حساب", "register", "sign up", "تسجيل الدخول", "login", "كلمة المرور", "نسيت", "ربط رقمي", "اربط رقمي"]],
  ["exams_homework", ["امتحان", "اختبار نهائي", "واجب", "exam", "homework", "ملحق", "شهادة"]],
  ["technical", ["ما بيفتح", "ما بفتح", "لا يعمل", "مشكلة", "خطأ", "error", "bug", "الصوت", "تسجيل صوتي", "ما بيشتغل", "ما بشتغل", "تعطل"]],
  ["lessons", ["درس", "شرح", "اشرح", "معنى", "قاعدة", "مصطلح", "lesson", "explain", "meaning", "grammar", "كلمة"]],
  ["academies", ["أكاديمية", "اكاديمية", "تساهيل", "العميقة", "الأساسيات", "الاساسيات", "كورس", "دورة", "academy", "course", "تخصص", "كلية", "أي كورس", "اي كورس", "يناسبني"]],
];

export function classifyTopic(text: string): AssistantTopic {
  const t = ` ${text.toLowerCase()} `;
  for (const [topic, words] of TOPIC_RULES) {
    if (words.some((w) => t.includes(w.toLowerCase()))) return topic;
  }
  return "general";
}

export function detectLanguage(text: string): "ar" | "en" {
  const arabic = (text.match(/[\u0600-\u06FF]/g) ?? []).length;
  const latin = (text.match(/[a-zA-Z]/g) ?? []).length;
  return latin > arabic * 1.5 ? "en" : "ar";
}

export const isGreeting = (text: string) =>
  /^(السلام|سلام|مرحب|هلا|أهلا|اهلا|صباح|مساء|hi\b|hello\b|hey\b)/i.test(text.trim());

export const wantsHuman = (text: string) =>
  /(موظف|إنسان|انسان|دعم بشري|كلم الإدارة|كلم الادارة|human|agent|support team)/i.test(text);

export const wantsDetail = (text: string) =>
  /(بالتفصيل|تفصيل|اشرح أكثر|اشرح اكتر|more detail|in detail|explain more)/i.test(text);

/** تطبيع نص للبحث في قاعدة المعرفة (عربي/إنجليزي) */
export function normalizeSearch(text: string): string {
  return text.toLowerCase()
    .replace(/[ً-ٰٟ]/g, "")
    .replace(/[إأآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .replace(/[^a-z0-9\u0600-\u06FF\s]/g, " ")
    .replace(/\s+/g, " ").trim();
}

const STOP = new Set(["ما", "هي", "هو", "في", "من", "إلى", "الى", "عن", "على", "أن", "ان",
  "the", "a", "an", "is", "are", "to", "of", "in", "for", "how", "what", "can", "i",
  "كيف", "متى", "متين", "وين", "شنو", "عايز", "داير", "أريد", "اريد", "لو", "سمحت"]);

export function searchTokens(text: string): string[] {
  return [...new Set(normalizeSearch(text).split(" ")
    .filter((w) => w.length >= 2 && !STOP.has(w)))].slice(0, 14);
}

/** درجة تطابق وثيقة معرفة مع سؤال الطالب */
export function matchScore(tokens: string[], haystack: string): number {
  const hay = normalizeSearch(haystack);
  let score = 0;
  for (const tok of tokens) {
    if (hay.includes(tok)) score += tok.length >= 5 ? 3 : 2;
  }
  return score;
}

export const maskSecret = (value: string) =>
  value ? `••••••••${value.slice(-4)}` : "";

// بوت واتساب الخاص وعميل Cloud API حُذفا من المنصة بقرار المالك
// (2026-12-28): لا إرسال ولا استقبال ولا ربط أرقام. تبقى قناة واتساب
// العامة ورقم الدعم اليدوي والمساعد داخل المنصة فقط.
