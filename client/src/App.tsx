import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import {
  Bell, BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight,
  BadgeCheck, Flame, NotebookPen, ShieldCheck,
  GraduationCap, Home, Layers, LifeBuoy, ListChecks, Lock, Menu, Mic, Play, RotateCcw, Shuffle,
  Search, Sparkles, Stethoscope, Trophy, UserRound, Volume2, Wallet, X
} from "lucide-react";
import {
  ListenBtn, ProgressBar, QuizRunner, VoiceRecorder, seededShuffle, speak, todayStr, type QuizQ,
} from "./ui";
import {
  WhatsAppChannelLink, accountStatusAr, levelName,
  type AccountSection, type PageId, type Platform, type PlatformProps
} from "./shared";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields";
import type { Actions } from "../../server/src/actions";
import { AuthPage, VerifyEmailStep } from "./AuthJourney";

import {
  AboutPage, AcademicPage, AccountPage, ExamsPage, FeesPage,
  HomeworkPage, KidsPage, PhonicsPage, TeacherPage, TermsPage,
} from "./Platform";
import { TasahilPage } from "./Tasahil";
import { ConsentGate } from "./Support";
import { AcademyCards, BasicAcademyPage, DeepPage, ReferralsPage } from "./Academies";
import { VerifyCertificatePage } from "./Certificates";
import { CustomExamsPanel } from "./ExamsCustom";
import {
  LESSONS, LEVELS, SKILL_AR, UNIT_TITLES, setLessonsData,
  type Lesson, type LevelId,
} from "./curriculum";
const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type Page = PageId;


