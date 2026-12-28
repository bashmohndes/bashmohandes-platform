// BAASHMOHANDIS SMART NOTIFICATION CENTER + AI NOTIFICATION BOT (منطق نقي)
// البوت هنا محرك تصنيف واستهداف وتخصيص وقواعد إرسال حتمي يعمل على بيانات
// قاعدة البيانات الموثوقة فقط: لا يخترع دفعًا أو اشتراكًا أو عرضًا، ولا يملك
// صلاحية تعديل مدفوعات أو منح اشتراكات. صياغة الذكاء الاصطناعي اختيارية
// في طبقة الإجراءات وتُبقي المتغيرات كما هي.
// القنوات الخارجية لا تُعتبر مرسلة أبدًا قبل ربط مزود رسمي واختباره فعليًا.

export const NOTIF_CATEGORIES = [
  "account", "payment", "subscription", "course", "exam",
  "rewards", "referral", "promotional", "announcement", "security",
] as const;
export type NotifCategory = (typeof NOTIF_CATEGORIES)[number];

export const CATEGORY_AR: Record<string, string> = {
  account: "إشعارات الحساب Account",
  payment: "إشعارات الدفع Payment",
  subscription: "إشعارات الاشتراك Subscription",
  course: "إشعارات الدورات Course",
  exam: "إشعارات الامتحانات Exam",
  rewards: "إشعارات المكافآت Rewards",
  referral: "إشعارات الإحالات Referral",
  promotional: "إشعارات ترويجية Promotional",
  announcement: "إعلانات عامة General Announcements",
  security: "إشعارات الأمان Security",
};

export const EVENT_CATEGORY: Record<string, NotifCategory> = {
  account_created: "account",
  registration_accepted: "account",
  role: "account",
  payment_received: "payment",
  payment_confirmed: "payment",
  payment_rejected: "payment",
  payment_under_review: "payment",
  account_activated: "subscription",
  level_ending_soon: "subscription",
  level_expired: "subscription",
  subscription_frozen: "subscription",
  subscription: "subscription",
  subscription_renewed: "subscription",
  welcome_activated: "subscription",
  welcome_ending_soon: "subscription",
  welcome_expired: "subscription",
  new_level_opened: "course",
  new_assignment: "course",
  course_update: "course",
  final_exam_ready: "exam",
  exam_passed: "exam",
  exam_failed: "exam",
  level_completed: "rewards",
  discount_received: "rewards",
  referral_registered: "referral",
  referral_payment_pending: "referral",
  referral_approved: "referral",
  referral_milestone: "referral",
  referral_reward_available: "rewards",
  referral_reward_redeemed: "rewards",
  referral_refund_requested: "payment",
  referral_refund_decision: "payment",
  announcement: "announcement",
  platform_update: "announcement",
  support_ticket_created: "account",
  support_ticket_reply: "account",
  support_ticket_status: "account",
  new_offer: "promotional",
  password_reset: "security",
  security_alert: "security",
};

// أحداث ضرورية للخدمة: لا تخضع لتفضيلات التسويق/الإعلانات، وبريدها معاملة
// خدمية (transactional) لا تسويق. واتساب يظل مشروطًا بموافقة الطالب دائمًا.
export const ESSENTIAL_EVENTS = new Set([
  "payment_confirmed", "payment_rejected", "account_activated",
  "welcome_activated", "level_expired", "welcome_expired",
  "subscription_frozen", "password_reset", "security_alert",
]);

const KEYWORD_RULES: [NotifCategory, string[]][] = [
  ["security", ["كلمة المرور", "password", "أمان", "تسجيل دخول مشبوه", "security"]],
  ["payment", ["دفع", "إيصال", "بنكك", "payment", "receipt", "استرداد", "refund"]],
  ["exam", ["امتحان", "اختبار نهائي", "exam", "نتيجة الاختبار"]],
  ["referral", ["إحالة", "ادعُ", "referral", "صديقك المدعو"]],
  ["promotional", ["عرض جديد", "عرض خصم", "خصومات", "تخفيض", "offer", "promo"]],
  ["rewards", ["مكافأة", "خصم", "كوبون", "reward", "شهادة"]],
  ["subscription", ["اشتراك", "ينتهي", "انتهى", "تجديد", "subscription", "expir"]],
  ["course", ["درس", "دورة جديدة", "واجب", "كورس", "course", "lesson", "تخصص"]],
  ["account", ["حساب", "تسجيل", "account", "register"]],
];

