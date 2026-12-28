import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity, Award, Bell, BookOpen, Bot, CalendarCheck, Check, ClipboardList, CreditCard, GraduationCap,
  ChevronDown, ChevronLeft, Gift, Heart, LayoutDashboard, LifeBuoy, Lock, LogOut, Menu, MessageCircle, Mic,
  NotebookPen, Play, Search, Settings, ShieldCheck, Sparkles, Star, Ticket, TrendingUp, UserRound, Users, Volume2, Wallet, X
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields";
import type { Actions } from "../../server/src/actions";
import { LESSONS, LEVELS, toPurchasable, type LevelId, type PurchasableLevelId } from "./curriculum";
import { TERM_FIELDS, type Term } from "./terms";
import {
  AccentToggle, ErrorNote, ListenBtn, ProgressBar, QuizRunner, VoiceRecorder,
  btnGhost, btnPrimary, cardCls, cleanAmountInput, getAccent, inputCls, labelCls, normalizeDigits,
  parseAmount, seededShuffle, speak, successCls, todayStr, warnCls, type Accent, type QuizQ,
} from "./ui";
import {
  AcademicPage, AdminRoomPage, EnrollmentAdmin, FinalExamPanel, HomeworkPage,
  HomeworkQueueAdmin, LessonControlAdmin, PolicyAdmin,
} from "./Academic";
import { AcademyCards, ReferralAdmin, ReferralsPage } from "./Academies";
import { NOTIF_CATEGORY_AR, NotificationSettingsCard, SmartNotificationsAdmin } from "./Notifications";
import { AssistantPage, WhatsAppAdmin } from "./WhatsApp";
import { CommunicationPreferencesCard, SupportAdmin, SupportSection } from "./Support";
import { AuthJourneyAdmin, AuthPage, JourneyPage } from "./AuthJourney";
import { OverpaymentRefundCard, SecurityAdmin, SecuritySection } from "./Security";
import { BANK_CATALOG, BankPicker, bankAccounts } from "./Banks";
import { AdminCertificatesPage, MyCertificatesSection, certStatusBadge } from "./Certificates";
import {
  levelName, fmtDate, subStatusAr, accountStatusAr, payStatusAr, WhatsAppChannelLink, currencyAr, fmtMoney, offerStateAr, coursePrice, afterDiscount, deepDiscountFor, welcomeBase, AccountExitCard,
  type Platform, type PageId, type PlatformProps, type AccountSection
} from "./shared";
const FIELDS = actionFields<typeof Actions>();
export { AcademicPage, AdminRoomPage, HomeworkPage };
export {
  levelName, fmtDate, subStatusAr, accountStatusAr, payStatusAr, journeyStatusAr, WhatsAppChannelLink, currencyAr, fmtMoney, offerStateAr, coursePrice, afterDiscount, deepDiscountFor, welcomeBase, AccountExitCard,
  type Platform, type PageId, type PlatformProps, type AccountSection,
} from "./shared";