function streakOf(days: string[]): number {
  const set = new Set(days);
  const d = new Date();
  const fmt = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  if (!set.has(fmt(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (set.has(fmt(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}


function lessonQuiz(lesson: Lesson): QuizQ[] {
  const qs: QuizQ[] = lesson.words.map((wd, i) => {
    const others = lesson.words.filter((_, j) => j !== i).map((x) => x.ar);
    const options = seededShuffle([wd.ar, ...others.slice(0, 3)], lesson.id + wd.en);
    return { q: `ما معنى «${wd.en}»؟`, options, answer: options.indexOf(wd.ar), speakText: wd.en };
  });
  qs.push({ q: lesson.exercise.q, options: lesson.exercise.options, answer: lesson.exercise.answer });
  return qs;
}

const levelMeta = (id: LevelId) => LEVELS.find((l) => l.id === id) ?? LEVELS[0]!;


const emptyPlatform: Platform = {
  isOwner: false, viewerIsOwner: false, me: null, configs: [], payments: [], subscriptions: [], notifications: [],
  favorites: [], customTerms: [], classes: [], attendance: [], assignments: [], submissions: [],
  examResults: [], certificates: [], students: [], audit: [],
  paymentMethods: [], levelPrices: [], coupons: [],
  settings: {
    whatsappChannelUrl: "", certificatesEnabled: true, discountPercent: 10, discountDays: 90,
    maxDiscountAmount: null, combinable: false, emailFrom: "", emailProvider: "",
    smsProvider: "", whatsappBusinessStatus: "",
    whatsappChannelName: "منصة باشمهندس التعليمية 🎓", supportWhatsapp: "",
    emailDomainVerified: false, whatsappBusinessNumber: "",
    whatsappPhoneNumberId: "", whatsappTemplateNamespace: "",
    whatsappConnected: false, assistantEnabled: true,
    assistantName: "مساعد باشمهندس الذكي",
  },
  notificationPrefs: {
    educational: true, subscriptionPayment: true,
    announcementsOffers: true, marketing: false,
  },
  templates: [], deliveries: [], assessments: [], examAttempts: [], gatewayEvents: [],
  adminRoomUnread: 0, lessonOverrides: [],
  access: {
    status: "registered", activeLevels: [], allAccess: false, currentLevel: "A1",
    activationDate: null, expirationDate: null, graceUntil: null,
    durationDays: null, remainingDays: 0, completedLevels: [],
    nextLevel: null, hasPendingPayment: false,
    journeyStatus: "registered", canEnterPlatform: false, everActivated: false,
  },
  offers: {
    enabled: true, welcomePercent: 50, welcomeDays: 18, welcomeValidityDays: 18, postPercent: 0,
    stackingAllowed: false, eligibleLevels: ["KIDS", "A1", "A2", "B1", "B2", "C1", "C2", "MED", "TASAHIL", "DEEP"],
    fullPriceSdg: 40000, fullPriceUsd: null,
    mine: {
      state: "guest", postDiscountActive: false, offerExpiresAt: null, welcomeStartsAt: null,
      welcomeExpiresAt: null, remainingDays: 0, reasonAr: "",
    },
  },
  deep: {
    discountEnabled: true, discountPercent: 69, eligible: false,
    reasonAr: "سجّل دخولك لمعرفة أهليتك", priceSdg: 100000, durationDays: 90,
    areas: 17, lessons: 102,
  },
  referral: {
    enabled: true, target: 7, baseUrl: "", code: "", codeStatus: "",
    visits: 0, registered: 0, approved: 0, remaining: 7, availableRewards: 0,
  },
  ai: { dailyLimit: 30, usedToday: 0, remainingToday: 30, mode: "auto" },
  journey: null,
  authSettings: {
    termsVersion: "1", termsText: "", privacyText: "",
    emailProviderState: "not_configured", emailProviderNoteAr: "",
  },
  academicPolicy: {
    homeworkGating: true, homeworkPassMark: 70, homeworkRequireWriting: true,
    homeworkRequireSpeaking: false, homeworkMinutes: 20, minutesPerDay: 45,
    stageAssessmentMark: 70,
    skillMinimums: { grammar: 60, vocabulary: 60, reading: 60, listening: 60, writing: 50, speaking: 50, pronunciation: 60 },
    sectionMinimum: 50, prepDays: 3, examWindowDays: 7, examMinutes: 60,
    maxExamAttempts: 3, retakeCooldownDays: 3, supplementaryFeeSdg: null,
    supplementaryValidityDays: 14, supplementaryMaxAttempts: 2,
    certificatesEnabled: true, rewardsEnabled: true,
  },
};

export function App() {
  const queryClient = useQueryClient();
  const [token, setTokenState] = useState<string | undefined>(() => {
    try {
      return localStorage.getItem("bash-token")
        ?? sessionStorage.getItem("bash-token") ?? undefined;
    } catch { return undefined; }
  });
  const setToken = (t: string | undefined, remember = true) => {
    setTokenState(t);
    try {
      localStorage.removeItem("bash-token");
      sessionStorage.removeItem("bash-token");
      // «تذكرني»: تخزين دائم؛ بدونها جلسة المتصفح فقط وتنتهي بإغلاقه
      if (t) (remember ? localStorage : sessionStorage).setItem("bash-token", t);
    } catch { /* ignore */ }
  };
  // فتح الرابط: شاشة تحميل قصيرة ثابتة في index.html، ثم الواجهة
  // الخارجية مباشرة برة المنصة تمامًا (مرحبًا بك + تسجيل الدخول /
  // إنشاء حساب جديد) — لا هيكل منصة ولا قوائم ولا أكاديميات ولا
  // أسعار. الحل الجذري: حتى مالك المنصة يبدأ من هذه الواجهة مثل
  // الطالب، ولا يدخل الإدارة والمنصة الداخلية إلا بضغطه صراحة زر
  // دخول الإدارة الظاهر له وحده؛ فلا يعود يرى الواجهة الداخلية فور
  // فتح الرابط. الدروس والتقدم لا تُطلب إلا بجلسة طالب مكتملة
  // الإجراءات أو بعد دخول الإدارة الصريح.
  const [verifyCode] = useState<string>(() => {
    try {
      return (new URLSearchParams(window.location.search).get("verify") ?? "")
        .trim().slice(0, 80);
    } catch { return ""; }
  });
  // زمن ظهور واجهة الدخول من بدء فتح الرابط حتى أول رسم فعلي
  const [entryMs] = useState(() => Math.round(performance.now()));
  // ضغطة الطالب على واجهة الدخول الثابتة في index.html قبل جاهزية
  // التطبيق (تسجيل الدخول / إنشاء حساب / الدعم) تُحفظ في
  // sessionStorage وتُنفَّذ هنا فورًا، فلا يضغط مرتين على اتصال بطيء.
  const [entryIntent] = useState<"login" | "register" | "support" | null>(() => {
    try {
      const v = sessionStorage.getItem("bash-entry-intent");
      sessionStorage.removeItem("bash-entry-intent");
      return v === "login" || v === "register" || v === "support" ? v : null;
    } catch { return null; }
  });
  // زائر جديد يرى إنشاء الحساب أولًا؛ من سجّل قبلًا على هذا الجهاز
  // يرى تسجيل الدخول وبريده جاهزًا
  const [authMode, setAuthMode] = useState<"login" | "register">(() => {
    if (entryIntent === "login" || entryIntent === "register") return entryIntent;
    try { return localStorage.getItem("bashmohandes-last-email") ? "login" : "register"; }
    catch { return "register"; }
  });
  // الواجهة الخارجية أولًا دائمًا عند فتح الرابط بلا جلسة طالب:
  // «welcome» شاشة مرحبًا بك بزرّي تسجيل الدخول وإنشاء حساب جديد،
  // و«auth» نموذج الدخول/إنشاء الحساب — وكلتاهما برة المنصة تمامًا.
  const [entryView, setEntryView] = useState<"welcome" | "auth">(
    entryIntent === "login" || entryIntent === "register" ? "auth" : "welcome");
  // دخول الإدارة الصريح للمالك وحده من الواجهة الخارجية؛ لا يُحفظ
  // أبدًا، فكل فتح جديد للرابط يبدأ من الواجهة الخارجية من جديد
  const stateQ = useQuery({
    queryKey: ["state", token ?? ""], queryFn: () => api.getState({ token }),
    enabled: Boolean(token), staleTime: 10000,
  });
  const platformQ = useQuery({
    queryKey: ["platform", token ?? ""],
    queryFn: () => api.getPlatform({ token, ownerEntry: false }),
    // الزائر على واجهة الدخول لا يحتاج تحديثًا كل دقيقة يستهلك
    // اتصاله الضعيف؛ الاستطلاع للمسجل فقط لتصله حالة اعتماده
    // وإشعاراته، والزائر تُحدَّث بياناته عند عودته للصفحة.
    refetchInterval: token ? 60000 : false,
    staleTime: token ? 10000 : 60000,
  });
  // الدروس لا تُطلب أصلًا قبل أن يستحقها الطالب (اشتراك مفعّل أو
  // معلم أو مالك): طالب التأكيد والدفع لا ينزّل حمولة دروس لن
  // يراها، ويبدأ الجلب تلقائيًا لحظة تفعيل اشتراكه.
  const platformData = platformQ.data;
  const canFetchLessons = Boolean(token && platformData && (
    platformData.isOwner
    || platformData.me?.role === "teacher"
    || platformData.access.activeLevels.length > 0
  ));
  const lessonsQ = useQuery({
    queryKey: ["lessons", token ?? ""], queryFn: () => api.getLessons({ token }),
    enabled: canFetchLessons, staleTime: 300000,
  });
  if (lessonsQ.data) setLessonsData(lessonsQ.data.lessons as Lesson[]);
  const platform: Platform = platformQ.data ?? emptyPlatform;
  const [page, setPage] = useState<Page>(verifyCode ? "verify" : "home");
  const [incomingRef] = useState<string>(() => {
    try {
      const clean = (new URLSearchParams(window.location.search).get("ref") ?? "")
        .trim().toUpperCase().slice(0, 16);
      if (clean) localStorage.setItem("bashmohandes-ref", clean);
      return clean || localStorage.getItem("bashmohandes-ref") || "";
    } catch { return ""; }
  });
  const refTracked = useRef("");
  const [lessonId, setLessonId] = useState<string>("");
  const [levelFilter, setLevelFilter] = useState<LevelId | "ALL">("ALL");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [homeworkLessonId, setHomeworkLessonId] = useState<string | null>(null);
  const [accountSection, setAccountSection] = useState<AccountSection>("dashboard");
  const [payLevel, setPayLevel] = useState<LevelId | undefined>(undefined);
  const [payNonce, setPayNonce] = useState(0);
  const [accountNonce, setAccountNonce] = useState(0);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setDrawerOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  const applyState = (st: State) => queryClient.setQueryData(["state", token ?? ""], st);
  const completeMut = useMutation({
    mutationFn: (a: { lessonId: string; score: number; total: number }) =>
      api.completeLesson({ ...a, token, day: todayStr() }),
    onSuccess: applyState,
  });
  const cardMut = useMutation({
    mutationFn: (a: { word: string; known: boolean }) => api.setCard({ ...a, token, day: todayStr() }),
    onSuccess: applyState,
  });
  const placementMut = useMutation({
    mutationFn: (a: { answers: number[] }) => api.submitPlacement({ ...a, token, day: todayStr() }),
    onSuccess: (r) => applyState(r.state),
  });
  const resetMut = useMutation({ mutationFn: () => api.resetProgress({ token }), onSuccess: applyState });

  useEffect(() => {
    if (!incomingRef || refTracked.current === incomingRef || platform.me) return;
    refTracked.current = incomingRef;
    let visitor = "";
    try {
      visitor = localStorage.getItem("bashmohandes-visitor") ?? "";
      if (!visitor) {
        visitor = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
        localStorage.setItem("bashmohandes-visitor", visitor);
      }
    } catch { visitor = "anonymous-visitor"; }
    void api.trackReferralVisit({ code: incomingRef, visitorKey: visitor }).catch(() => undefined);
  }, [incomingRef, platform.me]);
  const state: State = stateQ.data ?? { lessons: [], cards: [], activityDays: [], placementLevel: null, placementScore: null };
  const doneMap = useMemo(() => new Map(state.lessons.map((l) => [l.lessonId, l])), [state.lessons]);
  const completedCount = state.lessons.filter((l) => l.completed).length;
  const knownCount = state.cards.filter((c) => c.known).length;
  const streak = streakOf(state.activityDays);
  const unlockedLevels = useMemo(() => new Set(platform.access.activeLevels),
    [platform.access.activeLevels]);
  const isStaff = platform.isOwner || platform.me?.role === "teacher";
  const isActiveStudent = Boolean(platform.me) && !isStaff && platform.access.activeLevels.length > 0;
  const canLearn = isStaff || isActiveStudent;
  // طالب لم يُفعَّل اشتراكه قط: لا لوحة حساب ولا منصة داخلية قبل اعتماد
  // الدفع — رحلة اختيار الكورس والدفع وصفحات تعريف الأكاديميات والدعم فقط.
  // من فُعّل سابقًا وانتهى يحتفظ بحسابه وتقدمه ويُوجَّه للتجديد.
  const checkoutGated = Boolean(platform.me) && platform.me?.role !== "teacher"
    && !platform.access.canEnterPlatform;
  // تأكيد البريد برة المنصة مع التسجيل: حساب بريدو لسه ما تأكد ما بيدخل
  // المنصة ولا لوحة حسابو ولا اختيار الكورس — تجيهو مباشرة صفحة «أدخل
  // الرمز الذي أُرسل إلى بريدك الإلكتروني»، وبعد التوثيق ينتقل فورًا
  // لاختيار الكورس والدفع.
  const emailPending = Boolean(platform.me)
    && platform.me?.emailVerificationStatus !== "verified";
  // بلا جلسة طالب = الواجهة الخارجية فقط، حتى
  // لو كان المشاهد مالك المنصة (isOwner لا تصبح صحيحة إلا بعد ضغطه
  // زر دخول الإدارة ووصول بيانات الإدارة من الخادم)
  const isGuest = !platform.me && !platform.isOwner;
  // الدروس الواصلة من الخادم مصرّح بها أصلًا؛ القفل الوحيد هنا واجب الدرس السابق
  const isLocked = (lesson: Lesson) =>
    !isStaff && Boolean(lesson.lockedReason?.includes("واجب"));

  const openLesson = (id: string) => { setLessonId(id); setPage("lesson"); window.scrollTo({ top: 0 }); };
  const go = (p: Page) => { setPage(p); window.scrollTo({ top: 0 }); };
  const openHomework = (id: string) => { setHomeworkLessonId(id); setPage("homework"); window.scrollTo({ top: 0 }); };
  const openAccount = (section: AccountSection) => {
    setAccountSection(section);
    setAccountNonce((n) => n + 1);
    setPage("account");
    window.scrollTo({ top: 0 });
  };
  // زر الدفع داخل أي كورس: صفحة الدفع مباشرة والكورس مختار فيها
  const goPay = (level: LevelId) => {
    setPayLevel(level);
    setPayNonce((n) => n + 1);
    setPage("fees");
    window.scrollTo({ top: 0 });
  };
  const platformProps = { platform, token, setToken, go, goPay, openLesson, unlockedLevels, openHomework };

  // جلسة صالحة = دخول مباشر دون مطالبة بتسجيل الدخول؛ انتهاء الجلسة أو
  // تسجيل الخروج = عودة لواجهة الدخول. لا تظهر بيانات طالب قبل التحقق.
  const wasAuthedRef = useRef(false);
  const staleTokenClearedRef = useRef("");
  useEffect(() => {
    if (!platformQ.data) return;
    if (platform.me || platform.isOwner) {
      wasAuthedRef.current = true;
    } else if (wasAuthedRef.current) {
      // خروج أو انتهاء جلسة أو خروج المالك للإدارة: الواجهة الخارجية
      // (مرحبًا بك + تسجيل الدخول / إنشاء حساب) مباشرة
      wasAuthedRef.current = false;
      setEntryView("welcome");
      setAuthMode("login");
      setPage("home");
    } else if (token && staleTokenClearedRef.current !== token) {
      // رمز محفوظ لم يعد صالحًا: يُمسح وتبقى الواجهة الخارجية ظاهرة
      staleTokenClearedRef.current = token;
      setToken(undefined);
      setEntryView("welcome");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [platformQ.data, platform.me, platform.isOwner, token]);

  // أول ما يتوثق البريد (بالرمز أو يدويًا من الإدارة) والطالب واقف في
  // صفحة التأكيد: يدخل مباشرة لاختيار الكورس والدفع دون خطوات إضافية
  const wasEmailPendingRef = useRef<boolean | null>(null);
  useEffect(() => {
    if (!platformQ.data) return;
    if (wasEmailPendingRef.current === true && !emailPending && platform.me) {
      setPage("home");
      window.scrollTo({ top: 0 });
    }
    wasEmailPendingRef.current = emailPending;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [platformQ.data, emailPending]);

  // قياس أداء حقيقي مجهول الهوية مرة واحدة في الجلسة: زمن ظهور واجهة
  // الدخول وزمن وصول بيانات المنصة، لمراقبة الأداء في لوحة الإدارة.
  const perfReportedRef = useRef(false);
  useEffect(() => {
    if (perfReportedRef.current || (!platformQ.data && !platformQ.error)) return;
    perfReportedRef.current = true;
    try {
      if (sessionStorage.getItem("bash-perf-reported")) return;
      sessionStorage.setItem("bash-perf-reported", "1");
    } catch { /* ignore */ }
    void api.reportEntryTiming({
      entryMs, platformMs: platformQ.data ? Math.round(performance.now()) : null,
      guest: !token,
    }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [platformQ.data, platformQ.error]);

  const nextLesson = useMemo(() => {
    const pref = state.placementLevel as LevelId | null;
    const ordered = pref
      ? [...LESSONS.filter((l) => l.level === pref), ...LESSONS.filter((l) => l.level !== pref)]
      : LESSONS;
    return ordered.find((l) => !doneMap.get(l.id)?.completed) ?? LESSONS[0];
  }, [doneMap, state.placementLevel]);

  const nav: { id: Page; label: string; icon: React.ReactNode }[] = [
    { id: "home", label: isGuest ? "الرئيسية" : checkoutGated ? "إتمام الاشتراك" : canLearn ? "لوحة حسابي" : "حسابي وحالتي", icon: <Home size={16} /> },
    { id: "academies", label: "الأكاديميات", icon: <GraduationCap size={16} /> },
    ...(isGuest
      ? [{ id: "fees" as Page, label: "الدورات والأسعار والعروض", icon: <Wallet size={16} /> }] : []),
    { id: "account", label: checkoutGated ? "حالة اشتراكي" : platform.me ? "حسابي" : "دخول / إنشاء حساب", icon: <UserRound size={16} /> },
    { id: "verify", label: "التحقق من شهادة · Verify Certificate", icon: <BadgeCheck size={16} /> },
    { id: "about", label: "الدعم والشكاوى", icon: <LifeBuoy size={16} /> },
    ...(platform.me?.role === "teacher"
      ? [{ id: "teacher" as Page, label: "لوحة المعلم", icon: <UsersIcon /> }] : []),
  ];
  const unreadCount = platform.notifications.filter((n) => !n.isRead).length;
  const navById = new Map(nav.map((n) => [n.id, n]));
  const navGroups: { title: string; ids: Page[] }[] = [
    { title: "المنصة", ids: ["home", "academies"] as Page[] },
    { title: "حسابي", ids: ["fees", "account"] as Page[] },
    { title: "التحقق والدعم", ids: ["verify", "about"] as Page[] },
    ...(platform.me?.role === "teacher"
      ? [{ title: "التدريس", ids: (["teacher"] as Page[]).filter((id) => navById.has(id)) }]
      : []),
  ].map((g) => ({ ...g, ids: g.ids.filter((id) => navById.has(id)) }))
    .filter((g) => g.ids.length > 0);
  const pageTitle = page === "verify" ? "Verify Certificate · التحقق من صحة الشهادة"
    : page === "lesson" ? "درس تعليمي"
    : page === "basic" ? "أكاديمية الإنجليزية الأساسية"
    : page === "tasahil" ? "أكاديمية تساهيل العلمي"
    : page === "deep" ? "أكاديمية الإنجليزية العميقة"
    : page === "fees" ? (isGuest ? "الدورات والأسعار والعروض" : "اشتراكي ومدفوعاتي")
    : page === "levels" || page === "homework" || page === "phonics" || page === "kids"
      || page === "terms" || page === "vocab" || page === "grammar" || page === "quizzes"
      || page === "speaking" || page === "exams" || page === "academic" || page === "progress"
      ? "أكاديمية الإنجليزية الأساسية"
    : navById.get(page)?.label ?? "باشمهندس التعليمية";
  const renderNav = (_dark: boolean, onNavigate?: () => void) => (
    <nav aria-label="أقسام المنصة" className="grid gap-4">
      {navGroups.map((group) => {
        const open = openGroups[group.title] ?? true;
        return (
          <div key={group.title}>
            <button type="button" aria-expanded={open}
              onClick={() => setOpenGroups((g) => ({ ...g, [group.title]: !open }))}
              className="flex w-full items-center justify-between rounded-xl px-3 py-1 text-xs font-black uppercase tracking-wide text-[var(--dim)]">
              {group.title}
              <ChevronDown size={15} className={`transition-transform ${open ? "" : "-rotate-90"}`} />
            </button>
            {open && (
              <div className="mt-1 grid gap-0.5">
                {group.ids.map((id) => {
                  const item = navById.get(id);
                  if (!item) return null;
                  const active = page === id || (page === "lesson" && id === "levels");
                  return (
                    <button key={id} type="button" aria-current={active ? "page" : undefined}
                      onClick={() => { if (id === "account") openAccount("dashboard"); else go(id); onNavigate?.(); }}
                      className={`flex min-h-12 w-full items-center gap-3 rounded-2xl border-2 px-3.5 py-2.5 text-start font-black transition active:translate-y-[2px] ${
                        active
                          ? "border-[var(--good)] bg-[var(--good-soft)] text-[var(--text)]"
                          : "border-transparent text-[var(--dim)] hover:bg-[var(--bg)] hover:text-[var(--text)]"}`}>
                      <span className={`shrink-0 ${active ? "text-[var(--good)]" : ""}`}>{item.icon}</span>
                      <span className="flex-1">{item.label}</span>
                      {id === "account" && unreadCount > 0 && (
                        <span className="rounded-full bg-[var(--coral)] px-2 py-0.5 text-xs font-black text-white">{unreadCount}</span>
                      )}
                      {active && <ChevronLeft size={16} className="shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
  const unread = platform.notifications.filter((n) => !n.isRead).length;
  const currentLesson = LESSONS.find((l) => l.id === lessonId) ?? LESSONS[0];

  const bottomNav: { id: Page; label: string; icon: React.ReactNode }[] = [
    { id: "home", label: isGuest ? "الرئيسية" : checkoutGated ? "اشتراكي" : "لوحتي", icon: <Home size={20} /> },
    { id: "academies", label: "الأكاديميات", icon: <GraduationCap size={20} /> },
    ...(isGuest
      ? [{ id: "fees" as Page, label: "الأسعار", icon: <Wallet size={20} /> }] : []),
    { id: "account", label: checkoutGated ? "حالتي" : platform.me ? "حسابي" : "دخول", icon: <UserRound size={20} /> },
  ];

  const allowedPages = new Set<Page>(nav.map((n) => n.id));
  // واجهات الأكاديميات وصفحة الإحالات متاحة للتصفح؛ المحتوى المدفوع مقفل على الخادم
  // الاشتراك والمدفوعات والإحالات أقسام داخل حسابي للطالب المسجل،
  // وتبقى صفحاتها المباشرة مسموحًا بها لأزرار المنصة والبحث
  for (const id of ["academies", "basic", "tasahil", "deep", "referrals", "fees", "verify"] as Page[]) allowedPages.add(id);
  if (checkoutGated) {
    // قبل تفعيل الاشتراك: تعريف الأكاديميات والكورسات وإتمام الشراء والدعم
    // فقط — لا إحالات ولا لوحة حساب ولا محتوى داخلي، ولو برابط مباشر
    allowedPages.delete("referrals");
  }
  if (canLearn) {
    for (const id of ["lesson", "levels", "homework", "academic", "phonics", "kids",
      "terms", "vocab", "grammar", "quizzes", "speaking", "exams", "progress"] as Page[]) {
      allowedPages.add(id);
    }
  }
  if (platform.me && !canLearn && platform.access.canEnterPlatform) allowedPages.add("placement");
  const pageAllowed = allowedPages.has(page);

  /* ================= حاجز الدخول وإنشاء الحساب =================
     الحاجز لا يُزال إلا بعد إكمال جميع مراحل الإجراءات المطلوبة:
     إنشاء الحساب أو تسجيل الدخول ← تأكيد البريد الإلكتروني ← اختيار
     الكورس ← مراجعة الطلب ← الدفع ← اعتماد الإدارة ← تفعيل الاشتراك.
     قبل اكتمالها كلها لا هيكل منصة ولا قوائم ولا تصفح أكاديميات ولا
     لوحة حساب: شاشات مستقلة برة المنصة فقط، وكل خطوة محفوظة في الحساب
     فيرجع الطالب لنفس خطوته مهما خرج وعد. الاستثناء الوحيد صفحة
     التحقق من شهادة برابط QR — مستقلة أيضًا وبلا أي تنقل داخل المنصة،
     ولا تعرض بيانات حساب. وحتى مالك المنصة يبدأ من الواجهة الخارجية
     مثل الطالب ولا يدخل الإدارة إلا بضغطه زر دخول الإدارة الظاهر له
     وحده — هذا هو سبب ظهور الواجهة الداخلية له سابقًا فور فتح الرابط
     وتم إلغاؤه جذريًا في الواجهة والخادم معًا. المعلم الموثّق، ومن
     فُعّل اشتراكه سابقًا (ولو انتهى ويحتاج تجديدًا)، أكملوا إجراءاتهم. */
  if (page === "verify") {
    return (
      <div dir="rtl" className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <main className="mx-auto max-w-3xl px-4 pb-safe">
          <VerifyCertificatePage initialCode={verifyCode} />
          <p className="py-8 text-center">
            <button type="button"
              onClick={() => setPage("home")}
              className="font-black text-[var(--good)] underline">
              {platform.me || platform.isOwner ? "رجوع إلى المنصة" : "رجوع إلى تسجيل الدخول / إنشاء حساب"}
            </button>
          </p>
        </main>
      </div>
    );
  }

  // بلا جلسة طالب: الواجهة الخارجية برة المنصة
  // تمامًا — شاشة «مرحبًا بك في باشمهندس التعليمية» بزرّي تسجيل
  // الدخول وإنشاء حساب جديد أولًا، ثم نموذج الدخول/إنشاء الحساب
  // برة المنصة أيضًا. لا قوائم ولا أكاديميات ولا أسعار ولا تصفح قبل
  // إكمال الإجراءات، ولا انتظار لبيانات الخادم لعرض الواجهة.
  if (isGuest) {
    // جلسة محفوظة وبياناتها لم تصل بعد: تحميل قصير برة المنصة بدل
    // وميض واجهة الترحيب أمام طالب مسجل أصلًا، ثم حسابه مباشرة.
    if (token && !platformQ.data && !platformQ.error) {
      return (
        <div dir="rtl" className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
          <SafeAreaTopScrim backgroundColor="var(--bg)" />
          <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col items-center justify-center px-5 py-10 pb-safe text-center">
            <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-[26px] bg-white/10 text-[var(--chalk)] ring-2 ring-[var(--chalk)]/60 shadow-[0_6px_0_rgba(0,0,0,.28)]">
              <GraduationCap size={44} />
            </span>
            <p className="en mt-5 text-[13px] font-bold uppercase tracking-[0.18em] text-white/70">
              Baashmohandis Educational Platform
            </p>
            <h1 className="mt-2 text-4xl font-black leading-snug">
              مرحباً بك في<br />باشمهندس التعليمية
            </h1>
            <p className="mt-6 flex items-center gap-2 font-bold text-[var(--dim)]" role="status">
              <span className="inline-block h-5 w-5 shrink-0 animate-spin rounded-full border-[3px] border-[var(--border)] border-t-[var(--good)]" aria-hidden="true" />
              جارٍ فتح حسابك…
            </p>
          </main>
        </div>
      );
    }
    if (entryView === "welcome") {
      return (
        <ExternalWelcome platform={platform} initialSupportOpen={entryIntent === "support"}
          onLogin={() => { setAuthMode("login"); setEntryView("auth"); window.scrollTo({ top: 0 }); }}
          onRegister={() => { setAuthMode("register"); setEntryView("auth"); window.scrollTo({ top: 0 }); }} />
      );
    }
    return (
      <div dir="rtl" className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <main className="mx-auto max-w-3xl px-4 pb-safe">
          <AuthPage key={authMode} {...platformProps} initialMode={authMode}
            onBack={() => { setEntryView("welcome"); window.scrollTo({ top: 0 }); }} />
          <p className="mx-auto max-w-xl pb-10 pt-2 text-center text-sm font-bold leading-relaxed text-[var(--dim)]">
            بعد إنشاء الحساب وتأكيد بريدك واختيار كورسك والدفع واعتماد
            الإدارة وتفعيل اشتراكك في تخصصك المحدد، تُفتح لك المنصة
            كاملة من الداخل. قبل اكتمال الإجراءات يبقى حاجز الدخول
            قائمًا وخطوتك محفوظة في حسابك.
          </p>
        </main>
      </div>
    );
  }

  // حاجز تأكيد البريد: لا دورات ولا شراء ولا دفع ولا منصة قبل إدخال الرمز
  if (emailPending && platform.me) {
    return (
      <div dir="rtl" className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <main className="mx-auto max-w-2xl px-4 pb-safe">
          <VerifyEmailStep {...platformProps} onVerified={() => setPage("fees")} />
        </main>
      </div>
    );
  }

  // حماية المحتوى: صفحات الدفع والحساب والاختبارات والإدارة حماية مشددة،
  // والدروس علامة مائية خفيفة مع السماح بلقطات محدودة للمراجعة الشخصية
  const protectionMode: "none" | "lesson" | "strict" =
    ["account", "fees", "exams", "homework", "teacher", "referrals"].includes(page)
      ? "strict"
      : canLearn ? "lesson" : "none";

  return (
    <div dir="rtl" className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <ContentProtection mode={protectionMode} page={page} token={token}
        studentTag={platform.me ? `BASH-${platform.me.id.slice(0, 6).toUpperCase()}` : "BASH-ADMIN"} />

      {/* الشريط الجانبي — كمبيوتر */}
      <aside className="fixed inset-y-0 start-0 z-40 hidden w-72 flex-col overflow-y-auto border-e-2 border-[var(--border)] bg-[var(--surface)] lg:flex">
        <div className="p-5 pb-2 pt-safe">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--board)] text-white shadow-[0_4px_0_rgba(0,0,0,.25)]">
              <GraduationCap size={26} />
            </span>
            <div className="min-w-0">
              <p className="text-[17px] font-black leading-snug">باشمهندس التعليمية</p>
              <p className="en text-[11px] leading-snug text-[var(--dim)]">Bashmohandes Educational Platform</p>
            </div>
          </div>
          <div className="mt-4 rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] p-3.5">
            <p className="font-black">{platform.me ? platform.me.name : platform.isOwner ? "مالك المنصة" : "زائر"}</p>
            <p className="mt-0.5 text-sm text-[var(--dim)]">
              {platform.me
                ? `${platform.me.role === "teacher" ? "معلم" : "طالب"} · ${levelName(platform.access.currentLevel)} · ${accountStatusAr[platform.access.status] ?? platform.access.status}`
                : platform.isOwner ? "إدارة المنصة وغرفتها الخاصة" : "مدرسة مغلقة باشتراك — تصفح المستويات والأسعار"}
            </p>
            {canLearn && (
              <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[var(--amber-soft)] px-2.5 py-0.5 text-sm font-black">
                <Flame size={15} className="text-[var(--coral)]" /> سلسلة تعلم {streak} {streak === 1 ? "يوم" : "أيام"}
                {platform.access.remainingDays !== null && !isStaff ? ` · متبقي ${platform.access.remainingDays} يومًا` : ""}
              </p>
            )}
          </div>
        </div>
        <div className="flex-1 px-3 py-3">{renderNav(false)}</div>
        <div className="grid gap-2 p-4 pb-safe">
          <WhatsAppChannelLink platform={platform} />
        </div>
      </aside>

      {/* القائمة الجانبية — هاتف */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="قائمة أقسام المنصة">
          <button type="button" aria-label="إغلاق القائمة" onClick={() => setDrawerOpen(false)}
            className="absolute inset-0 h-full w-full bg-black/55" />
          <div className="absolute inset-y-0 start-0 flex w-[85vw] max-w-xs flex-col overflow-y-auto bg-[var(--surface)] shadow-2xl">
            <div className="flex items-center justify-between p-4 pb-2 pt-safe">
              <div>
                <p className="text-lg font-black">باشمهندس التعليمية</p>
                <p className="text-sm text-[var(--dim)]">{platform.me ? platform.me.name : "أطفال · كبار Pre-A1 وA1–C2 · مصطلحات مهنية"}</p>
              </div>
              <button type="button" aria-label="إغلاق" onClick={() => setDrawerOpen(false)}
                className="rounded-full border border-[var(--border)] p-2 active:scale-95 transition"><X size={19} /></button>
            </div>
            <div className="flex-1 px-3 py-2">{renderNav(false, () => setDrawerOpen(false))}</div>
            <div className="grid gap-2 p-4 pb-safe">
              <WhatsAppChannelLink platform={platform} />
            </div>
          </div>
        </div>
      )}

      <div className="lg:ps-72">
        <header className="sticky top-0 z-30 border-b-2 border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur pt-safe">
          <div className="mx-auto flex max-w-6xl items-center gap-2 px-3 py-2.5 sm:px-4">
            <button type="button" aria-label="فتح قائمة الأقسام" onClick={() => setDrawerOpen(true)}
              className="flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] shadow-[0_3px_0_var(--border)] transition active:translate-y-[2px] active:shadow-none lg:hidden">
              <Menu size={20} />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate font-black leading-tight">{pageTitle}</p>
              <p className="truncate text-xs text-[var(--dim)] lg:hidden">باشمهندس التعليمية</p>
            </div>
            {canLearn && <span className="hidden items-center gap-1 rounded-full bg-[var(--amber-soft)] px-3 py-1.5 text-sm font-black sm:inline-flex" title="سلسلة أيام التعلم">
              <Flame size={16} className="text-[var(--coral)]" /> {streak} {streak === 1 ? "يوم" : "أيام"}
            </span>}
            <button type="button" aria-label="بحث في المنصة" onClick={() => setSearchOpen(true)}
              className="flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] shadow-[0_3px_0_var(--border)] transition active:translate-y-[2px] active:shadow-none">
              <Search size={20} />
            </button>
            <button type="button" aria-label={unread > 0 ? `الإشعارات، ${unread} غير مقروء` : "الإشعارات"}
              onClick={() => openAccount(platform.me ? "notifications" : "dashboard")}
              className="relative flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] shadow-[0_3px_0_var(--border)] transition active:translate-y-[2px] active:shadow-none">
              <Bell size={20} />
              {unread > 0 && (
                <span className="absolute -top-1.5 -end-1.5 rounded-full bg-[var(--coral)] px-1.5 py-0.5 text-[11px] font-black leading-none text-white">{unread}</span>
              )}
            </button>
            <button type="button" aria-label="الدعم والشكاوى" onClick={() => go("about")}
              className="inline-flex min-h-11 items-center gap-2 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 font-black shadow-[0_3px_0_var(--border)] transition active:translate-y-[2px] active:shadow-none">
              <LifeBuoy size={18} />
              <span className="hidden md:inline">الدعم والشكاوى</span>
            </button>
            <button type="button" onClick={() => openAccount("dashboard")}
              className="inline-flex min-h-11 items-center gap-2 rounded-2xl bg-[var(--board)] px-4 py-2.5 font-black text-white shadow-[0_3px_0_rgba(0,0,0,.28)] transition hover:brightness-110 active:translate-y-[2px] active:shadow-none">
              <UserRound size={18} />
              <span className="hidden sm:inline">{platform.me ? platform.me.name.split(" ")[0] : "دخول / تسجيل"}</span>
            </button>
          </div>
        </header>

      {searchOpen && (
        <GlobalSearch platform={platform} token={token} canLearn={canLearn}
          close={() => setSearchOpen(false)}
          go={(p) => { setSearchOpen(false); go(p); }}
          openLesson={(id) => { setSearchOpen(false); openLesson(id); }} />
      )}
      {platform.me && <ConsentGate token={token} />}
      <main className="mx-auto max-w-6xl px-4 pb-28 lg:pb-16">
        {platformQ.isPending && !platformQ.data ? (
          <div className="grid gap-4 pt-6" aria-label="جارٍ تجهيز المنصة">
            <div className="h-36 animate-pulse rounded-[24px] bg-[var(--surface)]" />
            <div className="grid grid-cols-2 gap-4">
              <div className="h-28 animate-pulse rounded-[24px] bg-[var(--surface)]" />
              <div className="h-28 animate-pulse rounded-[24px] bg-[var(--surface)]" />
            </div>
            <p className="text-center text-sm font-bold text-[var(--dim)]">لحظات ونجهّز لك المنصة…</p>
          </div>
        ) : platformQ.error && !platformQ.data ? (
          <div className="py-16 text-center">
            <p className="font-bold">تعذّر تحميل بيانات المنصة.</p>
            <button type="button" onClick={() => { void platformQ.refetch(); }} className="mt-4 rounded-full bg-[var(--board)] px-5 py-2 font-bold text-[#fdf6df]">حاول مرة أخرى</button>
          </div>
        ) : (
          <>
            {!pageAllowed && <AccessGate {...platformProps} />}
            {pageAllowed && page === "home" && (
              !canLearn ? (
                <>
                  {platform.journey && platform.journey.step !== "complete" && (
                    <section className="mt-5 flex flex-wrap items-center gap-3 rounded-[24px] border-2 border-[var(--chalk)] bg-[var(--amber-soft)] p-4"
                      aria-label="استئناف رحلة التسجيل">
                      <ShieldCheck size={22} className="shrink-0 text-[var(--good)]" />
                      <div className="min-w-0 flex-1">
                        <p className="font-black">رحلة تسجيلك محفوظة — أكمل من حيث توقفت</p>
                        <p className="text-sm leading-relaxed text-[var(--dim)]">
                          {platform.journey.step === "verify_email"
                            ? "خطوتك الحالية: تأكيد بريدك الإلكتروني."
                            : platform.journey.step === "profile"
                              ? "خطوتك الحالية: استكمال بياناتك الشخصية."
                              : platform.journey.step === "under_review"
                                ? "دفعك قيد مراجعة الإدارة — تابع حالته من رحلة التسجيل."
                                : "اختيارك وبياناتك محفوظة، ولا تحتاج إعادة التسجيل."}
                        </p>
                      </div>
                      <button type="button" onClick={() => openAccount("journey")}
                        className="min-h-12 rounded-2xl bg-[var(--board)] px-6 py-3 font-black text-white shadow-[0_4px_0_rgba(0,0,0,.28)] transition active:translate-y-[2px] active:shadow-none">
                        إكمال رحلة التسجيل
                      </button>
                    </section>
                  )}
                  <AnnouncementBanner {...platformProps} onNotifications={() => openAccount("notifications")} />
                  <StatusDashboard {...platformProps} />
                  <AcademyCards {...platformProps} />
                </>
              ) : lessonsQ.isPending && canFetchLessons && !lessonsQ.data ? (
                <>
                  <AnnouncementBanner {...platformProps} onNotifications={() => openAccount("notifications")} />
                  <StudentStatusStrip {...platformProps} />
                  <AcademyCards {...platformProps} />
                  <p className="mt-4 text-center text-sm font-bold text-[var(--dim)]" role="status">
                    جارٍ تجهيز دروسك…
                  </p>
                </>
              ) : nextLesson ? (
                <>
                  <AnnouncementBanner {...platformProps} onNotifications={() => openAccount("notifications")} />
                  <StudentStatusStrip {...platformProps} />
                  <AcademyCards {...platformProps} />
                  <HomePage state={state} completedCount={completedCount} knownCount={knownCount} streak={streak}
                    nextLesson={nextLesson} doneMap={doneMap} openLesson={openLesson} go={go}
                    unlockedLevels={unlockedLevels} isOwner={platform.isOwner}
                    setLevelFilter={(l) => { setLevelFilter(l); go("levels"); }} />
                </>
              ) : (
                <StatusDashboard {...platformProps} />
              )
            )}
            {pageAllowed && page === "levels" && (
              <LevelsPage doneMap={doneMap} openLesson={openLesson} levelFilter={levelFilter} setLevelFilter={setLevelFilter}
                isLocked={isLocked} policy={platform.academicPolicy} />
            )}
            {pageAllowed && page === "lesson" && currentLesson && (isLocked(currentLesson) ? (
              <LockedLesson lesson={currentLesson} {...platformProps} />
            ) : (
              <LessonPlayer key={lessonId} lesson={currentLesson}
                best={doneMap.get(lessonId)} saving={completeMut.isPending}
                saveError={completeMut.error instanceof Error ? completeMut.error.message : null}
                onFinish={(score, total) => completeMut.mutate({ lessonId, score, total })}
                openLesson={openLesson} go={go} openHomework={openHomework} />
            ))}
            {pageAllowed && page === "phonics" && <PhonicsPage {...platformProps} />}
            {pageAllowed && page === "kids" && <KidsPage {...platformProps} />}
            {pageAllowed && page === "terms" && <TermsPage {...platformProps} />}
            {pageAllowed && page === "academies" && <AcademyCards {...platformProps} />}
            {pageAllowed && page === "basic" && <BasicAcademyPage {...platformProps} />}
            {pageAllowed && page === "tasahil" && <TasahilPage platform={platform} token={token} go={go} goPay={goPay} />}
            {pageAllowed && page === "deep" && <DeepPage {...platformProps} />}
            {pageAllowed && page === "referrals" && <ReferralsPage {...platformProps} />}
            {pageAllowed && page === "fees" && (
              <FeesPage {...platformProps} initialLevel={payLevel} payNonce={payNonce} />)}
            {pageAllowed && page === "account" && (
              <AccountPage key={`${accountSection}-${accountNonce}-${authMode}`} {...platformProps} state={state}
                initialSection={accountSection} homeworkLessonId={homeworkLessonId}
                authMode={authMode} />
            )}
            {pageAllowed && page === "homework" && <HomeworkPage {...platformProps} initialLessonId={homeworkLessonId} />}
            {pageAllowed && page === "academic" && <AcademicPage {...platformProps} />}
            {pageAllowed && page === "exams" && (
              <><ExamsPage {...platformProps} /><CustomExamsPanel token={token} /></>
            )}
            {pageAllowed && page === "teacher" && <TeacherPage {...platformProps} />}
            {pageAllowed && page === "about" && <AboutPage {...platformProps} />}
            {pageAllowed && page === "vocab" && (
              <VocabPage state={state} onMark={(word, known) => cardMut.mutate({ word, known })} />
            )}
            {pageAllowed && page === "grammar" && <GrammarPage openLesson={openLesson} />}
            {pageAllowed && page === "quizzes" && <QuizzesPage doneMap={doneMap} openLesson={openLesson} go={go} />}
            {pageAllowed && page === "speaking" && <SpeakingPage />}
            {pageAllowed && page === "placement" && (
              <PlacementPage token={token} saving={placementMut.isPending}
                onSave={(answers) => placementMut.mutate({ answers })}
                result={placementMut.data ? { level: placementMut.data.level, score: placementMut.data.score, total: placementMut.data.total } : null}
                savedLevel={state.placementLevel} go={go} goPay={goPay} />
            )}
            {pageAllowed && page === "progress" && (
              <ProgressPage state={state} doneMap={doneMap} streak={streak} openLesson={openLesson} go={go}
                onReset={() => resetMut.mutate()} resetting={resetMut.isPending} />
            )}
          </>
        )}
      </main>
      <footer className="border-t border-[var(--border)] pb-24 lg:pb-safe">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-5 text-sm font-bold text-[var(--dim)]">
          <span>باشمهندس التعليمية · Bashmohandes Educational Platform</span>
          <button type="button" onClick={() => go("verify")} className="underline">Verify Certificate · التحقق من شهادة</button>
          <button type="button" onClick={() => go("about")} className="underline">الدعم والشكاوى</button>
          <WhatsAppChannelLink platform={platform} className="font-black text-[#128c4b] underline" />
          <span className="ms-auto">الأساسيات · تساهيل العلمي · الإنجليزية العميقة</span>
        </div>
      </footer>
      </div>

      {/* شريط التنقل السفلي — هاتف */}
      <nav aria-label="التنقل الرئيسي" className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-[var(--border)] bg-[var(--surface)]/97 backdrop-blur pb-safe lg:hidden">
        <div className="grid" style={{ gridTemplateColumns: `repeat(${bottomNav.length}, minmax(0,1fr))` }}>
          {bottomNav.map((item) => {
            const active = page === item.id || (page === "lesson" && item.id === "levels");
            return (
              <button key={item.id} type="button" aria-current={active ? "page" : undefined}
                onClick={() => { if (item.id === "account") openAccount("dashboard"); else go(item.id); }}
                className={`relative flex min-h-[60px] flex-col items-center justify-center gap-0.5 py-1.5 text-xs font-black transition active:scale-95 ${active ? "text-[var(--good)]" : "text-[var(--dim)]"}`}>
                <span className={`flex h-8 w-14 items-center justify-center rounded-full transition ${active ? "bg-[var(--good-soft)]" : ""}`}>{item.icon}</span>
                {item.label}
                {item.id === "account" && unread > 0 && (
                  <span className="absolute top-1 ms-8 rounded-full bg-[var(--coral)] px-1.5 py-0.5 text-[10px] font-black leading-none text-white">{unread}</span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

/* ================= الواجهة الخارجية =================
   أول ما يظهر عند فتح الرابط، برة المنصة تمامًا: لا شريط علوي ولا
   قائمة جانبية ولا تنقل سفلي ولا أكاديميات ولا أسعار. زرّا تسجيل
   الدخول وإنشاء حساب جديد يقودان لنماذج برة المنصة أيضًا، وبعد
   إنشاء الحساب تأكيد البريد، ثم اختيار الكورس والدفع، ثم انتظار
   اعتماد الإدارة وتفعيل الاشتراك في التخصص المحدد، وعندها فقط
   تُفتح المنصة من الداخل. مالك المنصة يبدأ من هنا مثل الطالب
   ويرى وحده زر دخول الإدارة الصريح. */
function ExternalWelcome(props: {
  platform: Platform;
  initialSupportOpen?: boolean;
  onLogin: () => void; onRegister: () => void;
}) {
  const [supportOpen, setSupportOpen] = useState(Boolean(props.initialSupportOpen));
  const supportWhatsapp = props.platform.settings.supportWhatsapp;
  const hasChannel = Boolean(props.platform.settings.whatsappChannelUrl);
  return (
    <div dir="rtl" className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col items-center justify-center px-4 py-8 pb-safe text-center sm:px-6">
        <section className="bash-hero w-full rounded-[32px] px-5 py-9 sm:px-10">
        <span className="flex h-20 w-20 items-center justify-center rounded-[26px] bg-[var(--board)] text-[var(--chalk)] shadow-[0_6px_0_rgba(0,0,0,.28)]">
          <GraduationCap size={44} />
        </span>
        <p className="en mt-5 text-[13px] font-bold uppercase tracking-[0.18em] text-[var(--dim)]">
          Baashmohandis Educational Platform
        </p>
        <h1 className="mt-2 text-4xl font-black leading-snug">
          مرحباً بك في<br />باشمهندس التعليمية
        </h1>
        <p className="mt-3 text-lg font-bold text-white/85">ابدأ رحلتك التعليمية الآن</p>
        <p className="en mt-1.5 text-[15px] font-black tracking-wide text-[var(--chalk)]" dir="ltr">
          Learn English. Master Your Field. Build Your Future.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2" aria-label="أكاديميات المنصة">
          <span className="rounded-full bg-white/12 px-4 py-2 font-black text-white ring-1 ring-white/25">
            الأساسيات <span className="en" dir="ltr">Pre-A1 · A1–C2</span>
          </span>
          <span className="rounded-full bg-white/12 px-4 py-2 font-black text-white ring-1 ring-white/25">تساهيل العلمي</span>
          <span className="rounded-full bg-white/12 px-4 py-2 font-black text-white ring-1 ring-white/25">الإنجليزية العميقة</span>
        </div>

        <div className="bash-gold-line mx-auto mt-7 w-40" aria-hidden="true" />
        <div className="mx-auto mt-6 grid w-full max-w-md gap-3">
          <button type="button" onClick={props.onLogin}
            className="min-h-[60px] w-full rounded-2xl bg-white px-6 py-4 text-xl font-black text-[var(--board)] shadow-[0_5px_0_rgba(0,0,0,.3)] transition hover:brightness-105 active:translate-y-[3px] active:shadow-none">
            تسجيل الدخول
          </button>
          <button type="button" onClick={props.onRegister}
            className="min-h-[60px] w-full rounded-2xl bg-[var(--chalk)] px-6 py-4 text-xl font-black text-[#241a02] shadow-[0_5px_0_rgba(0,0,0,.3)] transition hover:brightness-105 active:translate-y-[3px] active:shadow-none">
            إنشاء حساب جديد
          </button>
          {/* زر غرفة الإدارة للمالك وحده: الخادم يرسل viewerIsOwner
              فقط عندما يكون المشاهد مالك المنصة فعلًا، فلا يراه
              الطلاب ولا الزوار على الرابط العام أبدًا. وُضع هنا لأن
              جزء #/admin قد يُحذف عند فتح الرابط من داخل التطبيق،
              فيبقى للمالك طريق مضمون لغرفته من نفس الواجهة. */}
          {props.platform.viewerIsOwner && (
            <button type="button"
              onClick={() => { window.location.hash = "#/admin"; }}
              className="flex min-h-[60px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[var(--board)] bg-[var(--surface)] px-6 py-4 text-xl font-black text-[var(--board)] shadow-[0_5px_0_rgba(0,0,0,.18)] transition hover:brightness-105 active:translate-y-[3px] active:shadow-none">
              <ShieldCheck size={24} className="shrink-0" />
              غرفة الإدارة
              <span className="en text-sm tracking-wide" dir="ltr">BAASHMOHANDIS ADMIN</span>
            </button>
          )}
        </div>

        <p className="mx-auto mt-6 max-w-md font-bold leading-relaxed text-white/80">
          إنشاء الحساب ← تأكيد البريد الإلكتروني ← اختيار الكورس ودفع
          الرسوم ← اعتماد الإدارة وتفعيل اشتراكك في تخصصك المحدد ←
          دخول المنصة من الداخل.
        </p>
        </section>

        <button type="button" aria-expanded={supportOpen}
          onClick={() => setSupportOpen(!supportOpen)}
          className="mt-5 inline-flex items-center gap-2 text-lg font-black text-[var(--text)] underline-offset-4 transition active:scale-95">
          <LifeBuoy size={20} className="text-[var(--good)]" /> الدعم والشكاوى
        </button>
        {supportOpen && (
          <section aria-label="الدعم والشكاوى" className="mt-3 w-full rounded-[24px] border-2 border-[var(--border)] bg-[var(--surface)] p-5 text-start">
            <p className="font-bold leading-relaxed text-[var(--dim)]">
              للمساعدة في إنشاء الحساب أو تأكيد البريد أو الدفع، تواصل مع
              إدارة المنصة عبر قناة الواتساب الرسمية
              {supportWhatsapp
                ? <> أو رقم دعم الواتساب: <b className="en text-[var(--text)]" dir="ltr">{supportWhatsapp}</b></>
                : ""}.
              وبعد إنشاء حسابك تجد قسم الدعم والشكاوى داخل حسابك لمتابعة طلبك.
            </p>
            {hasChannel && (
              <div className="mt-4">
                <WhatsAppChannelLink platform={props.platform} />
              </div>
            )}
          </section>
        )}

        <p className="mt-8 flex items-center justify-center gap-2 font-bold leading-relaxed text-[var(--dim)]">
          <ShieldCheck size={18} className="shrink-0 text-[var(--good)]" />
          دروس تفاعلية · واجبات وامتحانات · شهادات إتمام · حسابك محمي ومستقل
        </p>

        {/* تعريف عام بالمدرسة للزوار قبل أي تسجيل: من نحن، ماذا ندرّس،
            وكيف يعمل الاشتراك — صفحة مدرسة حقيقية لا بوابة دخول عارية. */}
        <section aria-label="عن منصة باشمهندس التعليمية وأكاديمياتها"
          className="mt-10 w-full text-start">
          <h2 className="text-center text-2xl font-black">عن المنصة وأكاديمياتها</h2>
          <p className="mt-3 text-center font-bold leading-relaxed text-[var(--dim)]">
            باشمهندس التعليمية مدرسة سودانية إلكترونية لتعليم اللغة الإنجليزية
            للأطفال والكبار والجامعيين والمهنيين، بدروس تفاعلية وواجبات
            وامتحانات وشهادات إتمام، ومتابعة آلية لتقدم كل طالب داخل حسابه.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <article className="bash-card rounded-[24px] border-2 border-[var(--border)] border-t-8 border-t-[var(--good)] bg-[var(--surface)] p-5">
              <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--good-soft)] text-[var(--good)]"><BookOpen size={24} /></span>
              <h3 className="font-black text-[var(--good)]">
                أكاديمية الأساسيات <span className="en" dir="ltr">Pre-A1 · A1–C2</span>
              </h3>
              <p className="mt-2 leading-relaxed text-[var(--dim)]">
                الإنجليزية العامة من الصفر حتى الإتقان، مع قسم خاص للأطفال
                وتدريب على النطق والصوتيات، مستوى بعد مستوى حتى شهادة الإتمام.
              </p>
            </article>
            <article className="bash-card rounded-[24px] border-2 border-[var(--border)] border-t-8 border-t-sky-500 bg-[var(--surface)] p-5">
              <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--sky-soft)] text-sky-600"><Stethoscope size={24} /></span>
              <h3 className="font-black">أكاديمية تساهيل العلمي</h3>
              <p className="mt-2 leading-relaxed text-[var(--dim)]">
                إنجليزية جامعية وتخصصية لطلاب الكليات والمعاهد: مصطلحات
                مهنية ودروس في تخصصك، منها الهندسة الطبية الحيوية وغيرها.
              </p>
            </article>
            <article className="bash-card rounded-[24px] border-2 border-[var(--border)] border-t-8 border-t-[var(--chalk)] bg-[var(--surface)] p-5">
              <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--amber-soft)] text-amber-600"><Sparkles size={24} /></span>
              <h3 className="font-black">أكاديمية الإنجليزية العميقة</h3>
              <p className="mt-2 leading-relaxed text-[var(--dim)]">
                تعمق في اللغة للمتقدمين: كتابة ومناظرة وبحث ومشاريع مرحلية
                بتقييم ومراجعة، لمن تجاوز الأساسيات ويريد الإتقان.
              </p>
            </article>
          </div>
        </section>

        <section aria-label="كيف يعمل الاشتراك في المنصة"
          className="mt-8 w-full rounded-[24px] border-2 border-[var(--border)] bg-[var(--surface)] p-5 text-start sm:p-6">
          <h2 className="text-center text-2xl font-black">كيف يعمل الاشتراك؟</h2>
          <ol className="mt-4 grid gap-3 font-bold leading-relaxed">
            <li className="flex items-start gap-3"><span className="bash-step-num" aria-hidden="true">1</span><span>أنشئ حسابك ببريدك الإلكتروني واختر كلمة مرور خاصة بحسابك في المنصة، ثم أكّد بريدك بالرمز الذي يصلك عليه.</span></li>
            <li className="flex items-start gap-3"><span className="bash-step-num" aria-hidden="true">2</span><span>اختر الأكاديمية والمستوى، وراجع طلبك والسعر النهائي قبل أي دفع.</span></li>
            <li className="flex items-start gap-3"><span className="bash-step-num" aria-hidden="true">3</span><span>ادفع الرسوم بالتحويل عبر البنك أو المحفظة المتاحة عندك، وأرفق صورة إشعار التحويل في حسابك.</span></li>
            <li className="flex items-start gap-3"><span className="bash-step-num" aria-hidden="true">4</span><span>تراجع إدارة المنصة إشعارك، وعند اعتماد الدفع يُفعَّل اشتراكك في تخصصك المحدد وتُفتح لك المنصة من الداخل.</span></li>
          </ol>
          <p className="mt-4 rounded-2xl bg-[var(--amber-soft)] p-4 font-bold leading-relaxed">
            تنبيه أمان: كلمة المرور التي تنشئها هنا خاصة بحسابك في منصة
            باشمهندس التعليمية فقط. لا نطلب أبدًا كلمة مرور بنكك أو محفظتك،
            ولا رمز تحقق بنكي، ولا بيانات دخول أي خدمة أخرى — ومن يطلبها
            باسم المنصة فهو محتال، فلا تشاركها مع أحد.
          </p>
        </section>

        <section aria-label="شروط الاستخدام وسياسة الخصوصية"
          className="mt-8 grid w-full gap-3 text-start">
          <details className="rounded-[24px] border-2 border-[var(--border)] bg-[var(--surface)] p-5">
            <summary className="cursor-pointer font-black">شروط الاستخدام</summary>
            <p className="mt-3 leading-relaxed text-[var(--dim)]">
              {props.platform.authSettings.termsText}
            </p>
          </details>
          <details className="bash-card rounded-[24px] border-2 border-[var(--border)] bg-[var(--surface)] p-5">
            <summary className="cursor-pointer font-black">سياسة الخصوصية</summary>
            <p className="mt-3 leading-relaxed text-[var(--dim)]">
              {props.platform.authSettings.privacyText}
            </p>
          </details>
        </section>

        <footer className="mt-10 w-full pb-2 text-center">
          <div className="bash-gold-line mx-auto w-40" aria-hidden="true" />
          <p className="mt-4 font-black">باشمهندس التعليمية</p>
          <p className="en mt-1 text-sm font-bold text-[var(--dim)]" dir="ltr">
            Learn English. Master Your Field. Build Your Future.
          </p>
        </footer>
      </main>
    </div>
  );
}

/* حماية المحتوى التعليمي قدر ما يسمح به المتصفح: منع قائمة النقر بالزر
   الأيمن واختصارات الطباعة والحفظ في الصفحات المحمية، وتعطيل التحديد
   والنسخ في الصفحات المشددة (دفع/حساب/اختبارات/إدارة)، وعلامة مائية
   متحركة خفيفة بمعرف جزئي للطالب. داخل الدرس يُسمح بلقطات محدودة
   للمراجعة الشخصية مع بقاء العلامة المائية. المتصفح لا يمنع كل لقطات
   الشاشة، فهذه وسائل ردع وتتبع وتسجيل محاولات، لا منع مطلق. */
function ContentProtection(props: {
  mode: "none" | "lesson" | "strict"; page: string; token?: string; studentTag: string;
}) {
  const [notice, setNotice] = useState("");
  const lastReport = useRef<Record<string, number>>({});
  const { mode, page, token } = props;
  useEffect(() => {
    if (mode === "none") return;
    document.body.classList.add("content-protected");
    if (mode === "strict") document.body.classList.add("content-protected-strict");
    const report = (kind: "context_menu" | "print" | "save_page" | "copy" | "view_source") => {
      const nowMs = Date.now();
      if (nowMs - (lastReport.current[kind] ?? 0) < 600000) return;
      lastReport.current[kind] = nowMs;
      void api.reportContentProtectionEvent({ token, kind, page }).catch(() => undefined);
    };
    const warn = (kind: Parameters<typeof report>[0]) => {
      report(kind);
      setNotice(mode === "strict"
        ? "هذه الصفحة محمية: لا يُسمح بتصويرها أو نسخ محتواها أو طباعته، وسُجلت المحاولة."
        : "محتوى الدرس محمي بعلامة مائية تحمل معرفك. لقطة محدودة لمراجعتك الشخصية مسموحة، ونشر المحتوى أو نسخه ممنوع.");
      window.setTimeout(() => setNotice(""), 4500);
    };
    const inField = (e: Event) =>
      (e.target as HTMLElement | null)?.closest?.("input, textarea, [data-allow-copy]") != null;
    const onContextMenu = (e: MouseEvent) => {
      if (inField(e)) return;
      e.preventDefault();
      warn("context_menu");
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === "p") { e.preventDefault(); warn("print"); }
      else if (key === "s") { e.preventDefault(); warn("save_page"); }
      else if (key === "u") { e.preventDefault(); warn("view_source"); }
      else if ((key === "c" || key === "x") && mode === "strict" && !inField(e)) {
        e.preventDefault(); warn("copy");
      }
    };
    const onCopy = (e: ClipboardEvent) => {
      if (mode !== "strict" || inField(e)) return;
      e.preventDefault();
      warn("copy");
    };
    const onBeforePrint = () => warn("print");
    document.addEventListener("contextmenu", onContextMenu);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("copy", onCopy);
    document.addEventListener("cut", onCopy);
    window.addEventListener("beforeprint", onBeforePrint);
    return () => {
      document.body.classList.remove("content-protected", "content-protected-strict");
      document.removeEventListener("contextmenu", onContextMenu);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("cut", onCopy);
      window.removeEventListener("beforeprint", onBeforePrint);
    };
  }, [mode, page, token]);
  if (mode === "none") return null;
  const marks = Array.from({ length: 24 }, (_, i) => i);
  return (
    <>
      <div aria-hidden="true" className="content-watermark">
        <div className="content-watermark-grid">
          {marks.map((i) => (
            <span key={i} className="en" dir="ltr">{props.studentTag}</span>
          ))}
        </div>
      </div>
      {notice && (
        <p role="alert" className="fixed inset-x-4 bottom-safe-offset-24 z-[60] mx-auto max-w-md rounded-2xl border-2 border-[var(--chalk)] bg-[var(--surface)] p-4 text-center font-black shadow-2xl lg:bottom-8">
          {notice}
        </p>
      )}
    </>
  );
}

function GlobalSearch(props: {
  platform: Platform; token?: string; canLearn: boolean;
  close: () => void; go: (p: Page) => void; openLesson: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim();
  // بحث الخادم بعد توقف الكتابة لحظة، لا طلبًا مع كل حرف على
  // اتصال ضعيف؛ نتائج الأقسام والدروس المحلية تظهر فورًا.
  const [debouncedQ, setDebouncedQ] = useState("");
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQ(q), 350);
    return () => window.clearTimeout(t);
  }, [q]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") props.close(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const tasahilQ = useQuery({
    queryKey: ["global-search-tasahil", props.token ?? "", debouncedQ],
    queryFn: () => api.searchTasahil({ token: props.token, query: debouncedQ }),
    enabled: debouncedQ.length >= 2,
  });
  const sections: { label: string; hint: string; page: Page }[] = [
    { label: "Basic English Academy — الأساسيات", hint: "أكاديمية", page: "basic" as Page },
    { label: "Tasahil Scientific Academy — تساهيل العلمي", hint: "أكاديمية", page: "tasahil" as Page },
    { label: "Deep English Academy — الإنجليزية العميقة", hint: "أكاديمية", page: "deep" as Page },
    { label: props.platform.me ? "اشتراكي ومدفوعاتي" : "الدورات والأسعار والعروض", hint: "قسم", page: "fees" as Page },
    { label: "حسابي", hint: "قسم", page: "account" as Page },
    { label: "الدعم والشكاوى", hint: "قسم", page: "about" as Page },
    ...(props.canLearn ? ([
      { label: "واجباتي الإلزامية", hint: "الأساسيات", page: "homework" },
      { label: "الأصوات والنطق Phonics", hint: "الأساسيات", page: "phonics" },
      { label: "المصطلحات المهنية", hint: "الأساسيات", page: "terms" },
      { label: "الاختبارات النهائية", hint: "الأساسيات", page: "exams" },
    ] as { label: string; hint: string; page: Page }[]) : []),
  ].filter((x) => !q || x.label.toLowerCase().includes(q.toLowerCase()));
  const lessons = props.canLearn && q.length >= 2
    ? LESSONS.filter((l) => `${l.titleAr} ${l.titleEn} ${l.level}`.toLowerCase()
        .includes(q.toLowerCase())).slice(0, 8)
    : [];
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="بحث في المنصة">
      <button type="button" aria-label="إغلاق البحث" onClick={props.close}
        className="absolute inset-0 h-full w-full bg-black/55" />
      <div className="absolute inset-x-3 top-[max(1rem,env(safe-area-inset-top))] mx-auto max-w-2xl rounded-[24px] border-2 border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xl sm:inset-x-6">
        <div className="flex items-center gap-2">
          <label className="relative flex-1">
            <span className="sr-only">ابحث عن أكاديمية أو درس أو قسم أو مصطلح</span>
            <Search size={20} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
            <input {...FIELDS.searchTasahil.query} autoFocus value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث: أكاديمية، درس، كلية، مصطلح… مثال Calibration"
              className="min-h-[56px] w-full rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] py-3 pe-4 ps-12 text-base font-bold outline-none focus:border-[var(--good)]" />
          </label>
          <button type="button" aria-label="إغلاق" onClick={props.close}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-[var(--border)] active:scale-95 transition">
            <X size={20} />
          </button>
        </div>
        <div className="mt-3 grid max-h-[65vh] gap-1 overflow-y-auto">
          {sections.map((x) => (
            <button key={x.label} type="button" onClick={() => props.go(x.page)}
              className="flex min-h-12 items-center gap-3 rounded-2xl px-4 py-2.5 text-start font-black transition hover:bg-[var(--bg)] active:scale-[.99]">
              <span className="flex-1">{x.label}</span>
              <span className="text-xs font-bold text-[var(--dim)]">{x.hint}</span>
            </button>
          ))}
          {lessons.map((l) => (
            <button key={l.id} type="button" onClick={() => props.openLesson(l.id)}
              className="flex min-h-12 items-center gap-3 rounded-2xl px-4 py-2.5 text-start font-bold transition hover:bg-[var(--bg)] active:scale-[.99]">
              <span className="flex-1">{l.titleAr} <span className="en text-[var(--dim)]" dir="ltr">{l.titleEn}</span></span>
              <span className="text-xs font-black text-[var(--dim)]">درس {l.level}</span>
            </button>
          ))}
          {q.length >= 2 && (tasahilQ.data?.results ?? []).slice(0, 8).map((r, i) => (
            <button key={`${r.kind}-${i}`} type="button" onClick={() => props.go("tasahil")}
              className="min-h-12 rounded-2xl px-4 py-2.5 text-start transition hover:bg-[var(--bg)] active:scale-[.99]">
              <span className="block font-black">{r.titleAr || r.titleEn}
                {r.titleEn && r.titleAr ? <span className="en text-[var(--dim)]" dir="ltr"> {r.titleEn}</span> : null}
              </span>
              <span className="block text-xs font-bold text-[var(--dim)]">{r.pathAr}</span>
            </button>
          ))}
          {q.length >= 2 && debouncedQ === q && sections.length === 0 && lessons.length === 0
            && !tasahilQ.isFetching && (tasahilQ.data?.results.length ?? 0) === 0 && (
            <p className="p-3 font-bold text-[var(--dim)]">لا نتائج مطابقة — جرّب كلمة أخرى بالعربية أو الإنجليزية.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function UsersIcon() {
  return <GraduationCap size={16} />;
}

function AccessGate(props: PlatformProps) {
  return (
    <div className="pt-10">
      <div className="mx-auto max-w-xl rounded-3xl border-2 border-[var(--border)] bg-[var(--surface)] p-8 text-center shadow-sm">
        <Lock size={44} className="mx-auto text-[var(--coral)]" />
        <h1 className="mt-3 text-2xl font-black">هذا القسم لطلاب المنصة المفعّلين</h1>
        <p className="mt-2 leading-relaxed text-[var(--dim)]">
          باشمهندس التعليمية مدرسة إلكترونية مغلقة باشتراك. الدروس والواجبات والاختبارات والمحتوى التعليمي
          لا تظهر للزوار ولا للحسابات غير المفعّلة، والتحقق يتم على الخادم في كل طلب.
          {props.platform.me
            ? ` حالة حسابك الآن: ${accountStatusAr[props.platform.access.status] ?? props.platform.access.status}.`
            : ""}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={() => props.go(props.platform.me ? "fees" : "account")}
            className="min-h-12 rounded-2xl bg-[var(--board)] px-6 py-3 font-black text-white shadow-[0_4px_0_rgba(0,0,0,.28)] transition active:translate-y-[2px] active:shadow-none">
            {props.platform.me ? "إكمال الاشتراك والدفع" : "إنشاء حساب والاشتراك الآن"}
          </button>
          <button type="button" onClick={() => props.go("fees")}
            className="min-h-12 rounded-2xl border-2 border-[var(--border)] px-6 py-3 font-black transition active:translate-y-[2px]">
            المستويات والأسعار
          </button>
          <button type="button" onClick={() => props.go("home")}
            className="min-h-12 rounded-2xl border-2 border-[var(--border)] px-6 py-3 font-black transition active:translate-y-[2px]">
            الصفحة الرئيسية
          </button>
        </div>
      </div>
    </div>
  );
}

function AnnouncementBanner(props: PlatformProps & { onNotifications: () => void }) {
  const qc = useQueryClient();
  const latest = props.platform.notifications.find(
    (n) => !n.isRead && (n.category === "announcement" || n.kind === "announcement"));
  const readMut = useMutation({
    mutationFn: () => api.markNotificationsRead({ token: props.token }),
    onSuccess: () => { void qc.invalidateQueries(); },
  });
  if (!latest) return null;
  return (
    <section className="mt-5 flex flex-wrap items-center gap-3 rounded-[24px] border-2 border-[var(--good)] bg-[var(--good-soft)] p-4"
      aria-label="إعلان مهم">
      <Bell size={20} className="shrink-0 text-[var(--good)]" />
      <div className="min-w-0 flex-1">
        <p className="font-black">{latest.title}</p>
        <p className="text-sm leading-relaxed text-[var(--dim)]">{latest.body}</p>
      </div>
      <button type="button" onClick={props.onNotifications}
        className="font-black text-[var(--good)] underline">كل إشعاراتي</button>
      <button type="button" aria-label="إخفاء الإعلان" disabled={readMut.isPending}
        onClick={() => readMut.mutate()}
        className="rounded-full border border-[var(--border)] bg-[var(--surface)] p-2 active:scale-95 transition">
        <X size={16} />
      </button>
    </section>
  );
}

// تنبيه صغير غير مزعج فقط عند قرب انتهاء الاشتراك؛ التفاصيل في اشتراكي ومدفوعاتي
function StudentStatusStrip(props: PlatformProps) {
  const a = props.platform.access;
  if (props.platform.isOwner || props.platform.me?.role === "teacher") return null;
  if (a.remainingDays === null || a.remainingDays > 7) return null;
  return (
    <section className="mt-5 flex flex-wrap items-center gap-3 rounded-[24px] border-2 border-[var(--chalk)] bg-[var(--amber-soft)] p-4"
      aria-label="تنبيه قرب انتهاء الاشتراك">
      <Bell size={19} className="shrink-0 text-[var(--coral)]" />
      <p className="min-w-0 flex-1 font-bold">
        {a.allAccess ? "وصولك الشامل" : "اشتراكك"} سينتهي بعد {a.remainingDays} أيام
        {a.expirationDate ? ` (${a.expirationDate.slice(0, 10)})` : ""}. تقدمك ونتائجك محفوظة دائمًا.
      </p>
      <button type="button" onClick={() => props.go("fees")}
        className="font-black text-[var(--good)] underline">اشتراكي ومدفوعاتي</button>
    </section>
  );
}

// لوحة الطالب المسجل بلا اشتراك مفعّل: حالته وخطوته التالية فقط، بلا أسعار
// ولا عروض في المنتصف — كل ذلك داخل قسم اشتراكي ومدفوعاتي باختياره.
function StatusDashboard(props: PlatformProps) {
  const { platform } = props;
  const a = platform.access;
  const headline: Record<string, string> = {
    registered: `مرحبًا ${platform.me?.name ?? ""} — حسابك جاهز`,
    pending_payment: "بانتظار الدفع — خطوة واحدة وتفعّل حسابك",
    pending_verification: "طلبك بانتظار تأكيد الدفع",
    expired: "انتهى اشتراكك — حسابك وتقدمك محفوظان",
    frozen: "اشتراكك مجمّد — حسابك وتقدمك محفوظان",
    completed: "تهانينا! أكملت مستواك بنجاح 🎓",
    suspended: "حسابك موقوف من الإدارة",
    active: "اشتراكك مفعّل",
  };
  const body: Record<string, string> = {
    registered: "افتح قسم «اشتراكي ومدفوعاتي» لاختيار دورتك والدفع. لا يُفتح أي محتوى تعليمي قبل اعتماد الإدارة للدفع وتفعيل الاشتراك.",
    pending_payment: "عندما تقرر، أكمل الدفع من قسم «اشتراكي ومدفوعاتي» وارفع الإيصال أو الرقم المرجعي، وسيصلك إشعار فور اعتماد الإدارة وتفعيل حسابك.",
    pending_verification: "وصل طلب دفعك إلى الإدارة وهو قيد المراجعة. فور الاعتماد يُفعّل حسابك ويبدأ عدّ أيام الاشتراك من يوم التفعيل كيوم أول، ويصلك إشعار هنا وعلى قنواتك الموافق عليها.",
    expired: "توقف وصولك إلى الدورات المنتهية، لكن دروسك المكتملة ودرجاتك وشهاداتك وتقدمك لم تُحذف. تفاصيل الانتهاء والتجديد وشراء دورة جديدة داخل قسم «اشتراكي ومدفوعاتي».",
    frozen: "يمكنك رؤية حسابك وإشعاراتك وسجلّك وتقدمك، والمحتوى المدفوع مقفل مؤقتًا. إعادة التفعيل من قسم «اشتراكي ومدفوعاتي» أو بتواصلك مع الدعم.",
    completed: "سجلّك ونتائجك وشهاداتك محفوظة، والمستوى التالي متاح للتسجيل من قسم «اشتراكي ومدفوعاتي» — ولا يُفتح إلا بعد دفع رسومه واعتماد الإدارة.",
    suspended: "يمكنك رؤية حسابك وإشعاراتك وسجلّك، لكن المحتوى التعليمي مقفل. تواصل مع دعم المنصة لمعرفة سبب الإيقاف ورفعه.",
    active: "افتح أكاديميتك أسفله وأكمل دروسك.",
  };
  return (
    <div className="pt-5">
      <section className="overflow-hidden rounded-[28px] text-white shadow-lg"
        style={{ background: "linear-gradient(145deg, #052e22 0%, var(--board) 55%, var(--board-2) 100%)" }}>
        <div className="p-6 sm:p-9">
          <p className="inline-flex rounded-full bg-white/15 px-4 py-1.5 text-sm font-black">
            حالة الحساب: {accountStatusAr[a.status] ?? a.status}
            {a.currentLevel ? ` · ${levelName(a.currentLevel)}` : ""}
          </p>
          <h1 className="mt-4 text-3xl font-black leading-snug sm:text-4xl">
            {headline[a.status] ?? "حسابك في باشمهندس التعليمية"}
          </h1>
          <p className="mt-3 max-w-2xl text-lg leading-relaxed opacity-92">
            {body[a.status] ?? body.registered}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            {a.status !== "suspended" && (
              <button type="button" onClick={() => props.go("fees")}
                className="min-h-[56px] rounded-2xl bg-[var(--chalk)] px-8 py-3.5 text-lg font-black text-[#241a02] shadow-[0_5px_0_rgba(0,0,0,.3)] transition active:translate-y-[3px] active:shadow-none">
                اشتراكي ومدفوعاتي
              </button>
            )}
            <button type="button" onClick={() => props.go("academies")}
              className="min-h-[56px] rounded-2xl border-2 border-white/50 px-6 py-3.5 font-black transition active:translate-y-[2px]">
              استعراض الأكاديميات
            </button>
            {(a.status === "pending_payment" || a.status === "registered") && (
              <button type="button" onClick={() => props.go("placement")}
                className="min-h-[56px] rounded-2xl border-2 border-white/50 px-6 py-3.5 font-black transition active:translate-y-[2px]">
                اختبار تحديد المستوى
              </button>
            )}
            <WhatsAppChannelLink platform={platform} />
          </div>
        </div>
      </section>
    </div>
  );
}

function LockedLesson(props: { lesson: Lesson } & PlatformProps) {
  const homeworkLock = props.lesson.lockedReason?.includes("واجب");
  const expired = Boolean(props.platform.me) && props.platform.subscriptions.some(
    (s) => s.userId === props.platform.me?.id
      && s.level === props.lesson.level && s.effectiveStatus === "expired");
  return (
    <div className="pt-8">
      <div className="mx-auto max-w-xl rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center shadow-sm">
        <Lock size={44} className="mx-auto text-[var(--coral)]" />
        <h1 className="mt-3 text-2xl font-black">
          {homeworkLock ? "يفتح بعد اعتماد واجب الدرس السابق"
            : expired ? "انتهى اشتراك هذا المستوى" : "هذا الدرس ضمن مستوى مدفوع"}
        </h1>
        <p className="mt-2 leading-relaxed text-[var(--dim)]">
          درس «{props.lesson.titleAr}» من مستوى {levelName(props.lesson.level)}.
          {homeworkLock
            ? ` ${props.lesson.lockedReason} حلّ الواجب الإلزامي واعتمده أولًا؛ التعلم هنا بالإتقان لا بالمشاهدة فقط.`
            : expired
            ? " توقّف الوصول إلى دروس المستوى بعد انتهاء المدة وفترة السماح، لكن حسابك وبياناتك وتقدمك ودرجاتك محفوظة كما هي. جدّد الاشتراك أو ادفع المستوى التالي لإعادة التفعيل."
            : " ادفع رسوم المستوى بوسيلة الدفع المناسبة لبلدك، وبعد مراجعة الإدارة واعتماد الدفع يُفتح مستواك كاملًا وتبدأ مدة اشتراكك من يوم التفعيل."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          {homeworkLock && (
            <button type="button" onClick={() => props.go("homework")}
              className="rounded-full bg-[var(--coral)] px-6 py-3 font-black text-white active:scale-95 transition">
              اذهب إلى واجباتي الإلزامية
            </button>
          )}
          <button type="button" onClick={() => props.goPay ? props.goPay(props.lesson.level) : props.go("fees")}
            className="rounded-full bg-[var(--board)] px-6 py-3 font-black text-[#fdf6df] active:scale-95 transition">
            {expired ? "تجديد الاشتراك والدفع" : "الدفع وشراء هذه الدورة"}
          </button>
          {!props.platform.me && (
            <button type="button" onClick={() => props.go("account")}
              className="rounded-full border border-[var(--border)] px-5 py-3 font-bold active:scale-95 transition">إنشاء حساب / دخول</button>
          )}
          <button type="button" onClick={() => props.go("home")}
            className="rounded-full border border-[var(--border)] px-5 py-3 font-bold active:scale-95 transition">عودة للوحة مستواي</button>
        </div>
      </div>
    </div>
  );
}

type DoneMap = Map<string, State["lessons"][number]>;

function HomePage(props: {
  state: State; completedCount: number; knownCount: number; streak: number;
  nextLesson: Lesson; doneMap: DoneMap; openLesson: (id: string) => void; go: (p: Page) => void;
  setLevelFilter: (l: LevelId) => void;
  unlockedLevels: Set<string>; isOwner: boolean;
}) {
  const { state, nextLesson } = props;
  const allWords = useMemo(() => LESSONS.flatMap((l) => l.words.map((wd) => ({ ...wd, lesson: l }))), []);
  const dayIdx = allWords.length ? Math.floor(Date.now() / 86400000) % allWords.length : 0;
  const wordOfDay = allWords[dayIdx] ?? { en: "welcome", ar: "مرحبًا", pron: "وِلكَم", ex: "Welcome to Bashmohandes.", exAr: "مرحبًا بك في باشمهندس التعليمية.", lesson: nextLesson };
  const meta = levelMeta(nextLesson.level);
  const heroWord = nextLesson.words[0] ?? wordOfDay;
  const pathLevels = LEVELS.filter((lv) => lv.id !== "MED" && lv.id !== "TASAHIL" && lv.id !== "DEEP"
    && (props.isOwner || props.unlockedLevels.has(lv.id)));
  const medLevel = props.isOwner || props.unlockedLevels.has("MED")
    ? LEVELS.find((lv) => lv.id === "MED") : undefined;

  return (
    <div className="pt-5">
      {/* هيرو ودود كبير */}
      <section className="overflow-hidden rounded-[28px] border-2 border-[var(--border)] bg-[var(--surface)] shadow-[0_4px_24px_rgba(15,23,42,.07)]">
        <div className="grid items-center gap-6 p-6 sm:p-9 lg:grid-cols-[1.25fr_1fr]">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-[var(--good-soft)] px-3.5 py-1 text-sm font-black text-[var(--text)]">
              <Sparkles size={15} className="text-[var(--good)]" /> مدرسة اللغة الإنجليزية · أطفال وكبار Pre-A1 وA1–C2
            </p>
            <h1 className="mt-4 text-3xl font-black leading-snug sm:text-4xl">
              {props.completedCount === 0
                ? <>تعلّم الإنجليزية <span className="text-[var(--good)]">خطوة خطوة</span>، من أول حرف لحد الإتقان</>
                : <>أهلًا بعودتك! واصل <span className="text-[var(--good)]">من حيث وقفت</span></>}
            </h1>
            <p className="mt-3 max-w-xl text-lg leading-relaxed text-[var(--dim)]">
              دروس قصيرة بشرايح تعليمية، نطق تسمعه وتسجّله، واجب بعد كل درس، واختبارات وشهادات — بالعربية والإنجليزية معًا.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => props.openLesson(nextLesson.id)}
                className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl bg-[var(--board)] px-8 py-3.5 text-lg font-black text-white shadow-[0_5px_0_rgba(0,0,0,.28)] transition hover:brightness-110 active:translate-y-[3px] active:shadow-[0_1px_0_rgba(0,0,0,.28)]">
                <Play size={21} /> {props.completedCount === 0 ? "ابدأ أول درس في مستواك" : "تابع درسك التالي"}
              </button>
              {(
                <button type="button" onClick={() => props.go("academic")}
                  className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] px-6 py-3.5 font-black shadow-[0_4px_0_var(--border)] transition hover:border-[var(--good)] active:translate-y-[3px] active:shadow-none">
                  <Sparkles size={19} className="text-[var(--coral)]" /> لوحتي الأكاديمية
                </button>
              )}
            </div>
            <p className="mt-4 font-bold text-[var(--dim)]">
              درسك التالي: <b className="text-[var(--text)]">{nextLesson.titleAr}</b>
              <span className="en"> · {nextLesson.titleEn}</span> · {meta.nameAr} {meta.code} · {nextLesson.minutes} دقائق
            </p>
            {state.placementLevel && (
              <p className="mt-1.5 text-sm font-bold text-[var(--dim)]">
                مستواك المقترح: <b className="text-[var(--text)]">{levelMeta(state.placementLevel as LevelId).nameAr} {state.placementLevel}</b>
                {" "}({state.placementScore} من 10 عند التسجيل)
              </p>
            )}
          </div>

          {/* بطاقة كلمة الدرس التالي */}
          <div className="relative mx-auto w-full max-w-sm">
            <div className="rounded-[28px] p-6 text-white shadow-[0_10px_30px_rgba(21,128,61,.35)]"
              style={{ background: "linear-gradient(150deg, var(--board) 0%, var(--board-2) 100%)" }}>
              <p className="text-sm font-black opacity-85">كلمة من درسك التالي</p>
              <p className="en mt-2 text-5xl font-black leading-none">{heroWord.en}</p>
              <p className="mt-2.5 text-lg font-bold">{heroWord.ar} · تُنطق: {heroWord.pron}</p>
              <p className="en mt-3 leading-relaxed opacity-90">{heroWord.ex}</p>
              <p className="text-sm opacity-85">{heroWord.exAr}</p>
              <div className="mt-5"><ListenBtn text={heroWord.en} /></div>
            </div>
            <span className="en absolute -top-3 start-5 rotate-[-6deg] rounded-2xl bg-[var(--chalk)] px-3 py-1.5 font-black text-[#241a02] shadow">A1</span>
            <span className="en absolute -bottom-3 end-5 rotate-[5deg] rounded-2xl bg-[var(--surface)] px-3 py-1.5 font-black text-[var(--good)] shadow-md border-2 border-[var(--border)]">Aa · Bb · Cc</span>
          </div>
        </div>
        <div className="grid grid-cols-3 border-t-2 border-[var(--border)] bg-[var(--bg)] text-center">
          {[
            [`${props.completedCount}`, `درس مكتمل من ${LESSONS.length}`],
            [`${props.knownCount}`, "كلمة أتقنتها"],
            [`${props.streak}`, "أيام متتالية 🔥"],
          ].map(([v, l]) => (
            <div key={l} className="px-2 py-4">
              <p className="text-2xl font-black text-[var(--good)]">{v}</p>
              <p className="text-xs font-bold text-[var(--dim)] sm:text-sm">{l}</p>
            </div>
          ))}
        </div>
      </section>

      {/* روابط سريعة */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {([
          ["phonics", "الأصوات والنطق", <Volume2 key="i" size={22} />, "#16a34a"],
          ["vocab", "بطاقات المفردات", <Layers key="i" size={22} />, "#2563eb"],
          ["grammar", "مكتبة القواعد", <BookOpen key="i" size={22} />, "#9333ea"],
          ["exams", "الاختبارات النهائية", <ListChecks key="i" size={22} />, "#ea580c"],
        ] as [Page, string, React.ReactNode, string][]).map(([p, label, icon, color]) => (
          <button key={p} type="button" onClick={() => props.go(p)}
            className="flex min-h-[104px] flex-col items-center justify-center gap-2.5 rounded-[24px] border-2 border-[var(--border)] bg-[var(--surface)] p-4 font-black shadow-[0_3px_0_var(--border)] transition hover:border-[var(--good)] active:translate-y-[2px] active:shadow-none">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl text-white" style={{ background: color }}>{icon}</span>
            {label}
          </button>
        ))}
      </div>

      {/* خارطة التعلم */}
      <section className="mt-12">
        <h2 className="text-center text-2xl font-black sm:text-3xl">خارطة تعلّمك 🗺️</h2>
        <p className="mx-auto mt-2 max-w-xl text-center leading-relaxed text-[var(--dim)]">
          هذه خارطة مستواك المشترك فيه فقط. اضغط العقدة لترى دروسك، والمستوى التالي يُفتح بعد إتقان مستواك ودفع رسومه واعتماد الإدارة.
        </p>
        <div className="relative mx-auto mt-8 max-w-2xl">
          <div aria-hidden className="absolute inset-y-4 start-1/2 w-0 -translate-x-1/2 border-s-4 border-dashed border-[var(--border)]" />
          <ol className="relative grid gap-2">
            {pathLevels.map((lv, i) => {
              const lessons = LESSONS.filter((l) => l.level === lv.id);
              const done = lessons.filter((l) => props.doneMap.get(l.id)?.completed).length;
              const allDone = lessons.length > 0 && done === lessons.length;
              const isCurrent = nextLesson.level === lv.id && !allDone;
              const unlocked = props.isOwner || props.unlockedLevels.has(lv.id);
              const labelCard = (
                <button type="button" onClick={() => props.setLevelFilter(lv.id)}
                  className={`w-full rounded-[20px] border-2 bg-[var(--surface)] p-3.5 text-start shadow-[0_3px_0_var(--border)] transition hover:border-[var(--good)] active:translate-y-[2px] active:shadow-none sm:p-4 ${isCurrent ? "border-[var(--good)]" : "border-[var(--border)]"}`}>
                  <p className="font-black leading-snug">{lv.nameAr}{lv.id !== "KIDS" && <span className="en text-[var(--dim)]"> {lv.code}</span>}</p>
                  <p className="mt-0.5 text-xs font-bold text-[var(--dim)] sm:text-sm">{lessons.length} درسًا · أكملت {done}</p>
                  <div className="mt-2"><ProgressBar value={done} total={lessons.length} color={lv.color} /></div>
                  {isCurrent && <p className="mt-2 inline-block rounded-full bg-[var(--good-soft)] px-2.5 py-0.5 text-xs font-black">📍 أنت هنا</p>}
                  {!unlocked && <p className="mt-2 inline-flex items-center gap-1 text-xs font-black text-[var(--coral)]"><Lock size={12} /> ضمن الاشتراك</p>}
                </button>
              );
              return (
                <li key={lv.id} className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5 py-2 sm:gap-4">
                  <div>{i % 2 === 0 ? labelCard : null}</div>
                  <button type="button" onClick={() => props.setLevelFilter(lv.id)}
                    aria-label={`مستوى ${lv.nameAr} ${lv.code}: أكملت ${done} من ${lessons.length} درسًا`}
                    className={`relative z-10 flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-full border-4 border-[var(--surface)] text-white shadow-[0_6px_0_rgba(0,0,0,.22)] transition hover:scale-105 active:translate-y-[3px] active:shadow-[0_2px_0_rgba(0,0,0,.22)] sm:h-20 sm:w-20 ${isCurrent ? "node-pulse" : ""}`}
                    style={{ background: allDone ? "var(--good)" : lv.color, opacity: unlocked || isCurrent ? 1 : 0.55 }}>
                    {allDone
                      ? <Check size={34} strokeWidth={3.5} />
                      : lv.id === "KIDS"
                        ? <Sparkles size={30} />
                        : <span className="en text-xl font-black sm:text-2xl">{lv.code}</span>}
                    {!unlocked && !allDone && (
                      <span className="absolute -bottom-1 -end-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-[var(--surface)] bg-[var(--coral)] text-white">
                        <Lock size={13} />
                      </span>
                    )}
                  </button>
                  <div>{i % 2 === 1 ? labelCard : null}</div>
                </li>
              );
            })}
          </ol>
          <div className="relative mt-4 flex justify-center">
            <span className="inline-flex items-center gap-2 rounded-full bg-[var(--amber-soft)] px-5 py-2.5 font-black">
              <Trophy size={19} className="text-[var(--coral)]" /> هدفك: إكمال مستواك واجتياز امتحانه وشهادتك
            </span>
          </div>
        </div>

        {medLevel && (
          <button type="button" onClick={() => props.setLevelFilter("MED")}
            className="mx-auto mt-8 flex w-full max-w-2xl items-center gap-4 rounded-[24px] border-2 border-[var(--border)] bg-[var(--surface)] p-5 text-start shadow-[0_3px_0_var(--border)] transition hover:border-[var(--good)] active:translate-y-[2px] active:shadow-none">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-white" style={{ background: medLevel.color }}>
              <Stethoscope size={27} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-black">مسار خاص: {medLevel.nameAr}</span>
              <span className="mt-0.5 block text-sm leading-relaxed text-[var(--dim)]">{medLevel.desc}</span>
            </span>
            <ChevronLeft size={22} className="shrink-0 text-[var(--dim)]" />
          </button>
        )}
      </section>

      {/* كلمة اليوم */}
      <section className="mt-10 rounded-[24px] border-2 border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_2px_10px_rgba(15,23,42,.05)] sm:p-6">
        <div className="flex flex-wrap items-center gap-4">
          <div className="min-w-0 flex-1">
            <p className="inline-block rounded-full bg-[var(--amber-soft)] px-3 py-0.5 text-xs font-black">⭐ كلمة اليوم</p>
            <p className="en mt-2 text-3xl font-black">{wordOfDay.en} <span className="text-base font-normal text-[var(--dim)]">/ {wordOfDay.pron} /</span></p>
            <p className="mt-1 font-bold">{wordOfDay.ar}</p>
            <p className="en mt-2 text-[var(--dim)]">{wordOfDay.ex}</p>
            <p className="text-sm text-[var(--dim)]">{wordOfDay.exAr}</p>
          </div>
          <div className="flex flex-col gap-2">
            <ListenBtn text={wordOfDay.en} />
            <button type="button" onClick={() => props.openLesson(wordOfDay.lesson.id)}
              className="min-h-11 rounded-2xl border-2 border-[var(--border)] px-4 py-2 text-sm font-black shadow-[0_3px_0_var(--border)] transition hover:border-[var(--good)] active:translate-y-[2px] active:shadow-none">
              من درس: {wordOfDay.lesson.titleAr}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

function LevelsPage(props: {
  doneMap: DoneMap; openLesson: (id: string) => void;
  levelFilter: LevelId | "ALL"; setLevelFilter: (l: LevelId | "ALL") => void;
  isLocked: (lesson: Lesson) => boolean;
  policy: Platform["academicPolicy"];
}) {
  const shown = LEVELS.filter((lv) => LESSONS.some((l) => l.level === lv.id)
    && (props.levelFilter === "ALL" || lv.id === props.levelFilter));
  return (
    <div className="pt-5">
      <h1 className="text-3xl font-black">دروس مستواي 📚</h1>
      <p className="mt-1 text-[var(--dim)]">{LESSONS.length} درسًا من مستوى اشتراكك المفعّل في وحدات متدرجة: أهداف وكلمات وقاعدة وحوار وقراءة وتمرين واختبار قصير، وواجب إلزامي بعد كل درس يفتح الدرس التالي بعد اعتماده.</p>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="تصفية حسب المستوى">
        {(["ALL", ...LEVELS.filter((l) => LESSONS.some((x) => x.level === l.id)).map((l) => l.id)] as (LevelId | "ALL")[]).map((id) => (
          <button key={id} type="button" onClick={() => props.setLevelFilter(id)} aria-pressed={props.levelFilter === id}
            className={`min-h-11 rounded-full border-2 px-5 py-2 font-black shadow-[0_3px_0_var(--border)] transition active:translate-y-[2px] active:shadow-none ${
              props.levelFilter === id ? "border-[var(--board)] bg-[var(--board)] text-white" : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)] hover:border-[var(--good)]"}`}>
            {id === "ALL" ? "الكل" : `${levelMeta(id).nameAr} ${id === "MED" || id === "KIDS" ? "" : id}`}
          </button>
        ))}
      </div>

      {shown.map((lv) => {
        const lessons = LESSONS.filter((l) => l.level === lv.id);
        const done = lessons.filter((l) => props.doneMap.get(l.id)?.completed).length;
        return (
          <section key={lv.id} className="mt-8">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl text-white" style={{ background: lv.color }}>
                {lv.id === "MED" ? <Stethoscope size={19} /> : <span className="en font-black text-sm">{lv.code}</span>}
              </span>
              <div className="flex-1">
                <h2 className="text-lg font-black">{lv.nameAr}{lv.id !== "MED" && lv.id !== "KIDS" && <span className="en text-[var(--dim)]"> {lv.code}</span>}</h2>
                <p className="text-sm text-[var(--dim)]">{lv.desc}</p>
              </div>
              <span className="text-sm font-bold text-[var(--dim)]">{done}/{lessons.length}</span>
            </div>
            <div className="mt-2"><ProgressBar value={done} total={lessons.length} color={lv.color} /></div>
            <p className="mt-2 text-sm font-bold text-[var(--dim)]">
              المدة الأكاديمية التقديرية: {(() => {
                const mins = lessons.reduce((a, l) => a + l.minutes, 0)
                  + lessons.length * (props.policy.homeworkMinutes + 5) + props.policy.examMinutes;
                const days = Math.ceil(mins / Math.max(15, props.policy.minutesPerDay)) + props.policy.prepDays;
                return `${days} يومًا (${(days / 7).toFixed(1)} أسبوع) بمعدل ${props.policy.minutesPerDay} دقيقة يوميًا، تشمل الواجبات والمراجعة و${props.policy.prepDays} أيام استعداد والامتحان — وهي منفصلة عن مدة الاشتراك المدفوع.`;
              })()}
            </p>
            {[1, 2, 3].map((unit) => {
              const unitLessons = lessons.filter((l) => (l.unit ?? 1) === unit);
              if (!unitLessons.length) return null;
              return (
                <div key={unit} className="mt-4">
                  <h3 className="font-black text-[var(--good)]">
                    الوحدة {unit}: {UNIT_TITLES[lv.id]?.[unit - 1] ?? ""} ({unitLessons.length} دروس)
                  </h3>
            <ol className="mt-2 grid gap-2.5 sm:grid-cols-2">
              {unitLessons.map((lesson) => {
                const i = lessons.indexOf(lesson);
                const p = props.doneMap.get(lesson.id);
                return (
                  <li key={lesson.id}>
                    <button type="button" onClick={() => props.openLesson(lesson.id)}
                      className="flex min-h-[76px] w-full items-center gap-3.5 rounded-[20px] border-2 border-[var(--border)] bg-[var(--surface)] p-4 text-start shadow-[0_3px_0_var(--border)] transition hover:border-[var(--good)] active:translate-y-[2px] active:shadow-none">
                      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-[3px] border-[var(--surface)] font-black shadow-[0_4px_0_rgba(0,0,0,.18)] ${
                        p?.completed ? "bg-[var(--good)] text-white" : props.isLocked(lesson) ? "bg-black/10 text-[var(--dim)] dark:bg-white/15" : "text-white"}`}
                        style={!p?.completed && !props.isLocked(lesson) ? { background: lv.color } : undefined}>
                        {p?.completed ? <Check size={18} /> : props.isLocked(lesson) ? <Lock size={16} /> : i + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-black leading-snug">{lesson.titleAr}</span>
                        <span className="en block truncate text-sm text-[var(--dim)]">{lesson.titleEn}</span>
                        <span className="mt-0.5 block text-xs text-[var(--dim)]">
                          {lesson.minutes} دقائق · {SKILL_AR[lesson.skill ?? "integrated"] ?? "مهارات متكاملة"}
                          {lesson.words.length > 0 && ` · ${lesson.words.length} كلمات`}
                          {p?.completed && ` · أفضل درجة ${p.bestScore}/${p.totalQuestions}`}
                          {props.isLocked(lesson) && (
                            <span className="font-black text-[var(--coral)]">
                              {" · "}{lesson.lockedReason?.includes("واجب") ? "يفتح بعد اعتماد واجب الدرس السابق" : "ضمن اشتراك المستوى"}
                            </span>
                          )}
                        </span>
                      </span>
                      <ChevronLeft size={18} className="shrink-0 text-[var(--dim)]" />
                    </button>
                  </li>
                );
              })}
            </ol>
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}

type Slide =
  | { kind: "intro" }
  | { kind: "word"; i: number }
  | { kind: "rule" }
  | { kind: "reading" }
  | { kind: "dialogue" }
  | { kind: "practice" }
  | { kind: "exercise" };

function LessonPlayer(props: {
  lesson: Lesson; best?: State["lessons"][number]; saving: boolean; saveError?: string | null;
  onFinish: (score: number, total: number) => void;
  openLesson: (id: string) => void; go: (p: Page) => void;
  openHomework: (id: string) => void;
}) {
  const { lesson } = props;
  const slides: Slide[] = [
    { kind: "intro" },
    ...lesson.words.map((_, i) => ({ kind: "word", i }) as Slide),
    { kind: "rule" },
    ...(lesson.reading ? [{ kind: "reading" } as Slide] : []),
    { kind: "dialogue" }, { kind: "practice" }, { kind: "exercise" },
  ];
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<"slides" | "quiz" | "done">("slides");
  const [exPicked, setExPicked] = useState<number | null>(null);
  const [finalScore, setFinalScore] = useState<{ score: number; total: number } | null>(null);
  const slide = slides[idx]!;
  const meta = levelMeta(lesson.level);
  const lessonIdx = LESSONS.findIndex((l) => l.id === lesson.id);
  const nextLesson = LESSONS[lessonIdx + 1];

  const slideLabel = (s: Slide) =>
    s.kind === "intro" ? "هدف الدرس" : s.kind === "word" ? `كلمة ${s.i + 1}` :
    s.kind === "rule" ? "الشرح والقاعدة" : s.kind === "reading" ? "قراءة" :
    s.kind === "dialogue" ? "حوار" : s.kind === "practice" ? "تدرّب على النطق" : "تمرين سريع";

  return (
    <div className="pt-5">
      <button type="button" onClick={() => props.go("levels")} className="inline-flex items-center gap-1 font-bold text-[var(--dim)] active:scale-95 transition">
        <ChevronRight size={18} /> كل الدروس
      </button>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="rounded-full px-3 py-1 text-xs font-black text-white" style={{ background: meta.color }}>
          {meta.nameAr}{lesson.level !== "MED" && lesson.level !== "KIDS" && <> <span className="en">{meta.code}</span></>}
        </span>
        <span className="text-sm text-[var(--dim)]">
          الوحدة {lesson.unit ?? 1} · {SKILL_AR[lesson.skill ?? "integrated"] ?? "مهارات متكاملة"} · {lesson.minutes} دقائق
        </span>
        {props.best?.completed && (
          <span className="inline-flex items-center gap-1 text-sm font-bold text-[var(--good)]">
            <Check size={15} /> مكتمل · أفضل درجة {props.best.bestScore}/{props.best.totalQuestions}
          </span>
        )}
      </div>
      <h1 className="mt-2 text-2xl font-black">{lesson.titleAr}</h1>
      <p className="en text-lg text-[var(--dim)]">{lesson.titleEn}</p>

      {phase === "slides" && (
        <>
          <div className="mt-4 flex items-center gap-3">
            <div className="flex-1"><ProgressBar value={idx + 1} total={slides.length} color={meta.color} /></div>
            <p className="text-sm font-bold text-[var(--dim)]">شريحة {idx + 1} من {slides.length} · {slideLabel(slide)}</p>
          </div>

          <div key={idx} className="slide-in mt-3 min-h-[340px] rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm sm:p-8">
            {slide.kind === "intro" && (
              <div>
                <p className="text-xs font-black text-[var(--coral)]">هدف الدرس</p>
                <p className="mt-3 text-xl font-bold leading-relaxed">{lesson.goal}</p>
                {(lesson.objectives?.length ?? 0) > 0 && (
                  <>
                    <p className="mt-5 font-black">بنهاية الدرس ستستطيع:</p>
                    <ul className="mt-2 grid gap-1.5">
                      {lesson.objectives!.map((o) => (
                        <li key={o} className="flex items-start gap-2 font-bold">
                          <Check size={17} className="mt-1 shrink-0 text-[var(--good)]" /> {o}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <p className="mt-5 font-black">كلمات هذا الدرس:</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {lesson.words.map((wd) => (
                    <button key={wd.en} type="button" onClick={() => speak(wd.en)} aria-label={`استمع إلى ${wd.en}`}
                      className="en inline-flex items-center gap-1.5 rounded-full bg-[var(--bg)] border border-[var(--border)] px-3.5 py-1.5 font-bold active:scale-95 transition">
                      {wd.en} <Volume2 size={14} />
                    </button>
                  ))}
                </div>
                <p className="mt-5 text-[var(--dim)]">تنقّل بين الشرايح بزر «التالي»: شرح وقراءة وحوار وتدريب نطق وتمرين سريع ثم اختبار قصير. بعد الدرس واجب إلزامي؛ يفتح الدرس التالي بعد اعتماد واجبك.</p>
                <button type="button" onClick={() => props.openHomework(lesson.id)}
                  className="mt-4 inline-flex items-center gap-2 rounded-full border-2 border-[var(--board)] px-5 py-2.5 font-black active:scale-95 transition">
                  <NotebookPen size={17} /> واجب هذا الدرس الإلزامي
                </button>
              </div>
            )}

            {slide.kind === "word" && (() => {
              const wd = lesson.words[slide.i]!;
              return (
                <div className="text-center">
                  <p className="text-xs font-black text-[var(--coral)]">كلمة جديدة {slide.i + 1} من {lesson.words.length}</p>
                  <p className="en mt-4 text-5xl font-bold leading-tight sm:text-6xl">{wd.en}</p>
                  <p className="mt-3 text-lg text-[var(--dim)]">تُنطق: <b className="text-[var(--text)]">{wd.pron}</b></p>
                  <p className="mt-2 text-2xl font-black">{wd.ar}</p>
                  <div className="mt-5"><ListenBtn text={wd.en} /></div>
                  <div className="mx-auto mt-6 max-w-md rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-4">
                    <p className="en text-lg font-bold">{wd.ex}</p>
                    <p className="mt-1 text-[var(--dim)]">{wd.exAr}</p>
                    <div className="mt-3"><ListenBtn text={wd.ex} label="استمع إلى جملة المثال" /></div>
                  </div>
                </div>
              );
            })()}

            {slide.kind === "rule" && (
              <div>
                <p className="text-xs font-black text-[var(--coral)]">الشرح والقاعدة</p>
                <h2 className="mt-2 text-2xl font-black">{lesson.rule.title}</h2>
                <p className="mt-3 text-lg leading-loose">{lesson.rule.body}</p>
                <p className="en mt-5 rounded-2xl bg-[var(--board)] px-5 py-4 text-center text-lg font-bold text-[var(--chalk)]">{lesson.rule.pattern}</p>
                <p className="mt-4 rounded-2xl border border-dashed border-[var(--chalk)] bg-[var(--chalk)]/10 p-4 font-bold leading-relaxed">
                  انتبه: {lesson.rule.tip}
                </p>
              </div>
            )}

            {slide.kind === "dialogue" && (
              <div>
                <p className="text-xs font-black text-[var(--coral)]">حوار تطبيقي — استمع وكرّر بصوت عالٍ</p>
                <div className="mt-4 grid gap-3">
                  {lesson.dialogue.map((line, i) => (
                    <div key={i} className={`max-w-[92%] rounded-3xl p-4 ${i % 2 === 0 ? "bg-[var(--bg)] border border-[var(--border)]" : "ms-auto text-[#fdf6df]"}`}
                      style={i % 2 === 1 ? { background: "var(--board)" } : undefined}>
                      <p className="en text-xs font-bold opacity-70">{line.who}</p>
                      <p className="en mt-1 text-lg font-bold leading-relaxed">{line.en}</p>
                      <p className="mt-1 text-sm opacity-85">{line.ar}</p>
                      <button type="button" onClick={() => speak(line.en)} aria-label={`استمع إلى: ${line.en}`}
                        className="mt-2 inline-flex items-center gap-1 rounded-full bg-[var(--chalk)] px-3 py-1 text-xs font-black text-[#241a02] active:scale-95 transition">
                        <Volume2 size={13} /> استمع
                      </button>
                    </div>
                  ))}
                </div>
                <button type="button" onClick={() => speak(lesson.dialogue.map((d) => d.en).join(" "))}
                  className="mt-4 inline-flex items-center gap-2 rounded-full border border-[var(--border)] px-4 py-2 font-bold active:scale-95 transition">
                  <Play size={16} /> استمع إلى الحوار كاملًا
                </button>
              </div>
            )}

            {slide.kind === "reading" && lesson.reading && (
              <div>
                <p className="text-xs font-black text-[var(--coral)]">نص قراءة واستماع</p>
                <h2 className="en mt-2 text-2xl font-black">{lesson.reading.title}</h2>
                <p className="en mt-3 text-lg leading-loose">{lesson.reading.text}</p>
                <div className="mt-4"><ListenBtn text={lesson.reading.text} label="استمع إلى النص كاملًا" /></div>
                <p className="mt-4 rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-4 leading-relaxed text-[var(--dim)]">
                  {lesson.reading.ar}
                </p>
              </div>
            )}

            {slide.kind === "practice" && (
              <div>
                <p className="text-xs font-black text-[var(--coral)]">استمع وكرّر وسجّل وقارن</p>
                <p className="mt-2 leading-relaxed text-[var(--dim)]">
                  تدرّب على جملة من حوار الدرس: اسمع النطق المرجعي، سجّل صوتك، أعد الاستماع لتسجيلك وقارن بنفسك.
                </p>
                <div className="mt-4">
                  <VoiceRecorder target={lesson.dialogue[0]?.en ?? lesson.words[0]?.en ?? lesson.titleEn} />
                </div>
              </div>
            )}

            {slide.kind === "exercise" && (
              <div>
                <p className="text-xs font-black text-[var(--coral)]">تمرين سريع</p>
                <p className="mt-3 text-xl font-black leading-relaxed">{lesson.exercise.q}</p>
                <div className="mt-4 grid gap-2.5">
                  {lesson.exercise.options.map((opt, i) => {
                    const cls = exPicked === null ? "border-[var(--border)] bg-[var(--bg)]"
                      : i === lesson.exercise.answer ? "border-[var(--good)] bg-[var(--good)]/12"
                      : i === exPicked ? "border-[var(--coral)] bg-[var(--coral)]/12" : "border-[var(--border)] opacity-60";
                    return (
                      <button key={i} type="button" disabled={exPicked !== null} onClick={() => setExPicked(i)}
                        className={`flex items-center gap-2 rounded-2xl border-2 px-4 py-3 text-start font-bold transition active:scale-[.99] ${cls}`}>
                        <span className="flex-1">{opt}</span>
                        {exPicked !== null && i === lesson.exercise.answer && <Check size={19} className="text-[var(--good)]" />}
                        {exPicked !== null && i === exPicked && i !== lesson.exercise.answer && <X size={19} className="text-[var(--coral)]" />}
                      </button>
                    );
                  })}
                </div>
                {exPicked !== null && (
                  <p className="slide-in mt-4 rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-4 font-bold leading-relaxed">
                    {exPicked === lesson.exercise.answer ? "صح! " : "قريب! "}{lesson.exercise.explain}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="mt-4 flex items-center gap-3 pb-safe">
            <button type="button" disabled={idx === 0} onClick={() => setIdx(idx - 1)}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-3 font-black disabled:opacity-40 active:scale-95 transition">
              <ChevronRight size={18} /> السابق
            </button>
            <div className="flex flex-1 flex-wrap justify-center gap-1.5" aria-label="شرايح الدرس">
              {slides.map((s, i) => (
                <button key={i} type="button" onClick={() => setIdx(i)} aria-label={`الشريحة ${i + 1}: ${slideLabel(s)}`}
                  className={`rounded-full transition-all ${i === idx ? "w-7" : "w-2.5 opacity-35"}`}
                  style={{ background: meta.color, height: 10, minHeight: 10, padding: 0 }} />
              ))}
            </div>
            {idx + 1 < slides.length ? (
              <button type="button" onClick={() => setIdx(idx + 1)}
                className="inline-flex items-center gap-1 rounded-full bg-[var(--board)] px-6 py-3 font-black text-[#fdf6df] active:scale-95 transition">
                التالي <ChevronLeft size={18} />
              </button>
            ) : (
              <button type="button" onClick={() => setPhase("quiz")}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--coral)] px-6 py-3 font-black text-white active:scale-95 transition">
                <ListChecks size={18} /> ابدأ الاختبار
              </button>
            )}
          </div>
        </>
      )}

      {phase === "quiz" && (
        <div className="mt-5">
          <QuizRunner questions={lessonQuiz(lesson)} title={`اختبار درس: ${lesson.titleAr}`}
            onDone={(score, total) => { setFinalScore({ score, total }); props.onFinish(score, total); setPhase("done"); }} />
        </div>
      )}

      {phase === "done" && finalScore && (
        <div className="mt-5">
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-sm">
            <Trophy size={46} className="mx-auto text-[var(--chalk)]" />
            <p className="mt-3 text-2xl font-black">أكملت الدرس! نتيجتك {finalScore.score} من {finalScore.total}</p>
            <p className="mt-1 text-[var(--dim)]">
              {props.saveError ? `لم تُحفظ الدرجة: ${props.saveError}` : props.saving ? "جارٍ حفظ درجتك…" : "حُفظت درجتك في صفحة «تقدمي»."}
              {finalScore.score === finalScore.total ? " علامة كاملة، ممتاز!" : " يمكنك إعادة الدرس لتحسين درجتك."}
            </p>
            <div className="mx-auto mt-4 max-w-xs"><ProgressBar value={finalScore.score} total={finalScore.total} color="var(--good)" /></div>
            <p className="mt-4 rounded-2xl bg-[var(--chalk)]/15 border border-[var(--chalk)] p-4 font-bold leading-relaxed">
              الخطوة التالية إلزامية: حلّ واجب هذا الدرس واعتمده ليُفتح الدرس التالي.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button type="button" onClick={() => props.openHomework(lesson.id)}
                className="inline-flex items-center gap-2 rounded-full bg-[var(--coral)] px-6 py-3 font-black text-white active:scale-95 transition">
                <NotebookPen size={17} /> حلّ الواجب الإلزامي الآن
              </button>
              {nextLesson && (
                <button type="button" onClick={() => props.openLesson(nextLesson.id)}
                  className="inline-flex items-center gap-2 rounded-full bg-[var(--board)] px-6 py-3 font-black text-[#fdf6df] active:scale-95 transition">
                  <Play size={17} /> الدرس التالي: {nextLesson.titleAr}
                </button>
              )}
              <button type="button" onClick={() => { setPhase("slides"); setIdx(0); setExPicked(null); }}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] px-5 py-3 font-bold active:scale-95 transition">
                <RotateCcw size={16} /> إعادة الشرايح
              </button>
              <button type="button" onClick={() => props.go("vocab")}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] px-5 py-3 font-bold active:scale-95 transition">
                <Layers size={16} /> راجع الكلمات ببطاقات
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function VocabPage(props: { state: State; onMark: (word: string, known: boolean) => void }) {
  const [level, setLevel] = useState<LevelId | "ALL">("ALL");
  const [onlyUnknown, setOnlyUnknown] = useState(false);
  const [order, setOrder] = useState<string[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const cardMap = useMemo(() => new Map(props.state.cards.map((c) => [c.word, c.known])), [props.state.cards]);
  const pool = useMemo(() => {
    const seen = new Set<string>();
    return LESSONS.filter((l) => level === "ALL" || l.level === level)
      .flatMap((l) => l.words.map((wd) => ({ ...wd, lessonTitle: l.titleAr, level: l.level })))
      .filter((wd) => { if (seen.has(wd.en)) return false; seen.add(wd.en); return true; })
      .filter((wd) => !onlyUnknown || cardMap.get(wd.en) !== true);
  }, [level, onlyUnknown, cardMap]);

  const deck = useMemo(() => {
    if (!order) return pool;
    const byWord = new Map(pool.map((wd) => [wd.en, wd]));
    const ordered = order.map((en) => byWord.get(en)).filter((x) => x !== undefined);
    return ordered.length === pool.length ? ordered : pool;
  }, [pool, order]);

  const safeIdx = deck.length === 0 ? 0 : Math.min(idx, deck.length - 1);
  const card = deck[safeIdx];
  const knownInPool = pool.filter((wd) => cardMap.get(wd.en) === true).length;
  const totalKnown = props.state.cards.filter((c) => c.known).length;

  const move = (dir: 1 | -1) => {
    setFlipped(false);
    setIdx((i) => (deck.length === 0 ? 0 : (i + dir + deck.length) % deck.length));
  };
  const mark = (known: boolean) => {
    if (!card) return;
    props.onMark(card.en, known);
    move(1);
  };

  return (
    <div className="pt-5">
      <h1 className="text-2xl font-black">بطاقات المفردات</h1>
      <p className="mt-1 text-[var(--dim)]">اقلب البطاقة لترى المعنى، ثم علّمها «أعرفها» أو «ما زلت أتعلمها» — وتُحفظ حالتك تلقائيًا. أتقنت حتى الآن {totalKnown} كلمة.</p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {(["ALL", ...LEVELS.filter((l) => LESSONS.some((x) => x.level === l.id)).map((l) => l.id)] as (LevelId | "ALL")[]).map((id) => (
          <button key={id} type="button" aria-pressed={level === id}
            onClick={() => { setLevel(id); setIdx(0); setFlipped(false); setOrder(null); }}
            className={`rounded-full px-4 py-1.5 text-sm font-bold transition active:scale-95 ${
              level === id ? "bg-[var(--board)] text-[#fdf6df]" : "border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}>
            {id === "ALL" ? "كل المستويات" : `${levelMeta(id).nameAr}${id === "MED" || id === "KIDS" ? "" : " " + id}`}
          </button>
        ))}
        <label className="ms-1 inline-flex cursor-pointer items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-sm font-bold">
          <input type="checkbox" checked={onlyUnknown} className="h-4 w-4 accent-[#0c3b2e]"
            onChange={(e) => { setOnlyUnknown(e.target.checked); setIdx(0); setFlipped(false); }} />
          غير المتقنة فقط
        </label>
        <button type="button" onClick={() => { setOrder(seededShuffle(pool.map((x) => x.en), String(Date.now()))); setIdx(0); setFlipped(false); }}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-sm font-bold active:scale-95 transition">
          <Shuffle size={15} /> اخلط البطاقات
        </button>
      </div>

      {deck.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <Trophy size={40} className="mx-auto text-[var(--chalk)]" />
          <p className="mt-3 text-lg font-black">أتقنت كل كلمات هذا الاختيار!</p>
          <p className="mt-1 text-[var(--dim)]">ألغِ «غير المتقنة فقط» للمراجعة، أو اختر مستوى آخر.</p>
        </div>
      ) : card && (
        <>
          <div className="mt-5 flex items-center gap-3">
            <div className="flex-1"><ProgressBar value={knownInPool} total={pool.length} color="var(--good)" /></div>
            <p className="text-sm font-bold text-[var(--dim)]">بطاقة {safeIdx + 1} من {deck.length} · متقنة {knownInPool}</p>
          </div>

          <div className="flip-wrap mx-auto mt-4 h-[320px] max-w-xl">
            <div className={`flip-inner h-full ${flipped ? "flipped" : ""}`}>
              <button type="button" onClick={() => setFlipped(true)} aria-label={`اقلب بطاقة ${card.en} لرؤية المعنى`}
                className="flip-face flex w-full flex-col items-center justify-center rounded-3xl text-[#fdf6df] shadow-lg p-6"
                style={{ background: "linear-gradient(150deg, var(--board), var(--board-2))" }}>
                <span className="text-xs font-bold opacity-75">من درس: {card.lessonTitle}</span>
                <span className="en mt-3 text-5xl font-bold leading-tight">{card.en}</span>
                <span className="mt-3 text-lg opacity-90">تُنطق: {card.pron}</span>
                {cardMap.has(card.en) && (
                  <span className={`mt-3 rounded-full px-3 py-1 text-xs font-black ${cardMap.get(card.en) ? "bg-[var(--good)] text-white" : "bg-[var(--coral)] text-white"}`}>
                    {cardMap.get(card.en) ? "أتقنتها" : "ما زلت تتعلمها"}
                  </span>
                )}
                <span className="mt-5 text-sm font-bold text-[var(--chalk)]">اضغط البطاقة لقلبها ورؤية المعنى</span>
              </button>
              <div className="flip-face flip-back flex flex-col items-center justify-center rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-lg p-6 text-center">
                <p className="en text-2xl font-bold">{card.en}</p>
                <p className="mt-2 text-3xl font-black">{card.ar}</p>
                <p className="en mt-4 text-lg">{card.ex}</p>
                <p className="mt-1 text-[var(--dim)]">{card.exAr}</p>
                <div className="mt-4 flex gap-2">
                  <ListenBtn text={card.en} />
                  <button type="button" onClick={() => setFlipped(false)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-4 py-1.5 text-sm font-bold active:scale-95 transition">
                    <RotateCcw size={14} /> اقلبها
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="mx-auto mt-5 flex max-w-xl flex-wrap items-center justify-center gap-3">
            <button type="button" onClick={() => move(-1)} aria-label="البطاقة السابقة"
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 font-bold active:scale-95 transition">
              <ChevronRight size={17} /> السابقة
            </button>
            <button type="button" onClick={() => mark(false)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--coral)] px-5 py-2.5 font-black text-white active:scale-95 transition">
              <X size={17} /> ما زلت أتعلمها
            </button>
            <button type="button" onClick={() => mark(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--good)] px-5 py-2.5 font-black text-white active:scale-95 transition">
              <Check size={17} /> أعرفها
            </button>
            <button type="button" onClick={() => move(1)} aria-label="البطاقة التالية"
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 font-bold active:scale-95 transition">
              التالية <ChevronLeft size={17} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function GrammarPage(props: { openLesson: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const q = query.trim();
  const shown = LESSONS.filter((l) => l.rule.title).filter((l) =>
    !q || l.rule.title.includes(q) || l.titleAr.includes(q) || l.titleEn.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="pt-5">
      <h1 className="text-2xl font-black">مكتبة القواعد</h1>
      <p className="mt-1 text-[var(--dim)]">قواعد دروس مستوى اشتراكك المفعّل مشروحة بالعربية في مكان واحد — اضغط أي قاعدة لفتح شرحها، أو ادخل درسها الكامل بالشرايح.</p>
      <label className="mt-4 block">
        <span className="sr-only">ابحث في القواعد</span>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث: الماضي، الشرط، passive…"
          className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 font-bold outline-none focus:border-[var(--good)]" />
      </label>
      {shown.length === 0 && <p className="mt-8 text-center font-bold text-[var(--dim)]">لا توجد قاعدة مطابقة لبحثك.</p>}
      <div className="mt-4 grid gap-3">
        {shown.map((lesson) => {
          const meta = levelMeta(lesson.level);
          const open = openId === lesson.id;
          return (
            <article key={lesson.id} className="overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
              <button type="button" onClick={() => setOpenId(open ? null : lesson.id)} aria-expanded={open}
                className="flex w-full items-center gap-3 p-4 text-start active:scale-[.995] transition">
                <span className="shrink-0 rounded-full px-2.5 py-1 text-xs font-black text-white" style={{ background: meta.color }}>
                  {lesson.level === "MED" ? "طبي" : lesson.level === "KIDS" ? "أطفال" : lesson.level}
                </span>
                <span className="flex-1">
                  <span className="block font-black">{lesson.rule.title}</span>
                  <span className="block text-sm text-[var(--dim)]">من درس: {lesson.titleAr} · <span className="en">{lesson.titleEn}</span></span>
                </span>
                <ChevronLeft size={18} className={`shrink-0 text-[var(--dim)] transition-transform ${open ? "-rotate-90" : ""}`} />
              </button>
              {open && (
                <div className="slide-in border-t border-[var(--border)] p-4 sm:p-5">
                  <p className="leading-loose">{lesson.rule.body}</p>
                  <p className="en mt-3 rounded-2xl bg-[var(--board)] px-4 py-3 text-center font-bold text-[var(--chalk)]">{lesson.rule.pattern}</p>
                  <p className="mt-3 rounded-2xl border border-dashed border-[var(--chalk)] bg-[var(--chalk)]/10 p-3.5 font-bold leading-relaxed">انتبه: {lesson.rule.tip}</p>
                  <button type="button" onClick={() => props.openLesson(lesson.id)}
                    className="mt-4 inline-flex items-center gap-2 rounded-full bg-[var(--board)] px-5 py-2.5 font-black text-[#fdf6df] active:scale-95 transition">
                    <Play size={16} /> افتح الدرس بالشرايح
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

function QuizzesPage(props: { doneMap: DoneMap; openLesson: (id: string) => void; go: (p: Page) => void }) {
  const [level, setLevel] = useState<LevelId>(() => LESSONS[0]?.level ?? "A1");
  const [runId, setRunId] = useState(0);
  const [started, setStarted] = useState(false);

  const questions = useMemo<QuizQ[]>(() => {
    const lessons = LESSONS.filter((l) => l.level === level);
    const wordQs = lessons.flatMap((l) => l.words.map((wd) => ({ wd, lesson: l })));
    const picked = seededShuffle(wordQs, level + runId).slice(0, 6).map(({ wd, lesson }) => {
      const others = seededShuffle(wordQs.filter((x) => x.wd.en !== wd.en), wd.en + runId).slice(0, 3).map((x) => x.wd.ar);
      const options = seededShuffle([wd.ar, ...others], lesson.id + wd.en + runId);
      return { q: `ما معنى «${wd.en}»؟`, options, answer: options.indexOf(wd.ar), speakText: wd.en };
    });
    const exQs = seededShuffle(lessons, "ex" + level + runId).slice(0, 4)
      .map((l) => ({ q: l.exercise.q, options: l.exercise.options, answer: l.exercise.answer }));
    return seededShuffle([...picked, ...exQs], "all" + level + runId);
  }, [level, runId]);

  return (
    <div className="pt-5">
      <h1 className="text-2xl font-black">الاختبارات</h1>
      <p className="mt-1 text-[var(--dim)]">اختبار شامل لكل مستوى من 10 أسئلة في الكلمات والقواعد. درجات اختبارات الدروس نفسها تُحفظ في تقدمك.</p>

      <button type="button" onClick={() => props.go("exams")}
        className="mt-4 flex w-full items-center gap-3 rounded-3xl p-5 text-start text-[#fdf6df] shadow active:scale-[.99] transition"
        style={{ background: "linear-gradient(140deg, var(--board), var(--board-2))" }}>
        <Sparkles size={26} className="shrink-0 text-[var(--chalk)]" />
        <span className="flex-1">
          <span className="block font-black">الامتحان النهائي وتصحيح الكتابة والمحادثة</span>
          <span className="block text-sm opacity-85">امتحان مستواك الرسمي من ستة أقسام، وتصحيح آلي يعمل من الرابط العام.</span>
        </span>
        <ChevronLeft size={19} />
      </button>

      <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="اختر مستوى الاختبار الشامل">
        {LEVELS.filter((lv) => LESSONS.some((l) => l.level === lv.id)).map((lv) => (
          <button key={lv.id} type="button" aria-pressed={level === lv.id}
            onClick={() => { setLevel(lv.id); setStarted(false); }}
            className={`rounded-full px-4 py-1.5 text-sm font-bold transition active:scale-95 ${
              level === lv.id ? "text-white" : "border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}
            style={level === lv.id ? { background: lv.color } : undefined}>
            {lv.nameAr}{lv.id !== "MED" && lv.id !== "KIDS" && ` ${lv.id}`}
          </button>
        ))}
      </div>

      {questions.length === 0 ? (
        <div className="mt-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-sm">
          <Lock size={40} className="mx-auto text-[var(--coral)]" />
          <p className="mt-3 text-lg font-black">تدريبات {levelMeta(level).nameAr} ضمن اشتراك المستوى</p>
          <p className="mt-1 text-[var(--dim)]">اشترك في المستوى واعتمد دفعك لتفتح دروسه وتدريباته واختباره النهائي.</p>
          <button type="button" onClick={() => props.go("fees")} className="mt-4 rounded-full bg-[var(--board)] px-6 py-3 font-black text-[#fdf6df] active:scale-95 transition">الرسوم والاشتراك</button>
        </div>
      ) : !started ? (
        <div className="mt-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-sm">
          <ListChecks size={40} className="mx-auto text-[var(--good)]" />
          <p className="mt-3 text-lg font-black">اختبار {levelMeta(level).nameAr} الشامل</p>
          <p className="mt-1 text-[var(--dim)]">أسئلة في معاني الكلمات وقواعد المستوى، مع تصحيح فوري.</p>
          <button type="button" onClick={() => { setRunId((r) => r + 1); setStarted(true); }}
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-[var(--board)] px-6 py-3 font-black text-[#fdf6df] active:scale-95 transition">
            <Play size={17} /> ابدأ الاختبار
          </button>
        </div>
      ) : (
        <div className="mt-4">
          <QuizRunner key={`${level}-${runId}`} questions={questions}
            title={`اختبار ${levelMeta(level).nameAr} الشامل`} onDone={() => {}} />
          <button type="button" onClick={() => { setRunId((r) => r + 1); }}
            className="mt-3 inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-2.5 font-bold active:scale-95 transition">
            <RotateCcw size={15} /> اختبار جديد بأسئلة مختلفة
          </button>
        </div>
      )}

      <h2 className="mt-8 text-lg font-black">درجات اختبارات الدروس</h2>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        {LESSONS.map((lesson) => {
          const p = props.doneMap.get(lesson.id);
          return (
            <button key={lesson.id} type="button" onClick={() => props.openLesson(lesson.id)}
              className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-start shadow-sm active:scale-[.99] transition">
              <span className="flex-1 font-bold leading-snug">{lesson.titleAr}</span>
              {p?.completed
                ? <span className="rounded-full bg-[var(--good)]/15 px-3 py-1 text-sm font-black text-[var(--good)]">{p.bestScore}/{p.totalQuestions}</span>
                : <span className="rounded-full bg-black/5 dark:bg-white/10 px-3 py-1 text-sm font-bold text-[var(--dim)]">لم يُختبر بعد</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SpeakingPage() {
  const phrases = useMemo(() =>
    LESSONS.flatMap((l) => l.dialogue.map((d) => ({ ...d, lessonTitle: l.titleAr }))), []);
  const [idx, setIdx] = useState(0);
  const [heard, setHeard] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [selfMark, setSelfMark] = useState<"good" | "again" | null>(null);
  const recogRef = useRef<{ stop: () => void } | null>(null);
  const phrase = phrases[idx % Math.max(1, phrases.length)];

  const recognitionCtor = typeof window !== "undefined"
    ? (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition
      ?? (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
    : undefined;

  const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
  const missingWords = heard === null || !phrase ? [] : normalize(phrase.en).split(" ").filter((t) => t && !new Set(normalize(heard).split(" ")).has(t));
  if (!phrase) {
    return (
      <div className="pt-8">
        <div className="mx-auto max-w-xl rounded-3xl border-2 border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <Mic size={40} className="mx-auto text-[var(--coral)]" />
          <h1 className="mt-3 text-xl font-black">لا عبارات محادثة متاحة بعد</h1>
          <p className="mt-2 text-[var(--dim)]">عبارات المحادثة تأتي من دروس مستوى اشتراكك المفعّل.</p>
        </div>
      </div>
    );
  }

  const startListening = () => {
    if (!recognitionCtor) return;
    const Ctor = recognitionCtor as new () => {
      lang: string; interimResults: boolean;
      onresult: ((e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null;
      onend: (() => void) | null; onerror: (() => void) | null;
      start: () => void; stop: () => void;
    };
    const rec = new Ctor();
    rec.lang = "en-US"; rec.interimResults = false;
    rec.onresult = (e) => { setHeard(e.results[0]?.[0]?.transcript ?? ""); };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recogRef.current = rec;
    setHeard(null); setListening(true);
    rec.start();
  };

  const next = () => { setIdx((i) => i + 1); setHeard(null); setSelfMark(null); };

  return (
    <div className="pt-5">
      <h1 className="text-2xl font-black">تدريب النطق والمحادثة</h1>
      <p className="mt-1 text-[var(--dim)]">استمع إلى العبارة، ثم كرّرها بصوت عالٍ. إن كان متصفحك يدعم التعرف على الصوت، سجّل صوتك وقارن.</p>

      <div className="mt-5 rounded-3xl p-6 text-[#fdf6df] shadow-lg sm:p-8" style={{ background: "linear-gradient(150deg, var(--board), var(--board-2))" }}>
        <p className="text-xs font-bold opacity-75">عبارة {idx % phrases.length + 1} من {phrases.length} · من درس: {phrase.lessonTitle} · <span className="en">{phrase.who}</span></p>
        <p className="en mt-4 text-3xl font-bold leading-snug sm:text-4xl">{phrase.en}</p>
        <p className="mt-3 text-lg opacity-90">{phrase.ar}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <ListenBtn text={phrase.en} />
          <button type="button" onClick={() => { const u = new SpeechSynthesisUtterance(phrase.en); u.lang = "en-US"; u.rate = 0.6; window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); }}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#fdf6df]/50 px-4 py-1.5 text-sm font-bold active:scale-95 transition">
            <Volume2 size={15} /> استمع ببطء
          </button>
          {recognitionCtor ? (
            <button type="button" onClick={listening ? () => recogRef.current?.stop() : startListening}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-black active:scale-95 transition ${listening ? "bg-[var(--coral)] text-white" : "bg-white text-[#0c3b2e]"}`}>
              <Mic size={15} /> {listening ? "جارٍ الاستماع… اضغط للإيقاف" : "سجّل صوتك"}
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-1.5 text-sm font-bold">
              <Mic size={15} /> التعرف على الصوت غير متاح في هذا المتصفح — كرّر بصوت عالٍ وقيّم نفسك
            </span>
          )}
        </div>
        {heard !== null && (
          <div className="slide-in mt-5 rounded-2xl bg-white/10 p-4">
            <p className="text-sm opacity-85">سمعناك تقول:</p>
            <p className="en mt-1 text-lg font-bold">{heard || "—"}</p>
            <p className="mt-2 font-black text-[var(--chalk)]">
              {missingWords.length === 0
                ? "كل كلمات العبارة وصلت واضحة للمتصفح — قارن النغمة بالتسجيل المرجعي."
                : `كلمات لم تصل واضحة، ركّز عليها: ${[...new Set(missingWords)].join(", ")}`}
            </p>
            <p className="mt-1 text-sm opacity-80">هذا نص ما سمعه المتصفح، وليس درجة دقة نطق.</p>
          </div>
        )}
      </div>

      <div className="mt-5"><VoiceRecorder target={phrase.en} /></div>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        <button type="button" onClick={() => setSelfMark("again")} aria-pressed={selfMark === "again"}
          className={`rounded-full px-5 py-2.5 font-black active:scale-95 transition ${selfMark === "again" ? "bg-[var(--coral)] text-white" : "border border-[var(--border)] bg-[var(--surface)]"}`}>
          أحتاج تدريبًا أكثر
        </button>
        <button type="button" onClick={() => setSelfMark("good")} aria-pressed={selfMark === "good"}
          className={`rounded-full px-5 py-2.5 font-black active:scale-95 transition ${selfMark === "good" ? "bg-[var(--good)] text-white" : "border border-[var(--border)] bg-[var(--surface)]"}`}>
          نطقتها جيدًا
        </button>
        <button type="button" onClick={next}
          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--board)] px-6 py-2.5 font-black text-[#fdf6df] active:scale-95 transition">
          العبارة التالية <ChevronLeft size={17} />
        </button>
      </div>
      {selfMark && (
        <p className="mt-3 text-center font-bold text-[var(--dim)]">
          {selfMark === "good" ? "رائع! انتقل للعبارة التالية." : "لا بأس — استمع ببطء وكرّر ثلاث مرات ثم تابع."}
        </p>
      )}
    </div>
  );
}

function PlacementPage(props: {
  token: string | undefined; saving: boolean; savedLevel: string | null;
  onSave: (answers: number[]) => void;
  result: { level: string; score: number; total: number } | null;
  go: (p: Page) => void;
  goPay?: (level: LevelId) => void;
}) {
  const q = useQuery({
    queryKey: ["placement", props.token ?? ""],
    queryFn: () => api.getPlacement({ token: props.token }),
  });
  const [runId, setRunId] = useState(0);
  const resultLevel = props.result?.level;
  const questions: QuizQ[] = (q.data?.questions ?? []).map((x) => ({
    q: x.q, options: x.options, answer: -1,
  }));
  return (
    <div className="pt-5">
      <h1 className="text-2xl font-black">اختبار تحديد المستوى</h1>
      <p className="mt-1 leading-relaxed text-[var(--dim)]">
        10 أسئلة تتدرج من الأساسيات إلى القواعد المتقدمة، تُصحح على الخادم وتقترح مستوى الاشتراك المناسب.
        هذا الاختبار لاختيار مستواك قبل الدفع فقط — لا يفتح أي درس ولا يغيّر مستوى طالب له اشتراك سابق.
        {props.savedLevel ? ` مستواك المقترح المحفوظ: ${levelMeta(props.savedLevel as LevelId).nameAr} ${props.savedLevel}.` : ""}
      </p>
      {q.isPending ? (
        <p className="mt-6 font-bold text-[var(--dim)]">جارٍ تحميل أسئلة تحديد المستوى من الخادم…</p>
      ) : q.error || questions.length === 0 ? (
        <div className="mt-6 rounded-3xl border-2 border-[var(--border)] bg-[var(--surface)] p-6 text-center">
          <p className="font-black">تعذّر تحميل الاختبار.</p>
          <p className="mt-1 text-[var(--dim)]">{q.error instanceof Error ? q.error.message : "سجّل الدخول بحسابك أولًا."}</p>
          <button type="button" onClick={() => props.go("account")}
            className="mt-4 min-h-12 rounded-2xl bg-[var(--board)] px-6 py-3 font-black text-white">حسابي</button>
        </div>
      ) : (
        <div className="mt-5">
          <QuizRunner key={runId} questions={questions} title="اختبار تحديد المستوى" serverGraded
            onDone={(_score, _total, _answers, picks) => props.onSave(picks ?? [])} />
        </div>
      )}
      {props.result && (
        <div className="slide-in mt-4 rounded-3xl p-6 text-center text-white shadow"
          style={{ background: "linear-gradient(140deg, var(--board), var(--board-2))" }}>
          <GraduationCap size={40} className="mx-auto text-[var(--chalk)]" />
          <p className="mt-2 text-xl font-black">
            نتيجتك {props.result.score} من {props.result.total} — المستوى المقترح للاشتراك:
            {" "}{levelMeta(props.result.level as LevelId).nameAr}
            <span className="en"> {props.result.level}</span>
          </p>
          <p className="mt-1 opacity-90">{levelMeta(props.result.level as LevelId).desc}</p>
          <p className="mt-1 text-sm opacity-80">
            {props.saving ? "جارٍ الحفظ…" : "حُفظ الاقتراح في حسابك. ادفع رسوم المستوى من صفحة الرسوم، وبعد اعتماد الإدارة يُفعّل ويُفتح محتواه."}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => props.goPay && resultLevel ? props.goPay(resultLevel as LevelId) : props.go("fees")}
              className="min-h-12 rounded-2xl bg-[var(--chalk)] px-6 py-3 font-black text-[#241a02] active:translate-y-[2px] transition">
              ادفع واشترك في مستواك
            </button>
            <button type="button" onClick={() => setRunId((r) => r + 1)}
              className="inline-flex min-h-12 items-center gap-2 rounded-2xl border-2 border-white/50 px-5 py-3 font-bold active:translate-y-[2px] transition">
              <RotateCcw size={15} /> إعادة الاختبار
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ProgressPage(props: {
  state: State; doneMap: DoneMap; streak: number;
  openLesson: (id: string) => void; go: (p: Page) => void;
  onReset: () => void; resetting: boolean;
}) {
  const [confirmReset, setConfirmReset] = useState(false);
  const completed = props.state.lessons.filter((l) => l.completed);
  const known = props.state.cards.filter((c) => c.known).length;
  const learning = props.state.cards.filter((c) => !c.known).length;
  const totalWords = new Set(LESSONS.flatMap((l) => l.words.map((w) => w.en))).size;
  const avg = completed.length === 0 ? null
    : Math.round(completed.reduce((s, l) => s + (l.totalQuestions ? l.bestScore / l.totalQuestions : 0), 0) / completed.length * 100);

  const stats: [string, string][] = [
    [`${completed.length}`, `درس مكتمل من أصل ${LESSONS.length}`],
    [`${known}`, `كلمة متقنة من أصل ${totalWords}`],
    [`${props.streak}`, "أيام متتالية"],
    [avg === null ? "—" : `${avg}%`, "متوسط درجات الاختبارات"],
  ];

  return (
    <div className="pt-5">
      <h1 className="text-2xl font-black">تقدمي</h1>
      <p className="mt-1 text-[var(--dim)]">
        {props.state.placementLevel
          ? <>مستواك المقترح عند التسجيل: <b>{levelMeta(props.state.placementLevel as LevelId).nameAr} {props.state.placementLevel}</b> ({props.state.placementScore}/10). تقدمك هنا لدروس مستوى اشتراكك المفعّل فقط.</>
          : "تقدمك هنا لدروس مستوى اشتراكك المفعّل فقط."}
      </p>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([v, l]) => (
          <div key={l} className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 text-center shadow-sm">
            <p className="text-2xl font-black">{v}</p>
            <p className="mt-1 text-sm text-[var(--dim)]">{l}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-sm text-[var(--dim)]">كلمات ما زلت تتعلمها: {learning} · أيام نشاط مسجلة: {props.state.activityDays.length}</p>

      <h2 className="mt-7 text-lg font-black">التقدم حسب المستوى</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {LEVELS.filter((lv) => LESSONS.some((l) => l.level === lv.id)).map((lv) => {
          const lessons = LESSONS.filter((l) => l.level === lv.id);
          const done = lessons.filter((l) => props.doneMap.get(l.id)?.completed).length;
          return (
            <div key={lv.id} className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="font-black">{lv.nameAr}{lv.id !== "MED" && lv.id !== "KIDS" && <span className="en text-[var(--dim)]"> {lv.code}</span>}</p>
                <p className="text-sm font-bold text-[var(--dim)]">{done}/{lessons.length} دروس</p>
              </div>
              <div className="mt-2"><ProgressBar value={done} total={lessons.length} color={lv.color} /></div>
            </div>
          );
        })}
      </div>

      <h2 className="mt-7 text-lg font-black">دروسي المكتملة ودرجاتها</h2>
      {completed.length === 0 ? (
        <div className="mt-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
          <BookOpen size={36} className="mx-auto text-[var(--dim)]" />
          <p className="mt-2 font-bold">لا دروس مكتملة بعد — أكمل أول درس وستظهر درجته هنا.</p>
          <button type="button" onClick={() => props.go("levels")}
            className="mt-4 rounded-full bg-[var(--board)] px-6 py-2.5 font-black text-[#fdf6df] active:scale-95 transition">
            تصفح الدروس
          </button>
        </div>
      ) : (
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {LESSONS.filter((l) => props.doneMap.get(l.id)?.completed).map((lesson) => {
            const p = props.doneMap.get(lesson.id)!;
            return (
              <button key={lesson.id} type="button" onClick={() => props.openLesson(lesson.id)}
                className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-start shadow-sm active:scale-[.99] transition">
                <Check size={18} className="shrink-0 text-[var(--good)]" />
                <span className="flex-1 font-bold leading-snug">{lesson.titleAr}
                  <span className="block text-xs font-normal text-[var(--dim)]">محاولات الاختبار: {p.attempts}</span>
                </span>
                <span className="rounded-full bg-[var(--good)]/15 px-3 py-1 font-black text-[var(--good)]">{p.bestScore}/{p.totalQuestions}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-10 rounded-3xl border border-[var(--coral)]/40 bg-[var(--surface)] p-5">
        <p className="font-black">البدء من جديد</p>
        <p className="mt-1 text-sm text-[var(--dim)]">يمسح هذا كل الدروس المكتملة والدرجات وبطاقات المفردات وسلسلة الأيام ومستوى تحديد المستوى.</p>
        {!confirmReset ? (
          <button type="button" onClick={() => setConfirmReset(true)}
            className="mt-3 rounded-full border-2 border-[var(--coral)] px-5 py-2 font-black text-[var(--coral)] active:scale-95 transition">
            مسح كل تقدمي
          </button>
        ) : (
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="button" disabled={props.resetting} onClick={() => { props.onReset(); setConfirmReset(false); }}
              className="rounded-full bg-[var(--coral)] px-5 py-2 font-black text-white disabled:opacity-50 active:scale-95 transition">
              {props.resetting ? "جارٍ المسح…" : "نعم، امسح كل شيء"}
            </button>
            <button type="button" onClick={() => setConfirmReset(false)}
              className="rounded-full border border-[var(--border)] px-5 py-2 font-bold active:scale-95 transition">
              إلغاء
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