/** تصنيف البوت: حدث معروف أولًا، ثم كلمات مفتاحية، ثم إعلان عام. */
export function classifyNotification(eventKey: string, title = "", body = ""): NotifCategory {
  const known = EVENT_CATEGORY[eventKey];
  if (known) return known;
  const text = `${title} ${body}`.toLowerCase();
  for (const [category, words] of KEYWORD_RULES) {
    if (words.some((w) => text.includes(w.toLowerCase()))) return category;
  }
  return "announcement";
}

/** اقتراح تصنيف لنص حر تكتبه الإدارة (معاينة قبل الإرسال). */
export function suggestCategory(title: string, body: string): NotifCategory {
  return classifyNotification("", title, body);
}

export interface NotifPrefs {
  educational: boolean;
  subscriptionPayment: boolean;
  announcementsOffers: boolean;
  marketing: boolean;
}
export const DEFAULT_PREFS: NotifPrefs = {
  educational: true, subscriptionPayment: true,
  announcementsOffers: true, marketing: false,
};

export interface ChannelUser {
  email: string; phone: string;
  emailOptIn: number; smsOptIn: number; whatsappOptIn: number;
}

export type ProviderState = "not_configured" | "configured_unverified" | "channel_ready_manual" | "connected";
export interface ProviderStatus {
  email: { state: ProviderState; provider: string; from: string; domainVerified: boolean; noteAr: string };
  whatsapp: { state: ProviderState; businessNumber: string; phoneNumberId: string; templateNamespace: string; noteAr: string };
  channel: { state: ProviderState; name: string; url: string; noteAr: string };
}

/**
 * حالة المزودين من إعدادات الإدارة. مفتاح Brevo سرّي في إعدادات الخادم
 * فقط: هنا نقرأ وجوده وحالة اختباره دون إرجاع قيمته لأي واجهة.
 */
