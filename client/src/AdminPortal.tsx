/* BAASHMOHANDIS ADMINISTRATION PORTAL — بوابة إدارة منفصلة تمامًا عن
   واجهة الطلاب العامة (#/admin)، على نفس النظام وقاعدة البيانات
   المركزية. لا رابط لها في الواجهة العامة، والدخول بكلمة مرور + MFA
   وجلسة إدارة مستقلة، وكل قسم بصلاحية دقيقة تُفرض على الخادم. */
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award, BarChart3, Bell, BookOpen, Copy, CreditCard, Download, FileCheck2,
  GraduationCap, KeyRound, LayoutDashboard, LifeBuoy, Lock, LogOut, Menu,
  MessagesSquare, Plus, ScrollText, Search, Send, Settings, ShieldCheck,
  Trash2, UserCog, Users, X,
} from "lucide-react";
import { api, adminToken, setAdminToken, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields";
import type { Actions } from "../../server/src/actions";

const FIELDS = actionFields<typeof Actions>();
import { ErrorNote, btnGhost, btnPrimary, cardCls, inputCls, labelCls, successCls, warnCls } from "./ui";
import { levelName, type PageId, type Platform, type PlatformProps } from "./shared";
import { deviceLabel } from "./shared";
import { qrModules } from "./qrcode";
import {
  AdminPage, AiServicesAdmin, MethodsAdmin, OffersAdmin, OverviewAdmin,
  PricesRewardsAdmin, SimplePricesAdmin, WizardAdmin,
} from "./Platform";
import {
  AdminRoomPage, EnrollmentAdmin, HomeworkQueueAdmin, LessonControlAdmin, PolicyAdmin,
} from "./Academic";
import { AdminCertificatesPage } from "./Certificates";
import { SmartNotificationsAdmin } from "./Notifications";
import { SupportAdmin } from "./Support";
import { WhatsAppAdmin } from "./WhatsApp";
import { SecurityAdmin } from "./Security";
import { ReferralAdmin } from "./Academies";
import { AuthJourneyAdmin } from "./AuthJourney";
import { TasahilAdmin } from "./Tasahil";

type Status = ApiResponse<typeof api, "adminPortalStatus">;
type Section = "dashboard" | "readiness" | "students" | "academic" | "exams" | "certificates"
  | "finance" | "communications" | "support" | "staff" | "security" | "system" | "room";

const DARK_VARS = {
  "--bg": "#0b1220", "--surface": "#14213a", "--text": "#f1f5f9",
  "--dim": "#a8b8c8", "--border": "#263650", "--accent": "#4ade80",
  "--on-accent": "#052e16", "--board": "#0d5c3a", "--board-2": "#0f766e",
  "--chalk": "#e8b93e", "--coral": "#fb923c", "--good": "#4ade80",
  "--good-soft": "#14532d", "--sky-soft": "#0c3a54", "--amber-soft": "#4a3405",
} as CSSProperties;

const SECTIONS: { id: Section; ar: string; en: string; perm: string; icon: ReactNode }[] = [
  { id: "dashboard", ar: "لوحة التحكم", en: "Dashboard", perm: "dashboard.view", icon: <LayoutDashboard size={19} /> },
  { id: "readiness", ar: "جاهزية الإطلاق", en: "Launch Readiness", perm: "dashboard.view", icon: <BarChart3 size={19} /> },
  { id: "students", ar: "إدارة الطلاب", en: "Student Management", perm: "students.view", icon: <Users size={19} /> },
  { id: "academic", ar: "الإدارة الأكاديمية", en: "Academic Management", perm: "academic.view", icon: <BookOpen size={19} /> },
  { id: "exams", ar: "إدارة الامتحانات", en: "Examination Management", perm: "exams.view", icon: <FileCheck2 size={19} /> },
  { id: "certificates", ar: "إدارة الشهادات", en: "Certificate Management", perm: "certificates.view", icon: <Award size={19} /> },
  { id: "finance", ar: "المالية والاشتراكات", en: "Finance & Subscriptions", perm: "finance.view", icon: <CreditCard size={19} /> },
  { id: "communications", ar: "التواصل والإشعارات", en: "Communication & Notifications", perm: "communications.view", icon: <MessagesSquare size={19} /> },
  { id: "support", ar: "الدعم والشكاوى", en: "Support & Complaints", perm: "support.view", icon: <LifeBuoy size={19} /> },
  { id: "staff", ar: "الموظفون والصلاحيات", en: "Staff & Permissions", perm: "staff.view", icon: <UserCog size={19} /> },
  { id: "security", ar: "الأمان والتدقيق", en: "Security & Audit", perm: "security.view", icon: <ShieldCheck size={19} /> },
  { id: "system", ar: "إعدادات النظام", en: "System Settings", perm: "settings.view", icon: <Settings size={19} /> },
  { id: "room", ar: "غرفة الإدارة", en: "Admin Room", perm: "dashboard.view", icon: <Bell size={19} /> },
];

function sectionFromHash(): Section {
  try {
    const part = window.location.hash.replace("#/admin", "").replace(/^\//, "");
    return (SECTIONS.some((s) => s.id === part) ? part : "dashboard") as Section;
  } catch { return "dashboard"; }
}

/* بحث إداري شامل واحد: طالب/فاتورة/شهادة/طلب دعم/امتحان، وكل مجموعة
   تظهر بصلاحيتها فقط على الخادم، والنتيجة تنقلك لقسمها مباشرة. */
function GlobalSearch({ token, goSection }: {
  token?: string; goSection: (s: Section) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const q = useQuery({
    queryKey: ["admin-global-search", token ?? "", query],
    queryFn: () => api.adminGlobalSearch({ token, query }),
    enabled: query.trim().length >= 2,
  });
  const pick = (section: string, refId: string) => {
    try {
      if (section === "students") sessionStorage.setItem("admin-open-student", refId);
      if (section === "finance") sessionStorage.setItem("admin-finance-search", refId);
    } catch { /* ignore */ }
    setOpen(false); setQuery("");
    goSection((SECTIONS.some((s) => s.id === section) ? section : "dashboard") as Section);
  };
  return (
    <div className="relative mx-auto w-full max-w-7xl px-3 pb-2.5 sm:px-5">
      <label className="relative block">
        <span className="sr-only">بحث شامل في الإدارة</span>
        <Search size={18} className="absolute start-3.5 top-1/2 -translate-y-1/2 text-[#a8b8c8]" />
        <input {...FIELDS.adminGlobalSearch.query} value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
          className="min-h-11 w-full rounded-full border border-[#263650] bg-[#14213a] py-2 pe-4 ps-11 font-bold text-white placeholder:text-[#a8b8c8]"
          placeholder="بحث شامل: اسم طالب، بريد، رقم فاتورة، رقم شهادة، مرجع دعم…"
          aria-label="بحث شامل في الإدارة" />
      </label>
      {open && query.trim().length >= 2 && (
        <div className="absolute inset-x-3 top-full z-50 max-h-[70vh] overflow-y-auto rounded-[22px] border border-[#263650] bg-[#0f1a2e] p-3 shadow-2xl sm:inset-x-5"
          role="listbox" aria-label="نتائج البحث الشامل">
          {q.isPending && <p className="p-3 font-bold text-[#a8b8c8]">جارٍ البحث…</p>}
          <ErrorNote error={q.error} />
          {q.data && q.data.groups.length === 0 && (
            <p className="p-3 font-bold text-[#a8b8c8]">لا نتائج مطابقة في نطاق صلاحياتك.</p>
          )}
          {(q.data?.groups ?? []).map((g) => (
            <div key={g.id} className="mb-2">
              <p className="px-2 py-1 text-sm font-black text-[#e8b93e]">{g.titleAr}</p>
              {g.items.map((item) => (
                <button key={item.id} type="button" role="option" aria-selected="false"
                  onClick={() => pick(item.section, item.refId)}
                  className="block min-h-11 w-full rounded-2xl px-3 py-2 text-start hover:bg-[#14213a]">
                  <span className="block font-black">{item.title}</span>
                  <span className="block truncate text-sm font-bold text-[#a8b8c8]">{item.subtitle}</span>
                </button>
              ))}
            </div>
          ))}
          <button type="button" onClick={() => setOpen(false)}
            className="min-h-11 w-full rounded-full border border-[#263650] px-4 py-2 font-black">
            إغلاق النتائج
          </button>
        </div>
      )}
    </div>
  );
}

export function AdminPortal() {
  const qc = useQueryClient();
  const [token, setTokenState] = useState<string | undefined>(() => adminToken());
  const [section, setSectionState] = useState<Section>(() => sectionFromHash());
  const [lang, setLang] = useState<"ar" | "en">("ar");
  const [menuOpen, setMenuOpen] = useState(false);
  const setToken = (t: string | undefined) => { setAdminToken(t); setTokenState(t); };
  const setSection = (s: Section) => {
    setSectionState(s); setMenuOpen(false);
    try { window.history.replaceState(null, "", `#/admin/${s}`); } catch { /* ignore */ }
    window.scrollTo({ top: 0 });
  };
  useEffect(() => {
    const onHash = () => setSectionState(sectionFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const statusQ = useQuery({
    queryKey: ["admin-portal-status", token ?? ""],
    queryFn: () => api.adminPortalStatus({ token }),
  });
  const status: Status | undefined = statusQ.data;
  const authed = Boolean(status?.authenticated && token);
  const platformQ = useQuery({
    queryKey: ["platform", token ?? "", "admin-portal"],
    queryFn: () => api.getPlatform({ token, ownerEntry: true }),
    enabled: authed, refetchInterval: 60000, staleTime: 10000,
  });
  const logoutMut = useMutation({
    mutationFn: () => api.adminPortalLogout({ token }),
    onSettled: () => { setToken(undefined); void qc.invalidateQueries(); },
  });

  if (statusQ.isPending && !status) {
    return (
      <div dir="rtl" style={DARK_VARS}
        className="admin-portal flex min-h-screen w-full max-w-full items-center justify-center overflow-x-clip bg-[#0b1220] text-[#f1f5f9]">
        <p className="font-black" role="status">جارٍ فتح بوابة الإدارة…</p>
      </div>
    );
  }
  if (!authed) {
    return (
      <AdminLogin status={status} lang={lang} setLang={setLang}
        onToken={(t) => { setToken(t); void qc.invalidateQueries(); }} />
    );
  }
  const permissions = status?.permissions ?? [];
  const can = (perm: string) => permissions.includes(perm);
  const visibleSections = SECTIONS.filter((s) =>
    can(s.perm) && (s.id !== "room"
      || status?.role === "super_admin" || status?.role === "admin"));
  const activeSection = visibleSections.some((s) => s.id === section)
    ? section : visibleSections[0]?.id ?? "dashboard";
  const platform = platformQ.data as Platform | undefined;
  const go = (p: PageId) => {
    const map: Partial<Record<PageId, Section>> = {
      admin: "system", adminRoom: "room", about: "support", fees: "finance",
      account: "students", teacher: "academic", exams: "exams", academic: "academic",
    };
    setSection(map[p] ?? "dashboard");
  };
  const platformProps: PlatformProps | null = platform ? {
    platform, token, setToken: () => undefined, go,
    unlockedLevels: new Set(platform.access.activeLevels),
    openLesson: () => undefined, openHomework: () => undefined,
  } : null;
  const t = (ar: string, en: string) => (lang === "ar" ? ar : en);

  return (
    <div dir={lang === "ar" ? "rtl" : "ltr"} style={DARK_VARS}
      className="admin-portal min-h-screen w-full max-w-full overflow-x-clip bg-[#0b1220] text-[#f1f5f9]">
      {/* الشريط الجانبي الإداري — كمبيوتر */}
      <aside className="fixed inset-y-0 start-0 z-40 hidden w-72 flex-col overflow-y-auto border-e border-[#263650] bg-[#0f1a2e] lg:flex">
        <PortalBrand status={status} lang={lang} />
        <nav aria-label="أقسام بوابة الإدارة" className="flex-1 px-3 py-3">
          {visibleSections.map((s) => (
            <button key={s.id} type="button" aria-current={activeSection === s.id ? "page" : undefined}
              onClick={() => setSection(s.id)}
              className={`mb-1 flex min-h-12 w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-start font-black transition ${
                activeSection === s.id
                  ? "bg-[#0d5c3a] text-white shadow-[0_4px_0_rgba(0,0,0,.35)]"
                  : "text-[#a8b8c8] hover:bg-[#14213a] hover:text-white"}`}>
              {s.icon}
              <span className="min-w-0 flex-1">
                <span className="block leading-tight">{t(s.ar, s.en)}</span>
                <span className="en block text-[11px] font-bold opacity-70" dir="ltr">
                  {lang === "ar" ? s.en : s.ar}
                </span>
              </span>
            </button>
          ))}
        </nav>
        <div className="grid gap-2 p-4 pb-safe">
          <button type="button" onClick={() => setLang(lang === "ar" ? "en" : "ar")}
            className="min-h-11 rounded-full border border-[#263650] px-4 py-2 font-black">
            {lang === "ar" ? "English" : "العربية"}
          </button>
          <button type="button" disabled={logoutMut.isPending}
            onClick={() => logoutMut.mutate()}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#263650] px-4 py-2 font-black text-[#fb923c]">
            <LogOut size={17} /> {t("تسجيل الخروج من الإدارة", "Sign out")}
          </button>
        </div>
      </aside>

      <div className="min-w-0 max-w-full lg:ps-72">
        <header className="sticky top-0 z-30 border-b border-[#263650] bg-[#0f1a2e]/95 pt-safe backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 py-2.5 sm:px-5">
            <button type="button" aria-label="فتح قائمة الإدارة" onClick={() => setMenuOpen(true)}
              className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#263650] lg:hidden">
              <Menu size={20} />
            </button>
            <div className="min-w-0 flex-1">
              <p className="en truncate text-[11px] font-black uppercase tracking-[0.18em] text-[#e8b93e]" dir="ltr">
                BAASHMOHANDIS ADMIN
              </p>
              <p className="truncate text-lg font-black leading-tight">
                {t(SECTIONS.find((s) => s.id === activeSection)?.ar ?? "",
                  SECTIONS.find((s) => s.id === activeSection)?.en ?? "")}
              </p>
            </div>
            <div className="hidden text-end sm:block">
              <p className="font-black leading-tight">{status?.name}</p>
              <p className="text-xs font-bold text-[#a8b8c8]">{status?.roleAr}</p>
            </div>
            <button type="button" onClick={() => setLang(lang === "ar" ? "en" : "ar")}
              className="min-h-11 rounded-full border border-[#263650] px-3.5 py-2 text-sm font-black lg:hidden">
              {lang === "ar" ? "EN" : "عربي"}
            </button>
            <button type="button" aria-label={t("تسجيل الخروج من الإدارة", "Sign out")}
              disabled={logoutMut.isPending} onClick={() => logoutMut.mutate()}
              className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#263650] text-[#fb923c] lg:hidden">
              <LogOut size={19} />
            </button>
          </div>
          <GlobalSearch token={token} goSection={setSection} />
          {/* تنقل أقسام الإدارة — هاتف */}
          <nav aria-label="أقسام بوابة الإدارة" className="flex max-w-full gap-1.5 overflow-x-auto px-3 pb-2.5 lg:hidden">
            {visibleSections.map((s) => (
              <button key={s.id} type="button" aria-current={activeSection === s.id ? "page" : undefined}
                onClick={() => setSection(s.id)}
                className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-black ${
                  activeSection === s.id ? "bg-[#0d5c3a] text-white" : "bg-[#14213a] text-[#a8b8c8]"}`}>
                {s.icon} {t(s.ar, s.en)}
              </button>
            ))}
          </nav>
        </header>

        {menuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="قائمة بوابة الإدارة">
            <button type="button" aria-label="إغلاق القائمة" onClick={() => setMenuOpen(false)}
              className="absolute inset-0 h-full w-full bg-black/60" />
            <div className="absolute inset-y-0 start-0 flex w-[85vw] max-w-xs flex-col overflow-y-auto bg-[#0f1a2e] shadow-2xl">
              <div className="flex items-center justify-between pe-3">
                <PortalBrand status={status} lang={lang} />
                <button type="button" aria-label="إغلاق" onClick={() => setMenuOpen(false)}
                  className="rounded-full border border-[#263650] p-2"><X size={19} /></button>
              </div>
              <nav className="px-3 py-2" aria-label="أقسام بوابة الإدارة">
                {visibleSections.map((s) => (
                  <button key={s.id} type="button" onClick={() => setSection(s.id)}
                    className={`mb-1 flex min-h-12 w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-start font-black ${
                      activeSection === s.id ? "bg-[#0d5c3a] text-white" : "text-[#a8b8c8]"}`}>
                    {s.icon} {t(s.ar, s.en)}
                  </button>
                ))}
              </nav>
            </div>
          </div>
        )}

        <main className="mx-auto w-full min-w-0 max-w-7xl px-3 pb-16 sm:px-5">
          {!platformProps ? (
            <div className="grid gap-4 pt-6" aria-label="جارٍ تجهيز بوابة الإدارة">
              <div className="h-32 animate-pulse rounded-[24px] bg-[#14213a]" />
              <div className="grid grid-cols-2 gap-4">
                <div className="h-28 animate-pulse rounded-[24px] bg-[#14213a]" />
                <div className="h-28 animate-pulse rounded-[24px] bg-[#14213a]" />
              </div>
              <ErrorNote error={platformQ.error} />
            </div>
          ) : (
            <>
              {activeSection === "dashboard" && (
                <DashboardSection token={token} can={can} goSection={setSection} lang={lang} />
              )}
              {activeSection === "readiness" && (
                <ReadinessSection token={token} can={can} />
              )}
              {activeSection === "students" && (
                <StudentsSection token={token} can={can} platformProps={platformProps} />
              )}
              {activeSection === "academic" && (
                <AcademicSection token={token} can={can} platformProps={platformProps} />
              )}
              {activeSection === "exams" && (
                <ExamsSection token={token} can={can} platformProps={platformProps} />
              )}
              {activeSection === "certificates" && (
                <div className="pt-5"><AdminCertificatesPage token={token} /></div>
              )}
              {activeSection === "finance" && (
                <FinanceSection token={token} can={can} platformProps={platformProps} />
              )}
              {activeSection === "communications" && (
                <CommunicationsSection token={token} can={can} platformProps={platformProps} />
              )}
              {activeSection === "support" && (
                <div className="pt-5"><SupportAdmin token={token} /></div>
              )}
              {activeSection === "staff" && (
                <StaffSection token={token} can={can} status={status} />
              )}
              {activeSection === "security" && (
                <SecuritySection token={token} can={can} platformProps={platformProps} />
              )}
              {activeSection === "system" && (
                <SystemSection token={token} can={can} status={status} platformProps={platformProps} />
              )}
              {activeSection === "room" && <AdminRoomPage {...platformProps} />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

function PortalBrand({ status, lang }: { status?: Status; lang: "ar" | "en" }) {
  return (
    <div className="p-5 pb-3 pt-safe">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0d5c3a] text-[#e8b93e] shadow-[0_4px_0_rgba(0,0,0,.35)]">
          <GraduationCap size={26} />
        </span>
        <div className="min-w-0">
          <p className="en text-[15px] font-black leading-snug tracking-wide" dir="ltr">BAASHMOHANDIS ADMIN</p>
          <p className="text-xs font-bold text-[#a8b8c8]">
            {lang === "ar" ? "بوابة الإدارة الخاصة" : "Private Administration Portal"}
          </p>
        </div>
      </div>
      {status?.authenticated && (
        <div className="mt-4 rounded-2xl border border-[#263650] bg-[#14213a] p-3.5">
          <p className="font-black">{status.name}</p>
          <p className="mt-0.5 text-sm font-bold text-[#e8b93e]">{status.roleAr}</p>
          {status.email && <p className="en mt-0.5 truncate text-xs text-[#a8b8c8]" dir="ltr">{status.email}</p>}
        </div>
      )}
    </div>
  );
}

/* ================= دخول بوابة الإدارة ================= */
function QrImage({ text }: { text: string }) {
  const modules = useMemo(() => qrModules(text), [text]);
  if (!modules) return null;
  const n = modules.length;
  const cell = 6;
  return (
    <svg width={n * cell} height={n * cell} role="img" aria-label="رمز QR لإعداد تطبيق المصادقة"
      className="mx-auto rounded-xl bg-white p-2">
      {modules.map((row, y) => row.map((on, x) => on
        ? <rect key={`${x}-${y}`} x={x * cell} y={y * cell} width={cell} height={cell} fill="#0b1220" />
        : null))}
    </svg>
  );
}

function AdminLogin(props: {
  status?: Status; lang: "ar" | "en"; setLang: (l: "ar" | "en") => void;
  onToken: (t: string) => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [code, setCode] = useState("");
  const [stage, setStage] = useState<"login" | "create_owner" | "change_password" | "mfa_setup"
    | "mfa_verify" | "owner_setup" | "owner_verify">("login");
  const [ownerName, setOwnerName] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [setupDismissed, setSetupDismissed] = useState(false);
  useEffect(() => {
    if (props.status?.needsOwnerSetup && stage === "login" && !setupDismissed) {
      setStage("create_owner");
    }
  }, [props.status?.needsOwnerSetup, stage, setupDismissed]);
  const [secret, setSecret] = useState("");
  const [otpauth, setOtpauth] = useState("");
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState("");
  const label = deviceLabel();

  const loginMut = useMutation({
    mutationFn: () => api.adminPortalLogin({ email, password, deviceLabel: label }),
    onSuccess: (r) => {
      setNote(r.noteAr); setSecret(r.secret); setOtpauth(r.otpauth);
      setStage(r.stage as typeof stage);
    },
  });
  const createOwnerMut = useMutation({
    mutationFn: () => api.adminPortalCreateOwner({
      name: ownerName.trim(), email, password, deviceLabel: label,
    }),
    onSuccess: (r) => {
      setNote(r.noteAr); setSecret(r.secret); setOtpauth(r.otpauth);
      setConfirmPassword(""); setStage("mfa_setup");
    },
  });
  const changeMut = useMutation({
    mutationFn: () => api.adminPortalChangeInitialPassword({
      email, currentPassword: password, newPassword,
    }),
    onSuccess: (r) => {
      setNote(r.noteAr); setPassword(newPassword); setNewPassword("");
      setStage("login");
    },
  });
  const verifyMut = useMutation({
    mutationFn: () => api.adminPortalVerifyMfa({ email, password, code, deviceLabel: label }),
    onSuccess: (r) => props.onToken(r.token),
  });
  const ownerEnterMut = useMutation({
    mutationFn: () => api.adminPortalOwnerEnter({ deviceLabel: label }),
    onSuccess: (r) => {
      setNote(r.noteAr); setSecret(r.secret); setOtpauth(r.otpauth);
      setStage(r.stage === "setup" ? "owner_setup" : "owner_verify");
    },
  });
  const ownerVerifyMut = useMutation({
    mutationFn: () => api.adminPortalOwnerVerify({ code, deviceLabel: label }),
    onSuccess: (r) => props.onToken(r.token),
  });
  const [resetText, setResetText] = useState("");
  const [resetOpen, setResetOpen] = useState(false);
  const resetMut = useMutation({
    mutationFn: () => api.adminPortalOwnerResetMfa({ confirmText: resetText }),
    onSuccess: (r) => { setNote(r.noteAr); setStage("login"); setResetOpen(false); },
  });

  return (
    <div dir={props.lang === "ar" ? "rtl" : "ltr"} style={DARK_VARS}
      className="admin-portal min-h-screen w-full max-w-full overflow-x-clip bg-[#0b1220] text-[#f1f5f9]">
      <main className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-5 py-10 pb-safe">
        <span className="flex h-20 w-20 items-center justify-center rounded-[26px] bg-[#0d5c3a] text-[#e8b93e] shadow-[0_6px_0_rgba(0,0,0,.4)]">
          <ShieldCheck size={44} />
        </span>
        <p className="en mt-5 text-center text-[12px] font-black uppercase tracking-[0.22em] text-[#e8b93e]" dir="ltr">
          BAASHMOHANDIS ADMINISTRATION PORTAL
        </p>
        <h1 className="mt-2 text-center text-3xl font-black">بوابة إدارة باشمهندس</h1>
        <p className="mt-2 text-center font-bold leading-relaxed text-[#a8b8c8]">
          منطقة خاصة بالمدير والموظفين المخولين فقط. الدخول بكلمة المرور
          ورمز MFA، وكل عملية مسجلة بصلاحيات دقيقة.
        </p>
        <button type="button" onClick={() => props.setLang(props.lang === "ar" ? "en" : "ar")}
          className="mt-3 min-h-11 rounded-full border border-[#263650] px-4 py-2 text-sm font-black">
          {props.lang === "ar" ? "English" : "العربية"}
        </button>

        <section className="mt-6 w-full rounded-[24px] border border-[#263650] bg-[#0f1a2e] p-5 shadow-2xl"
          aria-label="تسجيل دخول الإدارة">
          {note && <p className={successCls} role="status">{note}</p>}
          {formError && <p className={warnCls} role="alert">{formError}</p>}

          {stage === "create_owner" && props.status?.needsOwnerSetup && (
            <form noValidate onSubmit={(e) => {
              e.preventDefault();
              if (ownerName.trim().length < 2) { setFormError("اكتب اسم المالك."); return; }
              if (!email.trim()) { setFormError("اكتب بريد المالك."); return; }
              if (password.length < 10 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
                setFormError("كلمة المرور 10 أحرف على الأقل وفيها حرف ورقم."); return;
              }
              if (password !== confirmPassword) { setFormError("كلمتا المرور غير متطابقتين."); return; }
              setFormError(""); createOwnerMut.mutate();
            }} className="grid gap-3" aria-label="إنشاء حساب المالك">
              <div className="rounded-2xl border border-[#e8b93e] bg-[#14213a] p-4">
                <p className="text-xl font-black text-[#e8b93e]">إنشاء حساب المالك</p>
                <p className="mt-1 font-bold leading-relaxed text-[#a8b8c8]">
                  دي أول مرة تُفتح فيها الإدارة وما في حساب مالك بعد. أنشئ حسابك
                  هنا مرة واحدة، وبعدها حيختفي النموذج نهائيًا. لو بريدك مسجل
                  كطالب، اكتب كلمة مرور حسابك الحالية.
                </p>
              </div>
              <label><span className={labelCls}>اسم المالك</span>
                <input {...FIELDS.adminPortalCreateOwner.name} autoComplete="name" value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)} className={inputCls}
                  aria-label="اسم المالك" /></label>
              <label><span className={labelCls}>بريد المالك</span>
                <input {...FIELDS.adminPortalCreateOwner.email} type="email" autoComplete="username" dir="ltr" value={email}
                  onChange={(e) => setEmail(e.target.value)} className={inputCls}
                  aria-label="بريد المالك" /></label>
              <label><span className={labelCls}>كلمة المرور (10 أحرف على الأقل، حرف ورقم)</span>
                <input {...FIELDS.adminPortalCreateOwner.password} type="password" autoComplete="new-password" value={password}
                  onChange={(e) => setPassword(e.target.value)} className={inputCls}
                  aria-label="كلمة مرور المالك" /></label>
              <label><span className={labelCls}>تأكيد كلمة المرور</span>
                <input type="password" autoComplete="new-password" value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)} className={inputCls}
                  aria-label="تأكيد كلمة مرور المالك" /></label>
              <button type="submit" disabled={createOwnerMut.isPending} className={`${btnPrimary} w-full`}>
                <ShieldCheck size={18} /> {createOwnerMut.isPending ? "جارٍ إنشاء حساب المالك…" : "إنشاء حساب المالك وإعداد MFA"}
              </button>
              <ErrorNote error={createOwnerMut.error} />
              <button type="button" onClick={() => { setSetupDismissed(true); setStage("login"); }}
                className="font-black text-[#a8b8c8] underline">عندي حساب إدارة، تسجيل الدخول</button>
            </form>
          )}

          {stage === "login" && (
            <form noValidate onSubmit={(e) => {
              e.preventDefault();
              if (!email.trim() || !password) {
                setFormError("اكتب بريدك الإداري وكلمة مرورك أولًا."); return;
              }
              setFormError(""); loginMut.mutate();
            }} className="grid gap-3">
              <label><span className={labelCls}>البريد الإداري</span>
                <input {...FIELDS.adminPortalLogin.email} type="email" autoComplete="username" dir="ltr" value={email}
                  onChange={(e) => setEmail(e.target.value)} className={inputCls}
                  aria-label="البريد الإداري" /></label>
              <label><span className={labelCls}>كلمة المرور</span>
                <input {...FIELDS.adminPortalLogin.password} type="password" autoComplete="current-password" value={password}
                  onChange={(e) => setPassword(e.target.value)} className={inputCls}
                  aria-label="كلمة المرور" /></label>
              <button type="submit" disabled={loginMut.isPending} className={`${btnPrimary} w-full`}>
                <Lock size={18} /> {loginMut.isPending ? "جارٍ التحقق…" : "دخول بوابة الإدارة"}
              </button>
              <ErrorNote error={loginMut.error} />
              {props.status?.needsOwnerSetup && (
                <button type="button" onClick={() => { setSetupDismissed(false); setStage("create_owner"); }}
                  className="min-h-11 rounded-2xl border-2 border-[#e8b93e] px-4 py-2 font-black text-[#e8b93e]">
                  إنشاء حساب المالك
                </button>
              )}
            </form>
          )}

          {stage === "change_password" && (
            <form noValidate onSubmit={(e) => {
              e.preventDefault();
              if (newPassword.length < 10) {
                setFormError("كلمة المرور الجديدة 10 أحرف على الأقل."); return;
              }
              setFormError(""); changeMut.mutate();
            }} className="grid gap-3">
              <label><span className={labelCls}>كلمة مرور جديدة (10 أحرف على الأقل)</span>
                <input {...FIELDS.adminPortalChangeInitialPassword.newPassword} type="password" autoComplete="new-password" value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)} className={inputCls}
                  aria-label="كلمة مرور جديدة" /></label>
              <button type="submit" disabled={changeMut.isPending} className={`${btnPrimary} w-full`}>
                حفظ كلمة المرور الجديدة
              </button>
              <ErrorNote error={changeMut.error} />
            </form>
          )}

          {(stage === "mfa_setup" || stage === "owner_setup") && (
            <div className="grid gap-3 text-center">
              <p className="font-black">إعداد المصادقة متعددة العوامل MFA</p>
              {otpauth && <QrImage text={otpauth} />}
              <p className="text-sm font-bold text-[#a8b8c8]">
                امسح الرمز بتطبيق مصادقة، أو أدخل السر يدويًا:
              </p>
              <p className="en break-all rounded-2xl bg-[#14213a] p-3 font-black tracking-widest" dir="ltr">
                {secret}
              </p>
            </div>
          )}

          {stage !== "login" && stage !== "create_owner" && stage !== "change_password" && (
            <form noValidate onSubmit={(e) => {
              e.preventDefault();
              if (code.replace(/[^0-9]/g, "").length !== 6) {
                setFormError("أدخل رمز MFA المكوّن من 6 أرقام."); return;
              }
              setFormError("");
              if (stage === "owner_setup" || stage === "owner_verify") ownerVerifyMut.mutate();
              else verifyMut.mutate();
            }} className="mt-3 grid gap-3">
              <label><span className={labelCls}>رمز MFA من تطبيق المصادقة</span>
                <input {...FIELDS.adminPortalVerifyMfa.code} inputMode="numeric" autoComplete="one-time-code" dir="ltr" value={code}
                  onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
                  className={`${inputCls} text-center text-2xl tracking-[0.4em]`}
                  aria-label="رمز MFA" placeholder="000000" /></label>
              <button type="submit" disabled={verifyMut.isPending || ownerVerifyMut.isPending}
                className={`${btnPrimary} w-full`}>
                <ShieldCheck size={18} /> تأكيد ودخول بوابة الإدارة
              </button>
              <ErrorNote error={verifyMut.error} />
              <ErrorNote error={ownerVerifyMut.error} />
              <button type="button" onClick={() => { setStage("login"); setCode(""); }}
                className="font-black text-[#a8b8c8] underline">رجوع</button>
            </form>
          )}

          {props.status?.isOwnerViewer && stage === "login" && (
            <div className="mt-5 border-t border-[#263650] pt-4">
              <button type="button" disabled={ownerEnterMut.isPending}
                onClick={() => ownerEnterMut.mutate()}
                className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#e8b93e] px-6 py-3.5 text-lg font-black text-[#e8b93e] transition active:translate-y-[2px] disabled:opacity-60">
                <ShieldCheck size={20} />
                {ownerEnterMut.isPending ? "جارٍ التحقق…" : "دخول المدير الرئيسي (المالك) مع MFA"}
              </button>
              <ErrorNote error={ownerEnterMut.error} />
              {!resetOpen ? (
                <button type="button" onClick={() => setResetOpen(true)}
                  className="mt-3 w-full text-sm font-bold text-[#a8b8c8] underline">
                  فقدت تطبيق المصادقة؟ إعادة إعداد MFA للمالك
                </button>
              ) : (
                <div className="mt-3 grid gap-2">
                  <label><span className={labelCls}>اكتب RESET لإعادة إعداد MFA وإنهاء كل جلسات الإدارة</span>
                    <input {...FIELDS.adminPortalOwnerResetMfa.confirmText} dir="ltr" value={resetText} onChange={(e) => setResetText(e.target.value)}
                      className={inputCls} aria-label="تأكيد إعادة إعداد MFA" /></label>
                  <button type="button" disabled={resetMut.isPending}
                    onClick={() => resetMut.mutate()} className={btnGhost}>
                    إعادة إعداد MFA للمالك
                  </button>
                  <ErrorNote error={resetMut.error} />
                </div>
              )}
            </div>
          )}
        </section>
        <p className="mt-5 max-w-sm text-center text-sm font-bold leading-relaxed text-[#a8b8c8]">
          طالب؟ هذه ليست واجهة الطلاب. ارجع إلى رابط المنصة العام دون
          مسار الإدارة لتسجيل الدخول أو إنشاء حساب.
        </p>
      </main>
    </div>
  );
}

/* ================= لوحة التحكم المركزية ================= */
function BarChart({ title, rows }: { title: string; rows: { label: string; value: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <section className={cardCls} aria-label={title}>
      <h2 className="flex items-center gap-2 font-black"><BarChart3 size={18} /> {title}</h2>
      <div className="mt-4 flex h-36 items-end gap-1.5" role="img"
        aria-label={rows.map((r) => `${r.label}: ${r.value}`).join("، ")}>
        {rows.map((r) => (
          <div key={r.label} className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <span className="text-xs font-black text-[var(--good)]">{r.value || ""}</span>
            <div className="w-full rounded-t-lg bg-[var(--board)]"
              style={{ height: `${Math.max(4, (r.value / max) * 96)}px` }} />
            <span className="w-full truncate text-center text-[10px] font-bold text-[var(--dim)]">
              {r.label}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function DashboardSection({ token, can, goSection, lang }: {
  token?: string; can: (p: string) => boolean;
  goSection: (s: Section) => void; lang: "ar" | "en";
}) {
  const q = useQuery({
    queryKey: ["admin-dashboard", token ?? ""],
    queryFn: () => api.adminDashboard({ token }),
    refetchInterval: 60000,
  });
  if (q.isPending) return <p className="py-10 text-center font-bold text-[var(--dim)]">جارٍ تحميل إحصائيات المنصة الحقيقية…</p>;
  if (!q.data) return <div className="pt-5"><ErrorNote error={q.error} /></div>;
  const s = q.data.stats;
  const cards: { value: string; label: string; section?: Section; show: boolean }[] = [
    { value: `${s.totalStudents}`, label: "إجمالي الطلاب المسجلين", section: "students", show: can("students.view") },
    { value: `${s.activeStudents}`, label: "طلاب نشطون باشتراك مفعّل", section: "students", show: can("students.view") },
    { value: `${s.newStudents7d}`, label: "طلاب جدد (7 أيام)", section: "students", show: can("students.view") },
    { value: `${s.incompleteRegistration}`, label: "لم يكملوا التسجيل", section: "students", show: can("students.view") },
    { value: `${s.activeSubscriptions}`, label: "اشتراكات نشطة", section: "finance", show: can("finance.view") },
    { value: `${s.expiredSubscriptions}`, label: "اشتراكات منتهية", section: "finance", show: can("finance.view") },
    { value: `${s.pendingPayments}`, label: "مدفوعات قيد المراجعة", section: "finance", show: can("finance.view") },
    { value: `${s.approvedPayments}`, label: "مدفوعات معتمدة", section: "finance", show: can("finance.view") },
    { value: `${s.pendingRefunds}`, label: "طلبات استرداد مفتوحة", section: "finance", show: can("finance.view") },
    { value: s.revenueSdg === null ? "—" : s.revenueSdg.toLocaleString("ar-SD"), label: "إيرادات معتمدة (جنيه)", section: "finance", show: can("finance.view") },
    { value: `${s.academies} / ${s.courses} / ${s.levels}`, label: "أكاديميات / كورسات منشورة / مستويات", section: "academic", show: can("academic.view") },
    { value: `${s.activeExams}`, label: "امتحانات منشورة نشطة", section: "exams", show: can("exams.view") },
    { value: `${s.certificatesIssued}`, label: "شهادات صادرة صالحة", section: "certificates", show: can("certificates.view") },
    { value: `${s.referrals} / ${s.referralRewards}`, label: "إحالات / مكافآت متاحة", section: "finance", show: can("finance.view") },
    { value: `${s.openSupport}`, label: "طلبات دعم مفتوحة", section: "support", show: can("support.view") },
    { value: `${s.systemNotifications}`, label: "إشعارات نظام غير مقروءة", section: "room", show: true },
    { value: `${s.securityAlerts24h}`, label: "تنبيهات أمنية (24 ساعة)", section: "security", show: can("security.view") },
  ];
  return (
    <div className="grid gap-4 pt-5">
      <div>
        <h1 className="text-3xl font-black">
          {lang === "ar" ? "لوحة تحكم المدير" : "Administration Dashboard"}
        </h1>
        <p className="mt-1 font-bold text-[var(--dim)]">
          إحصائيات حقيقية من قاعدة بيانات المنصة المركزية — لا أرقام تجريبية.
        </p>
      </div>
      {q.data.alerts.length > 0 && (
        <section className="rounded-[24px] border-2 border-[var(--coral)] bg-[var(--amber-soft)] p-4" aria-label="تنبيهات تحتاج انتباهك">
          <h2 className="font-black">تنبيهات تحتاج انتباهك</h2>
          <ul className="mt-2 grid gap-1 font-bold">
            {q.data.alerts.map((a) => <li key={a}>• {a}</li>)}
          </ul>
        </section>
      )}
      <section className={cardCls} aria-label="إجراءات سريعة">
        <h2 className="font-black">إجراءات سريعة — قوائم تحتاج قرارك</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {can("finance.view") && (
            <button type="button" onClick={() => goSection("finance")} className={btnPrimary}>
              <CreditCard size={17} /> مراجعة مدفوعات ({s.pendingPayments})
            </button>
          )}
          {can("students.view") && (
            <button type="button" onClick={() => goSection("students")} className={btnGhost}>
              <Users size={17} /> تسجيلات لم تكتمل ({s.incompleteRegistration})
            </button>
          )}
          {can("support.view") && (
            <button type="button" onClick={() => goSection("support")} className={btnGhost}>
              <LifeBuoy size={17} /> دعم مفتوح ({s.openSupport})
            </button>
          )}
          {can("finance.view") && (
            <button type="button" onClick={() => goSection("finance")} className={btnGhost}>
              <ScrollText size={17} /> استرداد مفتوح ({s.pendingRefunds})
            </button>
          )}
          {can("certificates.view") && (
            <button type="button" onClick={() => goSection("certificates")} className={btnGhost}>
              <Award size={17} /> الشهادات
            </button>
          )}
          {can("security.view") && (
            <button type="button" onClick={() => goSection("security")} className={btnGhost}>
              <ShieldCheck size={17} /> الأمان والنسخ الاحتياطي
            </button>
          )}
          <button type="button" onClick={() => goSection("readiness")} className={btnGhost}>
            <BarChart3 size={17} /> جاهزية الإطلاق
          </button>
        </div>
      </section>
      <div className="grid min-w-0 grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        {cards.filter((c) => c.show).map((c) => (
          <button key={c.label} type="button"
            onClick={() => c.section && goSection(c.section)}
            className="min-w-0 max-w-full rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-3 text-start shadow-sm transition hover:border-[var(--good)] active:translate-y-[2px] sm:p-4">
            <p className="text-2xl font-black text-[var(--good)]">{c.value}</p>
            <p className="mt-1 break-words text-sm font-bold leading-relaxed text-[var(--dim)]">{c.label}</p>
          </button>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <BarChart title="تسجيلات الطلاب — آخر 14 يومًا"
          rows={q.data.registrations14d.map((r) => ({ label: r.day.slice(5), value: r.count }))} />
        {q.data.revenueByMonth.length > 0 && (
          <BarChart title="الإيرادات المعتمدة شهريًا (جنيه)"
            rows={q.data.revenueByMonth.map((r) => ({ label: r.month, value: r.sdg }))} />
        )}
        <section className={cardCls} aria-label="المدفوعات بحسب الحالة">
          <h2 className="font-black">المدفوعات بحسب الحالة</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {q.data.paymentsByStatus.map((r) => (
              <span key={r.status} className="rounded-full bg-[var(--bg)] px-3.5 py-2 font-black">
                {r.status}: {r.count}
              </span>
            ))}
            {q.data.paymentsByStatus.length === 0 && <p className="text-[var(--dim)]">لا مدفوعات بعد.</p>}
          </div>
          <h2 className="mt-5 font-black">الاشتراكات النشطة بحسب المستوى</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {q.data.subscriptionsByLevel.map((r) => (
              <span key={r.level} className="rounded-full bg-[var(--good-soft)] px-3.5 py-2 font-black">
                {levelName(r.level)}: {r.count}
              </span>
            ))}
            {q.data.subscriptionsByLevel.length === 0 && <p className="text-[var(--dim)]">لا اشتراكات نشطة بعد.</p>}
          </div>
        </section>
        {q.data.recentActivity.length > 0 && (
          <section className={cardCls} aria-label="أحدث العمليات الإدارية">
            <h2 className="flex items-center gap-2 font-black"><ScrollText size={18} /> أحدث العمليات الإدارية</h2>
            <div className="mt-3 grid gap-2">
              {q.data.recentActivity.map((a, i) => (
                <div key={i} className="rounded-2xl bg-[var(--bg)] p-3 text-sm">
                  <p className="font-black">{a.action} <span className="text-[var(--dim)]">· {a.actor}</span></p>
                  <p className="mt-0.5 break-words font-bold text-[var(--dim)]">
                    {a.details} · {a.createdAt.slice(0, 16).replace("T", " ")}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

/* ================= إدارة الطلاب ================= */
function downloadText(filename: string, text: string, mime = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

/* إجراءات ملف الطالب الكاملة: اشتراكاته (تمديد/إيقاف/تفعيل/إنهاء)،
   منح يدوي موثق، إشعار فردي، إعادة كلمة مرور، وتوثيق/إعادة رمز البريد.
   كل زر بصلاحيته ويُفرض على الخادم ويُدقق. */
function StudentActions({ token, can, student, subscriptions }: {
  token?: string; can: (p: string) => boolean;
  student: { id: string; name: string; emailVerificationStatus: string };
  subscriptions: { id: string; level: string; status: string; expiresAt: string; remainingDays: number }[];
}) {
  const qc = useQueryClient();
  const [grant, setGrant] = useState({ level: "A1", days: "", reason: "" });
  const [note, setNote] = useState({ title: "", body: "" });
  const [reset, setReset] = useState({ password: "", reason: "" });
  const [formError, setFormError] = useState("");
  const done = () => { void qc.invalidateQueries(); };
  const subMut = useMutation({
    mutationFn: (a: { subscriptionId: string; action: "extend30" | "expireNow" | "suspend" | "reactivate" | "complete" }) =>
      api.adminSetSubscription({ token, ...a }),
    onSuccess: done,
  });
  const grantMut = useMutation({
    mutationFn: () => api.adminGrantSubscription({
      token, userId: student.id, level: grant.level,
      durationDays: grant.days ? Number(grant.days) : null, reason: grant.reason,
    }),
    onSuccess: () => { setGrant({ ...grant, reason: "" }); done(); },
  });
  const noteMut = useMutation({
    mutationFn: () => api.adminBroadcast({ token, ...note, userId: student.id }),
    onSuccess: () => { setNote({ title: "", body: "" }); done(); },
  });
  const resetMut = useMutation({
    mutationFn: () => api.adminResetUserPassword({
      token, userId: student.id,
      temporaryPassword: reset.password, reason: reset.reason,
    }),
    onSuccess: () => { setReset({ password: "", reason: "" }); done(); },
  });
  const verifyMut = useMutation({
    mutationFn: () => api.adminVerifyEmail({ token, userId: student.id }),
    onSuccess: done,
  });
  const resendMut = useMutation({
    mutationFn: () => api.adminResendEmailOtp({ token, userId: student.id }),
    onSuccess: done,
  });
  const subActions: { id: "extend30" | "reactivate" | "suspend" | "expireNow" | "complete"; label: string }[] = [
    { id: "extend30", label: "تمديد 30 يومًا" },
    { id: "reactivate", label: "إعادة تفعيل بالمدة المضبوطة" },
    { id: "suspend", label: "إيقاف مؤقت" },
    { id: "complete", label: "تعليم كمكتمل" },
    { id: "expireNow", label: "إنهاء فورًا" },
  ];
  return (
    <div className="mt-4 grid gap-4">
      {can("finance.update") && subscriptions.length > 0 && (
        <section className="rounded-2xl border border-[var(--border)] p-4" aria-label="إدارة اشتراكات الطالب">
          <h3 className="font-black">إدارة اشتراكات {student.name}</h3>
          <div className="mt-3 grid gap-3">
            {subscriptions.map((x) => (
              <div key={x.id} className="rounded-2xl bg-[var(--bg)] p-3.5">
                <p className="font-black">
                  {levelName(x.level)} — {x.status} · حتى {x.expiresAt.slice(0, 10)}
                  {x.remainingDays > 0 ? ` · متبقي ${x.remainingDays} يومًا` : ""}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {subActions.map((a) => (
                    <button key={a.id} type="button" disabled={subMut.isPending}
                      onClick={() => subMut.mutate({ subscriptionId: x.id, action: a.id })}
                      className={btnGhost}>
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <ErrorNote error={subMut.error} />
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {can("finance.approve") && (
          <form noValidate className="grid gap-3 rounded-2xl border border-[var(--border)] p-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (grant.reason.trim().length < 3) {
                setFormError("اكتب سبب منح الاشتراك للتدقيق."); return;
              }
              setFormError(""); grantMut.mutate();
            }}>
            <h3 className="font-black">منح اشتراك يدوي موثق</h3>
            <p className="text-sm font-bold text-[var(--dim)]">
              لدفع نقدي أو منحة أو تصحيح. لا يُمنح قبل توثيق البريد، ولا
              يتكرر اشتراك نشط في نفس الدورة.
            </p>
            <label><span className={labelCls}>الدورة/المستوى</span>
              <select value={grant.level} aria-label="دورة المنح"
                onChange={(e) => setGrant({ ...grant, level: e.target.value })}
                className={inputCls}>
                {["KIDS", "A1", "A2", "B1", "B2", "C1", "C2", "MED", "TASAHIL", "DEEP", "ALL"]
                  .map((l) => <option key={l} value={l}>{levelName(l)}</option>)}
              </select></label>
            <label><span className={labelCls}>المدة بالأيام (فارغ = مدة الدورة المضبوطة)</span>
              <input {...FIELDS.adminGrantSubscription.durationDays} type="number" dir="ltr"
                value={grant.days} aria-label="مدة المنح بالأيام"
                onChange={(e) => setGrant({ ...grant, days: e.target.value.replace(/[^0-9]/g, "") })}
                className={inputCls} /></label>
            <label><span className={labelCls}>سبب المنح (لازم للتدقيق)</span>
              <input {...FIELDS.adminGrantSubscription.reason} value={grant.reason}
                aria-label="سبب منح الاشتراك"
                onChange={(e) => setGrant({ ...grant, reason: e.target.value })}
                className={inputCls} /></label>
            <button type="submit" disabled={grantMut.isPending}
              className={`${btnPrimary} justify-self-start`}>
              منح الاشتراك وتفعيله
            </button>
            {grantMut.isSuccess && <p className={successCls} role="status">{grantMut.data.noteAr}</p>}
            <ErrorNote error={grantMut.error} />
          </form>
        )}

        {can("communications.create") && (
          <form noValidate className="grid gap-3 rounded-2xl border border-[var(--border)] p-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!note.title.trim()) { setFormError("اكتب عنوان الإشعار."); return; }
              setFormError(""); noteMut.mutate();
            }}>
            <h3 className="flex items-center gap-2 font-black">
              <Send size={18} /> إشعار فردي لهذا الطالب
            </h3>
            <label><span className={labelCls}>العنوان</span>
              <input {...FIELDS.adminBroadcast.title} value={note.title}
                aria-label="عنوان إشعار الطالب"
                onChange={(e) => setNote({ ...note, title: e.target.value })}
                className={inputCls} /></label>
            <label><span className={labelCls}>النص</span>
              <textarea {...FIELDS.adminBroadcast.body} rows={3} value={note.body}
                aria-label="نص إشعار الطالب"
                onChange={(e) => setNote({ ...note, body: e.target.value })}
                className={inputCls} /></label>
            <button type="submit" disabled={noteMut.isPending}
              className={`${btnPrimary} justify-self-start`}>
              إرسال الإشعار
            </button>
            {noteMut.isSuccess && <p className={successCls} role="status">أُرسل الإشعار إلى {student.name}.</p>}
            <ErrorNote error={noteMut.error} />
          </form>
        )}

        {can("students.update") && (
          <form noValidate className="grid gap-3 rounded-2xl border border-[var(--border)] p-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (reset.password.length < 10) {
                setFormError("كلمة المرور المؤقتة 10 أحرف على الأقل."); return;
              }
              if (reset.reason.trim().length < 3) {
                setFormError("اكتب سبب إعادة كلمة المرور للتدقيق."); return;
              }
              setFormError(""); resetMut.mutate();
            }}>
            <h3 className="flex items-center gap-2 font-black">
              <KeyRound size={18} /> إعادة تعيين كلمة المرور
            </h3>
            <p className="text-sm font-bold text-[var(--dim)]">
              كلمة مؤقتة تُسلّم للطالب بقناة آمنة، تُنهى جلساته ويُطلب منه
              تغييرها عند أول دخول.
            </p>
            <label><span className={labelCls}>كلمة مرور مؤقتة</span>
              <input {...FIELDS.adminResetUserPassword.temporaryPassword} type="password"
                value={reset.password} aria-label="كلمة مرور الطالب المؤقتة"
                onChange={(e) => setReset({ ...reset, password: e.target.value })}
                className={inputCls} /></label>
            <label><span className={labelCls}>سبب إعادة التعيين</span>
              <input {...FIELDS.adminResetUserPassword.reason} value={reset.reason}
                aria-label="سبب إعادة كلمة المرور"
                onChange={(e) => setReset({ ...reset, reason: e.target.value })}
                className={inputCls} /></label>
            <button type="submit" disabled={resetMut.isPending}
              className={`${btnPrimary} justify-self-start`}>
              تعيين كلمة المرور المؤقتة
            </button>
            {resetMut.isSuccess && <p className={successCls} role="status">{resetMut.data.noteAr}</p>}
            <ErrorNote error={resetMut.error} />
          </form>
        )}

        {can("students.update") && student.emailVerificationStatus !== "verified" && (
          <section className="grid content-start gap-3 rounded-2xl border-2 border-[var(--chalk)] p-4"
            aria-label="توثيق بريد الطالب">
            <h3 className="font-black">بريد هذا الطالب غير موثّق بعد</h3>
            <p className="text-sm font-bold text-[var(--dim)]">
              لا دفع ولا تفعيل ولا منح قبل التوثيق. أعد إرسال الرمز، أو
              وثّق يدويًا فقط بعد التحقق من هوية الطالب.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={resendMut.isPending}
                onClick={() => resendMut.mutate()} className={btnGhost}>
                إعادة إرسال رمز التحقق
              </button>
              <button type="button" disabled={verifyMut.isPending}
                onClick={() => verifyMut.mutate()} className={btnPrimary}>
                توثيق يدوي بعد التحقق من الهوية
              </button>
            </div>
            {resendMut.isSuccess && <p className={successCls} role="status">{resendMut.data.noteAr}</p>}
            {verifyMut.isSuccess && <p className={successCls} role="status">وُثّق بريد {student.name} يدويًا ونُقل لاختيار الكورس والدفع.</p>}
            <ErrorNote error={resendMut.error} />
            <ErrorNote error={verifyMut.error} />
          </section>
        )}
      </div>
      {formError && <p className={warnCls} role="alert">{formError}</p>}
    </div>
  );
}

function StudentsSection({ token, can, platformProps }: {
  token?: string; can: (p: string) => boolean; platformProps: PlatformProps;
}) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [levelFilter, setLevelFilter] = useState("");
  const [limit, setLimit] = useState(200);
  const [selected, setSelected] = useState(() => {
    try {
      const preset = sessionStorage.getItem("admin-open-student") ?? "";
      sessionStorage.removeItem("admin-open-student");
      return preset;
    } catch { return ""; }
  });
  const listQ = useQuery({
    queryKey: ["admin-students", token ?? "", search, statusFilter, levelFilter, limit],
    queryFn: () => api.adminStudents({
      token, search, status: statusFilter, level: levelFilter, limit,
    }),
  });
  const detailQ = useQuery({
    queryKey: ["admin-student", token ?? "", selected],
    queryFn: () => api.adminStudentDetail({ token, userId: selected }),
    enabled: Boolean(selected),
  });
  const exportMut = useMutation({
    mutationFn: () => api.adminExportStudents({ token, search }),
    onSuccess: (r) => downloadText(r.filename, r.csv),
  });
  const [edit, setEdit] = useState({ name: "", phone: "", level: "", country: "", reason: "" });
  useEffect(() => {
    const st = detailQ.data?.student;
    if (st) setEdit({ name: st.name, phone: st.phone, level: st.level, country: st.country, reason: "" });
  }, [detailQ.data?.student.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const updateMut = useMutation({
    mutationFn: (status?: "active" | "suspended") => api.adminUpdateStudent({
      token, userId: selected, name: edit.name, phone: edit.phone,
      level: edit.level, country: edit.country, status, reason: edit.reason,
    }),
    onSuccess: () => { void qc.invalidateQueries(); },
  });
  const detail = detailQ.data;
  return (
    <div className="grid gap-4 pt-5">
      <section className={cardCls} aria-label="إدارة الطلاب">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="flex items-center gap-2 text-2xl font-black">
            <Users size={24} /> إدارة الطلاب <span className="en text-base text-[var(--dim)]" dir="ltr">Student Management</span>
          </h1>
          {can("students.export") && (
            <button type="button" disabled={exportMut.isPending}
              onClick={() => exportMut.mutate()} className={`${btnGhost} ms-auto`}>
              <Download size={17} /> تصدير CSV
            </button>
          )}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_220px_220px]">
          <label>
            <span className={labelCls}>بحث بالاسم أو المعرف أو البريد أو الهاتف</span>
            <span className="relative block">
              <Search size={18} className="absolute start-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
              <input {...FIELDS.adminStudents.search} value={search} onChange={(e) => setSearch(e.target.value)}
                className={`${inputCls} ps-11`} aria-label="بحث الطلاب" placeholder="ابحث…" />
            </span>
          </label>
          <label>
            <span className={labelCls}>حالة الحساب</span>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
              className={inputCls} aria-label="تصفية بحالة الحساب">
              <option value="">كل الحالات</option>
              <option value="active">مفعّل</option>
              <option value="pending_email_verification">بانتظار تأكيد البريد</option>
              <option value="pending_payment">بانتظار الدفع</option>
              <option value="pending_verification">بانتظار اعتماد الدفع</option>
              <option value="expired">منتهي الاشتراك</option>
              <option value="suspended">موقوف</option>
              <option value="completed">أكمل المستوى</option>
            </select>
          </label>
          <label>
            <span className={labelCls}>الأكاديمية/المستوى</span>
            <select value={levelFilter} onChange={(e) => setLevelFilter(e.target.value)}
              className={inputCls} aria-label="تصفية بالمستوى">
              <option value="">كل المستويات</option>
              {["KIDS", "A1", "A2", "B1", "B2", "C1", "C2", "MED", "TASAHIL", "DEEP", "ALL"]
                .map((l) => <option key={l} value={l}>{levelName(l)}</option>)}
            </select>
          </label>
        </div>
        <ErrorNote error={listQ.error} />
        <ErrorNote error={exportMut.error} />
        <p className="mt-3 font-bold text-[var(--dim)]">
          {listQ.data ? `${listQ.data.total} حساب` : "جارٍ تحميل الطلاب…"}
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[820px] text-start text-sm">
            <thead>
              <tr className="border-b-2 border-[var(--border)] text-[var(--dim)]">
                <th className="p-2.5 text-start font-black">الطالب</th>
                <th className="p-2.5 text-start font-black">الحالة والتوثيق</th>
                <th className="p-2.5 text-start font-black">الأكاديمية/المستوى</th>
                <th className="p-2.5 text-start font-black">التقدم</th>
                <th className="p-2.5 text-start font-black">شهادات/دعم</th>
                <th className="p-2.5 text-start font-black">التسجيل</th>
              </tr>
            </thead>
            <tbody>
              {(listQ.data?.students ?? []).map((st) => (
                <tr key={st.id}
                  className={`border-b border-[var(--border)] ${selected === st.id ? "bg-[var(--good-soft)]" : ""}`}>
                  <td className="p-2.5">
                    <button type="button" onClick={() => setSelected(st.id)}
                      className="text-start font-black text-[var(--good)] underline">
                      {st.name}
                    </button>
                    <span className="en block text-xs text-[var(--dim)]" dir="ltr">{st.email}</span>
                    {st.staffRole && (
                      <span className="mt-1 inline-block rounded-full bg-[var(--amber-soft)] px-2 py-0.5 text-xs font-black">
                        {st.staffRole}
                      </span>
                    )}
                  </td>
                  <td className="p-2.5 font-bold">
                    {st.accountStatus}
                    <span className="block text-xs text-[var(--dim)]">
                      البريد: {st.emailVerificationStatus === "verified" ? "موثّق ✓" : "غير موثّق"}
                    </span>
                  </td>
                  <td className="p-2.5 font-bold">
                    {levelName(st.level)}
                    {st.activeLevels.length > 0 && (
                      <span className="block text-xs text-[var(--good)]">
                        مفعّل: {st.activeLevels.map(levelName).join("، ")}
                      </span>
                    )}
                  </td>
                  <td className="p-2.5 font-bold">{st.completedLessons} درس مكتمل</td>
                  <td className="p-2.5 font-bold">{st.certificates} شهادة · {st.openTickets} دعم مفتوح</td>
                  <td className="p-2.5 font-bold text-[var(--dim)]">{st.createdAt.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {listQ.data && listQ.data.students.length === 0 && (
            <p className="py-8 text-center font-bold text-[var(--dim)]">لا طلاب مطابقين للبحث/التصفية.</p>
          )}
        </div>
        {listQ.data && listQ.data.total > listQ.data.students.length && (
          <button type="button" onClick={() => setLimit(limit + 200)}
            className={`${btnGhost} mt-3`}>
            عرض المزيد ({listQ.data.students.length} من {listQ.data.total})
          </button>
        )}
      </section>

      {selected && detail && (
        <section className={cardCls} aria-label={`ملف الطالب ${detail.student.name}`}>
          <h2 className="text-xl font-black">{detail.student.name}</h2>
          <p className="mt-1 font-bold text-[var(--dim)]">
            <span className="en" dir="ltr">{detail.student.email}</span>
            {detail.student.phone ? ` · ${detail.student.phone}` : ""}
            {` · ${detail.student.country} · ${levelName(detail.student.level)}`}
            {` · الحالة ${detail.student.accountStatus} · خطوة التسجيل ${detail.student.journeyStep}`}
          </p>
          {detail.student.profileSummary && (
            <p className="mt-1 font-bold text-[var(--dim)]">{detail.student.profileSummary}</p>
          )}
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl bg-[var(--bg)] p-4">
              <h3 className="font-black">الاشتراكات</h3>
              {detail.subscriptions.map((x) => (
                <p key={x.id} className="mt-2 font-bold">
                  {levelName(x.level)} — {x.status} · {x.startsAt.slice(0, 10)} ← {x.expiresAt.slice(0, 10)}
                  {x.remainingDays > 0 ? ` · متبقي ${x.remainingDays} يومًا` : ""}
                </p>
              ))}
              {detail.subscriptions.length === 0 && <p className="mt-2 text-[var(--dim)]">لا اشتراكات.</p>}
              <h3 className="mt-4 font-black">المدفوعات</h3>
              {detail.payments.map((x) => (
                <p key={x.id} className="mt-2 font-bold">
                  {x.invoiceNumber} · {levelName(x.level)} · {x.amount ?? "—"} {x.currency}
                  {x.methodName ? ` · ${x.methodName}` : ""} · {x.status} · {x.createdAt.slice(0, 10)}
                </p>
              ))}
              {detail.payments.length === 0 && <p className="mt-2 text-[var(--dim)]">لا مدفوعات.</p>}
            </div>
            <div className="rounded-2xl bg-[var(--bg)] p-4">
              <h3 className="font-black">التقدم والامتحانات</h3>
              <p className="mt-2 font-bold">
                {detail.progress.completedLessons} درس مكتمل · {detail.progress.homeworkSubmitted} واجب مسلّم
              </p>
              {detail.progress.examResults.map((x, i) => (
                <p key={i} className="mt-1.5 font-bold">
                  {x.examType} · {levelName(x.level)} · {x.score}/{x.total} · {x.passed ? "ناجح" : "غير ناجح"} · {x.createdAt.slice(0, 10)}
                </p>
              ))}
              <h3 className="mt-4 font-black">الشهادات</h3>
              {detail.certificates.map((x) => (
                <p key={x.code} className="mt-1.5 font-bold">
                  <span className="en" dir="ltr">{x.code}</span> · {levelName(x.level)} · {x.status} · {x.issuedAt.slice(0, 10)}
                </p>
              ))}
              {detail.certificates.length === 0 && <p className="mt-1.5 text-[var(--dim)]">لا شهادات بعد.</p>}
              <h3 className="mt-4 font-black">طلبات الدعم</h3>
              {detail.tickets.map((x) => (
                <p key={x.reference} className="mt-1.5 font-bold">
                  {x.reference} · {x.subject} · {x.status} · أولوية {x.priority}
                  {x.assignedTo ? ` · المسؤول ${x.assignedTo}` : ""}
                </p>
              ))}
              {detail.tickets.length === 0 && <p className="mt-1.5 text-[var(--dim)]">لا طلبات دعم.</p>}
            </div>
          </div>

          {can("students.update") && (
            <form noValidate className="mt-4 grid gap-3 rounded-2xl border border-[var(--border)] p-4"
              onSubmit={(e) => { e.preventDefault(); updateMut.mutate(undefined); }}>
              <h3 className="font-black">تعديل بيانات الطالب (يُدقق بسبب)</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <label><span className={labelCls}>الاسم الكامل</span>
                  <input {...FIELDS.adminUpdateStudent.name} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })}
                    className={inputCls} aria-label="اسم الطالب" /></label>
                <label><span className={labelCls}>الهاتف</span>
                  <input {...FIELDS.adminUpdateStudent.phone} value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })}
                    className={inputCls} aria-label="هاتف الطالب" /></label>
                <label><span className={labelCls}>المستوى الحالي</span>
                  <select value={edit.level} onChange={(e) => setEdit({ ...edit, level: e.target.value })}
                    className={inputCls} aria-label="مستوى الطالب">
                    {["KIDS", "A1", "A2", "B1", "B2", "C1", "C2", "MED", "TASAHIL", "DEEP"]
                      .map((l) => <option key={l} value={l}>{levelName(l)}</option>)}
                  </select></label>
                <label><span className={labelCls}>الدولة</span>
                  <input {...FIELDS.adminUpdateStudent.country} value={edit.country} onChange={(e) => setEdit({ ...edit, country: e.target.value })}
                    className={inputCls} aria-label="دولة الطالب" /></label>
              </div>
              <label><span className={labelCls}>سبب التعديل/التعطيل (لازم للتدقيق)</span>
                <input {...FIELDS.adminUpdateStudent.reason} value={edit.reason} onChange={(e) => setEdit({ ...edit, reason: e.target.value })}
                  className={inputCls} aria-label="سبب تعديل الطالب" /></label>
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={updateMut.isPending} className={btnPrimary}>
                  حفظ التعديل
                </button>
                {detail.student.status === "active" ? (
                  <button type="button" disabled={updateMut.isPending}
                    onClick={() => updateMut.mutate("suspended")}
                    className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[var(--coral)] px-5 py-2.5 font-black text-white">
                    تعطيل الحساب
                  </button>
                ) : (
                  <button type="button" disabled={updateMut.isPending}
                    onClick={() => updateMut.mutate("active")} className={btnGhost}>
                    إعادة تفعيل الحساب
                  </button>
                )}
              </div>
              {updateMut.isSuccess && <p className={successCls} role="status">{updateMut.data.noteAr}</p>}
              <ErrorNote error={updateMut.error} />
            </form>
          )}

          <StudentActions token={token} can={can}
            student={detail.student} subscriptions={detail.subscriptions} />

          <h3 className="mt-5 font-black">سجل نشاط الحساب</h3>
          <div className="mt-2 grid gap-1.5">
            {detail.activity.map((a, i) => (
              <p key={i} className="rounded-xl bg-[var(--bg)] px-3 py-2 text-sm font-bold">
                {a.summary} <span className="text-[var(--dim)]">· {a.actor} · {a.createdAt.slice(0, 16).replace("T", " ")}</span>
              </p>
            ))}
            {detail.activity.length === 0 && <p className="text-[var(--dim)]">لا نشاط مسجل بعد.</p>}
          </div>
        </section>
      )}
      {selected && detailQ.isPending && (
        <p className="text-center font-bold text-[var(--dim)]">جارٍ فتح ملف الطالب…</p>
      )}
      <ErrorNote error={detailQ.error} />
      {/* رحلة التسجيل وتوثيق البريد ضمن إدارة الطلاب */}
      <AuthJourneyAdmin {...platformProps} />
    </div>
  );
}


/* مراجعة بشرية لمشاريع الإنجليزية العميقة: قائمة انتظار واعتماد/تحسين
   بملاحظات ودرجة، وإشعار الطالب داخل المنصة فور الحفظ. */
function DeepProjectReviewsAdmin({ token, can }: {
  token?: string; can: (p: string) => boolean;
}) {
  const qc = useQueryClient();
  const [filter, setFilter] = useState("awaiting_review");
  const [draft, setDraft] = useState<Record<string, { feedback: string; score: string }>>({});
  const q = useQuery({
    queryKey: ["deep-project-reviews", token ?? "", filter],
    queryFn: () => api.adminDeepProjectReviews({ token, status: filter }),
    enabled: can("academic.view"),
  });
  const reviewMut = useMutation({
    mutationFn: (a: { userId: string; lessonId: string; decision: "approved" | "needs_improvement" }) => {
      const key = `${a.userId}:${a.lessonId}`;
      const d = draft[key];
      return api.adminReviewDeepProject({
        token, userId: a.userId, lessonId: a.lessonId, decision: a.decision,
        feedback: d?.feedback?.trim() || (a.decision === "approved"
          ? "مشروع جيد ومكتمل، واصل بنفس المستوى." : "راجع قائمة التحقق وحسّن المشروع ثم أعد إرساله."),
        humanScore: d?.score ? Math.max(0, Math.min(100, Number(d.score))) : null,
      });
    },
    onSuccess: () => { void qc.invalidateQueries(); },
  });
  if (!can("academic.view")) return null;
  const statusAr: Record<string, string> = {
    awaiting_review: "بانتظار المراجعة", approved: "معتمد", needs_improvement: "يحتاج تحسينًا",
  };
  return (
    <section className={cardCls} aria-label="مراجعة مشاريع الإنجليزية العميقة">
      <h2 className="text-xl font-black">مشاريع الإنجليزية العميقة — مراجعة بشرية</h2>
      <p className="mt-1 font-bold text-[var(--dim)]">
        كل مشروع يرسله الطالب يصل هنا. اعتمد أو اطلب تحسينًا بملاحظات ودرجة
        بشرية، ويصل الطالب إشعار داخل المنصة فورًا.
        {q.data ? ` بانتظار المراجعة الآن: ${q.data.awaiting}.` : ""}
      </p>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="تصفية حالة المراجعة">
        {[["awaiting_review", "بانتظار المراجعة"], ["approved", "المعتمدة"],
          ["needs_improvement", "تحتاج تحسينًا"], ["", "الكل"]].map(([v, label]) => (
          <button key={v || "all"} type="button" aria-pressed={filter === v}
            onClick={() => setFilter(v ?? "")}
            className={`min-h-11 rounded-full border-2 px-4 py-2 font-black ${filter === v
              ? "border-[var(--board)] bg-[var(--board)] text-white"
              : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}>
            {label}
          </button>
        ))}
      </div>
      {q.isPending && <p className="mt-3 font-bold text-[var(--dim)]">جارٍ تحميل المشاريع…</p>}
      {q.data && q.data.reviews.length === 0 && (
        <p className="mt-3 font-bold text-[var(--dim)]">لا مشاريع في هذه الحالة الآن.</p>
      )}
      <div className="mt-3 grid gap-3">
        {(q.data?.reviews ?? []).map((r) => {
          const key = `${r.userId}:${r.lessonId}`;
          const d = draft[key] ?? { feedback: r.feedback, score: r.humanScore?.toString() ?? "" };
          return (
            <article key={key} className="rounded-3xl border-2 border-[var(--border)] bg-[var(--bg)] p-4">
              <p className="font-black">{r.studentName} · {r.lessonTitleAr}</p>
              <p className="text-sm font-bold text-[var(--dim)]">
                <span className="en" dir="ltr">{r.studentEmail}</span>
                {" · "}{statusAr[r.reviewStatus] ?? r.reviewStatus}
                {r.projectScore !== null ? ` · درجة آلية ${r.projectScore}` : ""}
                {r.humanScore !== null ? ` · درجة بشرية ${r.humanScore}` : ""}
                {r.submittedAt ? ` · أُرسل ${r.submittedAt.slice(0, 10)}` : ""}
              </p>
              <p className="en mt-2 whitespace-pre-wrap rounded-2xl bg-[var(--surface)] p-3 leading-relaxed" dir="ltr">
                {r.projectText}
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_140px]">
                <label><span className={labelCls}>ملاحظات المراجع للطالب</span>
                  <textarea {...FIELDS.adminReviewDeepProject.feedback} rows={2} value={d.feedback}
                    disabled={!can("academic.update")}
                    onChange={(e) => setDraft({ ...draft, [key]: { ...d, feedback: e.target.value } })}
                    className={inputCls} placeholder="اكتب ملاحظات واضحة ومشجعة…" /></label>
                <label><span className={labelCls}>الدرجة البشرية /100</span>
                  <input {...FIELDS.adminReviewDeepProject.humanScore} inputMode="numeric" dir="ltr"
                    value={d.score} disabled={!can("academic.update")}
                    onChange={(e) => setDraft({ ...draft, [key]: { ...d, score: e.target.value.replace(/[^0-9]/g, "") } })}
                    className={inputCls} placeholder="85" /></label>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" disabled={!can("academic.update") || reviewMut.isPending}
                  onClick={() => reviewMut.mutate({ userId: r.userId, lessonId: r.lessonId, decision: "approved" })}
                  className={btnPrimary}>اعتماد المشروع</button>
                <button type="button" disabled={!can("academic.update") || reviewMut.isPending}
                  onClick={() => reviewMut.mutate({ userId: r.userId, lessonId: r.lessonId, decision: "needs_improvement" })}
                  className={btnGhost}>طلب تحسين وإعادة إرسال</button>
              </div>
            </article>
          );
        })}
      </div>
      {reviewMut.isSuccess && <p className={successCls} role="status">{reviewMut.data.noteAr}</p>}
      <ErrorNote error={q.error ?? reviewMut.error} />
    </section>
  );
}

/* ================= الإدارة الأكاديمية ================= */
function AcademicSection({ token, can, platformProps }: {
  token?: string; can: (p: string) => boolean; platformProps: PlatformProps;
}) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Record<string, { published: boolean; sort: string }>>({});
  const catalogMut = useMutation({
    mutationFn: (level: string) => api.adminCatalogUpdate({
      token, level: level as "A1",
      isPublished: draft[level]?.published
        ?? (platformProps.platform.configs.find((c) => c.level === level)?.isPublished === 1),
      sortOrder: Number(draft[level]?.sort
        ?? platformProps.platform.configs.find((c) => c.level === level)?.sortOrder ?? 0),
    }),
    onSuccess: () => { void qc.invalidateQueries(); },
  });
  const tasahilQ = useQuery({
    queryKey: ["tasahil-catalog-admin", token ?? ""],
    queryFn: () => api.getTasahilCatalog({ token }),
    enabled: can("academic.view"),
  });
  const configs = [...platformProps.platform.configs]
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  return (
    <div className="grid gap-4 pt-5">
      <section className={cardCls} aria-label="الأكاديميات والكورسات والمستويات">
        <h1 className="flex items-center gap-2 text-2xl font-black">
          <BookOpen size={24} /> الإدارة الأكاديمية
          <span className="en text-base text-[var(--dim)]" dir="ltr">Academic Management</span>
        </h1>
        <p className="mt-1 font-bold leading-relaxed text-[var(--dim)]">
          الأكاديميات الثلاث: الأساسيات A1–C2 والأطفال والطبي، تساهيل العلمي
          (كليات وأقسام وتخصصات)، والإنجليزية العميقة. انشر/أخفِ أي كورس
          ورتّبه دون كود؛ الإخفاء يوقف الاشتراكات الجديدة فقط ويحفظ وصول
          المشتركين الحاليين وتقدمهم وعلاقات المحتوى.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="border-b-2 border-[var(--border)] text-[var(--dim)]">
                <th className="p-2.5 text-start font-black">الكورس/المستوى</th>
                <th className="p-2.5 text-start font-black">الرسوم والمدة</th>
                <th className="p-2.5 text-start font-black">النشر</th>
                <th className="p-2.5 text-start font-black">الترتيب</th>
                <th className="p-2.5 text-start font-black">حفظ</th>
              </tr>
            </thead>
            <tbody>
              {configs.map((c) => {
                const published = draft[c.level]?.published ?? c.isPublished === 1;
                return (
                  <tr key={c.level} className="border-b border-[var(--border)]">
                    <td className="p-2.5 font-black">{levelName(c.level)}</td>
                    <td className="p-2.5 font-bold text-[var(--dim)]">
                      {c.feeSdg ? `${c.feeSdg.toLocaleString("ar-SD")} جنيه` : "رسوم غير محددة"} · {c.durationDays} يومًا
                    </td>
                    <td className="p-2.5">
                      <button type="button" disabled={!can("academic.update")}
                        aria-pressed={published}
                        aria-label={`${published ? "إخفاء" : "نشر"} ${levelName(c.level)}`}
                        onClick={() => setDraft({
                          ...draft,
                          [c.level]: { published: !published, sort: draft[c.level]?.sort ?? String(c.sortOrder ?? 0) },
                        })}
                        className={`min-h-11 rounded-full px-4 py-2 font-black ${
                          published ? "bg-[var(--good-soft)] text-[var(--good)]" : "bg-[var(--amber-soft)]"}`}>
                        {published ? "منشور ✓" : "مخفي"}
                      </button>
                    </td>
                    <td className="p-2.5">
                      <input {...FIELDS.adminCatalogUpdate.sortOrder} inputMode="numeric" dir="ltr"
                        value={draft[c.level]?.sort ?? String(c.sortOrder ?? 0)}
                        onChange={(e) => setDraft({
                          ...draft,
                          [c.level]: { published, sort: e.target.value.replace(/[^0-9]/g, "") },
                        })}
                        className="min-h-11 w-20 rounded-xl border-2 border-[var(--border)] bg-[var(--surface)] px-3 font-black"
                        aria-label={`ترتيب ${levelName(c.level)}`} />
                    </td>
                    <td className="p-2.5">
                      <button type="button" disabled={!can("academic.update") || catalogMut.isPending}
                        onClick={() => catalogMut.mutate(c.level)} className={btnGhost}>
                        حفظ
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {catalogMut.isSuccess && <p className={successCls} role="status">{catalogMut.data.noteAr}</p>}
        <ErrorNote error={catalogMut.error} />
      </section>

      <DeepProjectReviewsAdmin token={token} can={can} />
      <PolicyAdmin {...platformProps} />
      <LessonControlAdmin {...platformProps} />
      <HomeworkQueueAdmin {...platformProps} />
      <EnrollmentAdmin {...platformProps} />
      {tasahilQ.data && (
        <section className={cardCls} aria-label="محتوى أكاديمية تساهيل العلمي">
          <h2 className="text-xl font-black">أكاديمية تساهيل العلمي — الكليات والأقسام والتخصصات والدروس والملفات</h2>
          <p className="mt-1 font-bold text-[var(--dim)]">
            إضافة وتعديل وترتيب وإخفاء ونشر عناصر تساهيل (كلية/قسم/تخصص/
            مقرر/وحدة/درس/مصطلح/ملف/امتحان) مع الحفاظ على العلاقات.
          </p>
          <TasahilAdmin catalog={tasahilQ.data} token={token}
            onChanged={() => { void qc.invalidateQueries(); }} />
        </section>
      )}
      <ErrorNote error={tasahilQ.error} />
    </div>
  );
}

/* ================= إدارة الامتحانات ================= */
type ExamQuestionDraft = {
  kind: "mcq" | "true_false" | "essay"; prompt: string;
  options: string; correctIndex: number; points: number;
};
function ExamsSection({ token, can, platformProps }: {
  token?: string; can: (p: string) => boolean; platformProps: PlatformProps;
}) {
  const qc = useQueryClient();
  const listQ = useQuery({
    queryKey: ["admin-exams", token ?? ""],
    queryFn: () => api.adminExamsList({ token }),
  });
  const [form, setForm] = useState({
    id: "", titleAr: "", titleEn: "", academy: "basic" as "basic" | "tasahil" | "deep",
    level: "A1", description: "", durationMinutes: 30, passMark: 60,
    maxAttempts: 1, startsAt: "", endsAt: "",
    status: "draft" as "draft" | "published" | "hidden",
  });
  const [questions, setQuestions] = useState<ExamQuestionDraft[]>([
    { kind: "mcq", prompt: "", options: "", correctIndex: 0, points: 1 },
  ]);
  const [formError, setFormError] = useState("");
  const [reviewScores, setReviewScores] = useState<Record<string, string>>({});
  const saveMut = useMutation({
    mutationFn: () => api.adminExamSave({
      token, ...form, level: form.level as "A1",
      questions: questions.map((q) => ({
        kind: q.kind, prompt: q.prompt,
        options: q.kind === "mcq"
          ? q.options.split("\n").map((x) => x.trim()).filter(Boolean) : [],
        correctIndex: q.correctIndex, points: q.points,
      })),
    }),
    onSuccess: () => {
      setForm({ ...form, id: "", titleAr: "", titleEn: "", description: "" });
      setQuestions([{ kind: "mcq", prompt: "", options: "", correctIndex: 0, points: 1 }]);
      void qc.invalidateQueries();
    },
  });
  const deleteMut = useMutation({
    mutationFn: (id: string) => api.adminExamDelete({
      token, id, reason: "حذف من بوابة إدارة الامتحانات",
    }),
    onSuccess: () => { void qc.invalidateQueries(); },
  });
  const reviewMut = useMutation({
    mutationFn: (attemptId: string) => api.adminExamReviewAttempt({
      token, attemptId,
      essayScore: Number(reviewScores[attemptId] ?? 0), note: "",
    }),
    onSuccess: () => { void qc.invalidateQueries(); },
  });
  const duplicateMut = useMutation({
    mutationFn: (id: string) => api.adminExamDuplicate({ token, id }),
    onSuccess: () => { void qc.invalidateQueries(); },
  });
  const exportAttempts = () => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = ["student,exam,score,total,passed,status,submitted_at"];
    for (const a of listQ.data?.attempts ?? []) {
      lines.push([a.userName, a.examTitle, a.score, a.totalPoints,
        a.passed ? "passed" : "not_passed", a.status, a.submittedAt ?? ""]
        .map(esc).join(","));
    }
    downloadText("baashmohandis-exam-attempts.csv", "\uFEFF" + lines.join("\n"));
  };
  const editExam = (exam: NonNullable<typeof listQ.data>["exams"][number]) => {
    setForm({
      id: exam.id, titleAr: exam.titleAr, titleEn: exam.titleEn,
      academy: exam.academy as typeof form.academy, level: exam.level,
      description: exam.description, durationMinutes: exam.durationMinutes,
      passMark: exam.passMark, maxAttempts: exam.maxAttempts,
      startsAt: exam.startsAt?.slice(0, 16) ?? "", endsAt: exam.endsAt?.slice(0, 16) ?? "",
      status: exam.status as typeof form.status,
    });
    setQuestions(exam.questions.map((q) => ({
      kind: q.kind as ExamQuestionDraft["kind"], prompt: q.prompt,
      options: q.options.join("\n"), correctIndex: q.correctIndex, points: q.points,
    })));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  return (
    <div className="grid gap-4 pt-5">
      <section className={cardCls} aria-label="إدارة الامتحانات">
        <h1 className="flex items-center gap-2 text-2xl font-black">
          <FileCheck2 size={24} /> إدارة الامتحانات
          <span className="en text-base text-[var(--dim)]" dir="ltr">Examination Management</span>
        </h1>
        <p className="mt-1 font-bold leading-relaxed text-[var(--dim)]">
          إنشاء امتحانات بأكاديمية وكورس ومستوى، أسئلة اختيار وصح/خطأ
          ومقالي، درجات وزمن ومحاولات ودرجة نجاح وتواريخ. الإجابات
          الصحيحة على الخادم فقط ولا تصل الطالب أبدًا.
        </p>
        {(can("exams.create") || can("exams.update")) && (
          <form noValidate className="mt-4 grid gap-3" onSubmit={(e) => {
            e.preventDefault();
            if (!form.titleAr.trim()) { setFormError("اكتب عنوان الامتحان."); return; }
            if (questions.some((q) => !q.prompt.trim())) {
              setFormError("اكتب نص كل سؤال أو احذف السؤال الفارغ."); return;
            }
            if (questions.some((q) => q.kind === "mcq"
              && q.options.split("\n").filter((x) => x.trim()).length < 2)) {
              setFormError("كل سؤال اختيار يحتاج اختيارين على الأقل (سطر لكل اختيار)."); return;
            }
            setFormError(""); saveMut.mutate();
          }}>
            <div className="grid gap-3 sm:grid-cols-2">
              <label><span className={labelCls}>عنوان الامتحان بالعربية</span>
                <input {...FIELDS.adminExamSave.titleAr} value={form.titleAr} onChange={(e) => setForm({ ...form, titleAr: e.target.value })}
                  className={inputCls} aria-label="عنوان الامتحان" /></label>
              <label><span className={labelCls}>العنوان بالإنجليزية</span>
                <input {...FIELDS.adminExamSave.titleEn} dir="ltr" value={form.titleEn}
                  onChange={(e) => setForm({ ...form, titleEn: e.target.value })}
                  className={inputCls} aria-label="عنوان الامتحان بالإنجليزية" /></label>
              <label><span className={labelCls}>الأكاديمية</span>
                <select value={form.academy}
                  onChange={(e) => setForm({ ...form, academy: e.target.value as typeof form.academy })}
                  className={inputCls} aria-label="أكاديمية الامتحان">
                  <option value="basic">الأساسيات Basic</option>
                  <option value="tasahil">تساهيل العلمي Tasahil</option>
                  <option value="deep">الإنجليزية العميقة Deep</option>
                </select></label>
              <label><span className={labelCls}>الكورس/المستوى</span>
                <select value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}
                  className={inputCls} aria-label="مستوى الامتحان">
                  {["KIDS", "A1", "A2", "B1", "B2", "C1", "C2", "MED", "TASAHIL", "DEEP"]
                    .map((l) => <option key={l} value={l}>{levelName(l)}</option>)}
                </select></label>
              <label><span className={labelCls}>زمن الامتحان (دقيقة)</span>
                <input {...FIELDS.adminExamSave.durationMinutes} type="number" dir="ltr" value={form.durationMinutes}
                  onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) || 30 })}
                  className={inputCls} aria-label="زمن الامتحان" /></label>
              <label><span className={labelCls}>درجة النجاح %</span>
                <input {...FIELDS.adminExamSave.passMark} type="number" dir="ltr" value={form.passMark}
                  onChange={(e) => setForm({ ...form, passMark: Number(e.target.value) || 60 })}
                  className={inputCls} aria-label="درجة النجاح" /></label>
              <label><span className={labelCls}>عدد المحاولات</span>
                <input {...FIELDS.adminExamSave.maxAttempts} type="number" dir="ltr" value={form.maxAttempts}
                  onChange={(e) => setForm({ ...form, maxAttempts: Number(e.target.value) || 1 })}
                  className={inputCls} aria-label="عدد المحاولات" /></label>
              <label><span className={labelCls}>الحالة</span>
                <select value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as typeof form.status })}
                  className={inputCls} aria-label="حالة الامتحان">
                  <option value="draft">مسودة</option>
                  <option value="published">منشور للطلاب المفعّلين</option>
                  <option value="hidden">مخفي</option>
                </select></label>
              <label><span className={labelCls}>تاريخ البداية (اختياري)</span>
                <input type="datetime-local" dir="ltr" value={form.startsAt}
                  onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
                  className={inputCls} aria-label="تاريخ بداية الامتحان" /></label>
              <label><span className={labelCls}>تاريخ النهاية (اختياري)</span>
                <input type="datetime-local" dir="ltr" value={form.endsAt}
                  onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
                  className={inputCls} aria-label="تاريخ نهاية الامتحان" /></label>
            </div>
            <label><span className={labelCls}>وصف/تعليمات الامتحان</span>
              <textarea {...FIELDS.adminExamSave.description} rows={2} value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className={inputCls} aria-label="وصف الامتحان" /></label>

            <h2 className="font-black">بنك أسئلة هذا الامتحان ({questions.length})</h2>
            {questions.map((q, i) => (
              <fieldset key={i} className="grid gap-3 rounded-2xl border border-[var(--border)] p-4">
                <legend className="px-2 font-black">سؤال {i + 1}</legend>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label><span className={labelCls}>نوع السؤال</span>
                    <select value={q.kind} aria-label={`نوع السؤال ${i + 1}`}
                      onChange={(e) => setQuestions(questions.map((x, j) =>
                        j === i ? { ...x, kind: e.target.value as ExamQuestionDraft["kind"] } : x))}
                      className={inputCls}>
                      <option value="mcq">اختيار من متعدد</option>
                      <option value="true_false">صح / خطأ</option>
                      <option value="essay">مقالي</option>
                    </select></label>
                  <label><span className={labelCls}>الدرجة</span>
                    <input type="number" min={1} max={100} dir="ltr" value={q.points}
                      aria-label={`درجة السؤال ${i + 1}`}
                      onChange={(e) => setQuestions(questions.map((x, j) =>
                        j === i ? { ...x, points: Number(e.target.value) || 1 } : x))}
                      className={inputCls} /></label>
                  {q.kind !== "essay" && (
                    <label><span className={labelCls}>رقم الإجابة الصحيحة (يبدأ من 1)</span>
                      <input type="number" min={1} max={8} dir="ltr" value={q.correctIndex + 1}
                        aria-label={`الإجابة الصحيحة للسؤال ${i + 1}`}
                        onChange={(e) => setQuestions(questions.map((x, j) =>
                          j === i ? { ...x, correctIndex: Math.max(0, Number(e.target.value) - 1) } : x))}
                        className={inputCls} /></label>
                  )}
                </div>
                <label><span className={labelCls}>نص السؤال</span>
                  <textarea rows={2} value={q.prompt} aria-label={`نص السؤال ${i + 1}`}
                    onChange={(e) => setQuestions(questions.map((x, j) =>
                      j === i ? { ...x, prompt: e.target.value } : x))}
                    className={inputCls} /></label>
                {q.kind === "mcq" && (
                  <label><span className={labelCls}>الاختيارات (سطر لكل اختيار)</span>
                    <textarea rows={4} value={q.options} aria-label={`اختيارات السؤال ${i + 1}`}
                      onChange={(e) => setQuestions(questions.map((x, j) =>
                        j === i ? { ...x, options: e.target.value } : x))}
                      className={inputCls} placeholder={"اختيار أول\nاختيار ثانٍ\nاختيار ثالث"} /></label>
                )}
                {questions.length > 1 && (
                  <button type="button" className={btnGhost}
                    onClick={() => setQuestions(questions.filter((_, j) => j !== i))}>
                    <Trash2 size={16} /> حذف هذا السؤال
                  </button>
                )}
              </fieldset>
            ))}
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btnGhost}
                onClick={() => setQuestions([...questions,
                  { kind: "mcq", prompt: "", options: "", correctIndex: 0, points: 1 }])}>
                <Plus size={17} /> إضافة سؤال
              </button>
              <button type="submit" disabled={saveMut.isPending} className={btnPrimary}>
                {form.id ? "حفظ تعديل الامتحان" : "إنشاء الامتحان"}
              </button>
              {form.id && (
                <button type="button" className={btnGhost}
                  onClick={() => {
                    setForm({ ...form, id: "", titleAr: "", titleEn: "" });
                    setQuestions([{ kind: "mcq", prompt: "", options: "", correctIndex: 0, points: 1 }]);
                  }}>
                  إلغاء التعديل
                </button>
              )}
            </div>
            {formError && <p className={warnCls} role="alert">{formError}</p>}
            {saveMut.isSuccess && <p className={successCls} role="status">{saveMut.data.noteAr}</p>}
            <ErrorNote error={saveMut.error} />
          </form>
        )}
      </section>

      <section className={cardCls} aria-label="الامتحانات الحالية ونتائجها">
        <h2 className="font-black">الامتحانات الحالية</h2>
        <ErrorNote error={listQ.error} />
        <div className="mt-3 grid gap-3">
          {(listQ.data?.exams ?? []).map((exam) => (
            <article key={exam.id} className="rounded-2xl bg-[var(--bg)] p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-black">{exam.titleAr}</p>
                <span className="rounded-full bg-[var(--surface)] px-3 py-1 text-sm font-black">
                  {exam.status === "published" ? "منشور" : exam.status === "draft" ? "مسودة" : "مخفي"}
                </span>
                <span className="text-sm font-bold text-[var(--dim)]">
                  {levelName(exam.level)} · {exam.questions.length} سؤال · {exam.durationMinutes} دقيقة
                  · نجاح {exam.passMark}% · محاولات {exam.maxAttempts} · سلّم {exam.attempts}
                </span>
                <span className="ms-auto flex flex-wrap gap-2">
                  {can("exams.update") && (
                    <button type="button" onClick={() => editExam(exam)} className={btnGhost}>تعديل</button>
                  )}
                  {can("exams.create") && (
                    <button type="button" disabled={duplicateMut.isPending}
                      onClick={() => duplicateMut.mutate(exam.id)} className={btnGhost}>
                      <Copy size={16} /> نسخ كمسودة
                    </button>
                  )}
                  {can("exams.delete") && (
                    <button type="button" disabled={deleteMut.isPending}
                      onClick={() => deleteMut.mutate(exam.id)} className={btnGhost}>
                      <Trash2 size={16} /> حذف
                    </button>
                  )}
                </span>
              </div>
            </article>
          ))}
          {listQ.data && listQ.data.exams.length === 0 && (
            <p className="py-6 text-center font-bold text-[var(--dim)]">
              لا امتحانات مخصصة بعد؛ أنشئ أول امتحان من النموذج أعلاه.
            </p>
          )}
        </div>
        <ErrorNote error={deleteMut.error} />
        {duplicateMut.isSuccess && <p className={successCls} role="status">{duplicateMut.data.noteAr}</p>}
        <ErrorNote error={duplicateMut.error} />

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <h2 className="font-black">محاولات الطلاب ومراجعة المقالي</h2>
          {can("exams.export") && (listQ.data?.attempts.length ?? 0) > 0 && (
            <button type="button" onClick={exportAttempts} className={`${btnGhost} ms-auto`}>
              <Download size={17} /> تصدير أحدث المحاولات CSV
            </button>
          )}
        </div>
        {(listQ.data?.attempts.length ?? 0) > 0 && (
          <p className="mt-2 font-bold text-[var(--dim)]">
            أحدث {listQ.data!.attempts.length} محاولة مسلّمة · ناجح{" "}
            {listQ.data!.attempts.filter((a) => a.passed).length} · بانتظار مراجعة مقالي{" "}
            {listQ.data!.attempts.filter((a) => a.status === "awaiting_review").length}
          </p>
        )}
        <div className="mt-3 grid gap-3">
          {(listQ.data?.attempts ?? []).map((a) => (
            <article key={a.id} className="rounded-2xl bg-[var(--bg)] p-4">
              <p className="font-black">
                {a.userName} — {a.examTitle} · {a.score}/{a.totalPoints}
                · {a.status === "awaiting_review" ? "بانتظار مراجعة المقالي"
                  : a.passed ? "ناجح" : "غير ناجح"}
                <span className="text-sm text-[var(--dim)]"> · {a.submittedAt?.slice(0, 16).replace("T", " ")}</span>
              </p>
              {a.answers.filter((x) => x.kind === "essay").map((x) => (
                <div key={x.questionId} className="mt-2 rounded-xl bg-[var(--surface)] p-3">
                  <p className="font-black">{x.prompt}</p>
                  <p className="mt-1 whitespace-pre-wrap font-bold text-[var(--dim)]">
                    {x.text || "(بلا إجابة)"}
                  </p>
                </div>
              ))}
              {a.status === "awaiting_review" && can("exams.approve") && (
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  <label>
                    <span className={labelCls}>درجة الأسئلة المقالية</span>
                    <input {...FIELDS.adminExamReviewAttempt.essayScore} type="number" dir="ltr"
                      value={reviewScores[a.id] ?? ""}
                      onChange={(e) => setReviewScores({ ...reviewScores, [a.id]: e.target.value })}
                      className={`${inputCls} w-36`} aria-label={`درجة مقالي ${a.userName}`} />
                  </label>
                  <button type="button" disabled={reviewMut.isPending}
                    onClick={() => reviewMut.mutate(a.id)} className={btnPrimary}>
                    اعتماد المراجعة والنتيجة
                  </button>
                </div>
              )}
            </article>
          ))}
          {listQ.data && listQ.data.attempts.length === 0 && (
            <p className="py-4 text-center font-bold text-[var(--dim)]">لا محاولات مسلّمة بعد.</p>
          )}
        </div>
        {reviewMut.isSuccess && <p className={successCls} role="status">{reviewMut.data.noteAr}</p>}
        <ErrorNote error={reviewMut.error} />

        <h2 className="mt-6 font-black">أحدث نتائج الامتحانات النهائية</h2>
        <div className="mt-2 grid gap-1.5">
          {(listQ.data?.finalResults ?? []).slice(0, 15).map((r, i) => (
            <p key={i} className="rounded-xl bg-[var(--bg)] px-3 py-2 font-bold">
              {r.userName} · {levelName(r.level)} · {r.score}/{r.total}
              · {r.passed ? "ناجح" : "غير ناجح"} · {r.createdAt.slice(0, 10)}
            </p>
          ))}
        </div>
      </section>
      <EnrollmentAdmin {...platformProps} />
    </div>
  );
}

