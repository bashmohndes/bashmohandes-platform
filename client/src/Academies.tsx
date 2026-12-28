import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3, BookOpen, Briefcase, CalendarDays, Check, ChevronLeft, Copy, FlaskConical,
  Gift, GraduationCap, Layers, ListChecks, Lock, MessageCircle, Mic, NotebookPen,
  Play, Share2, ShieldCheck, Sparkles, Trophy, Users, Volume2, Wallet,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields";
import type { Actions } from "../../server/src/actions";
const FIELDS = actionFields<typeof Actions>();
import {
  ErrorNote, ListenBtn, ProgressBar, QuizRunner,
  btnGhost, btnPrimary, cardCls, cleanAmountInput, inputCls, labelCls, parseAmount,
  successCls, warnCls,
} from "./ui";
import {
  afterDiscount, coursePrice, fmtMoney, levelName,
  type PageId, type Platform, type PlatformProps,
} from "./Platform";
import { LEVELS } from "./curriculum";

/* ================= بطاقات الأكاديميات الثلاث ================= */
// الصفحة التعليمية الرئيسية: ثلاث بطاقات رئيسية فقط، كل واحدة بواجهتها المستقلة.
export function AcademyCards(props: PlatformProps) {
  const { platform } = props;
  const offers = platform.offers;
  const deep = platform.deep;
  const basicPrice = coursePrice(platform, "A1", "SDG");
  const tasahilPrice = coursePrice(platform, "TASAHIL", "SDG");
  const deepPrice = deep?.priceSdg ?? coursePrice(platform, "DEEP", "SDG");
  const active = new Set(platform.access.activeLevels);
  // طالب لديه اشتراك مفعّل يدرس بلا أسعار ولا عروض في وجهه؛ مكانها اشتراكي ومدفوعاتي
  const hidePrices = Boolean(platform.me) && active.size > 0;
  const cards = [
    {
      id: "basic" as PageId, en: "BASIC ENGLISH ACADEMY", ar: "كورس اللغة الإنجليزية الأساسية",
      icon: <BookOpen size={30} />, color: "#0b6e3f",
      desc: "من الصفر حتى المستويات المتقدمة في الإنجليزية العامة: دروس قصيرة بشرح بسيط وتطبيق فوري بعد كل فكرة.",
      skills: ["الحروف والنطق", "المفردات والقواعد والأزمنة", "المحادثة والاستماع", "القراءة والكتابة والترجمة"],
      price: basicPrice ? `تبدأ المستويات من ${basicPrice.toLocaleString("ar-SD")} جنيه` : "الأسعار في صفحة الرسوم",
      badge: active.has("A1") || platform.access.allAccess ? "مفتوحة لك" : "",
      cta: "ادخل أكاديمية الأساسيات",
    },
    {
      id: "tasahil" as PageId, en: "TASAHIL SCIENTIFIC ACADEMY", ar: "كورس تساهيل العلمي",
      icon: <FlaskConical size={30} />, color: "#0a4a30",
      desc: "إنجليزية جامعتك وتخصصك ومهنتك: كل الكليات والتخصصات وفروعها بمصطلحاتها ومراجعها.",
      skills: ["المصطلحات العلمية", "قراءة المراجع وفهم المحاضرات", "كتابة الأبحاث والتقارير", "الإنجليزية المهنية لتخصصك"],
      price: tasahilPrice ? `${tasahilPrice.toLocaleString("ar-SD")} جنيه` : "الرسوم تُعلن فور ضبطها",
      badge: active.has("TASAHIL") || platform.access.allAccess ? "مفتوحة لك" : "",
      cta: "ادخل أكاديمية تساهيل",
    },
    {
      id: "deep" as PageId, en: "DEEP ENGLISH ACADEMY", ar: "أكاديمية الإنجليزية العميقة",
      icon: <Sparkles size={30} />, color: "#581c87",
      desc: "غوص عميق في اللغة من المتوسط إلى الاحترافي: 17 مجالًا في 3 مراحل، باختبارات ومشاريع عملية.",
      skills: ["قواعد ومفردات متقدمة", "تعبيرات وأفعال مركبة ومتلازمات", "نطق واستماع ومحادثة وكتابة", "بلاغة وترجمة وتفكير بالإنجليزية"],
      price: deepPrice
        ? deep?.eligible && deep.discountEnabled
          ? `${deepPrice.toLocaleString("ar-SD")} ← ${afterDiscount(deepPrice, deep.discountPercent).toLocaleString("ar-SD")} جنيه بخصمك الخاص ${deep.discountPercent}%`
          : `${deepPrice.toLocaleString("ar-SD")} جنيه${deep?.discountEnabled ? ` · خصم ${deep.discountPercent}% لطلاب الأساسيات وتساهيل السابقين` : ""}`
        : "الرسوم تُعلن فور ضبطها",
      badge: active.has("DEEP") || platform.access.allAccess ? "مفتوحة لك"
        : deep?.eligible && deep.discountEnabled ? `خصمك ${deep.discountPercent}% جاهز` : "جديد",
      cta: "ادخل الإنجليزية العميقة",
    },
  ];
  return (
    <section aria-label="الأكاديميات الثلاث" className="pt-5">
      <h2 className="text-2xl font-black sm:text-3xl">أكاديميات باشمهندس التعليمية 🎓</h2>
      <p className="mt-1 leading-relaxed text-[var(--dim)]">
        تعلم أكثر، وارتقِ بمستواك. ثلاث أكاديميات مستقلة بشرح بسيط وخطوات صغيرة وتسهيل عربي
        وأمثلة من الحياة وتطبيق فوري — اختر أكاديميتك وابدأ.
        {offers?.enabled && !hidePrices
          ? ` والطالب الجديد يفتحها كلها بعرضه الترحيبي: خصم ${offers.welcomePercent}% ووصول شامل ${offers.welcomeDays} يومًا.`
          : ""}
      </p>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {cards.map((c) => (
          <article key={c.id} className="flex flex-col overflow-hidden rounded-[28px] border-2 border-[var(--border)] bg-[var(--surface)] shadow-sm">
            <div className="p-6 text-white" style={{ background: `linear-gradient(145deg, ${c.color}, var(--board-2))` }}>
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15">{c.icon}</span>
                {c.badge && <span className="rounded-full bg-[var(--chalk)] px-3 py-1 text-sm font-black text-[#241a02]">{c.badge}</span>}
              </div>
              <p className="en mt-4 text-sm font-black tracking-wide text-[var(--chalk)]" dir="ltr">{c.en}</p>
              <h3 className="mt-1 text-2xl font-black leading-snug">{c.ar}</h3>
            </div>
            <div className="flex flex-1 flex-col p-5">
              <p className="leading-relaxed text-[var(--dim)]">{c.desc}</p>
              <ul className="mt-3 grid gap-1.5 font-bold">
                {c.skills.map((sk) => (
                  <li key={sk} className="flex items-center gap-2">
                    <Check size={17} className="shrink-0 text-[var(--good)]" /> {sk}
                  </li>
                ))}
              </ul>
              {!hidePrices && <p className="mt-4 font-black text-[var(--good)]">{c.price}</p>}
              <button type="button" onClick={() => props.go(c.id)}
                className="mt-3 inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl px-6 py-3 font-black text-white shadow-[0_4px_0_rgba(0,0,0,.25)] transition active:translate-y-[2px] active:shadow-none"
                style={{ background: c.color }}>
                {c.cta} <ChevronLeft size={18} />
              </button>
            </div>
          </article>
        ))}
      </div>
      <div className="mt-4 grid gap-2.5 rounded-[24px] border-2 border-[var(--border)] bg-[var(--surface)] p-5 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["شرح بسيط", "Simple Explanation بلا تعقيد"],
          ["خطوة خطوة", "دروس قصيرة مترابطة"],
          ["تسهيل عربي", "تفهم الإنجليزية بلغتك"],
          ["تطبيق فوري", "سؤال بعد كل فكرة ومراجعة ذكية"],
        ].map(([t, d]) => (
          <div key={t}><p className="font-black">{t}</p><p className="text-sm text-[var(--dim)]">{d}</p></div>
        ))}
      </div>
    </section>
  );
}

