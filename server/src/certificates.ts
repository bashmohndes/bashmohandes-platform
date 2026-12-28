// BAASHMOHANDIS CERTIFICATE MANAGEMENT SYSTEM — منطق نقي قابل للاختبار:
// بيانات الأكاديميات/المستويات، قالب الشهادة الافتراضي، متطلبات الاستحقاق
// لكل مستوى، وتقييم الاستحقاق من مقاييس حقيقية يجلبها الخادم من قاعدة
// البيانات. لا يعتمد على أي مدخل من الطالب في تحديد صاحب الشهادة أو نتيجته.

export const CERT_LEVELS = [
  "KIDS", "A1", "A2", "B1", "B2", "C1", "C2", "MED", "TASAHIL", "DEEP",
] as const;
export type CertLevel = (typeof CERT_LEVELS)[number];
export const ACADEMY_BASIC_LEVEL = "ACADEMY_BASIC";
export const BASIC_CERT_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

export interface CertLevelMeta {
  academyAr: string; academyEn: string;
  courseAr: string; courseEn: string;
  levelAr: string; levelEn: string;
}

const BASIC_ACADEMY = {
  academyAr: "أكاديمية الإنجليزية الأساسية",
  academyEn: "Basic English Academy",
};

export const CERT_LEVEL_META: Record<string, CertLevelMeta> = {
  KIDS: { ...BASIC_ACADEMY, courseAr: "إنجليزي الأطفال", courseEn: "English for Kids", levelAr: "إنجليزي الأطفال KIDS", levelEn: "Kids English (KIDS)" },
  A1: { ...BASIC_ACADEMY, courseAr: "الإنجليزية العامة", courseEn: "General English", levelAr: "المبتدئ A1", levelEn: "Beginner A1" },
  A2: { ...BASIC_ACADEMY, courseAr: "الإنجليزية العامة", courseEn: "General English", levelAr: "الأساسي A2", levelEn: "Elementary A2" },
  B1: { ...BASIC_ACADEMY, courseAr: "الإنجليزية العامة", courseEn: "General English", levelAr: "المتوسط B1", levelEn: "Intermediate B1" },
  B2: { ...BASIC_ACADEMY, courseAr: "الإنجليزية العامة", courseEn: "General English", levelAr: "فوق المتوسط B2", levelEn: "Upper-Intermediate B2" },
  C1: { ...BASIC_ACADEMY, courseAr: "الإنجليزية العامة", courseEn: "General English", levelAr: "المتقدم C1", levelEn: "Advanced C1" },
  C2: { ...BASIC_ACADEMY, courseAr: "الإنجليزية العامة", courseEn: "General English", levelAr: "الإتقان C2", levelEn: "Proficiency C2" },
  MED: { ...BASIC_ACADEMY, courseAr: "الإنجليزي الطبي", courseEn: "Medical English", levelAr: "الإنجليزي الطبي MED", levelEn: "Medical English (MED)" },
  TASAHIL: {
    academyAr: "أكاديمية تساهيل العلمي", academyEn: "Tasahil Scientific Academy",
    courseAr: "الإنجليزية الجامعية والتخصصية", courseEn: "University & Specialised English",
    levelAr: "إكمال برنامج تساهيل العلمي", levelEn: "Tasahil Scientific Programme Completion",
  },
  DEEP: {
    academyAr: "أكاديمية الإنجليزية العميقة", academyEn: "Deep English Academy",
    courseAr: "الإنجليزية العميقة", courseEn: "Deep English",
    levelAr: "إكمال برنامج الإنجليزية العميقة", levelEn: "Deep English Programme Completion",
  },
  [ACADEMY_BASIC_LEVEL]: {
    ...BASIC_ACADEMY,
    courseAr: "الإنجليزية العامة — جميع المستويات A1 إلى C2",
    courseEn: "General English — All Levels A1 to C2",
    levelAr: "إكمال أكاديمية الإنجليزية الأساسية بالكامل",
    levelEn: "Basic English Academy — Full Completion",
  },
};

export const certLevelMeta = (level: string): CertLevelMeta =>
  CERT_LEVEL_META[level] ?? {
    academyAr: "منصة باشمهندس التعليمية", academyEn: "Bashmohandis Educational Platform",
    courseAr: level, courseEn: level, levelAr: level, levelEn: level,
  };