export function providerStatus(s: Record<string, string>): ProviderStatus {
  const emailProvider = (s.email_provider ?? "").trim();
  const emailFrom = (s.email_from ?? "").trim();
  const domainVerified = s.email_domain_verified === "1";
  // Brevo هو مزود البريد الفعلي: مفتاح API + بريد مرسل من الإدارة،
  // و«متصل» فقط بعد نجاح إرسال فعلي (اختبار أو رسالة حقيقية).
  // بريد المرسل: إعدادات الإدارة، ثم BREVO_FROM_EMAIL، ثم المرسل
  // الموثّق الافتراضي — حتى لا تبقى قاعدة جديدة فارغة queued_not_configured
  // رغم وجود BREVO_API_KEY في متغيرات البيئة.
  const brevoSenderEmail = (s.brevo_sender_email ?? "").trim()
    || (process.env.BREVO_FROM_EMAIL ?? "").trim() || "yaserwd65@gmail.com";
  const brevoConfigured = Boolean((process.env.BREVO_API_KEY || s.brevo_api_key || "").trim()
    && brevoSenderEmail);
  const brevoConnected = brevoConfigured && s.brevo_connection_status === "connected";
  const brevoError = brevoConfigured && s.brevo_connection_status === "error";
  const waNumber = (s.whatsapp_business_number ?? "").trim();
  const waPhoneId = (s.whatsapp_phone_number_id ?? "").trim();
  void waNumber; void waPhoneId;
  const channelUrl = (s.whatsapp_channel_url ?? "").trim();
  const storedChannelName = (s.whatsapp_channel_name ?? "").trim();
  // الاسم الذي اعتمدته الإدارة للقناة؛ القيمة الافتراضية القديمة تُعرض بالاسم الجديد
  const channelName = !storedChannelName || storedChannelName === "BAASHMOHANDIS EDUCATION"
    ? "منصة باشمهندس التعليمية 🎓" : storedChannelName;
  return {
    email: {
      state: brevoConnected ? "connected"
        : brevoConfigured || (emailProvider && emailFrom) ? "configured_unverified"
        : "not_configured",
      provider: brevoConfigured ? "Brevo" : emailProvider,
      from: brevoConfigured ? brevoSenderEmail : emailFrom,
      domainVerified,
      noteAr: brevoConnected
        ? "Brevo مربوط ومختبر بإرسال فعلي ناجح: رموز OTP وتأكيدات الحساب والدفع وإشعارات البريد تُرسل عبر Brevo Transactional Email وتُسجل نتيجتها بصدق."
        : brevoError
          ? "إعدادات Brevo محفوظة لكن آخر محاولة إرسال فشلت (راجع نتيجة الاختبار في إعدادات Brevo): ستُحاول المنصة الإرسال فعليًا وتسجل الفشل بصدق، ولن تُعتبر أي رسالة مرسلة قبل نجاحها."
          : brevoConfigured
            ? "إعدادات Brevo محفوظة (مفتاح API وبريد مرسل) ولم تُختبر بعد: اضغط «اختبار إرسال Brevo» للتأكد الآن، وستُحاول المنصة إرسال كل بريد فعليًا وتسجل نتيجته بصدق."
            : emailProvider && emailFrom
              ? "بيانات مزود بريد قديمة محفوظة دون مفتاح Brevo: الرسائل في الانتظار ولن تُعتبر مرسلة حتى إدخال مفتاح Brevo API وبريد المرسل في إعدادات Brevo ونجاح اختبار إرسال."
              : "مزود البريد غير مربوط بعد: أدخل مفتاح Brevo API وبريد المرسل من إعدادات Brevo في الإدارة. حتى ذلك الحين تُجهز رسائل البريد وتُسجل في الانتظار، والإشعار داخل المنصة يصل فورًا.",
    },
    whatsapp: {
      // بوت واتساب الخاص أُزيل من المنصة بقرار المالك (2026-12-28):
      // لا رسائل واتساب آلية، والإشعارات داخل المنصة وبالبريد فقط،
      // وقناة واتساب العامة منفصلة وتُدار يدويًا من تطبيق واتساب.
      state: "not_configured",
      businessNumber: "", phoneNumberId: "",
      templateNamespace: "",
      noteAr: "بوت واتساب الخاص أُزيل من المنصة: إشعاراتك تصلك داخل المنصة وبالبريد الإلكتروني، وإعلانات المنصة العامة في قناة واتساب الرسمية.",
    },
    channel: {
      state: channelUrl ? "channel_ready_manual" : "not_configured",
      name: channelName, url: channelUrl,
      noteAr: channelUrl
        ? "رابط القناة محفوظ. المنصة تجهز نص الإعلان وتسجله؛ النشر الفعلي يتم من تطبيق واتساب ثم تؤكده الإدارة هنا حتى لا ندّعي نشرًا لم يحدث."
        : "قناة واتساب الرسمية غير مربوطة بعد: أنشئ قناة «منصة باشمهندس التعليمية 🎓» من تطبيق واتساب والصق رابطها في إعداد «قناة باشمهندس الرسمية». القناة للإعلانات العامة فقط، لا لبيانات الطلاب الشخصية، والنشر فيها يدوي.",
    },
  };
}

export interface ChannelDecision {
  status: string;
  error: string;
  contact: string;
}

/**
 * قرار قناة واحدة لطالب واحد: موافقة القناة + تفضيلات التصنيف + حالة المزود.
 * لا حالة sent/delivered لقناة خارجية قبل مزود حقيقي مختبر.
 */