/* ================= أكاديمية الأساسيات: كل وظائف الكورس في صفحته ================= */
export function BasicAcademyPage(props: PlatformProps) {
  const { platform } = props;
  const staff = platform.isOwner || platform.me?.role === "teacher";
  const active = new Set(platform.access.activeLevels);
  const canLearn = staff || active.size > 0;
  const tools: { id: PageId; label: string; desc: string; icon: React.ReactNode; show: boolean }[] = [
    { id: "levels", label: "الدروس والمستويات", desc: "خريطة تعلمك Pre-A1 وA1–C2 والأطفال والطبي", icon: <GraduationCap size={22} />, show: canLearn },
    { id: "homework", label: "واجباتي الإلزامية", desc: "واجب بعد كل درس يفتح الدرس التالي", icon: <NotebookPen size={22} />, show: Boolean(platform.me) && canLearn },
    { id: "academic", label: "لوحتي الأكاديمية", desc: "تقدمك ومهاراتك وموعد امتحانك", icon: <CalendarDays size={22} />, show: Boolean(platform.me) && canLearn },
    { id: "phonics", label: "الحروف والأصوات والنطق", desc: "Phonics وIPA وتسجيل صوتك ومقارنته", icon: <Volume2 size={22} />, show: canLearn },
    { id: "kids", label: "إنجليزي الأطفال", desc: "ألوان وحيوانات وأغانٍ وألعاب", icon: <Sparkles size={22} />, show: staff || active.has("KIDS") },
    { id: "vocab", label: "المفردات والبطاقات", desc: "كلماتك ومراجعتها", icon: <Layers size={22} />, show: canLearn },
    { id: "grammar", label: "القواعد والأزمنة", desc: "قواعد مبسطة بأمثلة واقعية", icon: <BookOpen size={22} />, show: canLearn },
    { id: "speaking", label: "المحادثة والتعبير", desc: "تحدث وسجّل وحسّن طلاقتك", icon: <Mic size={22} />, show: canLearn },
    { id: "exams", label: "الاختبارات النهائية", desc: "امتحان 6 أقسام وتصحيح كتابة ومحادثة", icon: <ListChecks size={22} />, show: canLearn },
    { id: "quizzes", label: "تدريبات سريعة", desc: "تطبيق فوري بعد كل فكرة", icon: <Check size={22} />, show: canLearn },
    { id: "terms", label: "المصطلحات المهنية", desc: "مكتبة مصطلحات تخصصك", icon: <Briefcase size={22} />, show: canLearn },
    { id: "progress", label: "تقدمي", desc: "سلسلة تعلمك وإنجازك", icon: <BarChart3 size={22} />, show: canLearn },
    { id: "placement", label: "اختبار تحديد المستوى", desc: "اعرف من أين تبدأ", icon: <Sparkles size={22} />, show: Boolean(platform.me) && !canLearn },
  ];
  const basicLevels = LEVELS
    .filter((l) => l.id !== "TASAHIL" && l.id !== "DEEP")
    .filter((l) => active.has(l.id)
      || platform.configs.find((c) => c.level === l.id)?.isPublished !== 0)
    .sort((x, y) => (x.id === "PREA1" ? -1 : y.id === "PREA1" ? 1
      : (platform.configs.find((c) => c.level === x.id)?.sortOrder ?? 0)
        - (platform.configs.find((c) => c.level === y.id)?.sortOrder ?? 0)));
  return (
    <div className="pt-5">
      <section className="overflow-hidden rounded-[28px] text-white shadow-lg"
        style={{ background: "linear-gradient(150deg, #0b6e3f, var(--board-2))" }}>
        <div className="p-6 sm:p-9">
          <p className="en text-sm font-black tracking-wide text-[var(--chalk)]" dir="ltr">BASIC ENGLISH ACADEMY</p>
          <h1 className="mt-2 text-3xl font-black sm:text-4xl">كورس اللغة الإنجليزية الأساسية</h1>
          <p className="mt-3 max-w-2xl text-lg leading-relaxed opacity-95">
            من الصفر حتى المستويات المتقدمة في الإنجليزية العامة: حروف ونطق وكلمات وقواعد وأزمنة
            ومحادثة واستماع وقراءة وكتابة وترجمة وتكوين جمل وتعبير — بشرح بسيط ودروس قصيرة
            وتطبيق فوري ومراجعة ذكية، وهدف واضح تعرفه بعد كل درس.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            {canLearn ? (
              <button type="button" onClick={() => props.go("levels")}
                className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-[var(--chalk)] px-6 py-3 font-black text-[#241a02] shadow-[0_4px_0_rgba(0,0,0,.3)] transition active:translate-y-[2px] active:shadow-none">
                <Play size={19} /> أكمل دروسي
              </button>
            ) : (
              <button type="button" onClick={() => props.goPay
                  ? props.goPay((basicLevels.some((l) => l.id === platform.access.currentLevel)
                      ? platform.access.currentLevel : "A1") as typeof basicLevels[number]["id"])
                  : props.go("fees")}
                className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-[var(--chalk)] px-6 py-3 font-black text-[#241a02] shadow-[0_4px_0_rgba(0,0,0,.3)] transition active:translate-y-[2px] active:shadow-none">
                <Lock size={18} /> ادفع واشترك وابدأ من مستواك
              </button>
            )}
            <button type="button" onClick={() => props.go("home")}
              className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl border-2 border-white/50 px-6 py-3 font-black transition active:scale-95">
              كل الأكاديميات
            </button>
          </div>
        </div>
      </section>

      <h2 className="mt-7 text-2xl font-black">مستويات الأساسيات</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {basicLevels.map((lv) => {
          const includedWithA1 = lv.id === "PREA1";
          const buyLevel = includedWithA1 ? "A1" : lv.id;
          const sdg = coursePrice(platform, buyLevel, "SDG");
          const cfg = platform.configs.find((c) => c.level === buyLevel);
          const open = staff || active.has(lv.id);
          return (
            <button key={lv.id} type="button"
              aria-label={open ? `فتح دروس ${levelName(lv.id)}` : includedWithA1 ? "الاشتراك في A1 لفتح Pre-A1 التأسيسي المشمول" : `الدفع وشراء دورة ${levelName(lv.id)}`}
              onClick={() => open ? props.go("levels") : props.goPay ? props.goPay(buyLevel) : props.go("fees")}
              className="rounded-3xl border-2 border-[var(--border)] bg-[var(--surface)] p-5 text-start shadow-sm transition active:scale-[.99]">
              <span className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl text-white" style={{ background: lv.color }}>
                  <span className="en text-xs font-black">{lv.code}</span>
                </span>
                <span className="font-black">{levelName(lv.id)}</span>
                {open
                  ? <span className="ms-auto rounded-full bg-[var(--good)] px-2.5 py-0.5 text-xs font-black text-white">مفتوح لك</span>
                  : <Lock size={16} className="ms-auto text-[var(--dim)]" />}
              </span>
              <span className="mt-2 block text-sm leading-relaxed text-[var(--dim)]">{lv.desc}</span>
              <span className="mt-2 block font-black">
                {includedWithA1
                  ? (open ? "مشمول مع اشتراك A1 — مفتوح لك" : `مشمول مع A1${sdg ? ` (${sdg.toLocaleString("ar-SD")} جنيه` : ""}${cfg ? `${sdg ? " · " : " ("}${cfg.durationDays} يومًا)` : sdg ? ")" : ""}`)
                  : open
                    ? (cfg ? `مدة الاشتراك ${cfg.durationDays} يومًا` : "مفتوح لك")
                    : `${sdg ? `${sdg.toLocaleString("ar-SD")} جنيه` : "الرسوم تُعلن فور ضبطها"}${cfg ? ` · ${cfg.durationDays} يومًا` : ""}`}
              </span>
              {!open && (
                <span className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-[var(--board)] px-4 py-2 font-black text-white">
                  <Wallet size={17} /> {includedWithA1 ? "اشترك في A1 وافتح Pre-A1" : `ادفع واشترك في ${levelName(lv.id)}`}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {canLearn && (
        <>
          <h2 className="mt-7 text-2xl font-black">أدوات كورسك</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tools.filter((t) => t.show).map((t) => (
              <button key={t.id} type="button" onClick={() => props.go(t.id)}
                className="flex items-start gap-3 rounded-3xl border-2 border-[var(--border)] bg-[var(--surface)] p-5 text-start shadow-sm transition active:scale-[.99]">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--good-soft)] text-[var(--good)]">{t.icon}</span>
                <span><span className="block font-black">{t.label}</span>
                  <span className="mt-0.5 block text-sm text-[var(--dim)]">{t.desc}</span></span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* ================= أكاديمية الإنجليزية العميقة ================= */
export function DeepPage(props: PlatformProps) {
  const { platform } = props;
  const [lessonId, setLessonId] = useState("");
  const catalogQ = useQuery({
    queryKey: ["deep-catalog", props.token ?? ""],
    queryFn: () => api.getDeepCatalog({ token: props.token }),
  });
  const catalog = catalogQ.data;
  if (lessonId) {
    return <DeepLessonView {...props} lessonId={lessonId} back={() => setLessonId("")} />;
  }
  if (catalogQ.isPending) return <p className="py-16 text-center font-bold text-[var(--dim)]">جارٍ فتح أكاديمية الإنجليزية العميقة…</p>;
  if (!catalog) return (
    <div className="pt-8"><ErrorNote error={catalogQ.error} />
      <button type="button" onClick={() => void catalogQ.refetch()} className={`${btnPrimary} mt-4`}>حاول مرة أخرى</button>
    </div>
  );
  const price = catalog.price;
  return (
    <div className="pt-5">
      <section className="overflow-hidden rounded-[28px] text-white shadow-lg"
        style={{ background: "linear-gradient(150deg, #3b0764, #581c87 55%, var(--board-2))" }}>
        <div className="p-6 sm:p-9">
          <p className="en text-sm font-black tracking-wide text-[var(--chalk)]" dir="ltr">DEEP ENGLISH ACADEMY</p>
          <h1 className="mt-2 text-3xl font-black sm:text-4xl">أكاديمية الإنجليزية العميقة</h1>
          <p className="mt-3 max-w-2xl text-lg leading-relaxed opacity-95">
            ليست تكرارًا للأساسيات ولا لتساهيل: هنا تغوص في اللغة نفسها حتى مستوى متقدم جدًا
            في الفهم والاستخدام والتعبير — {catalog.totals.areas} مجالًا في {catalog.totals.stages} مراحل
            و{catalog.totals.lessons} درسًا قصيرًا باختبارات ومشاريع عملية.
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5 text-sm font-black">
            <span className="rounded-full bg-white/15 px-3.5 py-1.5">{catalog.totals.areas} مجالًا عميقًا</span>
            <span className="rounded-full bg-white/15 px-3.5 py-1.5">{catalog.totals.lessons} درسًا ومشروعًا</span>
            <span className="rounded-full bg-white/15 px-3.5 py-1.5">من B1 إلى C2</span>
            {catalog.hasAccess
              ? <span className="rounded-full bg-[var(--chalk)] px-3.5 py-1.5 text-[#241a02]">
                  مفتوحة لك — أكملت {catalog.progress.completed} من {catalog.progress.total} درسًا
                </span>
              : <span className="rounded-full bg-white/15 px-3.5 py-1.5">
                  {price.feeSdg ? `السعر الأصلي ${price.feeSdg.toLocaleString("ar-SD")} جنيه` : "الرسوم تُعلن فور ضبطها"}
                  {` · ${price.durationDays} يومًا`}
                </span>}
          </div>
          {!catalog.hasAccess && price.discountEnabled && (
            <div className="mt-5 rounded-2xl bg-white/12 p-4 leading-relaxed">
              {price.eligible && price.feeSdg && price.finalSdg !== null ? (
                <p className="font-black">
                  🎁 لأنك درست سابقًا في منصتنا، خصمك الخاص {price.discountPercent}% يعمل تلقائيًا:
                  {" "}<span className="line-through opacity-80">{price.feeSdg.toLocaleString("ar-SD")} جنيه</span>
                  {" "}← <span className="text-[var(--chalk)]">{price.finalSdg.toLocaleString("ar-SD")} جنيه فقط</span>
                  {" "}— بلا كوبون وبلا جمع مع خصومات أخرى (يُطبق الخصم الواحد الأفضل).
                </p>
              ) : (
                <p>
                  <b>عرض الطالب السابق:</b> من درس في الأساسيات أو تساهيل العلمي بسجل موثق يحصل تلقائيًا
                  على خصم {price.discountPercent}% عند الاشتراك هنا
                  {price.feeSdg ? ` (${price.feeSdg.toLocaleString("ar-SD")} ← ${afterDiscount(price.feeSdg, price.discountPercent).toLocaleString("ar-SD")} جنيه)` : ""}.
                  {platform.me ? ` حالتك: ${price.reasonAr}.` : " سجّل دخولك ليعرف النظام أهليتك تلقائيًا."}
                </p>
              )}
            </div>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            {!catalog.hasAccess && (
              <button type="button" onClick={() => props.goPay ? props.goPay("DEEP") : props.go("fees")}
                className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-[var(--chalk)] px-6 py-3 font-black text-[#241a02] shadow-[0_4px_0_rgba(0,0,0,.3)] transition active:translate-y-[2px] active:shadow-none">
                <Lock size={18} /> ادفع واشترك في الإنجليزية العميقة
              </button>
            )}
            <button type="button" onClick={() => props.go("home")}
              className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl border-2 border-white/50 px-6 py-3 font-black transition active:scale-95">
              كل الأكاديميات
            </button>
          </div>
        </div>
      </section>

      {catalog.hasAccess && (
        <div className={`${cardCls} mt-5`}>
          <div className="flex flex-wrap items-center gap-3">
            <p className="font-black">تقدمك في العمق: {catalog.progress.completed} من {catalog.progress.total} درسًا</p>
            <p className="ms-auto text-sm font-bold text-[var(--dim)]">تعلم أكثر، وارتقِ بمستواك</p>
          </div>
          <div className="mt-2"><ProgressBar value={catalog.progress.completed} total={catalog.progress.total} color="#9333ea" /></div>
        </div>
      )}

      {catalog.stages.map((stage) => (
        <section key={stage.stage} className="mt-8" aria-label={stage.ar}>
          <h2 className="text-2xl font-black">
            المرحلة {stage.stage}: {stage.ar}
            <span className="en ms-2 text-base text-[var(--dim)]" dir="ltr">{stage.en}</span>
          </h2>
          <p className="mt-1 text-[var(--dim)]">{stage.desc}</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {catalog.areas.filter((a) => a.stage === stage.stage).map((area) => (
              <article key={area.id} className="rounded-3xl border-2 border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
                <p className="en text-sm font-black text-[#9333ea]" dir="ltr">{area.en}</p>
                <h3 className="mt-0.5 text-lg font-black">{area.ar}</h3>
                <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{area.outcome}</p>
                <div className="mt-3 grid gap-2">
                  {area.lessons.map((l) => (
                    <button key={l.id} type="button" disabled={!catalog.hasAccess}
                      onClick={() => setLessonId(l.id)}
                      className="flex min-h-12 items-center gap-2.5 rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-start font-bold transition enabled:active:scale-[.99] disabled:opacity-70">
                      {l.completed
                        ? <Check size={18} className="shrink-0 text-[var(--good)]" />
                        : catalog.hasAccess ? <Play size={17} className="shrink-0 text-[#9333ea]" />
                        : <Lock size={16} className="shrink-0 text-[var(--dim)]" />}
                      <span className="flex-1">{l.titleAr}</span>
                      <span className="text-xs font-black text-[var(--dim)]">
                        {l.minutes} دقيقة{l.totalQuestions ? ` · ${l.bestScore}/${l.totalQuestions}` : ""}
                      </span>
                    </button>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function DeepLessonView(props: PlatformProps & { lessonId: string; back: () => void }) {
  const qc = useQueryClient();
  const [project, setProject] = useState<string | null>(null);
  const [result, setResult] = useState<{ score: number; total: number } | null>(null);
  const [feedback, setFeedback] = useState("");
  const lessonQ = useQuery({
    queryKey: ["deep-lesson", props.token ?? "", props.lessonId],
    queryFn: () => api.getDeepLesson({ token: props.token, lessonId: props.lessonId }),
  });
  const completeMut = useMutation({
    mutationFn: (a: { score: number; total: number }) => api.completeDeepLesson({
      token: props.token, lessonId: props.lessonId, score: a.score, total: a.total,
      projectText: project ?? lessonQ.data?.myProject ?? "",
    }),
    onSuccess: (r) => {
      if (r.projectFeedback) setFeedback(`درجة مشروعك ${r.projectScore ?? "—"}: ${r.projectFeedback}`);
      if (r.reviewStatus === "awaiting_review") {
        setFeedback((f) => `${f ? `${f} ` : ""}أُرسل مشروعك للمراجعة البشرية في الإدارة الأكاديمية، وسيصلك إشعار بالنتيجة.`);
      }
      void qc.invalidateQueries({ queryKey: ["deep-catalog"] });
      void qc.invalidateQueries();
    },
  });
  if (lessonQ.isPending) return <p className="py-16 text-center font-bold text-[var(--dim)]">جارٍ فتح الدرس…</p>;
  if (!lessonQ.data) return (
    <div className="pt-8"><ErrorNote error={lessonQ.error} />
      <button type="button" onClick={props.back} className={`${btnGhost} mt-4`}>عودة لأكاديمية الإنجليزية العميقة</button>
    </div>
  );
  const { lesson } = lessonQ.data;
  const projectText = project ?? lessonQ.data.myProject;
  return (
    <div className="pt-5">
      <button type="button" onClick={props.back} className={btnGhost}>عودة لمجالات الإنجليزية العميقة</button>
      <section className="mt-4 overflow-hidden rounded-[28px] text-white shadow-lg"
        style={{ background: "linear-gradient(150deg, #3b0764, #581c87)" }}>
        <div className="p-6 sm:p-8">
          <p className="en text-sm font-black tracking-wide text-[var(--chalk)]" dir="ltr">{lesson.titleEn}</p>
          <h1 className="mt-1 text-3xl font-black">{lesson.titleAr}</h1>
          <p className="mt-2 leading-relaxed opacity-95"><b>هدفك بعد هذا الدرس:</b> {lesson.outcome}</p>
          <p className="mt-2 inline-block rounded-full bg-white/15 px-3.5 py-1 text-sm font-black">
            درس قصير {lesson.minutes} دقيقة · شرح بسيط ← خطوات ← تطبيق فوري
          </p>
        </div>
      </section>

      <section className={`${cardCls} mt-5`}>
        <h2 className="text-xl font-black">افهمها ببساطة</h2>
        <p className="mt-2 leading-relaxed">{lesson.simpleAr}</p>
        <p className="en mt-3 rounded-2xl bg-[var(--bg)] p-4 leading-relaxed" dir="ltr">{lesson.explainEn}</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {lesson.steps.map((st, i) => (
            <div key={st.title} className="rounded-2xl border-2 border-[var(--border)] p-4">
              <p className="font-black"><span className="ms-1 inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#581c87] text-sm text-white">{i + 1}</span> {st.title}</p>
              <p className="mt-1.5 leading-relaxed text-[var(--dim)]">{st.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className={`${cardCls} mt-4`}>
        <h2 className="text-xl font-black">أمثلة من الحياة — اسمع وكرر</h2>
        <div className="mt-3 grid gap-3">
          {lesson.examples.map((ex) => (
            <div key={ex.en} className="rounded-2xl bg-[var(--bg)] p-4">
              <div className="flex flex-wrap items-center gap-3">
                <p className="en flex-1 text-lg font-black" dir="ltr">{ex.en}</p>
                <ListenBtn text={ex.en} />
                <ListenBtn text={ex.en} slow />
              </div>
              <p className="mt-1.5 font-bold">{ex.ar}</p>
              <p className="text-sm text-[var(--dim)]">{ex.note}</p>
            </div>
          ))}
        </div>
        <h3 className="mt-5 font-black">كلمات الدرس العميقة</h3>
        <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
          {lesson.words.map((w) => (
            <div key={w.en} className="flex items-center gap-3 rounded-2xl border border-[var(--border)] p-3.5">
              <div className="flex-1">
                <p className="en font-black" dir="ltr">{w.en} <span className="text-sm font-bold text-[var(--dim)]">({w.pron})</span></p>
                <p className="font-bold">{w.ar}</p>
                <p className="en text-sm text-[var(--dim)]" dir="ltr">{w.ex}</p>
              </div>
              <ListenBtn text={w.en} label={`استمع إلى ${w.en}`} />
            </div>
          ))}
        </div>
      </section>

      <div className="mt-4">
        <QuizRunner key={lesson.id} title="تطبيق فوري — تأكد من فهمك الآن"
          questions={lesson.quiz}
          onDone={(score, total) => { setResult({ score, total }); completeMut.mutate({ score, total }); }} />
      </div>
      {result && (
        <p className={result.score / result.total >= 0.5 ? successCls : warnCls} role="status">
          {result.score / result.total >= 0.5
            ? `أحسنت! أكملت الدرس (${result.score}/${result.total}) وسُجل تقدمك.`
            : `نتيجتك ${result.score}/${result.total} — راجع الخطوات والأمثلة ثم أعد الاختبار، وستتقنها.`}
        </p>
      )}

      <section className={`${cardCls} mt-4`}>
        <h2 className="text-xl font-black">مشروعك العملي</h2>
        <p className="en mt-2 rounded-2xl bg-[var(--bg)] p-4 leading-relaxed" dir="ltr">{lesson.project}</p>
        <p className="mt-2 font-bold">{lesson.projectAr}</p>
        <label className="mt-3 block"><span className={labelCls}>اكتب مشروعك بالإنجليزية هنا</span>
          <textarea {...FIELDS.completeDeepLesson.projectText} rows={6} value={projectText}
            onChange={(e) => setProject(e.target.value)} className={inputCls} dir="ltr"
            placeholder="Write your project in English..." /></label>
        <button type="button" disabled={completeMut.isPending}
          onClick={() => completeMut.mutate(result ?? { score: 0, total: lesson.quiz.length })}
          className={`${btnPrimary} mt-3`}>
          {completeMut.isPending ? "جارٍ الحفظ والتقييم…" : "احفظ مشروعي وقيّمه"}
        </button>
        {lessonQ.data.projectScore !== null && !feedback && (
          <p className="mt-2 font-bold text-[var(--dim)]">درجة مشروعك السابق: {lessonQ.data.projectScore}</p>
        )}
        {lessonQ.data.reviewStatus !== "not_submitted" && (
          <div className="mt-3 rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] p-4" role="status">
            <p className="font-black">
              {lessonQ.data.reviewStatus === "awaiting_review" ? "⏳ مشروعك بانتظار المراجعة البشرية"
                : lessonQ.data.reviewStatus === "approved" ? "✅ اعتمد المراجع البشري مشروعك"
                : "📝 المراجع البشري طلب تحسين مشروعك"}
              {lessonQ.data.humanScore !== null ? ` — الدرجة البشرية ${lessonQ.data.humanScore}/100` : ""}
            </p>
            {lessonQ.data.reviewFeedback && (
              <p className="mt-1.5 leading-relaxed text-[var(--dim)]">ملاحظات المراجع: {lessonQ.data.reviewFeedback}</p>
            )}
          </div>
        )}
        {feedback && <p className={`${successCls} mt-3`} role="status">{feedback}</p>}
        <ErrorNote error={completeMut.error} />
      </section>
    </div>
  );
}

/* ================= ادعُ صديقًا واربح ================= */
export function shareText(platform: Platform): { code: string; link: string; text: string } {
  const code = platform.referral?.code ?? "";
  const base = platform.referral?.baseUrl ?? "";
  const link = base ? `${base}${base.includes("?") ? "&" : "?"}ref=${code}` : "";
  const text = `أتعلم الإنجليزية في باشمهندس التعليمية بشرح بسيط ودروس قصيرة 🎓 سجّل واكتب كود إحالتي ${code} عند إنشاء حسابك${link ? ` أو ادخل من رابطي: ${link}` : ""} — تعلم أكثر، وارتقِ بمستواك.`;
  return { code, link, text };
}

export function InviteCard(props: PlatformProps) {
  const { platform } = props;
  const [copied, setCopied] = useState("");
  const r = platform.referral;
  if (!platform.me || platform.me.role === "teacher" || !r?.enabled || !r.code) return null;
  const { code, link, text } = shareText(platform);
  const copy = async (value: string, label: string) => {
    try { await navigator.clipboard.writeText(value); setCopied(label); }
    catch { setCopied(""); }
  };
  const share = async () => {
    const nav = navigator as Navigator & { share?: (d: { title: string; text: string; url?: string }) => Promise<void> };
    if (nav.share) {
      try { await nav.share({ title: "باشمهندس التعليمية", text, ...(link ? { url: link } : {}) }); return; }
      catch { /* ألغى المستخدم */ return; }
    }
    await copy(text, "نص الدعوة");
  };
  return (
    <section className="overflow-hidden rounded-[24px] text-white shadow-lg"
      style={{ background: "linear-gradient(145deg, #7c2d12, #c2410c 55%, var(--board-2))" }}
      aria-label="ادع صديقا واربح">
      <div className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--chalk)] text-[#241a02]">
            <Gift size={22} />
          </span>
          <div>
            <h2 className="text-xl font-black sm:text-2xl">ادعُ صديقًا واربح</h2>
            <p className="en text-xs font-black tracking-wide opacity-90" dir="ltr">INVITE FRIENDS &amp; EARN REWARDS</p>
          </div>
          <span className="ms-auto rounded-full bg-white/15 px-3.5 py-1 text-sm font-black">
            {r.approved} من {r.target} إحالات ناجحة
          </span>
        </div>
        <p className="mt-3 leading-relaxed opacity-95">
          سبعة أصدقاء، ودراستك القادمة علينا: ادعُ {r.target} أشخاص يسجلون ويشتركون ويدفعون
          وتُعتمد مدفوعاتهم، وادرس مجانًا أي دورة تختارها. نجاحك في التعلم يستحق المكافأة.
        </p>
        <div className="mt-4"><ProgressBar value={r.approved % r.target || (r.approved ? r.target : 0)} total={r.target} /></div>
        <p className="mt-1.5 text-sm font-black">
          {r.availableRewards > 0
            ? `🎁 لديك ${r.availableRewards} مكافأة متاحة الآن — اختر دورتك المجانية!`
            : r.remaining > 0 ? `المتبقي: ${r.remaining} ${r.remaining === 1 ? "شخص" : "أشخاص"} للحصول على الدراسة المجانية`
            : "أكملت هدفك — مكافأتك في صفحة إحالاتي ومكافآتي"}
          {` · سجل من خلالك ${r.registered} · دفع واعتمد ${r.approved}`}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <span className="en rounded-2xl bg-black/25 px-4 py-2.5 text-lg font-black tracking-wider" dir="ltr">{code}</span>
          {link && <span className="en max-w-full truncate rounded-2xl bg-black/25 px-4 py-2.5 font-bold" dir="ltr">{link}</span>}
        </div>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <button type="button" onClick={() => void copy(code, "الكود")}
            className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[var(--chalk)] px-5 py-2.5 font-black text-[#241a02] transition active:scale-95">
            <Copy size={17} /> نسخ الكود
          </button>
          <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"
            className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[#128c4b] px-5 py-2.5 font-black text-white transition active:scale-95">
            <MessageCircle size={17} /> مشاركة واتساب
          </a>
          <button type="button" onClick={() => void share()}
            className="inline-flex min-h-12 items-center gap-2 rounded-2xl border-2 border-white/50 px-5 py-2.5 font-black transition active:scale-95">
            <Share2 size={17} /> مشاركة الرابط
          </button>
          <button type="button" onClick={() => props.go("referrals")}
            className="inline-flex min-h-12 items-center gap-2 rounded-2xl border-2 border-white/50 px-5 py-2.5 font-black transition active:scale-95">
            إحالاتي ومكافآتي
          </button>
        </div>
        {copied && <p className="mt-2 font-black" role="status">نُسخ {copied} ✅ الصقه أينما تريد.</p>}
        {r.codeStatus === "disabled" && (
          <p className="mt-2 rounded-2xl bg-black/25 p-3 font-black">كود إحالتك معطّل حاليًا من الإدارة — تواصل معها للاستفسار. إحالاتك المعتمدة ومكافآتك محفوظة.</p>
        )}
      </div>
    </section>
  );
}

/* ================= صفحة إحالاتي ومكافآتي ================= */
type ReferralsData = ApiResponse<typeof api, "getReferrals">;
const REF_STATUS_AR: Record<string, string> = {
  registered: "تسجيل جديد — لم يشترك بعد",
  payment_pending: "الدفع قيد المراجعة",
  approved: "إحالة ناجحة ومعتمدة ✅",
  rejected: "إحالة مرفوضة",
  under_review: "قيد مراجعة الإدارة",
};
const REWARD_STATUS_AR: Record<string, string> = {
  available: "متاحة — اختر دورتك المجانية أو اطلب استردادًا",
  redeemed: "استُبدلت بدورة مجانية",
  refund_requested: "طلب استرداد بانتظار موافقة الإدارة",
  refund_approved: "وافقت الإدارة على الاسترداد — التنفيذ قيد الإجراء",
  refund_paid: "نُفّذ الاسترداد ✅",
};

export function ReferralsPage(props: PlatformProps) {
  const { platform } = props;
  const qc = useQueryClient();
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [refundChoice, setRefundChoice] = useState<Record<string, string>>({});
  const [done, setDone] = useState("");
  const dataQ = useQuery({
    queryKey: ["referrals", props.token ?? ""],
    queryFn: () => api.getReferrals({ token: props.token }),
    enabled: Boolean(platform.me),
  });
  const redeemMut = useMutation({
    mutationFn: (a: { rewardId: string; level: string }) => api.redeemReferralReward({
      token: props.token, rewardId: a.rewardId, level: a.level as never,
    }),
    onSuccess: () => { setDone("فُتحت دورتك المجانية 🎓 ابدأ التعلم من بطاقة أكاديميتها في الرئيسية."); void qc.invalidateQueries(); },
  });
  const pointsMut = useMutation({
    mutationFn: () => api.redeemPoints({ token: props.token }),
    onSuccess: (r) => { setDone(r.noteAr); void qc.invalidateQueries(); },
  });
  const refundMut = useMutation({
    mutationFn: (a: { rewardId: string; paymentId: string }) => api.requestReferralRefund({
      token: props.token, rewardId: a.rewardId, paymentId: a.paymentId,
    }),
    onSuccess: () => { setDone("سُجّل طلب الاسترداد ووصل الإدارة. سيصلك إشعار بقرارها ثم بتنفيذه."); void qc.invalidateQueries(); },
  });
  if (!platform.me) return (
    <div className="pt-8">
      <div className={`${cardCls} mx-auto max-w-xl text-center`}>
        <Gift size={42} className="mx-auto text-[var(--coral)]" />
        <h1 className="mt-3 text-xl font-black">برنامج الإحالات والمكافآت</h1>
        <p className="mt-2 leading-relaxed text-[var(--dim)]">
          كل طالب له كود إحالة خاص. ادعُ 7 أصدقاء يسجلون ويشتركون ويدفعون وتُعتمد مدفوعاتهم،
          وادرس مجانًا أي دورة تختارها. أنشئ حسابك ليصلك كودك فورًا.
        </p>
        <button type="button" onClick={() => props.go("account")} className={`${btnPrimary} mt-5`}>إنشاء حسابي وكودي</button>
      </div>
    </div>
  );
  if (dataQ.isPending) return <p className="py-16 text-center font-bold text-[var(--dim)]">جارٍ فتح إحالاتك ومكافآتك…</p>;
  if (!dataQ.data) return (
    <div className="pt-8"><ErrorNote error={dataQ.error} />
      <button type="button" onClick={() => void dataQ.refetch()} className={`${btnPrimary} mt-4`}>حاول مرة أخرى</button>
    </div>
  );
  const d: ReferralsData = dataQ.data;
  return (
    <div className="pt-5">
      <p className="en text-sm font-black tracking-wide text-[var(--coral)]" dir="ltr">BAASHMOHANDIS REFERRAL &amp; REWARDS PROGRAM</p>
      <h1 className="mt-1 text-3xl font-black">إحالاتي ومكافآتي 🎁</h1>
      <p className="mt-1 leading-relaxed text-[var(--dim)]">
        ادعُ أصدقاءك وشاركهم فرصة التعلم. تُحتسب الإحالة ناجحة فقط بعد تسجيل صديقك واشتراكه
        ودفعه واعتماد الإدارة للدفع — لا زيارة الرابط ولا مجرد إنشاء الحساب.
      </p>
      <div className="mt-4"><InviteCard {...props} /></div>
      <section className={`${cardCls} mt-4`} aria-label="محفظة النقاط">
        <h2 className="text-xl font-black">محفظة نقاطك ⭐ {d.points.balance} نقطة</h2>
        <p className="mt-1 leading-relaxed text-[var(--dim)]">
          صديقك البجي بكودك بياخد 30 نقطة وانت بتاخد 40 نقطة فور تأكيد بريدو.
          اجمع 150 نقطة واستبدلها بجواز استكشاف 7 أيام: أول درسين من كل مستوى في باقي الكليات.
        </p>
        <button type="button" disabled={pointsMut.isPending || d.points.balance < 150}
          onClick={() => pointsMut.mutate()} className={`${btnPrimary} mt-3`}>
          {pointsMut.isPending ? "جارٍ التفعيل…" : d.points.balance >= 150
            ? "استبدل 150 نقطة بجواز استكشاف 7 أيام"
            : `تحتاج ${150 - d.points.balance} نقطة إضافية للجواز`}
        </button>
        <ErrorNote error={pointsMut.error} />
        {d.points.history.length > 0 && (
          <ul className="mt-3 grid gap-1 text-sm font-bold text-[var(--dim)]">
            {d.points.history.map((h, i) => (
              <li key={i}>{h.points > 0 ? "+" : ""}{h.points} نقطة — {h.reason} · {h.createdAt.slice(0, 10)}</li>
            ))}
          </ul>
        )}
      </section>
      {done && <p className={`${successCls} mt-4`} role="status">{done}</p>}
      <ErrorNote error={redeemMut.error ?? refundMut.error} />

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          [`${d.stats.visits}`, "زيارة لرابطك"],
          [`${d.stats.registered}`, "حساب سجل من خلالك"],
          [`${d.stats.paid}`, "اشترك ودفع (أو قيد الاعتماد)"],
          [`${d.stats.approved} من ${d.target}`, "إحالة ناجحة معتمدة"],
        ].map(([v, l]) => (
          <div key={l} className="rounded-3xl border-2 border-[var(--border)] bg-[var(--surface)] p-4 text-center shadow-sm">
            <p className="text-2xl font-black">{v}</p><p className="mt-0.5 text-sm font-bold text-[var(--dim)]">{l}</p>
          </div>
        ))}
      </div>
      <div className={`${cardCls} mt-4`}>
        <p className="font-black">
          الإحالات الناجحة: {d.stats.inRound} من {d.target}
          {d.stats.remaining > 0
            ? ` · المتبقي: ${d.stats.remaining} ${d.stats.remaining === 1 ? "شخص" : "أشخاص"} للحصول على الدراسة المجانية`
            : " · أكملت هدفك 🎉"}
        </p>
        <div className="mt-2"><ProgressBar value={d.stats.inRound} total={d.target} color="var(--coral)" /></div>
        <div className="mt-3 flex gap-1.5" aria-hidden="true">
          {Array.from({ length: d.target }, (_, i) => (
            <span key={i} className={`flex h-9 flex-1 items-center justify-center rounded-xl ${i < d.stats.inRound ? "bg-[var(--coral)] text-white" : "bg-[var(--bg)] text-[var(--dim)]"}`}>
              <Users size={16} />
            </span>
          ))}
        </div>
      </div>

      {d.rewards.length > 0 && (
        <section className="mt-6" aria-label="مكافآتي">
          <h2 className="flex items-center gap-2 text-2xl font-black"><Trophy size={24} className="text-[var(--chalk)]" /> مكافآتي</h2>
          <div className="mt-3 grid gap-3">
            {d.rewards.map((rw) => (
              <div key={rw.id} className="rounded-3xl border-2 border-[var(--chalk)] bg-[var(--amber-soft)] p-5">
                <p className="font-black">
                  مكافأة الجولة {rw.round}: {REWARD_STATUS_AR[rw.status] ?? rw.status}
                  {rw.chosenLevel ? ` · ${levelName(rw.chosenLevel)}` : ""}
                  {rw.refundAmount ? ` · ${fmtMoney(rw.refundAmount, rw.currency)}` : ""}
                </p>
                {rw.adminNote && <p className="mt-1 font-bold">ملاحظة الإدارة: {rw.adminNote}</p>}
                {rw.status === "available" && (
                  <div className="mt-4 grid gap-4 lg:grid-cols-2">
                    <div className="rounded-2xl bg-[var(--surface)] p-4">
                      <p className="font-black">🎓 دراسة مجانية في أي دورة تختارها</p>
                      <label className="mt-2 block"><span className={labelCls}>اختر الدورة</span>
                        <select value={choice[rw.id] ?? "DEEP"}
                          onChange={(e) => setChoice({ ...choice, [rw.id]: e.target.value })}
                          className={inputCls} aria-label="اختر دورتك المجانية">
                          {LEVELS.filter((l) => l.id !== "PREA1").map((l) => <option key={l.id} value={l.id}>{levelName(l.id)}</option>)}
                        </select></label>
                      <button type="button" disabled={redeemMut.isPending}
                        onClick={() => redeemMut.mutate({ rewardId: rw.id, level: choice[rw.id] ?? "DEEP" })}
                        className={`${btnPrimary} mt-3 w-full`}>
                        افتح دورتي المجانية الآن
                      </button>
                      <p className="mt-1.5 text-sm text-[var(--dim)]">تُفتح بمدة الدورة نفسها فورًا دون دفع. وإن كانت مفعّلة لك مُدّدت مدتها حتى لا تضيع مكافأتك.</p>
                    </div>
                    <div className="rounded-2xl bg-[var(--surface)] p-4">
                      <p className="font-black">💳 أو استرد مبلغ دورة دفعتها سابقًا</p>
                      {d.myApprovedPayments.filter((x) => !x.refundUsed && x.amount).length ? (
                        <>
                          <label className="mt-2 block"><span className={labelCls}>اختر عملية الدفع المعتمدة</span>
                            <select value={refundChoice[rw.id] ?? ""}
                              onChange={(e) => setRefundChoice({ ...refundChoice, [rw.id]: e.target.value })}
                              className={inputCls} aria-label="اختر عملية الدفع للاسترداد">
                              <option value="">— اختر —</option>
                              {d.myApprovedPayments.filter((x) => !x.refundUsed && x.amount).map((x) => (
                                <option key={x.id} value={x.id}>
                                  {levelName(x.level)} · {fmtMoney(x.amount, x.currency)} · {x.createdAt.slice(0, 10)}
                                </option>
                              ))}
                            </select></label>
                          <button type="button" disabled={refundMut.isPending || !refundChoice[rw.id]}
                            onClick={() => refundMut.mutate({ rewardId: rw.id, paymentId: refundChoice[rw.id] ?? "" })}
                            className={`${btnGhost} mt-3 w-full`}>
                            اطلب الاسترداد بموافقة الإدارة
                          </button>
                          <p className="mt-1.5 text-sm text-[var(--dim)]">يُتحقق من الدفع الأصلي وملكيته وعدم استرداده قبلًا، ثم توافق الإدارة ويُرد عبر وسيلة الدفع الأصلية متى أمكن.</p>
                        </>
                      ) : (
                        <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                          لا دفعات معتمدة قابلة للاسترداد في حسابك الآن — اختر دورة مجانية بدلًا من ذلك.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mt-6" aria-label="قائمة إحالاتي">
        <h2 className="text-2xl font-black">من دعوتهم وحالة كل إحالة</h2>
        {d.referrals.length === 0 ? (
          <p className={`${cardCls} mt-3 text-[var(--dim)]`}>
            لم يسجل أحد من خلالك بعد. انسخ كودك <b className="en" dir="ltr">{d.code}</b> وشاركه مع أصدقائك في واتساب ووسائل التواصل.
          </p>
        ) : (
          <div className="mt-3 grid gap-2.5">
            {d.referrals.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--good-soft)] font-black text-[var(--good)]">
                  {r.referredName.slice(0, 1)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-black">{r.referredName}</p>
                  <p className="text-sm text-[var(--dim)]">
                    سجل {r.createdAt.slice(0, 10)} · {r.source === "link" ? "من رابطك" : "بكودك يدويًا"}
                    {r.approvedAt ? ` · اعتُمدت ${r.approvedAt.slice(0, 10)}` : ""}
                  </p>
                  {r.reviewNote && <p className="text-sm font-bold text-[var(--coral)]">{r.reviewNote}</p>}
                </div>
                <span className={`rounded-full px-3 py-1 text-sm font-black ${r.status === "approved" ? "bg-[var(--good)] text-white" : r.status === "rejected" ? "bg-[var(--coral)] text-white" : "bg-[var(--amber-soft)]"}`}>
                  {REF_STATUS_AR[r.status] ?? r.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {d.notifications.length > 0 && (
        <section className="mt-6" aria-label="إشعارات الإحالات">
          <h2 className="text-2xl font-black">إشعارات إحالاتك ومكافآتك</h2>
          <div className="mt-3 grid gap-2.5">
            {d.notifications.map((n) => (
              <div key={n.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                <p className="font-black">{n.title} <span className="text-xs font-bold text-[var(--dim)]">{n.createdAt.slice(0, 10)}</span></p>
                <p className="mt-0.5 text-sm leading-relaxed text-[var(--dim)]">{n.body}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/* ================= إدارة الإحالات والمكافآت ================= */
export function ReferralAdmin(props: PlatformProps) {
  const qc = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState("");
  const dataQ = useQuery({
    queryKey: ["admin-referrals"],
    queryFn: () => api.adminReferrals({}),
    enabled: props.platform.isOwner,
  });
  const invalidate = () => { void qc.invalidateQueries(); };
  const reviewMut = useMutation({
    mutationFn: (a: { referralId: string; decision: "approve" | "reject" | "suspicious" | "reset" }) =>
      api.adminReviewReferral({ referralId: a.referralId, decision: a.decision, note: notes[a.referralId] ?? "" }),
    onSuccess: () => { setSaved("سُجل قرارك في سجل التدقيق وطُبق على الإحالة."); invalidate(); },
  });
  const codeMut = useMutation({
    mutationFn: (a: { userId: string; status: "active" | "disabled" }) =>
      api.adminReferralCodeStatus({ userId: a.userId, status: a.status, note: notes[a.userId] ?? "" }),
    onSuccess: () => { setSaved("حُدّثت حالة الكود وأُشعر صاحبه."); invalidate(); },
  });
  const rewardMut = useMutation({
    mutationFn: (a: { rewardId: string; decision: "approve_refund" | "mark_refund_paid" | "reject_refund" }) =>
      api.adminDecideReferralReward({ rewardId: a.rewardId, decision: a.decision, note: notes[a.rewardId] ?? "" }),
    onSuccess: () => { setSaved("سُجل قرار الاسترداد وأُشعر الطالب."); invalidate(); },
  });
  const settingsMut = useMutation({
    mutationFn: (a: {
      deepDiscountEnabled: boolean; deepDiscountPercent: number;
      referralEnabled: boolean; referralTarget: number; referralBaseUrl: string;
    }) => api.adminSaveDeepReferralSettings(a),
    onSuccess: () => { setSaved("حُفظت إعدادات الإنجليزية العميقة والإحالات."); invalidate(); },
  });
  const d = dataQ.data;
  const [form, setForm] = useState<null | {
    deepDiscountEnabled: boolean; deepDiscountPercent: string;
    referralEnabled: boolean; referralTarget: string; referralBaseUrl: string;
  }>(null);
  const f = form ?? (d ? {
    deepDiscountEnabled: d.settings.deepDiscountEnabled,
    deepDiscountPercent: String(d.settings.deepDiscountPercent),
    referralEnabled: d.settings.referralEnabled,
    referralTarget: String(d.settings.referralTarget),
    referralBaseUrl: d.settings.referralBaseUrl,
  } : null);
  if (dataQ.isPending) return <p className="py-10 text-center font-bold text-[var(--dim)]">جارٍ فتح إدارة الإحالات…</p>;
  if (!d || !f) return <div className="pt-4"><ErrorNote error={dataQ.error} /></div>;
  return (
    <div className="grid gap-5">
      <div>
        <p className="en text-sm font-black tracking-wide text-[var(--coral)]" dir="ltr">REFERRAL MANAGEMENT</p>
        <h2 className="text-2xl font-black">إدارة برنامج الإحالات والمكافآت</h2>
        <p className="mt-1 leading-relaxed text-[var(--dim)]">
          الإحالة لا تُحتسب إلا بعد تسجيل المدعو واشتراكه ودفعه واعتمادك للدفع.
          كل قرار هنا بسجل تدقيق وإشعار، ولا تُغيَّر سجلات الدفع أو الإحالات دون أثر واضح.
        </p>
      </div>
      {saved && <p className={successCls} role="status">{saved}</p>}
      <ErrorNote error={reviewMut.error ?? codeMut.error ?? rewardMut.error ?? settingsMut.error} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {[
          [`${d.totals.profiles}`, "صاحب كود إحالة"],
          [`${d.totals.visits}`, "زيارة روابط"],
          [`${d.totals.registered}`, "تسجيل من إحالة"],
          [`${d.totals.approved}`, "إحالة ناجحة معتمدة"],
          [`${d.totals.rewardsAvailable}`, "مكافأة متاحة لم تُستخدم"],
          [`${d.totals.refundsPending}`, "طلب استرداد بانتظارك"],
        ].map(([v, l]) => (
          <div key={l} className="rounded-3xl border-2 border-[var(--border)] bg-[var(--surface)] p-4 text-center shadow-sm">
            <p className="text-2xl font-black">{v}</p><p className="text-sm font-bold text-[var(--dim)]">{l}</p>
          </div>
        ))}
      </div>

      <form className={cardCls} noValidate onSubmit={(e) => {
        e.preventDefault();
        settingsMut.mutate({
          deepDiscountEnabled: f.deepDiscountEnabled,
          deepDiscountPercent: parseAmount(f.deepDiscountPercent) ?? 69,
          referralEnabled: f.referralEnabled,
          referralTarget: parseAmount(f.referralTarget) ?? 7,
          referralBaseUrl: f.referralBaseUrl.trim(),
        });
      }}>
        <h3 className="flex items-center gap-2 text-lg font-black"><ShieldCheck size={20} /> إعدادات البرنامج وخصم الإنجليزية العميقة</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="flex cursor-pointer items-center gap-2.5 font-bold">
            <input type="checkbox" checked={f.deepDiscountEnabled}
              onChange={(e) => setForm({ ...f, deepDiscountEnabled: e.target.checked })}
              className="h-6 w-6 accent-[#581c87]" />
            خصم Deep English للطالب السابق مفعّل
          </label>
          <label><span className={labelCls}>نسبة خصم الإنجليزية العميقة % (السعر الأصلي من صفحة الأسعار)</span>
            <input {...FIELDS.adminSaveDeepReferralSettings.deepDiscountPercent} inputMode="numeric"
              value={f.deepDiscountPercent}
              onChange={(e) => setForm({ ...f, deepDiscountPercent: cleanAmountInput(e.target.value) })}
              className={inputCls} /></label>
          <label className="flex cursor-pointer items-center gap-2.5 font-bold">
            <input type="checkbox" checked={f.referralEnabled}
              onChange={(e) => setForm({ ...f, referralEnabled: e.target.checked })}
              className="h-6 w-6 accent-[#c2410c]" />
            برنامج الإحالات والمكافآت مفعّل
          </label>
          <label><span className={labelCls}>عدد الإحالات الناجحة للمكافأة</span>
            <input {...FIELDS.adminSaveDeepReferralSettings.referralTarget} inputMode="numeric"
              value={f.referralTarget}
              onChange={(e) => setForm({ ...f, referralTarget: cleanAmountInput(e.target.value) })}
              className={inputCls} /></label>
          <label className="sm:col-span-2"><span className={labelCls}>رابط المنصة العام للإحالات (اختياري)</span>
            <input {...FIELDS.adminSaveDeepReferralSettings.referralBaseUrl} dir="ltr"
              placeholder="https://your-platform-link"
              value={f.referralBaseUrl}
              onChange={(e) => setForm({ ...f, referralBaseUrl: e.target.value })}
              className={inputCls} />
            <span className="mt-1 block text-sm font-bold text-[var(--dim)]">
              ضع رابط نشر منصتك العام ليشارك الطلاب روابط إحالة كاملة. اتركه فارغًا وسيشاركون أكوادهم نصيًا في واتساب.
            </span></label>
        </div>
        <button type="submit" disabled={settingsMut.isPending} className={`${btnPrimary} mt-4`}>
          {settingsMut.isPending ? "جارٍ الحفظ…" : "حفظ الإعدادات"}
        </button>
      </form>

      <section className={cardCls} aria-label="المكافآت والاستردادات">
        <h3 className="text-lg font-black">المكافآت المستحقة وطلبات الاسترداد</h3>
        {d.rewards.length === 0 && <p className="mt-2 text-[var(--dim)]">لا مكافآت بعد — تظهر هنا فور إكمال طالب عدد الإحالات المطلوب.</p>}
        <div className="mt-3 grid gap-3">
          {d.rewards.map((rw) => (
            <div key={rw.id} className="rounded-2xl border border-[var(--border)] p-4">
              <p className="font-black">
                {rw.userName} · الجولة {rw.round} · {REWARD_STATUS_AR[rw.status] ?? rw.status}
                {rw.chosenLevel ? ` · ${levelName(rw.chosenLevel)}` : ""}
                {rw.refundAmount ? ` · ${fmtMoney(rw.refundAmount, rw.currency)}` : ""}
              </p>
              <p className="text-sm text-[var(--dim)]">{rw.createdAt.slice(0, 10)}{rw.adminNote ? ` · ${rw.adminNote}` : ""}</p>
              {(rw.status === "refund_requested" || rw.status === "refund_approved") && (
                <div className="mt-3 grid gap-2.5">
                  <input {...FIELDS.adminDecideReferralReward.note} value={notes[rw.id] ?? ""} onChange={(e) => setNotes({ ...notes, [rw.id]: e.target.value })}
                    placeholder="ملاحظة/سبب (مطلوب عند الرفض، ووسيلة التنفيذ عند الإتمام)"
                    aria-label={`ملاحظة استرداد ${rw.userName}`} className={inputCls} />
                  <div className="flex flex-wrap gap-2">
                    {rw.status === "refund_requested" && (
                      <button type="button" disabled={rewardMut.isPending}
                        onClick={() => rewardMut.mutate({ rewardId: rw.id, decision: "approve_refund" })}
                        className="min-h-12 rounded-2xl bg-[var(--good)] px-5 py-2.5 font-black text-white transition active:scale-95">
                        الموافقة على الاسترداد
                      </button>
                    )}
                    {rw.status === "refund_approved" && (
                      <button type="button" disabled={rewardMut.isPending}
                        onClick={() => rewardMut.mutate({ rewardId: rw.id, decision: "mark_refund_paid" })}
                        className="min-h-12 rounded-2xl bg-[var(--board)] px-5 py-2.5 font-black text-white transition active:scale-95">
                        نفّذت التحويل — علّمه منفذًا
                      </button>
                    )}
                    <button type="button" disabled={rewardMut.isPending}
                      onClick={() => rewardMut.mutate({ rewardId: rw.id, decision: "reject_refund" })}
                      className="min-h-12 rounded-2xl border-2 border-[var(--coral)] px-5 py-2.5 font-black text-[var(--coral)] transition active:scale-95">
                      رفض مع السبب
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className={cardCls} aria-label="كل الإحالات">
        <h3 className="text-lg font-black">كل الإحالات ومصدر كل تسجيل وحالة دفعه</h3>
        {d.referrals.length === 0 && <p className="mt-2 text-[var(--dim)]">لا إحالات مسجلة بعد.</p>}
        <div className="mt-3 grid gap-3">
          {d.referrals.map((r) => (
            <div key={r.id} className="rounded-2xl border border-[var(--border)] p-4">
              <p className="font-black">
                {r.referrerName} <span className="en text-sm" dir="ltr">({r.code})</span> ← دعا {r.referredName}
              </p>
              <p className="mt-0.5 text-sm leading-relaxed text-[var(--dim)]">
                {r.referredEmail} · المصدر: {r.source === "link" ? "رابط إحالة" : "كود يدوي"} · {r.createdAt.slice(0, 10)}
                <br />الحالة: <b className="text-[var(--text)]">{REF_STATUS_AR[r.status] ?? r.status}</b>
                {" "}· دفع المدعو: {r.paymentStatus}
                {r.reviewNote ? <><br />ملاحظة: {r.reviewNote}</> : null}
              </p>
              <div className="mt-3 grid gap-2.5">
                <input {...FIELDS.adminReviewReferral.note} value={notes[r.id] ?? ""} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })}
                  placeholder="سبب/ملاحظة القرار (مطلوب عند الرفض)"
                  aria-label={`ملاحظة إحالة ${r.referredName}`} className={inputCls} />
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={reviewMut.isPending}
                    onClick={() => reviewMut.mutate({ referralId: r.id, decision: "approve" })}
                    className="min-h-12 rounded-2xl bg-[var(--good)] px-4 py-2.5 font-black text-white transition active:scale-95">
                    اعتماد (بعد دفع معتمد)
                  </button>
                  <button type="button" disabled={reviewMut.isPending}
                    onClick={() => reviewMut.mutate({ referralId: r.id, decision: "suspicious" })}
                    className="min-h-12 rounded-2xl bg-[var(--amber-soft)] px-4 py-2.5 font-black transition active:scale-95">
                    تعليمها مشبوهة للمراجعة
                  </button>
                  <button type="button" disabled={reviewMut.isPending}
                    onClick={() => reviewMut.mutate({ referralId: r.id, decision: "reject" })}
                    className="min-h-12 rounded-2xl border-2 border-[var(--coral)] px-4 py-2.5 font-black text-[var(--coral)] transition active:scale-95">
                    رفض مع السبب
                  </button>
                  <button type="button" disabled={reviewMut.isPending}
                    onClick={() => reviewMut.mutate({ referralId: r.id, decision: "reset" })}
                    className="min-h-12 rounded-2xl border-2 border-[var(--border)] px-4 py-2.5 font-black transition active:scale-95">
                    إعادة للحالة التلقائية
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className={cardCls} aria-label="أصحاب أكواد الإحالة">
        <h3 className="text-lg font-black">أصحاب أكواد الإحالة وأداؤهم</h3>
        <div className="mt-3 grid gap-2.5">
          {d.profiles.map((pr) => (
            <div key={pr.userId} className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border)] p-4">
              <div className="min-w-0 flex-1">
                <p className="font-black">{pr.userName} <span className="en text-sm" dir="ltr">{pr.code}</span>
                  {pr.status === "disabled" && <span className="ms-2 rounded-full bg-[var(--coral)] px-2.5 py-0.5 text-xs font-black text-white">معطّل</span>}
                </p>
                <p className="text-sm text-[var(--dim)]">
                  {pr.email} · زيارات {pr.visits} · تسجيلات {pr.registered} · ناجحة معتمدة {pr.approved} · مكافآت {pr.rewards}
                </p>
              </div>
              <button type="button" disabled={codeMut.isPending}
                onClick={() => codeMut.mutate({ userId: pr.userId, status: pr.status === "disabled" ? "active" : "disabled" })}
                className={`min-h-12 rounded-2xl px-4 py-2.5 font-black transition active:scale-95 ${pr.status === "disabled" ? "bg-[var(--good)] text-white" : "border-2 border-[var(--coral)] text-[var(--coral)]"}`}>
                {pr.status === "disabled" ? "إعادة تفعيل الكود" : "تعطيل الكود"}
              </button>
            </div>
          ))}
        </div>
      </section>
      <p className="flex items-center gap-2 text-sm font-bold text-[var(--dim)]">
        <Wallet size={16} /> الاسترداد لا يُخصم من أموال الإحالات أو مستحقات طلاب آخرين، ولا يُنفذ إلا بعد موافقتك وتحويلك الفعلي.
      </p>
    </div>
  );
}