// ---------- قالب الشهادة (تعدّله الإدارة، ويُحفظ في إعدادات المنصة) ----------
export interface CertificateTemplate {
  platformNameAr: string;
  platformNameEn: string;
  titleEn: string;
  titleAr: string;
  certifyAr: string;
  certifyEn: string;
  bodyAr: string;
  bodyEn: string;
  footerAr: string;
  signatoryName: string;
  signatoryTitleAr: string;
  signatoryTitleEn: string;
  primaryColor: string;
  accentColor: string;
  paperColor: string;
  fontFamily: "kufi" | "naskh" | "serif";
  verifyBaseUrl: string;
  logoBlobKey: string;
  signatureBlobKey: string;
  stampBlobKey: string;
  version: number;
}

export const DEFAULT_CERT_TEMPLATE: CertificateTemplate = {
  platformNameAr: "باشمهندس التعليمية",
  platformNameEn: "Bashmohandis Educational Platform",
  titleEn: "CERTIFICATE OF COMPLETION",
  titleAr: "شهادة إكمال مستوى",
  certifyAr: "تشهد منصة باشمهندس التعليمية بأن",
  certifyEn: "This is to certify that",
  bodyAr: "قد أكمل بنجاح متطلبات {level} ضمن {course} في {academy}، واستوفى شروط الإكمال المعتمدة في المنصة.",
  bodyEn: "has successfully completed the requirements of {level} in {course} at {academy}.",
  footerAr: "شهادة إكمال داخل منصة باشمهندس التعليمية، وليست شهادة جامعية أو اعتمادًا أكاديميًا خارجيًا.",
  signatoryName: "إدارة منصة باشمهندس التعليمية",
  signatoryTitleAr: "الإدارة المعتمدة",
  signatoryTitleEn: "Authorised Administration",
  primaryColor: "#0a4a30",
  accentColor: "#c9a227",
  paperColor: "#fffdf4",
  fontFamily: "kufi",
  verifyBaseUrl: "",
  logoBlobKey: "",
  signatureBlobKey: "",
  stampBlobKey: "",
  version: 1,
};

const hexColor = (v: unknown, fallback: string): string =>
  typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v.trim()) ? v.trim().toLowerCase() : fallback;

export function parseCertTemplate(raw: string): CertificateTemplate {
  if (!raw) return { ...DEFAULT_CERT_TEMPLATE };
  try {
    const p = JSON.parse(raw) as Partial<CertificateTemplate>;
    const str = (v: unknown, fallback: string, max = 600): string =>
      typeof v === "string" && v.trim() ? v.trim().slice(0, max) : fallback;
    return {
      platformNameAr: str(p.platformNameAr, DEFAULT_CERT_TEMPLATE.platformNameAr, 120),
      platformNameEn: str(p.platformNameEn, DEFAULT_CERT_TEMPLATE.platformNameEn, 160),
      titleEn: str(p.titleEn, DEFAULT_CERT_TEMPLATE.titleEn, 120),
      titleAr: str(p.titleAr, DEFAULT_CERT_TEMPLATE.titleAr, 120),
      certifyAr: str(p.certifyAr, DEFAULT_CERT_TEMPLATE.certifyAr, 200),
      certifyEn: str(p.certifyEn, DEFAULT_CERT_TEMPLATE.certifyEn, 200),
      bodyAr: str(p.bodyAr, DEFAULT_CERT_TEMPLATE.bodyAr),
      bodyEn: str(p.bodyEn, DEFAULT_CERT_TEMPLATE.bodyEn),
      footerAr: typeof p.footerAr === "string" ? p.footerAr.trim().slice(0, 400) : DEFAULT_CERT_TEMPLATE.footerAr,
      signatoryName: str(p.signatoryName, DEFAULT_CERT_TEMPLATE.signatoryName, 120),
      signatoryTitleAr: str(p.signatoryTitleAr, DEFAULT_CERT_TEMPLATE.signatoryTitleAr, 120),
      signatoryTitleEn: str(p.signatoryTitleEn, DEFAULT_CERT_TEMPLATE.signatoryTitleEn, 160),
      primaryColor: hexColor(p.primaryColor, DEFAULT_CERT_TEMPLATE.primaryColor),
      accentColor: hexColor(p.accentColor, DEFAULT_CERT_TEMPLATE.accentColor),
      paperColor: hexColor(p.paperColor, DEFAULT_CERT_TEMPLATE.paperColor),
      fontFamily: p.fontFamily === "naskh" || p.fontFamily === "serif" ? p.fontFamily : "kufi",
      verifyBaseUrl: typeof p.verifyBaseUrl === "string" ? p.verifyBaseUrl.trim().slice(0, 500) : "",
      logoBlobKey: typeof p.logoBlobKey === "string" ? p.logoBlobKey.slice(0, 300) : "",
      signatureBlobKey: typeof p.signatureBlobKey === "string" ? p.signatureBlobKey.slice(0, 300) : "",
      stampBlobKey: typeof p.stampBlobKey === "string" ? p.stampBlobKey.slice(0, 300) : "",
      version: Number.isFinite(p.version) && (p.version ?? 0) > 0 ? Math.floor(p.version as number) : 1,
    };
  } catch {
    return { ...DEFAULT_CERT_TEMPLATE };
  }
}