/* ================= المالية والاشتراكات ================= */
/* كل الاشتراكات في مكان واحد: بحث وتصفية وإجراءات، ومنح يدوي بالبحث
   عن الطالب — بدل التنقل بين ملفات الطلاب واحدًا واحدًا. */
function SubscriptionsManager({ token, can }: {
  token?: string; can: (p: string) => boolean;
}) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [level, setLevel] = useState("");
  const listQ = useQuery({
    queryKey: ["admin-subscriptions", token ?? "", search, status, level],
    queryFn: () => api.adminSubscriptionsList({ token, search, status, level, limit: 300 }),
  });
  const subMut = useMutation({
    mutationFn: (a: { subscriptionId: string; action: "extend30" | "expireNow" | "suspend" | "reactivate" | "complete" }) =>
      api.adminSetSubscription({ token, ...a }),
    onSuccess: () => { void qc.invalidateQueries(); },
  });
  const [studentQuery, setStudentQuery] = useState("");
  const [grantStudent, setGrantStudent] = useState("");
  const [grant, setGrant] = useState({ level: "A1", days: "", reason: "" });
  const [formError, setFormError] = useState("");
  const studentsQ = useQuery({
    queryKey: ["admin-grant-students", token ?? "", studentQuery],
    queryFn: () => api.adminStudents({
      token, search: studentQuery, status: "", level: "", limit: 20,
    }),
    enabled: can("finance.approve") && studentQuery.trim().length >= 2,
  });
  const grantMut = useMutation({
    mutationFn: () => api.adminGrantSubscription({
      token, userId: grantStudent, level: grant.level,
      durationDays: grant.days ? Number(grant.days) : null, reason: grant.reason,
    }),
    onSuccess: () => { setGrant({ ...grant, reason: "" }); void qc.invalidateQueries(); },
  });
  return (
    <section className={cardCls} aria-label="إدارة كل الاشتراكات">
      <h2 className="text-xl font-black">إدارة كل الاشتراكات</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <label><span className={labelCls}>بحث بطالب أو بريد</span>
          <input {...FIELDS.adminSubscriptionsList.search} value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={inputCls} aria-label="بحث الاشتراكات" placeholder="ابحث…" /></label>
        <label><span className={labelCls}>الحالة</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)}
            className={inputCls} aria-label="تصفية الاشتراكات بالحالة">
            <option value="">كل الحالات</option>
            <option value="active">مفعّل</option>
            <option value="grace">فترة سماح</option>
            <option value="expired">منتهٍ</option>
            <option value="suspended">موقوف</option>
            <option value="completed">مكتمل</option>
          </select></label>
        <label><span className={labelCls}>الدورة/المستوى</span>
          <select value={level} onChange={(e) => setLevel(e.target.value)}
            className={inputCls} aria-label="تصفية الاشتراكات بالمستوى">
            <option value="">كل الدورات</option>
            {["KIDS", "A1", "A2", "B1", "B2", "C1", "C2", "MED", "TASAHIL", "DEEP", "ALL"]
              .map((l) => <option key={l} value={l}>{levelName(l)}</option>)}
          </select></label>
      </div>
      <ErrorNote error={listQ.error} />
      <p className="mt-3 font-bold text-[var(--dim)]">
        {listQ.data ? `${listQ.data.total} اشتراك` : "جارٍ تحميل الاشتراكات…"}
      </p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead><tr className="border-b-2 border-[var(--border)] text-[var(--dim)]">
            <th className="p-2.5 text-start font-black">الطالب</th>
            <th className="p-2.5 text-start font-black">الدورة</th>
            <th className="p-2.5 text-start font-black">الحالة</th>
            <th className="p-2.5 text-start font-black">البداية ← الانتهاء</th>
            <th className="p-2.5 text-start font-black">المتبقي</th>
            <th className="p-2.5 text-start font-black">إجراءات</th>
          </tr></thead>
          <tbody>
            {(listQ.data?.subscriptions ?? []).map((x) => (
              <tr key={x.id} className="border-b border-[var(--border)] font-bold">
                <td className="p-2.5">
                  {x.userName}
                  <span className="en block text-xs text-[var(--dim)]" dir="ltr">{x.userEmail}</span>
                </td>
                <td className="p-2.5">{levelName(x.level)}</td>
                <td className="p-2.5">{x.status}</td>
                <td className="p-2.5 text-[var(--dim)]">
                  {x.startsAt.slice(0, 10)} ← {x.expiresAt.slice(0, 10)}
                </td>
                <td className="p-2.5">{x.remainingDays > 0 ? `${x.remainingDays} يومًا` : "—"}</td>
                <td className="p-2.5">
                  {can("finance.update") && (
                    <span className="flex flex-wrap gap-1.5">
                      <button type="button" disabled={subMut.isPending}
                        onClick={() => subMut.mutate({ subscriptionId: x.id, action: "extend30" })}
                        className={btnGhost}>تمديد 30</button>
                      <button type="button" disabled={subMut.isPending}
                        onClick={() => subMut.mutate({ subscriptionId: x.id, action: "reactivate" })}
                        className={btnGhost}>إعادة تفعيل</button>
                      <button type="button" disabled={subMut.isPending}
                        onClick={() => subMut.mutate({ subscriptionId: x.id, action: "suspend" })}
                        className={btnGhost}>إيقاف</button>
                      <button type="button" disabled={subMut.isPending}
                        onClick={() => subMut.mutate({ subscriptionId: x.id, action: "expireNow" })}
                        className={btnGhost}>إنهاء</button>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {listQ.data && listQ.data.subscriptions.length === 0 && (
          <p className="py-6 text-center font-bold text-[var(--dim)]">لا اشتراكات مطابقة.</p>
        )}
      </div>
      <ErrorNote error={subMut.error} />

      {can("finance.approve") && (
        <form noValidate className="mt-5 grid gap-3 rounded-2xl border border-[var(--border)] p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!grantStudent) { setFormError("ابحث عن الطالب واختره أولًا."); return; }
            if (grant.reason.trim().length < 3) {
              setFormError("اكتب سبب المنح للتدقيق."); return;
            }
            setFormError(""); grantMut.mutate();
          }}>
          <h3 className="font-black">منح اشتراك يدوي موثق لطالب</h3>
          <label><span className={labelCls}>ابحث عن الطالب بالاسم أو البريد</span>
            <input {...FIELDS.adminStudents.search} value={studentQuery} onChange={(e) => setStudentQuery(e.target.value)}
              className={inputCls} aria-label="بحث طالب المنح" placeholder="اكتب حرفين على الأقل…" /></label>
          {(studentsQ.data?.students ?? []).length > 0 && (
            <div className="grid gap-1.5" role="listbox" aria-label="نتائج بحث الطلاب">
              {studentsQ.data!.students.map((st) => (
                <button key={st.id} type="button" role="option"
                  aria-selected={grantStudent === st.id}
                  onClick={() => setGrantStudent(st.id)}
                  className={`min-h-11 rounded-2xl px-3.5 py-2 text-start font-black ${
                    grantStudent === st.id
                      ? "bg-[var(--good-soft)] text-[var(--good)]" : "bg-[var(--bg)]"}`}>
                  {st.name} <span className="en text-sm text-[var(--dim)]" dir="ltr">{st.email}</span>
                  <span className="block text-sm font-bold text-[var(--dim)]">
                    البريد {st.emailVerificationStatus === "verified" ? "موثّق ✓" : "غير موثّق — لا منح قبل التوثيق"}
                    {st.activeLevels.length > 0
                      ? ` · مفعّل حاليًا: ${st.activeLevels.map(levelName).join("، ")}` : ""}
                  </span>
                </button>
              ))}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            <label><span className={labelCls}>الدورة/المستوى</span>
              <select value={grant.level} aria-label="دورة المنح من المالية"
                onChange={(e) => setGrant({ ...grant, level: e.target.value })}
                className={inputCls}>
                {["KIDS", "A1", "A2", "B1", "B2", "C1", "C2", "MED", "TASAHIL", "DEEP", "ALL"]
                  .map((l) => <option key={l} value={l}>{levelName(l)}</option>)}
              </select></label>
            <label><span className={labelCls}>المدة بالأيام (فارغ = المضبوطة)</span>
              <input {...FIELDS.adminGrantSubscription.durationDays} type="number" dir="ltr"
                value={grant.days} aria-label="مدة المنح من المالية"
                onChange={(e) => setGrant({ ...grant, days: e.target.value.replace(/[^0-9]/g, "") })}
                className={inputCls} /></label>
            <label><span className={labelCls}>سبب المنح</span>
              <input {...FIELDS.adminGrantSubscription.reason} value={grant.reason}
                aria-label="سبب المنح من المالية"
                onChange={(e) => setGrant({ ...grant, reason: e.target.value })}
                className={inputCls} /></label>
          </div>
          {formError && <p className={warnCls} role="alert">{formError}</p>}
          <button type="submit" disabled={grantMut.isPending}
            className={`${btnPrimary} justify-self-start`}>
            منح الاشتراك وتفعيله
          </button>
          {grantMut.isSuccess && <p className={successCls} role="status">{grantMut.data.noteAr}</p>}
          <ErrorNote error={grantMut.error} />
          <ErrorNote error={studentsQ.error} />
        </form>
      )}
    </section>
  );
}

/* تقرير مالي كامل: تصفية وبحث ومجاميع إيرادات وتصدير CSV مدقق. */
function FinanceReport({ token, can }: { token?: string; can: (p: string) => boolean }) {
  const [filters, setFilters] = useState(() => {
    let preset = "";
    try {
      preset = sessionStorage.getItem("admin-finance-search") ?? "";
      sessionStorage.removeItem("admin-finance-search");
    } catch { /* ignore */ }
    return { search: preset, status: "", level: "", from: "", to: "" };
  });
  const reportQ = useQuery({
    queryKey: ["admin-finance-report", token ?? "", filters],
    queryFn: () => api.adminFinanceReport({ token, ...filters, exportCsv: false }),
  });
  const exportMut = useMutation({
    mutationFn: () => api.adminFinanceReport({ token, ...filters, exportCsv: true }),
    onSuccess: (r) => { if (r.csv) downloadText(r.filename, r.csv); },
  });
  const d = reportQ.data;
  return (
    <section className={cardCls} aria-label="التقرير المالي">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-black">التقرير المالي والفواتير</h2>
        {can("finance.export") && (
          <button type="button" disabled={exportMut.isPending}
            onClick={() => exportMut.mutate()} className={`${btnGhost} ms-auto`}>
            <Download size={17} /> تصدير CSV
          </button>
        )}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <label><span className={labelCls}>بحث بفاتورة/طالب/مرجع</span>
          <input {...FIELDS.adminFinanceReport.search} value={filters.search}
            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            className={inputCls} aria-label="بحث التقرير المالي" placeholder="ابحث…" /></label>
        <label><span className={labelCls}>الحالة</span>
          <select value={filters.status} aria-label="حالة الدفعة في التقرير"
            onChange={(e) => setFilters({ ...filters, status: e.target.value })}
            className={inputCls}>
            <option value="">كل الحالات</option>
            <option value="pending">بانتظار الإرسال</option>
            <option value="submitted">مُرسلة</option>
            <option value="under_review">قيد المراجعة</option>
            <option value="approved">معتمدة</option>
            <option value="rejected">مرفوضة</option>
            <option value="failed">فاشلة</option>
            <option value="refunded">مستردة</option>
          </select></label>
        <label><span className={labelCls}>الدورة</span>
          <select value={filters.level} aria-label="دورة التقرير المالي"
            onChange={(e) => setFilters({ ...filters, level: e.target.value })}
            className={inputCls}>
            <option value="">كل الدورات</option>
            {["KIDS", "A1", "A2", "B1", "B2", "C1", "C2", "MED", "TASAHIL", "DEEP", "ALL"]
              .map((l) => <option key={l} value={l}>{levelName(l)}</option>)}
          </select></label>
        <label><span className={labelCls}>من تاريخ</span>
          <input type="date" dir="ltr" value={filters.from} aria-label="من تاريخ"
            onChange={(e) => setFilters({ ...filters, from: e.target.value })}
            className={inputCls} /></label>
        <label><span className={labelCls}>إلى تاريخ</span>
          <input type="date" dir="ltr" value={filters.to} aria-label="إلى تاريخ"
            onChange={(e) => setFilters({ ...filters, to: e.target.value })}
            className={inputCls} /></label>
      </div>
      <ErrorNote error={reportQ.error} />
      <ErrorNote error={exportMut.error} />
      {d && (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="rounded-full bg-[var(--bg)] px-3.5 py-2 font-black">
              {d.total} عملية
            </span>
            {d.byStatus.map((x) => (
              <span key={x.status} className="rounded-full bg-[var(--bg)] px-3.5 py-2 font-black">
                {x.status}: {x.count}
              </span>
            ))}
            {d.approvedByCurrency.map((x) => (
              <span key={x.currency} className="rounded-full bg-[var(--good-soft)] px-3.5 py-2 font-black text-[var(--good)]">
                إيراد معتمد: {x.total.toLocaleString("ar-SD")} {x.currency} ({x.count})
              </span>
            ))}
            {d.approvedByLevel.filter((x) => x.totalSdg > 0).map((x) => (
              <span key={x.level} className="rounded-full bg-[var(--sky-soft)] px-3.5 py-2 font-black">
                {levelName(x.level)}: {x.totalSdg.toLocaleString("ar-SD")} جنيه
              </span>
            ))}
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead><tr className="border-b-2 border-[var(--border)] text-[var(--dim)]">
                <th className="p-2.5 text-start font-black">الفاتورة/الطلب</th>
                <th className="p-2.5 text-start font-black">الطالب</th>
                <th className="p-2.5 text-start font-black">الدورة</th>
                <th className="p-2.5 text-start font-black">المبلغ/المستلم</th>
                <th className="p-2.5 text-start font-black">الطريقة والمرجع</th>
                <th className="p-2.5 text-start font-black">الحالة</th>
                <th className="p-2.5 text-start font-black">التاريخ</th>
              </tr></thead>
              <tbody>
                {d.rows.map((p) => (
                  <tr key={p.id} className="border-b border-[var(--border)] font-bold">
                    <td className="p-2.5">{p.invoiceNumber || "—"}
                      {p.orderRef && <span className="block text-xs text-[var(--dim)]">{p.orderRef}</span>}
                    </td>
                    <td className="p-2.5">{p.userName}
                      <span className="en block text-xs text-[var(--dim)]" dir="ltr">{p.userEmail}</span>
                    </td>
                    <td className="p-2.5">{levelName(p.level)}
                      {p.discountPercent > 0 && (
                        <span className="block text-xs text-[var(--good)]">خصم {p.discountPercent}%</span>
                      )}
                    </td>
                    <td className="p-2.5">{p.amount ?? "—"} {p.currency}
                      {p.receivedAmount !== null && (
                        <span className="block text-xs text-[var(--dim)]">
                          مستلم فعليًا {p.receivedAmount.toLocaleString("ar-SD")}
                        </span>
                      )}
                    </td>
                    <td className="p-2.5">{p.methodName || "—"}
                      {p.reference && <span className="block text-xs text-[var(--dim)]">مرجع {p.reference}</span>}
                      {p.senderName && <span className="block text-xs text-[var(--dim)]">{p.senderName}</span>}
                    </td>
                    <td className="p-2.5">{p.status}</td>
                    <td className="p-2.5 text-[var(--dim)]">{p.createdAt.slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {d.rows.length === 0 && (
              <p className="py-6 text-center font-bold text-[var(--dim)]">لا عمليات مطابقة للتصفية.</p>
            )}
            {d.total > d.rows.length && (
              <p className="mt-2 font-bold text-[var(--dim)]">
                تُعرض أحدث {d.rows.length} من {d.total} — صدّر CSV للتقرير الكامل.
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}

/* طلبات استرداد المبلغ الزائد داخل المالية حيث يتوقعها المدير المالي،
   بنفس دورة الحالات على الخادم: مراجعة ← تحقق ← تنفيذ ← تأكيد/رفض بسبب. */
const REFUND_STATUS_AR: Record<string, string> = {
  new: "طلب جديد", under_review: "قيد المراجعة",
  verified: "تم التحقق واعتماد الاسترداد", processing: "قيد تنفيذ الاسترداد",
  refunded: "تم الاسترداد", rejected: "مرفوض",
};
function RefundsManager({ token, can }: { token?: string; can: (p: string) => boolean }) {
  const qc = useQueryClient();
  const refundsQ = useQuery({
    queryKey: ["admin-refunds-finance", token ?? ""],
    queryFn: () => api.adminGetRefunds({ token }),
  });
  const [draft, setDraft] = useState<Record<string, {
    verified: string; refunded: string; reason: string; note: string;
    proof: { name: string; base64: string; mime: string } | null;
  }>>({});
  const draftOf = (id: string) => draft[id]
    ?? { verified: "", refunded: "", reason: "", note: "", proof: null };
  const updateMut = useMutation({
    mutationFn: (a: { id: string; status: "under_review" | "verified" | "processing" | "refunded" | "rejected" }) => {
      const d = draftOf(a.id);
      return api.adminUpdateRefund({
        token, refundId: a.id, status: a.status,
        verifiedTransferred: d.verified ? Number(d.verified) : null,
        refundedAmount: d.refunded ? Number(d.refunded) : null,
        rejectReason: d.reason, adminNote: d.note,
        proofName: d.proof?.name ?? "", proofBase64: d.proof?.base64 ?? "",
        proofMime: d.proof?.mime ?? "",
      });
    },
    onSuccess: () => { void qc.invalidateQueries(); },
  });
  const readProof = (id: string, file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const base64 = result.includes(",") ? result.split(",")[1] ?? "" : "";
      setDraft({ ...draft, [id]: { ...draftOf(id), proof: { name: file.name, base64, mime: file.type } } });
    };
    reader.readAsDataURL(file);
  };
  const nextActions: Record<string, { status: "under_review" | "verified" | "processing" | "refunded" | "rejected"; label: string }[]> = {
    new: [
      { status: "under_review", label: "بدء المراجعة" },
      { status: "verified", label: "تحقق واعتماد الاسترداد" },
      { status: "rejected", label: "رفض بسبب" },
    ],
    under_review: [
      { status: "verified", label: "تحقق واعتماد الاسترداد" },
      { status: "rejected", label: "رفض بسبب" },
    ],
    verified: [
      { status: "processing", label: "بدء تنفيذ الاسترداد" },
      { status: "rejected", label: "رفض بسبب" },
    ],
    processing: [
      { status: "refunded", label: "تأكيد تم الاسترداد" },
      { status: "rejected", label: "رفض بسبب" },
    ],
    refunded: [], rejected: [],
  };
  return (
    <section className={cardCls} aria-label="طلبات استرداد المبلغ الزائد">
      <h2 className="text-xl font-black">طلبات استرداد المبلغ الزائد</h2>
      <p className="mt-1 font-bold text-[var(--dim)]">
        حق الطالب محفوظ: تحقق من التحويل، اعتمد، نفّذ يدويًا، ثم أكّد
        مع الإثبات. لا يُسترد المبلغ نفسه مرتين.
      </p>
      <ErrorNote error={refundsQ.error} />
      <div className="mt-4 grid gap-3">
        {(refundsQ.data?.refunds ?? []).map((r) => {
          const d = draftOf(r.id);
          const set = (patch: Partial<typeof d>) =>
            setDraft({ ...draft, [r.id]: { ...d, ...patch } });
          return (
            <article key={r.id} className="rounded-2xl bg-[var(--bg)] p-4">
              <p className="font-black">
                {r.userName} — {levelName(r.level)} · فاتورة {r.invoiceNumber || "—"}
                <span className="ms-2 rounded-full bg-[var(--surface)] px-3 py-1 text-sm">
                  {REFUND_STATUS_AR[r.status] ?? r.status}
                </span>
              </p>
              <p className="mt-1.5 font-bold text-[var(--dim)]">
                المستحق {r.dueAmount.toLocaleString("ar-SD")} {r.currency}
                · ادّعى تحويل {r.claimedTransferred.toLocaleString("ar-SD")}
                {r.verifiedTransferred !== null
                  ? ` · متحقق منه ${r.verifiedTransferred.toLocaleString("ar-SD")}` : ""}
                {" "}· الزائد {r.excessAmount.toLocaleString("ar-SD")} {r.currency}
                {r.refundedAmount !== null
                  ? ` · استُرد ${r.refundedAmount.toLocaleString("ar-SD")}` : ""}
                {r.transferReference ? ` · مرجع ${r.transferReference}` : ""}
                {` · ${r.createdAt.slice(0, 10)}`}
              </p>
              <p className="mt-1 font-bold text-[var(--dim)]">
                بيانات الاسترداد: {r.contactInfo || "—"}
                {r.reviewedBy ? ` · راجعه ${r.reviewedBy}` : ""}
                {r.rejectReason ? ` · سبب الرفض: ${r.rejectReason}` : ""}
              </p>
              <div className="mt-2 flex flex-wrap gap-3">
                {r.proofUrl && (
                  <a href={r.proofUrl} target="_blank" rel="noreferrer"
                    className="font-black text-[var(--good)] underline">إثبات تحويل الطالب</a>
                )}
                {r.adminProofUrl && (
                  <a href={r.adminProofUrl} target="_blank" rel="noreferrer"
                    className="font-black text-[var(--good)] underline">إثبات تنفيذ الاسترداد</a>
                )}
              </div>
              {can("finance.approve") && (nextActions[r.status] ?? []).length > 0 && (
                <div className="mt-3 grid gap-3">
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <label><span className={labelCls}>المحوّل المتحقق منه</span>
                      <input {...FIELDS.adminUpdateRefund.verifiedTransferred}
                        inputMode="numeric" dir="ltr" value={d.verified}
                        aria-label={`المبلغ المتحقق منه لطلب ${r.userName}`}
                        onChange={(e) => set({ verified: e.target.value.replace(/[^0-9]/g, "") })}
                        className={inputCls} placeholder={String(r.claimedTransferred)} /></label>
                    <label><span className={labelCls}>المبلغ المسترد فعليًا</span>
                      <input {...FIELDS.adminUpdateRefund.refundedAmount}
                        inputMode="numeric" dir="ltr" value={d.refunded}
                        aria-label={`المبلغ المسترد لطلب ${r.userName}`}
                        onChange={(e) => set({ refunded: e.target.value.replace(/[^0-9]/g, "") })}
                        className={inputCls} placeholder={String(r.excessAmount)} /></label>
                    <label><span className={labelCls}>سبب الرفض (عند الرفض)</span>
                      <input {...FIELDS.adminUpdateRefund.rejectReason} value={d.reason}
                        aria-label={`سبب رفض استرداد ${r.userName}`}
                        onChange={(e) => set({ reason: e.target.value })}
                        className={inputCls} /></label>
                    <label><span className={labelCls}>إثبات تنفيذ الاسترداد (صورة اختيارية)</span>
                      <input type="file" accept="image/jpeg,image/png,image/webp"
                        aria-label={`إثبات استرداد ${r.userName}`}
                        onChange={(e) => readProof(r.id, e.target.files?.[0])}
                        className={inputCls} /></label>
                  </div>
                  {d.proof && (
                    <p className="font-bold text-[var(--good)]">أُرفق الإثبات: {d.proof.name}</p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {(nextActions[r.status] ?? []).map((a) => (
                      <button key={a.status} type="button" disabled={updateMut.isPending}
                        onClick={() => updateMut.mutate({ id: r.id, status: a.status })}
                        className={a.status === "rejected"
                          ? "inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[var(--coral)] px-5 py-2.5 font-black text-white"
                          : btnPrimary}>
                        {a.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </article>
          );
        })}
        {refundsQ.data && refundsQ.data.refunds.length === 0 && (
          <p className="py-6 text-center font-bold text-[var(--dim)]">
            لا طلبات استرداد مبلغ زائد.
          </p>
        )}
      </div>
      {updateMut.isSuccess && <p className={successCls} role="status">{updateMut.data.noteAr}</p>}
      <ErrorNote error={updateMut.error} />
    </section>
  );
}

function FinanceSection({ token, can, platformProps }: {
  token?: string; can: (p: string) => boolean; platformProps: PlatformProps;
}) {
  const qc = useQueryClient();
  const { platform } = platformProps;
  const [received, setReceived] = useState<Record<string, string>>({});
  const [rejectNote, setRejectNote] = useState<Record<string, string>>({});
  const reviewMut = useMutation({
    mutationFn: (a: { paymentId: string; decision: "approved" | "rejected" | "under_review" }) =>
      api.adminReviewPayment({
        token, paymentId: a.paymentId, decision: a.decision,
        note: a.decision === "rejected" ? (rejectNote[a.paymentId] ?? "") : "",
        durationDays: null,
        receivedAmount: a.decision === "approved" && received[a.paymentId]
          ? Number(received[a.paymentId]) : null,
      }),
    onSuccess: () => { void qc.invalidateQueries(); },
  });
  const pending = platform.payments.filter((p) =>
    ["pending", "submitted", "under_review"].includes(p.status));
  return (
    <div className="grid gap-4 pt-5">
      <section className={cardCls} aria-label="إدارة المدفوعات والاشتراكات">
        <h1 className="flex items-center gap-2 text-2xl font-black">
          <CreditCard size={24} /> المالية والاشتراكات
          <span className="en text-base text-[var(--dim)]" dir="ltr">Finance &amp; Subscription Management</span>
        </h1>
        <p className="mt-1 font-bold text-[var(--dim)]">
          اعتماد/رفض إثباتات الدفع بسبب، الفواتير، الاشتراكات والتجديد،
          الخصومات والعروض والاسترداد — كل قرار بمسؤول مسجل في التدقيق.
          رفع صورة الإشعار وحده لا يفعّل اشتراكًا أبدًا.
        </p>
        <h2 className="mt-5 font-black">مدفوعات بانتظار المراجعة ({pending.length})</h2>
        <div className="mt-3 grid gap-3">
          {pending.map((p) => (
            <article key={p.id} className="rounded-2xl bg-[var(--bg)] p-4">
              <p className="font-black">
                {p.userName} — {levelName(p.level)} · {p.amount ?? p.amountSdg ?? "—"} {p.currency}
                {p.methodName ? ` · ${p.methodName}` : ""} · فاتورة {p.invoiceNumber}
              </p>
              <p className="mt-1 text-sm font-bold text-[var(--dim)]">
                {p.status} · {p.createdAt.slice(0, 16).replace("T", " ")}
                {p.reference ? ` · رقم العملية ${p.reference}` : ""}
                {p.senderName ? ` · صاحب التحويل ${p.senderName}` : ""}
                {p.orderRef ? ` · طلب ${p.orderRef}` : ""}
              </p>
              {p.receiptUrl && (
                <a href={p.receiptUrl} target="_blank" rel="noreferrer"
                  className="mt-2 inline-block font-black text-[var(--good)] underline">
                  عرض إثبات التحويل
                </a>
              )}
              {can("finance.approve") && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label><span className={labelCls}>المبلغ المستلم فعليًا ({p.currency})</span>
                    <input {...FIELDS.adminReviewPayment.receivedAmount} inputMode="numeric" dir="ltr" value={received[p.id] ?? ""}
                      onChange={(e) => setReceived({
                        ...received, [p.id]: e.target.value.replace(/[^0-9]/g, ""),
                      })}
                      className={inputCls} aria-label={`المبلغ المستلم من ${p.userName}`}
                      placeholder={p.amount !== null ? String(p.amount) : ""} /></label>
                  <label><span className={labelCls}>سبب الرفض (عند الرفض)</span>
                    <input {...FIELDS.adminReviewPayment.note} value={rejectNote[p.id] ?? ""}
                      onChange={(e) => setRejectNote({ ...rejectNote, [p.id]: e.target.value })}
                      className={inputCls} aria-label={`سبب رفض دفعة ${p.userName}`} /></label>
                </div>
              )}
              {can("finance.approve") && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" disabled={reviewMut.isPending}
                    onClick={() => reviewMut.mutate({ paymentId: p.id, decision: "approved" })}
                    className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[var(--good)] px-6 py-2.5 font-black text-[#052e16]">
                    اعتماد وتفعيل الاشتراك
                  </button>
                  <button type="button" disabled={reviewMut.isPending}
                    onClick={() => reviewMut.mutate({ paymentId: p.id, decision: "under_review" })}
                    className={btnGhost}>قيد المراجعة</button>
                  <button type="button" disabled={reviewMut.isPending}
                    onClick={() => reviewMut.mutate({ paymentId: p.id, decision: "rejected" })}
                    className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[var(--coral)] px-6 py-2.5 font-black text-white">
                    رفض بسبب
                  </button>
                </div>
              )}
            </article>
          ))}
          {pending.length === 0 && (
            <p className="py-6 text-center font-bold text-[var(--dim)]">لا مدفوعات بانتظار المراجعة.</p>
          )}
        </div>
        <ErrorNote error={reviewMut.error} />
        <h2 className="mt-6 font-black">أحدث المدفوعات والفواتير</h2>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead><tr className="border-b-2 border-[var(--border)] text-[var(--dim)]">
              <th className="p-2.5 text-start font-black">الفاتورة</th>
              <th className="p-2.5 text-start font-black">الطالب</th>
              <th className="p-2.5 text-start font-black">الكورس</th>
              <th className="p-2.5 text-start font-black">المبلغ</th>
              <th className="p-2.5 text-start font-black">الحالة</th>
              <th className="p-2.5 text-start font-black">التاريخ</th>
            </tr></thead>
            <tbody>
              {platform.payments.slice(0, 40).map((p) => (
                <tr key={p.id} className="border-b border-[var(--border)] font-bold">
                  <td className="p-2.5">{p.invoiceNumber}</td>
                  <td className="p-2.5">{p.userName}</td>
                  <td className="p-2.5">{levelName(p.level)}</td>
                  <td className="p-2.5">{p.amount ?? p.amountSdg ?? "—"} {p.currency}</td>
                  <td className="p-2.5">{p.status}</td>
                  <td className="p-2.5 text-[var(--dim)]">{p.createdAt.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <SubscriptionsManager token={token} can={can} />
      <FinanceReport token={token} can={can} />
      <RefundsManager token={token} can={can} />
      {can("finance.update") && <SimplePricesAdmin {...platformProps} />}
      {can("finance.update") && <OffersAdmin {...platformProps} />}
      {can("finance.update") && <MethodsAdmin {...platformProps} />}
      {can("finance.update") && <PricesRewardsAdmin {...platformProps} />}
      <ReferralAdmin {...platformProps} />
    </div>
  );
}

/* ================= التواصل والإشعارات ================= */
function CommunicationsSection({ token, can, platformProps }: {
  token?: string; can: (p: string) => boolean; platformProps: PlatformProps;
}) {
  const [broadcast, setBroadcast] = useState({ title: "", body: "" });
  const [formError, setFormError] = useState("");
  const broadcastMut = useMutation({
    mutationFn: () => api.adminBroadcast({ token, ...broadcast, userId: "" }),
    onSuccess: () => setBroadcast({ title: "", body: "" }),
  });
  return (
    <div className="grid gap-4 pt-5">
      <section className={cardCls} aria-label="إدارة التواصل والإشعارات">
        <h1 className="flex items-center gap-2 text-2xl font-black">
          <MessagesSquare size={24} /> التواصل والإشعارات
          <span className="en text-base text-[var(--dim)]" dir="ltr">Communication &amp; Notifications</span>
        </h1>
        <p className="mt-1 font-bold leading-relaxed text-[var(--dim)]">
          البريد والقوالب والحملات المجدولة وحالات الإرسال والفشل.
          إشعارات الطلاب داخل المنصة وبالبريد، وإعلانات المنصة العامة
          في قناة واتساب الرسمية.
        </p>
        {can("communications.create") && (
          <form noValidate className="mt-4 grid gap-3" onSubmit={(e) => {
            e.preventDefault();
            if (!broadcast.title.trim() || !broadcast.body.trim()) {
              setFormError("اكتب عنوان الإشعار ونصه أولًا."); return;
            }
            setFormError(""); broadcastMut.mutate();
          }}>
            <h2 className="font-black">إشعار داخل المنصة لكل الطلاب</h2>
            <label><span className={labelCls}>العنوان</span>
              <input {...FIELDS.adminBroadcast.title} value={broadcast.title}
                onChange={(e) => setBroadcast({ ...broadcast, title: e.target.value })}
                className={inputCls} aria-label="عنوان الإشعار العام" /></label>
            <label><span className={labelCls}>النص</span>
              <textarea {...FIELDS.adminBroadcast.body} rows={3} value={broadcast.body}
                onChange={(e) => setBroadcast({ ...broadcast, body: e.target.value })}
                className={inputCls} aria-label="نص الإشعار العام" /></label>
            {formError && <p className={warnCls} role="alert">{formError}</p>}
            <button type="submit" disabled={broadcastMut.isPending} className={`${btnPrimary} justify-self-start`}>
              إرسال الإشعار
            </button>
            {broadcastMut.isSuccess && <p className={successCls} role="status">أُرسل الإشعار داخل المنصة.</p>}
            <ErrorNote error={broadcastMut.error} />
          </form>
        )}
      </section>
      <SmartNotificationsAdmin {...platformProps} />
      <WhatsAppAdmin {...platformProps} />
    </div>
  );
}

/* ================= الموظفون والصلاحيات ================= */
const ROLE_OPTIONS = [
  ["super_admin", "Super Admin — المدير الرئيسي"],
  ["admin", "Admin — مدير إداري"],
  ["academic_manager", "Academic Manager — مدير أكاديمي"],
  ["finance_manager", "Finance Manager — مدير مالي"],
  ["exam_manager", "Exam Manager — مسؤول الامتحانات"],
  ["certificate_manager", "Certificate Manager — مسؤول الشهادات"],
  ["support_agent", "Support Agent — موظف دعم"],
  ["content_manager", "Content Manager — مسؤول محتوى"],
] as const;
const MODULE_AR: Record<string, string> = {
  dashboard: "لوحة التحكم", students: "الطلاب", academic: "الأكاديمي",
  exams: "الامتحانات", certificates: "الشهادات", finance: "المالية",
  communications: "التواصل", support: "الدعم", staff: "الموظفون",
  security: "الأمان", settings: "الإعدادات", content: "المحتوى",
};
const ACTION_AR: Record<string, string> = {
  view: "عرض", create: "إضافة", update: "تعديل",
  delete: "حذف", approve: "اعتماد", export: "تصدير",
};

function PermissionMatrix({ modules, actions, value, onChange }: {
  modules: string[]; actions: string[]; value: string[];
  onChange: (v: string[]) => void;
}) {
  const toggle = (perm: string) =>
    onChange(value.includes(perm) ? value.filter((x) => x !== perm) : [...value, perm]);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead><tr className="border-b-2 border-[var(--border)] text-[var(--dim)]">
          <th className="p-2 text-start font-black">الوحدة</th>
          {actions.map((a) => (
            <th key={a} className="p-2 text-center font-black">{ACTION_AR[a] ?? a}</th>
          ))}
        </tr></thead>
        <tbody>
          {modules.map((m) => (
            <tr key={m} className="border-b border-[var(--border)]">
              <td className="p-2 font-black">{MODULE_AR[m] ?? m}</td>
              {actions.map((a) => {
                const perm = `${m}.${a}`;
                return (
                  <td key={a} className="p-2 text-center">
                    <input type="checkbox" checked={value.includes(perm)}
                      onChange={() => toggle(perm)}
                      className="h-6 w-6 accent-emerald-500"
                      aria-label={`صلاحية ${ACTION_AR[a] ?? a} في ${MODULE_AR[m] ?? m}`} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StaffSection({ token, can, status }: {
  token?: string; can: (p: string) => boolean; status?: Status;
}) {
  const qc = useQueryClient();
  const listQ = useQuery({
    queryKey: ["admin-staff", token ?? ""],
    queryFn: () => api.adminStaffList({ token }),
  });
  const [form, setForm] = useState({
    name: "", email: "", phone: "", password: "",
    role: "support_agent" as typeof ROLE_OPTIONS[number][0], reason: "",
    custom: false,
  });
  const [perms, setPerms] = useState<string[]>([]);
  const [formError, setFormError] = useState("");
  const [editing, setEditing] = useState("");
  const createMut = useMutation({
    mutationFn: () => api.adminCreateStaff({
      token, name: form.name, email: form.email, phone: form.phone,
      password: form.password, role: form.role, reason: form.reason,
      permissions: form.custom ? perms : [],
    }),
    onSuccess: () => {
      setForm({ ...form, name: "", email: "", phone: "", password: "", reason: "" });
      void qc.invalidateQueries();
    },
  });
  const setRoleMut = useMutation({
    mutationFn: (a: { userId: string; role: string; active: boolean; permissions: string[] }) =>
      api.adminSetStaffRole({
        token, userId: a.userId,
        role: a.role as typeof ROLE_OPTIONS[number][0] | "",
        active: a.active, reason: "تعديل من بوابة إدارة الموظفين",
        permissions: a.permissions,
      }),
    onSuccess: () => { setEditing(""); void qc.invalidateQueries(); },
  });
  const resetMfaMut = useMutation({
    mutationFn: (userId: string) => api.adminResetStaffMfa({
      token, userId, reason: "إعادة إعداد MFA من بوابة الإدارة",
    }),
    onSuccess: () => { void qc.invalidateQueries(); },
  });
  const [resetPwFor, setResetPwFor] = useState("");
  const [resetPw, setResetPw] = useState({ password: "", reason: "" });
  const [resetPwError, setResetPwError] = useState("");
  const resetPwMut = useMutation({
    mutationFn: (userId: string) => api.adminResetUserPassword({
      token, userId,
      temporaryPassword: resetPw.password, reason: resetPw.reason,
    }),
    onSuccess: () => {
      setResetPw({ password: "", reason: "" }); setResetPwFor("");
      void qc.invalidateQueries();
    },
  });
  const modules = listQ.data?.modules ?? [];
  const actions = listQ.data?.actions ?? [];
  const roleDefaults = listQ.data?.roleDefaults ?? {};
  return (
    <div className="grid gap-4 pt-5">
      <section className={cardCls} aria-label="إدارة الموظفين والصلاحيات">
        <h1 className="flex items-center gap-2 text-2xl font-black">
          <UserCog size={24} /> الموظفون والصلاحيات
          <span className="en text-base text-[var(--dim)]" dir="ltr">Staff &amp; Permissions</span>
        </h1>
        <p className="mt-1 font-bold leading-relaxed text-[var(--dim)]">
          المدير الرئيسي أعلى صلاحية. كل موظف بدور وصلاحيات دقيقة
          (عرض/إضافة/تعديل/حذف/اعتماد/تصدير) تُفرض على الخادم، ولا
          يستطيع موظف رفع صلاحياته أو إنشاء من هو أعلى منه.
        </p>
        <ErrorNote error={listQ.error} />
        <div className="mt-4 grid gap-3">
          {(listQ.data?.staff ?? []).map((st) => (
            <article key={st.userId} className="rounded-2xl bg-[var(--bg)] p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-black">{st.name}</p>
                <span className="rounded-full bg-[var(--amber-soft)] px-3 py-1 text-sm font-black">
                  {st.roleAr}
                </span>
                <span className="rounded-full bg-[var(--surface)] px-3 py-1 text-sm font-black">
                  {st.active ? "مفعّل" : "معطّل"}
                </span>
                <span className="text-sm font-bold text-[var(--dim)]">
                  MFA: {st.mfaEnrolled ? "معدّ ✓" : "بانتظار الإعداد"}
                  {st.mustChangePassword ? " · كلمة مرور مؤقتة" : ""}
                  {` · جلسات إدارة نشطة ${st.adminSessions}`}
                  {st.customPermissions ? " · صلاحيات مخصصة" : " · صلاحيات الدور"}
                </span>
                <span className="en text-xs text-[var(--dim)]" dir="ltr">{st.email}</span>
              </div>
              <p className="mt-2 break-words text-sm font-bold text-[var(--dim)]">
                {st.permissions.join(" · ")}
              </p>
              {can("staff.update") && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className={btnGhost}
                    onClick={() => { setEditing(editing === st.userId ? "" : st.userId); setPerms(st.permissions); }}>
                    تعديل الصلاحيات
                  </button>
                  <button type="button" className={btnGhost} disabled={setRoleMut.isPending}
                    onClick={() => setRoleMut.mutate({
                      userId: st.userId, role: st.role, active: !st.active,
                      permissions: st.customPermissions ? st.permissions : [],
                    })}>
                    {st.active ? "تعطيل فورًا وإنهاء الجلسات" : "إعادة تفعيل"}
                  </button>
                  <button type="button" className={btnGhost} disabled={resetMfaMut.isPending}
                    onClick={() => resetMfaMut.mutate(st.userId)}>
                    إعادة إعداد MFA
                  </button>
                  <button type="button" className={btnGhost}
                    onClick={() => setResetPwFor(resetPwFor === st.userId ? "" : st.userId)}>
                    <KeyRound size={16} /> إعادة كلمة المرور
                  </button>
                  <button type="button" className={btnGhost} disabled={setRoleMut.isPending}
                    onClick={() => setRoleMut.mutate({
                      userId: st.userId, role: "", active: false, permissions: [],
                    })}>
                    إزالة الدور الإداري
                  </button>
                </div>
              )}
              {resetPwFor === st.userId && (
                <form noValidate className="mt-3 grid gap-3 rounded-2xl border border-[var(--border)] p-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (resetPw.password.length < 10) {
                      setResetPwError("كلمة المرور المؤقتة 10 أحرف على الأقل."); return;
                    }
                    if (resetPw.reason.trim().length < 3) {
                      setResetPwError("اكتب سبب إعادة التعيين للتدقيق."); return;
                    }
                    setResetPwError(""); resetPwMut.mutate(st.userId);
                  }}>
                  <p className="font-bold text-[var(--dim)]">
                    كلمة مؤقتة لـ{st.name} تُنهي جلساته ويُطلب تغييرها عند أول
                    دخول، ثم MFA كالمعتاد. لا إعادة لمن برتبتك أو أعلى إلا
                    للمدير الرئيسي.
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label><span className={labelCls}>كلمة مرور مؤقتة</span>
                      <input {...FIELDS.adminResetUserPassword.temporaryPassword}
                        type="password" value={resetPw.password}
                        aria-label={`كلمة مرور ${st.name} المؤقتة`}
                        onChange={(e) => setResetPw({ ...resetPw, password: e.target.value })}
                        className={inputCls} /></label>
                    <label><span className={labelCls}>سبب إعادة التعيين</span>
                      <input {...FIELDS.adminResetUserPassword.reason} value={resetPw.reason}
                        aria-label="سبب إعادة كلمة مرور الموظف"
                        onChange={(e) => setResetPw({ ...resetPw, reason: e.target.value })}
                        className={inputCls} /></label>
                  </div>
                  {resetPwError && <p className={warnCls} role="alert">{resetPwError}</p>}
                  <button type="submit" disabled={resetPwMut.isPending}
                    className={`${btnPrimary} justify-self-start`}>
                    تعيين كلمة المرور المؤقتة
                  </button>
                  <ErrorNote error={resetPwMut.error} />
                </form>
              )}
              {editing === st.userId && (
                <div className="mt-3 grid gap-3 rounded-2xl border border-[var(--border)] p-3">
                  <PermissionMatrix modules={modules} actions={actions}
                    value={perms} onChange={setPerms} />
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={btnPrimary} disabled={setRoleMut.isPending}
                      onClick={() => setRoleMut.mutate({
                        userId: st.userId, role: st.role, active: st.active, permissions: perms,
                      })}>
                      حفظ الصلاحيات المخصصة
                    </button>
                    <button type="button" className={btnGhost} disabled={setRoleMut.isPending}
                      onClick={() => setRoleMut.mutate({
                        userId: st.userId, role: st.role, active: st.active, permissions: [],
                      })}>
                      العودة لصلاحيات الدور الافتراضية
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}
          {listQ.data && listQ.data.staff.length === 0 && (
            <p className="py-6 text-center font-bold text-[var(--dim)]">
              لا موظفين بعد؛ أنشئ أول حساب موظف من النموذج التالي.
            </p>
          )}
        </div>
        {setRoleMut.isSuccess && <p className={successCls} role="status">{setRoleMut.data.noteAr}</p>}
        {resetMfaMut.isSuccess && <p className={successCls} role="status">{resetMfaMut.data.noteAr}</p>}
        {resetPwMut.isSuccess && <p className={successCls} role="status">{resetPwMut.data.noteAr}</p>}
        <ErrorNote error={setRoleMut.error} />
        <ErrorNote error={resetMfaMut.error} />
      </section>

      {can("staff.create") && (
        <section className={cardCls} aria-label="إنشاء حساب موظف">
          <h2 className="flex items-center gap-2 text-xl font-black">
            <Plus size={21} /> إنشاء حساب موظف جديد
          </h2>
          <form noValidate className="mt-4 grid gap-3" onSubmit={(e) => {
            e.preventDefault();
            if (!form.name.trim() || !form.email.trim()) {
              setFormError("اكتب اسم الموظف وبريده."); return;
            }
            if (form.password.length < 10) {
              setFormError("كلمة المرور المؤقتة 10 أحرف على الأقل."); return;
            }
            setFormError(""); createMut.mutate();
          }}>
            <div className="grid gap-3 sm:grid-cols-2">
              <label><span className={labelCls}>اسم الموظف</span>
                <input {...FIELDS.adminCreateStaff.name} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className={inputCls} aria-label="اسم الموظف" /></label>
              <label><span className={labelCls}>البريد الإلكتروني</span>
                <input {...FIELDS.adminCreateStaff.email} type="email" dir="ltr" value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className={inputCls} aria-label="بريد الموظف" /></label>
              <label><span className={labelCls}>الهاتف (اختياري)</span>
                <input {...FIELDS.adminCreateStaff.phone} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className={inputCls} aria-label="هاتف الموظف" /></label>
              <label><span className={labelCls}>كلمة مرور مؤقتة (يغيّرها عند أول دخول)</span>
                <input {...FIELDS.adminCreateStaff.password} type="password" value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className={inputCls} aria-label="كلمة مرور الموظف المؤقتة" /></label>
              <label><span className={labelCls}>الدور</span>
                <select value={form.role} aria-label="دور الموظف"
                  onChange={(e) => {
                    const role = e.target.value as typeof form.role;
                    setForm({ ...form, role });
                    setPerms(roleDefaults[role] ?? []);
                  }}
                  className={inputCls}>
                  {ROLE_OPTIONS
                    .filter(([id]) => id !== "super_admin" || status?.role === "super_admin")
                    .map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select></label>
              <label><span className={labelCls}>سبب/ملاحظة التعيين</span>
                <input {...FIELDS.adminCreateStaff.reason} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  className={inputCls} aria-label="سبب تعيين الموظف" /></label>
            </div>
            <label className="flex min-h-11 items-center gap-2.5 font-black">
              <input type="checkbox" checked={form.custom}
                onChange={(e) => {
                  setForm({ ...form, custom: e.target.checked });
                  if (e.target.checked && perms.length === 0) {
                    setPerms(roleDefaults[form.role] ?? []);
                  }
                }}
                className="h-6 w-6 accent-emerald-500" />
              صلاحيات مخصصة لهذا الموظف (بدل صلاحيات دوره الافتراضية)
            </label>
            {form.custom && (
              <PermissionMatrix modules={modules} actions={actions}
                value={perms} onChange={setPerms} />
            )}
            {formError && <p className={warnCls} role="alert">{formError}</p>}
            <button type="submit" disabled={createMut.isPending}
              className={`${btnPrimary} justify-self-start`}>
              إنشاء حساب الموظف
            </button>
            {createMut.isSuccess && <p className={successCls} role="status">{createMut.data.noteAr}</p>}
            <ErrorNote error={createMut.error} />
          </form>
        </section>
      )}
    </div>
  );
}

/* ================= الأمان والتدقيق ================= */
function SecuritySection({ token, can, platformProps }: {
  token?: string; can: (p: string) => boolean; platformProps: PlatformProps;
}) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const sessionsQ = useQuery({
    queryKey: ["admin-sessions", token ?? ""],
    queryFn: () => api.adminSessions({ token }),
  });
  const auditQ = useQuery({
    queryKey: ["admin-audit", token ?? "", search],
    queryFn: () => api.adminAuditLog({ token, search, limit: 150 }),
  });
  const revokeMut = useMutation({
    mutationFn: (sessionId: string) => api.adminRevokeSession({
      token, sessionId, reason: "إنهاء عن بُعد من بوابة الإدارة",
    }),
    onSuccess: () => { void qc.invalidateQueries(); },
  });
  return (
    <div className="grid gap-4 pt-5">
      <section className={cardCls} aria-label="جلسات الإدارة والطلاب">
        <h1 className="flex items-center gap-2 text-2xl font-black">
          <ShieldCheck size={24} /> الأمان والجلسات والتدقيق
          <span className="en text-base text-[var(--dim)]" dir="ltr">Security &amp; Audit</span>
        </h1>
        <p className="mt-1 font-bold leading-relaxed text-[var(--dim)]">
          مصادقة إدارية مستقلة بـMFA، جلسات إدارة قصيرة منفصلة عن جلسات
          الطلاب، حد لمحاولات الدخول، وتسجيل كل عملية حساسة بمسؤولها.
        </p>
        <h2 className="mt-5 font-black">الجلسات النشطة</h2>
        <ErrorNote error={sessionsQ.error} />
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead><tr className="border-b-2 border-[var(--border)] text-[var(--dim)]">
              <th className="p-2.5 text-start font-black">الحساب</th>
              <th className="p-2.5 text-start font-black">النوع</th>
              <th className="p-2.5 text-start font-black">الجهاز</th>
              <th className="p-2.5 text-start font-black">بدأت / تنتهي</th>
              <th className="p-2.5 text-start font-black">إجراء</th>
            </tr></thead>
            <tbody>
              {(sessionsQ.data?.sessions ?? []).map((x) => (
                <tr key={x.id} className="border-b border-[var(--border)] font-bold">
                  <td className="p-2.5">
                    {x.userName}
                    <span className="en block text-xs text-[var(--dim)]" dir="ltr">{x.userEmail}</span>
                  </td>
                  <td className="p-2.5">
                    {x.scope === "admin" ? "جلسة إدارة (MFA)" : "جلسة عامة"}
                    {x.current ? " · جلستك الحالية" : ""}
                  </td>
                  <td className="p-2.5">{x.deviceLabel || "—"}</td>
                  <td className="p-2.5 text-[var(--dim)]">
                    {x.createdAt.slice(0, 16).replace("T", " ")} ← {x.expiresAt.slice(0, 16).replace("T", " ")}
                  </td>
                  <td className="p-2.5">
                    {can("security.update") && !x.current && (
                      <button type="button" disabled={revokeMut.isPending}
                        onClick={() => revokeMut.mutate(x.id)} className={btnGhost}>
                        إنهاء عن بُعد
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {revokeMut.isSuccess && <p className={successCls} role="status">{revokeMut.data.noteAr}</p>}
        <ErrorNote error={revokeMut.error} />
      </section>

      <section className={cardCls} aria-label="سجل التدقيق والأمان">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="flex items-center gap-2 text-xl font-black">
            <ScrollText size={21} /> سجل التدقيق وأحداث الأمان
          </h2>
          <label className="ms-auto w-full sm:w-72">
            <span className="sr-only">بحث في سجل التدقيق</span>
            <input {...FIELDS.adminAuditLog.search} value={search} onChange={(e) => setSearch(e.target.value)}
              className={inputCls} placeholder="بحث بمسؤول أو عملية…" aria-label="بحث في سجل التدقيق" />
          </label>
        </div>
        <ErrorNote error={auditQ.error} />
        <div className="mt-3 grid gap-1.5">
          {(auditQ.data?.entries ?? []).map((e, i) => (
            <div key={i} className="rounded-xl bg-[var(--bg)] px-3.5 py-2.5 text-sm">
              <p className="font-black">
                {e.action}
                <span className="text-[var(--dim)]"> · {e.actor} · {e.createdAt.slice(0, 16).replace("T", " ")}</span>
                {e.severity !== "info" && (
                  <span className="ms-2 rounded-full bg-[var(--amber-soft)] px-2 py-0.5 text-xs font-black">
                    {e.severity}
                  </span>
                )}
              </p>
              {e.details && <p className="mt-0.5 break-words font-bold text-[var(--dim)]">{e.details}</p>}
            </div>
          ))}
          {auditQ.data && auditQ.data.entries.length === 0 && (
            <p className="py-6 text-center font-bold text-[var(--dim)]">لا سجلات مطابقة.</p>
          )}
        </div>
      </section>
      <SecurityAdmin token={token} platform={platformProps.platform} />
    </div>
  );
}

/* ================= إعدادات النظام ================= */
function SystemSection({ token, can, status, platformProps }: {
  token?: string; can: (p: string) => boolean; status?: Status;
  platformProps: PlatformProps;
}) {
  const fullAdmin = status?.role === "super_admin" || status?.role === "admin";
  return (
    <div className="grid gap-4">
      {fullAdmin ? (
        <AdminPage {...platformProps} />
      ) : (
        <div className="grid gap-4 pt-5">
          <section className={cardCls}>
            <h1 className="flex items-center gap-2 text-2xl font-black">
              <Settings size={24} /> إعدادات النظام
              <span className="en text-base text-[var(--dim)]" dir="ltr">System Settings</span>
            </h1>
            <p className="mt-1 font-bold text-[var(--dim)]">
              الإعدادات الظاهرة لك هي نطاق صلاحياتك فقط، وكل تغيير يُفرض
              ويُدقق على الخادم.
            </p>
          </section>
          <OverviewAdmin {...platformProps} />
          {can("settings.update") && <AiServicesAdmin />}
          {can("settings.update") && <WizardAdmin {...platformProps} />}
        </div>
      )}
      <span className="hidden">{token}</span>
    </div>
  );
}

/* ============ BAASHMOHANDIS LAUNCH READINESS DASHBOARD ============ */
const READINESS_BADGE: Record<string, string> = {
  tested_complete: "bg-[var(--good-soft)] text-[var(--good)]",
  ready: "bg-[var(--good-soft)] text-[var(--good)]",
  complete_needs_test: "bg-[var(--sky-soft)]",
  in_development: "bg-[var(--amber-soft)]",
  content_incomplete: "bg-[var(--amber-soft)]",
  external_setup: "bg-[#fee2e2] text-[#991b1b]",
  broken: "bg-[#fee2e2] text-[#991b1b]",
};
function ReadinessSection({ token, can }: { token?: string; can: (p: string) => boolean }) {
  const qc = useQueryClient();
  const runMut = useMutation({
    mutationFn: () => api.adminRunLaunchVerification({ token }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["admin-launch-readiness"] }); },
  });
  const q = useQuery({
    queryKey: ["admin-launch-readiness", token ?? ""],
    queryFn: () => api.adminLaunchReadiness({ token }),
  });
  if (q.isPending) return <p className="py-10 text-center font-bold text-[var(--dim)]">جارٍ تدقيق الأنظمة والمحتوى وقاعدة البيانات…</p>;
  if (!q.data) return <div className="pt-5"><ErrorNote error={q.error} /></div>;
  const d = q.data;
  return (
    <div className="grid gap-4 pt-5">
      <div>
        <h1 className="text-3xl font-black">جاهزية الإطلاق</h1>
        <p className="en mt-0.5 font-black tracking-wide text-[var(--chalk)]" dir="ltr">
          BAASHMOHANDIS LAUNCH READINESS DASHBOARD
        </p>
        <p className="mt-1 font-bold text-[var(--dim)]">
          حالة كل نظام محسوبة من المحتوى الفعلي وقاعدة البيانات وقت فتح اللوحة
          ({new Date(d.generatedAt).toLocaleString("ar-SD")}) — لا لوحة خضراء شكلية.
        </p>
      </div>
      <section className="rounded-[24px] border-2 border-[var(--chalk)] bg-[var(--amber-soft)] p-5" aria-label="الحالة العامة">
        <p className="text-2xl font-black">{d.overall.statusAr}</p>
        <p className="mt-2 font-bold leading-relaxed">{d.overall.summaryAr}</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" disabled={!can("security.view") || runMut.isPending}
            onClick={() => runMut.mutate()} className={btnPrimary}>
            {runMut.isPending ? "جارٍ تشغيل فحوص الإطلاق…" : "تشغيل فحوص الإطلاق الداخلية وتوثيقها"}
          </button>
          <p className="font-bold text-[var(--dim)]">
            {d.lastVerification
              ? `آخر فحص موثق: ${d.lastVerification.summary} · ${new Date(d.lastVerification.createdAt).toLocaleString("ar-SD")} · بواسطة ${d.lastVerification.actor}`
              : "لا فحص إطلاق موثق بعد — شغّله الآن لحفظ أول نتيجة."}
          </p>
        </div>
        {runMut.isSuccess && (
          <p className={successCls} role="status">
            اكتمل الفحص وحُفظ موثقًا: {runMut.data.summary} ({runMut.data.passed}/{runMut.data.total}).
          </p>
        )}
        <ErrorNote error={runMut.error} />
      </section>

      <section aria-label="حالة الأنظمة">
        <h2 className="mb-3 text-xl font-black">تقارير الأنظمة</h2>
        <div className="grid gap-3.5 lg:grid-cols-2">
          {d.systems.map((sys) => (
            <article key={sys.id} className={cardCls}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-black">{sys.titleAr}</h3>
                  <p className="en text-sm font-bold text-[var(--dim)]" dir="ltr">{sys.titleEn}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-sm font-black ${READINESS_BADGE[sys.status] ?? "bg-[var(--bg)]"}`}>
                  {sys.statusAr}
                </span>
              </div>
              <ul className="mt-3 grid gap-1.5 font-bold leading-relaxed text-[var(--dim)]">
                {sys.evidence.map((e) => <li key={e}>✓ {e}</li>)}
              </ul>
              {sys.blockers.length > 0 && (
                <>
                  <p className="mt-3 font-black text-[var(--coral)]">موانع الإطلاق</p>
                  <ul className="mt-1 grid gap-1.5 font-bold leading-relaxed">
                    {sys.blockers.map((b) => <li key={b}>• {b}</li>)}
                  </ul>
                </>
              )}
              {sys.nextSteps.length > 0 && (
                <>
                  <p className="mt-3 font-black">الخطوات التالية</p>
                  <ul className="mt-1 grid gap-1.5 font-bold leading-relaxed text-[var(--dim)]">
                    {sys.nextSteps.map((n) => <li key={n}>← {n}</li>)}
                  </ul>
                </>
              )}
            </article>
          ))}
        </div>
      </section>

      <section className={cardCls} aria-label="تغطية منهج الأساسيات">
        <h2 className="text-xl font-black">تغطية Basic English Academy بالمهارات</h2>
        <p className="mt-1 font-bold text-[var(--dim)]">
          عدد الدروس لكل مهارة في كل مستوى بما فيه Pre-A1 المستقل المشمول مع A1.
          صفر يعني فجوة منهجية يجب سدّها.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {d.basicCoverage.map((c) => (
            <article key={c.level} className="rounded-2xl bg-[var(--bg)] p-4">
              <p className="font-black"><span className="en" dir="ltr">{c.level}</span> · {c.lessons} درسًا · {c.units} وحدات</p>
              <ul className="mt-2 grid gap-1 font-bold text-[var(--dim)]">
                {c.skills.map((sk) => (
                  <li key={sk.skill} className={sk.count === 0 ? "font-black text-[var(--coral)]" : undefined}>
                    {sk.skillAr}: {sk.count}
                  </li>
                ))}
              </ul>
              {c.missingSkills.length > 0 && (
                <p className="mt-2 font-black text-[var(--coral)]">ناقص: {c.missingSkills.join("، ")}</p>
              )}
            </article>
          ))}
        </div>
      </section>

      <section className="grid gap-3.5 sm:grid-cols-2" aria-label="تساهيل والعميقة">
        <article className={cardCls}>
          <h2 className="text-xl font-black">Tasahil Scientific Academy</h2>
          <ul className="mt-2 grid gap-1.5 font-bold leading-relaxed text-[var(--dim)]">
            <li>{d.tasahil.categories} تصنيفات · {d.tasahil.faculties} كلية · {d.tasahil.departments} قسمًا</li>
            <li>{d.tasahil.specs} تخصصًا · {d.tasahil.subfields} فرعًا دقيقًا</li>
            <li>{d.tasahil.publishedLessons} درسًا تأسيسيًا منشورًا · {d.tasahil.inPrepLessons} موضوعًا متقدمًا قيد الإعداد</li>
            <li>{d.tasahil.richTerms} بطاقة مصطلح كاملة مراجعة يدويًا · {d.tasahil.libraryTerms} مصطلحًا مهنيًا</li>
            <li>نموذج عمق أول: 12 درسًا مؤلفًا في الهندسة الطبية الحيوية</li>
            <li className="font-black text-[var(--coral)]">بقية التخصصات: محتوى جزئي حتى تُكتب مقرراتها العميقة وتُراجع</li>
          </ul>
        </article>
        <article className={cardCls}>
          <h2 className="text-xl font-black">Deep English Academy</h2>
          <ul className="mt-2 grid gap-1.5 font-bold leading-relaxed text-[var(--dim)]">
            <li>{d.deep.areas} مجالًا · {d.deep.stages} مراحل · {d.deep.lessons} درسًا</li>
            <li>6 أجزاء مميزة لكل مجال: فهم ومختبر ومشروع وعيادة أخطاء ومحاكاة ومشروع ختامي</li>
            <li>مشاريع الطلاب بمراجعة بشرية في الإدارة الأكاديمية، وخصم الطالب السابق بسجل دراسة فعلي</li>
          </ul>
        </article>
      </section>

      <section className={cardCls} aria-label="فحوص السلامة">
        <h2 className="text-xl font-black">فحوص سلامة منفذة الآن على البيانات</h2>
        <ul className="mt-3 grid gap-2">
          {d.checks.map((c) => (
            <li key={c.nameAr} className="flex flex-wrap items-center gap-2 rounded-2xl bg-[var(--bg)] p-3.5 font-bold">
              <span aria-hidden>{c.passed ? "✅" : "⚠️"}</span>
              <span className="font-black">{c.nameAr}</span>
              <span className="text-[var(--dim)]">— {c.detailAr}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