export function decideChannel(args: {
  channel: string; category: NotifCategory; eventKey: string;
  user: ChannelUser; prefs: NotifPrefs; providers: ProviderStatus;
}): ChannelDecision {
  const { channel, category, eventKey, user, prefs, providers } = args;
  const essential = ESSENTIAL_EVENTS.has(eventKey) || category === "security";
  const contact = channel === "email" ? user.email
    : channel === "whatsapp" || channel === "sms" ? user.phone : "";

  // تفضيلات التصنيف (الضروري للخدمة يتجاوزها، التسويق لا يتجاوز شيئًا)
  if (!essential) {
    if (category === "promotional" && !prefs.marketing) {
      return { status: "skipped_no_consent", error: "الطالب أوقف الرسائل التسويقية.", contact };
    }
    if (category === "announcement" && !prefs.announcementsOffers) {
      return { status: "skipped_preference", error: "الطالب أوقف الإعلانات والعروض.", contact };
    }
    if ((category === "course" || category === "exam") && !prefs.educational) {
      return { status: "skipped_preference", error: "الطالب أوقف الإشعارات التعليمية.", contact };
    }
    if ((category === "subscription" || category === "payment") && !prefs.subscriptionPayment) {
      return { status: "skipped_preference", error: "الطالب أوقف إشعارات الاشتراك والدفع غير الضرورية.", contact };
    }
    if (category === "promotional" && !prefs.announcementsOffers) {
      return { status: "skipped_preference", error: "الطالب أوقف الإعلانات والعروض.", contact };
    }
  }

  if (channel === "in_app") return { status: "delivered", error: "", contact: "" };

  // موافقة القناة: واتساب/SMS دائمًا بموافقة صريحة؛ بريد المعاملات الضرورية خدمي
  if (channel === "whatsapp" && user.whatsappOptIn !== 1) {
    return { status: "skipped_no_consent", error: "الطالب لم يوافق على رسائل واتساب.", contact };
  }
  if (channel === "sms" && user.smsOptIn !== 1) {
    return { status: "skipped_no_consent", error: "الطالب لم يوافق على رسائل SMS.", contact };
  }
  if (channel === "email" && user.emailOptIn !== 1 && !essential) {
    return { status: "skipped_no_consent", error: "الطالب لم يوافق على إشعارات البريد.", contact };
  }
  if (category === "promotional" && channel !== "in_app"
    && ((channel === "email" && user.emailOptIn !== 1)
      || (channel === "whatsapp" && user.whatsappOptIn !== 1))) {
    return { status: "skipped_no_consent", error: "لا موافقة تسويقية على هذه القناة.", contact };
  }

  // وجهة مفقودة = فشل حقيقي قابل لإعادة المحاولة بعد تحديث بيانات الطالب
  if (!contact.trim()) {
    return {
      status: "failed",
      error: channel === "email" ? "لا بريد إلكتروني مسجل للطالب." : "لا رقم هاتف مسجل للطالب.",
      contact,
    };
  }

  const state = channel === "email" ? providers.email.state
    : channel === "whatsapp" ? providers.whatsapp.state : "not_configured";
  if (state === "connected") {
    return { status: "ready_to_send", error: "", contact };
  }
  if (state === "not_configured") {
    return {
      status: "queued_not_configured",
      error: "في الانتظار Pending: مزود الإرسال الخارجي غير مربوط فعليًا بعد، فلم تُرسل الرسالة ولم تُعتبر مرسلة.",
      contact,
    };
  }
  return {
    status: "queued_provider_unverified",
    error: "في الانتظار Pending: بيانات المزود محفوظة لكن الربط لم يُختبر برسالة فعلية بعد، فلم تُعتبر الرسالة مرسلة.",
    contact,
  };
}

/** قنوات افتراضية حسب التصنيف عندما لا تحددها الإدارة/القالب. */
export function defaultChannelsFor(category: NotifCategory): string[] {
  switch (category) {
    case "payment": case "security": case "subscription": case "account":
      return ["in_app", "email"];
    case "promotional":
      return ["in_app", "email"];
    default:
      return ["in_app", "email"];
  }
}

// سياسة إعادة المحاولة: 3 محاولات بفواصل متزايدة، ثم تتوقف وتظهر للإدارة
export const MAX_DELIVERY_ATTEMPTS = 3;
export const RETRY_BACKOFF_HOURS = [1, 6, 24];
export function nextRetryAt(attempts: number, from = new Date()): Date | null {
  if (attempts >= MAX_DELIVERY_ATTEMPTS) return null;
  const hours = RETRY_BACKOFF_HOURS[Math.min(attempts - 1, RETRY_BACKOFF_HOURS.length - 1)] ?? 24;
  return new Date(from.getTime() + hours * 3600000);
}

// الأكاديميات الثلاث ومستويات كل واحدة (للاستهداف والتخصيص)
export const ACADEMY_LEVELS: Record<string, string[]> = {
  basic: ["KIDS", "A1", "A2", "B1", "B2", "C1", "C2", "MED"],
  tasahil: ["TASAHIL"],
  deep: ["DEEP"],
};
export const ACADEMY_AR: Record<string, string> = {
  basic: "Basic English Academy — الأساسيات",
  tasahil: "Tasahil Scientific Academy — تساهيل العلمي",
  deep: "Deep English Academy — الإنجليزية العميقة",
};