export const fillTemplateText = (text: string, vars: Record<string, string>): string =>
  text.replace(/\{(academy|course|level|student)\}/g, (_, k: string) => vars[k] ?? "");

// ---------- متطلبات الاستحقاق لكل مستوى (تخصّصها الإدارة) ----------
export interface CertificateRequirement {
  level: string;
  enabled: boolean;
  requireLessons: boolean;
  lessonsPercent: number;
  requireHomework: boolean;
  homeworkPercent: number;
  requireFinalExam: boolean;
  /** null = درجة نجاح المستوى المضبوطة في إعدادات الرسوم/الامتحان */
  minScore: number | null;
  requireProject: boolean;
  projectMinScore: number;
}

export function defaultCertRequirement(level: string): CertificateRequirement {
  const basic = level !== "TASAHIL" && level !== "DEEP";
  return {
    level,
    enabled: true,
    requireLessons: true,
    lessonsPercent: 100,
    // الواجبات الإلزامية موجودة فعليًا في مستويات الأساسيات فقط؛
    // تساهيل والعميقة تقييمهما داخل الدروس والمشروعات.
    requireHomework: basic,
    homeworkPercent: 100,
    // الامتحان النهائي الرسمي ذو الأقسام الستة خاص بالأساسيات؛
    // لا يُشترط امتحان غير موجود في تساهيل/العميقة.
    requireFinalExam: basic,
    minScore: null,
    requireProject: false,
    projectMinScore: 60,
  };
}

// ---------- تقييم الاستحقاق من مقاييس قاعدة البيانات ----------
export interface CertMetrics {
  totalLessons: number;
  completedLessons: number;
  totalHomework: number;
  approvedHomework: number;
  finalExamPassed: boolean;
  finalScore: number | null;
  projectDone: boolean;
  projectScore: number | null;
}

export interface CertCheck {
  key: "lessons" | "homework" | "finalExam" | "minScore" | "project";
  labelAr: string;
  labelEn: string;
  required: boolean;
  done: boolean;
  detailAr: string;
}

export interface CertEligibility {
  eligible: boolean;
  /** Level Completed عند تحقق كل الشروط المطلوبة */
  state: "level_completed" | "in_progress" | "not_started" | "disabled";
  checks: CertCheck[];
  remainingAr: string[];
}

const pctOf = (done: number, total: number): number =>
  total > 0 ? Math.floor((done / total) * 100) : 0;

