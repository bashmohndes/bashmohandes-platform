// لا محتوى تعليمي في العميل: الدروس كلها على الخادم وتُسلّم عبر getLessons
// بعد التحقق من اشتراك مفعّل في المستوى نفسه. هنا فقط أسماء المستويات
// وأوصافها التسويقية العامة للصفحة الخارجية.
export type LevelId = "PREA1" | "KIDS" | "A1" | "A2" | "B1" | "B2" | "C1" | "C2" | "MED" | "TASAHIL" | "DEEP";
export type PurchasableLevelId = Exclude<LevelId, "PREA1">;
export const toPurchasable = (level: LevelId): PurchasableLevelId =>
  level === "PREA1" ? "A1" : level;
export interface Word { en: string; ar: string; pron: string; ex: string; exAr: string }
export interface Lesson {
  id: string; level: LevelId; titleAr: string; titleEn: string; minutes: number;
  goal: string; words: Word[];
  rule: { title: string; body: string; pattern: string; tip: string };
  dialogue: { who: string; en: string; ar: string }[];
  exercise: { q: string; options: string[]; answer: number; explain: string };
  unit?: number; skill?: string; objectives?: string[];
  lockedReason?: string; enabled?: boolean;
  reading?: { title: string; text: string; ar: string };
}

export const UNIT_TITLES: Record<string, string[]> = {
  PREA1: ["الحروف والتحية والأرقام", "العائلة والبيت واليوم", "قدرتي وأسئلتي وجملتي الأولى"],
  A1: ["البداية: الحروف والتعارف والروتين", "بيتي وحياتي اليومية", "يومي ومحادثاتي"],
  A2: ["الماضي والحاضر والتسوق والسفر", "قصص وخطط", "حياتي وصحتي ومجتمعي"],
  B1: ["خبرات ومستقبل وعمل وصحة", "أزمنة ومواقف أعمق", "عمل ودراسة وتواصل"],
  B2: ["مجهول وشرط ونقاش وإيميل رسمي", "دقة وتراكيب متقدمة", "تواصل مهني وأكاديمي"],
  C1: ["لغة أكاديمية ومهنية دقيقة", "بحث وكتابة واستماع متقدم", "نقد وعرض وإتقان أكاديمي"],
  C2: ["فروق دقيقة وأسلوب وتفاوض", "بلاغة ودقة ولهجات", "أدب ودبلوماسية وإتقان شامل"],
  KIDS: ["حروف وألوان وأرقام وحيوانات"],
  MED: ["أجهزة ومستشفى وصيانة وتواصل"],
  TASAHIL: ["تأسيس وجامعية وتخصصية ومهنية"],
  DEEP: ["عمق متوسط", "عمق متقدم", "عمق احترافي"],
};
export const SKILL_AR: Record<string, string> = {
  grammar: "قواعد", vocabulary: "مفردات", reading: "قراءة", listening: "استماع",
  speaking: "محادثة", writing: "كتابة", pronunciation: "نطق", conversation: "محادثة يومية",
  revision: "مراجعة وتقييم مرحلي", integrated: "مهارات متكاملة",
};

export const LEVELS: { id: LevelId; nameAr: string; code: string; desc: string; color: string }[] = [
  { id: "PREA1", nameAr: "التأسيسي قبل A1", code: "Pre-A1", desc: "12 درسًا في 3 وحدات: حروف وتحية وأرقام وعائلة وجملتي الأولى — مشمول مع A1", color: "#0f766e" },
  { id: "A1", nameAr: "المبتدئ", code: "A1", desc: "يشمل Pre-A1 التأسيسي + 18 درسًا في 3 وحدات: تعارف وبيت وروتين ومحادثات يومية", color: "#1d7a5f" },
  { id: "A2", nameAr: "الأساسي", code: "A2", desc: "18 درسًا في 3 وحدات: قصص وخطط وصحة ومجتمع", color: "#2563eb" },
  { id: "B1", nameAr: "المتوسط", code: "B1", desc: "18 درسًا في 3 وحدات: خبرات وعمل وعروض وكتابة رأي", color: "#9333ea" },
  { id: "B2", nameAr: "فوق المتوسط", code: "B2", desc: "18 درسًا في 3 وحدات: دقة ونقاش وتقارير وقراءة أكاديمية", color: "#c2410c" },
  { id: "C1", nameAr: "المتقدم", code: "C1", desc: "18 درسًا في 3 وحدات: بحث وكتابة أكاديمية ونقد وعروض", color: "#7c2d12" },
  { id: "C2", nameAr: "الإتقان", code: "C2", desc: "18 درسًا في 3 وحدات: بلاغة ودقة وأدب ودبلوماسية وإتقان", color: "#111827" },
  { id: "KIDS", nameAr: "إنجليزي الأطفال", code: "KIDS", desc: "حروف وألوان وأرقام وحيوانات وأشكال وأغانٍ وقصص وألعاب للأطفال مع متابعة ولي الأمر", color: "#db2777" },
  { id: "MED", nameAr: "الإنجليزي الطبي", code: "MED", desc: "أسماء الأجهزة الطبية وعبارات المستشفى والصيانة لطالب الهندسة الطبية", color: "#0e7490" },
  { id: "TASAHIL", nameAr: "أكاديمية تساهيل العلمي", code: "TASAHIL", desc: "إنجليزية جامعية وتخصصية لطلاب الجامعات والخريجين والمهنيين: تأسيس وجامعية وكل الكليات والتخصصات وإنجليزية مهنية", color: "#0a4a30" },
  { id: "DEEP", nameAr: "أكاديمية الإنجليزية العميقة", code: "DEEP", desc: "غوص عميق في اللغة من المتوسط للاحترافي: قواعد ومفردات وتعبيرات ونطق واستماع وكتابة وبلاغة وترجمة في 17 مجالًا", color: "#581c87" },
];

// تُملأ من الخادم بالدروس المصرّح بها فقط (مستوى الاشتراك المفعّل)؛
// القائمة الفارغة تعني زائرًا أو حسابًا غير مفعّل — لا معاينة مجانية
export let LESSONS: Lesson[] = [];
export function setLessonsData(lessons: Lesson[]) {
  LESSONS = lessons;
}