export function OffersCard(props: PlatformProps) {
  const { platform } = props;
  const o = platform.offers;
  if (!o || !o.enabled || o.mine.state === "staff") return null;
  const mine = o.mine;
  const stats: [string, string][] = mine.state === "active"
    ? [
        [`خصم ${o.welcomePercent}%`, "العرض الترحيبي"],
        ["وصول شامل فعال", "كل الدورات والمستويات والأقسام"],
        [`${mine.remainingDays} يومًا`, "الأيام المتبقية"],
        [mine.welcomeExpiresAt?.slice(0, 10) ?? "—", "تاريخ انتهاء العرض"],
      ]
    : mine.state === "used" || mine.postDiscountActive
      ? [
          [mine.state === "used" ? "انتهى العرض الترحيبي" : "خصمك الدائم مفعّل",
            mine.state === "used" ? "تقدمك ونتائجك محفوظة" : "تقدمك واشتراكاتك محفوظة"],
          [`خصم دائم ${o.postPercent}%`, "على الدورات المؤهلة"],
          [`تدفع ${100 - o.postPercent}% فقط`, "من السعر الأصلي لأي دورة"],
          ["دورات متعددة", "لكل دورة مدتها المستقلة"],
        ]
      : [
          [`خصم ${o.welcomePercent}%`, "على اشتراكك الأول"],
          [`${o.welcomeDays} يومًا`, "وصول شامل كامل"],
          ["كل شيء مفتوح", "دورات ومستويات وتساهيل ومميزات"],
          [`ثم خصم دائم ${o.postPercent}%`, "بعد انتهاء العرض"],
        ];
  return (
    <section className="overflow-hidden rounded-[24px] text-white shadow-lg"
      style={{ background: "linear-gradient(145deg, #052e22 0%, var(--board) 55%, var(--board-2) 100%)" }}
      aria-label="عروضك واشتراكاتك">
      <div className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--chalk)] text-[#241a02] shadow-[0_3px_0_rgba(0,0,0,.3)]">
            <Ticket size={22} />
          </span>
          <h2 className="text-xl font-black sm:text-2xl">عروضك واشتراكاتك</h2>
          <span className="ms-auto rounded-full bg-white/15 px-3.5 py-1 text-sm font-black">
            {mine.state === "active" ? "حالة الحساب: وصول شامل فعال"
              : mine.state === "pending" ? "طلبك بانتظار اعتماد الإدارة"
              : mine.state === "used" || mine.postDiscountActive ? `خصمك الدائم ${o.postPercent}% يعمل الآن`
              : mine.state === "eligible" ? "عرض ترحيبي لمرة واحدة — بلا تاريخ انتهاء للحملة"
              : mine.state === "guest" ? "لكل طالب جديد مرة واحدة"
              : "حالة عروضك"}
          </span>
        </div>
        <p className="mt-3 max-w-3xl leading-relaxed opacity-95">
          {mine.state === "active"
            ? `أنت الآن في العرض الترحيبي بخصم ${o.welcomePercent}%: كل الدورات والمستويات والأقسام التعليمية والمميزات المدفوعة مفتوحة لك دون استثناء ودون حد لعدد الدروس، وتنقّل بين الكورسات بحرية حتى ${mine.welcomeExpiresAt?.slice(0, 10) ?? ""}. بعد الانتهاء يبقى تقدمك محفوظًا وتحصل على خصم دائم ${o.postPercent}% عند شراء أي دورة.`
            : mine.state === "pending"
              ? "وصل طلب دفع عرضك الترحيبي إلى الإدارة وهو قيد المراجعة. فور الاعتماد يُفتح لك كل شيء في المنصة ويبدأ عدّ أيام العرض من يوم التفعيل كيوم أول، ويصلك إشعار هنا."
              : mine.state === "used"
                ? `انتهى عرضك الترحيبي وتوقفت الدورات التي لم تشترها بصورة مستقلة، لكن حسابك وتقدمك ودروسك المكتملة ونتائجك محفوظة. أنت الآن تحصل على خصم دائم ${o.postPercent}%: تدفع ${100 - o.postPercent}% فقط من السعر الأصلي لأي دورة مؤهلة، ويمكنك شراء أكثر من دورة ولكل واحدة مدتها المستقلة.`
              : mine.postDiscountActive
                ? `حسابك وتقدمك واشتراكاتك محفوظة، وخصمك الدائم ${o.postPercent}% يعمل الآن: تدفع ${100 - o.postPercent}% فقط من السعر الأصلي لأي دورة مؤهلة، ويمكنك شراء أكثر من دورة ولكل واحدة مدتها المستقلة.`
                : mine.state === "ineligible"
                  ? `${mine.reasonAr || "العرض الترحيبي متاح مرة واحدة لكل طالب جديد."} ${mine.postDiscountActive ? `وخصمك الدائم ${o.postPercent}% يعمل عند شراء الدورات.` : "إن كان هذا حسابك الأول فعلًا تواصل مع الإدارة لمراجعة أهليتك."}`
                  : `كل طالب يسجل لأول مرة يحصل تلقائيًا على عرض ترحيبي بخصم ${o.welcomePercent}% على اشتراكه الأول: بعد اعتماد الدفع تُفتح له جميع الدورات والمستويات والأقسام والمميزات المدفوعة لمدة ${o.welcomeDays} يومًا كاملة دون شراء كل دورة منفصلة. العرض مرة واحدة لكل طالب وبلا تاريخ انتهاء — سجّل اليوم أو بعد سنة وتحصل عليه. وبعد انتهائه خصم دائم ${o.postPercent}% على الدورات.`}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {stats.map(([v, l]) => (
            <div key={l} className="rounded-2xl bg-white/10 p-3.5 text-center">
              <p className="font-black text-[var(--chalk)]">{v}</p>
              <p className="mt-0.5 text-sm opacity-90">{l}</p>
            </div>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          {mine.state === "active" ? (
            <>
              <button type="button" onClick={() => props.go("levels")}
                className="min-h-[52px] rounded-2xl bg-[var(--chalk)] px-7 py-3 font-black text-[#241a02] shadow-[0_4px_0_rgba(0,0,0,.3)] transition active:translate-y-[2px] active:shadow-none">
                استعراض الدورات والدروس
              </button>
              <button type="button" onClick={() => props.go("tasahil")}
                className="min-h-[52px] rounded-2xl border-2 border-white/50 px-6 py-3 font-black transition active:translate-y-[2px]">
                أكاديمية تساهيل العلمي
              </button>
              <button type="button" onClick={() => props.go("fees")}
                className="min-h-[52px] rounded-2xl border-2 border-white/50 px-6 py-3 font-black transition active:translate-y-[2px]">
                اشتراكاتي ومدفوعاتي
              </button>
            </>
          ) : mine.state === "guest" ? (
            <button type="button" onClick={() => props.go("account")}
              className="min-h-[52px] rounded-2xl bg-[var(--chalk)] px-7 py-3 font-black text-[#241a02] shadow-[0_4px_0_rgba(0,0,0,.3)] transition active:translate-y-[2px] active:shadow-none">
              أنشئ حسابك وخذ عرضك الترحيبي
            </button>
          ) : (
            <button type="button" onClick={() => props.go("fees")}
              className="min-h-[52px] rounded-2xl bg-[var(--chalk)] px-7 py-3 font-black text-[#241a02] shadow-[0_4px_0_rgba(0,0,0,.3)] transition active:translate-y-[2px] active:shadow-none">
              {mine.state === "eligible" ? `فعّل عرضك الترحيبي بخصم ${o.welcomePercent}%`
                : mine.state === "pending" ? "متابعة طلب العرض الترحيبي"
                : `استعرض الدورات واستفد من خصمك الدائم ${o.postPercent}%`}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

function usePlatformMutation<TArgs>(fn: (a: TArgs) => Promise<Platform>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => { qc.invalidateQueries(); },
  });
}

/* محتوى تعليمي من الخادم فقط بعد التحقق من اشتراك مفعّل */
export type LibraryContent = ApiResponse<typeof api, "getLibraryContent">;
export function useLibrary(token: string | undefined, kind: "phonics" | "terms") {
  return useQuery({
    queryKey: ["library", kind, token ?? ""],
    queryFn: () => api.getLibraryContent({ token, kind }),
  });
}
export function LibraryGate(props: PlatformProps & { loading: boolean; error: unknown }) {
  if (props.loading) return <p className="pt-10 text-center font-bold text-[var(--dim)]">جارٍ تحميل المحتوى من الخادم…</p>;
  return (
    <div className="pt-8">
      <div className={`${cardCls} mx-auto max-w-xl text-center`}>
        <Lock size={40} className="mx-auto text-[var(--coral)]" />
        <h1 className="mt-3 text-xl font-black">هذا المحتوى لطلاب المنصة المفعّلين</h1>
        <p className="mt-2 leading-relaxed text-[var(--dim)]">
          {props.error instanceof Error ? props.error.message : "المدرسة مغلقة باشتراك: أنشئ حسابك وادفع رسوم مستواك، وبعد اعتماد الإدارة للدفع يُفتح محتوى مستواك كاملًا."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={() => props.go(props.platform.me ? "fees" : "account")} className={btnPrimary}>
            {props.platform.me ? "الرسوم وإكمال الاشتراك" : "إنشاء حساب والاشتراك"}
          </button>
          <button type="button" onClick={() => props.go("home")} className={btnGhost}>الصفحة الرئيسية</button>
        </div>
      </div>
    </div>
  );
}

/* ================= الأصوات والنطق ================= */
export function PhonicsPage(props: PlatformProps) {
  const libQ = useLibrary(props.token, "phonics");
  if (!libQ.data) return <LibraryGate {...props} loading={libQ.isPending} error={libQ.error} />;
  return <PhonicsContent content={libQ.data} />;
}
function PhonicsContent({ content }: { content: LibraryContent }) {
  const LETTERS = content.letters;
  const SOUND_GROUPS = content.soundGroups;
  const LISTENING = content.listening;
  const [accent, setAccent] = useState<Accent>(getAccent());
  const [letter, setLetter] = useState(LETTERS[1]!); // B
  const [groupId, setGroupId] = useState(SOUND_GROUPS[0]!.id);
  const [quizRun, setQuizRun] = useState(0);
  const [showTranscript, setShowTranscript] = useState<string | null>(null);
  const [listenAnswers, setListenAnswers] = useState<Record<string, number>>({});
  const group = SOUND_GROUPS.find((g) => g.id === groupId) ?? SOUND_GROUPS[0]!;

  const letterQuiz = useMemo<QuizQ[]>(() => {
    const picked = seededShuffle(LETTERS, "letters" + quizRun).slice(0, 8);
    return picked.map((l) => {
      const snd = l.sounds[0]!;
      const others = seededShuffle(LETTERS.filter((x) => x.upper !== l.upper), l.upper + quizRun)
        .slice(0, 3).map((x) => `${x.upper}${x.lower} — ${x.sounds[0]!.example}`);
      const correct = `${l.upper}${l.lower} — ${snd.example}`;
      const options = seededShuffle([correct, ...others], "q" + l.upper + quizRun);
      return {
        q: `استمع إلى الصوت ${snd.ipa} ثم اختر الحرف وكلمته:`,
        options, answer: options.indexOf(correct), speakText: snd.example,
        explain: `${l.upper}${l.lower} صوته ${snd.ipa} كما في ${snd.example} (${snd.exampleAr}).`,
      };
    });
  }, [quizRun]);

  return (
    <div className="pt-5">
      <h1 className="text-2xl font-black">الأصوات والنطق <span className="en text-[var(--dim)]">Phonics & Pronunciation</span></h1>
      <p className="mt-1 leading-relaxed text-[var(--dim)]">
        اسم الحرف ليس صوته: حرف B اسمه <span className="en font-bold">/biː/</span> لكن صوته <span className="en font-bold">/b/</span> كما في ball.
        هنا تتعلم كل حرف باسمه وصوته ورمزه الصوتي IPA وكلماته، وتسمع ببطء وبالسرعة الطبيعية، وتسجل صوتك وتقارن.
        الصوت المرجعي مولّد بنطق المتصفح (TTS) وليس تسجيلًا بشريًا، والصوت المنفرد تقريب صوتي للوحدة الصوتية.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <AccentToggle accent={accent} setAccent={setAccent} />
        <p className="text-sm font-bold text-[var(--dim)]">
          {accent === "en-US" ? "النطق الأمريكي: يُنطق حرف r دائمًا، وhot أقرب إلى /hɑːt/." : "النطق البريطاني: r صامتة غالبًا في آخر الكلمة (car = /kɑː/)، وhot = /hɒt/."}
        </p>
      </div>

      <h2 className="mt-7 text-lg font-black">الحروف الـ26: الاسم والصوت</h2>
      <div className="mt-3 grid grid-cols-5 gap-2 sm:grid-cols-7 lg:grid-cols-9" role="group" aria-label="اختر حرفًا">
        {LETTERS.map((l) => (
          <button key={l.upper} type="button" onClick={() => setLetter(l)} aria-pressed={letter.upper === l.upper}
            aria-label={`حرف ${l.upper} صوته ${l.sounds[0]!.ipa}`}
            className={`rounded-2xl border-2 py-2.5 text-center transition active:scale-95 ${
              letter.upper === l.upper ? "border-[var(--board)] bg-[var(--board)] text-[#fdf6df]" : "border-[var(--border)] bg-[var(--surface)]"}`}>
            <span className="en block text-xl font-black leading-none">{l.upper}{l.lower}</span>
            <span className="en mt-1 block text-xs opacity-80">{l.sounds.map((s) => s.ipa).join(" ")}</span>
          </button>
        ))}
      </div>

      <section className={`${cardCls} mt-4`} aria-label={`تفاصيل حرف ${letter.upper}`}>
        <div className="flex flex-col items-stretch gap-5 sm:flex-row sm:items-start">
          <div className="shrink-0 rounded-3xl px-7 py-5 text-center text-[#fdf6df]" style={{ background: "linear-gradient(150deg, var(--board), var(--board-2))" }}>
            <p className="en text-6xl font-black leading-none">{letter.upper}<span className="text-4xl">{letter.lower}</span></p>
            <p className="mt-2 text-sm opacity-90">اسم الحرف: <span className="en font-bold">{letter.nameIpa}</span></p>
            <button type="button" onClick={() => speak(letter.nameSay, { accent })}
              className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[var(--chalk)] px-4 py-1.5 text-sm font-black text-[#241a02] active:scale-95 transition">
              <Volume2 size={15} /> اسمع اسم الحرف
            </button>
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-black">أصوات الحرف (Phonemes):</p>
            <div className="mt-2 grid gap-3">
              {letter.sounds.map((s) => (
                <div key={s.ipa + s.example} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="en rounded-full bg-[var(--board)] px-3.5 py-1 text-lg font-black text-[var(--chalk)]">{s.ipa}</span>
                    <button type="button" onClick={() => speak(s.say, { accent, rate: 0.6 })}
                      aria-label={`اسمع صوت ${s.ipa} منفردًا`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[var(--coral)] px-4 py-1.5 text-sm font-black text-white active:scale-95 transition">
                      <Volume2 size={15} /> الصوت منفردًا
                    </button>
                    <span className="en text-xl font-bold" dir="ltr">{s.example}</span>
                    <span className="font-bold text-[var(--dim)]">{s.exampleAr}</span>
                    <ListenBtn text={s.example} accent={accent} />
                    <ListenBtn text={s.example} accent={accent} slow />
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">حركة الفم: {s.mouthAr}</p>
                </div>
              ))}
            </div>
            <p className="mt-4 font-black">كلمات تبدأ بالحرف:</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {letter.words.map((wd) => (
                <button key={wd.en} type="button" onClick={() => speak(wd.en, { accent })}
                  aria-label={`استمع إلى ${wd.en} بمعنى ${wd.ar}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg)] px-3.5 py-1.5 font-bold active:scale-95 transition">
                  <span className="en">{wd.en}</span> · {wd.ar} <Volume2 size={14} />
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-5">
          <VoiceRecorder target={letter.sounds[0]!.example} accent={accent} />
        </div>
      </section>

      <h2 className="mt-8 text-lg font-black">مجموعات الأصوات Phonetics</h2>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="مجموعات الأصوات">
        {SOUND_GROUPS.map((g) => (
          <button key={g.id} type="button" onClick={() => setGroupId(g.id)} aria-pressed={groupId === g.id}
            className={`rounded-full px-4 py-1.5 text-sm font-bold transition active:scale-95 ${
              groupId === g.id ? "bg-[var(--board)] text-[#fdf6df]" : "border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}>
            {g.titleAr}
          </button>
        ))}
      </div>
      <section className={`${cardCls} mt-3`}>
        <p className="font-black">{group.titleAr} <span className="en text-[var(--dim)]">{group.titleEn}</span></p>
        <p className="mt-1 leading-relaxed text-[var(--dim)]">{group.explainAr}</p>
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {group.items.map((it) => (
            <div key={it.ipa + it.example} className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
              <span className="en shrink-0 rounded-xl bg-[var(--board)] px-2.5 py-1 font-black text-[var(--chalk)]">{it.ipa}</span>
              <div className="min-w-0 flex-1">
                <p className="en font-bold" dir="ltr">{it.example}</p>
                <p className="text-sm text-[var(--dim)]">{it.exampleAr} · {it.noteAr}</p>
              </div>
              <button type="button" onClick={() => speak(it.say, { accent, rate: 0.6 })} aria-label={`اسمع صوت ${it.ipa}`}
                className="shrink-0 rounded-full bg-[var(--coral)] p-2.5 text-white active:scale-95 transition"><Volume2 size={16} /></button>
              <button type="button" onClick={() => speak(it.example, { accent })} aria-label={`اسمع مثال ${it.example}`}
                className="shrink-0 rounded-full bg-[var(--chalk)] p-2.5 text-[#241a02] active:scale-95 transition"><Volume2 size={16} /></button>
            </div>
          ))}
        </div>
        <div className="mt-4">
          <VoiceRecorder target={group.items[0]!.example} accent={accent} />
        </div>
      </section>

      <h2 className="mt-8 text-lg font-black">مكتبة الاستماع</h2>
      <p className="mt-1 text-[var(--dim)]">حروف وكلمات وجمل ومحادثات وقصص ونصوص — استمع أولًا دون قراءة، أجب عن سؤال الفهم، ثم افتح النص المكتوب.</p>
      {LISTENING.length === 0 && (
        <p className="mt-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 font-bold text-[var(--dim)]">
          نصوص الاستماع تظهر هنا بمستوى اشتراكك المفعّل.
        </p>
      )}
      <div className="mt-3 grid gap-3">
        {LISTENING.map((item) => {
          const picked = listenAnswers[item.id];
          return (
            <article key={item.id} className={cardCls}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[var(--board)] px-3 py-1 text-xs font-black text-[#fdf6df]">{item.kind}</span>
                <span className="rounded-full border border-[var(--border)] px-3 py-1 text-xs font-black">{levelName(item.level)}</span>
                <p className="font-black">{item.titleAr} <span className="en text-[var(--dim)]">{item.titleEn}</span></p>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <ListenBtn text={item.text} accent={accent} label={`استمع إلى ${item.titleAr}`} />
                <ListenBtn text={item.text} accent={accent} slow label={`استمع ببطء إلى ${item.titleAr}`} />
                <button type="button" onClick={() => setShowTranscript(showTranscript === item.id ? null : item.id)}
                  className={btnGhost}>{showTranscript === item.id ? "أخفِ النص" : "النص المكتوب"}</button>
              </div>
              {showTranscript === item.id && (
                <div className="slide-in mt-3 rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-4">
                  <p className="en leading-relaxed" dir="ltr">{item.text}</p>
                  <p className="mt-2 leading-relaxed text-[var(--dim)]">{item.textAr}</p>
                </div>
              )}
              <p className="mt-4 font-black">{item.question.q}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {item.question.options.map((opt, i) => (
                  <button key={opt} type="button" onClick={() => setListenAnswers((a) => ({ ...a, [item.id]: i }))}
                    aria-pressed={picked === i}
                    className={`rounded-full border-2 px-4 py-2 font-bold transition active:scale-95 ${
                      picked === undefined ? "border-[var(--border)] bg-[var(--bg)]"
                      : i === item.question.answer ? "border-[var(--good)] bg-[var(--good)]/12"
                      : picked === i ? "border-[var(--coral)] bg-[var(--coral)]/12" : "border-[var(--border)] opacity-60"}`}>
                    {opt}
                  </button>
                ))}
              </div>
              {picked !== undefined && (
                <p className={`mt-2 font-black ${picked === item.question.answer ? "text-[var(--good)]" : "text-[var(--coral)]"}`}>
                  {picked === item.question.answer ? "صح! فهمت المسموع." : "استمع مرة أخرى ببطء ثم حاول."}
                </p>
              )}
            </article>
          );
        })}
      </div>

      <h2 className="mt-8 text-lg font-black">اختبار الأصوات</h2>
      <div className="mt-3">
        <QuizRunner key={quizRun} questions={letterQuiz} title="اختبار الحروف وأصواتها" onDone={() => {}} />
        <button type="button" onClick={() => setQuizRun((r) => r + 1)} className={`${btnGhost} mt-3`}>اختبار جديد</button>
      </div>
    </div>
  );
}

/* ================= الأطفال ================= */
const KIDS_COLORS = [
  { en: "red", ar: "أحمر", hex: "#dc2626" }, { en: "blue", ar: "أزرق", hex: "#2563eb" },
  { en: "green", ar: "أخضر", hex: "#16a34a" }, { en: "yellow", ar: "أصفر", hex: "#eab308" },
  { en: "orange", ar: "برتقالي", hex: "#ea580c" }, { en: "purple", ar: "بنفسجي", hex: "#9333ea" },
  { en: "pink", ar: "وردي", hex: "#ec4899" }, { en: "black", ar: "أسود", hex: "#111827" },
];
const KIDS_ANIMALS = [
  { en: "cat", ar: "قطة", sound: "meow", emoji: "🐱" }, { en: "dog", ar: "كلب", sound: "woof", emoji: "🐶" },
  { en: "cow", ar: "بقرة", sound: "moo", emoji: "🐮" }, { en: "duck", ar: "بطة", sound: "quack", emoji: "🦆" },
  { en: "lion", ar: "أسد", sound: "roar", emoji: "🦁" }, { en: "bird", ar: "طائر", sound: "tweet", emoji: "🐦" },
  { en: "fish", ar: "سمكة", sound: "swim", emoji: "🐠" }, { en: "horse", ar: "حصان", sound: "neigh", emoji: "🐴" },
];

export function KidsPage(props: PlatformProps) {
  const libQ = useLibrary(props.token, "phonics");
  const [accent] = useState<Accent>(getAccent());
  const [colorIdx, setColorIdx] = useState(0);
  const [colorPicked, setColorPicked] = useState<string | null>(null);
  const [count, setCount] = useState(3);
  const [countPicked, setCountPicked] = useState<number | null>(null);
  const kidsLessons = LESSONS.filter((l) => l.level === "KIDS");
  const target = KIDS_COLORS[colorIdx % KIDS_COLORS.length]!;
  const song = libQ.data?.kidsSong ?? null;
  const story = libQ.data?.listening.find((x) => x.id === "listen-story") ?? null;
  if (!libQ.data) return <LibraryGate {...props} loading={libQ.isPending} error={libQ.error} />;

  return (
    <div className="pt-5">
      <section className="overflow-hidden rounded-3xl p-6 text-white shadow-lg sm:p-8" style={{ background: "linear-gradient(140deg,#db2777,#9333ea)" }}>
        <p className="text-sm font-black opacity-90">English for Kids · مسار الأطفال</p>
        <h1 className="mt-2 text-3xl font-black">نتعلم ونلعب بالإنجليزية!</h1>
        <p className="mt-2 max-w-2xl leading-relaxed opacity-95">
          حروف وأرقام وألوان وأشكال وحيوانات وأغانٍ وقصص صوتية وألعاب واختبارات لطيفة،
          كلها ضمن اشتراك مسار الأطفال المفعّل، ويتابع ولي الأمر التقدم من حساب الطفل.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" onClick={() => kidsLessons[0] && props.openLesson(kidsLessons[0].id)}
            className="rounded-full bg-white px-6 py-3 font-black text-[#9d174d] active:scale-95 transition">ابدأ درس الحروف</button>
          <button type="button" onClick={() => props.go("fees")}
            className="rounded-full border-2 border-white/60 px-6 py-3 font-black active:scale-95 transition">اشتراك الأطفال والرسوم</button>
        </div>
      </section>

      <h2 className="mt-7 text-lg font-black">دروس الأطفال بالشرايح</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {kidsLessons.map((lesson, i) => {
          const locked = Boolean(lesson.lockedReason);
          return (
            <button key={lesson.id} type="button" onClick={() => props.openLesson(lesson.id)}
              className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 text-start shadow-sm active:scale-[.99] transition">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#db2777] font-black text-white">{i + 1}</span>
              <p className="mt-3 font-black">{lesson.titleAr}</p>
              <p className="en text-sm text-[var(--dim)]">{lesson.titleEn}</p>
              <p className="mt-1 text-sm text-[var(--dim)]">{lesson.minutes} دقائق · {lesson.words.length} كلمات</p>
              {locked
                ? <p className="mt-2 inline-flex items-center gap-1 text-sm font-black text-[var(--coral)]"><Lock size={15} /> يفتح بعد اعتماد واجب الدرس السابق</p>
                : <p className="mt-2 text-sm font-black text-[var(--good)]">مفتوح لاشتراكك</p>}
            </button>
          );
        })}
      </div>

      <div className="mt-7 grid gap-4 lg:grid-cols-2">
        <section className={cardCls} aria-label="لعبة الألوان">
          <h2 className="text-lg font-black">لعبة الألوان</h2>
          <p className="mt-1 text-[var(--dim)]">اسمع اللون ثم اضغط الدائرة الصحيحة.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <ListenBtn text={`Find the color ${target.en}`} accent={accent} label="اسمع اسم اللون المطلوب" />
            <button type="button" onClick={() => { setColorIdx((i) => i + 1); setColorPicked(null); }} className={btnGhost}>لون جديد</button>
          </div>
          <div className="mt-4 grid grid-cols-4 gap-3">
            {KIDS_COLORS.map((c) => (
              <button key={c.en} type="button" aria-label={`لون ${c.ar} ${c.en}`}
                onClick={() => { setColorPicked(c.en); speak(c.en, { accent }); }}
                className={`flex aspect-square flex-col items-center justify-center rounded-full text-white shadow transition active:scale-90 ${
                  colorPicked === c.en ? (c.en === target.en ? "ring-4 ring-[var(--good)]" : "ring-4 ring-[var(--coral)]") : ""}`}
                style={{ background: c.hex }}>
                <span className="en text-sm font-black">{c.en}</span>
                <span className="text-xs font-bold">{c.ar}</span>
              </button>
            ))}
          </div>
          {colorPicked && (
            <p className={`mt-3 font-black ${colorPicked === target.en ? "text-[var(--good)]" : "text-[var(--coral)]"}`}>
              {colorPicked === target.en ? `أحسنت! هذا هو ${target.ar} (${target.en}).` : `حاول مرة أخرى: ابحث عن ${target.ar}.`}
            </p>
          )}
        </section>

        <section className={cardCls} aria-label="لعبة العد">
          <h2 className="text-lg font-black">لعبة العدّ How many?</h2>
          <p className="mt-1 text-[var(--dim)]">عدّ النجوم ثم اختر الرقم الصحيح.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <ListenBtn text="How many stars?" accent={accent} />
            <button type="button" className={btnGhost}
              onClick={() => { setCount(1 + Math.floor(Math.random() * 10)); setCountPicked(null); }}>عدد جديد</button>
          </div>
          <p className="mt-4 flex flex-wrap gap-1 text-4xl" aria-label={`${count} نجوم`}>
            {Array.from({ length: count }, (_, i) => <Star key={i} size={36} className="fill-[var(--chalk)] text-[var(--chalk)]" />)}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {[count - 1, count, count + 1].filter((n) => n >= 1 && n <= 12).map((n) => (
              <button key={n} type="button" onClick={() => { setCountPicked(n); speak(String(n), { accent }); }}
                aria-pressed={countPicked === n}
                className={`en rounded-full border-2 px-5 py-2 text-lg font-black transition active:scale-95 ${
                  countPicked === null ? "border-[var(--border)] bg-[var(--bg)]"
                  : n === count ? "border-[var(--good)] bg-[var(--good)]/12"
                  : countPicked === n ? "border-[var(--coral)] bg-[var(--coral)]/12" : "border-[var(--border)] opacity-60"}`}>
                {n}
              </button>
            ))}
          </div>
          {countPicked !== null && (
            <p className={`mt-3 font-black ${countPicked === count ? "text-[var(--good)]" : "text-[var(--coral)]"}`}>
              {countPicked === count ? "صح! عدّك ممتاز." : "عدّ النجوم واحدة واحدة وحاول مجددًا."}
            </p>
          )}
        </section>
      </div>

      <h2 className="mt-7 text-lg font-black">الحيوانات وأصواتها</h2>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {KIDS_ANIMALS.map((a) => (
          <button key={a.en} type="button" onClick={() => speak(`The ${a.en} says ${a.sound}`, { accent })}
            aria-label={`اسمع ${a.en} بمعنى ${a.ar}`}
            className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 text-center shadow-sm active:scale-95 transition">
            <span className="block text-5xl" aria-hidden>{a.emoji}</span>
            <span className="en mt-2 block text-lg font-black">{a.en}</span>
            <span className="block font-bold text-[var(--dim)]">{a.ar} · يقول <span className="en">{a.sound}</span></span>
          </button>
        ))}
      </div>

      <div className="mt-7 grid gap-4 lg:grid-cols-2">
        {song && (
        <section className={cardCls}>
          <h2 className="text-lg font-black">{song.titleAr}</h2>
          <div className="mt-3 grid gap-2">
            {song.lines.map((line, i) => (
              <div key={line} className="flex items-center gap-3 rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-3">
                <p className="en flex-1 font-bold" dir="ltr">{line}</p>
                <p className="text-sm text-[var(--dim)]">{song.linesAr[i]}</p>
                <ListenBtn text={line} accent={accent} />
              </div>
            ))}
          </div>
          <div className="mt-3"><ListenBtn text={song.lines.join(" ")} accent={accent} label="اسمع الأغنية كاملة" /></div>
          <p className="mt-2 text-sm text-[var(--dim)]">أغنية أصلية كُتبت للمنصة وتُقرأ بنطق المتصفح بإيقاع بطيء للتدريب.</p>
        </section>
        )}

        {story && (
        <section className={cardCls}>
          <h2 className="text-lg font-black">قصة صوتية: {story.titleAr}</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <ListenBtn text={story.text} accent={accent} label="اسمع القصة" />
            <ListenBtn text={story.text} accent={accent} slow label="اسمع القصة ببطء" />
          </div>
          <p className="en mt-4 leading-relaxed" dir="ltr">{story.text}</p>
          <p className="mt-2 leading-relaxed text-[var(--dim)]">{story.textAr}</p>
          <p className="mt-4 rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-3 font-bold">
            متابعة ولي الأمر: تقدّم الطفل ودرجاته وحضوره تظهر في «حسابي» و«تقدمي» بعد تسجيل الدخول بحساب الطفل.
          </p>
        </section>
        )}
      </div>
    </div>
  );
}

/* ================= المصطلحات المهنية ================= */
export function TermsPage(props: PlatformProps) {
  const libQ = useLibrary(props.token, "terms");
  const [accent, setAccent] = useState<Accent>(getAccent());
  const [field, setField] = useState("medical");
  const [query, setQuery] = useState("");
  const [letter, setLetter] = useState("ALL");
  const [level, setLevel] = useState("ALL");
  const [onlyFav, setOnlyFav] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [quizField, setQuizField] = useState<string | null>(null);
  const [quizRun, setQuizRun] = useState(0);
  const favMut = usePlatformMutation((termId: string) => api.toggleFavorite({ token: props.token, termId }));

  const allTerms: Term[] = useMemo(() => [
    ...(libQ.data?.terms ?? []),
    ...props.platform.customTerms.map((t) => ({ ...t })),
  ], [libQ.data, props.platform.customTerms]);
  if (!libQ.data) return <LibraryGate {...props} loading={libQ.isPending} error={libQ.error} />;

  const shown = allTerms.filter((t) =>
    (field === "ALL" || t.field === field) &&
    (letter === "ALL" || t.term.toUpperCase().startsWith(letter)) &&
    (level === "ALL" || t.level === level) &&
    (!onlyFav || props.platform.favorites.includes(t.id)) &&
    (!query.trim() || t.term.toLowerCase().includes(query.trim().toLowerCase()) || t.ar.includes(query.trim())));

  const quizQuestions = useMemo<QuizQ[]>(() => {
    if (!quizField) return [];
    const pool = allTerms.filter((t) => t.field === quizField);
    return seededShuffle(pool, quizField + quizRun).slice(0, Math.min(8, pool.length)).map((t) => {
      const others = seededShuffle(pool.filter((x) => x.id !== t.id), t.id + quizRun).slice(0, 3).map((x) => x.ar);
      const options = seededShuffle([t.ar, ...others], "tq" + t.id + quizRun);
      return { q: `ما معنى المصطلح «${t.term}»؟`, options, answer: options.indexOf(t.ar), speakText: t.term, explain: t.definition };
    });
  }, [quizField, quizRun, allTerms]);

  return (
    <div className="pt-5">
      <h1 className="text-2xl font-black">المصطلحات المهنية <span className="en text-[var(--dim)]">Professional Terminology</span></h1>
      <p className="mt-1 leading-relaxed text-[var(--dim)]">
        مكتبة مستقلة عن المنهج العام: {allTerms.length} مصطلحًا في {TERM_FIELDS.length} تخصصًا، لكل مصطلح معناه ونطقه وIPA وتعريفه وشرحه ومثاله وسياقه المهني وكلماته المرتبطة واختبار قصير لتخصصه.
        ابحث بالتخصص أو الحرف أو المستوى، واحفظ مفضلتك.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <AccentToggle accent={accent} setAccent={setAccent} />
        <label className="min-w-56 flex-1">
          <span className="sr-only">ابحث في المصطلحات</span>
          <span className="relative block">
            <Search size={17} className="absolute start-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث: ventilator، تخدير، contract…"
              className={`${inputCls} ps-10`} />
          </span>
        </label>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-bold">
          <input type="checkbox" checked={onlyFav} onChange={(e) => setOnlyFav(e.target.checked)} className="h-6 w-6 shrink-0 accent-[#15803d]" />
          مفضلتي فقط
        </label>
      </div>

      <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3" role="group" aria-label="التخصصات المهنية">
        {TERM_FIELDS.map((f) => {
          const count = allTerms.filter((t) => t.field === f.id).length;
          return (
            <button key={f.id} type="button" onClick={() => setField(f.id)} aria-pressed={field === f.id}
              className={`rounded-3xl border-2 p-4 text-start transition active:scale-[.99] ${
                field === f.id ? "bg-[var(--surface)] shadow" : "border-[var(--border)] bg-[var(--surface)]"}`}
              style={field === f.id ? { borderColor: f.color } : undefined}>
              <span className="flex items-center gap-2.5">
                <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: f.color }} />
                <span className="font-black">{f.nameAr}</span>
                <span className="ms-auto text-sm font-bold text-[var(--dim)]">{count} مصطلحًا</span>
              </span>
              <span className="en mt-1 block text-sm text-[var(--dim)]">{f.nameEn}</span>
              <span className="mt-1.5 block text-xs leading-relaxed text-[var(--dim)]">{f.subfields.join(" · ")}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-1.5" role="group" aria-label="تصفية بحرف البداية">
        {["ALL", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((l) => (
          <button key={l} type="button" onClick={() => setLetter(l)} aria-pressed={letter === l}
            className={`en rounded-full px-2.5 py-1 text-sm font-black transition active:scale-95 ${
              letter === l ? "bg-[var(--board)] text-[#fdf6df]" : "border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}>
            {l === "ALL" ? "الكل" : l}
          </button>
        ))}
        <select value={level} onChange={(e) => setLevel(e.target.value)} aria-label="تصفية حسب المستوى"
          className="ms-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-bold">
          <option value="ALL">كل المستويات</option>
          {["A2", "B1", "B2", "C1"].map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
        {field !== "ALL" && (
          <button type="button" onClick={() => { setQuizField(field); setQuizRun((r) => r + 1); }}
            className="ms-auto inline-flex items-center gap-1.5 rounded-full bg-[var(--coral)] px-4 py-2 text-sm font-black text-white active:scale-95 transition">
            <ClipboardList size={15} /> اختبار قصير في هذا التخصص
          </button>
        )}
      </div>

      {quizField && quizQuestions.length > 0 && (
        <div className="mt-4">
          <QuizRunner key={quizField + quizRun} questions={quizQuestions}
            title={`اختبار مصطلحات: ${TERM_FIELDS.find((f) => f.id === quizField)?.nameAr ?? quizField}`} onDone={() => {}} />
          <button type="button" onClick={() => setQuizField(null)} className={`${btnGhost} mt-3`}>إغلاق الاختبار</button>
        </div>
      )}

      <p className="mt-5 font-bold text-[var(--dim)]">عرض {shown.length} مصطلحًا</p>
      {shown.length === 0 && (
        <div className={`${cardCls} mt-3 text-center`}>
          <p className="font-black">لا مصطلحات مطابقة.</p>
          <p className="mt-1 text-[var(--dim)]">{onlyFav && !props.platform.me ? "سجّل الدخول لحفظ المفضلة وعرضها." : "غيّر البحث أو التصفية."}</p>
          {!props.platform.me && <button type="button" onClick={() => props.go("account")} className={`${btnPrimary} mt-4`}>تسجيل الدخول</button>}
        </div>
      )}
      <div className="mt-3 grid gap-3">
        {shown.map((t) => {
          const open = openId === t.id;
          const fav = props.platform.favorites.includes(t.id);
          const fieldMeta = TERM_FIELDS.find((f) => f.id === t.field);
          return (
            <article key={t.id} className="overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
              <div className="flex items-center gap-3 p-4">
                <span className="h-10 w-2 shrink-0 rounded-full" style={{ background: fieldMeta?.color ?? "var(--board)" }} />
                <button type="button" onClick={() => setOpenId(open ? null : t.id)} aria-expanded={open}
                  className="min-w-0 flex-1 text-start active:scale-[.995] transition">
                  <span className="en block text-lg font-black break-words" dir="ltr">{t.term} <span className="text-sm font-bold text-[var(--dim)]">{t.ipa}</span></span>
                  <span className="block font-bold">{t.ar} <span className="text-sm font-normal text-[var(--dim)]">· {t.subfield} · {t.level}</span></span>
                </button>
                <ListenBtn text={t.term} accent={accent} label={`استمع إلى نطق ${t.term}`} />
                <button type="button" aria-label={fav ? `إزالة ${t.term} من المفضلة` : `حفظ ${t.term} في المفضلة`} aria-pressed={fav}
                  onClick={() => { if (props.platform.me) favMut.mutate(t.id); else props.go("account"); }}
                  className={`shrink-0 rounded-full p-2.5 transition active:scale-90 ${fav ? "bg-[var(--coral)] text-white" : "border border-[var(--border)] text-[var(--dim)]"}`}>
                  <Heart size={17} className={fav ? "fill-white" : ""} />
                </button>
              </div>
              {open && (
                <div className="slide-in border-t border-[var(--border)] p-4 sm:p-5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-4">
                      <p className="text-xs font-black text-[var(--coral)]">التعريف بالإنجليزية</p>
                      <p className="en mt-1 leading-relaxed" dir="ltr">{t.definition}</p>
                      <p className="mt-3 text-xs font-black text-[var(--coral)]">الشرح بالعربية</p>
                      <p className="mt-1 leading-relaxed">{t.explanation}</p>
                    </div>
                    <div className="rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-4">
                      <p className="text-xs font-black text-[var(--coral)]">مثال</p>
                      <p className="en mt-1 font-bold leading-relaxed" dir="ltr">{t.example}</p>
                      <p className="mt-1 text-[var(--dim)]">{t.exampleAr}</p>
                      <div className="mt-2 flex gap-2">
                        <ListenBtn text={t.example} accent={accent} label="استمع إلى جملة المثال" />
                        <ListenBtn text={t.example} accent={accent} slow label="استمع إلى المثال ببطء" />
                      </div>
                    </div>
                  </div>
                  <p className="mt-3 leading-relaxed"><b>السياق المهني:</b> {t.context}</p>
                  <p className="mt-1"><b>كلمات مرتبطة:</b> <span className="en" dir="ltr">{t.related}</span></p>
                  <div className="mt-4"><VoiceRecorder target={t.term} accent={accent} /></div>
                </div>
              )}
            </article>
          );
        })}
      </div>
      <ErrorNote error={favMut.error} />
    </div>
  );
}

/* ================= الرسوم والدفع والعروض ================= */
export function FeesPage(props: PlatformProps & { initialLevel?: LevelId; payNonce?: number }) {
  const { platform } = props;
  const staff = platform.isOwner || platform.me?.role === "teacher";
  const offers = platform.offers;
  const mine = offers?.mine;
  const welcomeMode = Boolean(platform.me && !staff && offers?.enabled && mine?.state === "eligible");
  const pendingWelcome = Boolean(platform.me && !staff && mine?.state === "pending");
  // الوصول الشامل و«مشتراة ومفعّلة» حقائق حسابي أنا فقط: الزائر لا يراها
  // أبدًا، والمالك يرى اشتراكات كل الطلاب في الإدارة لا على بطاقات الشراء
  const allAccess = Boolean(platform.me && platform.access.allAccess);
  const postActive = Boolean(mine?.postDiscountActive);
  const mySubs = platform.me
    ? platform.subscriptions.filter((s) => s.userId === platform.me?.id) : [];
  const myPayments = platform.me
    ? platform.payments.filter((p) => p.userId === platform.me?.id) : [];
  const [level, setLevel] = useState<LevelId>(
    () => props.initialLevel
      ?? (platform.access.nextLevel ?? platform.access.currentLevel ?? platform.me?.level ?? "A1") as LevelId);
  const [payError, setPayError] = useState("");
  // وصل الطالب بزر الدفع من داخل كورس: الكورس مختار وننزل به لقسم الدفع مباشرة
  useEffect(() => {
    if (!props.payNonce || !props.initialLevel) return;
    setLevel(props.initialLevel);
    const t = window.setTimeout(() => {
      document.getElementById("course-payment")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.payNonce]);
  const scrollToPayment = () => {
    window.setTimeout(() => {
      document.getElementById("course-payment")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };
  const [reference, setReference] = useState("");
  const [receipt, setReceipt] = useState<{ name: string; base64: string; mime: string } | null>(null);
  const [sent, setSent] = useState(false);
  const [methodId, setMethodId] = useState("");
  const [currency, setCurrency] = useState("SDG");
  const [couponCode, setCouponCode] = useState("");
  const [senderName, setSenderName] = useState("");
  const [transferredAmount, setTransferredAmount] = useState("");
  const [transferDate, setTransferDate] = useState("");
  const cfg = platform.configs.find((c) => c.level === level);
  const methods = platform.paymentMethods ?? [];
  const prices = (platform.levelPrices ?? []).filter((r) => r.level === level);
  const currencies = [...new Set(["SDG", "USD", ...prices.map((r) => r.currency), ...methods.map((m) => m.currency)])];
  const myCoupons = platform.me
    ? (platform.coupons ?? []).filter((c) => c.status === "active" && c.userId === platform.me?.id)
    : [];
  const selectedMethod = methods.find((m) => m.id === methodId);
  // اشتراكي السابق في الدورة المختارة لم ينتهِ بعد: لا شراء ثانيًا حتى تنتهي مدته
  const ownActiveSub = !welcomeMode
    ? mySubs.find((s) => s.level === level && s.effectiveStatus === "active")
    : undefined;
  const pendingSamePayment = !welcomeMode
    ? myPayments.find((p) => p.level === level && p.purpose === "level"
        && ["pending", "submitted", "under_review"].includes(p.status))
    : undefined;
  // حساب السعر المعروض يطابق حساب الخادم تمامًا: أصلي ← خصم العرض ← المطلوب
  const deepPercent = welcomeMode ? 0 : deepDiscountFor(platform, level);
  const postPercent = !welcomeMode && postActive && offers?.eligibleLevels.includes(level)
    ? (offers?.postPercent ?? 0) : 0;
  // خصم واحد فقط (الأفضل) بلا جمع: ترحيبي أو دائم أو خصم الإنجليزية العميقة الخاص
  const offerPercent = welcomeMode ? (offers?.welcomePercent ?? 0)
    : Math.max(postPercent, deepPercent);
  const discountSource = welcomeMode ? "welcome"
    : deepPercent > 0 && deepPercent >= postPercent ? "deep"
    : postPercent > 0 ? "post" : "";
  const discountLabel = discountSource === "welcome" ? `خصم العرض الترحيبي ${offerPercent}%`
    : discountSource === "deep" ? `خصمك الخاص بالإنجليزية العميقة ${offerPercent}% (طالب سابق — طُبق تلقائيًا)`
    : discountSource === "post" ? `خصمك الدائم ${offerPercent}%` : "";
  const baseAmount = welcomeMode
    ? welcomeBase(platform, level, currency)
    : coursePrice(platform, level, currency);
  const offerDiscount = baseAmount !== null && offerPercent > 0
    ? Math.floor((baseAmount * offerPercent) / 100) : 0;
  const payable = baseAmount === null ? null : baseAmount - offerDiscount;
  const couponBlocked = offerPercent > 0 && !offers?.stackingAllowed;
  const durationDays = welcomeMode ? (offers?.welcomeDays ?? 25) : (cfg?.durationDays ?? null);
  const [idemKey, setIdemKey] = useState(() => crypto.randomUUID());
  const payMut = usePlatformMutation(() => api.submitPayment({
    token: props.token,
    idempotencyKey: idemKey,
    level: welcomeMode ? "ALL" : toPurchasable(level),
    baseLevel: toPurchasable(level),
    amountSdg: null,
    reference, receiptName: receipt?.name ?? "",
    receiptBase64: receipt?.base64 ?? "", receiptMime: receipt?.mime ?? "",
    methodId, currency, amount: null,
    couponCode: couponBlocked ? "" : couponCode.trim().toUpperCase(),
    purpose: welcomeMode ? "welcome" : "level",
    senderName: senderName.trim(),
    transferredAmount: parseAmount(transferredAmount),
    transferDate,
    orderRef: platform.journey?.orderRef ?? "",
  }));

  const onFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      setReceipt({ name: file.name, base64: result.split(",")[1] ?? "", mime: file.type });
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="pt-5">
      <h1 className="text-3xl font-black">{platform.me ? "اشتراكي ومدفوعاتي 💳" : "الدورات والأسعار والعروض 💳"}</h1>
      <p className="mt-1 font-bold text-[var(--dim)]">
        {platform.me
          ? "هنا فقط: اشتراكك الحالي ودوراتك المشتراة وعروضك المؤهلة وتواريخ البداية والانتهاء وسجل مدفوعاتك وإيصالاتك والتجديد وشراء دورة جديدة."
          : "استعرض الدورات والأسعار والعروض قبل التسجيل؛ الدفع ورفع الإيصال من حسابك بعد إنشائه."}
      </p>
      <p className="mt-1 leading-relaxed text-[var(--dim)]">
        {offers?.enabled
          ? `نظام العروض الدائمة: الطالب الجديد يحصل مرة واحدة على خصم ${offers.welcomePercent}% ووصول شامل لكل الدورات والمستويات والأقسام والمميزات لمدة ${offers.welcomeDays} يومًا بعد اعتماد الدفع، وبعد انتهائه خصم دائم ${offers.postPercent}% عند شراء أي دورة مؤهلة (تدفع ${100 - offers.postPercent}% فقط) ولكل دورة مدتها المستقلة. `
          : "رسوم مستقلة لكل دورة بعملات متعددة ومدة اشتراك بالأيام تبدأ يوم اعتماد الدفع. "}
        الدفع داخل السودان ببنكك ووسائل محلية مع مراجعة إدارية للإيصال، وخارجه عند ربط بوابة دولية حقيقية. ولا تُجمع الخصومات فوق بعضها أبدًا: يُطبق الخصم الواحد الأفضل لك تلقائيًا.
        عند انتهاء أي اشتراك تُقفل دوراته المدفوعة وتبقى بياناتك وتقدمك ونتائجك محفوظة.
      </p>
      <div className="mt-3"><WhatsAppChannelLink platform={platform} /></div>
      <div className="mt-5"><OffersCard {...props} /></div>

      {platform.me && !staff && (
        <div className="mt-4 rounded-3xl border-2 border-[var(--chalk)] bg-[var(--amber-soft)] p-5">
          <p className="font-black">حالة حسابك: {accountStatusAr[platform.access.status] ?? platform.access.status}
            {allAccess ? " · وصول شامل فعال" : ""}</p>
          <p className="mt-1 leading-relaxed">
            {pendingWelcome
              ? "طلب دفع عرضك الترحيبي وصل الإدارة وهو بانتظار التأكيد. لن يُفتح أي محتوى قبل اعتماد الدفع؛ فور الاعتماد يُفتح لك كل شيء ويبدأ عدّ أيام العرض."
              : platform.access.status === "pending_verification"
                ? "طلب دفعك وصل الإدارة وهو بانتظار التأكيد. لن يُفتح أي محتوى تعليمي قبل اعتماد الدفع، وسيصلك إشعار فور التفعيل وبدء عدّ أيام الاشتراك."
                : welcomeMode
                  ? `اختر دورة البداية ووسيلة الدفع وحوّل المبلغ بعد خصم ${offers?.welcomePercent}% ثم ارفع الإيصال أو الرقم المرجعي. يبدأ عدّ ${offers?.welcomeDays} يومًا من يوم اعتماد الإدارة للدفع وتفعيل الوصول الشامل، لا من اليوم.`
                  : platform.access.status === "active"
                    ? allAccess
                      ? `وصولك الشامل مفعّل لكل الدورات والمستويات والأقسام — متبقي ${platform.access.remainingDays ?? "—"} يومًا، وينتهي ${platform.access.expirationDate?.slice(0, 10) ?? "—"} بتوقيت السودان. بعده يعمل خصمك الدائم ${offers?.postPercent ?? 35}% على شراء الدورات.`
                      : `اشتراكك مفعّل في ${platform.access.activeLevels.map(levelName).join(" و")} — متبقي ${platform.access.remainingDays ?? "—"} يومًا، وينتهي ${platform.access.expirationDate?.slice(0, 10) ?? "—"} بتوقيت السودان.`
                    : platform.access.status === "completed"
                      ? `أكملت ${platform.access.completedLevels.map(levelName).join(" و")} بنجاح. اشترِ الدورة التالية أدناه${postActive ? ` بخصمك الدائم ${offers?.postPercent}%` : ""}، ولا تُفتح إلا بعد دفع رسومها واعتماد الإدارة.`
                      : postActive
                        ? `انتهى عرضك الترحيبي وتقدمك محفوظ. استعرض كل الدورات أدناه بأسعارها الأصلية وخصمك الدائم ${offers?.postPercent}% وسعرها النهائي ومدة كل دورة قبل الشراء.`
                        : "محتوى الدورات مقفل حاليًا وبياناتك وتقدمك محفوظة. اشترِ دورتك أدناه لإعادة التفعيل."}
          </p>
        </div>
      )}

      <h2 className="mt-7 text-2xl font-black">
        {welcomeMode ? "اختر دورة البداية لعرضك الترحيبي" : "كل الدورات المتاحة للشراء"}
      </h2>
      <p className="mt-1 text-[var(--dim)]">
        {welcomeMode
          ? "سعر اشتراكك الأول موحّد مهما كانت دورة البداية؛ بعد اعتماد الدفع تُفتح لك كل الدورات والمستويات والأقسام."
          : postActive
            ? `السعر الأصلي وخصمك الدائم ${offers?.postPercent}% والسعر النهائي ومدة الوصول ظاهرة في كل دورة قبل الشراء. يمكنك شراء أكثر من دورة والاحتفاظ بكل واحدة بمدتها المستقلة.`
            : allAccess
              ? "كل هذه الدورات مفتوحة لك الآن ضمن وصولك الشامل. الأسعار أدناه هي ما ستدفعه بعد انتهاء العرض بخصمك الدائم."
              : "السعر الأصلي ومدة الوصول ظاهران في كل دورة قبل الشراء."}
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {LEVELS.filter((lv) => lv.id !== "PREA1").map((lv) => {
          const c = platform.configs.find((x) => x.level === lv.id);
          const ownActive = mySubs.some((s) => s.level === lv.id && (s.effectiveStatus === "active" || s.effectiveStatus === "grace"));
          const lessons = LESSONS.filter((l) => l.level === lv.id).length;
          const sdg = coursePrice(platform, lv.id, "SDG");
          const eligiblePost = Boolean(offers?.eligibleLevels.includes(lv.id));
          const cardDeep = deepDiscountFor(platform, lv.id);
          const cardPost = eligiblePost && (postActive || allAccess || mine?.state === "used")
            ? (offers?.postPercent ?? 0) : 0;
          const cardPercent = Math.max(cardDeep, cardPost);
          const showPost = sdg !== null && cardPercent > 0;
          return (
            <button key={lv.id} type="button" aria-pressed={level === lv.id}
              aria-label={ownActive ? `${lv.nameAr} — مشتراة ومفعّلة في حسابك` : `الدفع وشراء دورة ${lv.nameAr}`}
              onClick={() => { setLevel(lv.id); scrollToPayment(); }}
              className={`rounded-3xl border-2 bg-[var(--surface)] p-5 text-start shadow-sm transition active:scale-[.99] ${level === lv.id ? "" : "border-[var(--border)]"}`}
              style={level === lv.id ? { borderColor: lv.color } : undefined}>
              <span className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl text-white" style={{ background: lv.color }}>
                  <span className="en text-xs font-black">{lv.code}</span>
                </span>
                <span className="font-black">{lv.nameAr}</span>
                {ownActive
                  ? <span className="ms-auto rounded-full bg-[var(--good)] px-2.5 py-0.5 text-xs font-black text-white">مشتراة ومفعّلة</span>
                  : allAccess
                    ? <span className="ms-auto rounded-full bg-[var(--chalk)] px-2.5 py-0.5 text-xs font-black text-[#241a02]">مفتوحة بالوصول الشامل</span>
                    : null}
              </span>
              <span className="mt-2 block text-sm leading-relaxed text-[var(--dim)]">{lv.desc}</span>
              {sdg !== null ? (
                <span className="mt-3 block">
                  {showPost ? (
                    <>
                      <span className="text-base font-bold text-[var(--dim)] line-through">
                        السعر الأصلي: {sdg.toLocaleString("ar-SD")} جنيه سوداني
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[var(--coral)] px-2.5 py-0.5 text-sm font-black text-white">
                          خصم {cardPercent}%
                        </span>
                        <span className="text-xl font-black text-[var(--good)]">
                          {afterDiscount(sdg, cardPercent).toLocaleString("ar-SD")} جنيه سوداني
                        </span>
                      </span>
                      <span className="mt-0.5 block text-sm font-bold text-[var(--dim)]">
                        {cardDeep > 0 && cardDeep >= cardPost ? "سعرك النهائي بخصمك الخاص كطالب سابق — تلقائيًا بلا كوبون" : allAccess && !postActive ? "سعرك بعد انتهاء العرض الترحيبي" : "سعرك النهائي بعد الخصم الدائم"}
                        {" "}· وفّرت {(sdg - afterDiscount(sdg, cardPercent)).toLocaleString("ar-SD")} جنيه
                      </span>
                    </>
                  ) : (
                    <span className="text-lg font-black">
                      السعر الأصلي: {sdg.toLocaleString("ar-SD")} جنيه سوداني
                      {welcomeMode && (
                        <span className="mt-1 block text-base font-black text-[var(--good)]">
                          اشتراكك الأول الشامل بعرضك الترحيبي {offers?.welcomePercent}%: {afterDiscount(welcomeBase(platform, lv.id, "SDG") ?? sdg, offers?.welcomePercent ?? 0).toLocaleString("ar-SD")} جنيه
                          {" "}لكل الدورات {offers?.welcomeDays} يومًا
                        </span>
                      )}
                    </span>
                  )}
                </span>
              ) : (
                <span className="mt-3 block text-lg font-black">الرسوم تُعلن هنا فور ضبطها من الإدارة</span>
              )}
              {(platform.levelPrices ?? []).filter((r) => r.level === lv.id && r.currency !== "SDG").map((r) => (
                <span key={r.id} className="mt-0.5 block text-sm font-bold text-[var(--good)]">
                  {fmtMoney(r.amount, r.currency)}{r.country ? ` · ${r.country}` : ""}
                  {showPost ? ` ← بعد خصم ${cardPercent}%: ${fmtMoney(afterDiscount(r.amount, cardPercent), r.currency)}` : ""}
                </span>
              ))}
              {lv.id === "DEEP" && platform.deep?.discountEnabled && !platform.deep.eligible && (
                <span className="mt-1 block text-sm font-bold text-[#9333ea]">
                  خصم {platform.deep.discountPercent}% خاص بمن درس سابقًا في الأساسيات أو تساهيل بسجل موثق
                  {platform.me ? ` — ${platform.deep.reasonAr}` : " — سجّل دخولك ليعرف النظام أهليتك تلقائيًا"}.
                </span>
              )}
              <span className="mt-1 block text-sm text-[var(--dim)]">
                {lv.id === "DEEP" ? `${platform.deep?.areas ?? 17} مجالًا · ${platform.deep?.lessons ?? 51} درسًا · ` : lessons > 0 ? `${lessons} درسًا · ` : ""}مدة الوصول {c?.durationDays ?? "—"} يومًا من يوم اعتماد الدفع (يوم التفعيل هو اليوم الأول)
                {c?.graceDays ? ` · سماح ${c.graceDays} أيام` : ""}
                {c?.repeatFeeSdg ? ` · رسوم الإعادة ${c.repeatFeeSdg.toLocaleString("ar-SD")} جنيه` : ""}
              </span>
              <span className={`mt-3 flex min-h-11 items-center justify-center gap-2 rounded-2xl px-4 py-2 font-black ${
                ownActive
                  ? "bg-[var(--good-soft)] text-[var(--good)]"
                  : "bg-[var(--board)] text-white"}`}>
                <Wallet size={17} />
                {ownActive ? "مشتراة ومفعّلة في حسابك" : `ادفع واشترك في ${lv.nameAr}`}
              </span>
            </button>
          );
        })}
      </div>

      <section id="course-payment" className={`${cardCls} mt-6 scroll-mt-24`} aria-label="صفحة الدفع">
        <h2 className="flex items-center gap-2 text-lg font-black">
          <Wallet size={20} className="text-[var(--good)]" />
          {welcomeMode
            ? `الدفع وتفعيل العرض الترحيبي — وصول شامل ${offers?.welcomeDays} يومًا`
            : `الدفع وشراء دورة ${levelName(level)}${offerPercent ? ` — ${discountLabel}` : ""}`}
        </h2>
        {ownActiveSub ? (
          <div className="mt-4 rounded-3xl border-2 border-[var(--good)] bg-[var(--good-soft)] p-5" role="status">
            <p className="flex items-center gap-2 text-lg font-black">
              <Check size={22} strokeWidth={3} className="shrink-0 text-[var(--good)]" />
              عفوًا، لديك اشتراك سابق في دورة {levelName(level)} ولم ينتهِ بعد.
            </p>
            <p className="mt-2 leading-relaxed">
              اشتراكك مفعّل حتى {fmtDate(ownActiveSub.expiresAt)}
              {ownActiveSub.remainingDays ? ` — متبقي ${ownActiveSub.remainingDays} يومًا` : ""} بتوقيت السودان،
              فلا تحتاج شراء الدورة مرة أخرى الآن. بعد انتهاء مدتها يمكنك التجديد من هنا،
              وتقدمك وبياناتك محفوظة كما هي.
            </p>
            <button type="button" className={`${btnPrimary} mt-4`}
              onClick={() => props.go(level === "TASAHIL" ? "tasahil" : level === "DEEP" ? "deep" : "levels")}>
              ابدأ الدراسة في دورتك
            </button>
          </div>
        ) : (
        <>
        {allAccess && !welcomeMode && (
          <p className="mt-2 rounded-2xl bg-[var(--amber-soft)] p-4 font-bold leading-relaxed">
            هذه الدورة مفتوحة لك الآن ضمن وصولك الشامل، وخصمك الدائم {offers?.postPercent}% يبدأ بعد انتهاء العرض الترحيبي.
            {discountSource === "deep"
              ? ` لكن خصمك الخاص بالإنجليزية العميقة ${offerPercent}% يعمل الآن تلقائيًا لأنك طالب سابق، فيُحسب شراؤك به.`
              : " الشراء الآن يكون بالسعر الأصلي كاملًا؛ الأفضل أن تنتظر انتهاء العرض لتستفيد من خصمك، إلا إن أردت تأمين الدورة من الآن."}
          </p>
        )}
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div>
            <p className="font-black">اختر البنك المتاح عندك داخل السودان</p>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
              اضغط بنكك — بنكك، فوري، أوكاش، ساهل، مصرف المزارع، أو أمين بلس —
              وسيظهر لك رقم الحساب واسم صاحب الحساب للتحويل إليه.
            </p>
            <div className="mt-3">
              <BankPicker methods={methods} methodId={methodId}
                onSelect={(id, cur) => { setMethodId(id); setCurrency(cur); }}
                bankakFallback={cfg ? { name: cfg.bankakName, account: cfg.bankakAccount } : null}
                amountLabel={payable !== null && currency === "SDG" ? fmtMoney(payable, currency) : undefined} />
            </div>
          </div>
          <div>
            <p className="font-black">الطلاب خارج السودان — الدفع الدولي</p>
            <div className="mt-2 grid gap-2">
              {methods.filter((m) => m.scope === "international").map((m) => (
                <button key={m.id} type="button" aria-pressed={methodId === m.id}
                  onClick={() => { setMethodId(m.id); setCurrency(m.currency); }}
                  className={`rounded-2xl border-2 p-3.5 text-start font-bold transition active:scale-[.99] ${methodId === m.id ? "border-[var(--good)] bg-[var(--good)]/10" : "border-[var(--border)]"}`}>
                  {m.name} · {currencyAr[m.currency] ?? m.currency}
                  <span className="block text-sm font-normal text-[var(--dim)]">{m.instructions || "بوابة دفع مرتبطة ومتحقق منها"}</span>
                </button>
              ))}
              {methods.filter((m) => m.scope === "international").length === 0 && (
                <div className="rounded-2xl border border-dashed border-[var(--border)] p-4 leading-relaxed text-[var(--dim)]">
                  <p className="font-black text-[var(--text)]">Visa وMastercard وPayPal والتحويل الدولي: غير متاحة بعد</p>
                  <p className="mt-1 text-sm">
                    لن نعرض أي وسيلة دولية كمتاحة قبل ربط حساب تاجر حقيقي والتحقق من استقبال الأموال من بلد الطالب.
                  </p>
                </div>
              )}
              <div className="rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-4">
                <p className="font-black">{welcomeMode ? "حساب عرضك الترحيبي" : `حساب سعر ${levelName(level)}`}</p>
                {baseAmount !== null ? (
                  <dl className="mt-2 grid gap-1.5 font-bold">
                    <div className="flex flex-wrap justify-between gap-2">
                      <dt className="text-[var(--dim)]">{welcomeMode ? "قيمة الاشتراك الكامل" : "السعر الأصلي"}</dt>
                      <dd>{fmtMoney(baseAmount, currency)}</dd>
                    </div>
                    {offerPercent > 0 && (
                      <div className="flex flex-wrap justify-between gap-2 text-[var(--coral)]">
                        <dt>{discountLabel}</dt>
                        <dd>− {fmtMoney(offerDiscount, currency)}</dd>
                      </div>
                    )}
                    <div className="flex flex-wrap justify-between gap-2 border-t border-[var(--border)] pt-1.5 text-lg font-black text-[var(--good)]">
                      <dt>المبلغ المطلوب</dt>
                      <dd>{fmtMoney(payable, currency)}</dd>
                    </div>
                    <p className="text-sm font-bold text-[var(--dim)]">
                      {welcomeMode
                        ? `مدة الاستفادة: ${offers?.welcomeDays} يومًا كاملة وصولًا شاملًا لكل شيء، تبدأ يوم اعتماد الإدارة للدفع.`
                        : `مدة الوصول: ${durationDays ?? "—"} يومًا من يوم اعتماد الإدارة للدفع، مستقلة عن أي دورة أخرى اشتريتها.`}
                    </p>
                  </dl>
                ) : (
                  <p className="mt-1 text-sm text-[var(--dim)]">
                    لم تحدد الإدارة سعر هذه الدورة بعملة {currencyAr[currency] ?? currency} بعد — جرّب عملة أخرى أو تابع الصفحة.
                    لا نحوّل العملات بأسعار افتراضية.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
        <ol className="mt-3 grid gap-2 leading-relaxed text-[var(--dim)] sm:grid-cols-2">
          <li><b className="text-[var(--text)]">1.</b> {welcomeMode
            ? `اختر دورة البداية أعلاه؛ المطلوب ${payable !== null ? fmtMoney(payable, currency) : "يظهر بعد ضبط السعر"} فقط بدل ${baseAmount !== null ? fmtMoney(baseAmount, currency) : "السعر الكامل"}.`
            : `اختر الدورة أعلاه؛ المطلوب ${payable !== null ? fmtMoney(payable, currency) : "يظهر بعد ضبط السعر"}${offerPercent ? ` بعد ${discountLabel}` : ""}.`}</li>
          <li><b className="text-[var(--text)]">2.</b> حوّل المبلغ المطلوب تمامًا عبر وسيلة الدفع المختارة{selectedMethod?.accountNumber
            ? <> إلى <b className="text-[var(--text)]">{selectedMethod.accountName}</b> رقم <b className="en text-[var(--text)]" dir="ltr">{selectedMethod.accountNumber}</b></>
            : cfg?.bankakAccount
              ? <> إلى حساب بنكك <b className="text-[var(--text)]">{cfg.bankakName}</b> رقم <b className="en text-[var(--text)]" dir="ltr">{cfg.bankakAccount}</b></>
              : <> — اختر بنكًا متاحًا أعلاه ليظهر رقم حسابه واسم صاحبه</>}.</li>
          <li><b className="text-[var(--text)]">3.</b> أرفق صورة الإشعار واكتب رقم العملية — آخر 4 أرقام من الرقم المرجعي — في النموذج.</li>
          <li><b className="text-[var(--text)]">4.</b> تراجع الإدارة الدفع؛ رفع الإيصال وحده لا يؤكد الدفع. عند الاعتماد يُفعّل {welcomeMode ? "وصولك الشامل" : "اشتراك دورتك"} تلقائيًا ويصلك إشعار.</li>
        </ol>
        <div className="mt-4"><WhatsAppChannelLink platform={platform} /></div>

        {!platform.me ? (
          <div className="mt-5 rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-4">
            <p className="font-black">لإرسال طلب الدفع تحتاج حساب طالب — وحسابك الجديد يحصل تلقائيًا على العرض الترحيبي.</p>
            <button type="button" onClick={() => props.go("account")} className={`${btnPrimary} mt-3`}>إنشاء حساب أو تسجيل الدخول</button>
          </div>
        ) : pendingWelcome ? (
          <div className="mt-5 rounded-2xl bg-[var(--amber-soft)] border-2 border-[var(--chalk)] p-4 font-bold leading-relaxed">
            طلب دفع عرضك الترحيبي بانتظار اعتماد الإدارة — لا ترسل طلبًا مكررًا.
            فور الاعتماد يُفتح لك كل شيء لمدة {offers?.welcomeDays} يومًا ويصلك إشعار في حسابك.
          </div>
        ) : pendingSamePayment ? (
          <div className="mt-5 rounded-2xl bg-[var(--amber-soft)] border-2 border-[var(--chalk)] p-4 font-bold leading-relaxed" role="status">
            لديك طلب دفع لدورة {levelName(level)} قيد مراجعة الإدارة بالفعل
            (فاتورة <span className="en" dir="ltr">{pendingSamePayment.invoiceNumber}</span>) — لا ترسل طلبًا مكررًا.
            فور الاعتماد يُفعَّل اشتراكك ويصلك إشعار في حسابك.
          </div>
        ) : (
          <form className="mt-5 grid gap-4 sm:grid-cols-2" noValidate onSubmit={(e) => {
            e.preventDefault(); setSent(false);
            if (reference.length !== 4) {
              setPayError("اكتب رقم العملية: آخر 4 أرقام من الرقم المرجعي في إشعار التحويل.");
              return;
            }
            if (!receipt) {
              setPayError("أرفق صورة الإشعار (إثبات التحويل) قبل إرسال طلب الدفع.");
              return;
            }
            setPayError("");
            payMut.mutate(undefined as never, { onSuccess: () => { setSent(true); setReference(""); setReceipt(null); setIdemKey(crypto.randomUUID()); } });
          }}>
            <label>
              <span className={labelCls}>العملة</span>
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} className={inputCls} aria-label="عملة الدفع">
                {currencies.map((c) => <option key={c} value={c}>{c} — {currencyAr[c] ?? c}</option>)}
              </select>
            </label>
            <div>
              <span className={labelCls}>المبلغ المطلوب ({currencyAr[currency] ?? currency}) — يحسبه النظام من السعر الأصلي وخصمك</span>
              <p className="flex min-h-12 flex-wrap items-center gap-2 rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] px-4 text-lg font-black">
                {payable !== null ? fmtMoney(payable, currency) : "الرسوم تُعلن هنا فور ضبطها من الإدارة"}
                {offerPercent > 0 && baseAmount !== null && (
                  <span className="text-sm font-bold text-[var(--dim)]">
                    بدل <span className="line-through">{fmtMoney(baseAmount, currency)}</span> · خصم {offerPercent}%
                  </span>
                )}
              </p>
              <p className="mt-1 text-sm text-[var(--dim)]">
                حوّل هذا المبلغ تمامًا؛ الخادم يعيد حساب السعر والخصم عند مراجعة الطلب فلا يمكن التلاعب بالمبلغ من المتصفح.
              </p>
            </div>
            {couponBlocked ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4 font-bold leading-relaxed">
                {discountLabel} مطبق على هذا الطلب، ولا تُجمع الخصومات فوق بعضها — الخصم الواحد الأفضل فقط.
                {myCoupons.length > 0 ? " كوبون مكافأتك يبقى محفوظًا لطلب آخر." : ""}
              </div>
            ) : (
              <label>
                <span className={labelCls}>كود خصم مكافأة (إن وجد)</span>
                <input {...FIELDS.submitPayment.couponCode} value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="BASH-A2-XXXXXX" className={`${inputCls} en`} dir="ltr" />
                {myCoupons.length > 0 && (
                  <span className="mt-1.5 flex flex-wrap gap-1.5">
                    {myCoupons.map((c) => (
                      <button key={c.id} type="button" onClick={() => setCouponCode(c.code)}
                        className="rounded-full bg-[var(--chalk)]/25 px-3 py-1 text-xs font-black active:scale-95 transition">
                        <span className="en" dir="ltr">{c.code}</span> خصم {c.percent}%{c.eligibleLevels ? ` على ${c.eligibleLevels}` : ""}
                      </button>
                    ))}
                  </span>
                )}
              </label>
            )}
            <label>
              <span className={labelCls}>اسم صاحب التحويل</span>
              <input {...FIELDS.submitPayment.senderName} value={senderName} onChange={(e) => setSenderName(e.target.value)}
                placeholder="الاسم كما يظهر في حساب التحويل" className={inputCls} />
            </label>
            <label>
              <span className={labelCls}>رقم العملية — آخر 4 أرقام من الرقم المرجعي{selectedMethod ? ` عبر ${selectedMethod.name}` : ""} *</span>
              <input {...FIELDS.submitPayment.reference} value={reference}
                inputMode="numeric" autoComplete="off" dir="ltr" aria-label="رقم العملية، آخر 4 أرقام من الرقم المرجعي"
                onChange={(e) => setReference(cleanAmountInput(e.target.value).slice(0, 4))}
                placeholder="6789" className={`${inputCls} en text-center text-xl font-black tracking-[.4em]`} />
              <span className="mt-1 block text-sm font-bold text-[var(--dim)]">
                تجده في إشعار التحويل: خذ آخر 4 أرقام فقط من الرقم المرجعي.
              </span>
            </label>
            <label>
              <span className={labelCls}>المبلغ المحوَّل ({currencyAr[currency] ?? currency})</span>
              <input value={transferredAmount} inputMode="numeric" aria-label="المبلغ المحوَّل"
                onChange={(e) => setTransferredAmount(cleanAmountInput(e.target.value))}
                placeholder={payable !== null ? payable.toLocaleString("ar-SD") : "المبلغ الذي حوّلته فعلًا"} className={inputCls} />
            </label>
            <label>
              <span className={labelCls}>تاريخ التحويل</span>
              <input {...FIELDS.submitPayment.transferDate} type="date" value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)} className={inputCls} />
            </label>
            <label className="sm:col-span-2">
              <span className={labelCls}>إرفاق الإشعار — صورة إثبات التحويل (JPG أو PNG) *</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="إرفاق صورة الإشعار"
                onChange={(e) => onFile(e.target.files?.[0])} className={inputCls} />
              {receipt && (
                <span className="mt-2 flex items-center gap-3">
                  <img src={`data:${receipt.mime};base64,${receipt.base64}`} alt="معاينة الإشعار المرفق"
                    className="h-16 w-16 rounded-xl border border-[var(--border)] object-cover" />
                  <span className="text-sm font-bold text-[var(--good)]">أُرفق الإشعار: {receipt.name}</span>
                </span>
              )}
            </label>
            <div className="sm:col-span-2">
              {payError && <p className={`${warnCls} mb-3`} role="alert">{payError}</p>}
              <button type="submit" disabled={payMut.isPending} className={btnPrimary}>
                <CreditCard size={18} /> {payMut.isPending ? "جارٍ الإرسال…"
                  : welcomeMode ? `إرسال دفع العرض الترحيبي للمراجعة${payable !== null ? ` — ${fmtMoney(payable, currency)}` : ""}`
                  : `إرسال طلب شراء ${levelName(level)} للمراجعة${payable !== null ? ` — ${fmtMoney(payable, currency)}` : ""}`}
              </button>
              <span className="ms-3 inline-block align-middle"><WhatsAppChannelLink platform={platform} /></span>
              {sent && (
                <p className="mt-3 font-black text-[var(--good)]">
                  {welcomeMode
                    ? `أُرسل طلب عرضك الترحيبي بحالة «بانتظار تأكيد الدفع» ووصلت رسالة إلى غرفة الإدارة الخاصة. فور الاعتماد يُفتح لك كل شيء لمدة ${offers?.welcomeDays} يومًا ويصلك إشعار.`
                    : "أُرسل طلبك بحالة «بانتظار تأكيد الدفع Pending Payment Verification» ووصلت رسالة إلى غرفة الإدارة الخاصة. سيصلك إشعار عند الاعتماد والتفعيل وبدء عدّ المدة."}
                </p>
              )}
              <ErrorNote error={payMut.error} />
            </div>
          </form>
        )}
        </>
        )}
      </section>

      {platform.me && (
        <section className={`${cardCls} mt-6`}>
          <h2 className="text-lg font-black">اشتراكاتي ومدفوعاتي</h2>
          {mySubs.length === 0 && myPayments.length === 0 && (
            <p className="mt-2 text-[var(--dim)]">لا اشتراكات أو مدفوعات بعد.</p>
          )}
          <div className="mt-3 grid gap-2.5">
            {mySubs.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
                <p className="font-black">{levelName(s.level)}</p>
                <span className={`rounded-full px-3 py-1 text-sm font-black text-white ${
                  s.effectiveStatus === "active" ? "bg-[var(--good)]" : s.effectiveStatus === "grace" ? "bg-[#b45309]" : "bg-[var(--coral)]"}`}>
                  {subStatusAr[s.effectiveStatus] ?? s.effectiveStatus}
                </span>
                <p className="text-sm text-[var(--dim)]">
                  التفعيل {fmtDate(s.startsAt)} (اليوم الأول) · الانتهاء {fmtDate(s.expiresAt)}
                  {s.durationDays ? ` · المدة ${s.durationDays} يومًا` : ""}
                  {s.effectiveStatus === "active" || s.effectiveStatus === "grace" ? ` · متبقي ${s.remainingDays} يومًا` : ""}
                  {s.level !== "ALL" ? ` · سماح حتى ${fmtDate(s.graceUntil)}` : ""} · بتوقيت السودان
                </p>
                {(s.effectiveStatus === "expired" || s.effectiveStatus === "grace") && s.level !== "ALL" && (
                  <button type="button" onClick={() => { setLevel(s.level as LevelId); scrollToPayment(); }} className={`${btnGhost} ms-auto`}>
                    تجديد{postActive ? ` بخصم ${offers?.postPercent}%` : ""}
                  </button>
                )}
                {s.level === "ALL" && s.effectiveStatus === "expired" && (
                  <span className="ms-auto rounded-full bg-[var(--amber-soft)] px-3 py-1 text-sm font-black">
                    خصمك الدائم {offers?.postPercent}% يعمل الآن على الدورات
                  </span>
                )}
              </div>
            ))}
            {myPayments.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border)] p-4">
                <p className="font-bold">
                  {p.purpose === "welcome" ? "دفع العرض الترحيبي (وصول شامل)" : `دفع ${levelName(p.level)}`}
                  {p.amount ? ` · ${fmtMoney(p.amount, p.currency)}` : p.amountSdg ? ` · ${p.amountSdg.toLocaleString("ar-SD")} جنيه` : ""}
                  {p.discountAmount ? ` · خصم ${fmtMoney(p.discountAmount, p.currency)} (${p.discountPercent}%${p.discountSource === "deep" ? " — خصم الإنجليزية العميقة الخاص" : p.discountSource === "post" ? " — الخصم الدائم" : p.discountSource === "welcome" ? " — العرض الترحيبي" : ""})` : ""}
                  {p.methodName ? ` · ${p.methodName}` : ""}{p.couponCode ? ` · كوبون ${p.couponCode}` : ""}
                </p>
                <span className="rounded-full bg-black/5 dark:bg-white/10 px-3 py-1 text-sm font-black">{payStatusAr[p.status] ?? p.status}</span>
                <p className="text-sm text-[var(--dim)]">فاتورة <span className="en" dir="ltr">{p.invoiceNumber}</span> · {fmtDate(p.createdAt)}{p.reference ? ` · رقم العملية ${p.reference}` : ""}{p.orderRef ? ` · طلب ${p.orderRef}` : ""}{p.senderName ? ` · صاحب التحويل ${p.senderName}` : ""}{p.transferredAmount ? ` · حوّل ${fmtMoney(p.transferredAmount, p.currency)}` : ""}{p.transferDate ? ` · ${p.transferDate}` : ""}{p.note ? ` · ${p.note}` : ""}</p>
                {p.receiptUrl && <a href={p.receiptUrl} target="_blank" rel="noreferrer" className="font-bold text-[var(--good)] underline">عرض الإيصال</a>}
              </div>
            ))}
          </div>
        </section>
      )}
      {platform.me && !staff && <OverpaymentRefundCard token={props.token} platform={platform} />}
    </div>
  );
}

/* ================= الحساب ولوحة الطالب ================= */
/* ================= حسابي: لوحة خفيفة + قائمة جانبية =================
   كل قسم تفصيلي في صفحته المستقلة داخل هيكل الحساب نفسه؛ اللوحة الرئيسية
   ملخص صغير فقط، ولا تظهر تفاصيل الدفع أو إعدادات الإشعارات إلا باختيارها. */
type AccountStateProp = {
  lessons: { lessonId: string; completed: boolean; bestScore: number; totalQuestions: number; attempts: number }[];
  cards: { word: string; known: boolean }[];
  activityDays: string[];
};

const ACCOUNT_SECTIONS: { id: AccountSection; label: string; icon: ReactNode }[] = [
  { id: "dashboard", label: "لوحة الحساب", icon: <LayoutDashboard size={19} /> },
  { id: "journey", label: "رحلة التسجيل والاشتراك", icon: <ShieldCheck size={19} /> },
  { id: "academies", label: "الأكاديميات", icon: <GraduationCap size={19} /> },
  { id: "lessons", label: "دروسي", icon: <BookOpen size={19} /> },
  { id: "progress", label: "تقدمي الدراسي", icon: <TrendingUp size={19} /> },
  { id: "exams", label: "الامتحانات", icon: <ClipboardList size={19} /> },
  { id: "homework", label: "واجباتي", icon: <NotebookPen size={19} /> },
  { id: "certificates", label: "شهاداتي | My Certificates", icon: <Award size={19} /> },
  { id: "fees", label: "الاشتراك والمدفوعات", icon: <Wallet size={19} /> },
  { id: "rewards", label: "المكافآت والإحالات", icon: <Gift size={19} /> },
  { id: "notifications", label: "مركز الإشعارات", icon: <Bell size={19} /> },
  { id: "messages", label: "الرسائل", icon: <MessageCircle size={19} /> },
  { id: "assistant", label: "مساعد باشمهندس الذكي", icon: <Bot size={19} /> },
  { id: "settings", label: "الإعدادات", icon: <Settings size={19} /> },
  { id: "security", label: "الأمان والخصوصية", icon: <ShieldCheck size={19} /> },
  { id: "support", label: "الدعم والشكاوى", icon: <LifeBuoy size={19} /> },
];

const BASIC_LEVELS = ["PREA1", "KIDS", "A1", "A2", "B1", "B2", "C1", "C2", "MED"];

export function AccountPage(props: PlatformProps & {
  state: AccountStateProp;
  initialSection?: AccountSection;
  homeworkLessonId?: string | null;
  authMode?: "login" | "register";
}) {
  const { platform } = props;
  const qc = useQueryClient();
  const [section, setSection] = useState<AccountSection>(props.initialSection ?? "dashboard");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const readMut = usePlatformMutation(() => api.markNotificationsRead({ token: props.token }));
  const logoutMut = useMutation({
    mutationFn: () => api.logout({ token: props.token }),
    onSuccess: () => {
      // تسجيل الخروج مع حفظ البيانات: كل شيء محفوظ في الحساب، والبريد
      // يرجع جاهزًا في شاشة الدخول فيدخل الطالب طوالي من حيث وقف.
      try {
        if (platform.me?.email) {
          localStorage.setItem("bashmohandes-last-email", platform.me.email);
        }
      } catch { /* تخزين محلي اختياري */ }
      props.setToken(undefined); qc.invalidateQueries();
    },
  });

  // الواجبات المتأخرة: واجبات التقويم الأكاديمي التي فات موعدها ولم تُعتمد،
  // وواجبات الفصول التي فات تسليمها دون تسليم — من البيانات الحقيقية فقط.
  const staff = platform.isOwner || platform.me?.role === "teacher";
  const basicActive = platform.access.activeLevels.filter((l) => BASIC_LEVELS.includes(l));
  const overdueLevel = BASIC_LEVELS.includes(platform.access.currentLevel)
    && (basicActive.includes(platform.access.currentLevel)
      || platform.access.completedLevels.includes(platform.access.currentLevel))
    ? platform.access.currentLevel
    : basicActive[0] ?? null;
  const academicQ = useQuery({
    queryKey: ["academic", props.token ?? "", overdueLevel ?? "", ""],
    queryFn: () => api.getAcademic({ token: props.token, level: overdueLevel as LevelId }),
    enabled: Boolean(platform.me) && !staff && Boolean(overdueLevel),
  });
  const today = todayStr();
  const classOverdue = platform.me
    ? platform.assignments.filter((a) => a.dueDay && a.dueDay < today
        && !platform.submissions.some((s) => s.assignmentId === a.id && s.userId === platform.me?.id)).length
    : 0;
  const calendarOverdue = (() => {
    const a = academicQ.data;
    if (!a) return 0;
    const hwEvents = a.calendar.filter((ev) => ev.kind === "homework");
    return hwEvents.filter((ev, i) => ev.date < today
      && a.homework[i]?.status !== "approved").length;
  })();
  const overdueHomework = classOverdue + calendarOverdue;
  const overdueLoading = Boolean(overdueLevel) && !staff && academicQ.isPending;

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setDrawerOpen(false); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [drawerOpen]);

  if (!platform.me) return <AuthPage {...props} initialMode={props.authMode} />;

  const me = platform.me;
  const unread = platform.notifications.filter((n) => !n.isRead).length;
  const canLearn = staff || platform.access.activeLevels.length > 0;
  // الامتحانات المتبقية: الامتحان النهائي لمستواك الحالي (أو مستوياتك المفعّلة)
  // الذي لم تجتزه بعد — لا عدد وهمي لكل المستويات أثناء الوصول الشامل.
  const examLevels = platform.access.allAccess
    ? (BASIC_LEVELS.includes(platform.access.currentLevel) ? [platform.access.currentLevel] : [])
    : basicActive;
  const remainingExams = staff ? 0 : examLevels.filter((l) =>
    !platform.access.completedLevels.includes(l)
    && !platform.examResults.some((e) => e.userId === me.id && e.level === l
      && e.examType === "final" && e.passed)).length;

  const openSection = (id: AccountSection) => {
    setSection(id);
    setDrawerOpen(false);
    setConfirmLogout(false);
    window.scrollTo({ top: 0 });
  };
  // أزرار الأقسام المدمجة التي تشير لأقسام الحساب تبقى داخل هيكل الحساب
  const sectionGo = (p: PageId) => {
    const map: Partial<Record<PageId, AccountSection>> = {
      account: "dashboard", academies: "academies", fees: "fees",
      referrals: "rewards", exams: "exams", homework: "homework",
      academic: "progress", about: "support",
    };
    const target = map[p];
    if (target) openSection(target);
    else props.go(p);
  };
  const innerProps: PlatformProps = { ...props, go: sectionGo };
  const activeLabel = ACCOUNT_SECTIONS.find((s) => s.id === section)?.label ?? "حسابي";
  const badgeFor = (id: AccountSection): number =>
    id === "certificates"
      ? platform.certificates.filter((c) => c.userId === me.id && c.status === "valid").length
    : id === "notifications" ? unread
    : id === "homework" ? overdueHomework
    : id === "rewards" ? (platform.referral?.availableRewards ?? 0)
    : 0;

  return (
    <div className="pt-4">
      {/* شريط الحساب: زر القائمة + القسم الحالي + الإشعارات */}
      <div className="flex items-center gap-2.5">
        <button type="button" aria-label="فتح قائمة حسابي" aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen(true)}
          className="inline-flex min-h-11 items-center gap-2 rounded-2xl bg-[var(--board)] px-4 py-2.5 font-black text-white shadow-[0_3px_0_rgba(0,0,0,.28)] transition hover:brightness-110 active:translate-y-[2px] active:shadow-none">
          <Menu size={19} /> القائمة
        </button>
        <p className="min-w-0 flex-1 truncate font-black">
          حسابي <span className="font-bold text-[var(--dim)]">· {activeLabel}</span>
        </p>
        <button type="button" aria-label={unread > 0 ? `مركز الإشعارات، ${unread} غير مقروء` : "مركز الإشعارات"}
          onClick={() => openSection("notifications")}
          className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] shadow-[0_3px_0_var(--border)] transition active:translate-y-[2px] active:shadow-none">
          <Bell size={19} />
          {unread > 0 && (
            <span className="absolute -top-1.5 -end-1.5 rounded-full bg-[var(--coral)] px-1.5 py-0.5 text-[11px] font-black leading-none text-white">{unread}</span>
          )}
        </button>
      </div>

      {/* القائمة الجانبية — تنفتح من اليمين في RTL، عند الطلب فقط */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="قائمة أقسام حسابي">
          <button type="button" aria-label="إغلاق قائمة حسابي" onClick={() => setDrawerOpen(false)}
            className="absolute inset-0 h-full w-full bg-black/55" />
          <div className="account-drawer absolute inset-y-0 start-0 flex w-[85vw] max-w-xs flex-col bg-[var(--surface)] shadow-2xl">
            <div className="flex items-center gap-3 border-b border-[var(--border)] p-4 pt-safe">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--board)] font-black text-[var(--chalk)]" aria-hidden="true">
                {me.name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("")}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-black">{me.name}</p>
                <p className="truncate text-sm text-[var(--dim)]">
                  {me.role === "teacher" ? "معلم" : "طالب"} · {levelName(platform.access.currentLevel)}
                </p>
              </div>
              <button type="button" aria-label="إغلاق" onClick={() => setDrawerOpen(false)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] transition active:scale-95">
                <X size={19} />
              </button>
            </div>
            <nav aria-label="أقسام حسابي" className="flex-1 overflow-y-auto p-3">
              <div className="grid gap-0.5">
                {ACCOUNT_SECTIONS.map((item) => {
                  const active = section === item.id;
                  const badge = badgeFor(item.id);
                  return (
                    <button key={item.id} type="button" aria-current={active ? "page" : undefined}
                      onClick={() => openSection(item.id)}
                      className={`flex min-h-12 w-full items-center gap-3 rounded-2xl border-2 px-3.5 py-2.5 text-start font-black transition active:translate-y-[1px] ${
                        active
                          ? "border-[var(--good)] bg-[var(--good-soft)] text-[var(--text)]"
                          : "border-transparent text-[var(--dim)] hover:bg-[var(--bg)] hover:text-[var(--text)]"}`}>
                      <span className={`shrink-0 ${active ? "text-[var(--good)]" : ""}`}>{item.icon}</span>
                      <span className="flex-1">{item.label}</span>
                      {badge > 0 && (
                        <span className="rounded-full bg-[var(--coral)] px-2 py-0.5 text-xs font-black text-white">{badge}</span>
                      )}
                      {active && <ChevronLeft size={16} className="shrink-0" />}
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 border-t border-[var(--border)] pt-3">
                {!confirmLogout ? (
                  <button type="button" onClick={() => setConfirmLogout(true)}
                    className="flex min-h-12 w-full items-center gap-3 rounded-2xl border-2 border-transparent px-3.5 py-2.5 text-start font-black text-[var(--coral)] transition hover:bg-[var(--bg)]">
                    <LogOut size={19} className="shrink-0" /> تسجيل الخروج (مع حفظ البيانات)
                  </button>
                ) : (
                  <div className="rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-3.5">
                    <p className="font-black">تسجيل الخروج مع حفظ البيانات؟</p>
                    <p className="mt-0.5 text-sm text-[var(--dim)]">
                      تقدمك واشتراكك وكل بياناتك محفوظة كما هي. سجّل دخولك في أي وقت
                      وحتخش طوالي وتكمل من حيث وقفت.
                    </p>
                    <div className="mt-3 flex gap-2">
                      <button type="button" disabled={logoutMut.isPending}
                        onClick={() => logoutMut.mutate()}
                        className="min-h-11 flex-1 rounded-2xl bg-[var(--coral)] px-4 py-2 font-black text-white transition active:scale-95 disabled:opacity-60">
                        {logoutMut.isPending ? "جارٍ الخروج…" : "نعم، خروج"}
                      </button>
                      <button type="button" onClick={() => setConfirmLogout(false)}
                        className="min-h-11 flex-1 rounded-2xl border-2 border-[var(--border)] px-4 py-2 font-black transition active:scale-95">
                        إلغاء
                      </button>
                    </div>
                    <ErrorNote error={logoutMut.error} />
                  </div>
                )}
              </div>
            </nav>
            <div className="p-4 pb-safe">
              <WhatsAppChannelLink platform={platform} />
            </div>
          </div>
        </div>
      )}

      {/* أقسام الحساب — كل قسم في صفحته المستقلة */}
      {section === "journey" && (
        <JourneyPage {...innerProps} openAccountSection={(s) => openSection(s as AccountSection)} />
      )}
      {section === "dashboard" && (
        <AccountDashboard {...innerProps} state={props.state} openSection={openSection}
          overdueHomework={overdueHomework} overdueLoading={overdueLoading}
          remainingExams={remainingExams} canLearn={canLearn} />
      )}
      {section === "academies" && <AcademyCards {...innerProps} />}
      {section === "lessons" && (
        <MyLessonsSection {...innerProps} state={props.state} openSection={openSection} canLearn={canLearn} />
      )}
      {section === "progress" && (
        <ProgressSection {...innerProps} state={props.state} openSection={openSection} />
      )}
      {section === "exams" && (
        staff || basicActive.length > 0 || platform.access.completedLevels.some((l) => BASIC_LEVELS.includes(l))
          ? <ExamsPage {...innerProps} />
          : <LockedAccountSection icon={<ClipboardList size={38} />} title="الامتحانات"
              body={platform.access.activeLevels.length > 0
                ? "امتحانك النهائي الرسمي من ستة أقسام خاص بمستويات الإنجليزية الأساسية؛ تقييم تساهيل العلمي والإنجليزية العميقة داخل أكاديميتيهما. نتائجك السابقة محفوظة في تقدمك الدراسي."
                : "الامتحان النهائي الرسمي من ستة أقسام يفتح بعد تفعيل اشتراك مستواك وإكمال دروسه وواجباته. نتائجك السابقة محفوظة في تقدمك الدراسي."}
              openSection={openSection} go={props.go} platform={platform} />
      )}
      {section === "homework" && (
        staff || platform.access.activeLevels.length > 0
          ? <HomeworkPage {...innerProps} initialLessonId={props.homeworkLessonId ?? null} />
          : <LockedAccountSection icon={<NotebookPen size={38} />} title="واجباتي"
              body="واجب إلزامي بعد كل درس، يصحح على الخادم ويفتح الدرس التالي بعد اعتماده. يظهر هنا فور تفعيل اشتراكك؛ وواجبات فصولك وملاحظات معلمك في قسم الرسائل."
              openSection={openSection} go={props.go} platform={platform} />
      )}
      {section === "certificates" && <MyCertificatesSection token={props.token} />}
      {section === "fees" && <FeesPage {...innerProps} />}
      {section === "rewards" && <RewardsSection {...innerProps} openSection={openSection} />}
      {section === "notifications" && (
        <NotificationsSection {...innerProps} openSection={openSection}
          marking={readMut.isPending} onMarkRead={() => readMut.mutate(undefined as never)} />
      )}
      {section === "messages" && <MessagesSection {...innerProps} openSection={openSection} />}
      {section === "assistant" && <AssistantPage {...innerProps} />}
      {section === "settings" && <SettingsSection {...innerProps} openSection={openSection} />}
      {section === "security" && (
        <SecuritySection token={props.token} setToken={props.setToken}
          openPolicies={() => openSection("support")} />
      )}
      {section === "support" && <SupportSection token={props.token} />}
    </div>
  );
}

function LockedAccountSection(props: {
  icon: ReactNode; title: string; body: string;
  openSection: (s: AccountSection) => void; go: (p: PageId) => void; platform: Platform;
}) {
  const active = props.platform.access.activeLevels;
  return (
    <div className="pt-5">
      <div className={`${cardCls} mx-auto max-w-xl text-center`}>
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--good-soft)] text-[var(--good)]">{props.icon}</span>
        <h1 className="mt-3 text-xl font-black">{props.title}</h1>
        <p className="mt-2 leading-relaxed text-[var(--dim)]">{props.body}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          {active.includes("TASAHIL") && (
            <button type="button" onClick={() => props.go("tasahil")} className={btnPrimary}>أكاديمية تساهيل العلمي</button>
          )}
          {active.includes("DEEP") && (
            <button type="button" onClick={() => props.go("deep")} className={btnPrimary}>أكاديمية الإنجليزية العميقة</button>
          )}
          <button type="button" onClick={() => props.openSection("fees")} className={btnPrimary}>الاشتراك والمدفوعات</button>
          <button type="button" onClick={() => props.openSection("academies")} className={btnGhost}>الأكاديميات</button>
        </div>
      </div>
    </div>
  );
}

/* لوحة الحساب الخفيفة: ترحيب وملخص وآخر 3 أنشطة وروابط سريعة فقط */
function AccountDashboard(props: PlatformProps & {
  state: AccountStateProp;
  openSection: (s: AccountSection) => void;
  overdueHomework: number; overdueLoading: boolean;
  remainingExams: number; canLearn: boolean;
}) {
  const { platform } = props;
  const me = platform.me!;
  const completed = props.state.lessons.filter((l) => l.completed).length;
  const initials = me.name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("");
  const activeSubs = platform.subscriptions
    .filter((s) => s.effectiveStatus === "active" || s.effectiveStatus === "grace")
    .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
  const nearest = activeSubs[0];
  const expiredSub = [...platform.subscriptions]
    .filter((s) => s.effectiveStatus === "expired")
    .sort((a, b) => b.expiresAt.localeCompare(a.expiresAt))[0];

  type Activity = { key: string; title: string; date: string; section: AccountSection; icon: ReactNode };
  const activities: Activity[] = [
    ...platform.notifications.map((n): Activity => ({
      key: `n-${n.id}`, title: n.title, date: n.createdAt, section: "notifications",
      icon: <Bell size={16} />,
    })),
    ...platform.examResults.filter((e) => e.userId === me.id).map((e): Activity => ({
      key: `e-${e.id}`,
      title: `نتيجة امتحان ${levelName(e.level)}: ${e.score}/${e.total} — ${e.passed ? "ناجح" : "لم ينجح بعد"}`,
      date: e.createdAt, section: "exams", icon: <ClipboardList size={16} />,
    })),
    ...platform.certificates.filter((c) => c.userId === me.id).map((c): Activity => ({
      key: `c-${c.id}`,
      title: `شهادة إكمال ${c.levelAr} — ${c.status === "valid" ? "صالحة Valid" : c.status === "revoked" ? "ملغاة Certificate Revoked" : "مستبدلة بنسخة مصححة"}`,
      date: c.issuedAt, section: "certificates", icon: <Award size={16} />,
    })),
    ...platform.payments.filter((p) => p.userId === me.id).map((p): Activity => ({
      key: `p-${p.id}`,
      title: `${p.purpose === "welcome" ? "دفع العرض الترحيبي" : `دفع ${levelName(p.level)}`} — ${payStatusAr[p.status] ?? p.status}`,
      date: p.createdAt, section: "fees", icon: <Wallet size={16} />,
    })),
    ...platform.submissions.filter((s) => s.userId === me.id && s.status === "graded").map((s): Activity => ({
      key: `s-${s.id}`, title: `صحّح المعلم «${s.title}»${s.grade !== null ? ` — ${s.grade}/100` : ""}`,
      date: s.createdAt, section: "messages", icon: <MessageCircle size={16} />,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);

  const stats: { value: string; label: string; section: AccountSection }[] = [
    { value: `${completed}`, label: "دروس مكتملة", section: "lessons" },
    { value: `${props.remainingExams}`, label: "اختبارات متبقية", section: "exams" },
    {
      value: props.overdueLoading ? "…" : `${props.overdueHomework}`,
      label: "واجبات متأخرة", section: "homework",
    },
  ];
  const quick: { label: string; section: AccountSection; icon: ReactNode }[] = props.canLearn
    ? [
        { label: "دروسي", section: "lessons", icon: <BookOpen size={20} /> },
        { label: "واجباتي", section: "homework", icon: <NotebookPen size={20} /> },
        { label: "الامتحانات", section: "exams", icon: <ClipboardList size={20} /> },
        { label: "شهاداتي", section: "certificates", icon: <Award size={20} /> },
      ]
    : [
        { label: "الأكاديميات", section: "academies", icon: <GraduationCap size={20} /> },
        { label: "الاشتراك", section: "fees", icon: <Wallet size={20} /> },
        { label: "المكافآت", section: "rewards", icon: <Gift size={20} /> },
        { label: "المساعد الذكي", section: "assistant", icon: <Bot size={20} /> },
      ];

  return (
    <div className="mx-auto max-w-3xl">
      <section className="mt-4 overflow-hidden rounded-[24px] text-white shadow-lg"
        style={{ background: "linear-gradient(145deg, #052e22 0%, var(--board) 55%, var(--board-2) 100%)" }}
        aria-label="ترحيب وملخص الحساب">
        <div className="flex items-center gap-3.5 p-5">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[var(--chalk)] text-lg font-black text-[#241a02]" aria-hidden="true">
            {initials || <UserRound size={26} />}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-black">مرحبًا، {me.name.split(" ")[0]} 👋</h1>
            <p className="mt-0.5 text-sm opacity-92">
              {me.role === "teacher" ? "معلم" : "طالب"} · المستوى الحالي {levelName(platform.access.currentLevel)}
              {me.requestedRole === "teacher" && me.role !== "teacher" ? " · طلب المعلم بانتظار اعتماد الإدارة" : ""}
            </p>
          </div>
          <span className="hidden shrink-0 rounded-full bg-white/15 px-3 py-1 text-sm font-black sm:inline-block">
            {accountStatusAr[platform.access.status] ?? platform.access.status}
          </span>
        </div>
      </section>

      <section className="mt-3 grid grid-cols-3 divide-x divide-x-reverse divide-[var(--border)] overflow-hidden rounded-[24px] border-2 border-[var(--border)] bg-[var(--surface)] shadow-sm"
        aria-label="ملخص دراسي صغير">
        {stats.map((s) => (
          <button key={s.label} type="button" onClick={() => props.openSection(s.section)}
            className="px-2 py-4 text-center transition hover:bg-[var(--bg)] active:scale-[.98]">
            <span className="block text-2xl font-black text-[var(--good)]">{s.value}</span>
            <span className="mt-0.5 block text-sm font-bold text-[var(--dim)]">{s.label}</span>
          </button>
        ))}
      </section>

      <section className="mt-3 flex flex-wrap items-center gap-3 rounded-[24px] border-2 border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm"
        aria-label="ملخص الاشتراك">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--good-soft)] text-[var(--good)]">
          <ShieldCheck size={21} />
        </span>
        <div className="min-w-40 flex-1">
          <p className="font-black">
            {nearest
              ? platform.access.allAccess ? "وصول شامل فعال — كل الدورات مفتوحة" : `اشتراكك مفعّل: ${levelName(nearest.level)}`
              : platform.access.hasPendingPayment ? "طلب دفعك بانتظار تأكيد الإدارة"
              : expiredSub ? "انتهى اشتراكك — حسابك وتقدمك محفوظان"
              : "لا اشتراك مفعّل بعد"}
          </p>
          <p className="text-sm font-bold text-[var(--dim)]">
            {nearest
              ? `ينتهي ${fmtDate(nearest.expiresAt)} · متبقي ${nearest.remainingDays} ${nearest.remainingDays === 1 ? "يوم" : "أيام"}`
              : expiredSub ? `انتهى ${fmtDate(expiredSub.expiresAt)}`
              : "التفاصيل والأسعار والتجديد في قسم الاشتراك والمدفوعات فقط."}
          </p>
        </div>
        <button type="button" onClick={() => props.openSection("fees")}
          className="min-h-11 rounded-2xl border-2 border-[var(--border)] px-4 py-2 font-black transition hover:border-[var(--good)] active:scale-95">
          {nearest ? "تفاصيل اشتراكي" : "الاشتراك والمدفوعات"}
        </button>
      </section>

      <section className="mt-3 rounded-[24px] border-2 border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm"
        aria-label="آخر الأنشطة">
        <div className="flex items-center gap-2">
          <Activity size={18} className="text-[var(--good)]" />
          <h2 className="flex-1 font-black">آخر الأنشطة</h2>
          <button type="button" onClick={() => props.openSection("notifications")}
            className="font-black text-[var(--good)] underline">مركز الإشعارات</button>
        </div>
        {activities.length === 0 ? (
          <p className="mt-2 text-[var(--dim)]">لا أنشطة بعد — ابدأ أول درس وستظهر آخر أنشطتك هنا.</p>
        ) : (
          <div className="mt-2 grid">
            {activities.map((a) => (
              <button key={a.key} type="button" onClick={() => props.openSection(a.section)}
                className="flex items-center gap-3 border-t border-[var(--border)] py-2.5 text-start transition first:border-t-0 hover:bg-[var(--bg)] active:scale-[.99]">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--good-soft)] text-[var(--good)]">{a.icon}</span>
                <span className="min-w-0 flex-1 truncate font-bold">{a.title}</span>
                <span className="shrink-0 text-sm font-bold text-[var(--dim)]">{fmtDate(a.date)}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      <nav className="mt-3 grid grid-cols-4 gap-2.5" aria-label="روابط سريعة">
        {quick.map((q) => (
          <button key={q.label} type="button" onClick={() => props.openSection(q.section)}
            className="flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-[20px] border-2 border-[var(--border)] bg-[var(--surface)] px-1 py-3 font-black shadow-sm transition hover:border-[var(--good)] active:scale-95">
            <span className="text-[var(--good)]">{q.icon}</span>
            <span className="text-sm">{q.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

/* دروسي: دروس مستواك المصرّح بها من الخادم، أو بوابة أكاديميتك */
function MyLessonsSection(props: PlatformProps & {
  state: AccountStateProp;
  openSection: (s: AccountSection) => void;
  canLearn: boolean;
}) {
  const { platform } = props;
  const doneMap = new Map(props.state.lessons.map((l) => [l.lessonId, l]));
  const completed = props.state.lessons.filter((l) => l.completed).length;
  const next = LESSONS.find((l) => !doneMap.get(l.id)?.completed && !l.lockedReason);
  const tools: { id: PageId; label: string }[] = [
    { id: "vocab", label: "المفردات والبطاقات" },
    { id: "grammar", label: "القواعد والأزمنة" },
    { id: "speaking", label: "المحادثة والتعبير" },
    { id: "phonics", label: "الأصوات والنطق" },
    { id: "quizzes", label: "تدريبات سريعة" },
    { id: "terms", label: "المصطلحات المهنية" },
  ];
  return (
    <div className="pt-5">
      <h1 className="text-2xl font-black">دروسي</h1>
      <p className="mt-1 text-[var(--dim)]">
        {LESSONS.length > 0
          ? `أكملت ${completed} من ${LESSONS.length} درسًا في مستوياتك المفتوحة. الدرس التالي يفتح بعد اعتماد واجب الدرس السابق.`
          : "دروسك تظهر هنا فور تفعيل اشتراكك في أكاديمية الإنجليزية الأساسية؛ ودروس تساهيل والإنجليزية العميقة داخل أكاديميتيهما."}
      </p>
      {next && (
        <button type="button" onClick={() => props.openLesson(next.id)}
          className="mt-4 inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-[var(--board)] px-6 py-3 font-black text-white shadow-[0_4px_0_rgba(0,0,0,.28)] transition hover:brightness-110 active:translate-y-[2px] active:shadow-none">
          <Play size={19} /> أكمل من حيث وقفت: {next.titleAr}
        </button>
      )}
      {LESSONS.length === 0 && (
        <div className="mt-4 flex flex-wrap gap-3">
          {platform.access.activeLevels.includes("TASAHIL") && (
            <button type="button" onClick={() => props.go("tasahil")} className={btnPrimary}>دروس تساهيل العلمي</button>
          )}
          {platform.access.activeLevels.includes("DEEP") && (
            <button type="button" onClick={() => props.go("deep")} className={btnPrimary}>دروس الإنجليزية العميقة</button>
          )}
          <button type="button" onClick={() => props.openSection("academies")} className={btnGhost}>الأكاديميات</button>
          {!props.canLearn && (
            <button type="button" onClick={() => props.openSection("fees")} className={btnGhost}>الاشتراك والمدفوعات</button>
          )}
        </div>
      )}
      {LEVELS.filter((lv) => LESSONS.some((l) => l.level === lv.id)).map((lv) => (
        <section key={lv.id} className="mt-6" aria-label={`دروس ${levelName(lv.id)}`}>
          <h2 className="font-black">{levelName(lv.id)}</h2>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            {LESSONS.filter((l) => l.level === lv.id).map((lesson, i) => {
              const p = doneMap.get(lesson.id);
              const locked = Boolean(lesson.lockedReason);
              return (
                <div key={lesson.id}
                  className="flex items-center gap-3 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-sm">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-black ${p?.completed ? "bg-[var(--good)] text-white" : "bg-[var(--bg)] text-[var(--dim)]"}`}>
                    {p?.completed ? <Check size={17} /> : locked ? <Lock size={15} /> : i + 1}
                  </span>
                  <button type="button" onClick={() => props.openLesson(lesson.id)}
                    className="min-w-0 flex-1 text-start">
                    <span className="block truncate font-black">{lesson.titleAr}</span>
                    <span className="block text-xs font-bold text-[var(--dim)]">
                      {locked ? lesson.lockedReason
                        : p?.completed ? `مكتمل · ${p.bestScore}/${p.totalQuestions}`
                        : `${lesson.minutes} دقيقة`}
                    </span>
                  </button>
                  <button type="button" onClick={() => props.openHomework(lesson.id)}
                    aria-label={`واجب درس ${lesson.titleAr}`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-[var(--border)] text-[var(--good)] transition hover:border-[var(--good)] active:scale-95">
                    <NotebookPen size={18} />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ))}
      {props.canLearn && LESSONS.length > 0 && (
        <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="أدوات التعلم">
          {tools.map((t) => (
            <button key={t.id} type="button" onClick={() => props.go(t.id)}
              className="min-h-11 rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-2 font-black transition hover:border-[var(--good)] active:scale-95">
              {t.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* تقدمي الدراسي: اللوحة الأكاديمية + الفصول والحضور والنتائج */
function ProgressSection(props: PlatformProps & {
  state: AccountStateProp;
  openSection: (s: AccountSection) => void;
}) {
  const { platform } = props;
  const me = platform.me!;
  const staff = platform.isOwner || me.role === "teacher";
  const hasBasic = staff
    || platform.access.activeLevels.some((l) => BASIC_LEVELS.includes(l))
    || platform.access.completedLevels.some((l) => BASIC_LEVELS.includes(l));
  const completed = props.state.lessons.filter((l) => l.completed).length;
  const known = props.state.cards.filter((c) => c.known).length;
  const myAttendance = platform.attendance.filter((a) => a.userId === me.id);
  const present = myAttendance.filter((a) => a.status === "present").length;
  const myResults = platform.examResults.filter((e) => e.userId === me.id);
  return (
    <div>
      {hasBasic ? <AcademicPage {...props} /> : (
        <div className="pt-5">
          <h1 className="text-2xl font-black">تقدمي الدراسي</h1>
          <p className="mt-1 leading-relaxed text-[var(--dim)]">
            تقدمك محفوظ دائمًا ولا يُحذف بانتهاء أي اشتراك. لوحتك الأكاديمية الكاملة
            (المهارات والتقويم وموعد الامتحان) تظهر بعد تفعيل اشتراك مستوى في الإنجليزية الأساسية.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              [`${completed}`, "دروس مكتملة"],
              [`${known}`, "كلمات متقنة"],
              [`${props.state.activityDays.length}`, "أيام نشاط مسجلة"],
              [myAttendance.length ? `${present}/${myAttendance.length}` : "—", "الحضور"],
            ].map(([v, l]) => (
              <div key={l} className="rounded-3xl border-2 border-[var(--border)] bg-[var(--surface)] p-4 text-center shadow-sm">
                <p className="text-2xl font-black">{v}</p>
                <p className="mt-0.5 text-sm font-bold text-[var(--dim)]">{l}</p>
              </div>
            ))}
          </div>
          {platform.certificates.map((c) => (
            <div key={c.id} className="mt-3 rounded-2xl border-2 border-dashed border-[var(--chalk)] bg-[var(--chalk)]/10 p-4 text-center">
              <GraduationCap size={28} className="mx-auto text-[var(--board)]" />
              <p className="mt-1 font-black">
                {c.kind === "academy" ? "شهادة إكمال الأكاديمية بالكامل" : "شهادة إكمال مستوى"} — {c.levelAr}
              </p>
              <p className="text-sm text-[var(--dim)]">{c.academyAr} · {c.courseAr} · {fmtDate(c.issuedAt)}</p>
              <p className="en mt-1 font-black" dir="ltr">{c.code}</p>
              <p className="mt-2">{certStatusBadge(c.status)}</p>
              <button type="button" onClick={() => props.openSection("certificates")}
                className={`${btnPrimary} mt-3`}>
                <Award size={17} /> عرض وتحميل الشهادة PDF من «شهاداتي»
              </button>
            </div>
          ))}
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" onClick={() => props.openSection("academies")} className={btnPrimary}>الأكاديميات</button>
            <button type="button" onClick={() => props.openSection("fees")} className={btnGhost}>الاشتراك والمدفوعات</button>
          </div>
        </div>
      )}

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <section className={cardCls} aria-label="فصولي وحضوري">
          <h2 className="flex items-center gap-2 font-black"><CalendarCheck size={18} /> فصولي وحضوري</h2>
          {platform.classes.length === 0 && <p className="mt-2 text-[var(--dim)]">لست عضوًا في فصل بعد؛ يضيفك المعلم أو الإدارة.</p>}
          {platform.classes.map((c) => (
            <div key={c.id} className="mt-2 rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-3.5">
              <p className="font-black">{c.name} · {levelName(c.level)}</p>
              <p className="text-sm text-[var(--dim)]">المعلم: {c.teacherName}{c.schedule ? ` · الجدول: ${c.schedule}` : ""}</p>
              {c.meetingLink && <a href={c.meetingLink} target="_blank" rel="noreferrer" className="font-bold text-[var(--good)] underline">رابط الدرس المباشر</a>}
            </div>
          ))}
          {myAttendance.slice(0, 6).map((a) => (
            <p key={a.id} className="mt-1.5 text-sm text-[var(--dim)]">
              {a.day}: {a.status === "present" ? "حاضر" : a.status === "late" ? "متأخر" : "غائب"}{a.note ? ` — ${a.note}` : ""}
            </p>
          ))}
        </section>

        <section className={cardCls} aria-label="نتائج امتحاناتي">
          <h2 className="flex items-center gap-2 font-black"><Award size={18} /> نتائج امتحاناتي</h2>
          {myResults.length === 0 && <p className="mt-2 text-[var(--dim)]">لا نتائج امتحانات نهائية بعد.</p>}
          {myResults.slice(0, 8).map((e) => (
            <p key={e.id} className="mt-1.5 font-bold">
              {levelName(e.level)} — {e.examType === "final" ? "نهائي" : e.examType}: {e.score}/{e.total}
              <span className={e.passed ? " text-[var(--good)]" : " text-[var(--coral)]"}> {e.passed ? "ناجح" : "لم ينجح بعد"}</span>
              <span className="text-sm font-normal text-[var(--dim)]"> · {fmtDate(e.createdAt)}</span>
            </p>
          ))}
        </section>
      </div>
    </div>
  );
}

/* المكافآت والإحالات: برنامج الإحالات + كوبونات خصم الإكمال */
function RewardsSection(props: PlatformProps & { openSection: (s: AccountSection) => void }) {
  const { platform } = props;
  return (
    <div>
      <ReferralsPage {...props} />
      <section className={`${cardCls} mt-5`} aria-label="أكواد خصم الإكمال">
        <h2 className="flex items-center gap-2 font-black"><Ticket size={18} /> أكواد خصم الإكمال</h2>
        {(platform.coupons ?? []).length === 0 && (
          <p className="mt-2 leading-relaxed text-[var(--dim)]">
            أكمل مستواك واجتز اختباره النهائي لتحصل تلقائيًا على كوبون مكافأة خصم {platform.settings?.discountPercent ?? 10}% على المستوى التالي
            (النسبة والصلاحية تضبطهما الإدارة). هذا الكوبون منفصل عن خصمك الدائم
            {platform.offers?.enabled ? ` ${platform.offers.postPercent}%` : ""} ولا يُجمع فوقه إلا إن سمحت الإدارة.
          </p>
        )}
        {(platform.coupons ?? []).map((c) => (
          <div key={c.id} className="mt-2.5 rounded-2xl border-2 border-dashed border-[var(--chalk)] bg-[var(--chalk)]/10 p-4">
            <p className="en text-lg font-black" dir="ltr">{c.code}</p>
            <p className="mt-0.5 font-bold">خصم {c.percent}%{c.eligibleLevels ? ` على مستوى ${c.eligibleLevels}` : ""}
              {c.maxDiscountAmount ? ` · حد أقصى ${fmtMoney(c.maxDiscountAmount, c.currency)}` : ""}</p>
            <p className="text-sm text-[var(--dim)]">
              الحالة: {c.status === "active" ? "صالح" : c.status === "reserved" ? "محجوز بطلب دفع قيد المراجعة" : c.status === "used" ? "مستخدم" : "منتهٍ"}
              {" "}· صالح حتى {fmtDate(c.expiresAt)}
            </p>
            {c.status === "active" && (
              <button type="button" onClick={() => props.openSection("fees")} className={`${btnGhost} mt-2`}>استخدمه في الاشتراك والمدفوعات</button>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}

/* مركز الإشعارات: السجل الكامل مع تصفية حسب التصنيف */
function NotificationsSection(props: PlatformProps & {
  openSection: (s: AccountSection) => void;
  marking: boolean; onMarkRead: () => void;
}) {
  const { platform } = props;
  const [category, setCategory] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const unread = platform.notifications.filter((n) => !n.isRead).length;
  const categories = [...new Set(platform.notifications.map((n) => n.category))];
  const shown = platform.notifications.filter((n) =>
    (!category || n.category === category) && (!unreadOnly || !n.isRead));
  return (
    <div className="pt-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="flex-1 text-2xl font-black">
          مركز الإشعارات
          {unread > 0 && <span className="ms-2 rounded-full bg-[var(--coral)] px-2.5 py-0.5 align-middle text-sm font-black text-white">{unread} جديد</span>}
        </h1>
        {unread > 0 && (
          <button type="button" disabled={props.marking} onClick={props.onMarkRead} className={btnGhost}>
            {props.marking ? "جارٍ التعليم…" : "تعليم الكل كمقروء"}
          </button>
        )}
      </div>
      <p className="mt-1 text-[var(--dim)]">
        كل إشعارات حسابك ودفعك واشتراكك ودوراتك وامتحاناتك ومكافآتك في مكان واحد.
        تفضيلات القنوات في <button type="button" onClick={() => props.openSection("settings")} className="font-black text-[var(--good)] underline">الإعدادات</button>.
      </p>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="تصفية الإشعارات">
        <button type="button" aria-pressed={category === "" && !unreadOnly}
          onClick={() => { setCategory(""); setUnreadOnly(false); }}
          className={`min-h-11 rounded-full px-4 py-2 font-black transition active:scale-95 ${category === "" && !unreadOnly ? "bg-[var(--board)] text-white" : "border-2 border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}>
          الكل ({platform.notifications.length})
        </button>
        <button type="button" aria-pressed={unreadOnly}
          onClick={() => setUnreadOnly(!unreadOnly)}
          className={`min-h-11 rounded-full px-4 py-2 font-black transition active:scale-95 ${unreadOnly ? "bg-[var(--board)] text-white" : "border-2 border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}>
          غير المقروء ({unread})
        </button>
        {categories.map((c) => (
          <button key={c} type="button" aria-pressed={category === c}
            onClick={() => setCategory(category === c ? "" : c)}
            className={`min-h-11 rounded-full px-4 py-2 font-black transition active:scale-95 ${category === c ? "bg-[var(--board)] text-white" : "border-2 border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}>
            {NOTIF_CATEGORY_AR[c] ?? c}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="mt-6 rounded-[24px] border-2 border-[var(--border)] bg-[var(--surface)] p-6 text-center font-bold text-[var(--dim)]">
          لا إشعارات هنا بعد.
        </p>
      ) : (
        <div className="mt-4 grid gap-2.5">
          {shown.map((n) => (
            <article key={n.id}
              className={`rounded-2xl border-2 p-4 ${n.isRead ? "border-[var(--border)] bg-[var(--surface)]" : "border-[var(--chalk)] bg-[var(--chalk)]/10"}`}>
              <p className="flex flex-wrap items-center gap-2 font-black">
                <span className="flex-1">{n.title}</span>
                <span className="rounded-full bg-black/5 px-2.5 py-0.5 text-xs font-black dark:bg-white/10">
                  {NOTIF_CATEGORY_AR[n.category] ?? n.category}
                </span>
                <span className="text-xs font-bold text-[var(--dim)]">{fmtDate(n.createdAt)}</span>
              </p>
              {n.body && <p className="mt-1 leading-relaxed text-[var(--dim)]">{n.body}</p>}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

/* الرسائل: واجبات الفصول وإرسال الكتابة للمعلم وملاحظاته وقنوات التواصل */
function MessagesSection(props: PlatformProps & { openSection: (s: AccountSection) => void }) {
  const { platform } = props;
  const me = platform.me!;
  const qc = useQueryClient();
  const [assignmentId, setAssignmentId] = useState("");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [localError, setLocalError] = useState("");
  const [sent, setSent] = useState(false);
  const canSend = platform.isOwner || me.role === "teacher" || platform.access.activeLevels.length > 0;
  const sendMut = useMutation({
    mutationFn: () => api.submitWriting({
      token: props.token, assignmentId,
      title: title.trim() || platform.assignments.find((a) => a.id === assignmentId)?.title || "رسالة كتابية للمعلم",
      textBody: text,
    }),
    onSuccess: () => { setSent(true); setText(""); setTitle(""); void qc.invalidateQueries(); },
  });
  const mySubmissions = platform.submissions.filter((s) => s.userId === me.id);
  const className = (id: string) => platform.classes.find((c) => c.id === id)?.name ?? "";
  const submit = () => {
    setLocalError("");
    setSent(false);
    if (text.trim().length < 10) {
      setLocalError("اكتب إجابة أطول قليلًا (10 أحرف على الأقل) قبل الإرسال.");
      return;
    }
    sendMut.mutate();
  };
  return (
    <div className="pt-5">
      <h1 className="text-2xl font-black">الرسائل</h1>
      <p className="mt-1 leading-relaxed text-[var(--dim)]">
        رسائل معلمك وفصولك: واجبات الفصول المرسلة إليك، وإرسال كتابتك للتصحيح،
        وملاحظات المعلم ودرجاته. إشعارات المنصة العامة في مركز الإشعارات.
      </p>

      <section className={`${cardCls} mt-4`} aria-label="واجبات فصولي">
        <h2 className="font-black">واجبات أرسلها معلمك</h2>
        {platform.assignments.length === 0 ? (
          <p className="mt-2 text-[var(--dim)]">
            لا واجبات فصول بعد. عندما ينشر معلمك واجبًا لفصلك يظهر هنا مع موعد تسليمه،
            ويمكنك إرسال كتابتك له من النموذج أسفله.
          </p>
        ) : (
          <div className="mt-3 grid gap-2.5">
            {platform.assignments.map((a) => {
              const mine = mySubmissions.find((s) => s.assignmentId === a.id);
              return (
                <article key={a.id} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
                  <p className="flex flex-wrap items-center gap-2 font-black">
                    <span className="flex-1">{a.title}</span>
                    {a.dueDay && <span className="text-sm font-bold text-[var(--dim)]">التسليم: {a.dueDay}</span>}
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-black text-white ${mine ? "bg-[var(--good)]" : "bg-[var(--coral)]"}`}>
                      {mine ? (mine.status === "graded" ? `مصحح ${mine.grade ?? "—"}/100` : "أُرسل — بانتظار التصحيح") : "لم يُسلّم بعد"}
                    </span>
                  </p>
                  {className(a.classId) && <p className="mt-0.5 text-sm font-bold text-[var(--dim)]">فصل: {className(a.classId)}</p>}
                  {a.description && <p className="mt-1 leading-relaxed text-[var(--dim)]">{a.description}</p>}
                  {!mine && canSend && (
                    <button type="button" onClick={() => { setAssignmentId(a.id); setTitle(a.title); }}
                      className="mt-2 font-black text-[var(--good)] underline">
                      اكتب إجابتك لهذا الواجب أسفله
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className={`${cardCls} mt-4`} aria-label="إرسال كتابة للمعلم">
        <h2 className="font-black">أرسل كتابتك للمعلم</h2>
        {!canSend ? (
          <p className="mt-2 leading-relaxed text-[var(--dim)]">
            إرسال الكتابة للتصحيح اليدوي متاح للطلاب المفعّلين.
            <button type="button" onClick={() => props.openSection("fees")} className="ms-1 font-black text-[var(--good)] underline">
              الاشتراك والمدفوعات
            </button>
          </p>
        ) : (
          <form className="mt-3 grid gap-3" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <label><span className={labelCls}>الواجب (اختياري)</span>
              <select value={assignmentId} onChange={(e) => setAssignmentId(e.target.value)}
                className={inputCls} aria-label="اختر واجب الفصل">
                <option value="">كتابة حرة للمعلم</option>
                {platform.assignments.map((a) => (
                  <option key={a.id} value={a.id}>{a.title}{a.dueDay ? ` — التسليم ${a.dueDay}` : ""}</option>
                ))}
              </select></label>
            <label><span className={labelCls}>عنوان الرسالة أو الواجب</span>
              <input {...FIELDS.submitWriting.title} value={title}
                onChange={(e) => setTitle(e.target.value)} className={inputCls}
                placeholder="مثال: فقرة عن روتيني اليومي" /></label>
            <label><span className={labelCls}>نص كتابتك بالإنجليزية</span>
              <textarea {...FIELDS.submitWriting.textBody} value={text}
                onChange={(e) => setText(e.target.value)} rows={6} dir="ltr"
                placeholder="Write your answer here…" className={`${inputCls} en`} /></label>
            {localError && <p className="rounded-2xl bg-[var(--coral)]/12 p-3 font-bold text-[var(--coral)]" role="alert">{localError}</p>}
            <ErrorNote error={sendMut.error} />
            {sent && (
              <p className={successCls} role="status">
                <Check size={20} className="text-[var(--good)]" strokeWidth={3} />
                وصلت كتابتك إلى معلمك وهي بانتظار التصحيح؛ ستظهر درجتها وملاحظاته هنا ويصلك إشعار.
              </p>
            )}
            <button type="submit" disabled={sendMut.isPending} className={btnPrimary}>
              {sendMut.isPending ? "جارٍ الإرسال…" : "إرسال للمعلم"}
            </button>
          </form>
        )}
      </section>

      <section className={`${cardCls} mt-4`} aria-label="تسليماتي وملاحظات المعلم">
        <h2 className="font-black">تسليماتي وملاحظات المعلم</h2>
        {mySubmissions.length === 0 ? (
          <p className="mt-2 text-[var(--dim)]">لا تسليمات بعد — أرسل أول كتابة وستظهر هنا مع درجة معلمك وملاحظاته.</p>
        ) : (
          <div className="mt-3 grid gap-2.5">
            {mySubmissions.map((s) => (
              <article key={s.id} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
                <p className="flex flex-wrap items-center gap-2 font-black">
                  <span className="flex-1">«{s.title}»</span>
                  <span className="text-sm font-bold text-[var(--dim)]">{fmtDate(s.createdAt)}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-black text-white ${s.status === "graded" ? "bg-[var(--good)]" : "bg-[var(--coral)]"}`}>
                    {s.status === "graded" ? `الدرجة ${s.grade ?? "—"}/100` : "بانتظار التصحيح"}
                  </span>
                </p>
                <p className="en mt-2 whitespace-pre-wrap leading-relaxed" dir="ltr">{s.textBody}</p>
                {s.feedback && (
                  <p className="mt-2 rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-3 leading-relaxed">
                    <b>ملاحظة المعلم:</b> {s.feedback}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-3">
          <WhatsAppChannelLink platform={platform} />
          {platform.settings.supportWhatsapp && (
            <a href={`https://wa.me/${platform.settings.supportWhatsapp.replace(/\D/g, "")}`}
              target="_blank" rel="noreferrer"
              className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[#128c4b] px-5 py-2.5 font-black text-white active:scale-95 transition">
              <MessageCircle size={18} /> دعم واتساب {platform.settings.supportWhatsapp}
            </a>
          )}
          <button type="button" onClick={() => props.openSection("support")} className={btnGhost}>الدعم والشكاوى</button>
        </div>
      </section>
    </div>
  );
}

/* الإعدادات: بيانات الحساب وإعدادات الإشعارات وقنوات التواصل ولهجة النطق */
function SettingsSection(props: PlatformProps & { openSection: (s: AccountSection) => void }) {
  const { platform } = props;
  const me = platform.me!;
  const [accent, setAccent] = useState<Accent>(() => getAccent());
  const rows: [string, string][] = [
    ["الاسم", me.name],
    ["البريد الإلكتروني", me.email],
    ["رقم الواتساب", me.phone || "غير مضاف — أضفه في إعدادات الإشعارات أسفله للتواصل عند الحاجة"],
    ["الدولة", me.country],
    ["المسار التعليمي", me.track],
    ["المستوى الحالي", levelName(platform.access.currentLevel)],
    ["نوع الحساب", me.role === "teacher" ? "معلم" : "طالب"],
    ["حالة الحساب", accountStatusAr[platform.access.status] ?? platform.access.status],
  ];
  return (
    <div className="pt-5">
      <h1 className="text-2xl font-black">الإعدادات</h1>
      <p className="mt-1 text-[var(--dim)]">بيانات حسابك وإعدادات إشعاراتك وقنوات تواصلك وتفضيلات النطق — في مكانها فقط.</p>
      <section className={`${cardCls} mt-4`} aria-label="بيانات حسابي">
        <h2 className="flex items-center gap-2 font-black"><UserRound size={18} /> بيانات حسابي</h2>
        <dl className="mt-3 grid gap-2 sm:grid-cols-2">
          {rows.map(([k, v]) => (
            <div key={k} className="rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-3.5">
              <dt className="text-sm font-bold text-[var(--dim)]">{k}</dt>
              <dd className="mt-0.5 font-black" dir={v.includes("@") ? "ltr" : undefined}>{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
          لتغيير الاسم أو البريد أو المستوى تواصل مع
          <button type="button" onClick={() => props.openSection("support")} className="mx-1 font-black text-[var(--good)] underline">الدعم</button>
          حتى لا تتأثر أهلية عروضك وسجلّك. رقم الواتساب تحدّثه بنفسك في إعدادات الإشعارات أسفله للتواصل عند الحاجة.
        </p>
      </section>
      <div className="mt-4">
        <CommunicationPreferencesCard token={props.token} />
      </div>
      <div className="mt-4">
        <NotificationSettingsCard {...props} />
      </div>
      <section className={`${cardCls} mt-4`} aria-label="لهجة النطق المرجعي">
        <h2 className="flex items-center gap-2 font-black"><Volume2 size={18} /> لهجة النطق المرجعي</h2>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
          تُحفظ على هذا الجهاز وتُستخدم في كل أزرار الاستماع في دروسك.
        </p>
        <div className="mt-3">
          <AccentToggle accent={accent} setAccent={setAccent} />
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <WhatsAppChannelLink platform={platform} />
          {platform.settings.supportWhatsapp && (
            <a href={`https://wa.me/${platform.settings.supportWhatsapp.replace(/\D/g, "")}`}
              target="_blank" rel="noreferrer"
              className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[#128c4b] px-5 py-2.5 font-black text-white active:scale-95 transition">
              <MessageCircle size={18} /> دعم واتساب {platform.settings.supportWhatsapp}
            </a>
          )}
        </div>
      </section>
      <AccountExitCard {...props} />
    </div>
  );
}

/* ================= الاختبارات النهائية وأنواع التقييم ================= */
export function ExamsPage(props: PlatformProps) {
  const staff = props.platform.isOwner || props.platform.me?.role === "teacher";
  // الامتحان النهائي 6 أقسام لمستويات الأساسيات فقط؛ تساهيل وDeep لهما تقييمهما الخاص
  const allowedLevels: LevelId[] = (staff
    ? LEVELS.map((l) => l.id)
    : [...new Set([
        ...props.platform.access.activeLevels,
        ...props.platform.access.completedLevels,
      ])] as LevelId[]).filter((id) => id !== "TASAHIL" && id !== "DEEP" && id !== "PREA1");
  const [level, setLevel] = useState<LevelId>(
    () => (allowedLevels.includes(props.platform.access.currentLevel as LevelId)
      ? props.platform.access.currentLevel
      : allowedLevels[0] ?? "A1") as LevelId);
  const [run, setRun] = useState(0);
  const [started, setStarted] = useState(false);
  const [writingTitle, setWritingTitle] = useState("مهمة كتابة");
  const [writing, setWriting] = useState("");
  const [writingSent, setWritingSent] = useState(false);
  const [speakingPrompt, setSpeakingPrompt] = useState("Talk about your daily routine and your goals.");
  const [transcript, setTranscript] = useState("");
  const [listening, setListening] = useState(false);
  const [practiceDone, setPracticeDone] = useState(false);
  const qc = useQueryClient();
  const writingMut = useMutation({
    mutationFn: () => api.gradeWriting({ token: props.token, level, prompt: writingTitle, text: writing }),
    onSuccess: () => { setWritingSent(true); void qc.invalidateQueries(); },
  });
  const speakingMut = useMutation({
    mutationFn: () => api.gradeSpeaking({ token: props.token, level, prompt: speakingPrompt, transcript }),
    onSuccess: () => { void qc.invalidateQueries(); },
  });
  const startRecognition = () => {
    const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
    const Ctor = (w.SpeechRecognition ?? w.webkitSpeechRecognition) as (new () => {
      lang: string; interimResults: boolean; continuous: boolean;
      onresult: ((e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null;
      onend: (() => void) | null; onerror: (() => void) | null; start: () => void;
    }) | undefined;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = "en-US"; rec.interimResults = false; rec.continuous = false;
    rec.onresult = (e) => setTranscript(e.results[0]?.[0]?.transcript ?? "");
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    setListening(true);
    rec.start();
  };
  const cfg = props.platform.configs.find((c) => c.level === level);
  const unlocked = props.platform.isOwner || props.unlockedLevels.has(level) || props.platform.me?.role === "teacher";

  const questions = useMemo<QuizQ[]>(() => {
    const lessons = LESSONS.filter((l) => l.level === level);
    const words = lessons.flatMap((l) => l.words.map((wd) => ({ wd, lesson: l })));
    const vocab = seededShuffle(words, level + run).slice(0, 5).map(({ wd, lesson }) => {
      const others = seededShuffle(words.filter((x) => x.wd.en !== wd.en), wd.en + run).slice(0, 3).map((x) => x.wd.ar);
      const options = seededShuffle([wd.ar, ...others], lesson.id + wd.en + run);
      return { q: `اختيار من متعدد — ما معنى «${wd.en}»؟`, options, answer: options.indexOf(wd.ar), speakText: wd.en, type: "مفردات" };
    });
    const grammar = seededShuffle(lessons, "g" + level + run).slice(0, 3)
      .map((l) => ({ q: `قواعد — ${l.exercise.q}`, options: l.exercise.options, answer: l.exercise.answer, explain: l.exercise.explain, type: "قواعد" }));
    const listening = seededShuffle(words, "listen" + level + run).slice(0, 2).map(({ wd }) => {
      const others = seededShuffle(words.filter((x) => x.wd.en !== wd.en), "lo" + wd.en + run).slice(0, 3).map((x) => x.wd.en);
      const options = seededShuffle([wd.en, ...others], "lq" + wd.en + run);
      return { q: "استماع — اسمع الكلمة ثم اختر ما سمعته:", options, answer: options.indexOf(wd.en), speakText: wd.en, type: "استماع" };
    });
    const tfWord = words[run % words.length]?.wd;
    const tf: QuizQ[] = tfWord ? [{
      q: `صح أم خطأ — معنى «${tfWord.en}» هو «${tfWord.ar}».`,
      options: ["صح", "خطأ"], answer: 0, speakText: tfWord.en, type: "صح أو خطأ",
    }] : [];
    const fillLesson = lessons[run % lessons.length];
    const fill: QuizQ[] = fillLesson ? [{
      q: `إكمال فراغ — أكمل بنمط القاعدة: ${fillLesson.rule.pattern}`,
      options: seededShuffle([fillLesson.rule.title, ...lessons.filter((l) => l.id !== fillLesson.id).slice(0, 2).map((l) => l.rule.title)], "fill" + run),
      answer: 0, type: "إكمال فراغ",
    }] : [];
    if (fill[0]) fill[0].answer = fill[0].options.indexOf(fillLesson!.rule.title);
    const matchWord = words[(run + 2) % words.length]?.wd;
    const matching: QuizQ[] = matchWord ? [{
      q: `مطابقة — طابق «${matchWord.en}» مع معناها الصحيح:`,
      options: seededShuffle([matchWord.ar, ...seededShuffle(words.filter((x) => x.wd.en !== matchWord.en), "m" + run).slice(0, 3).map((x) => x.wd.ar)], "mq" + run),
      answer: 0, speakText: matchWord.en, type: "مطابقة",
    }] : [];
    if (matching[0]) matching[0].answer = matching[0].options.indexOf(matchWord!.ar);
    const readingLesson = lessons[(run + 1) % lessons.length];
    const reading: QuizQ[] = readingLesson && readingLesson.dialogue.length ? [{
      q: `فهم مقروء — اقرأ: «${readingLesson.dialogue.map((d) => `${d.who}: ${d.en}`).join(" ")}» — ما موضوع هذا الحوار؟`,
      options: seededShuffle([readingLesson.titleAr, ...lessons.filter((l) => l.id !== readingLesson.id).slice(0, 2).map((l) => l.titleAr)], "read" + run),
      answer: 0, type: "فهم مقروء",
    }] : [];
    if (reading[0]) reading[0].answer = reading[0].options.indexOf(readingLesson!.titleAr);
    return seededShuffle([...vocab, ...grammar, ...listening, ...tf, ...fill, ...matching, ...reading], "final" + level + run);
  }, [level, run]);

  return (
    <div className="pt-5">
      <h1 className="text-2xl font-black">الاختبارات والتقييم</h1>
      <p className="mt-1 leading-relaxed text-[var(--dim)]">
        الامتحان النهائي الرسمي ستة أقسام (قواعد، قراءة، استماع، كتابة، محادثة، مفردات ونطق) يُصحح على الخادم بعد إكمال الدروس والواجبات وفترة الاستعداد.
        درجة النجاح {cfg?.passMark ?? 70}% مع حد أدنى لكل قسم، والنجاح يصدر شهادتك وكوبون خصمك ويفتح الاشتراك في المستوى التالي.
        أسفل الامتحان الرسمي اختبار تجريبي للتدريب وتقييم كتابة ومحادثة منفصلان.
      </p>
      {!staff && (
        <p className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 font-bold leading-relaxed">
          {props.platform.access.allAccess
            ? "وصولك الشامل ضمن العرض الترحيبي يفتح لك اختبارات كل المستويات؛ اختر المستوى الذي أكملت دروسه وواجباته."
            : `ترى هنا مستواك المشترك فيه فقط: ${allowedLevels.map(levelName).join(" و") || "لا مستوى مفعّلًا بعد"}.`}
          {" "}خدمة التصحيح اليوم: استخدمت {props.platform.ai.usedToday} من {props.platform.ai.dailyLimit} طلبًا
          (متبقي {props.platform.ai.remainingToday}).
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="اختر مستوى الاختبار النهائي">
        {LEVELS.filter((lv) => allowedLevels.includes(lv.id)).map((lv) => (
          <button key={lv.id} type="button" aria-pressed={level === lv.id}
            onClick={() => { setLevel(lv.id); setStarted(false); }}
            className={`rounded-full px-4 py-1.5 text-sm font-bold transition active:scale-95 ${
              level === lv.id ? "text-white" : "border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}
            style={level === lv.id ? { background: lv.color } : undefined}>
            {levelName(lv.id)}
          </button>
        ))}
      </div>

      <FinalExamPanel {...props} level={toPurchasable(level)} />

      {!started ? (
        <div className={`${cardCls} mt-4 text-center`}>
          <ClipboardList size={40} className="mx-auto text-[var(--good)]" />
          <p className="mt-3 text-lg font-black">اختبار تجريبي للاستعداد — {levelName(level)}</p>
          <p className="mt-1 text-[var(--dim)]">{questions.length} سؤالًا تدريبيًا في 10 دقائق (اختيار من متعدد وصح/خطأ وإكمال ومطابقة واستماع وقراءة). هذا تدريب فقط ولا يمنح نجاحًا ولا شهادة؛ النجاح من الامتحان الرسمي أعلاه.</p>
          {unlocked ? (
            <button type="button" onClick={() => { setRun((r) => r + 1); setPracticeDone(false); setStarted(true); }} className={`${btnPrimary} mt-4`}>
              ابدأ الاختبار التجريبي
            </button>
          ) : (
            <div className="mt-4">
              <p className="inline-flex items-center gap-1.5 font-black text-[var(--coral)]"><Lock size={17} /> الاختبار التجريبي الكامل يحتاج اشتراكًا مفعّلًا في {levelName(level)}.</p>
              <div><button type="button" onClick={() => props.go("fees")} className={`${btnPrimary} mt-3`}>الرسوم والاشتراك</button></div>
            </div>
          )}
          {props.platform.examResults.filter((e) => e.level === level && e.examType === "final").slice(0, 3).map((e) => (
            <p key={e.id} className="mt-2 text-sm font-bold text-[var(--dim)]">
              محاولة سابقة: {e.score}/{e.total} — {e.passed ? "ناجح" : "لم ينجح"} ({fmtDate(e.createdAt)})
            </p>
          ))}
        </div>
      ) : (
        <div className="mt-4">
          <QuizRunner key={level + run} questions={questions} seconds={600}
            title={`اختبار تجريبي — ${levelName(level)}`}
            onDone={() => setPracticeDone(true)} />
          {practiceDone && <p className="mt-3 font-black text-[var(--good)]">انتهى التدريب التجريبي. راجع أخطاءك ثم ادخل الامتحان الرسمي أعلاه عندما تستوفي شروطه.</p>}
          {(props.platform.examAttempts ?? []).filter((a) => a.level === level).slice(0, 1).map((a) => (
            <div key={a.id} className="mt-3 rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-4">
              <p className="font-black">تفصيل آخر محاولة حسب نوع السؤال</p>
              <div className="mt-2 grid gap-1.5">
                {Object.entries(a.breakdown).map(([type, b]) => (
                  <p key={type} className="flex justify-between font-bold"><span>{type}</span><span>{b.correct}/{b.total}</span></p>
                ))}
              </div>
            </div>
          ))}
          <button type="button" onClick={() => { setRun((r) => r + 1); setPracticeDone(false); }} className={`${btnGhost} mt-3`}>تدريب جديد بأسئلة مختلفة</button>
        </div>
      )}

      <div className="mt-7 grid gap-4 lg:grid-cols-2">
        <section className={cardCls}>
          <h2 className="font-black">مهمة كتابة (تصحيح آلي)</h2>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            اكتب فقرة من 5–8 جمل، وستُصحح فورًا وفق معايير {levelName(level)}: القواعد، المفردات، الإملاء، بنية الجملة، الترابط، وجودة الكتابة —
            مع تصحيحات من نصك ونسخة مقترحة وخطوات تالية. يعمل التصحيح لكل طالب مفعّل من الرابط العام:
            بالذكاء الاصطناعي عند توفره، وبمحرك قواعد المنصة عند تعذره، ويُذكر الوضع المستخدم في نتيجتك بصدق.
            تُحفظ إجابتك ودرجاتك وملاحظات التصحيح في حسابك.
          </p>
          {!props.platform.me ? (
            <button type="button" onClick={() => props.go("account")} className={`${btnPrimary} mt-4`}>سجّل الدخول للإرسال</button>
          ) : (
            <form className="mt-3 grid gap-3" onSubmit={(e) => {
              e.preventDefault(); setWritingSent(false);
              writingMut.mutate();
            }}>
              <label><span className={labelCls}>عنوان المهمة</span>
                <input {...FIELDS.gradeWriting.prompt} value={writingTitle} onChange={(e) => setWritingTitle(e.target.value)} className={inputCls} /></label>
              <label><span className={labelCls}>نص الكتابة بالإنجليزية</span>
                <textarea {...FIELDS.gradeWriting.text} value={writing} onChange={(e) => setWriting(e.target.value)} rows={6}
                  placeholder="My name is... Every day I..." className={`${inputCls} en`} dir="ltr" /></label>
              <button type="submit" disabled={writingMut.isPending} className={btnPrimary}>
                {writingMut.isPending ? "جارٍ التصحيح الآلي…" : "صحّح كتابتي الآن"}
              </button>
              {writingSent && <p className="font-black text-[var(--good)]">
                تم التصحيح ({writingMut.data?.mode === "ai" ? "ذكاء اصطناعي" : "محرك قواعد المنصة — يعمل على الرابط العام"}) — التفاصيل في «تقييماتي» أسفل هذه الصفحة.
              </p>}
              <ErrorNote error={writingMut.error} />
            </form>
          )}
          {props.platform.submissions.filter((s) => s.userId === props.platform.me?.id).slice(0, 4).map((s) => (
            <p key={s.id} className="mt-2 text-sm font-bold text-[var(--dim)]">
              «{s.title}» — {s.status === "graded" ? `الدرجة ${s.grade}/100${s.feedback ? ` · ${s.feedback}` : ""}` : "بانتظار التصحيح"}
            </p>
          ))}
        </section>

        <section className={cardCls}>
          <h2 className="flex items-center gap-2 font-black"><Mic size={18} /> تقييم المحادثة والنطق</h2>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            سجّل صوتك وتحدث عن الموضوع، وسيحوّل متصفحك كلامك إلى نص (Transcript) يُقيّم آليًا وفق معايير {levelName(level)}
            بالذكاء الاصطناعي عند توفره وبمحرك قواعد المنصة على الرابط العام:
            الطلاقة والقواعد والمفردات والوضوح. بصراحة: النطق الصوتي نفسه لا يُحلَّل هنا ولا نمنحه درجة وهمية؛
            قارن تسجيلك بالنطق المرجعي في الأسفل.
          </p>
          <label className="mt-3 block"><span className={labelCls}>موضوع المحادثة</span>
            <input {...FIELDS.gradeSpeaking.prompt} value={speakingPrompt} onChange={(e) => setSpeakingPrompt(e.target.value)} className={`${inputCls} en`} dir="ltr" /></label>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={startRecognition} disabled={listening}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--coral)] px-5 py-2.5 font-black text-white active:scale-95 transition disabled:opacity-50">
              <Mic size={16} /> {listening ? "جارٍ الاستماع… تحدث الآن" : "تحدث وسجّل النص"}
            </button>
            <ListenBtn text={speakingPrompt} label="اسمع موضوع المحادثة" />
          </div>
          <label className="mt-3 block"><span className={labelCls}>النص الذي سمعه المتصفح (يمكنك تعديله)</span>
            <textarea {...FIELDS.gradeSpeaking.transcript} value={transcript} onChange={(e) => setTranscript(e.target.value)} rows={4}
              placeholder="Your spoken words will appear here…" className={`${inputCls} en`} dir="ltr" /></label>
          {!props.platform.me && !props.platform.isOwner ? (
            <button type="button" onClick={() => props.go("account")} className={`${btnPrimary} mt-3`}>سجّل الدخول للتقييم</button>
          ) : (
            <button type="button" disabled={speakingMut.isPending || transcript.trim().length < 3}
              onClick={() => speakingMut.mutate()} className={`${btnPrimary} mt-3`}>
              {speakingMut.isPending ? "جارٍ التقييم…" : "قيّم محادثتي"}
            </button>
          )}
          {speakingMut.isSuccess && <p className="mt-2 font-black text-[var(--good)]">
            تم التقييم ({speakingMut.data?.mode === "ai" ? "ذكاء اصطناعي" : "محرك قواعد المنصة — يعمل على الرابط العام"}) — التفاصيل في «تقييماتي» أسفل هذه الصفحة.
          </p>}
          <ErrorNote error={speakingMut.error} />
          <div className="mt-4"><VoiceRecorder target="I am learning English every day." /></div>
          <button type="button" onClick={() => props.go("phonics")} className={`${btnGhost} mt-3`}>تدريب الأصوات الكامل</button>
        </section>
      </div>

      <section className={`${cardCls} mt-7`}>
        <h2 className="font-black">تقييماتي المحفوظة (كتابة ومحادثة)</h2>
        {(props.platform.assessments ?? []).length === 0 && (
          <p className="mt-2 text-[var(--dim)]">لا تقييمات بعد — صحّح كتابة أو قيّم محادثة وستُحفظ إجابتك ودرجات المعايير وملاحظات التصحيح هنا.</p>
        )}
        <div className="mt-3 grid gap-3">
          {(props.platform.assessments ?? []).slice(0, 8).map((a) => (
            <article key={a.id} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
              <p className="font-black">
                {a.kind === "writing" ? "كتابة" : "محادثة"} · {levelName(a.level)} · الدرجة العامة {a.overallScore ?? "—"}/100
                <span className="text-sm font-bold text-[var(--dim)]"> · {fmtDate(a.createdAt)}{props.platform.isOwner ? ` · ${a.userName}` : ""}</span>
              </p>
              <p className="mt-1 text-sm text-[var(--dim)]">{a.basis}</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {Object.entries(a.rubric).map(([key, value]) => (
                  <div key={key}>
                    <p className="flex justify-between text-sm font-bold">
                      <span>{{ grammar: "القواعد", vocabulary: "المفردات", spelling: "الإملاء", sentenceStructure: "بنية الجملة", coherence: "الترابط", quality: "جودة الكتابة", fluency: "الطلاقة", clarity: "الوضوح", pronunciation: "النطق الصوتي" }[key] ?? key}</span>
                      <span>{value === null ? "لم يُحلَّل صوتيًا" : `${value}/100`}</span>
                    </p>
                    {value !== null && <ProgressBar value={value} total={100} color="var(--good)" />}
                  </div>
                ))}
              </div>
              <p className="en mt-3 whitespace-pre-wrap rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-3 leading-relaxed" dir="ltr">{a.answerText}</p>
              <p className="mt-3 whitespace-pre-wrap leading-relaxed">{a.feedback}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

/* ================= لوحة المعلم ================= */
export function TeacherPage(props: PlatformProps) {
  const { platform } = props;
  const staff = platform.isOwner || platform.me?.role === "teacher";
  const [classForm, setClassForm] = useState({ name: "", level: "A1", schedule: "", meetingLink: "" });
  const [selectedClass, setSelectedClass] = useState("");
  const [day, setDay] = useState(todayStr());
  const [assignForm, setAssignForm] = useState({ title: "", description: "", dueDay: "" });
  const [grades, setGrades] = useState<Record<string, { grade: string; feedback: string }>>({});

  const createClass = usePlatformMutation(() => api.teacherCreateClass({
    token: props.token, name: classForm.name, level: toPurchasable(classForm.level as LevelId),
    schedule: classForm.schedule, meetingLink: classForm.meetingLink,
  }));
  const setMember = usePlatformMutation((a: { classId: string; userId: string; add: boolean }) =>
    api.teacherSetMember({ token: props.token, ...a }));
  const markAtt = usePlatformMutation((a: { classId: string; userId: string; status: "present" | "absent" | "late" }) =>
    api.teacherMarkAttendance({ token: props.token, day, note: "", ...a }));
  const createAssign = usePlatformMutation(() => api.teacherCreateAssignment({
    token: props.token, classId: selectedClass, ...assignForm,
  }));
  const gradeMut = usePlatformMutation((a: { submissionId: string; grade: number; feedback: string }) =>
    api.teacherGradeSubmission({ token: props.token, ...a }));

  if (!staff) {
    return (
      <div className="pt-5">
        <div className={`${cardCls} mx-auto max-w-xl text-center`}>
          <Lock size={38} className="mx-auto text-[var(--coral)]" />
          <h1 className="mt-3 text-xl font-black">لوحة المعلم للمعلمين المعتمدين فقط</h1>
          <p className="mt-1 leading-relaxed text-[var(--dim)]">
            أنشئ حسابًا واختر «معلم (بانتظار اعتماد الإدارة)»، وبعد اعتماد مالك المنصة تُفتح لك إدارة الفصول والحضور والواجبات والتصحيح.
          </p>
          <button type="button" onClick={() => props.go("account")} className={`${btnPrimary} mt-4`}>حسابي</button>
        </div>
      </div>
    );
  }

  const cls = platform.classes.find((c) => c.id === selectedClass) ?? platform.classes[0];
  const students = platform.students.filter((s) => s.role === "student");

  return (
    <div className="pt-5">
      <h1 className="text-2xl font-black">لوحة المعلم <span className="en text-[var(--dim)]">Teacher Dashboard</span></h1>
      <p className="mt-1 text-[var(--dim)]">الفصول والمجموعات والطلاب والحضور والواجبات والتصحيح ومتابعة التقدم والتقارير.</p>
      <HomeworkQueueAdmin {...props} />

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <section className={cardCls}>
          <h2 className="font-black">إنشاء فصل دراسي</h2>
          <form className="mt-3 grid gap-3" onSubmit={(e) => { e.preventDefault(); createClass.mutate(undefined as never); }}>
            <label><span className={labelCls}>اسم الفصل</span>
              <input {...FIELDS.teacherCreateClass.name} required value={classForm.name} onChange={(e) => setClassForm({ ...classForm, name: e.target.value })} placeholder="مثال: مجموعة A1 الصباحية" className={inputCls} /></label>
            <div className="grid grid-cols-2 gap-3">
              <label><span className={labelCls}>المستوى</span>
                <select value={classForm.level} onChange={(e) => setClassForm({ ...classForm, level: e.target.value })} className={inputCls}>
                  {LEVELS.filter((l) => l.id !== "PREA1").map((l) => <option key={l.id} value={l.id}>{levelName(l.id)}</option>)}
                </select></label>
              <label><span className={labelCls}>الجدول</span>
                <input {...FIELDS.teacherCreateClass.schedule} value={classForm.schedule} onChange={(e) => setClassForm({ ...classForm, schedule: e.target.value })} placeholder="الأحد والثلاثاء 7 مساءً" className={inputCls} /></label>
            </div>
            <label><span className={labelCls}>رابط درس مباشر (اختياري)</span>
              <input {...FIELDS.teacherCreateClass.meetingLink} value={classForm.meetingLink} onChange={(e) => setClassForm({ ...classForm, meetingLink: e.target.value })} placeholder="https://…" className={inputCls} dir="ltr" /></label>
            <button type="submit" disabled={createClass.isPending} className={btnPrimary}>إنشاء الفصل</button>
            <ErrorNote error={createClass.error} />
          </form>
        </section>

        <section className={cardCls}>
          <h2 className="font-black">فصولي ({platform.classes.length})</h2>
          {platform.classes.length === 0 && <p className="mt-2 text-[var(--dim)]">لا فصول بعد — أنشئ أول فصل.</p>}
          <div className="mt-3 grid gap-2.5">
            {platform.classes.map((c) => (
              <button key={c.id} type="button" onClick={() => setSelectedClass(c.id)} aria-pressed={cls?.id === c.id}
                className={`rounded-2xl border-2 p-4 text-start transition active:scale-[.99] ${cls?.id === c.id ? "border-[var(--board)] bg-[var(--bg)]" : "border-[var(--border)]"}`}>
                <p className="font-black">{c.name} · {levelName(c.level)}</p>
                <p className="text-sm text-[var(--dim)]">{c.teacherName}{c.schedule ? ` · ${c.schedule}` : ""} · {c.memberIds.length} طالبًا</p>
              </button>
            ))}
          </div>
        </section>
      </div>

      {cls && (
        <section className={`${cardCls} mt-5`}>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-black">طلاب فصل «{cls.name}» والحضور</h2>
            <label className="ms-auto flex items-center gap-2 font-bold">اليوم
              <input type="date" value={day} onChange={(e) => setDay(e.target.value)} aria-label="يوم الحضور" className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-bold" />
            </label>
          </div>
          {students.length === 0 && <p className="mt-2 text-[var(--dim)]">لا طلاب مسجلين بعد.</p>}
          <div className="mt-3 grid gap-2.5">
            {students.map((s) => {
              const member = cls.memberIds.includes(s.id);
              const att = platform.attendance.find((a) => a.classId === cls.id && a.userId === s.id && a.day === day);
              const exams = platform.examResults.filter((e) => e.userId === s.id);
              return (
                <div key={s.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
                  <div className="min-w-40 flex-1">
                    <p className="font-black">{s.name}</p>
                    <p className="text-sm text-[var(--dim)]">{levelName(s.level)} · <span className="en" dir="ltr">{s.email}</span>
                      {exams.length ? ` · آخر اختبار ${exams[0]!.score}/${exams[0]!.total}` : ""}</p>
                  </div>
                  <button type="button" onClick={() => setMember.mutate({ classId: cls.id, userId: s.id, add: !member })}
                    className={member ? btnGhost : btnPrimary}>
                    {member ? "إزالة من الفصل" : "إضافة للفصل"}
                  </button>
                  {member && (
                    <div className="flex gap-1.5" role="group" aria-label={`حضور ${s.name}`}>
                      {([["present", "حاضر"], ["late", "متأخر"], ["absent", "غائب"]] as const).map(([st, label]) => (
                        <button key={st} type="button" aria-pressed={att?.status === st}
                          onClick={() => markAtt.mutate({ classId: cls.id, userId: s.id, status: st })}
                          className={`rounded-full px-3.5 py-1.5 text-sm font-black transition active:scale-95 ${
                            att?.status === st
                              ? st === "present" ? "bg-[var(--good)] text-white" : st === "late" ? "bg-[#b45309] text-white" : "bg-[var(--coral)] text-white"
                              : "border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}>
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <ErrorNote error={setMember.error ?? markAtt.error} />

          <h3 className="mt-6 font-black">واجب جديد لهذا الفصل</h3>
          <form noValidate className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={(e) => {
            e.preventDefault(); setSelectedClass(cls.id); createAssign.mutate(undefined as never);
          }}>
            <label><span className={labelCls}>عنوان الواجب</span>
              <input {...FIELDS.teacherCreateAssignment.title} required value={assignForm.title} onChange={(e) => setAssignForm({ ...assignForm, title: e.target.value })} className={inputCls} /></label>
            <label><span className={labelCls}>موعد التسليم</span>
              <input type="date" value={assignForm.dueDay} onChange={(e) => setAssignForm({ ...assignForm, dueDay: e.target.value })} className={inputCls} /></label>
            <label className="sm:col-span-2"><span className={labelCls}>وصف الواجب</span>
              <textarea {...FIELDS.teacherCreateAssignment.description} value={assignForm.description} onChange={(e) => setAssignForm({ ...assignForm, description: e.target.value })} rows={3} className={inputCls} /></label>
            <button type="submit" disabled={createAssign.isPending} className={btnPrimary}>نشر الواجب وإشعار الطلاب</button>
            <ErrorNote error={createAssign.error} />
          </form>
          {platform.assignments.filter((a) => a.classId === cls.id).map((a) => (
            <p key={a.id} className="mt-2 text-sm font-bold text-[var(--dim)]">واجب: «{a.title}»{a.dueDay ? ` · التسليم ${a.dueDay}` : ""}</p>
          ))}
        </section>
      )}

      <section className={`${cardCls} mt-5`}>
        <h2 className="font-black">تصحيح الواجبات الكتابية ({platform.submissions.filter((s) => s.status === "submitted").length} بانتظار التصحيح)</h2>
        {platform.submissions.length === 0 && <p className="mt-2 text-[var(--dim)]">لا تسليمات بعد.</p>}
        <div className="mt-3 grid gap-3">
          {platform.submissions.map((s) => {
            const g = grades[s.id] ?? { grade: s.grade?.toString() ?? "", feedback: s.feedback };
            return (
              <article key={s.id} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
                <p className="font-black">«{s.title}» — {s.userName}
                  <span className="text-sm font-bold text-[var(--dim)]"> · {fmtDate(s.createdAt)} · {s.status === "graded" ? `مصحح ${s.grade}/100` : "بانتظار التصحيح"}</span></p>
                <p className="en mt-2 whitespace-pre-wrap leading-relaxed" dir="ltr">{s.textBody}</p>
                <div className="mt-3 flex flex-wrap items-end gap-3">
                  <label><span className={labelCls}>الدرجة /100</span>
                    <input value={g.grade} inputMode="numeric" aria-label={`درجة ${s.userName}`}
                      onChange={(e) => setGrades({ ...grades, [s.id]: { ...g, grade: cleanAmountInput(e.target.value) } })}
                      className="w-24 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-bold" /></label>
                  <label className="min-w-56 flex-1"><span className={labelCls}>ملاحظات للطالب</span>
                    <input {...FIELDS.teacherGradeSubmission.feedback} value={g.feedback} aria-label={`ملاحظات ${s.userName}`}
                      onChange={(e) => setGrades({ ...grades, [s.id]: { ...g, feedback: e.target.value } })} className={inputCls} /></label>
                  <button type="button" disabled={!g.grade || gradeMut.isPending}
                    onClick={() => gradeMut.mutate({ submissionId: s.id, grade: Number(g.grade), feedback: g.feedback })}
                    className={btnPrimary}>حفظ التصحيح</button>
                </div>
              </article>
            );
          })}
        </div>
        <ErrorNote error={gradeMut.error} />
      </section>

      <section className={`${cardCls} mt-5`}>
        <h2 className="font-black">تقرير سريع</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            [`${students.length}`, "طالب مسجل"],
            [`${platform.classes.length}`, "فصل"],
            [`${platform.attendance.filter((a) => a.status === "present").length}`, "حضور مسجل"],
            [`${platform.examResults.filter((e) => e.passed).length}`, "اختبار ناجح"],
          ].map(([v, l]) => (
            <div key={l} className="rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-4 text-center">
              <p className="text-2xl font-black">{v}</p><p className="text-sm text-[var(--dim)]">{l}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/* ================= الأسعار والرسوم — صفحة مبسطة واحدة ================= */
export function SimplePricesAdmin(props: PlatformProps) {
  const { platform } = props;
  const qc = useQueryClient();
  type Row = { level: PurchasableLevelId; sdg: string; usd: string; days: string; grace: string };
  const initialRows = (): Row[] => LEVELS.filter((lv) => lv.id !== "PREA1").map((lv) => {
    const cfg = platform.configs.find((c) => c.level === lv.id);
    const usd = (platform.levelPrices ?? []).find(
      (r) => r.level === lv.id && r.currency === "USD" && !r.country)
      ?? (platform.levelPrices ?? []).find((r) => r.level === lv.id && r.currency === "USD");
    const sdgRow = (platform.levelPrices ?? []).find(
      (r) => r.level === lv.id && r.currency === "SDG" && (r.country === "السودان" || !r.country));
    return {
      level: lv.id as PurchasableLevelId,
      sdg: cfg?.feeSdg?.toString() ?? sdgRow?.amount?.toString() ?? "",
      usd: usd?.amount?.toString() ?? "",
      days: String(cfg?.durationDays ?? { KIDS: 30, A1: 25, A2: 30, B1: 35, B2: 40, C1: 45, C2: 45, MED: 30, TASAHIL: 90, DEEP: 90 }[lv.id as PurchasableLevelId]),
      grace: String(cfg?.graceDays ?? 0),
    };
  });
  const [rows, setRows] = useState<Row[]>(initialRows);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const saveMut = useMutation({
    mutationFn: (payload: { level: PurchasableLevelId; feeSdg: number | null; usd: number | null; durationDays: number; graceDays: number }[]) =>
      api.adminSaveAllPrices({ rows: payload }),
    onSuccess: () => {
      void qc.invalidateQueries();
      setSavedAt(new Date().toLocaleTimeString("ar-SD", { hour: "numeric", minute: "2-digit" }));
      setLocalError(null);
    },
  });
  const setRow = (level: LevelId, patch: Partial<Row>) => {
    setRows((rs) => rs.map((r) => (r.level === level ? { ...r, ...patch } : r)));
    setSavedAt(null);
  };
  const save = () => {
    const payload: { level: PurchasableLevelId; feeSdg: number | null; usd: number | null; durationDays: number; graceDays: number }[] = [];
    for (const r of rows) {
      const feeSdg = parseAmount(r.sdg);
      const usd = parseAmount(r.usd);
      const days = parseAmount(r.days);
      const grace = parseAmount(r.grace);
      if (Number.isNaN(feeSdg) || Number.isNaN(usd)) {
        setLocalError(`سعر ${levelName(r.level)} غير صحيح — اكتب أرقامًا فقط، أو اترك الحقل فارغًا ليظهر «الرسوم تُعلن قريبًا».`);
        return;
      }
      if (days === null || Number.isNaN(days) || days < 1 || days > 730) {
        setLocalError(`مدة اشتراك ${levelName(r.level)} يجب أن تكون بين 1 و730 يومًا.`);
        return;
      }
      if (grace === null || Number.isNaN(grace) || grace < 0 || grace > 90) {
        setLocalError(`فترة سماح ${levelName(r.level)} يجب أن تكون بين 0 و90 يومًا (0 تعني لا سماح).`);
        return;
      }
      payload.push({ level: r.level, feeSdg, usd, durationDays: days, graceDays: grace });
    }
    setLocalError(null);
    saveMut.mutate(payload);
  };
  const saveButton = (
    <button type="button" onClick={save} disabled={saveMut.isPending}
      className="inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--board)] px-8 py-4 text-lg font-black text-white shadow-[0_5px_0_rgba(0,0,0,.28)] transition hover:brightness-110 active:translate-y-[3px] active:shadow-[0_1px_0_rgba(0,0,0,.28)] disabled:opacity-60 sm:w-auto">
      <Check size={22} strokeWidth={3} />
      {saveMut.isPending ? "جارٍ حفظ الأسعار…" : "حفظ كل الأسعار"}
    </button>
  );
  return (
    <section className={`${cardCls} mt-4`}>
      <h2 className="flex items-center gap-2 text-xl font-black">
        <Wallet size={23} className="text-[var(--good)]" /> الأسعار والرسوم
      </h2>
      <p className="mt-1.5 leading-relaxed text-[var(--dim)]">
        اكتب <b className="text-[var(--text)]">السعر الأصلي</b> لكل دورة بالجنيه السوداني وبالدولار ومدة صلاحيتها بالأيام وفترة السماح، ثم اضغط زر الحفظ الكبير مرة واحدة.
        نسب العروض (الترحيبي والخصم الدائم) وسعر الاشتراك الكامل والدورات المشمولة تُضبط من صفحة <b className="text-[var(--text)]">«العروض والاشتراكات»</b>، والخصومات لا تغيّر هذه الأسعار الأصلية.
        الحقل الفارغ يعني أن الرسوم لم تُعلن بعد وستظهر للطلاب «تُعلن قريبًا». الأرقام العربية (٥٠٠٠) مقبولة أيضًا.
        <b className="text-[var(--text)]"> العدّ يبدأ يوم اعتماد الدفع وتفعيل الطالب، ويوم التفعيل هو اليوم الأول</b> —
        مثال: تفعيل 27 ديسمبر لمدة 25 يومًا ينتهي 20 يناير (بتوقيت السودان). غيّر مدة أي مستوى إلى 20 أو 25 أو 30 أو 40 متى شئت دون كود.
      </p>
      <div className="mt-4">{saveButton}</div>
      {savedAt && (
        <p className={successCls} role="status">
          <Check size={20} className="shrink-0 text-[var(--good)]" strokeWidth={3} />
          حُفظت الأسعار بنجاح الساعة {savedAt} — وتظهر الآن للطلاب في صفحة الرسوم.
        </p>
      )}
      {localError && <p className={warnCls} role="alert">⚠️ {localError}</p>}
      <ErrorNote error={saveMut.error} />

      <div className="mt-5 grid gap-3">
        {rows.map((r) => {
          const lv = LEVELS.find((l) => l.id === r.level) ?? LEVELS[0]!;
          return (
            <div key={r.level} className="rounded-[20px] border-2 border-[var(--border)] bg-[var(--bg)] p-4">
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-[0_3px_0_rgba(0,0,0,.22)]" style={{ background: lv.color }}>
                  {lv.id === "KIDS" ? <Sparkles size={22} /> : lv.id === "MED" ? <Heart size={22} /> : <span className="en font-black">{lv.code}</span>}
                </span>
                <p className="text-lg font-black">{levelName(r.level)}</p>
                <p className="ms-auto text-sm font-bold text-[var(--dim)]">
                  {r.sdg ? `${Number(r.sdg).toLocaleString("ar-SD")} جنيه` : "بلا سعر جنيه بعد"}
                  {r.usd ? ` · $${Number(r.usd).toLocaleString("en-US")}` : ""}
                </p>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label>
                  <span className={labelCls}>السعر بالجنيه السوداني (SDG)</span>
                  <input value={r.sdg} inputMode="numeric" dir="ltr" placeholder="مثال: 50000"
                    aria-label={`سعر ${levelName(r.level)} بالجنيه السوداني`}
                    onChange={(e) => setRow(r.level, { sdg: cleanAmountInput(e.target.value) })}
                    className={`${inputCls} text-start text-lg`} />
                </label>
                <label>
                  <span className={labelCls}>السعر بالدولار (USD)</span>
                  <input value={r.usd} inputMode="numeric" dir="ltr" placeholder="مثال: 25"
                    aria-label={`سعر ${levelName(r.level)} بالدولار`}
                    onChange={(e) => setRow(r.level, { usd: cleanAmountInput(e.target.value) })}
                    className={`${inputCls} text-start text-lg`} />
                </label>
                <label>
                  <span className={labelCls}>مدة الاشتراك (يوم)</span>
                  <input value={r.days} inputMode="numeric" dir="ltr" placeholder="25"
                    aria-label={`مدة اشتراك ${levelName(r.level)} بالأيام`}
                    onChange={(e) => setRow(r.level, { days: cleanAmountInput(e.target.value) })}
                    className={`${inputCls} text-start text-lg`} />
                </label>
                <label>
                  <span className={labelCls}>فترة السماح بعد الانتهاء (يوم)</span>
                  <input value={r.grace} inputMode="numeric" dir="ltr" placeholder="0"
                    aria-label={`فترة سماح ${levelName(r.level)} بالأيام`}
                    onChange={(e) => setRow(r.level, { grace: cleanAmountInput(e.target.value) })}
                    className={`${inputCls} text-start text-lg`} />
                </label>
              </div>
            </div>
          );
        })}
      </div>

      {/* زر حفظ ثابت أسفل الشاشة فوق شريط التنقل */}
      <div className="sticky bottom-[76px] z-20 mt-5 rounded-[20px] border-2 border-[var(--border)] bg-[var(--surface)]/97 p-3 shadow-[0_8px_28px_rgba(15,23,42,.16)] backdrop-blur lg:bottom-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            {savedAt
              ? <p className="font-black text-[var(--good)]">✅ حُفظت الأسعار الساعة {savedAt}</p>
              : <p className="font-bold text-[var(--dim)]">بعد كتابة الأسعار اضغط الحفظ مرة واحدة.</p>}
          </div>
          {saveButton}
        </div>
      </div>
      <p className="mt-4 text-sm leading-relaxed text-[var(--dim)]">
        إعدادات إضافية (رسوم إعادة المستوى، درجة النجاح، بيانات بنكك لكل مستوى) في قسم «كل أقسام الإدارة ← رسوم المستويات وبنكك»،
        وأسعار عملات ودول أخرى وخصومات في «الأسعار والخصومات».
      </p>
    </section>
  );
}

/* ================= خدمات التصحيح الذكي ================= */
export function AiServicesAdmin() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["ai-services"], queryFn: () => api.adminAiServices({}) });
  const [limit, setLimit] = useState("");
  const [mode, setMode] = useState<"auto" | "rules_only" | null>(null);
  const [saved, setSaved] = useState(false);
  const saveMut = useMutation({
    mutationFn: () => api.adminSaveAiSettings({
      dailyLimit: Number(limit || q.data?.dailyLimit || 30), mode: mode ?? (q.data?.mode as "auto" | "rules_only" | undefined) ?? "auto",
    }),
    onSuccess: () => { setSaved(true); void qc.invalidateQueries(); },
  });
  if (q.isPending) return <p className="mt-6 font-bold text-[var(--dim)]">جارٍ تحميل حالة خدمات التصحيح…</p>;
  if (!q.data) return (
    <div className={`${cardCls} mt-4 text-center`}>
      <p className="font-black">تعذّر تحميل حالة الخدمات.</p>
      <p className="mt-1 text-[var(--dim)]">{q.error instanceof Error ? q.error.message : ""}</p>
      <button type="button" onClick={() => void q.refetch()} className={`${btnPrimary} mt-4`}>حاول مرة أخرى</button>
    </div>
  );
  const d = q.data;
  const stats: [string, string][] = [
    [`${d.totalRequests}`, "طلب تصحيح ناجح إجمالًا"],
    [`${d.todayRequests}`, "طلب اليوم"],
    [`${d.aiRequests}`, "بالذكاء الاصطناعي"],
    [`${d.rulesRequests}`, "بمحرك قواعد المنصة"],
    [`${d.fallbackCount}`, "مرة تعذّر الذكاء الاصطناعي فعمل المحرك الاحتياطي"],
    [`${d.dailyLimit}`, "الحد اليومي لكل طالب"],
  ];
  return (
    <section className={`${cardCls} mt-4`}>
      <h2 className="flex items-center gap-2 text-xl font-black">
        <Sparkles size={23} className="text-[var(--good)]" /> خدمات التصحيح الذكي
        <span className="en text-sm text-[var(--dim)]">AI Services Management</span>
      </h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {[
          ["خدمة تصحيح الكتابة", d.writingStatusAr],
          ["خدمة تقييم المحادثة", d.speakingStatusAr],
          ["خدمة تحليل الصوت والنطق", d.audioStatusAr],
          ["مزود الخدمة وحالة الاتصال", d.providerAr],
        ].map(([title, body]) => (
          <div key={title} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
            <p className="flex items-center gap-2 font-black"><Check size={18} className="text-[var(--good)]" /> {title}</p>
            <p className="mt-1 leading-relaxed text-[var(--dim)]">{body}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 rounded-2xl bg-[var(--amber-soft)] p-4 leading-relaxed">
        <b>لماذا كان التصحيح يتعطل على الرابط العام؟</b> خدمة الذكاء الاصطناعي الداخلية مرتبطة ببيئة مالك المنصة ولا تعمل في النسخة المنشورة للعامة.
        الحل المطبق: كل تصحيح يمر بخادم المنصة بعد التحقق من اشتراك الطالب؛ يحاول الذكاء الاصطناعي عند توفره،
        وعند تعذره يعمل محرك قواعد المنصة (قواعد وإملاء وبنية وترابط ومفردات) فورًا لكل طالب مفعّل — دون مفاتيح API ودون تكلفة خارجية.
        يُذكر الوضع المستخدم في نتيجة الطالب بصدق، وتُحفظ إجابته دائمًا.
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {stats.map(([v, l]) => (
          <div key={l} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4 text-center">
            <p className="text-2xl font-black text-[var(--good)]">{v}</p>
            <p className="text-sm font-bold text-[var(--dim)]">{l}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 font-bold text-[var(--dim)]">
        حسب النوع: {d.byKind.map((k) => `${k.kind === "writing" ? "كتابة" : "محادثة"} ${k.count}`).join(" · ")}
      </p>

      <form noValidate className="mt-5 grid gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4 sm:grid-cols-3"
        onSubmit={(e) => { e.preventDefault(); setSaved(false); saveMut.mutate(); }}>
        <label>
          <span className={labelCls}>حد الطلبات اليومي لكل طالب</span>
          <input {...FIELDS.adminSaveAiSettings.dailyLimit} value={limit} inputMode="numeric" dir="ltr" placeholder={String(d.dailyLimit)}
            aria-label="حد طلبات التصحيح اليومي لكل طالب"
            onChange={(e) => setLimit(cleanAmountInput(e.target.value))} className={`${inputCls} text-start`} />
        </label>
        <label>
          <span className={labelCls}>وضع الخدمة</span>
          <select value={mode ?? (d.mode as "auto" | "rules_only")} onChange={(e) => setMode(e.target.value as "auto" | "rules_only")} className={inputCls}
            aria-label="وضع خدمة التصحيح">
            <option value="auto">تلقائي: ذكاء اصطناعي عند توفره + محرك قواعد احتياطي</option>
            <option value="rules_only">محرك قواعد المنصة فقط</option>
          </select>
        </label>
        <div className="flex items-end">
          <button type="submit" disabled={saveMut.isPending} className={`${btnPrimary} w-full`}>
            {saveMut.isPending ? "جارٍ الحفظ…" : "حفظ إعدادات الخدمة"}
          </button>
        </div>
        {saved && <p className="font-black text-[var(--good)] sm:col-span-3">حُفظت إعدادات خدمة التصحيح.</p>}
        <ErrorNote error={saveMut.error} />
      </form>

      <h3 className="mt-6 font-black">سجل الأخطاء والتحويل للاحتياطي</h3>
      {d.recentErrors.length === 0
        ? <p className="mt-1 text-[var(--dim)]">لا أخطاء مسجلة حتى الآن.</p>
        : (
          <div className="mt-2 grid gap-2">
            {d.recentErrors.map((e, i) => (
              <p key={i} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5 text-sm leading-relaxed">
                <b>{e.kind === "writing" ? "كتابة" : "محادثة"} · {e.level} · {fmtDate(e.createdAt)}</b>
                {" — "}{e.status === "fallback" ? "تعذّر الذكاء الاصطناعي فعمل محرك القواعد" : e.status}
                {e.error ? `: ${e.error}` : ""}
              </p>
            ))}
          </div>
        )}
      <h3 className="mt-6 font-black">أحدث الطلبات</h3>
      {d.recent.length === 0
        ? <p className="mt-1 text-[var(--dim)]">لا طلبات تصحيح بعد.</p>
        : (
          <div className="mt-2 grid gap-2">
            {d.recent.map((r, i) => (
              <p key={i} className="flex flex-wrap gap-2 rounded-2xl border border-[var(--border)] p-3 font-bold">
                <span>{r.userName}</span>
                <span className="text-[var(--dim)]">{r.kind === "writing" ? "كتابة" : "محادثة"} · {r.level} · {r.mode === "ai" ? "ذكاء اصطناعي" : "محرك قواعد"} · {fmtDate(r.createdAt)}</span>
              </p>
            ))}
          </div>
        )}
    </section>
  );
}

/* ================= إدارة العروض الدائمة ================= */
export function OffersAdmin(props: PlatformProps) {
  const { platform } = props;
  const qc = useQueryClient();
  const o = platform.offers;
  const [form, setForm] = useState<{
    enabled: boolean; welcomePercent: string; welcomeDays: string; postPercent: string;
    welcomeValidityDays: string;
    stackingAllowed: boolean; eligibleLevels: string[]; fullPriceSdg: string; fullPriceUsd: string;
  } | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [confirmUser, setConfirmUser] = useState<string>("");
  const current = form ?? {
    enabled: o?.enabled ?? true,
    welcomePercent: String(o?.welcomePercent ?? 50),
    welcomeDays: String(o?.welcomeDays ?? 25),
    welcomeValidityDays: String(o?.welcomeValidityDays ?? 0),
    postPercent: String(o?.postPercent ?? 35),
    stackingAllowed: o?.stackingAllowed ?? false,
    eligibleLevels: o?.eligibleLevels ?? LEVELS.filter((l) => l.id !== "PREA1").map((l) => l.id),
    fullPriceSdg: o?.fullPriceSdg?.toString() ?? "",
    fullPriceUsd: o?.fullPriceUsd?.toString() ?? "",
  };
  const set = (patch: Partial<typeof current>) => {
    setForm({ ...current, ...patch });
    setSavedAt(null);
  };
  const saveMut = useMutation({
    mutationFn: (payload: {
      enabled: boolean; welcomePercent: number; welcomeDays: number; postPercent: number;
      welcomeValidityDays: number;
      stackingAllowed: boolean; eligibleLevels: PurchasableLevelId[];
      fullPriceSdg: number | null; fullPriceUsd: number | null;
    }) => api.adminSaveOfferSettings(payload),
    onSuccess: () => {
      void qc.invalidateQueries();
      setSavedAt(new Date().toLocaleTimeString("ar-SD", { hour: "numeric", minute: "2-digit" }));
      setLocalError(null);
    },
  });
  const eligibilityMut = usePlatformMutation((a: { userId: string; state: "eligible" | "post" | "blocked" }) =>
    api.adminSetOfferEligibility(a));
  const save = () => {
    const welcomePercent = parseAmount(current.welcomePercent);
    const welcomeDays = parseAmount(current.welcomeDays);
    const welcomeValidityDays = parseAmount(current.welcomeValidityDays) ?? 0;
    const postPercent = parseAmount(current.postPercent);
    const fullPriceSdg = parseAmount(current.fullPriceSdg);
    const fullPriceUsd = parseAmount(current.fullPriceUsd);
    if (welcomePercent === null || Number.isNaN(welcomePercent) || welcomePercent < 0 || welcomePercent > 95) {
      setLocalError("نسبة خصم العرض الترحيبي يجب أن تكون بين 0 و95%."); return;
    }
    if (welcomeDays === null || Number.isNaN(welcomeDays) || welcomeDays < 1 || welcomeDays > 730) {
      setLocalError("مدة العرض الترحيبي يجب أن تكون بين 1 و730 يومًا."); return;
    }
    if (Number.isNaN(welcomeValidityDays) || welcomeValidityDays < 0 || welcomeValidityDays > 3650) {
      setLocalError("صلاحية الاستفادة من العرض بين 0 (بلا تاريخ انتهاء) و3650 يومًا."); return;
    }
    if (postPercent === null || Number.isNaN(postPercent) || postPercent < 0 || postPercent > 95) {
      setLocalError("نسبة الخصم الدائم بعد العرض يجب أن تكون بين 0 و95%."); return;
    }
    if (Number.isNaN(fullPriceSdg) || Number.isNaN(fullPriceUsd)) {
      setLocalError("سعر الاشتراك الكامل يجب أن يكون أرقامًا فقط، أو فارغًا ليرجع إلى الافتراضي 40,000 جنيه."); return;
    }
    setLocalError(null);
    saveMut.mutate({
      enabled: current.enabled, welcomePercent, welcomeDays, postPercent,
      welcomeValidityDays,
      stackingAllowed: current.stackingAllowed,
      eligibleLevels: current.eligibleLevels.filter((x) => x !== "PREA1") as PurchasableLevelId[],
      fullPriceSdg, fullPriceUsd,
    });
  };
  const exampleBase = current.fullPriceSdg ? Number(current.fullPriceSdg) : 40000;
  const wPct = Number(current.welcomePercent) || 0;
  const pPct = Number(current.postPercent) || 0;
  const toggleRow = (
    label: string, hint: string, checked: boolean, onChange: (v: boolean) => void,
  ) => (
    <label className="flex cursor-pointer items-start gap-3 rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] p-4">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)}
        className="mt-1 h-6 w-6 shrink-0 accent-[#15803d]" />
      <span>
        <span className="block font-black">{label}</span>
        <span className="mt-0.5 block text-sm leading-relaxed text-[var(--dim)]">{hint}</span>
      </span>
    </label>
  );
  return (
    <section className={`${cardCls} mt-4`}>
      <h2 className="flex items-center gap-2 text-xl font-black">
        <Ticket size={23} className="text-[var(--good)]" /> العروض والاشتراكات الدائمة
      </h2>
      <p className="mt-1.5 leading-relaxed text-[var(--dim)]">
        كل طالب جديد مرة واحدة: خصم على اشتراكه الأول ووصول شامل لكل الدورات والمستويات والأقسام والمميزات طوال مدة العرض،
        وبعد انتهائه خصم دائم على شراء الدورات الفردية ولكل دورة مدتها المستقلة.
        العرض بلا تاريخ انتهاء للحملة — من يسجل بعد سنة يحصل عليه أيضًا — ويُمنع تكراره لنفس الشخص بالبريد ورقم الهاتف.
        الأسعار الأصلية ومدة كل دورة تضبطهما من «الأسعار والرسوم»، وهنا تضبط نسب العروض ومدتها والدورات المشمولة.
      </p>
      <div className="mt-4 rounded-2xl bg-[var(--amber-soft)] border-2 border-[var(--chalk)] p-4 font-bold leading-relaxed">
        مثال حي بإعداداتك الحالية: اشتراك كامل {exampleBase.toLocaleString("ar-SD")} جنيه ←
        العرض الترحيبي خصم {wPct}% فيدفع الطالب {afterDiscount(exampleBase, wPct).toLocaleString("ar-SD")} جنيه
        لوصول شامل {current.welcomeDays || "—"} يومًا، وبعدها دورة بـ{exampleBase.toLocaleString("ar-SD")} جنيه
        بخصم دائم {pPct}% فيدفع {afterDiscount(exampleBase, pPct).toLocaleString("ar-SD")} جنيه.
      </div>

      <div className="mt-5 grid gap-3">
        {toggleRow("تفعيل نظام العروض",
          "عند التعطيل لا يستطيع طالب جديد شراء العرض الترحيبي ولا يعمل الخصم الدائم، وتبقى الاشتراكات الحالية كما هي.",
          current.enabled, (v) => set({ enabled: v }))}
        {toggleRow("السماح بجمع الخصومات",
          "مغلق افتراضيًا: لا يُجمع كوبون مكافأة إكمال المستوى فوق خصم العرض الترحيبي أو الخصم الدائم. فعّله فقط إن أردت الجمع صراحة.",
          current.stackingAllowed, (v) => set({ stackingAllowed: v }))}
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label>
          <span className={labelCls}>نسبة خصم العرض الترحيبي %</span>
          <input value={current.welcomePercent} inputMode="numeric" dir="ltr" aria-label="نسبة خصم العرض الترحيبي"
            onChange={(e) => set({ welcomePercent: cleanAmountInput(e.target.value) })} className={`${inputCls} text-start text-lg`} />
        </label>
        <label>
          <span className={labelCls}>مدة العرض الترحيبي (يوم وصول شامل)</span>
          <input value={current.welcomeDays} inputMode="numeric" dir="ltr" aria-label="مدة العرض الترحيبي بالأيام"
            onChange={(e) => set({ welcomeDays: cleanAmountInput(e.target.value) })} className={`${inputCls} text-start text-lg`} />
        </label>
        <label>
          <span className={labelCls}>صلاحية الاستفادة من العرض (يوم من التسجيل)</span>
          <input value={current.welcomeValidityDays} inputMode="numeric" dir="ltr" aria-label="صلاحية الاستفادة من العرض الترحيبي بالأيام"
            onChange={(e) => set({ welcomeValidityDays: cleanAmountInput(e.target.value) })} className={`${inputCls} text-start text-lg`} />
          <span className="mt-1 block text-sm font-bold text-[var(--dim)]">
            0 = بلا تاريخ انتهاء (القاعدة الحالية). أي رقم آخر يعني أن أهلية الطالب الجديد
            تنتهي بعد هذا العدد من الأيام من تسجيله، ويظهر تاريخ الانتهاء في بطاقة عرضه.
          </span>
        </label>
        <label>
          <span className={labelCls}>نسبة الخصم الدائم بعد العرض %</span>
          <input value={current.postPercent} inputMode="numeric" dir="ltr" aria-label="نسبة الخصم الدائم بعد العرض"
            onChange={(e) => set({ postPercent: cleanAmountInput(e.target.value) })} className={`${inputCls} text-start text-lg`} />
        </label>
        <label>
          <span className={labelCls}>سعر الاشتراك الكامل الموحّد بالجنيه (SDG)</span>
          <input value={current.fullPriceSdg} inputMode="numeric" dir="ltr" placeholder="فارغ = الافتراضي 40,000"
            aria-label="سعر الاشتراك الكامل بالجنيه السوداني"
            onChange={(e) => set({ fullPriceSdg: cleanAmountInput(e.target.value) })} className={`${inputCls} text-start text-lg`} />
          <span className="mt-1 block text-sm font-bold text-[var(--dim)]">
            هذا سعر موحّد لكل طالب جديد مهما كانت دورة بدايته. إن تركته فارغًا يرجع إلى الافتراضي 40,000 جنيه
            (يدفع الطالب 20,000 بخصم 50%)، وتغييره هنا يغيّر سعر العرض الترحيبي لجميع الطلاب الجدد.
          </span>
        </label>
        <label>
          <span className={labelCls}>سعر الاشتراك الكامل بالدولار (USD) — اختياري</span>
          <input value={current.fullPriceUsd} inputMode="numeric" dir="ltr" placeholder="فارغ = لا سعر دولاري للعرض بعد"
            aria-label="سعر الاشتراك الكامل بالدولار"
            onChange={(e) => set({ fullPriceUsd: cleanAmountInput(e.target.value) })} className={`${inputCls} text-start text-lg`} />
        </label>
      </div>

      <fieldset className="mt-5 rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] p-4">
        <legend className="px-1 font-black">الدورات المشمولة بالخصم الدائم بعد العرض</legend>
        <p className="text-sm font-bold text-[var(--dim)]">الوصول الشامل في العرض الترحيبي يشمل كل شيء دائمًا؛ هذا الاختيار للخصم الدائم فقط.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {LEVELS.filter((lv) => lv.id !== "PREA1").map((lv) => {
            const on = current.eligibleLevels.includes(lv.id);
            return (
              <button key={lv.id} type="button" aria-pressed={on}
                onClick={() => set({
                  eligibleLevels: on
                    ? current.eligibleLevels.filter((x) => x !== lv.id)
                    : [...current.eligibleLevels, lv.id],
                })}
                className={`min-h-11 rounded-full border-2 px-4 py-2 font-black transition active:translate-y-[2px] ${
                  on ? "border-[var(--good)] bg-[var(--good-soft)]" : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}>
                {on ? "✓ " : ""}{levelName(lv.id)}
              </button>
            );
          })}
        </div>
      </fieldset>

      {savedAt && (
        <p className={successCls} role="status">
          <Check size={20} className="shrink-0 text-[var(--good)]" strokeWidth={3} />
          حُفظت إعدادات العروض بنجاح الساعة {savedAt} — وتعمل الآن في التسجيل وصفحة الرسوم وحسابات الطلاب.
        </p>
      )}
      {localError && <p className={warnCls} role="alert">⚠️ {localError}</p>}
      <ErrorNote error={saveMut.error} />
      <button type="button" onClick={save} disabled={saveMut.isPending}
        className="mt-5 inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--board)] px-8 py-4 text-lg font-black text-white shadow-[0_5px_0_rgba(0,0,0,.28)] transition hover:brightness-110 active:translate-y-[3px] active:shadow-[0_1px_0_rgba(0,0,0,.28)] disabled:opacity-60 sm:w-auto">
        <Check size={22} strokeWidth={3} />
        {saveMut.isPending ? "جارٍ حفظ إعدادات العروض…" : "حفظ إعدادات العروض"}
      </button>

      <h3 className="mt-8 text-lg font-black">حالة عروض الطلاب وقرارات استثنائية</h3>
      <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
        الأهلية تلقائية لكل طالب جديد. استخدم القرارات الاستثنائية فقط لحالات خاصة
        (هاتف مشترك بين أخوين، طالب قديم تريد منحه العرض، أو حظر إساءة استخدام).
      </p>
      {platform.students.filter((u) => u.role !== "teacher").length === 0 && (
        <p className="mt-3 text-[var(--dim)]">لا طلاب مسجلين بعد.</p>
      )}
      <div className="mt-3 grid gap-2.5">
        {platform.students.filter((u) => u.role !== "teacher").map((u) => (
          <div key={u.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
            <div className="min-w-48 flex-1">
              <p className="font-black">{u.name}
                <span className="ms-2 rounded-full bg-[var(--amber-soft)] px-2.5 py-0.5 text-xs font-black">
                  {offerStateAr[u.offerState] ?? u.offerState}
                </span>
              </p>
              <p className="text-sm text-[var(--dim)]">
                <span className="en" dir="ltr">{u.email}</span>{u.phone ? ` · ${u.phone}` : " · بلا هاتف"} · {levelName(u.level)}
              </p>
            </div>
            {confirmUser === u.id ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-black">تأكيد القرار؟</span>
                {([["eligible", "منح الترحيبي"], ["post", "تفعيل الخصم الدائم"], ["blocked", "حظر العروض"]] as const).map(([state, label]) => (
                  <button key={state} type="button" disabled={eligibilityMut.isPending}
                    onClick={() => eligibilityMut.mutate({ userId: u.id, state }, { onSuccess: () => setConfirmUser("") })}
                    className="min-h-11 rounded-2xl border-2 border-[var(--good)] bg-[var(--good-soft)] px-4 py-2 text-sm font-black transition active:translate-y-[2px] disabled:opacity-60">
                    {label}
                  </button>
                ))}
                <button type="button" onClick={() => setConfirmUser("")} className={btnGhost}>إلغاء</button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmUser(u.id)} className={btnGhost}>
                قرار استثنائي
              </button>
            )}
          </div>
        ))}
      </div>
      <ErrorNote error={eligibilityMut.error} />
    </section>
  );
}

/* ================= لوحة الإدارة ================= */
export function AdminPage(props: PlatformProps) {
  const { platform } = props;
  const [tab, setTab] = useState<"pricesSimple" | "authJourney" | "offers" | "referrals" | "overview" | "payments" | "users" | "fees" | "methods" | "prices" | "terms" | "communication" | "whatsapp" | "supportAdmin" | "wizard" | "reports" | "policy" | "homeworkQueue" | "lessons" | "enrollments" | "ai" | "security" | "certificates">("pricesSimple");
  const [receivedDraft, setReceivedDraft] = useState<Record<string, string>>({});
  const [feeLevel, setFeeLevel] = useState<LevelId>("A1");
  const cfg = platform.configs.find((c) => c.level === feeLevel);
  const [feeForm, setFeeForm] = useState<Record<string, string>>({});
  const [broadcast, setBroadcast] = useState({ title: "", body: "" });
  const [adminFormError, setAdminFormError] = useState<string | null>(null);
  const [termForm, setTermForm] = useState({
    field: "medical", subfield: "", term: "", ar: "", ipa: "", definition: "",
    explanation: "", example: "", exampleAr: "", context: "", related: "", level: "B1",
  });

  const reviewMut = usePlatformMutation((a: { paymentId: string; decision: "approved" | "rejected" | "under_review" | "failed" | "refunded" }) =>
    api.adminReviewPayment({
      ...a, token: props.token, note: "", durationDays: null,
      receivedAmount: a.decision === "approved" && receivedDraft[a.paymentId]
        ? parseAmount(receivedDraft[a.paymentId] ?? "") : null,
    }));
  const subMut = usePlatformMutation((a: { subscriptionId: string; action: "extend30" | "expireNow" | "suspend" | "reactivate" | "complete" }) =>
    api.adminSetSubscription(a));
  const userMut = usePlatformMutation((a: { userId: string; role?: "student" | "teacher"; status?: "active" | "suspended" }) =>
    api.adminSetUser(a));
  const configMut = usePlatformMutation(() => api.adminUpdateConfig({
    level: toPurchasable(feeLevel),
    feeSdg: feeForm.fee ? Number(feeForm.fee) : (feeForm.fee === "" ? null : cfg?.feeSdg ?? null),
    repeatFeeSdg: feeForm.repeatFee ? Number(feeForm.repeatFee) : (feeForm.repeatFee === "" ? null : cfg?.repeatFeeSdg ?? null),
    durationDays: Number(feeForm.durationDays || cfg?.durationDays || 30),
    graceDays: Number(feeForm.graceDays ?? cfg?.graceDays ?? 0),
    passMark: Number(feeForm.passMark || cfg?.passMark || 70),
    startDate: feeForm.startDate ?? cfg?.startDate ?? "",
    endDate: feeForm.endDate ?? cfg?.endDate ?? "",
    bankakName: feeForm.bankakName ?? cfg?.bankakName ?? "",
    bankakAccount: feeForm.bankakAccount ?? cfg?.bankakAccount ?? "",
    whatsapp: feeForm.whatsapp ?? cfg?.whatsapp ?? "",
  }));
  const broadcastMut = usePlatformMutation(() => api.adminBroadcast({ ...broadcast, userId: "" }));
  const termMut = usePlatformMutation(() => api.adminAddTerm(termForm));
  const certMut = usePlatformMutation((a: { userId: string; level: LevelId }) =>
    api.adminIssueCertificate({ ...a, level: toPurchasable(a.level), token: props.token }));

  if (!platform.isOwner && !platform.me?.staffRole) {
    return (
      <div className="pt-5">
        <div className={`${cardCls} mx-auto max-w-xl text-center`}>
          <Lock size={38} className="mx-auto text-[var(--coral)]" />
          <h1 className="mt-3 text-xl font-black">لوحة الإدارة لمالك المنصة والموظفين المخولين فقط</h1>
          <p className="mt-1 text-[var(--dim)]">إدارة الطلاب والمعلمين والرسوم ومراجعة إيصالات بنكك والاشتراكات والتقارير محفوظة لمالك «باشمهندس التعليمية» ومن يمنحهم دورًا إداريًا محدد الصلاحيات، وتُفرض على الخادم.</p>
        </div>
      </div>
    );
  }
  if (!platform.isOwner) {
    // موظف بدور محدد: يرى نطاق صلاحياته فقط (مراقبة الأمان وما يتبع دوره)
    return (
      <div className="pt-5">
        <h1 className="flex items-center gap-2.5 text-3xl font-black">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--board)] text-white shadow-[0_4px_0_rgba(0,0,0,.25)]"><LayoutDashboard size={25} /></span>
          لوحة الإدارة
        </h1>
        <p className="mt-2 text-[var(--dim)]">
          تعمل بدور إداري محدد الصلاحيات؛ الأقسام الظاهرة لك هي نطاق عملك فقط،
          وكل عملية مسجلة. بقية إدارة المنصة لمالكها.
        </p>
        <SecurityAdmin token={props.token} platform={platform} />
        {platform.me?.permissions?.includes("support.view") && (
          <div className="mt-6"><SupportAdmin token={props.token} /></div>
        )}
        {platform.me?.permissions?.includes("academic.view") && (
          <div className="mt-6"><AdminCertificatesPage token={props.token} /></div>
        )}
      </div>
    );
  }

  const revenue = platform.payments.filter((p) => p.status === "approved")
    .reduce((s, p) => s + (p.amountSdg ?? 0), 0);
  const pending = platform.payments.filter((p) => ["pending", "submitted", "under_review"].includes(p.status));

  const quickActions: { id: typeof tab; label: string; hint: string; icon: ReactNode; badge?: number }[] = [
    { id: "pricesSimple", label: "الأسعار والرسوم", hint: "سعر كل دورة بالجنيه والدولار ومدتها", icon: <Wallet size={24} /> },
    { id: "authJourney", label: "رحلة التسجيل والاشتراكات", hint: "توثيق البريد OTP · مراحل الطلاب · فواتير · سجل البريد", icon: <ShieldCheck size={24} /> },
    { id: "offers", label: "العروض والاشتراكات", hint: `ترحيبي ${platform.offers?.welcomePercent ?? 50}% وصول شامل ثم خصم دائم ${platform.offers?.postPercent ?? 35}%`, icon: <Ticket size={24} /> },
    { id: "payments", label: "المدفوعات والاشتراكات", hint: "مراجعة الإيصالات والتفعيل", icon: <CreditCard size={24} />, badge: pending.length },
    { id: "referrals", label: "إدارة الإحالات والمكافآت", hint: `Referral Management · خصم الإنجليزية العميقة ${platform.deep?.discountPercent ?? 69}% وإعدادات البرنامج`, icon: <Users size={24} /> },
    { id: "methods", label: "وسائل الدفع", hint: "بنكك وفوري وأوكاش وساهل ومصرف المزارع وأمين بلس", icon: <Settings size={24} /> },
    { id: "users", label: "الطلاب والمعلمون", hint: "اعتماد وإيقاف وشهادات", icon: <Users size={24} /> },
    { id: "certificates", label: "إدارة الشهادات", hint: "Certificate Management · قالب ومتطلبات وسجل وإلغاء وإعادة إصدار", icon: <Award size={24} /> },
    { id: "communication", label: "الإشعارات الذكية", hint: "SMART NOTIFICATIONS · حملات وقوالب وسجل وقنوات", icon: <Bell size={24} /> },
    { id: "whatsapp", label: "إدارة مساعد باشمهندس الذكي", hint: "قناة باشمهندس الرسمية · محادثات وقاعدة معرفة", icon: <Bot size={24} /> },
    { id: "supportAdmin", label: "التواصل والدعم", hint: "طلبات الدعم والشكاوى · البريد الرسمي · موافقات واتساب · الإقرار", icon: <LifeBuoy size={24} /> },
    { id: "ai", label: "خدمات التصحيح الذكي", hint: "حالة الكتابة والمحادثة والحدود والسجل", icon: <Sparkles size={24} /> },
    { id: "security", label: "مراقبة الأمان والخصوصية", hint: "SECURITY MONITOR · أدوار الموظفين · استرداد المبلغ الزائد · السياسات · النسخ الاحتياطي", icon: <ShieldCheck size={24} /> },
  ];
  return (
    <div className="pt-5">
      <h1 className="flex items-center gap-2.5 text-3xl font-black">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--board)] text-white shadow-[0_4px_0_rgba(0,0,0,.25)]"><LayoutDashboard size={25} /></span>
        لوحة الإدارة
      </h1>
      <p className="mt-2 text-[var(--dim)]">أهم أعمالك اليومية في أزرار كبيرة أسفله، وبقية الأقسام داخل «كل أقسام الإدارة».</p>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          [`${platform.students.length}`, "مستخدم مسجل"],
          [`${pending.length}`, "دفع بانتظار المراجعة"],
          [`${platform.subscriptions.filter((s) => s.effectiveStatus === "active" || s.effectiveStatus === "grace").length}`, "اشتراك مفعّل"],
          [`${revenue.toLocaleString("ar-SD")}`, "إيرادات معتمدة (جنيه)"],
        ].map(([v, l]) => (
          <div key={l} className="rounded-[20px] border-2 border-[var(--border)] bg-[var(--surface)] p-4 text-center shadow-[0_2px_10px_rgba(15,23,42,.05)]">
            <p className="text-2xl font-black text-[var(--good)]">{v}</p><p className="text-sm font-bold text-[var(--dim)]">{l}</p>
          </div>
        ))}
      </div>

      <nav className="mt-5 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2" aria-label="أهم أقسام الإدارة">
        {quickActions.map((a) => (
          <button key={a.id} type="button" onClick={() => setTab(a.id)} aria-current={tab === a.id ? "page" : undefined}
            className={`relative flex min-h-[84px] items-center gap-3.5 rounded-[22px] border-2 p-4 text-start transition active:translate-y-[3px] ${
              tab === a.id
                ? "border-[var(--board)] bg-[var(--board)] text-white shadow-[0_5px_0_rgba(0,0,0,.28)]"
                : "border-[var(--border)] bg-[var(--surface)] shadow-[0_4px_0_var(--border)] hover:border-[var(--good)]"}`}>
            <span className={`flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl p-3 ${tab === a.id ? "bg-white/20 text-white" : "bg-[var(--good-soft)] text-[var(--good)]"}`}>{a.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-black leading-snug">{a.label}</span>
              <span className={`block text-sm font-bold ${tab === a.id ? "text-white/85" : "text-[var(--dim)]"}`}>{a.hint}</span>
            </span>
            {a.badge ? (
              <span className="absolute -top-2 -end-2 flex h-8 min-w-8 items-center justify-center rounded-full bg-[var(--coral)] px-2 font-black text-white shadow">{a.badge}</span>
            ) : null}
          </button>
        ))}
      </nav>

      <details className="group mt-4 rounded-[22px] border-2 border-[var(--border)] bg-[var(--surface)] shadow-[0_3px_0_var(--border)]">
        <summary className="flex min-h-[60px] cursor-pointer list-none items-center gap-2.5 px-5 py-3 text-lg font-black [&::-webkit-details-marker]:hidden">
          <LayoutDashboard size={21} className="text-[var(--good)]" /> كل أقسام الإدارة
          <span className="text-sm font-bold text-[var(--dim)]">سياسات · واجبات · دروس · إشعارات · تقارير…</span>
          <ChevronDown size={21} className="ms-auto shrink-0 transition-transform group-open:rotate-180" />
        </summary>
      <nav className="grid gap-3 px-4 pb-4 sm:grid-cols-2 xl:grid-cols-5" aria-label="أقسام لوحة الإدارة">
        {([
          ["نظرة عامة", [["overview", "الإحصائيات والأتمتة"], ["wizard", "معالج الإعداد الأولي"]]],
          ["الإدارة الأكاديمية", [["policy", "السياسات الأكاديمية والواجب والامتحان"], ["homeworkQueue", "واجبات تحتاج مراجعة"], ["lessons", "التحكم في الدروس"], ["enrollments", "التسجيلات والامتحانات والاستثناءات"], ["users", "الطلاب والمعلمون والشهادات"], ["certificates", "إدارة الشهادات Certificate Management"], ["terms", "المصطلحات المهنية"]]],
          ["الإدارة المالية", [["authJourney", "رحلة التسجيل والاشتراكات وتوثيق البريد"], ["pricesSimple", "الأسعار والرسوم (مبسطة)"], ["offers", "العروض الدائمة والترحيبي"], ["referrals", "إدارة الإحالات والمكافآت Referral Management"], ["payments", "المدفوعات والاشتراكات"], ["fees", "إعدادات رسوم متقدمة وبنكك"], ["methods", "وسائل الدفع العالمية"], ["prices", "عملات أخرى والخصومات"]]],
          ["التواصل والخدمات", [["communication", "الإشعارات الذكية SMART NOTIFICATIONS"], ["whatsapp", "إدارة مساعد باشمهندس الذكي وقناة واتساب"], ["supportAdmin", "التواصل والدعم: الشكاوى والبريد الرسمي"], ["ai", "خدمات التصحيح الذكي AI Services"]]],
          ["التقارير", [["reports", "تقارير وسجل العمليات"]]],
        ] as [string, [typeof tab, string][]][]).map(([group, items]) => (
          <div key={group} className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-sm">
            <p className="px-2 pb-2 text-xs font-black text-[var(--dim)]">{group}</p>
            <div className="grid gap-1">
              {items.map(([t, label]) => (
                <button key={t} type="button" onClick={() => setTab(t)} aria-current={tab === t ? "page" : undefined}
                  className={`min-h-12 rounded-2xl border-2 px-4 py-2.5 text-start font-black transition active:translate-y-[2px] ${tab === t ? "border-[var(--good)] bg-[var(--good-soft)]" : "border-transparent hover:bg-[var(--bg)]"}`}>
                  {label}
                  {t === "payments" && pending.length > 0 && (
                    <span className="ms-2 rounded-full bg-[var(--coral)] px-2 py-0.5 text-xs font-black text-white">{pending.length}</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        ))}
      </nav>
      </details>
      {tab === "authJourney" && <AuthJourneyAdmin {...props} />}
      {tab === "pricesSimple" && <SimplePricesAdmin {...props} />}
      {tab === "offers" && <OffersAdmin {...props} />}
      {tab === "referrals" && <div className="mt-4"><ReferralAdmin {...props} /></div>}
      {tab === "overview" && <OverviewAdmin {...props} />}
      {tab === "policy" && <PolicyAdmin {...props} />}
      {tab === "homeworkQueue" && <HomeworkQueueAdmin {...props} />}
      {tab === "lessons" && <LessonControlAdmin {...props} />}
      {tab === "enrollments" && <EnrollmentAdmin {...props} />}
      {tab === "certificates" && (
        <div className="mt-4"><AdminCertificatesPage token={props.token} /></div>
      )}
      {tab === "methods" && <MethodsAdmin {...props} />}
      {tab === "prices" && <PricesRewardsAdmin {...props} />}
      {tab === "communication" && <SmartNotificationsAdmin {...props} />}
      {tab === "whatsapp" && <WhatsAppAdmin {...props} />}
      {tab === "supportAdmin" && <SupportAdmin token={props.token} />}
      {tab === "wizard" && <WizardAdmin {...props} />}
      {tab === "ai" && <AiServicesAdmin />}
      {tab === "security" && <SecurityAdmin token={props.token} platform={platform} />}

      {tab === "payments" && (
        <div className="mt-4 grid gap-4">
          <section className={cardCls}>
            <h2 className="font-black">مراجعة مدفوعات بنكك والإيصالات</h2>
            {platform.payments.length === 0 && <p className="mt-2 text-[var(--dim)]">لا طلبات دفع بعد. عندما يدفع طالب ويرفع الإيصال سيظهر هنا.</p>}
            <div className="mt-3 grid gap-3">
              {platform.payments.map((p) => (
                <article key={p.id} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="font-black">{p.userName} — {p.purpose === "welcome" ? `العرض الترحيبي (وصول شامل، بداية ${levelName(p.offerBaseLevel || "A1")})` : levelName(p.level)}</p>
                    <span className="rounded-full bg-black/5 dark:bg-white/10 px-3 py-1 text-sm font-black">{payStatusAr[p.status]}</span>
                    <p className="text-sm text-[var(--dim)]">
                      {p.amount ? `${fmtMoney(p.amount, p.currency)} · ` : p.amountSdg ? `${p.amountSdg.toLocaleString("ar-SD")} جنيه · ` : ""}{p.discountAmount ? `خصم ${fmtMoney(p.discountAmount, p.currency)} (${p.discountPercent}%) · ` : ""}{p.methodName ? `${p.methodName} · ` : ""}{p.couponCode ? `كوبون ${p.couponCode} · ` : ""}{fmtDate(p.createdAt)}
                      {p.reference ? ` · رقم العملية ${p.reference}` : ""}{p.orderRef ? ` · طلب ${p.orderRef}` : ""}{p.senderName ? ` · صاحب التحويل ${p.senderName}` : ""}{p.transferredAmount ? ` · حوّل ${fmtMoney(p.transferredAmount, p.currency)}` : ""}{p.transferDate ? ` · ${p.transferDate}` : ""}{p.receiptName ? ` · ${p.receiptName}` : ""}
                    </p>
                    {p.receiptUrl && (
                      <a href={p.receiptUrl} target="_blank" rel="noreferrer" className="font-black text-[var(--good)] underline">عرض صورة الإيصال</a>
                    )}
                  </div>
                  {p.receiptUrl && <img src={p.receiptUrl} alt={`إيصال دفع ${p.userName}`} className="mt-3 max-h-72 rounded-2xl border border-[var(--border)] object-contain" />}
                  {p.receivedAmount !== null && p.receivedAmount !== undefined && (
                    <p className="mt-2 font-black">
                      المستلم فعليًا: {fmtMoney(p.receivedAmount, p.currency)}
                      {p.amount !== null && p.receivedAmount > p.amount
                        ? ` · مبلغ زائد مستحق الاسترداد للطالب: ${fmtMoney(p.receivedAmount - p.amount, p.currency)}`
                        : ""}
                    </p>
                  )}
                  {p.status !== "approved" && p.status !== "refunded" && (
                    <label className="mt-3 block max-w-sm">
                      <span className={labelCls}>المبلغ المستلم فعليًا من التحويل ({p.currency}) — اكتبه كما وصلك قبل الاعتماد</span>
                      <input inputMode="numeric" dir="ltr" value={receivedDraft[p.id] ?? ""}
                        aria-label={`المبلغ المستلم فعليًا من ${p.userName}`}
                        onChange={(e) => setReceivedDraft({
                          ...receivedDraft, [p.id]: cleanAmountInput(e.target.value),
                        })}
                        placeholder={p.amount !== null ? String(p.amount) : ""}
                        className={inputCls} />
                      <span className="mt-1 block text-sm font-bold text-[var(--dim)]">
                        إن حوّل الطالب أكثر من المستحق بالخطأ سجّل المستلم كاملًا هنا؛
                        سيُعلن الطالب بحقه في استرداد الزائد فور الاعتماد.
                      </span>
                    </label>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" disabled={reviewMut.isPending || p.status === "approved" || p.status === "refunded"}
                      onClick={() => reviewMut.mutate({ paymentId: p.id, decision: "approved" })}
                      className="inline-flex min-h-12 items-center gap-1.5 rounded-2xl bg-[var(--good)] px-6 py-2.5 font-black text-white shadow-[0_4px_0_rgba(0,0,0,.25)] transition active:translate-y-[2px] active:shadow-none disabled:opacity-60">
                      <Check size={16} /> {p.purpose === "welcome"
                        ? `اعتماد وتفعيل الوصول الشامل (${platform.offers?.welcomeDays ?? 25} يومًا من اليوم)`
                        : `اعتماد وتفعيل (${platform.configs.find((c) => c.level === p.level)?.durationDays ?? "—"} يومًا من اليوم)`}
                    </button>
                    <button type="button" disabled={reviewMut.isPending}
                      onClick={() => reviewMut.mutate({ paymentId: p.id, decision: "under_review" })} className={btnGhost}>قيد المراجعة</button>
                    <button type="button" disabled={reviewMut.isPending || p.status === "approved" || p.status === "refunded"}
                      onClick={() => reviewMut.mutate({ paymentId: p.id, decision: "failed" })} className={btnGhost}>
                      تعليم كفاشل Failed
                    </button>
                    <button type="button" disabled={reviewMut.isPending || p.status !== "approved"}
                      onClick={() => reviewMut.mutate({ paymentId: p.id, decision: "refunded" })} className={btnGhost}>
                      استرداد Refunded
                    </button>
                    <button type="button" disabled={reviewMut.isPending || p.status === "approved" || p.status === "refunded"}
                      onClick={() => reviewMut.mutate({ paymentId: p.id, decision: "rejected" })}
                      className="inline-flex min-h-12 items-center gap-1.5 rounded-2xl bg-[var(--coral)] px-6 py-2.5 font-black text-white shadow-[0_4px_0_rgba(0,0,0,.25)] transition active:translate-y-[2px] active:shadow-none disabled:opacity-60">
                      <X size={16} /> رفض
                    </button>
                  </div>
                </article>
              ))}
            </div>
            <ErrorNote error={reviewMut.error} />
          </section>

          <section className={cardCls}>
            <h2 className="font-black">الاشتراكات: تمديد، إنهاء، إيقاف، إكمال</h2>
            {platform.subscriptions.length === 0 && <p className="mt-2 text-[var(--dim)]">لا اشتراكات بعد.</p>}
            <div className="mt-3 grid gap-2.5">
              {platform.subscriptions.map((s) => (
                <div key={s.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
                  <p className="font-black">{s.userName} — {levelName(s.level)}</p>
                  <span className="rounded-full bg-black/5 dark:bg-white/10 px-3 py-1 text-sm font-black">{subStatusAr[s.effectiveStatus]}</span>
                  <p className="text-sm text-[var(--dim)]">
                    التفعيل {fmtDate(s.startsAt)} · الانتهاء {fmtDate(s.expiresAt)}
                    {s.durationDays ? ` · المدة ${s.durationDays} يومًا` : ""}
                    {s.effectiveStatus === "active" || s.effectiveStatus === "grace" ? ` · متبقي ${s.remainingDays} يومًا` : ""}
                    {" "}· سماح حتى {fmtDate(s.graceUntil)}
                  </p>
                  <div className="ms-auto flex flex-wrap gap-1.5">
                    {([["extend30", "تمديد 30 يومًا"], ["reactivate", "إعادة تفعيل"], ["expireNow", "إنهاء الآن"], ["suspend", "إيقاف"], ["complete", "مكتمل"]] as const).map(([action, label]) => (
                      <button key={action} type="button" disabled={subMut.isPending}
                        onClick={() => subMut.mutate({ subscriptionId: s.id, action })}
                        className="min-h-11 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-black transition hover:border-[var(--good)] active:translate-y-[2px] disabled:opacity-60">
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <ErrorNote error={subMut.error} />
          </section>
        </div>
      )}

      {tab === "users" && (
        <section className={`${cardCls} mt-4`}>
          <h2 className="flex items-center gap-2 font-black"><Users size={19} /> الطلاب والمعلمون</h2>
          {platform.students.length === 0 && <p className="mt-2 text-[var(--dim)]">لا مستخدمين مسجلين بعد.</p>}
          <div className="mt-3 grid gap-2.5">
            {platform.students.map((u) => {
              const passedFinals = platform.examResults.filter((e) => e.userId === u.id && e.examType === "final" && e.passed);
              return (
                <div key={u.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
                  <div className="min-w-48 flex-1">
                    <p className="font-black">{u.name}
                      <span className="ms-2 rounded-full bg-[var(--board)] px-2.5 py-0.5 text-xs font-black text-[#fdf6df]">
                        {u.role === "teacher" ? "معلم" : u.requestedRole === "teacher" ? "طالب — طلب معلم" : "طالب"}
                      </span>
                      <span className="ms-1.5 rounded-full bg-[var(--amber-soft)] px-2.5 py-0.5 text-xs font-black">
                        {accountStatusAr[u.accountStatus] ?? u.accountStatus}
                      </span>
                      {u.offerState && u.offerState !== "staff" && (
                        <span className="ms-1.5 rounded-full bg-[var(--good-soft)] px-2.5 py-0.5 text-xs font-black">
                          {offerStateAr[u.offerState] ?? u.offerState}
                        </span>
                      )}
                    </p>
                    <p className="text-sm text-[var(--dim)]">
                      <span className="en" dir="ltr">{u.email}</span>{u.phone ? ` · ${u.phone}` : ""} · {levelName(u.level)} · {u.country} · سجل {fmtDate(u.createdAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {u.role !== "teacher"
                      ? <button type="button" onClick={() => userMut.mutate({ userId: u.id, role: "teacher" })} className={btnGhost}>اعتماد كمعلم</button>
                      : <button type="button" onClick={() => userMut.mutate({ userId: u.id, role: "student" })} className={btnGhost}>إرجاع كطالب</button>}
                    {u.status === "active"
                      ? <button type="button" onClick={() => userMut.mutate({ userId: u.id, status: "suspended" })} className={btnGhost}>إيقاف الحساب</button>
                      : <button type="button" onClick={() => userMut.mutate({ userId: u.id, status: "active" })} className={btnGhost}>إعادة تفعيل</button>}
                    {passedFinals.map((e) => {
                      const existing = platform.certificates.find((c) =>
                        c.userId === u.id && c.level === e.level
                        && c.kind === "level" && c.status === "valid");
                      return existing ? (
                        <span key={e.id}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--good-soft)] px-4 py-2 text-sm font-black text-[var(--good)]">
                          <Award size={15} /> شهادة {e.level} صالحة
                          <span dir="ltr" className="font-mono text-xs">{existing.code}</span>
                        </span>
                      ) : (
                        <button key={e.id} type="button" disabled={certMut.isPending}
                          title="يصدر فقط إن استوفى الطالب كل شروط شهادة المستوى (دروس وواجبات وامتحان)"
                          onClick={() => certMut.mutate({ userId: u.id, level: e.level as LevelId })}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--chalk)] px-4 py-2 text-sm font-black text-[#241a02] active:scale-95 transition disabled:opacity-50">
                          <Award size={15} /> إصدار شهادة {e.level} عند الاستيفاء
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          <ErrorNote error={userMut.error ?? certMut.error} />
        </section>
      )}

      {tab === "fees" && (
        <section className={`${cardCls} mt-4`}>
          <h2 className="text-xl font-black">إعدادات رسوم متقدمة وبيانات بنكك</h2>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            اترك الرسوم فارغة ليظهر للطلاب أن الرسوم تُعلن في صفحة الرسوم فور ضبطها. املأ بيانات بنكك لتظهر تعليمات التحويل مباشرة في صفحة الرسوم.
          </p>
          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="اختر مستوى لضبط رسومه">
            {LEVELS.filter((lv) => lv.id !== "PREA1").map((lv) => (
              <button key={lv.id} type="button" aria-pressed={feeLevel === lv.id}
                onClick={() => { setFeeLevel(lv.id); setFeeForm({}); }}
                className={`min-h-11 rounded-full border-2 px-5 py-2 font-black shadow-[0_3px_0_var(--border)] transition active:translate-y-[2px] active:shadow-none ${feeLevel === lv.id ? "border-[var(--board)] bg-[var(--board)] text-white" : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)] hover:border-[var(--good)]"}`}>
                {levelName(lv.id)}
              </button>
            ))}
          </div>
          <form noValidate className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); configMut.mutate(undefined as never); }}>
            {([
              ["fee", "رسوم المستوى (جنيه) — فارغ = واتساب", cfg?.feeSdg?.toString() ?? ""],
              ["repeatFee", "رسوم إعادة المستوى (جنيه)", cfg?.repeatFeeSdg?.toString() ?? ""],
              ["durationDays", "مدة المستوى (يوم)", String(cfg?.durationDays ?? 30)],
              ["graceDays", "فترة السماح بعد الانتهاء (يوم)", String(cfg?.graceDays ?? 0)],
              ["passMark", "درجة نجاح الاختبار النهائي %", String(cfg?.passMark ?? 70)],
              ["whatsapp", "رقم تواصل اختياري تضبطه الإدارة", cfg?.whatsapp ?? ""],
              ["bankakName", "اسم حساب بنكك", cfg?.bankakName ?? ""],
              ["bankakAccount", "رقم حساب بنكك", cfg?.bankakAccount ?? ""],
              ["startDate", "تاريخ بداية المستوى", cfg?.startDate ?? ""],
              ["endDate", "تاريخ نهاية المستوى", cfg?.endDate ?? ""],
            ] as const).map(([key, label, placeholder]) => (
              <label key={key}><span className={labelCls}>{label}</span>
                <input value={feeForm[key] ?? placeholder} placeholder={placeholder}
                  inputMode={["fee", "repeatFee", "durationDays", "graceDays", "passMark"].includes(key) ? "numeric" : undefined}
                  onChange={(e) => setFeeForm({
                    ...feeForm,
                    [key]: ["fee", "repeatFee", "durationDays", "graceDays", "passMark"].includes(key)
                      ? cleanAmountInput(e.target.value) : e.target.value,
                  })}
                  className={inputCls} /></label>
            ))}
            <div className="sm:col-span-2">
              <button type="submit" disabled={configMut.isPending} className={btnPrimary}>
                {configMut.isPending ? "جارٍ الحفظ…" : `حفظ إعدادات ${levelName(feeLevel)}`}
              </button>
              {configMut.isSuccess && <p className={successCls} role="status"><Check size={20} className="text-[var(--good)]" strokeWidth={3} /> حُفظت الإعدادات وتظهر الآن في صفحة الرسوم.</p>}
              <ErrorNote error={configMut.error} />
            </div>
          </form>
        </section>
      )}

      {tab === "terms" && (
        <section className={`${cardCls} mt-4`}>
          <h2 className="font-black">إضافة مصطلح مهني جديد</h2>
          <form noValidate className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={(e) => {
            e.preventDefault();
            if (!termForm.term.trim() || !termForm.ar.trim()) {
              setAdminFormError("اكتب المصطلح بالإنجليزية ومعناه بالعربية أولًا، ثم اضغط إضافة.");
              return;
            }
            setAdminFormError(null);
            termMut.mutate(undefined as never);
          }}>
            <label><span className={labelCls}>التخصص</span>
              <select value={termForm.field} onChange={(e) => setTermForm({ ...termForm, field: e.target.value })} className={inputCls}>
                {TERM_FIELDS.map((f) => <option key={f.id} value={f.id}>{f.nameAr}</option>)}
              </select></label>
            <label><span className={labelCls}>الفرع</span>
              <input {...FIELDS.adminAddTerm.subfield} value={termForm.subfield} onChange={(e) => setTermForm({ ...termForm, subfield: e.target.value })} className={inputCls} /></label>
            <label><span className={labelCls}>المصطلح بالإنجليزية</span>
              <input {...FIELDS.adminAddTerm.term} value={termForm.term} onChange={(e) => setTermForm({ ...termForm, term: e.target.value })} className={`${inputCls} en`} dir="ltr" /></label>
            <label><span className={labelCls}>المعنى بالعربية</span>
              <input {...FIELDS.adminAddTerm.ar} value={termForm.ar} onChange={(e) => setTermForm({ ...termForm, ar: e.target.value })} className={inputCls} /></label>
            <label><span className={labelCls}>IPA</span>
              <input {...FIELDS.adminAddTerm.ipa} value={termForm.ipa} onChange={(e) => setTermForm({ ...termForm, ipa: e.target.value })} placeholder="/ˈeksɑːmpl/" className={`${inputCls} en`} dir="ltr" /></label>
            <label><span className={labelCls}>المستوى</span>
              <select value={termForm.level} onChange={(e) => setTermForm({ ...termForm, level: e.target.value })} className={inputCls}>
                {["A2", "B1", "B2", "C1"].map((l) => <option key={l} value={l}>{l}</option>)}
              </select></label>
            <label className="sm:col-span-2"><span className={labelCls}>التعريف بالإنجليزية</span>
              <input {...FIELDS.adminAddTerm.definition} value={termForm.definition} onChange={(e) => setTermForm({ ...termForm, definition: e.target.value })} className={`${inputCls} en`} dir="ltr" /></label>
            <label className="sm:col-span-2"><span className={labelCls}>الشرح بالعربية</span>
              <input {...FIELDS.adminAddTerm.explanation} value={termForm.explanation} onChange={(e) => setTermForm({ ...termForm, explanation: e.target.value })} className={inputCls} /></label>
            <label><span className={labelCls}>مثال بالإنجليزية</span>
              <input {...FIELDS.adminAddTerm.example} value={termForm.example} onChange={(e) => setTermForm({ ...termForm, example: e.target.value })} className={`${inputCls} en`} dir="ltr" /></label>
            <label><span className={labelCls}>ترجمة المثال</span>
              <input {...FIELDS.adminAddTerm.exampleAr} value={termForm.exampleAr} onChange={(e) => setTermForm({ ...termForm, exampleAr: e.target.value })} className={inputCls} /></label>
            <label><span className={labelCls}>سياق الاستخدام المهني</span>
              <input {...FIELDS.adminAddTerm.context} value={termForm.context} onChange={(e) => setTermForm({ ...termForm, context: e.target.value })} className={inputCls} /></label>
            <label><span className={labelCls}>كلمات مرتبطة</span>
              <input {...FIELDS.adminAddTerm.related} value={termForm.related} onChange={(e) => setTermForm({ ...termForm, related: e.target.value })} className={`${inputCls} en`} dir="ltr" /></label>
            <div className="sm:col-span-2">
              <button type="submit" disabled={termMut.isPending} className={btnPrimary}>{termMut.isPending ? "جارٍ الإضافة…" : "إضافة المصطلح للمكتبة"}</button>
              {adminFormError && tab === "terms" && <p className={warnCls} role="alert">⚠️ {adminFormError}</p>}
              {termMut.isSuccess && <p className={successCls} role="status"><Check size={20} className="text-[var(--good)]" strokeWidth={3} /> أُضيف المصطلح ويظهر الآن في مكتبة المصطلحات.</p>}
              <ErrorNote error={termMut.error} />
            </div>
          </form>
        </section>
      )}

      {tab === "reports" && (
        <div className="mt-4 grid gap-4">
          <section className={cardCls}>
            <h2 className="font-black">تقارير أكاديمية ومالية</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-4">
                <p className="font-black">الطلاب حسب المستوى</p>
                {LEVELS.map((lv) => {
                  const n = platform.students.filter((s) => s.level === lv.id).length;
                  return (
                    <div key={lv.id} className="mt-2">
                      <p className="flex justify-between text-sm font-bold"><span>{levelName(lv.id)}</span><span>{n}</span></p>
                      <ProgressBar value={n} total={Math.max(1, platform.students.length)} color={lv.color} />
                    </div>
                  );
                })}
              </div>
              <div className="rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-4">
                <p className="font-black">المدفوعات حسب الحالة</p>
                {Object.entries(payStatusAr).map(([st, label]) => {
                  const rows = platform.payments.filter((p) => p.status === st);
                  return (
                    <p key={st} className="mt-2 flex justify-between text-sm font-bold">
                      <span>{label}</span>
                      <span>{rows.length} · {rows.reduce((s, p) => s + (p.amountSdg ?? 0), 0).toLocaleString("ar-SD")} جنيه</span>
                    </p>
                  );
                })}
                <p className="mt-3 font-black">الاختبارات: {platform.examResults.length} محاولة · {platform.examResults.filter((e) => e.passed).length} ناجحة</p>
                <p className="mt-1 font-black">الحضور: {platform.attendance.filter((a) => a.status === "present").length} حاضر · {platform.attendance.filter((a) => a.status === "absent").length} غائب · {platform.attendance.filter((a) => a.status === "late").length} متأخر</p>
                <p className="mt-1 font-black">الشهادات الصادرة: {platform.certificates.length}</p>
              </div>
            </div>
          </section>

          <section className={cardCls}>
            <h2 className="flex items-center gap-2 font-black"><Bell size={18} /> إشعار جماعي لكل الطلاب</h2>
            <form noValidate className="mt-3 grid gap-3" onSubmit={(e) => {
              e.preventDefault();
              if (!broadcast.title.trim()) { setAdminFormError("اكتب عنوان الإشعار أولًا."); return; }
              setAdminFormError(null);
              broadcastMut.mutate(undefined as never);
            }}>
              <label><span className={labelCls}>عنوان الإشعار</span>
                <input {...FIELDS.adminBroadcast.title} value={broadcast.title} onChange={(e) => setBroadcast({ ...broadcast, title: e.target.value })} placeholder="مثال: بداية مستوى A1 الجديد" className={inputCls} /></label>
              <label><span className={labelCls}>نص الإشعار</span>
                <textarea {...FIELDS.adminBroadcast.body} value={broadcast.body} onChange={(e) => setBroadcast({ ...broadcast, body: e.target.value })} rows={3} className={inputCls} /></label>
              <button type="submit" disabled={broadcastMut.isPending} className={btnPrimary}>{broadcastMut.isPending ? "جارٍ الإرسال…" : "إرسال لكل المسجلين"}</button>
              {adminFormError && tab === "reports" && <p className={warnCls} role="alert">⚠️ {adminFormError}</p>}
              {broadcastMut.isSuccess && <p className={successCls} role="status"><Check size={20} className="text-[var(--good)]" strokeWidth={3} /> أُرسل الإشعار لكل المسجلين.</p>}
              <ErrorNote error={broadcastMut.error} />
            </form>
          </section>

          <section className={cardCls}>
            <h2 className="font-black">سجل العمليات الإدارية</h2>
            {platform.audit.length === 0 && <p className="mt-2 text-[var(--dim)]">لا عمليات مسجلة بعد.</p>}
            <div className="mt-3 grid gap-1.5">
              {platform.audit.slice(0, 25).map((a) => (
                <p key={a.id} className="text-sm font-bold text-[var(--dim)]">
                  {fmtDate(a.createdAt)} · {a.actor} · {a.action}{a.details ? ` · ${a.details}` : ""}
                </p>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

/* ================= مكونات الإدارة الجديدة ================= */
const PROVIDER_PRESETS: [string, string, "sudan" | "international", string][] = [
  ["bankak", "بنكك Bankak", "sudan", "SDG"],
  ["fawry", "فوري Fawry", "sudan", "SDG"],
  ["ocash", "أوكاش OCash", "sudan", "SDG"],
  ["sahl", "ساهل Sahl", "sudan", "SDG"],
  ["mazare", "مصرف المزارع Al-Mazare", "sudan", "SDG"],
  ["aminplus", "أمين بلس Amin Plus", "sudan", "SDG"],
  ["wallet", "محفظة رقمية أخرى", "sudan", "SDG"],
  ["visa", "Visa", "international", "USD"],
  ["mastercard", "Mastercard", "international", "USD"],
  ["paypal", "PayPal", "international", "USD"],
  ["gateway", "بوابة دفع دولية", "international", "USD"],
  ["bank_transfer", "تحويل بنكي دولي", "international", "USD"],
  ["custom", "وسيلة مخصصة", "sudan", "SDG"],
];

export function OverviewAdmin(props: PlatformProps) {
  const { platform } = props;
  const [autoMsg, setAutoMsg] = useState("");
  const autoMut = useMutation({
    mutationFn: () => api.runAutomation({}),
    onSuccess: (r) => setAutoMsg(`اكتمل فحص الأتمتة: أُرسل ${r.notificationsSent} إشعارًا جديدًا (دون تكرار).`),
  });
  const revenueByCurrency = new Map<string, number>();
  for (const pay of platform.payments.filter((x) => x.status === "approved")) {
    const cur = pay.currency || "SDG";
    revenueByCurrency.set(cur, (revenueByCurrency.get(cur) ?? 0) + (pay.amount ?? pay.amountSdg ?? 0));
  }
  const failed = (platform.deliveries ?? []).filter((d) => d.status === "queued_not_configured" || d.status.startsWith("failed"));
  return (
    <div className="mt-4 grid gap-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={cardCls}>
          <h2 className="font-black">الطلاب حسب المستوى</h2>
          <div className="mt-3 grid gap-2.5">
            {LEVELS.map((lv) => {
              const n = platform.students.filter((s) => s.level === lv.id).length;
              return (
                <div key={lv.id}>
                  <p className="flex justify-between text-sm font-bold"><span>{levelName(lv.id)}</span><span>{n} طالب</span></p>
                  <ProgressBar value={n} total={Math.max(1, platform.students.length)} color={lv.color} />
                </div>
              );
            })}
          </div>
        </section>
        <section className={cardCls}>
          <h2 className="font-black">المدفوعات والإيرادات</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm font-bold">
              <thead><tr className="text-start text-[var(--dim)]"><th className="py-1.5 text-start">الحالة</th><th className="text-start">العدد</th><th className="text-start">المبلغ</th></tr></thead>
              <tbody>
                {Object.entries(payStatusAr).map(([st, label]) => {
                  const rows = platform.payments.filter((x) => x.status === st);
                  return (
                    <tr key={st} className="border-t border-[var(--border)]">
                      <td className="py-2">{label}</td><td>{rows.length}</td>
                      <td>{rows.reduce((sum, x) => sum + (x.amount ?? x.amountSdg ?? 0), 0).toLocaleString("ar-SD")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {[...revenueByCurrency.entries()].map(([cur, total]) => (
            <p key={cur} className="mt-2 font-black text-[var(--good)]">إيرادات معتمدة: {fmtMoney(total, cur)}</p>
          ))}
          {revenueByCurrency.size === 0 && <p className="mt-2 text-[var(--dim)]">لا إيرادات معتمدة بعد.</p>}
        </section>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          [`${platform.examResults.length}`, "محاولة اختبار نهائي"],
          [`${platform.examResults.filter((e) => e.passed).length}`, "ناجح"],
          [`${(platform.coupons ?? []).filter((c) => c.status === "active").length}`, "كوبون خصم صالح"],
          [`${failed.length}`, "إشعار خارجي معلّق/فاشل"],
          [`${platform.classes.length}`, "فصل دراسي"],
          [`${platform.attendance.filter((a) => a.status === "present").length}`, "حضور مسجل"],
          [`${(platform.assessments ?? []).length}`, "تصحيح كتابة/محادثة آلي"],
          [`${platform.certificates.length}`, "شهادة صادرة"],
        ].map(([v, l]) => (
          <div key={l} className={`${cardCls} text-center`}>
            <p className="text-2xl font-black">{v}</p><p className="text-sm text-[var(--dim)]">{l}</p>
          </div>
        ))}
      </div>
      <section className={cardCls}>
        <h2 className="font-black">الأتمتة اليومية</h2>
        <p className="mt-1 leading-relaxed text-[var(--dim)]">
          تنبيه قبل انتهاء الاشتراك بـ7 أيام، إشعار الانتهاء والتجميد، وإنهاء الكوبونات المنتهية — كلها دون إرسال مكرر.
          تعمل أيضًا تلقائيًا عند فتح الطالب حسابه، ويمكن جدولتها يوميًا.
        </p>
        <button type="button" disabled={autoMut.isPending} onClick={() => autoMut.mutate()} className={`${btnPrimary} mt-3`}>
          {autoMut.isPending ? "جارٍ الفحص…" : "تشغيل فحص الأتمتة الآن"}
        </button>
        {autoMsg && <p className="mt-2 font-black text-[var(--good)]">{autoMsg}</p>}
        <ErrorNote error={autoMut.error} />
      </section>
    </div>
  );
}

/* حسابات البنوك الستة في مكان واحد: اكتب رقم حساب كل بنك واسم صاحبه
   واحفظ مرة واحدة — يظهر للطالب فورًا عند ضغطه على ذلك البنك.
   البنك الفارغ يظهر للطالب «قريبًا» بلا رقم. */
function BankAccountsAdmin(props: PlatformProps) {
  const { platform } = props;
  const saved = bankAccounts(platform.paymentMethods ?? [],
    platform.configs[0]
      ? { name: platform.configs[0].bankakName, account: platform.configs[0].bankakAccount }
      : null, true);
  const savedKey = saved.map((a) => `${a.provider}:${a.accountName}:${a.accountNumber}`).join("|");
  const [rows, setRows] = useState<Record<string, { accountName: string; accountNumber: string }>>(
    () => Object.fromEntries(saved.map((a) => [a.provider,
      { accountName: a.accountName, accountNumber: a.accountNumber }])));
  const [dirty, setDirty] = useState(false);
  const [syncedKey, setSyncedKey] = useState(savedKey);
  const [formError, setFormError] = useState("");
  const [savedMsg, setSavedMsg] = useState("");
  // مزامنة مع المحفوظ عند تغيّره من الخادم ما لم تكن الإدارة تكتب الآن
  if (!dirty && syncedKey !== savedKey) {
    setSyncedKey(savedKey);
    setRows(Object.fromEntries(saved.map((a) => [a.provider,
      { accountName: a.accountName, accountNumber: a.accountNumber }])));
  }
  const saveMut = usePlatformMutation(() => api.adminSaveBankAccounts({
    accounts: BANK_CATALOG.map((b) => ({
      provider: b.provider,
      accountName: (rows[b.provider]?.accountName ?? "").trim(),
      accountNumber: normalizeDigits(rows[b.provider]?.accountNumber ?? "").replace(/\s+/g, ""),
    })),
  }));
  const setRow = (provider: string, patch: Partial<{ accountName: string; accountNumber: string }>) => {
    setDirty(true);
    setSavedMsg("");
    setRows((r) => ({ ...r, [provider]: { accountName: r[provider]?.accountName ?? "", accountNumber: r[provider]?.accountNumber ?? "", ...patch } }));
  };
  return (
    <section className={cardCls}>
      <h2 className="text-lg font-black">🏦 حسابات البنوك — ما يراه الطالب عند اختيار البنك</h2>
      <p className="mt-1 leading-relaxed text-[var(--dim)]">
        الطالب يختار البنك المتاح عنده (بنكك، فوري، أوكاش، ساهل، مصرف المزارع، أمين بلس)،
        وبالضغط عليه يظهر له رقم الحساب واسم صاحب الحساب المكتوبان هنا.
        اكتب حساباتك واحفظ مرة واحدة؛ البنك الذي تتركه فارغًا يظهر «قريبًا» دون أي رقم.
      </p>
      <form noValidate className="mt-4 grid gap-3" onSubmit={(e) => {
        e.preventDefault();
        for (const b of BANK_CATALOG) {
          const row = rows[b.provider] ?? { accountName: "", accountNumber: "" };
          const hasNumber = normalizeDigits(row.accountNumber).trim().length > 0;
          const hasName = row.accountName.trim().length > 0;
          if (hasNumber !== hasName) {
            setFormError(`حساب ${b.ar}: اكتب رقم الحساب واسم صاحب الحساب معًا، أو اتركهما فارغين معًا ليظهر «قريبًا».`);
            return;
          }
        }
        setFormError("");
        saveMut.mutate(undefined as never, {
          onSuccess: () => {
            setDirty(false);
            const active = BANK_CATALOG.filter((b) =>
              normalizeDigits(rows[b.provider]?.accountNumber ?? "").trim()).map((b) => b.ar);
            setSavedMsg(active.length
              ? `حُفظت حسابات البنوك. المتاح للطلاب الآن: ${active.join("، ")}.`
              : "حُفظت الحسابات فارغة — كل البنوك تظهر للطلاب «قريبًا» حتى تضبط أرقامها.");
          },
        });
      }}>
        {BANK_CATALOG.map((b) => {
          const row = rows[b.provider] ?? { accountName: "", accountNumber: "" };
          const configured = normalizeDigits(row.accountNumber).trim().length > 0
            && row.accountName.trim().length > 0;
          return (
            <fieldset key={b.provider}
              className="rounded-3xl border-2 border-[var(--border)] bg-[var(--bg)] p-4">
              <legend className="sr-only">حساب {b.ar}</legend>
              <p className="flex flex-wrap items-center gap-2 font-black">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl text-base font-black text-white"
                  style={{ background: b.color }} aria-hidden>{b.ar.charAt(0)}</span>
                {b.ar} <span className="en text-sm text-[var(--dim)]" dir="ltr">{b.en}</span>
                <span className={`ms-auto rounded-full px-3 py-1 text-sm font-black ${
                  configured ? "bg-[var(--good)] text-white" : "bg-[var(--amber-soft)]"}`}>
                  {configured ? "متاح للطلاب" : "غير مضبوط — يظهر «قريبًا»"}
                </span>
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label><span className={labelCls}>رقم حساب {b.ar}</span>
                  <input value={row.accountNumber} inputMode="numeric" dir="ltr"
                    aria-label={`رقم حساب ${b.ar}`}
                    onChange={(e) => setRow(b.provider, { accountNumber: e.target.value })}
                    placeholder="مثال: 1234567" className={`${inputCls} en`} /></label>
                <label><span className={labelCls}>اسم صاحب حساب {b.ar}</span>
                  <input value={row.accountName} aria-label={`اسم صاحب حساب ${b.ar}`}
                    onChange={(e) => setRow(b.provider, { accountName: e.target.value })}
                    placeholder="الاسم كما يظهر في البنك" className={inputCls} /></label>
              </div>
            </fieldset>
          );
        })}
        {formError && <p className={warnCls} role="alert">⚠️ {formError}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={saveMut.isPending} className={btnPrimary}>
            {saveMut.isPending ? "جارٍ الحفظ…" : "حفظ حسابات البنوك الستة"}
          </button>
          {dirty && !saveMut.isPending && (
            <span className="font-bold text-[var(--dim)]">لديك تعديلات غير محفوظة</span>
          )}
        </div>
        {savedMsg && (
          <p className={successCls} role="status">
            <Check size={20} className="text-[var(--good)]" strokeWidth={3} /> {savedMsg}
          </p>
        )}
        <ErrorNote error={saveMut.error} />
      </form>
    </section>
  );
}

export function MethodsAdmin(props: PlatformProps) {
  const { platform } = props;
  const [form, setForm] = useState({
    id: "", name: "", provider: "bankak", scope: "sudan" as "sudan" | "international",
    accountName: "", accountNumber: "", instructions: "", currency: "SDG", countryScope: "",
    verificationMode: "manual" as "manual" | "gateway",
    gatewayStatus: "not_configured" as "not_configured" | "configured_unverified" | "active",
    isActive: false,
  });
  const [qr, setQr] = useState<{ base64: string; mime: string; name: string } | null>(null);
  const [methodError, setMethodError] = useState<string | null>(null);
  const saveMut = usePlatformMutation(() => api.adminUpsertPaymentMethod({
    ...form, qrBase64: qr?.base64 ?? "", qrMime: qr?.mime ?? "",
  }));
  const deleteMut = usePlatformMutation((id: string) => api.adminDeletePaymentMethod({ id }));
  const onQr = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setQr({ name: file.name, base64: String(reader.result ?? "").split(",")[1] ?? "", mime: file.type });
    reader.readAsDataURL(file);
  };
  return (
    <div className="mt-4 grid gap-4">
      <BankAccountsAdmin {...props} />
      <section className={cardCls}>
        <h2 className="font-black">{form.id ? "تعديل وسيلة دفع" : "إضافة وسيلة دفع أخرى"} — محافظ إضافية وبوابات دولية</h2>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
          يمكنك إضافة أكثر من حساب لكل وسيلة، ووسائل جديدة مستقبلًا دون تعديل الكود.
          البوابات الدولية لا تظهر للطلاب إلا بعد ضبط حالتها «مرتبطة ومتحقق منها» وتفعيلها.
        </p>
        <form noValidate className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={(e) => {
          e.preventDefault();
          if (form.name.trim().length < 2) {
            setMethodError("اكتب اسم وسيلة الدفع كما سيظهر للطالب أولًا (مثال: بنكك — الحساب الرئيسي).");
            return;
          }
          if (form.currency.trim().length < 3) {
            setMethodError("اكتب رمز العملة من 3 حروف مثل SDG أو USD.");
            return;
          }
          setMethodError(null);
          saveMut.mutate(undefined as never, { onSuccess: () => { setQr(null); } });
        }}>
          <label><span className={labelCls}>نوع الوسيلة</span>
            <select value={form.provider} className={inputCls} aria-label="نوع وسيلة الدفع"
              onChange={(e) => {
                const preset = PROVIDER_PRESETS.find(([id]) => id === e.target.value);
                setForm({
                  ...form, provider: e.target.value,
                  name: form.name || preset?.[1] || "",
                  scope: preset?.[2] ?? form.scope, currency: preset?.[3] ?? form.currency,
                  verificationMode: preset?.[2] === "international" ? "gateway" : "manual",
                });
              }}>
              {PROVIDER_PRESETS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select></label>
          <label><span className={labelCls}>اسم وسيلة الدفع كما يظهر للطالب</span>
            <input {...FIELDS.adminUpsertPaymentMethod.name} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} placeholder="مثال: بنكك — الحساب الرئيسي" /></label>
          <label><span className={labelCls}>اسم صاحب الحساب</span>
            <input {...FIELDS.adminUpsertPaymentMethod.accountName} value={form.accountName} onChange={(e) => setForm({ ...form, accountName: e.target.value })} className={inputCls} /></label>
          <label><span className={labelCls}>رقم الحساب أو المحفظة</span>
            <input {...FIELDS.adminUpsertPaymentMethod.accountNumber} value={form.accountNumber} onChange={(e) => setForm({ ...form, accountNumber: e.target.value })} className={`${inputCls} en`} dir="ltr" /></label>
          <label><span className={labelCls}>العملة</span>
            <input {...FIELDS.adminUpsertPaymentMethod.currency} value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })} className={`${inputCls} en`} dir="ltr" placeholder="SDG / USD" /></label>
          <label><span className={labelCls}>نطاق الدول (اختياري)</span>
            <input {...FIELDS.adminUpsertPaymentMethod.countryScope} value={form.countryScope} onChange={(e) => setForm({ ...form, countryScope: e.target.value })} className={inputCls} placeholder="السودان فقط / كل الدول" /></label>
          <label className="sm:col-span-2"><span className={labelCls}>تعليمات التحويل</span>
            <textarea {...FIELDS.adminUpsertPaymentMethod.instructions} value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} rows={3} className={inputCls}
              placeholder="حوّل المبلغ ثم ارفع الإيصال واكتب الرقم المرجعي…" /></label>
          <label><span className={labelCls}>صورة QR (اختيارية)</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="رفع صورة QR"
              onChange={(e) => onQr(e.target.files?.[0])} className={inputCls} />
            {qr && <span className="mt-1 block text-sm font-bold text-[var(--good)]">اخترت: {qr.name}</span>}</label>
          <label><span className={labelCls}>طريقة التحقق</span>
            <select value={form.verificationMode} className={inputCls} aria-label="طريقة التحقق من الدفع"
              onChange={(e) => setForm({ ...form, verificationMode: e.target.value as "manual" | "gateway" })}>
              <option value="manual">يدوي — إيصال ومراجعة إدارة</option>
              <option value="gateway">بوابة إلكترونية — Webhook ومرجع عملية</option>
            </select></label>
          {form.verificationMode === "gateway" && (
            <label><span className={labelCls}>حالة ربط البوابة</span>
              <select value={form.gatewayStatus} className={inputCls} aria-label="حالة ربط بوابة الدفع"
                onChange={(e) => setForm({ ...form, gatewayStatus: e.target.value as typeof form.gatewayStatus })}>
                <option value="not_configured">غير مربوطة — لا تظهر للطلاب</option>
                <option value="configured_unverified">مُعدّة ولم يُتحقق من الاستقبال — لا تظهر للطلاب</option>
                <option value="active">مرتبطة ومتحقق من استقبال الأموال فعليًا</option>
              </select></label>
          )}
          <label className="flex cursor-pointer items-center gap-2.5 font-black">
            <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} className="h-6 w-6 shrink-0 accent-[#15803d]" />
            مفعّلة وتظهر للطلاب
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button type="submit" disabled={saveMut.isPending} className={btnPrimary}>
              {saveMut.isPending ? "جارٍ الحفظ…" : form.id ? "حفظ التعديل" : "إضافة الوسيلة"}
            </button>
            {form.id && (
              <button type="button" className={btnGhost} onClick={() => setForm({ ...form, id: "", name: "", accountName: "", accountNumber: "", instructions: "" })}>
                إلغاء التعديل
              </button>
            )}
          </div>
          {methodError && <p className={`${warnCls} sm:col-span-2`} role="alert">⚠️ {methodError}</p>}
          {saveMut.isSuccess && <p className={`${successCls} sm:col-span-2`} role="status"><Check size={20} className="text-[var(--good)]" strokeWidth={3} /> حُفظت وسيلة الدفع{form.isActive ? " وتظهر الآن للطلاب في صفحة الرسوم" : " (غير مفعّلة بعد — فعّلها لتظهر للطلاب)"}.</p>}
          <div className="sm:col-span-2"><ErrorNote error={saveMut.error} /></div>
        </form>
      </section>

      <section className={cardCls}>
        <h2 className="font-black">وسائل الدفع المسجلة ({(platform.paymentMethods ?? []).length})</h2>
        {(platform.paymentMethods ?? []).length === 0 && (
          <p className="mt-2 text-[var(--dim)]">لا وسائل مسجلة بعد. ابدأ من «حسابات البنوك» أعلاه: اكتب رقم حساب كل بنك واسم صاحبه.</p>
        )}
        <div className="mt-3 grid gap-3">
          {(platform.paymentMethods ?? []).map((m) => (
            <article key={m.id} className="rounded-[20px] border-2 border-[var(--border)] bg-[var(--bg)] p-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <p className="text-lg font-black">{m.name}</p>
                <span className={`rounded-full px-3 py-1 text-sm font-black ${m.isActive ? "bg-[var(--good-soft)]" : "bg-[var(--amber-soft)]"}`}>
                  {m.isActive ? "✅ مفعّلة وتظهر للطلاب" : "معطلة — لا تظهر للطلاب"}
                </span>
                <span className="text-sm font-bold text-[var(--dim)]">{m.scope === "sudan" ? "داخل السودان" : "دولي"} · {m.currency}</span>
              </div>
              <p className="mt-1.5 font-bold text-[var(--dim)]">
                {m.accountName || "بدون اسم حساب"}
                {m.accountNumber ? <> · <span className="en" dir="ltr">{m.accountNumber}</span></> : null}
                {" · "}{m.verificationMode === "gateway" ? `بوابة (${m.gatewayStatus === "active" ? "متحقق منها" : m.gatewayStatus === "configured_unverified" ? "غير متحقق" : "غير مربوطة"})` : "تحقق يدوي + إيصال"}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className={btnGhost}
                  onClick={() => {
                    setForm({
                      id: m.id, name: m.name, provider: m.provider,
                      scope: m.scope as "sudan" | "international",
                      accountName: m.accountName, accountNumber: m.accountNumber,
                      instructions: m.instructions, currency: m.currency, countryScope: m.countryScope,
                      verificationMode: m.verificationMode as "manual" | "gateway",
                      gatewayStatus: m.gatewayStatus as typeof form.gatewayStatus,
                      isActive: m.isActive,
                    });
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}>تعديل هذه الوسيلة</button>
                <button type="button" disabled={deleteMut.isPending} aria-label={`حذف وسيلة الدفع ${m.name}`}
                  className="inline-flex min-h-12 items-center justify-center rounded-2xl border-2 border-[var(--coral)] px-5 py-2.5 font-black text-[var(--coral)] transition active:translate-y-[2px] disabled:opacity-60"
                  onClick={() => deleteMut.mutate(m.id)}>حذف</button>
              </div>
            </article>
          ))}
        </div>
        <ErrorNote error={deleteMut.error} />
        {(platform.gatewayEvents ?? []).length > 0 && (
          <div className="mt-4">
            <p className="font-black">أحداث بوابات الدفع (Webhooks) المسجلة</p>
            {(platform.gatewayEvents ?? []).map((g) => (
              <p key={g.id} className="mt-1 text-sm font-bold text-[var(--dim)]">
                {fmtDate(g.createdAt)} · {g.provider} · مرجع {g.reference || "—"} · {g.status} · {g.verified ? "متحقق" : "غير متحقق"}{g.summary ? ` · ${g.summary}` : ""}
              </p>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function PricesRewardsAdmin(props: PlatformProps) {
  const { platform } = props;
  const [price, setPrice] = useState({ level: "A1" as LevelId, currency: "USD", country: "", amount: "" });
  const [rewards, setRewards] = useState({
    discountPercent: String(platform.settings?.discountPercent ?? 10),
    discountDays: String(platform.settings?.discountDays ?? 90),
    maxDiscountAmount: platform.settings?.maxDiscountAmount?.toString() ?? "",
    combinable: platform.settings?.combinable ?? false,
    certificatesEnabled: platform.settings?.certificatesEnabled ?? true,
  });
  const [couponForm, setCouponForm] = useState({ userId: "", percent: "10", eligibleLevels: "A2", days: "90" });
  const [priceError, setPriceError] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const submitPrice = () => {
    if (price.currency.trim().length < 3) { setPriceError("اكتب رمز العملة من 3 حروف مثل USD أو SAR."); return; }
    if (!price.amount) { setPriceError("اكتب السعر أولًا — الحقل فارغ الآن. الأرقام العربية مقبولة."); return; }
    setPriceError(null);
    priceMut.mutate(undefined as never);
  };
  const submitCoupon = () => {
    if (!couponForm.userId) { setCouponError("اختر الطالب أولًا من القائمة، ثم اضغط إنشاء الكوبون."); return; }
    setCouponError(null);
    couponMut.mutate(undefined as never);
  };
  const priceMut = usePlatformMutation(() => api.adminSetLevelPrice({
    level: toPurchasable(price.level), currency: price.currency, country: price.country, amount: Number(price.amount || 0),
  }));
  const deletePrice = usePlatformMutation((id: string) => api.adminDeleteLevelPrice({ id }));
  const rewardsMut = usePlatformMutation(() => api.adminSavePlatformSettings({
    discountPercent: Number(rewards.discountPercent || 0),
    discountDays: Number(rewards.discountDays || 90),
    maxDiscountAmount: rewards.maxDiscountAmount ? Number(rewards.maxDiscountAmount) : null,
    combinable: rewards.combinable, certificatesEnabled: rewards.certificatesEnabled,
  }));
  const couponMut = usePlatformMutation(() => api.adminCreateCoupon({
    userId: couponForm.userId, percent: Number(couponForm.percent || 10),
    eligibleLevels: couponForm.eligibleLevels, days: Number(couponForm.days || 90),
    maxDiscountAmount: null, currency: "SDG", combinable: rewards.combinable,
  }));
  return (
    <div className="mt-4 grid gap-4">
      <section className={cardCls}>
        <h2 className="font-black">أسعار المستويات بالعملات والدول</h2>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
          حدد سعر كل مستوى بكل عملة بنفسك (SDG، USD، أو أي عملة). النظام لا يحوّل بين العملات بأسعار افتراضية أو قديمة.
        </p>
        <form noValidate className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => { e.preventDefault(); submitPrice(); }}>
          <label><span className={labelCls}>المستوى</span>
            <select value={price.level} onChange={(e) => setPrice({ ...price, level: e.target.value as LevelId })} className={inputCls}>
              {LEVELS.filter((l) => l.id !== "PREA1").map((l) => <option key={l.id} value={l.id}>{levelName(l.id)}</option>)}
            </select></label>
          <label><span className={labelCls}>العملة</span>
            <input {...FIELDS.adminSetLevelPrice.currency} value={price.currency} onChange={(e) => setPrice({ ...price, currency: e.target.value.toUpperCase() })} className={`${inputCls} en`} dir="ltr" placeholder="USD" /></label>
          <label><span className={labelCls}>البلد (فارغ = كل الدول)</span>
            <input {...FIELDS.adminSetLevelPrice.country} value={price.country} onChange={(e) => setPrice({ ...price, country: e.target.value })} className={inputCls} placeholder="مثال: السعودية" /></label>
          <label><span className={labelCls}>السعر</span>
            <input {...FIELDS.adminSetLevelPrice.amount} inputMode="numeric" dir="ltr" value={price.amount} onChange={(e) => setPrice({ ...price, amount: cleanAmountInput(e.target.value) })} className={`${inputCls} text-start`} placeholder="مثال: 25" /></label>
          <button type="submit" disabled={priceMut.isPending} className={btnPrimary}>{priceMut.isPending ? "جارٍ الحفظ…" : "حفظ السعر"}</button>
          <div className="sm:col-span-2 lg:col-span-3">
            {priceError && <p className={warnCls} role="alert">⚠️ {priceError}</p>}
            {priceMut.isSuccess && <p className={successCls} role="status"><Check size={20} className="text-[var(--good)]" strokeWidth={3} /> حُفظ السعر ويظهر الآن للطلاب.</p>}
            <ErrorNote error={priceMut.error} />
          </div>
        </form>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm font-bold">
            <thead><tr className="text-[var(--dim)]"><th className="py-2 text-start">المستوى</th><th className="text-start">السعر</th><th className="text-start">البلد</th><th className="text-start">إجراء</th></tr></thead>
            <tbody>
              {(platform.levelPrices ?? []).map((r) => (
                <tr key={r.id} className="border-t border-[var(--border)]">
                  <td className="py-2">{levelName(r.level)}</td>
                  <td>{fmtMoney(r.amount, r.currency)}</td>
                  <td>{r.country || "كل الدول"}</td>
                  <td><button type="button" onClick={() => deletePrice.mutate(r.id)} aria-label={`حذف سعر ${levelName(r.level)} ${r.currency}`}
                    className="min-h-11 rounded-2xl border-2 border-[var(--coral)] px-5 py-2 font-black text-[var(--coral)] transition active:translate-y-[2px]">حذف</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {(platform.levelPrices ?? []).length === 0 && <p className="mt-2 text-[var(--dim)]">لا أسعار عملات إضافية بعد؛ سعر SDG الأساسي يضبط من تبويب «الرسوم وبنكك».</p>}
        </div>
      </section>

      <section className={cardCls}>
        <h2 className="flex items-center gap-2 font-black"><Ticket size={19} /> المكافآت وخصم إكمال المستوى</h2>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
          عند اجتياز الطالب الاختبار النهائي: تهنئة تلقائية + شهادة (إن فعّلتها) + كوبون خصم فريد على المستوى التالي.
        </p>
        <form noValidate className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" onSubmit={(e) => { e.preventDefault(); rewardsMut.mutate(undefined as never); }}>
          <label><span className={labelCls}>نسبة الخصم % (0 = إيقاف)</span>
            <input {...FIELDS.adminSavePlatformSettings.discountPercent} inputMode="numeric" value={rewards.discountPercent} onChange={(e) => setRewards({ ...rewards, discountPercent: cleanAmountInput(e.target.value) })} className={inputCls} /></label>
          <label><span className={labelCls}>مدة صلاحية الكوبون (يوم)</span>
            <input {...FIELDS.adminSavePlatformSettings.discountDays} inputMode="numeric" value={rewards.discountDays} onChange={(e) => setRewards({ ...rewards, discountDays: cleanAmountInput(e.target.value) })} className={inputCls} /></label>
          <label><span className={labelCls}>الحد الأقصى للخصم (فارغ = بلا حد)</span>
            <input {...FIELDS.adminSavePlatformSettings.maxDiscountAmount} inputMode="numeric" value={rewards.maxDiscountAmount} onChange={(e) => setRewards({ ...rewards, maxDiscountAmount: cleanAmountInput(e.target.value) })} className={inputCls} /></label>
          <label className="flex cursor-pointer items-center gap-2.5 font-bold">
            <input type="checkbox" checked={rewards.combinable} onChange={(e) => setRewards({ ...rewards, combinable: e.target.checked })} className="h-6 w-6 shrink-0 accent-[#15803d]" />
            السماح بالجمع مع عروض أخرى
          </label>
          <label className="flex cursor-pointer items-center gap-2.5 font-bold">
            <input type="checkbox" checked={rewards.certificatesEnabled} onChange={(e) => setRewards({ ...rewards, certificatesEnabled: e.target.checked })} className="h-6 w-6 shrink-0 accent-[#15803d]" />
            إصدار شهادة تلقائيًا عند النجاح
          </label>
          <button type="submit" disabled={rewardsMut.isPending} className={btnPrimary}>حفظ إعدادات المكافآت</button>
          {rewardsMut.isSuccess && <p className="font-black text-[var(--good)]">حُفظت إعدادات المكافآت.</p>}
          <ErrorNote error={rewardsMut.error} />
        </form>

        <h3 className="mt-6 font-black">إنشاء كوبون يدوي لطالب</h3>
        <form noValidate className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => { e.preventDefault(); submitCoupon(); }}>
          <label><span className={labelCls}>الطالب</span>
            <select value={couponForm.userId} aria-label="اختر الطالب للكوبون" onChange={(e) => setCouponForm({ ...couponForm, userId: e.target.value })} className={inputCls}>
              <option value="">اختر طالبًا</option>
              {platform.students.map((u) => <option key={u.id} value={u.id}>{u.name} — {u.email}</option>)}
            </select></label>
          <label><span className={labelCls}>النسبة %</span>
            <input {...FIELDS.adminCreateCoupon.percent} inputMode="numeric" value={couponForm.percent} onChange={(e) => setCouponForm({ ...couponForm, percent: cleanAmountInput(e.target.value) })} className={inputCls} /></label>
          <label><span className={labelCls}>المستويات المؤهلة</span>
            <input {...FIELDS.adminCreateCoupon.eligibleLevels} value={couponForm.eligibleLevels} onChange={(e) => setCouponForm({ ...couponForm, eligibleLevels: e.target.value.toUpperCase() })} className={`${inputCls} en`} dir="ltr" placeholder="A2,B1" /></label>
          <label><span className={labelCls}>الصلاحية (يوم)</span>
            <input {...FIELDS.adminCreateCoupon.days} inputMode="numeric" value={couponForm.days} onChange={(e) => setCouponForm({ ...couponForm, days: cleanAmountInput(e.target.value) })} className={inputCls} /></label>
          <button type="submit" disabled={couponMut.isPending} className={btnPrimary}>{couponMut.isPending ? "جارٍ الإنشاء…" : "إنشاء الكوبون وإشعار الطالب"}</button>
          <div>
            {couponError && <p className={warnCls} role="alert">⚠️ {couponError}</p>}
            {couponMut.isSuccess && <p className={successCls} role="status"><Check size={20} className="text-[var(--good)]" strokeWidth={3} /> أُنشئ الكوبون ووصل إشعار للطالب.</p>}
            <ErrorNote error={couponMut.error} />
          </div>
        </form>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm font-bold">
            <thead><tr className="text-[var(--dim)]"><th className="py-2 text-start">الكود</th><th className="text-start">الطالب</th><th className="text-start">الخصم</th><th className="text-start">المؤهل</th><th className="text-start">الحالة</th><th className="text-start">ينتهي</th></tr></thead>
            <tbody>
              {(platform.coupons ?? []).map((c) => (
                <tr key={c.id} className="border-t border-[var(--border)]">
                  <td className="en py-2" dir="ltr">{c.code}</td>
                  <td>{c.userName}</td>
                  <td>{c.percent}%{c.maxDiscountAmount ? ` (حد ${fmtMoney(c.maxDiscountAmount, c.currency)})` : ""}</td>
                  <td>{c.eligibleLevels || "الكل"}</td>
                  <td>{c.status === "active" ? "صالح" : c.status === "reserved" ? "محجوز" : c.status === "used" ? "مستخدم" : "منتهٍ"}</td>
                  <td>{fmtDate(c.expiresAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {(platform.coupons ?? []).length === 0 && <p className="mt-2 text-[var(--dim)]">لا كوبونات بعد؛ تُنشأ تلقائيًا عند نجاح طالب في اختبار نهائي.</p>}
        </div>
      </section>
    </div>
  );
}

export function WizardAdmin(props: PlatformProps) {
  const { platform } = props;
  const methods = platform.paymentMethods ?? [];
  const has = (provider: string) => methods.some((m) => m.provider === provider);
  const steps = [
    { id: "whatsapp", title: "قناة واتساب الرسمية", done: Boolean(platform.settings?.whatsappChannelUrl) },
    { id: "bankak", title: "بنكك Bankak", done: has("bankak") || platform.configs.some((c) => c.bankakAccount) },
    { id: "fawry", title: "فوري Fawry", done: has("fawry") },
    { id: "ocash", title: "أوكاش OCash", done: has("ocash") },
    { id: "sahl", title: "ساهل Sahl", done: has("sahl") },
    { id: "mazare", title: "مصرف المزارع Al-Mazare", done: has("mazare") },
    { id: "aminplus", title: "أمين بلس Amin Plus", done: has("aminplus") },
    { id: "international", title: "الدفع الدولي", done: methods.some((m) => m.scope === "international") },
    { id: "email", title: "البريد الإلكتروني", done: Boolean(platform.settings?.emailFrom) },
    { id: "sms", title: "رسائل SMS", done: Boolean(platform.settings?.smsProvider) },
  ];
  const [step, setStep] = useState(0);
  const [channelUrl, setChannelUrl] = useState(platform.settings?.whatsappChannelUrl ?? "");
  const [account, setAccount] = useState({ accountName: "", accountNumber: "", instructions: "" });
  const [intl, setIntl] = useState({ provider: "visa", name: "Visa", note: "" });
  const [email, setEmail] = useState({ emailFrom: platform.settings?.emailFrom ?? "", emailProvider: platform.settings?.emailProvider ?? "" });
  const [smsProvider, setSmsProvider] = useState(platform.settings?.smsProvider ?? "");
  const [wizError, setWizError] = useState<string | null>(null);
  const settingsMut = usePlatformMutation((a: Parameters<typeof api.adminSavePlatformSettings>[0]) =>
    api.adminSavePlatformSettings(a));
  const methodMut = usePlatformMutation((a: Parameters<typeof api.adminUpsertPaymentMethod>[0]) =>
    api.adminUpsertPaymentMethod(a));
  const current = steps[step]!;
  const next = () => setStep((s) => Math.min(steps.length - 1, s + 1));
  const saveAccount = (provider: string, name: string) => {
    if (!account.accountName.trim() || !account.accountNumber.trim()) {
      setWizError("اكتب اسم صاحب الحساب ورقم الحساب أو المحفظة أولًا، ثم اضغط حفظ وتفعيل.");
      return;
    }
    setWizError(null);
    methodMut.mutate({
    id: "", name, provider, scope: "sudan",
    accountName: account.accountName, accountNumber: account.accountNumber,
    instructions: account.instructions || "حوّل المبلغ ثم ارفع الإيصال واكتب الرقم المرجعي في صفحة الرسوم.",
    currency: "SDG", countryScope: "السودان", verificationMode: "manual",
    gatewayStatus: "not_configured", isActive: true, qrBase64: "", qrMime: "",
    }, { onSuccess: () => { setAccount({ accountName: "", accountNumber: "", instructions: "" }); next(); } });
  };

  return (
    <div className="mt-4 grid gap-4">
      <section className={cardCls}>
        <h2 className="flex items-center gap-2 font-black"><Settings size={19} /> معالج الإعداد الأولي — خطوة بخطوة</h2>
        <p className="mt-1 leading-relaxed text-[var(--dim)]">
          نطلب منك بيانات كل خدمة عند الوصول إليها فقط، ولا نضع أي بيانات دفع أو روابط من عندنا.
          أي خدمة لا تقدم بياناتها تبقى غير مفعّلة دون تعطيل بقية المنصة. لا تكتب كلمات مرور أو مفاتيح سرية هنا أو في المحادثة —
          مفاتيح API تُحفظ في بيئة أسرار الخادم عند ربط المزود فعليًا.
        </p>
        <div className="mt-4"><ProgressBar value={steps.filter((s) => s.done).length} total={steps.length} color="var(--good)" /></div>
        <ol className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.id}>
              <button type="button" onClick={() => setStep(i)} aria-current={step === i ? "step" : undefined}
                className={`flex w-full items-center gap-2.5 rounded-2xl border-2 p-3.5 text-start font-black transition active:scale-[.99] ${step === i ? "border-[var(--board)] bg-[var(--bg)]" : "border-[var(--border)]"}`}>
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-black ${s.done ? "bg-[var(--good)] text-white" : "bg-black/5 dark:bg-white/10 text-[var(--dim)]"}`}>
                  {s.done ? <Check size={16} /> : i + 1}
                </span>
                <span>{s.title}<span className="block text-xs font-bold text-[var(--dim)]">{s.done ? "مُعدّة" : "غير مفعّلة بعد"}</span></span>
              </button>
            </li>
          ))}
        </ol>

        <div className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--bg)] p-5">
          <p className="text-sm font-black text-[var(--coral)]">الخطوة {step + 1} من {steps.length}</p>
          <h3 className="mt-1 text-xl font-black">{current.title}</h3>

          {current.id === "whatsapp" && (
            <form noValidate className="mt-3 grid gap-3" onSubmit={(e) => {
              e.preventDefault();
              if (channelUrl.trim() && !/^https:\/\/(www\.)?whatsapp\.com\/channel\/[A-Za-z0-9]+\/?$/.test(channelUrl.trim())) {
                setWizError("رابط القناة يجب أن يكون بصيغة https://whatsapp.com/channel/XXXX — أو اضغط تخطي واتركه لاحقًا.");
                return;
              }
              setWizError(null);
              settingsMut.mutate({ whatsappChannelUrl: channelUrl.trim() }, { onSuccess: next });
            }}>
              <p className="leading-relaxed text-[var(--dim)]">
                أنشئ قناة «منصة باشمهندس التعليمية 🎓» من تطبيق واتساب ثم الصق رابطها هنا (بصيغة whatsapp.com/channel/…). سيظهر زر «تابع قناة باشمهندس» في الرئيسية وحساب الطالب وصفحة التسجيل والدعم. النشر في القناة يدوي من تطبيق واتساب.
                لا تستخدم رقم واتساب شخصيًا بديلًا عن رابط القناة، والقناة ليست وسيلة رسائل فردية.
              </p>
              <label><span className={labelCls}>رابط قناة واتساب الرسمية</span>
                <input {...FIELDS.adminSavePlatformSettings.whatsappChannelUrl} value={channelUrl} onChange={(e) => setChannelUrl(e.target.value)}
                  placeholder="https://whatsapp.com/channel/…" className={`${inputCls} en`} dir="ltr" /></label>
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={settingsMut.isPending} className={btnPrimary}>حفظ الرابط والمتابعة</button>
                <button type="button" onClick={next} className={btnGhost}>تخطي — أضيفه لاحقًا</button>
              </div>
            </form>
          )}

          {["bankak", "fawry", "ocash", "sahl", "mazare", "aminplus"].includes(current.id) && (
            <form noValidate className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={(e) => {
              e.preventDefault();
              const names: Record<string, string> = { bankak: "بنكك Bankak", fawry: "فوري Fawry", ocash: "أوكاش OCash", sahl: "ساهل Sahl", mazare: "مصرف المزارع Al-Mazare", aminplus: "أمين بلس Amin Plus" };
              saveAccount(current.id, names[current.id] ?? current.title);
            }}>
              <p className="leading-relaxed text-[var(--dim)] sm:col-span-2">
                أدخل بيانات استلام {current.title}. يمكنك تكرار الخطوة لإضافة أكثر من حساب لنفس الوسيلة.
                الحسابات المسجلة حاليًا: {methods.filter((m) => m.provider === current.id).map((m) => `${m.accountName} ${m.accountNumber}`).join(" · ") || "لا شيء بعد"}.
              </p>
              <label><span className={labelCls}>اسم صاحب الحساب</span>
                <input {...FIELDS.adminUpsertPaymentMethod.accountName} value={account.accountName} onChange={(e) => setAccount({ ...account, accountName: e.target.value })} className={inputCls} /></label>
              <label><span className={labelCls}>رقم الحساب أو المحفظة</span>
                <input {...FIELDS.adminUpsertPaymentMethod.accountNumber} value={account.accountNumber} onChange={(e) => setAccount({ ...account, accountNumber: e.target.value })} className={`${inputCls} en`} dir="ltr" /></label>
              <label className="sm:col-span-2"><span className={labelCls}>تعليمات التحويل للطالب</span>
                <textarea {...FIELDS.adminUpsertPaymentMethod.instructions} value={account.instructions} onChange={(e) => setAccount({ ...account, instructions: e.target.value })} rows={2} className={inputCls} /></label>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <button type="submit" disabled={methodMut.isPending} className={btnPrimary}>حفظ وتفعيل {current.title}</button>
                <button type="button" onClick={next} className={btnGhost}>تخطي — تبقى غير مفعّلة</button>
              </div>
            </form>
          )}

          {current.id === "international" && (
            <form noValidate className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={(e) => {
              e.preventDefault();
              if (intl.name.trim().length < 2) { setWizError("اكتب اسم البوابة أولًا."); return; }
              setWizError(null);
              methodMut.mutate({
                id: "", name: intl.name, provider: intl.provider, scope: "international",
                accountName: "", accountNumber: "", instructions: intl.note,
                currency: "USD", countryScope: "", verificationMode: "gateway",
                gatewayStatus: "not_configured", isActive: false, qrBase64: "", qrMime: "",
              }, { onSuccess: next });
            }}>
              <p className="leading-relaxed text-[var(--dim)] sm:col-span-2">
                ما بوابات الدفع التي تمتلك حسابات تجارية فيها فعلًا (Visa/Mastercard عبر بوابة، PayPal، Stripe، تحويل بنكي)؟
                سنسجلها هنا كهيكل ربط غير مفعّل؛ لن تظهر للطلاب ولن تُقبل مدفوعاتها قبل ربط بيانات التاجر الرسمية عبر بيئة أسرار الخادم
                والتحقق فعليًا من استقبال الأموال من بلد الطالب، مع Webhook للتحقق الآلي من مرجع العملية.
              </p>
              <label><span className={labelCls}>البوابة</span>
                <select value={intl.provider} className={inputCls} aria-label="بوابة الدفع الدولية"
                  onChange={(e) => {
                    const preset = PROVIDER_PRESETS.find(([id]) => id === e.target.value);
                    setIntl({ ...intl, provider: e.target.value, name: preset?.[1] ?? intl.name });
                  }}>
                  {PROVIDER_PRESETS.filter(([, , scope]) => scope === "international").map(([id, label]) => (
                    <option key={id} value={id}>{label}</option>
                  ))}
                </select></label>
              <label><span className={labelCls}>الاسم كما سيظهر لاحقًا</span>
                <input {...FIELDS.adminUpsertPaymentMethod.name} value={intl.name} onChange={(e) => setIntl({ ...intl, name: e.target.value })} className={inputCls} /></label>
              <label className="sm:col-span-2"><span className={labelCls}>ملاحظة الربط (دون مفاتيح سرية)</span>
                <textarea {...FIELDS.adminUpsertPaymentMethod.instructions} value={intl.note} onChange={(e) => setIntl({ ...intl, note: e.target.value })} rows={2} className={inputCls}
                  placeholder="مثال: لدي حساب تاجر، بانتظار ربط المفاتيح في بيئة الأسرار واختبار عملية حقيقية" /></label>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <button type="submit" disabled={methodMut.isPending} className={btnPrimary}>تسجيل البوابة كغير مفعّلة</button>
                <button type="button" onClick={next} className={btnGhost}>ليس لدي بوابة بعد — تخطي</button>
              </div>
            </form>
          )}

          {current.id === "email" && (
            <form noValidate className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={(e) => {
              e.preventDefault();
              if (email.emailFrom.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.emailFrom.trim())) {
                setWizError("اكتب بريدًا إلكترونيًا صحيحًا مثل school@example.com — أو اضغط تخطي.");
                return;
              }
              setWizError(null);
              settingsMut.mutate(email, { onSuccess: next });
            }}>
              <p className="leading-relaxed text-[var(--dim)] sm:col-span-2">
                البريد الرسمي للمنصة. الإرسال الفعلي يتم عبر Brevo: أدخل مفتاح API وبريد المرسل واختبر الإرسال من «الإشعارات الذكية» في لوحة الإدارة؛
                حتى ذلك الحين تصل الإشعارات داخل المنصة وتُسجل رسائل البريد معلّقة.
              </p>
              <label><span className={labelCls}>البريد الرسمي للمنصة</span>
                <input {...FIELDS.adminSavePlatformSettings.emailFrom} type="email" value={email.emailFrom} onChange={(e) => setEmail({ ...email, emailFrom: e.target.value })} className={`${inputCls} en`} dir="ltr" placeholder="school@example.com" /></label>
              <label><span className={labelCls}>مزود البريد</span>
                <input {...FIELDS.adminSavePlatformSettings.emailProvider} value={email.emailProvider} onChange={(e) => setEmail({ ...email, emailProvider: e.target.value })} className={inputCls} placeholder="Brevo" /></label>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <button type="submit" disabled={settingsMut.isPending} className={btnPrimary}>حفظ إعدادات البريد</button>
                <button type="button" onClick={next} className={btnGhost}>تخطي</button>
              </div>
            </form>
          )}

          {current.id === "sms" && (
            <form noValidate className="mt-3 grid gap-3" onSubmit={(e) => {
              e.preventDefault();
              settingsMut.mutate({ smsProvider }, { onSuccess: next });
            }}>
              <p className="leading-relaxed text-[var(--dim)]">
                مزود SMS الذي تريد استخدامه. بيانات API لا تُكتب هنا ولا في المحادثة؛ تُحفظ في بيئة أسرار الخادم عند الربط.
                واتساب Business API للرسائل الفردية تكامل منفصل تمامًا عن رابط القناة، ويحتاج حساب أعمال واعتماد قوالب.
              </p>
              <label><span className={labelCls}>مزود SMS</span>
                <input {...FIELDS.adminSavePlatformSettings.smsProvider} value={smsProvider} onChange={(e) => setSmsProvider(e.target.value)} className={inputCls} placeholder="اسم المزود" /></label>
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={settingsMut.isPending} className={btnPrimary}>حفظ مزود SMS</button>
                <button type="button" onClick={next} className={btnGhost}>تخطي</button>
              </div>
            </form>
          )}

          {wizError && <p className={warnCls} role="alert">⚠️ {wizError}</p>}
          <ErrorNote error={settingsMut.error ?? methodMut.error} />
          {(settingsMut.isSuccess || methodMut.isSuccess) && (
            <p className={successCls} role="status"><Check size={20} className="text-[var(--good)]" strokeWidth={3} /> حُفظت هذه الخطوة. أكمل الخطوات المتبقية أو ارجع لأي خطوة من الأعلى.</p>
          )}
          <div className="mt-5 flex gap-2">
            <button type="button" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))} className={btnGhost}>الخطوة السابقة</button>
            <button type="button" disabled={step === steps.length - 1} onClick={next} className={btnGhost}>الخطوة التالية</button>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ================= من نحن واتصل بنا ================= */
export function AboutPage(props: PlatformProps) {
  const sections: [string, string, ReactNode][] = [
    ["من نحن", "باشمهندس التعليمية مدرسة إلكترونية لتعليم الإنجليزية للأطفال والكبار من A1 إلى C2، مع إنجليزي طبي ومكتبة مصطلحات مهنية، تجمع المدرسة التقليدية ومعهد اللغات ونظام LMS والتدريب المهني والاختبارات والإدارة الأكاديمية والمالية.", <GraduationCap key="i" size={22} />],
    ["البرامج التعليمية", "مسار أطفال بالألعاب والقصص والأغاني، مسار كبار CEFR بمهارات القواعد والمفردات والقراءة والكتابة والاستماع والمحادثة والنطق، إنجليزي طبي للأجهزة والمستشفى، ومصطلحات مهنية لاثني عشر تخصصًا.", <BookOpen key="i" size={22} />],
    ["النطق والأصوات", "نظام Phonics يفرّق بين اسم الحرف وصوته والوحدة الصوتية، مع IPA وحركة الفم واستماع بطيء وطبيعي وتسجيل صوت الطالب ومقارنته، ونطق أمريكي وبريطاني.", <Mic key="i" size={22} />],
    ["الرسوم والدفع", "رسوم مستقلة لكل مستوى وبعملات متعددة. داخل السودان: يختار الطالب البنك المتاح عنده — بنكك أو فوري أو أوكاش أو ساهل أو مصرف المزارع أو أمين بلس — فيظهر له رقم الحساب واسم صاحبه، مع مراجعة إدارية للإيصال قبل تفعيل الاشتراك. الدفع الدولي (Visa وMastercard وPayPal) يُفتح فقط بعد ربط بوابة حقيقية والتحقق من الاستقبال. للاستفسار تابع صفحة الرسوم وإشعارات حسابك داخل المنصة.", <Wallet key="i" size={22} />],
  ];
  return (
    <div>
      <SupportSection token={props.token} onLogin={() => props.go("account")} />
      <h2 className="mt-10 text-2xl font-black">عن باشمهندس التعليمية <span className="en text-[var(--dim)]">Bashmohandes Educational Platform</span></h2>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {sections.map(([title, body, icon]) => (
          <section key={title} className={cardCls}>
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--board)] text-[var(--chalk)]">{icon}</span>
            <h2 className="mt-3 font-black">{title}</h2>
            <p className="mt-1 leading-relaxed text-[var(--dim)]">{body}</p>
          </section>
        ))}
      </div>
      <section className={`${cardCls} mt-5`}>
        <h2 className="flex items-center gap-2 font-black"><Sparkles size={19} /> اتصل بنا</h2>
        <p className="mt-2 leading-relaxed text-[var(--dim)]">
          اسأل «مساعد باشمهندس الذكي» من حسابك عن الأكاديميات والدروس والأسعار وحالة اشتراكك،
          وتابع قناة «{props.platform.settings.whatsappChannelName}» للإعلانات العامة والعروض،
          وللاشتراك وتفعيله راجع قسم «اشتراكي ومدفوعاتي» وإشعارات حسابك.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <WhatsAppChannelLink platform={props.platform} />
          {props.platform.settings.supportWhatsapp && (
            <a href={`https://wa.me/${props.platform.settings.supportWhatsapp.replace(/\D/g, "")}`}
              target="_blank" rel="noreferrer"
              className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[#128c4b] px-5 py-2.5 font-black text-white active:scale-95 transition">
              دعم واتساب {props.platform.settings.supportWhatsapp}
            </a>
          )}
          <button type="button" onClick={() => props.go("fees")} className={btnPrimary}>
            {props.platform.me ? "اشتراكي ومدفوعاتي" : "الدورات والأسعار والعروض"}
          </button>
          <button type="button" onClick={() => props.go("account")} className={btnGhost}>
            {props.platform.me ? "حسابي" : "إنشاء حساب"}
          </button>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-[var(--dim)]">
          ملاحظة تقنية صريحة: التحويلات اليدوية والمحافظ تُراجع إداريًا بالإيصال والرقم المرجعي؛
          مساعد باشمهندس يعمل داخل المنصة، والإشعارات داخل حسابك وبالبريد الإلكتروني،
          وإعلانات المنصة العامة في قناة واتساب الرسمية والنشر فيها يدوي من تطبيق واتساب.
          بوابات الدفع الدولية والبريد وSMS لا تعمل قبل ربط مزوديها الحقيقيين واختبارهم، والنطق المرجعي مولّد بنطق المتصفح وليس تسجيلًا بشريًا،
          وتقييم المحادثة يعتمد على النص المسموع دون درجة نطق صوتي وهمية.
        </p>
      </section>
    </div>
  );
}