export function evaluateCertEligibility(
  req: CertificateRequirement,
  m: CertMetrics,
  passMark: number,
): CertEligibility {
  const minScore = req.minScore ?? passMark;
  const lessonsPct = pctOf(m.completedLessons, m.totalLessons);
  const homeworkPct = pctOf(m.approvedHomework, m.totalHomework);
  const checks: CertCheck[] = [
    {
      key: "lessons",
      labelAr: "إكمال الدروس الإلزامية", labelEn: "Mandatory lessons",
      required: req.requireLessons,
      done: m.totalLessons > 0 && lessonsPct >= req.lessonsPercent,
      detailAr: m.totalLessons > 0
        ? `أكملت ${m.completedLessons} من ${m.totalLessons} درسًا (${lessonsPct}%) والمطلوب ${req.lessonsPercent}%`
        : "لا دروس منشورة لهذا المستوى بعد",
    },
    {
      key: "homework",
      labelAr: "إكمال الواجبات الإلزامية واعتمادها", labelEn: "Mandatory homework",
      required: req.requireHomework,
      done: m.totalHomework > 0 && homeworkPct >= req.homeworkPercent,
      detailAr: m.totalHomework > 0
        ? `اعتمدت ${m.approvedHomework} من ${m.totalHomework} واجبًا (${homeworkPct}%) والمطلوب ${req.homeworkPercent}%`
        : "لا واجبات إلزامية مسجلة لهذا المستوى",
    },
    {
      key: "finalExam",
      labelAr: "اجتياز الاختبار النهائي", labelEn: "Final exam",
      required: req.requireFinalExam,
      done: m.finalExamPassed,
      detailAr: m.finalExamPassed
        ? `اجتزت الاختبار النهائي${m.finalScore !== null ? ` بنتيجة ${m.finalScore}/100` : ""}`
        : "لم تجتز الاختبار النهائي بعد",
    },
    {
      key: "minScore",
      labelAr: "تحقيق الحد الأدنى للدرجة", labelEn: "Minimum score",
      required: req.requireFinalExam,
      done: m.finalScore !== null && m.finalScore >= minScore,
      detailAr: m.finalScore !== null
        ? `نتيجتك ${m.finalScore}/100 والحد الأدنى ${minScore}`
        : `الحد الأدنى المطلوب ${minScore}/100`,
    },
    {
      key: "project",
      labelAr: "استيفاء المشروع العملي", labelEn: "Practical project",
      required: req.requireProject,
      done: m.projectDone && (m.projectScore === null || m.projectScore >= req.projectMinScore),
      detailAr: m.projectDone
        ? `مشروعك مسجل${m.projectScore !== null ? ` بدرجة ${m.projectScore}/100` : ""} والمطلوب ${req.projectMinScore} على الأقل`
        : "لم يُسجل مشروع عملي مستوفٍ بعد",
    },
  ];
  if (!req.enabled) {
    return {
      eligible: false, state: "disabled", checks,
      remainingAr: ["إصدار شهادات هذا المستوى موقوف حاليًا من إدارة المنصة"],
    };
  }
  const requiredChecks = checks.filter((c) => c.required);
  // حماية من إصدار جماعي بالخطأ: بلا أي شرط مفعّل لا استحقاق تلقائيًا أبدًا
  if (requiredChecks.length === 0) {
    return {
      eligible: false, state: "disabled", checks,
      remainingAr: ["لم تُفعّل الإدارة أي شرط استحقاق لهذا المستوى بعد، فلا تصدر شهادة تلقائيًا"],
    };
  }
  const remainingAr = requiredChecks.filter((c) => !c.done).map((c) => `${c.labelAr}: ${c.detailAr}`);
  const eligible = remainingAr.length === 0;
  const started = m.completedLessons > 0 || m.approvedHomework > 0 || m.finalScore !== null || m.projectDone;
  return {
    eligible,
    state: eligible ? "level_completed" : started ? "in_progress" : "not_started",
    checks,
    remainingAr,
  };
}

// ---------- رقم الشهادة ----------
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

/** توحيد رقم الشهادة كما يكتبه الزائر (أرقام عربية/مسافات/حالة الأحرف) */
export function normalizeCertCode(raw: string): string {
  const latin = raw
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)));
  const cleaned = latin.toUpperCase().replace(/[^A-Z0-9-]/g, "").replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  if (cleaned.includes("-")) return cleaned;
  // إدخال بلا فواصل: BASH + مستوى + سنة + 6 رموز (الصيغة الجديدة)
  // أو BASH + مستوى + 8 رموز (الصيغة القديمة)
  for (const level of [...CERT_LEVELS, ACADEMY_BASIC_LEVEL]) {
    const prefix = `BASH${level}`;
    if (!cleaned.startsWith(prefix)) continue;
    const rest = cleaned.slice(prefix.length);
    if (/^\d{4}[A-Z0-9]{6}$/.test(rest)) {
      return `BASH-${level}-${rest.slice(0, 4)}-${rest.slice(4)}`;
    }
    if (/^[A-Z0-9]{8}$/.test(rest)) return `BASH-${level}-${rest}`;
  }
  return cleaned;
}

export const CERT_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function randomCertSuffix(length = 6): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => CERT_CODE_ALPHABET[b % CERT_CODE_ALPHABET.length]).join("");
}

export const newCertCode = (level: string, year: number): string =>
  `BASH-${level}-${year}-${randomCertSuffix(6)}`;

/** رابط/نص التحقق داخل QR: رابط عام إن ضبطته الإدارة، وإلا رقم الشهادة نفسه */
export function certVerifyPayload(template: CertificateTemplate, code: string): string {
  const base = template.verifyBaseUrl.trim();
  if (/^https?:\/\/\S+$/i.test(base)) {
    const sep = base.includes("?") ? "&" : "?";
    return `${base}${sep}verify=${encodeURIComponent(code)}`;
  }
  return code;
}
