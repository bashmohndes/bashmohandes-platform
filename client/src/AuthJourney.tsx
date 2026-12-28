import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight, BookOpen, Check, ChevronLeft, CreditCard, Eye, EyeOff, FlaskConical, Gift, GraduationCap,
  Lock, MailCheck, MessageCircle, PartyPopper, RefreshCw, ShieldCheck, Sparkles, Wallet, X,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields";
import type { Actions } from "../../server/src/actions";
import { LEVELS, UNIT_TITLES, toPurchasable, type LevelId } from "./curriculum";
import {
  ErrorNote, btnGhost, btnPrimary, cardCls, cleanAmountInput, inputCls, labelCls,
  parseAmount, successCls, warnCls,
} from "./ui";
import {
  WhatsAppChannelLink, coursePrice, fmtMoney, journeyStatusAr, levelName,
  deviceLabel, type PlatformProps
} from "./shared";
import { BankPicker } from "./Banks";
const FIELDS = actionFields<typeof Actions>();

type Quote = ApiResponse<typeof api, "quoteJourney">;

/* رحلة الطالب الجديد: بياناته ورقمه وبريده عند التسجيل ← صفحة رمز التأكيد
   مباشرة برة المنصة ← بعد إدخال الرمز وتوثيق الحساب ينتقل فورًا لاختيار
   الكورس ثم مراجعة الطلب والدفع. البيانات الأكاديمية الإضافية اختيارية. */
const STEP_LABELS = ["إنشاء الحساب", "تأكيد البريد", "اختيار الكورس", "مراجعة الطلب", "الدفع", "تفعيل الاشتراك"];
const stepIndex = (step: string) =>
  step === "verify_email" ? 1
  : step === "profile" || step === "choose_course" ? 2
  : step === "review" ? 3
  : step === "payment" || step === "under_review" ? 4
  : step === "success" || step === "complete" ? 5 : 0;

export function JourneyProgress({ step }: { step: string }) {
  const current = stepIndex(step);
  return (
    <ol className="grid grid-cols-3 gap-1.5 sm:grid-cols-6" aria-label="تقدم رحلة التسجيل">
      {STEP_LABELS.map((label, i) => (
        <li key={label} aria-current={i === current ? "step" : undefined}
          className={`rounded-2xl border-2 px-2 py-2 text-center text-xs font-black leading-snug sm:text-sm ${
            i < current
              ? "border-[var(--good)] bg-[var(--good-soft)]"
              : i === current
                ? "border-[var(--board)] bg-[var(--board)] text-white"
                : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}>
          <span className="mb-0.5 flex items-center justify-center">
            {i < current ? <Check size={15} strokeWidth={3.5} /> : <span>{i + 1}</span>}
          </span>
          {label}
        </li>
      ))}
    </ol>
  );
}

function BrandHeader({ subtitle }: { subtitle: string }) {
  return (
    <div className="text-center">
      <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-[22px] bg-[var(--board)] text-[var(--chalk)] shadow-[0_5px_0_rgba(0,0,0,.28)]">
        <GraduationCap size={36} />
      </span>
      <p className="en mt-3 text-sm font-black tracking-[.14em] text-[var(--good)]" dir="ltr">
        BAASHMOHANDIS EDUCATIONAL PLATFORM
      </p>
      <h1 className="mt-1 text-2xl font-black sm:text-3xl">منصة باشمهندس التعليمية</h1>
      <p className="mx-auto mt-1 max-w-md leading-relaxed text-[var(--dim)]">{subtitle}</p>
    </div>
  );
}

function PasswordInput(props: {
  label: string; value: string; onChange: (v: string) => void;
  autoComplete?: string; fieldProps?: Record<string, unknown>;
}) {
  const [show, setShow] = useState(false);
  return (
    <label>
      <span className={labelCls}>{props.label}</span>
      <span className="relative block">
        <input {...(props.fieldProps ?? {})} required aria-label={props.label} type={show ? "text" : "password"}
          autoComplete={props.autoComplete} value={props.value}
          onChange={(e) => props.onChange(e.target.value)} className={`${inputCls} pe-14`} dir="ltr" />
        <button type="button" aria-label={show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
          aria-pressed={show} onClick={() => setShow(!show)}
          className="absolute end-1.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-[var(--dim)] transition active:scale-95">
          {show ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      </span>
    </label>
  );
}

const emailOk = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
const phoneOk = (phone: string) => {
  const digits = phone.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "");
  return digits.length >= 9 && digits.length <= 15;
};
const maskEmail = (email: string) => {
  const [local = "", domain = ""] = email.split("@");
  return `${local.slice(0, 2)}${"*".repeat(Math.max(2, Math.min(6, local.length - 2)))}@${domain}`;
};

/* ================= الدخول وإنشاء الحساب واستعادة كلمة المرور ================= */
export function AuthPage(props: PlatformProps & {
  initialMode?: "login" | "register";
  /* رجوع للواجهة الخارجية (مرحبًا بك) — النموذج نفسه برة المنصة */
  onBack?: () => void;
}) {
  const { platform } = props;
  const qc = useQueryClient();
  const [mode, setMode] = useState<"login" | "register" | "forgot">(props.initialMode ?? "login");
  const [forgotStep, setForgotStep] = useState<"email" | "code" | "password">("email");
  const [rememberMe, setRememberMe] = useState(true);
  const [termsOpen, setTermsOpen] = useState(false);
  const [formError, setFormError] = useState("");
  const [incomingRef] = useState(() => {
    try { return localStorage.getItem("bashmohandes-ref") ?? ""; } catch { return ""; }
  });
  const [form, setForm] = useState({
    name: "",
    // بعد تسجيل الخروج مع حفظ البيانات يرجع البريد جاهزًا فيدخل الطالب طوالي
    email: (() => { try { return localStorage.getItem("bashmohandes-last-email") ?? ""; } catch { return ""; } })(),
    phone: "", password: "", confirmPassword: "",
    ageGroup: "adult", country: "السودان", track: "adults", level: "A1",
    requestedRole: "student", guardianConsent: false, termsAccepted: false,
    emailOptIn: true, smsOptIn: false, whatsappOptIn: false, marketingOptIn: false,
    referralCode: incomingRef,
  });
  const [reset, setReset] = useState({ code: "", newPassword: "", confirmPassword: "" });
  const [mfa, setMfa] = useState<{ maskedEmail: string; noteAr: string } | null>(null);
  const [mfaCode, setMfaCode] = useState("");

  const checkQ = useQuery({
    queryKey: ["check-registration", form.email.trim().toLowerCase()],
    queryFn: () => api.checkRegistration({ email: form.email, phone: form.phone }),
    enabled: mode === "register" && emailOk(form.email),
    staleTime: 30000, retry: false,
  });

  const authMut = useMutation({
    mutationFn: async () => mode === "register"
      ? api.register({
          name: form.name, email: form.email, phone: form.phone, password: form.password,
          confirmPassword: form.confirmPassword, termsAccepted: form.termsAccepted,
          ageGroup: form.ageGroup as "child" | "teen" | "adult", country: form.country,
          track: form.track as "kids" | "adults" | "medical" | "terminology" | "tasahil" | "deep",
          referralCode: form.referralCode.trim().toUpperCase(),
          referralSource: incomingRef && form.referralCode.trim().toUpperCase() === incomingRef
            ? "link" as const : "manual" as const,
          level: toPurchasable(form.level as LevelId), requestedRole: form.requestedRole as "student" | "teacher",
          guardianConsent: form.guardianConsent,
          emailOptIn: form.emailOptIn, smsOptIn: form.smsOptIn,
          whatsappOptIn: form.whatsappOptIn, marketingOptIn: form.marketingOptIn,
          deviceLabel: deviceLabel(),
        })
      : api.login({
          email: form.email, password: form.password, rememberMe,
          deviceLabel: deviceLabel(),
        }),
    onSuccess: (r) => {
      if (r.mfaRequired) {
        // كلمة المرور صحيحة والمصادقة متعددة العوامل مفعّلة: رمز بريد أولًا
        setMfa({ maskedEmail: r.maskedEmail, noteAr: r.noteAr });
        setMfaCode("");
        return;
      }
      setMfa(null);
      try { localStorage.setItem("bashmohandes-last-email", form.email.trim().toLowerCase()); } catch { /* تخزين محلي اختياري */ }
      props.setToken(r.token, mode === "login" ? rememberMe : true);
      void qc.invalidateQueries();
      // رحلة غير مكتملة تُستأنف من خطوتها؛ المكتملة/الحساب القديم إلى الرئيسية
      const journey = r.platform.journey;
      if (journey && journey.step !== "complete" && journey.step !== "success") {
        props.go("account");
      } else {
        props.go("home");
      }
    },
  });
  const mfaMut = useMutation({
    mutationFn: () => api.verifyLoginMfa({
      email: form.email, code: mfaCode, rememberMe, deviceLabel: deviceLabel(),
    }),
    onSuccess: (r) => {
      setMfa(null);
      setMfaCode("");
      props.setToken(r.token, rememberMe);
      void qc.invalidateQueries();
      const journey = r.platform.journey;
      if (journey && journey.step !== "complete" && journey.step !== "success") {
        props.go("account");
      } else {
        props.go("home");
      }
    },
  });
  const resetRequestMut = useMutation({
    mutationFn: () => api.requestPasswordReset({ email: form.email }),
    onSuccess: () => setForgotStep("code"),
  });
  const resetVerifyMut = useMutation({
    mutationFn: () => api.verifyPasswordResetOtp({ email: form.email, code: reset.code }),
    onSuccess: () => setForgotStep("password"),
  });
  const resetMut = useMutation({
    mutationFn: () => api.resetPassword({
      email: form.email, token: reset.code,
      newPassword: reset.newPassword, confirmPassword: reset.confirmPassword,
    }),
    onSuccess: () => { setMode("login"); setForgotStep("email"); setForm({ ...form, password: "" }); },
  });

  const passwordChecks: [boolean, string][] = [
    [form.password.length >= 8, "8 أحرف على الأقل"],
    [/[A-Za-z]/.test(form.password), "حرف واحد على الأقل"],
    [/\d/.test(form.password), "رقم واحد على الأقل"],
  ];
  const submitAuth = () => {
    setFormError("");
    if (!emailOk(form.email)) { setFormError("اكتب بريدًا إلكترونيًا صحيح الصيغة."); return; }
    if (mode === "register") {
      if (form.name.trim().length < 2) { setFormError("اكتب الاسم الكامل."); return; }
      if (form.requestedRole === "student" && !phoneOk(form.phone)) {
        setFormError("اكتب رقم الواتساب صحيحًا (9 أرقام على الأقل، بصيغة محلية أو دولية)."); return;
      }
      if (passwordChecks.some(([ok]) => !ok)) {
        setFormError("كلمة المرور لا تستوفي المتطلبات الموضحة أسفل الحقل."); return;
      }
      if (form.password !== form.confirmPassword) {
        setFormError("كلمتا المرور غير متطابقتين."); return;
      }
      if (checkQ.data && checkQ.data.emailAvailable === false) {
        setFormError(checkQ.data.noteAr); return;
      }
      if (!form.termsAccepted) {
        setFormError("وافق على شروط الاستخدام وسياسة الخصوصية للمتابعة."); return;
      }
      if ((form.ageGroup === "child" || form.track === "kids") && !form.guardianConsent) {
        setFormError("حسابات الأطفال تحتاج موافقة ولي الأمر."); return;
      }
    }
    authMut.mutate();
  };

  return (
    <div className="mx-auto max-w-xl pt-6">
      {props.onBack && (
        <button type="button" onClick={props.onBack}
          className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-2 font-black transition active:scale-95">
          <ArrowRight size={18} /> رجوع إلى الواجهة الخارجية
        </button>
      )}
      <BrandHeader subtitle={mode === "login"
        ? "مرحبًا بعودتك! سجّل دخولك لتكمل رحلتك التعليمية من حيث توقفت."
        : mode === "register"
          ? "اكتب بياناتك ورقم الواتساب وبريدك الإلكتروني، وبعدها مباشرة حتظهر ليك صفحة إدخال الرمز الذي أُرسل إلى بريدك لتوثيق حسابك، ثم تنتقل لاختيار الكورس والدفع."
          : "استعد كلمة مرورك برمز تحقق من 6 أرقام."} />
      {mode === "register" && <div className="mt-4"><JourneyProgress step="register" /></div>}

      {mfa ? (
        <div className={`${cardCls} mt-5 grid gap-4`}>
          <h2 className="flex items-center gap-2 text-xl font-black">
            <ShieldCheck size={22} className="text-[var(--good)]" /> تأكيد تسجيل الدخول
          </h2>
          <p className="leading-relaxed text-[var(--dim)]">{mfa.noteAr}</p>
          <p className="leading-relaxed text-[var(--dim)]">
            المصادقة متعددة العوامل مفعّلة لحسابك. أدخل رمز التأكيد المرسل إلى{" "}
            <b className="en" dir="ltr">{mfa.maskedEmail}</b> (6 أرقام، صالح 5 دقائق، لمرة واحدة).
            لا تشارك الرمز مع أي شخص.
          </p>
          <OtpBoxes value={mfaCode} onChange={setMfaCode} />
          {formError && <p className={warnCls} role="alert">{formError}</p>}
          <button type="button" disabled={mfaMut.isPending}
            onClick={() => {
              if (mfaCode.length !== 6) {
                setFormError("أدخل رمز التأكيد المكوّن من 6 أرقام.");
                return;
              }
              setFormError("");
              mfaMut.mutate();
            }} className={btnPrimary}>
            {mfaMut.isPending ? "جارٍ التأكيد…" : "تأكيد وإتمام الدخول"}
          </button>
          <button type="button" disabled={authMut.isPending}
            onClick={() => authMut.mutate()} className={btnGhost}>
            <RefreshCw size={17} /> إعادة إرسال الرمز
          </button>
          <button type="button" onClick={() => { setMfa(null); setMfaCode(""); }}
            className="font-black text-[var(--good)] underline">
            رجوع لتسجيل الدخول
          </button>
          <ErrorNote error={mfaMut.error ?? authMut.error} />
        </div>
      ) : mode !== "forgot" ? (
        <>
          <div className="mt-5 grid grid-cols-2 gap-2" role="group" aria-label="تسجيل الدخول أو إنشاء حساب">
            {([["login", "تسجيل الدخول"], ["register", "إنشاء حساب جديد"]] as const).map(([m, label]) => (
              <button key={m} type="button" aria-pressed={mode === m}
                onClick={() => { setMode(m); setFormError(""); }}
                className={`min-h-12 rounded-full py-2.5 font-black transition active:scale-95 ${
                  mode === m ? "bg-[var(--board)] text-white shadow-[0_3px_0_rgba(0,0,0,.28)]"
                    : "border-2 border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}>
                {label}
              </button>
            ))}
          </div>
          <form className={`${cardCls} mt-4 grid gap-4`} noValidate
            onSubmit={(e) => { e.preventDefault(); submitAuth(); }}>
            {mode === "register" && (
              <label><span className={labelCls}>الاسم الكامل</span>
                <input {...FIELDS.register.name} required autoComplete="name" value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} /></label>
            )}
            <label><span className={labelCls}>البريد الإلكتروني</span>
              <input {...FIELDS.register.email} required type="email" autoComplete="email"
                value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={inputCls} dir="ltr" placeholder="name@example.com" />
              {form.email && !emailOk(form.email) && (
                <span className="mt-1 block text-sm font-bold text-[var(--coral)]">صيغة البريد غير صحيحة.</span>
              )}
              {mode === "register" && emailOk(form.email) && checkQ.data && (
                <span className={`mt-1 block text-sm font-bold ${checkQ.data.emailAvailable ? "text-[var(--good)]" : "text-[var(--coral)]"}`}>
                  {checkQ.data.noteAr}
                </span>
              )}
            </label>
            {mode === "register" && (
              <div className="rounded-2xl border-2 border-[var(--good)] bg-[var(--good-soft)] p-3.5">
                <label><span className={`${labelCls} flex items-center gap-2`}>
                    <MessageCircle size={18} className="text-[var(--good)]" /> رقم الواتساب
                  </span>
                  <input {...FIELDS.register.phone} required={form.requestedRole === "student"}
                    inputMode="tel" autoComplete="tel" placeholder="01xxxxxxxx أو +249xxxxxxxxx"
                    aria-label="رقم الواتساب"
                    value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className={inputCls} dir="ltr" />
                  {form.phone && !phoneOk(form.phone) && (
                    <span className="mt-1 block text-sm font-bold text-[var(--coral)]">رقم الواتساب غير صحيح الصيغة.</span>
                  )}
                </label>
                <p className="mt-2 text-sm font-bold leading-relaxed text-[var(--dim)]">
                  رقمك للتواصل معك عند الحاجة بخصوص حسابك واشتراكك.
                  إشعارات المنصة تصلك داخل حسابك وبالبريد الإلكتروني،
                  وإعلاناتها العامة في قناة باشمهندس على واتساب.
                </p>
              </div>
            )}
            <PasswordInput label="كلمة المرور" value={form.password}
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              fieldProps={{ ...FIELDS.register.password }}
              onChange={(v) => setForm({ ...form, password: v })} />
            {mode === "register" && (
              <>
                <ul className="grid gap-1 text-sm font-bold" aria-label="متطلبات كلمة المرور">
                  {passwordChecks.map(([ok, label]) => (
                    <li key={label} className={`flex items-center gap-2 ${ok ? "text-[var(--good)]" : "text-[var(--dim)]"}`}>
                      <Check size={15} strokeWidth={3.5} className={ok ? "" : "opacity-30"} /> {label}
                    </li>
                  ))}
                </ul>
                <PasswordInput label="تأكيد كلمة المرور" value={form.confirmPassword}
                  autoComplete="new-password"
                  fieldProps={{ ...FIELDS.register.confirmPassword }}
                  onChange={(v) => setForm({ ...form, confirmPassword: v })} />
                {form.confirmPassword && form.password !== form.confirmPassword && (
                  <p className="text-sm font-bold text-[var(--coral)]">كلمتا المرور غير متطابقتين.</p>
                )}
                <details className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
                  <summary className="cursor-pointer font-black">خيارات إضافية (مسار، كود إحالة، نوع حساب)</summary>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <label><span className={labelCls}>الفئة العمرية</span>
                      <select value={form.ageGroup} aria-label="الفئة العمرية" className={inputCls}
                        onChange={(e) => {
                          const ageGroup = e.target.value;
                          setForm(ageGroup === "child"
                            ? { ...form, ageGroup, track: "kids", level: "KIDS" }
                            : { ...form, ageGroup, track: form.track === "kids" ? "adults" : form.track,
                                level: form.level === "KIDS" ? "A1" : form.level });
                        }}>
                        <option value="child">طفل (أقل من 13)</option>
                        <option value="teen">يافع (13–17)</option>
                        <option value="adult">بالغ (18+)</option>
                      </select></label>
                    <label><span className={labelCls}>الدولة</span>
                      <input {...FIELDS.register.country} value={form.country}
                        onChange={(e) => setForm({ ...form, country: e.target.value })} className={inputCls} /></label>
                    <label><span className={labelCls}>المسار التعليمي</span>
                      <select value={form.track} aria-label="المسار التعليمي" className={inputCls}
                        onChange={(e) => {
                          const track = e.target.value;
                          setForm({ ...form, track,
                            level: track === "kids" ? "KIDS" : track === "medical" ? "MED"
                              : track === "tasahil" ? "TASAHIL" : track === "deep" ? "DEEP"
                              : form.level === "KIDS" || form.level === "MED" || form.level === "TASAHIL" || form.level === "DEEP" ? "A1" : form.level });
                        }}>
                        <option value="adults">الكبار A1–C2</option>
                        <option value="kids">الأطفال</option>
                        <option value="medical">الإنجليزي الطبي</option>
                        <option value="terminology">المصطلحات المهنية</option>
                        <option value="tasahil">أكاديمية تساهيل العلمي</option>
                        <option value="deep">أكاديمية الإنجليزية العميقة</option>
                      </select></label>
                    <label><span className={labelCls}>المستوى المطلوب</span>
                      <select value={form.level} aria-label="المستوى المطلوب" className={inputCls}
                        onChange={(e) => setForm({ ...form, level: e.target.value })}>
                        {LEVELS.map((l) => <option key={l.id} value={l.id}>{levelName(l.id)}</option>)}
                      </select></label>
                    <label className="col-span-2"><span className={labelCls}>نوع الحساب</span>
                      <select value={form.requestedRole} aria-label="نوع الحساب" className={inputCls}
                        onChange={(e) => setForm({ ...form, requestedRole: e.target.value })}>
                        <option value="student">طالب</option>
                        <option value="teacher">معلم (بانتظار اعتماد الإدارة)</option>
                      </select></label>
                    <label className="col-span-2"><span className={labelCls}>كود إحالة صديق دعاك (اختياري)</span>
                      <input {...FIELDS.register.referralCode} value={form.referralCode}
                        onChange={(e) => setForm({ ...form, referralCode: e.target.value.toUpperCase() })}
                        placeholder="REF-XXXXXX" className={`${inputCls} en`} dir="ltr" /></label>
                  </div>
                  {(form.ageGroup === "child" || form.track === "kids") && (
                    <label className="mt-3 flex cursor-pointer items-start gap-2.5 font-bold">
                      <input type="checkbox" checked={form.guardianConsent}
                        onChange={(e) => setForm({ ...form, guardianConsent: e.target.checked })}
                        className="mt-1 h-6 w-6 shrink-0 accent-[#15803d]" />
                      أنا ولي أمر الطفل وأوافق على إنشاء حسابه ومتابعة تقدمه في المنصة.
                    </label>
                  )}
                </details>
                <label className="flex cursor-pointer items-start gap-2.5 font-bold leading-relaxed">
                  <input type="checkbox" checked={form.termsAccepted}
                    onChange={(e) => setForm({ ...form, termsAccepted: e.target.checked })}
                    className="mt-1 h-6 w-6 shrink-0 accent-[#15803d]" />
                  <span>أوافق على{" "}
                    <button type="button" onClick={(e) => { e.preventDefault(); setTermsOpen(true); }}
                      className="font-black text-[var(--good)] underline">شروط الاستخدام وسياسة الخصوصية</button>
                  </span>
                </label>
              </>
            )}
            {mode === "login" && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex cursor-pointer items-center gap-2.5 font-bold">
                  <input type="checkbox" aria-label="تذكرني" checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-6 w-6 accent-[#15803d]" />
                  تذكرني
                </label>
                <button type="button" onClick={() => { setMode("forgot"); setForgotStep("email"); }}
                  className="font-black text-[var(--good)] underline">
                  نسيت كلمة المرور؟
                </button>
              </div>
            )}
            <p className="rounded-2xl bg-[var(--amber-soft)] p-3.5 text-sm font-bold leading-relaxed">
              كلمة المرور هنا خاصة بحسابك في منصة باشمهندس التعليمية فقط.
              لا نطلب أبدًا كلمة مرور بنكك أو محفظتك ولا رمز تحقق بنكي ولا
              بيانات دخول أي خدمة أخرى، ولا تشارك كلمة مرورك أو رمز تأكيد
              بريدك مع أي شخص.
            </p>
            {formError && <p className={warnCls} role="alert">{formError}</p>}
            <button type="submit" disabled={authMut.isPending} className={btnPrimary}>
              {authMut.isPending ? "جارٍ التنفيذ…"
                : mode === "register" ? "إنشاء الحساب وإرسال رمز التأكيد لبريدي" : "تسجيل الدخول"}
            </button>
            <ErrorNote error={authMut.error} />
            <p className="text-center font-bold text-[var(--dim)]">
              {mode === "login" ? "ليس لديك حساب؟ " : "لديك حساب بالفعل؟ "}
              <button type="button" onClick={() => setMode(mode === "login" ? "register" : "login")}
                className="font-black text-[var(--good)] underline">
                {mode === "login" ? "إنشاء حساب جديد" : "تسجيل الدخول"}
              </button>
            </p>
          </form>
        </>
      ) : (
        <div className={`${cardCls} mt-5 grid gap-4`}>
          <h2 className="text-xl font-black">استعادة كلمة المرور</h2>
          {forgotStep === "email" && (
            <>
              <label><span className={labelCls}>البريد الإلكتروني المسجل</span>
                <input {...FIELDS.requestPasswordReset.email} type="email" value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className={inputCls} dir="ltr" placeholder="name@example.com" /></label>
              <button type="button" disabled={resetRequestMut.isPending || !emailOk(form.email)}
                onClick={() => resetRequestMut.mutate()} className={btnPrimary}>
                {resetRequestMut.isPending ? "جارٍ إنشاء الرمز…" : "إرسال رمز التحقق"}
              </button>
              <ErrorNote error={resetRequestMut.error} />
            </>
          )}
          {forgotStep === "code" && (
            <>
              {resetRequestMut.data && <p className={successCls} role="status">{resetRequestMut.data.noteAr}</p>}
              <p className="leading-relaxed text-[var(--dim)]">
                أدخل رمز التحقق الخاص ببريدك <b className="en" dir="ltr">{maskEmail(form.email)}</b> (6 أرقام، صالح 5 دقائق).
              </p>
              <OtpBoxes value={reset.code} onChange={(code) => setReset({ ...reset, code })} />
              <button type="button" disabled={resetVerifyMut.isPending || reset.code.length !== 6}
                onClick={() => resetVerifyMut.mutate()} className={btnPrimary}>
                {resetVerifyMut.isPending ? "جارٍ التحقق…" : "تأكيد الرمز"}
              </button>
              <button type="button" disabled={resetRequestMut.isPending}
                onClick={() => resetRequestMut.mutate()} className={btnGhost}>
                <RefreshCw size={17} /> إعادة إرسال الرمز
              </button>
              <ErrorNote error={resetVerifyMut.error ?? resetRequestMut.error} />
            </>
          )}
          {forgotStep === "password" && (
            <>
              <p className={successCls} role="status">الرمز صحيح. عيّن كلمة مرور جديدة (8 أحرف على الأقل، حرف ورقم).</p>
              <PasswordInput label="كلمة المرور الجديدة" value={reset.newPassword} autoComplete="new-password"
                fieldProps={{ ...FIELDS.resetPassword.newPassword }}
                onChange={(v) => setReset({ ...reset, newPassword: v })} />
              <PasswordInput label="تأكيد كلمة المرور الجديدة" value={reset.confirmPassword} autoComplete="new-password"
                fieldProps={{ ...FIELDS.resetPassword.confirmPassword }}
                onChange={(v) => setReset({ ...reset, confirmPassword: v })} />
              {reset.confirmPassword && reset.newPassword !== reset.confirmPassword && (
                <p className="text-sm font-bold text-[var(--coral)]">كلمتا المرور غير متطابقتين.</p>
              )}
              <button type="button" disabled={resetMut.isPending}
                onClick={() => resetMut.mutate()} className={btnPrimary}>
                {resetMut.isPending ? "جارٍ الحفظ…" : "حفظ كلمة المرور الجديدة"}
              </button>
              <ErrorNote error={resetMut.error} />
            </>
          )}
          {resetMut.isSuccess && (
            <p className={successCls} role="status">تم تغيير كلمة المرور بنجاح وأُلغيت الجلسات القديمة. سجّل دخولك بها الآن.</p>
          )}
          <button type="button" onClick={() => setMode("login")}
            className="font-black text-[var(--good)] underline">
            الرجوع إلى تسجيل الدخول
          </button>
        </div>
      )}

      <div className="mt-4 text-center"><WhatsAppChannelLink platform={platform} /></div>

      {termsOpen && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="شروط الاستخدام وسياسة الخصوصية">
          <button type="button" aria-label="إغلاق الشروط" onClick={() => setTermsOpen(false)}
            className="absolute inset-0 h-full w-full bg-black/55" />
          <div className="absolute inset-x-3 top-[max(1rem,env(safe-area-inset-top))] mx-auto max-h-[85vh] max-w-2xl overflow-y-auto rounded-[24px] border-2 border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl sm:inset-x-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-black">شروط الاستخدام وسياسة الخصوصية</h2>
              <button type="button" aria-label="إغلاق" onClick={() => setTermsOpen(false)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-[var(--border)] active:scale-95 transition">
                <X size={20} />
              </button>
            </div>
            <p className="mt-1 text-sm font-bold text-[var(--dim)]">الإصدار {platform.authSettings.termsVersion}</p>
            <h3 className="mt-4 font-black">شروط الاستخدام</h3>
            <p className="mt-1 whitespace-pre-line leading-relaxed">{platform.authSettings.termsText}</p>
            <h3 className="mt-4 font-black">سياسة الخصوصية</h3>
            <p className="mt-1 whitespace-pre-line leading-relaxed">{platform.authSettings.privacyText}</p>
            <button type="button" onClick={() => { setForm({ ...form, termsAccepted: true }); setTermsOpen(false); }}
              className={`${btnPrimary} mt-5 w-full`}>
              أوافق على الشروط والخصوصية
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ست خانات OTP: انتقال تلقائي، لصق كامل، أرقام عربية مقبولة */
export function OtpBoxes(props: { value: string; onChange: (v: string) => void }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = (props.value + "      ").slice(0, 6).split("");
  const clean = (text: string) =>
    text.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "");
  return (
    <div className="flex justify-center gap-2" dir="ltr" role="group" aria-label="رمز التحقق من 6 أرقام">
      {digits.map((digit, i) => (
        <input key={i} ref={(el) => { refs.current[i] = el; }}
          aria-label={`رقم التحقق ${i + 1}`} inputMode="numeric" autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={1} value={digit.trim()}
          onChange={(e) => {
            const v = clean(e.target.value);
            const next = digits.map((d) => d.trim());
            if (v.length > 1) {
              const pasted = v.slice(0, 6).split("");
              props.onChange(pasted.join(""));
              refs.current[Math.min(5, pasted.length)]?.focus();
              return;
            }
            next[i] = v;
            props.onChange(next.join(""));
            if (v && i < 5) refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !digits[i]?.trim() && i > 0) refs.current[i - 1]?.focus();
          }}
          onPaste={(e) => {
            e.preventDefault();
            const pasted = clean(e.clipboardData.getData("text")).slice(0, 6);
            if (pasted) {
              props.onChange(pasted);
              refs.current[Math.min(5, pasted.length)]?.focus();
            }
          }}
          className="h-14 w-11 rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] text-center text-2xl font-black outline-none focus:border-[var(--good)] sm:w-12" />
      ))}
    </div>
  );
}

function useCountdown(targetIso: string | null | undefined): number {
  const [nowMs, setNowMs] = useState(Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  if (!targetIso) return 0;
  return Math.max(0, Math.ceil((new Date(targetIso).getTime() - nowMs) / 1000));
}
const fmtCountdown = (secs: number) =>
  `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;

/* ================= تأكيد البريد برة المنصة مع التسجيل =================
   فور ما الشخص يكتب بياناتو ورقمو وبريدو ويضغط إنشاء الحساب، تجيهو الصفحة
   دي مباشرة: «أدخل الرمز الذي أُرسل إلى بريدك الإلكتروني». ما في دخول
   للمنصة ولا اختيار كورس ولا دفع قبل إدخال الرمز وتوثيق الحساب؛ وبعد
   التوثيق ينتقل مباشرة لاختيار الكورس والدفع. نفس الصفحة تظهر عند تسجيل
   دخول حساب لسه ما أكّد بريدو، أو فتح المنصة بجلسته. */
export function VerifyEmailStep(props: PlatformProps & { onVerified?: () => void }) {
  const { platform } = props;
  const qc = useQueryClient();
  const journey = platform.journey;
  const me = platform.me!;
  const [otpCode, setOtpCode] = useState("");
  const [manualNote, setManualNote] = useState("");
  const [verified, setVerified] = useState(false);
  const [changeOpen, setChangeOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [changePassword, setChangePassword] = useState("");
  const [changeCode, setChangeCode] = useState("");
  const [changeSent, setChangeSent] = useState(false);
  const [changeError, setChangeError] = useState("");
  const attemptedRef = useRef("");
  const invalidate = () => { void qc.invalidateQueries(); };
  const finishVerified = () => {
    setVerified(true);
    window.setTimeout(() => { invalidate(); props.onVerified?.(); }, 1800);
  };
  const verifyMut = useMutation({
    mutationFn: (code: string) => api.verifyEmailOtp({ token: props.token, code }),
    onSuccess: finishVerified,
  });
  const changeRequestMut = useMutation({
    mutationFn: () => api.requestEmailChange({
      token: props.token, newEmail: newEmail.trim(), password: changePassword,
    }),
    onSuccess: () => { setChangeSent(true); setChangeCode(""); setChangeError(""); },
  });
  const changeConfirmMut = useMutation({
    mutationFn: () => api.confirmEmailChange({ token: props.token, code: changeCode }),
    onSuccess: finishVerified,
  });
  const resendMut = useMutation({
    mutationFn: () => api.resendEmailOtp({ token: props.token }),
    onSuccess: () => { attemptedRef.current = ""; setOtpCode(""); invalidate(); },
  });
  const manualMut = useMutation({
    mutationFn: () => api.requestManualEmailVerification({ token: props.token, note: manualNote }),
    onSuccess: invalidate,
  });
  const otpExpirySecs = useCountdown(journey?.otp?.expiresAt);
  const resendSecs = useCountdown(journey?.otp?.resendAvailableAt);
  const delivery = journey?.otp?.deliveryStatus ?? "";
  const delivered = delivery === "sent" || delivery === "delivered";

  /* إدخال الرقم السادس يؤكد الحساب تلقائيًا دون انتظار ضغطة إضافية */
  useEffect(() => {
    if (otpCode.length !== 6 || verified || verifyMut.isPending) return;
    if (attemptedRef.current === otpCode) return;
    attemptedRef.current = otpCode;
    verifyMut.mutate(otpCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otpCode]);

  if (verified) {
    return (
      <section className={`${cardCls} mt-5 text-center`} role="status">
        <MailCheck size={52} className="mx-auto text-[var(--good)]" />
        <h2 className="mt-3 text-2xl font-black">تم تأكيد بريدك الإلكتروني بنجاح!</h2>
        <p className="mt-2 leading-relaxed text-[var(--dim)]">
          أصبح حسابك جاهزاً للخطوة التالية. جارٍ نقلك تلقائياً…
        </p>
      </section>
    );
  }

  return (
    <section className={`${cardCls} mt-5`}>
      <h2 className="flex items-center gap-2 text-2xl font-black">
        <MailCheck size={26} className="shrink-0 text-[var(--good)]" />
        تأكيد بريدك الإلكتروني
      </h2>
      <p className="en mt-1 text-sm font-bold text-[var(--dim)]" dir="ltr">Verify your email address</p>
      <p className="mt-2 leading-relaxed">
        لحماية حسابك وإكمال التسجيل في باشمهندس التعليمية، أدخل رمز التحقق الذي أرسلناه إلى بريدك الإلكتروني.
      </p>
      {(() => {
        const prior = platform.payments.find((x) =>
          ["approved", "pending", "submitted", "under_review"].includes(x.status));
        if (!prior) return null;
        return (
          <div className="mt-4 rounded-2xl border-2 border-[var(--good)] bg-[var(--good-soft)] p-4 leading-relaxed" role="status">
            <p className="font-black">طلبك السابق محفوظ — لا تدفع مرة أخرى</p>
            <p className="mt-1">
              {prior.status === "approved"
                ? "دفعتك السابقة معتمدة ومحفوظة، وتفعيل اشتراكك مؤجل فقط حتى تأكيد بريدك. فور إدخال الرمز يُفعَّل اشتراكك وتبدأ مدته من يوم التوثيق."
                : "لديك طلب دفع سابق قيد المراجعة محفوظ كما هو. أكّد بريدك أولًا، وبعدها تُستعاد حالة طلبك المالية دون إنشاء دفع جديد ودون فقدان أي مبلغ."}
            </p>
          </div>
        );
      })()}
      <p className="mt-2 leading-relaxed">
        {delivered
          ? <>أرسلنا رمز تأكيد من 6 أرقام إلى بريدك{" "}
              <b className="en" dir="ltr">{maskEmail(me.email)}</b>. أدخله هنا لتوثيق حسابك،
              وبعدها تنتقل مباشرة إلى اختيار الكورس والدفع. راجع مجلد الرسائل
              غير المرغوبة إن لم تجده.</>
          : delivery === "failed"
            ? <>أنشأنا رمز تأكيد لبريدك <b className="en" dir="ltr">{maskEmail(me.email)}</b> لكن
                إرساله بالبريد فشل وسُجل الفشل لدى الإدارة. اضغط «إعادة إرسال الرمز»،
                أو اطلب التوثيق اليدوي من الإدارة أسفله.</>
            : <>أنشأنا رمز تأكيد لبريدك <b className="en" dir="ltr">{maskEmail(me.email)}</b> وسُجل
                في الانتظار، ولم يُرسل بعد لأن مزود البريد غير مربوط. أدخل الرمز إن
                وصلك لتوثيق حسابك، أو اطلب التوثيق اليدوي من الإدارة أسفله.</>}
      </p>
      <p className="mt-2 font-black">
        البريد: <span className="en" dir="ltr">{maskEmail(me.email)}</span>
        <span className="ms-2 rounded-full bg-[var(--amber-soft)] px-3 py-1 text-sm">
          بانتظار تأكيد البريد
        </span>
      </p>
      {!delivered && (
        <div className="mt-4 rounded-2xl border-2 border-[var(--chalk)] bg-[var(--amber-soft)] p-4 leading-relaxed">
          <p className="font-black">حالة إرسال الرمز بصدق</p>
          <p className="mt-1">
            {platform.authSettings.emailProviderNoteAr}
            {" "}رمزك أُنشئ وحُفظ مهشّمًا وسُجل في مركز الإشعارات بحالة
            {" "}<b>{delivery || "queued_not_configured"}</b>، ولم نعتبر الرسالة
            مرسلة قبل نجاح إرسالها فعليًا. إن لم يصلك الرمز، اطلب التوثيق
            اليدوي أسفله وستتحقق الإدارة من هويتك عبر رقم هاتفك المسجل.
          </p>
        </div>
      )}
      <div className="mt-5">
        <OtpBoxes value={otpCode} onChange={setOtpCode} />
      </div>
      <p className="mt-3 text-center font-bold text-[var(--dim)]" aria-live="polite">
        {otpExpirySecs > 0
          ? <>صلاحية الرمز تنتهي بعد <b className="en" dir="ltr">{fmtCountdown(otpExpirySecs)}</b>
              {journey?.otp ? ` · محاولات متبقية ${journey.otp.attemptsLeft}` : ""}</>
          : "انتهت صلاحية الرمز الأخير — اطلب رمزًا جديدًا."}
      </p>
      <button type="button" disabled={verifyMut.isPending || otpCode.length !== 6}
        onClick={() => { attemptedRef.current = otpCode; verifyMut.mutate(otpCode); }}
        className={`${btnPrimary} mt-4 w-full`}>
        {verifyMut.isPending ? "جارٍ تأكيد بريدك…" : "تأكيد البريد الإلكتروني"}
      </button>
      <ErrorNote error={verifyMut.error} />
      <p className="mt-3 text-center text-sm font-bold leading-relaxed text-[var(--dim)]">
        اختيار الكورس والدفع ودخول المنصة يفتحان بعد تأكيد بريدك وتوثيق حسابك.
      </p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <button type="button" disabled={resendMut.isPending || resendSecs > 0}
          onClick={() => resendMut.mutate()} className={btnGhost}>
          <RefreshCw size={17} />
          {resendSecs > 0 ? `إعادة إرسال الرمز بعد ${resendSecs} ثانية` : "إعادة إرسال الرمز"}
        </button>
        <button type="button" onClick={invalidate} className={btnGhost}>
          <RefreshCw size={17} /> تحديث الحالة
        </button>
      </div>
      {resendMut.data && <p className={`${successCls} mt-3`} role="status">{resendMut.data.noteAr}</p>}
      <ErrorNote error={resendMut.error} />
      <div className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
        <h3 className="font-black">أدخلت بريدًا خاطئًا؟</h3>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
          غيّر بريد حسابك هنا: نرسل رمز تحقق إلى البريد الجديد، وإدخاله يوثّق حسابك مباشرة.
        </p>
        {!changeOpen ? (
          <button type="button" onClick={() => setChangeOpen(true)} className={`${btnGhost} mt-3`}>
            تغيير البريد الإلكتروني
          </button>
        ) : !changeSent ? (
          <div className="mt-3 grid gap-3">
            <label><span className={labelCls}>البريد الإلكتروني الجديد</span>
              <input {...FIELDS.requestEmailChange.newEmail} required type="email" autoComplete="email"
                value={newEmail} onChange={(e) => setNewEmail(e.target.value)}
                className={inputCls} dir="ltr" placeholder="name@example.com" /></label>
            <label><span className={labelCls}>كلمة مرور حسابك للتأكيد</span>
              <input {...FIELDS.requestEmailChange.password} required type="password" autoComplete="current-password"
                value={changePassword} onChange={(e) => setChangePassword(e.target.value)}
                className={inputCls} dir="ltr" /></label>
            {changeError && <p className={warnCls} role="alert">{changeError}</p>}
            <button type="button" disabled={changeRequestMut.isPending}
              onClick={() => {
                if (!emailOk(newEmail)) { setChangeError("اكتب بريدًا إلكترونيًا جديدًا صحيح الصيغة."); return; }
                if (!changePassword) { setChangeError("اكتب كلمة مرور حسابك للتأكيد."); return; }
                setChangeError(""); changeRequestMut.mutate();
              }} className={btnPrimary}>
              {changeRequestMut.isPending ? "جارٍ إرسال رمز التحقق…" : "إرسال رمز التحقق إلى بريدي الجديد"}
            </button>
            <ErrorNote error={changeRequestMut.error} />
          </div>
        ) : (
          <div className="mt-3 grid gap-3">
            {changeRequestMut.data && <p className={successCls} role="status">{changeRequestMut.data.noteAr}</p>}
            <p className="font-black">أدخل رمز التحقق المرسل إلى{" "}
              <span className="en" dir="ltr">{maskEmail(newEmail.trim())}</span></p>
            <OtpBoxes value={changeCode} onChange={setChangeCode} />
            <button type="button" disabled={changeConfirmMut.isPending || changeCode.length !== 6}
              onClick={() => changeConfirmMut.mutate()} className={btnPrimary}>
              {changeConfirmMut.isPending ? "جارٍ تأكيد بريدك…" : "تأكيد البريد الإلكتروني الجديد"}
            </button>
            <ErrorNote error={changeConfirmMut.error} />
            <button type="button" onClick={() => { setChangeSent(false); setChangeCode(""); }} className={btnGhost}>
              تغيير البريد الإلكتروني
            </button>
          </div>
        )}
      </div>
      <div className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
        <h3 className="font-black">لم يصلك الرمز؟ اطلب التوثيق اليدوي</h3>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
          يصل طلبك غرفة الإدارة الخاصة فورًا. تتحقق الإدارة من هويتك عبر رقم هاتفك المسجل
          ({me.phone || "غير مسجل"}) ثم توثق بريدك، وتنتقل بعدها مباشرة لاختيار الكورس والدفع.
        </p>
        <label className="mt-3 block"><span className={labelCls}>ملاحظة للإدارة (اختيارية)</span>
          <input {...FIELDS.requestManualEmailVerification.note} value={manualNote}
            onChange={(e) => setManualNote(e.target.value)} className={inputCls}
            placeholder="مثال: رقمي المسجل متاح للاتصال الآن" /></label>
        <button type="button" disabled={manualMut.isPending}
          onClick={() => manualMut.mutate()} className={`${btnGhost} mt-3`}>
          <ShieldCheck size={17} />
          {manualMut.isPending ? "جارٍ الإرسال…"
            : journey?.manualVerificationRequestedAt ? "إعادة إرسال طلب التوثيق اليدوي" : "طلب التوثيق اليدوي من الإدارة"}
        </button>
        {journey?.manualVerificationRequestedAt && (
          <p className="mt-2 font-bold text-[var(--good)]">
            طلبك مسجل لدى الإدارة منذ {journey.manualVerificationRequestedAt.slice(0, 10)}.
            أول ما توثق الإدارة بريدك حتنتقل من الصفحة دي مباشرة لاختيار الكورس والدفع.
          </p>
        )}
        <ErrorNote error={manualMut.error} />
        <div className="mt-3"><WhatsAppChannelLink platform={platform} /></div>
      </div>
    </section>
  );
}

/* صفحة تأكيد البريد المستقلة برة المنصة: بلا قائمة جانبية ولا شريط تنقل ولا
   لوحة حساب — تظهر مباشرة بعد التسجيل، وقبل أي دخول للمنصة. */
/* ================= رحلة التسجيل المحفوظة ================= */
const ACADEMIES = [
  {
    id: "basic", en: "Basic English Academy", ar: "أكاديمية الإنجليزية الأساسية",
    icon: <BookOpen size={28} />, color: "#0b6e3f",
    desc: "إنجليزية عامة من الصفر حتى الاحتراف Pre-A1 وA1–C2، مع الأطفال والإنجليزي الطبي.",
    learn: "الحروف والنطق والمفردات والقواعد والمحادثة والاستماع والقراءة والكتابة.",
    suitable: "المبتدئون والأطفال وكل من يبني أساسه خطوة خطوة.",
    contents: "Pre-A1 تأسيسي مشمول مع A1، و18 درسًا في 3 وحدات لكل مستوى، واجبات إلزامية وامتحان نهائي وشهادة.",
    levels: ["A1", "A2", "B1", "B2", "C1", "C2", "KIDS", "MED"] as LevelId[],
  },
  {
    id: "tasahil", en: "Tasahil Scientific Academy", ar: "أكاديمية تساهيل العلمي",
    icon: <FlaskConical size={28} />, color: "#0a4a30",
    desc: "إنجليزية جامعتك وتخصصك ومهنتك عبر كل الكليات والأقسام والتخصصات.",
    learn: "المصطلحات العلمية وقراءة المراجع وكتابة الأبحاث والإنجليزية المهنية لتخصصك.",
    suitable: "طلاب الجامعات والخريجون والمهنيون في كل التخصصات.",
    contents: "كليات وأقسام وتخصصات بمقررات تأسيسية وتخصصية وبحثية ومهنية.",
    levels: ["TASAHIL"] as LevelId[],
  },
  {
    id: "deep", en: "Deep English Academy", ar: "أكاديمية الإنجليزية العميقة",
    icon: <Sparkles size={28} />, color: "#581c87",
    desc: "غوص عميق في اللغة من المتوسط B1 إلى الاحترافي C2 في 17 مجالًا.",
    learn: "قواعد ومفردات متقدمة وتعبيرات ونطق واستماع وكتابة وبلاغة وترجمة.",
    suitable: "من تجاوز الأساسيات ويريد التعبير بثقة ودقة.",
    contents: "102 درس في 3 مراحل باختبارات فورية ومشاريع عملية مصححة.",
    levels: ["DEEP"] as LevelId[],
  },
];

const LEVEL_EN: Record<string, string> = {
  A1: "Beginner", A2: "Elementary", B1: "Pre-Intermediate",
  B2: "Intermediate", C1: "Upper-Intermediate", C2: "Advanced",
  KIDS: "Kids English", MED: "Medical English",
  TASAHIL: "Tasahil Scientific Academy", DEEP: "Deep English Academy",
};
const LEVEL_LESSONS: Record<string, string> = {
  A1: "Pre-A1 مشمول + 18 درسًا", A2: "18 درسًا", B1: "18 درسًا", B2: "18 درسًا",
  C1: "18 درسًا", C2: "18 درسًا", KIDS: "6 دروس تأسيسية وأنشطة",
  MED: "4 دروس تخصصية ومكتبة مصطلحات",
  TASAHIL: "1,527 درسًا منشورًا عبر الكليات والأقسام والتخصصات",
  DEEP: "102 درس في 17 مجالًا و3 مراحل",
};
const LEVEL_SKILLS: Record<string, string[]> = {
  basic: ["الاستماع", "المحادثة", "القراءة", "الكتابة", "القواعد", "المفردات", "النطق"],
  tasahil: ["المصطلحات العلمية", "قراءة المراجع", "كتابة الأبحاث", "الإنجليزية المهنية"],
  deep: ["قواعد متقدمة", "مفردات وتعبيرات", "نطق واستماع", "كتابة وبلاغة", "ترجمة"],
};

/* بطاقة العرض الترحيبي للطالب المؤهل لأول اشتراك: أسعار حقيقية من
   قاعدة البيانات، ولا تختفي قبل أن يفهمها الطالب ويختار كورسه */
function WelcomeOfferCard(props: PlatformProps & { onStart: () => void }) {
  const { platform } = props;
  const offers = platform.offers;
  if (!offers?.enabled || offers.mine.state !== "eligible") return null;
  const original = offers.fullPriceSdg;
  const discount = original !== null
    ? Math.floor((original * offers.welcomePercent) / 100) : null;
  const payable = original !== null && discount !== null ? original - discount : null;
  return (
    <section aria-label="عرضك الترحيبي" className="mt-5 overflow-hidden rounded-[28px] text-white shadow-lg"
      style={{ background: "linear-gradient(150deg, #052e22 0%, var(--board) 55%, var(--board-2) 100%)" }}>
      <div className="p-6 sm:p-8">
        <p className="flex items-center gap-2 font-black text-[var(--chalk)]">
          <Gift size={20} /> عرض أول اشتراك — مرة واحدة فقط
        </p>
        <h2 className="mt-2 text-3xl font-black">مرحباً بك في باشمهندس! 🎉</h2>
        <p className="mt-3 max-w-2xl text-lg leading-relaxed opacity-95">
          بما أنك تنضم إلينا للمرة الأولى، لديك عرض ترحيبي خاص!
          <br />
          احصل على خصم {offers.welcomePercent}% على اشتراكك الأول، واستمتع بإمكانية الوصول
          إلى جميع أقسام المنصة وميزات التعلم خلال فترة العرض البالغة {offers.welcomeDays} يوماً
          وفق شروط الاشتراك.
          <br />
          ابدأ رحلتك التعليمية الآن واختر الكورس المناسب لك.
        </p>
        <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {([
            ["السعر الأصلي للاشتراك الكامل", fmtMoney(original, "SDG")],
            [`قيمة الخصم (${offers.welcomePercent}%)`, discount !== null ? `− ${fmtMoney(discount, "SDG")}` : "—"],
            ["السعر بعد الخصم", fmtMoney(payable, "SDG")],
            ["مدة العرض", `${offers.welcomeDays} يوماً وصولًا شاملًا`],
          ] as [string, string][]).map(([k, v]) => (
            <div key={k} className="rounded-2xl bg-white/10 p-4">
              <dt className="text-sm font-bold opacity-85">{k}</dt>
              <dd className="mt-1 text-xl font-black">{v}</dd>
            </div>
          ))}
        </dl>
        <ul className="mt-5 grid gap-1.5 font-bold sm:grid-cols-2">
          {[
            "الوصول إلى جميع الأكاديميات الثلاث وكل المستويات",
            "الدروس والواجبات والامتحانات والشهادات",
            "الحروف والأصوات والمصطلحات المهنية",
            "مساعد باشمهندس الذكي ومتابعة التقدم",
          ].map((b) => (
            <li key={b} className="flex items-center gap-2">
              <Check size={17} className="shrink-0 text-[var(--chalk)]" /> {b}
            </li>
          ))}
        </ul>
        <p className="mt-4 font-bold opacity-95">
          {offers.mine.offerExpiresAt
            ? `تاريخ انتهاء صلاحية العرض: ${offers.mine.offerExpiresAt.slice(0, 10)} — ادفع قبل هذا التاريخ لتستفيد من الخصم.`
            : "صلاحية العرض: متاح لاشتراكك الأول دون تاريخ انتهاء محدد من الإدارة، ومرة واحدة فقط لحسابك."}
          {" "}يبدأ عدّ أيام العرض من يوم اعتماد الإدارة للدفع وتفعيل الاشتراك.
        </p>
        <button type="button" onClick={props.onStart}
          className="mt-6 inline-flex min-h-[54px] items-center gap-2 rounded-2xl bg-[var(--chalk)] px-8 py-3 text-lg font-black text-[#241a02] shadow-[0_4px_0_rgba(0,0,0,.3)] transition active:translate-y-[2px] active:shadow-none">
          سجل وادفع الآن <ChevronLeft size={19} />
        </button>
      </div>
    </section>
  );
}

export function JourneyPage(props: PlatformProps & {
  openAccountSection?: (s: string) => void;
  initialLevel?: LevelId; payNonce?: number;
}) {
  const { platform } = props;
  const qc = useQueryClient();
  const journey = platform.journey;
  const step = journey?.step ?? "choose_course";
  const [academy, setAcademy] = useState(journey?.academy || "basic");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [currency, setCurrency] = useState(journey?.currency || "SDG");
  const [methodId, setMethodId] = useState("");
  const [reference, setReference] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [receipt, setReceipt] = useState<{ name: string; base64: string; mime: string } | null>(null);
  const [sent, setSent] = useState(false);
  const [detailLevel, setDetailLevel] = useState<LevelId | null>(null);
  const [senderName, setSenderName] = useState("");
  const [transferredAmount, setTransferredAmount] = useState("");
  const [transferDate, setTransferDate] = useState("");
  const [payError, setPayError] = useState("");

  const invalidate = () => { void qc.invalidateQueries(); };
  const stepMut = useMutation({
    mutationFn: (s: "verify_email" | "profile" | "choose_course" | "review" | "payment" | "complete") =>
      api.setJourneyStep({ token: props.token, step: s }),
    onSuccess: invalidate,
  });
  const quoteQ = useQuery({
    queryKey: ["journey-quote", props.token ?? "", journey?.level ?? "", currency],
    queryFn: () => api.quoteJourney({ token: props.token, level: toPurchasable(journey!.level as LevelId), currency }),
    enabled: Boolean(platform.me && journey?.level && ["review", "payment", "under_review"].includes(step)),
  });
  const activeQuote = quote && quote.level === journey?.level && quote.currency === currency
    ? quote : quoteQ.data ?? null;
  const detailQuoteQ = useQuery({
    queryKey: ["journey-detail-quote", props.token ?? "", detailLevel ?? "", currency],
    queryFn: () => api.quoteJourney({ token: props.token, level: toPurchasable(detailLevel!), currency }),
    enabled: Boolean(platform.me && detailLevel && step === "choose_course"),
  });
  const confirmMut = useMutation({
    mutationFn: () => api.confirmJourneyOrder({ token: props.token }),
    onSuccess: invalidate,
  });
  // زر الدفع داخل الكورس: اختيار الكورس وتأكيد الطلب ثم صفحة الدفع مباشرة
  // (ملخص السعر والخصم ظاهر في صفحة الدفع نفسها، والرجوع للمراجعة متاح منها)
  const payNowMut = useMutation({
    mutationFn: async (level: LevelId) => {
      await api.saveJourneySelection({ token: props.token, level: toPurchasable(level), currency });
      return api.confirmJourneyOrder({ token: props.token });
    },
    onSuccess: invalidate,
  });
  // وصل بزر الدفع من داخل كورس وهو في خطوة الاختيار: نفتح تفاصيل كورسه مباشرة
  useEffect(() => {
    if (!props.payNonce || !props.initialLevel) return;
    if (step !== "choose_course") return;
    const owner = ACADEMIES.find((a) => a.levels.includes(props.initialLevel as LevelId));
    if (owner) setAcademy(owner.id);
    setDetailLevel(props.initialLevel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.payNonce]);
  const payMut = useMutation({
    mutationFn: () => api.submitPayment({
      token: props.token,
      level: activeQuote?.purpose === "welcome" ? "ALL" : toPurchasable(journey!.level as LevelId),
      baseLevel: toPurchasable(journey!.level as LevelId),
      amountSdg: null, reference, receiptName: receipt?.name ?? "",
      receiptBase64: receipt?.base64 ?? "", receiptMime: receipt?.mime ?? "",
      methodId, currency, amount: null,
      couponCode: couponCode.trim().toUpperCase(),
      purpose: activeQuote?.purpose === "welcome" ? "welcome" : "level",
      senderName: senderName.trim(),
      transferredAmount: parseAmount(transferredAmount),
      transferDate,
      orderRef: journey?.orderRef ?? "",
    }),
    onSuccess: () => { setSent(true); invalidate(); },
  });

  if (!platform.me) return <AuthPage {...props} />;
  const me = platform.me;
  const offers = platform.offers;
  // سجلاتي أنا فقط: المالك يرى كل الطلاب في الإدارة، لا في رحلة حسابه
  const myPayments = platform.payments.filter((p) => p.userId === me.id);
  const mySubs = platform.subscriptions.filter((s) => s.userId === me.id);
  const myPayment = myPayments.find((p) => p.id === journey?.paymentId)
    ?? myPayments[0];
  const mySub = mySubs.find((s) => s.id === journey?.subscriptionId)
    ?? mySubs.find((s) => s.paymentId && s.paymentId === myPayment?.id);
  const ownActiveFor = (level: string) =>
    mySubs.find((s) => s.level === level && s.effectiveStatus === "active");
  const methods = platform.paymentMethods ?? [];
  const selectedMethod = methods.find((m) => m.id === methodId);
  const bankakCfg = platform.configs.find((c) => c.level === (journey?.level || "A1"));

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
    <div className="mx-auto max-w-3xl pt-5">
      <BrandHeader subtitle="رحلة تسجيلك محفوظة في حسابك: اخرج وعد متى شئت وستكمل من نفس الخطوة دون إعادة التسجيل." />
      <div className="mt-4"><JourneyProgress step={step} /></div>
      <p className="mt-3 text-center font-bold text-[var(--dim)]">
        حالة حسابك الآن:{" "}
        <span className="rounded-full bg-[var(--amber-soft)] px-3 py-1 font-black text-[var(--text)]">
          {journeyStatusAr[platform.access.journeyStatus] ?? platform.access.journeyStatus}
        </span>
      </p>

      {!journey && (
        <section className={`${cardCls} mt-5 text-center`}>
          <h2 className="text-xl font-black">ابدأ رحلة الاشتراك</h2>
          <p className="mt-2 leading-relaxed text-[var(--dim)]">
            حسابك موجود وموثّق. اختر أكاديميتك وكورسك، راجع السعر النهائي بخصمك المستحق،
            ثم ادفع وارفع إثبات الدفع لمراجعة الإدارة.
          </p>
          <button type="button" disabled={stepMut.isPending}
            onClick={() => stepMut.mutate("choose_course")} className={`${btnPrimary} mt-4`}>
            اختيار الأكاديمية والكورس
          </button>
          <ErrorNote error={stepMut.error} />
        </section>
      )}

      {journey && step === "verify_email" && (
        <VerifyEmailStep {...props} />
      )}

      {journey && step === "profile" && (
        <ProfileStep {...props} onDone={() => invalidate()} />
      )}

      {journey && step === "choose_course" && (
        <section className="mt-5">
          <WelcomeOfferCard {...props} onStart={() => {
            document.getElementById("journey-academies")
              ?.scrollIntoView({ behavior: "smooth", block: "start" });
          }} />
          <nav aria-label="مسار التنقل" className="mt-6 flex flex-wrap items-center gap-1.5 font-bold text-[var(--dim)]">
            <span>الأكاديميات</span>
            <ChevronLeft size={15} aria-hidden="true" />
            <button type="button" onClick={() => setDetailLevel(null)}
              className="font-black text-[var(--good)] underline">
              {ACADEMIES.find((a) => a.id === academy)?.ar}
            </button>
            {detailLevel && (
              <>
                <ChevronLeft size={15} aria-hidden="true" />
                <span aria-current="page" className="text-[var(--text)]">{levelName(detailLevel)}</span>
              </>
            )}
          </nav>
          <h2 id="journey-academies" className="mt-2 scroll-mt-24 text-2xl font-black">اختر أكاديميتك وكورسك</h2>
          {!journey.profile?.completedAt && (
            <p className="mt-2 flex flex-wrap items-center gap-2 font-bold text-[var(--dim)]">
              بياناتك الأساسية ورقمك وبريدك محفوظة وموثّقة.
              <button type="button" disabled={stepMut.isPending}
                onClick={() => stepMut.mutate("profile")}
                className="font-black text-[var(--good)] underline">
                استكمال بياناتي الأكاديمية (اختياري)
              </button>
            </p>
          )}
          <p className="mt-1 leading-relaxed text-[var(--dim)]">
            الأسعار والمدد والخصومات من بيانات المنصة الحالية، ويتحقق الخادم من أهليتك تلقائيًا.
            {offers?.enabled && offers.mine.state === "eligible"
              ? ` اشتراكك الأول بعرضك الترحيبي: خصم ${offers.welcomePercent}% ووصول شامل لكل الأكاديميات ${offers.welcomeDays} يومًا مهما كانت دورة البداية.`
              : offers?.mine.postDiscountActive
                ? ` خصمك الدائم ${offers.postPercent}% يعمل على الدورات المؤهلة.`
                : ""}
            {platform.deep?.eligible && platform.deep.discountEnabled
              ? ` وخصمك الخاص بالإنجليزية العميقة ${platform.deep.discountPercent}% جاهز كطالب سابق مؤهل.`
              : ""}
          </p>
          <div className="mt-4 grid gap-3 lg:grid-cols-3">
            {ACADEMIES.map((a) => {
              const firstLevel = a.levels[0]!;
              const price = coursePrice(platform, firstLevel, "SDG");
              const duration = platform.configs.find((c) => c.level === firstLevel)?.durationDays;
              return (
                <article key={a.id}
                  className={`flex flex-col rounded-[24px] border-2 bg-[var(--surface)] p-5 shadow-sm ${
                    academy === a.id ? "border-[var(--good)]" : "border-[var(--border)]"}`}>
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl text-white" style={{ background: a.color }}>
                    {a.icon}
                  </span>
                  <p className="en mt-3 text-xs font-black tracking-wide text-[var(--good)]" dir="ltr">{a.en}</p>
                  <h3 className="mt-0.5 text-lg font-black">{a.ar}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">{a.desc}</p>
                  <dl className="mt-3 grid gap-1.5 text-sm leading-relaxed">
                    <div><dt className="inline font-black">ماذا ستتعلم؟ </dt><dd className="inline">{a.learn}</dd></div>
                    <div><dt className="inline font-black">المستوى المناسب: </dt><dd className="inline">{a.suitable}</dd></div>
                    <div><dt className="inline font-black">محتويات البرنامج: </dt><dd className="inline">{a.contents}</dd></div>
                  </dl>
                  <p className="mt-3 font-black text-[var(--good)]">
                    {offers?.enabled && offers.mine.state === "eligible"
                      ? `اشتراكك الأول الشامل: ${fmtMoney(Math.round((offers.fullPriceSdg ?? 40000) * (100 - offers.welcomePercent) / 100), "SDG")} بدل ${fmtMoney(offers.fullPriceSdg, "SDG")} · ${offers.welcomeDays} يومًا`
                      : price !== null
                        ? `${a.id === "basic" ? "تبدأ المستويات من " : ""}${fmtMoney(price, "SDG")}${duration ? ` · ${duration} يومًا` : ""}`
                        : "الرسوم تُعلن فور ضبطها من الإدارة"}
                  </p>
                  <button type="button" aria-pressed={academy === a.id}
                    onClick={() => { setAcademy(a.id); setDetailLevel(null); }}
                    className="mt-3 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 py-2.5 font-black text-white shadow-[0_4px_0_rgba(0,0,0,.25)] transition active:translate-y-[2px] active:shadow-none"
                    style={{ background: a.color }}>
                    {academy === a.id ? "كورسات هذه الأكاديمية أسفله" : "عرض كورسات الأكاديمية"}
                    <ChevronLeft size={17} />
                  </button>
                </article>
              );
            })}
          </div>
          {!detailLevel ? (
            <>
              <h3 className="mt-6 text-xl font-black">
                كورسات {ACADEMIES.find((a) => a.id === academy)?.ar}
              </h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {[...(ACADEMIES.find((a) => a.id === academy)?.levels ?? [])]
                  .filter((level) => ownActiveFor(level)
                    || platform.configs.find((c) => c.level === level)?.isPublished !== 0)
                  .sort((x, y) => (platform.configs.find((c) => c.level === x)?.sortOrder ?? 0)
                    - (platform.configs.find((c) => c.level === y)?.sortOrder ?? 0))
                  .map((level) => {
                  const meta = LEVELS.find((l) => l.id === level);
                  const price = coursePrice(platform, level, "SDG");
                  const cfg = platform.configs.find((c) => c.level === level);
                  return (
                    <article key={level} className="rounded-[22px] border-2 border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
                      <p className="en text-sm font-black text-[var(--good)]" dir="ltr">
                        {LEVEL_EN[level]}{level !== "TASAHIL" && level !== "DEEP" && level !== "KIDS" && level !== "MED" ? ` · ${level}` : ""}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 font-black">
                        {levelName(level)}
                        {ownActiveFor(level) && (
                          <span className="rounded-full bg-[var(--good)] px-2.5 py-0.5 text-xs font-black text-white">
                            مشتراة ومفعّلة في حسابك
                          </span>
                        )}
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{meta?.desc}</p>
                      <p className="mt-2 font-black text-[var(--good)]">
                        {offers?.enabled && offers.mine.state === "eligible"
                          ? `ضمن عرضك الترحيبي الشامل ${offers.welcomeDays} يومًا`
                          : price !== null ? fmtMoney(price, "SDG") : "الرسوم تُعلن فور ضبطها"}
                        {cfg && !(offers?.enabled && offers.mine.state === "eligible")
                          ? ` · مدة الاشتراك ${cfg.durationDays} يومًا` : ""}
                      </p>
                      <button type="button" onClick={() => setDetailLevel(level)}
                        className={`${btnPrimary} mt-3 w-full`}>
                        عرض تفاصيل {levelName(level)}
                      </button>
                    </article>
                  );
                })}
              </div>
            </>
          ) : (
            <article className={`${cardCls} mt-6`} aria-label={`تفاصيل ${levelName(detailLevel)}`}>
              <button type="button" onClick={() => setDetailLevel(null)} className={btnGhost}>
                <ArrowRight size={17} /> رجوع لكورسات {ACADEMIES.find((a) => a.id === academy)?.ar}
              </button>
              <p className="en mt-4 text-sm font-black tracking-wide text-[var(--good)]" dir="ltr">
                {LEVEL_EN[detailLevel]}
              </p>
              <h3 className="mt-0.5 text-2xl font-black">{levelName(detailLevel)}</h3>
              <p className="mt-2 leading-relaxed text-[var(--dim)]">
                {LEVELS.find((l) => l.id === detailLevel)?.desc}
              </p>
              <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl bg-[var(--bg)] p-4">
                  <dt className="font-black">ماذا ستتعلم؟</dt>
                  <dd className="mt-1 leading-relaxed text-[var(--dim)]">
                    {ACADEMIES.find((a) => a.id === academy)?.learn}
                  </dd>
                </div>
                <div className="rounded-2xl bg-[var(--bg)] p-4">
                  <dt className="font-black">الوحدات التعليمية</dt>
                  <dd className="mt-1 leading-relaxed text-[var(--dim)]">
                    {(UNIT_TITLES[detailLevel] ?? []).map((u, i) => (
                      <span key={u} className="block">{i + 1}. {u}</span>
                    ))}
                  </dd>
                </div>
                <div className="rounded-2xl bg-[var(--bg)] p-4">
                  <dt className="font-black">عدد الدروس</dt>
                  <dd className="mt-1 text-[var(--dim)]">{LEVEL_LESSONS[detailLevel]}</dd>
                </div>
                <div className="rounded-2xl bg-[var(--bg)] p-4">
                  <dt className="font-black">المهارات التي يغطيها</dt>
                  <dd className="mt-1 text-[var(--dim)]">
                    {(LEVEL_SKILLS[academy] ?? LEVEL_SKILLS.basic)!.join(" · ")}
                  </dd>
                </div>
              </dl>
              {(detailLevel === "TASAHIL" || detailLevel === "DEEP") && (
                <p className="mt-4 rounded-2xl bg-[var(--bg)] p-4 font-bold leading-relaxed text-[var(--dim)]">
                  {detailLevel === "TASAHIL"
                    ? "كليات تساهيل العلمي وأقسامها وتخصصاتها ودروسها تُفتح داخل المنصة بعد إكمال إجراءات الاشتراك واعتماد الدفع وتفعيله — لا تصفح قبل اكتمال الإجراءات."
                    : "مراحل الإنجليزية العميقة ومجالاتها ودروسها تُفتح داخل المنصة بعد إكمال إجراءات الاشتراك واعتماد الدفع وتفعيله — لا تصفح قبل اكتمال الإجراءات."}
                </p>
              )}
              <div className="mt-5 rounded-2xl border-2 border-[var(--good)] bg-[var(--good-soft)] p-4">
                {detailQuoteQ.isPending && (
                  <p className="font-bold text-[var(--dim)]">جارٍ حساب سعرك وخصمك على الخادم…</p>
                )}
                <ErrorNote error={detailQuoteQ.error} />
                {detailQuoteQ.data && (
                  <dl className="grid gap-1.5 font-bold">
                    <div className="flex flex-wrap justify-between gap-2">
                      <dt className="text-[var(--dim)]">
                        {detailQuoteQ.data.purpose === "welcome"
                          ? "السعر الأصلي للاشتراك الكامل" : "السعر الأصلي"}
                      </dt>
                      <dd>{fmtMoney(detailQuoteQ.data.originalAmount, detailQuoteQ.data.currency)}</dd>
                    </div>
                    {detailQuoteQ.data.discountPercent > 0 && (
                      <div className="flex flex-wrap justify-between gap-2 text-[var(--coral)]">
                        <dt>{detailQuoteQ.data.discountLabelAr}</dt>
                        <dd>− {fmtMoney(detailQuoteQ.data.discountAmount, detailQuoteQ.data.currency)}</dd>
                      </div>
                    )}
                    <div className="flex flex-wrap justify-between gap-2 text-lg font-black text-[var(--good)]">
                      <dt>السعر بعد الخصم</dt>
                      <dd>{detailQuoteQ.data.payableAmount !== null
                        ? fmtMoney(detailQuoteQ.data.payableAmount, detailQuoteQ.data.currency)
                        : "الرسوم تُعلن فور ضبطها من الإدارة"}</dd>
                    </div>
                    <div className="flex flex-wrap justify-between gap-2">
                      <dt className="text-[var(--dim)]">مدة الدراسة والاشتراك</dt>
                      <dd>{detailQuoteQ.data.durationDays
                        ? `${detailQuoteQ.data.durationDays} يومًا من يوم اعتماد الدفع` : "—"}</dd>
                    </div>
                  </dl>
                )}
                {ownActiveFor(detailLevel) ? (
                  <p className="mt-4 rounded-2xl border-2 border-[var(--good)] bg-[var(--surface)] p-4 font-bold leading-relaxed" role="status">
                    عفوًا، لديك اشتراك سابق في دورة {levelName(detailLevel)} ولم ينتهِ بعد —
                    مفعّل حتى {ownActiveFor(detailLevel)?.expiresAt.slice(0, 10)}
                    {ownActiveFor(detailLevel)?.remainingDays
                      ? ` (متبقي ${ownActiveFor(detailLevel)?.remainingDays} يومًا)` : ""}.
                    لا يمكنك شراؤها مرة أخرى قبل انتهاء مدتها؛ بعد الانتهاء يمكنك التجديد من هنا.
                  </p>
                ) : (
                  <button type="button" disabled={payNowMut.isPending}
                    onClick={() => payNowMut.mutate(detailLevel)}
                    className={`${btnPrimary} mt-4 w-full`}>
                    <CreditCard size={18} />
                    {payNowMut.isPending ? "جارٍ فتح صفحة الدفع…"
                      : `الدفع الآن — اشترك في ${levelName(detailLevel)}`}
                  </button>
                )}
              </div>
            </article>
          )}
          <ErrorNote error={payNowMut.error} />
          <button type="button" onClick={() => stepMut.mutate("profile")} className={`${btnGhost} mt-4`}>
            الرجوع لبياناتي الشخصية
          </button>
        </section>
      )}

      {journey && step === "review" && (
        <section className={`${cardCls} mt-5`}>
          <h2 className="text-2xl font-black">مراجعة اشتراكك</h2>
          {quoteQ.isPending && !activeQuote && <p className="mt-3 text-[var(--dim)]">جارٍ حساب السعر على الخادم…</p>}
          <ErrorNote error={quoteQ.error} />
          {activeQuote && (
            <>
              <dl className="mt-4 grid gap-2.5 font-bold">
                {([
                  ["اسم الطالب", me.name],
                  ["الأكاديمية المختارة", ACADEMIES.find((a) => a.id === activeQuote.academy)?.ar ?? activeQuote.academy],
                  ["اسم الكورس", activeQuote.purpose === "welcome"
                    ? `الوصول الشامل لكل الأكاديميات (دورة البداية: ${levelName(activeQuote.level)})`
                    : levelName(activeQuote.level)],
                  ...(activeQuote.purpose === "welcome"
                    ? [["سعر الكورس المختار منفردًا", fmtMoney(activeQuote.courseOriginalAmount, activeQuote.currency)],
                       ["قيمة الاشتراك الكامل قبل خصم العرض الترحيبي", fmtMoney(activeQuote.welcomeBaseAmount, activeQuote.currency)]]
                    : [["السعر الأصلي", fmtMoney(activeQuote.originalAmount, activeQuote.currency)]]),
                  ["الخصم المطبق", activeQuote.discountPercent > 0
                    ? `${activeQuote.discountLabelAr} — − ${fmtMoney(activeQuote.discountAmount, activeQuote.currency)}`
                    : "لا خصم مستحق على هذا الطلب"],
                  ["مدة الاشتراك", activeQuote.durationDays ? `${activeQuote.durationDays} يومًا` : "—"],
                  ["بداية الاشتراك المتوقعة", activeQuote.expectedStartAr],
                ] as [string, string][]).map(([k, v]) => (
                  <div key={k} className="flex flex-wrap justify-between gap-2 border-b border-[var(--border)] pb-2">
                    <dt className="text-[var(--dim)]">{k}</dt><dd className="text-end">{v}</dd>
                  </div>
                ))}
                <div className="flex flex-wrap justify-between gap-2 pt-1 text-xl font-black text-[var(--good)]">
                  <dt>إجمالي المبلغ المطلوب</dt>
                  <dd>{activeQuote.payableAmount !== null
                    ? fmtMoney(activeQuote.payableAmount, activeQuote.currency)
                    : "الرسوم تُعلن فور ضبطها من الإدارة"}</dd>
                </div>
              </dl>
              <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
                الخصومات لا تُجمع: يُطبق الخصم الواحد الأفضل المستحق من قاعدة البيانات
                (ترحيبي {offers?.welcomePercent ?? 50}% للجديد، ثم دائم {offers?.postPercent ?? 35}%،
                وDeep {platform.deep?.discountPercent ?? 69}% للمؤهل السابق).
                {activeQuote.purpose === "welcome" &&
                  " العرض الترحيبي اشتراك كامل موحّد يفتح كل الأكاديميات، فقيمته قبل الخصم ليست سعر الكورس المختار منفردًا."}
              </p>
              <h3 className="mt-5 font-black">المزايا المشمولة</h3>
              <ul className="mt-2 grid gap-1.5 font-bold sm:grid-cols-2">
                {(activeQuote.purpose === "welcome"
                  ? ["الوصول إلى جميع الأكاديميات والمستويات", "الدروس والواجبات والامتحانات",
                     "المصطلحات المهنية والحروف والأصوات", "متابعة التقدم ومساعد باشمهندس الذكي"]
                  : [`دروس ${levelName(activeQuote.level)} كاملة بوحداتها`,
                     "واجبات إلزامية مصححة على الخادم",
                     "امتحان نهائي وشهادة عند الاجتياز",
                     "متابعة تقدمك ومهاراتك في لوحة حسابك"]).map((b) => (
                  <li key={b} className="flex items-center gap-2">
                    <Check size={16} className="shrink-0 text-[var(--good)]" /> {b}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
                شروط الاشتراك: يبدأ الاشتراك يوم اعتماد الإدارة للدفع ويوم التفعيل هو اليوم
                الأول، ولا يفتح أي محتوى مدفوع قبل الاعتماد. رفع إثبات التحويل وحده لا يفعّل
                الاشتراك. عند الانتهاء يبقى حسابك وتقدمك محفوظين ويمكنك التجديد.
                {activeQuote.purpose === "welcome"
                  ? ` العرض الترحيبي مرة واحدة لأول اشتراك، وبعده خصم دائم ${offers?.postPercent ?? 35}% على الدورات المؤهلة.`
                  : ""}
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <button type="button" disabled={confirmMut.isPending}
                  onClick={() => confirmMut.mutate()} className={btnPrimary}>
                  <CreditCard size={18} /> الانتقال إلى الدفع
                </button>
                <button type="button" onClick={() => stepMut.mutate("choose_course")} className={btnGhost}>
                  تغيير الأكاديمية أو الكورس
                </button>
              </div>
              <ErrorNote error={confirmMut.error} />
            </>
          )}
        </section>
      )}

      {journey && step === "payment" && (
        <section className={`${cardCls} mt-5`}>
          <h2 className="flex items-center gap-2 text-2xl font-black">
            <Wallet size={25} className="text-[var(--good)]" /> إتمام عملية الدفع
          </h2>
          <p className="mt-2 leading-relaxed text-[var(--dim)]">
            حوّل المبلغ النهائي المطلوب إلى وسيلة الدفع التي تختارها، ثم اكتب بيانات
            التحويل وارفع إثباته. تراجع الإدارة التحويل وتعتمده، وعندها فقط يُفعَّل اشتراكك.
          </p>
          {journey.orderRef && (
            <p className="mt-3 rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-3.5 font-black">
              الرقم المرجعي لطلب الدفع:{" "}
              <span className="en" dir="ltr">{journey.orderRef}</span>
              <span className="block text-sm font-bold text-[var(--dim)]">
                حالة الطلب الآن: Payment Pending — بانتظار الدفع. احتفظ بهذا الرقم للمتابعة مع الدعم.
              </span>
            </p>
          )}
          {activeQuote && (
            <dl className="mt-4 grid gap-2 font-bold">
              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-[var(--dim)]">الكورس</dt>
                <dd>{activeQuote.purpose === "welcome"
                  ? `الوصول الشامل (بداية ${levelName(activeQuote.level)})` : levelName(activeQuote.level)}</dd>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-[var(--dim)]">{activeQuote.purpose === "welcome" ? "قيمة الاشتراك الكامل قبل الخصم" : "قيمة الاشتراك"}</dt>
                <dd>{fmtMoney(activeQuote.originalAmount, currency)}</dd>
              </div>
              {activeQuote.discountPercent > 0 && (
                <div className="flex flex-wrap justify-between gap-2 text-[var(--coral)]">
                  <dt>{activeQuote.discountLabelAr}</dt>
                  <dd>− {fmtMoney(activeQuote.discountAmount, currency)}</dd>
                </div>
              )}
              <div className="flex flex-wrap justify-between gap-2 text-lg font-black text-[var(--good)]">
                <dt>المبلغ النهائي المطلوب</dt>
                <dd>{activeQuote.payableAmount !== null
                  ? fmtMoney(activeQuote.payableAmount, currency) : "يُعلن فور ضبط الرسوم"}</dd>
              </div>
            </dl>
          )}
          {myPayment && ["rejected", "failed", "refunded"].includes(myPayment.status) && (
            <p className={`${warnCls} mt-4`} role="alert">
              طلبك السابق ({myPayment.invoiceNumber}) حالته {myPayment.status === "rejected"
                ? "Payment Rejected — مرفوض" : myPayment.status === "failed"
                ? "Payment Failed — فاشل" : "Payment Refunded — مسترد"}
              {myPayment.note ? `: ${myPayment.note}` : ""}. حسابك واختيارك محفوظان؛ حاول الدفع من جديد دون إعادة التسجيل.
            </p>
          )}
          <h3 className="mt-5 font-black">اختر البنك المتاح عندك للدفع</h3>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            اضغط بنكك — بنكك، فوري، أوكاش، ساهل، مصرف المزارع، أو أمين بلس —
            وسيظهر لك رقم الحساب واسم صاحب الحساب للتحويل إليه.
          </p>
          <div className="mt-3">
            <BankPicker methods={methods} methodId={methodId}
              onSelect={(id, cur) => { setMethodId(id); setCurrency(cur); }}
              bankakFallback={bankakCfg
                ? { name: bankakCfg.bankakName, account: bankakCfg.bankakAccount } : null}
              amountLabel={activeQuote?.payableAmount != null && currency === "SDG"
                ? fmtMoney(activeQuote.payableAmount, currency) : undefined} />
          </div>
          {methods.filter((m) => m.scope === "international").length > 0 && (
            <div className="mt-3 grid gap-2">
              <p className="text-sm font-black text-[var(--dim)]">الدفع الدولي (خارج السودان)</p>
              {methods.filter((m) => m.scope === "international").map((m) => (
                <button key={m.id} type="button" aria-pressed={methodId === m.id}
                  onClick={() => { setMethodId(m.id); setCurrency(m.currency); }}
                  className={`rounded-2xl border-2 p-4 text-start font-bold transition active:scale-[.99] ${
                    methodId === m.id ? "border-[var(--good)] bg-[var(--good-soft)]" : "border-[var(--border)]"}`}>
                  {m.name} · {fmtMoney(null, m.currency).replace("— ", "")}
                  <span className="block text-sm font-normal text-[var(--dim)]">
                    {m.accountName}{m.accountNumber ? ` · ${m.accountNumber}` : ""}
                  </span>
                  {m.instructions && <span className="mt-1 block text-sm font-normal leading-relaxed">{m.instructions}</span>}
                </button>
              ))}
            </div>
          )}
          <form className="mt-5 grid gap-4 sm:grid-cols-2" noValidate onSubmit={(e) => {
            e.preventDefault();
            if (reference.length !== 4) {
              setPayError("اكتب رقم العملية: آخر 4 أرقام من الرقم المرجعي في إشعار التحويل.");
              return;
            }
            if (!receipt) {
              setPayError("أرفق صورة الإشعار (إثبات التحويل) قبل إرسال طلب الدفع.");
              return;
            }
            if (transferredAmount && Number.isNaN(parseAmount(transferredAmount))) {
              setPayError("المبلغ المحوَّل يجب أن يكون أرقامًا فقط.");
              return;
            }
            setPayError("");
            payMut.mutate();
          }}>
            <label><span className={labelCls}>العملة</span>
              <select value={currency} aria-label="عملة الدفع" className={inputCls}
                onChange={(e) => { setCurrency(e.target.value); setQuote(null); }}>
                {["SDG", "USD", ...methods.map((m) => m.currency)]
                  .filter((c, i, arr) => arr.indexOf(c) === i)
                  .map((c) => <option key={c} value={c}>{c}</option>)}
              </select></label>
            <label><span className={labelCls}>رقم العملية — آخر 4 أرقام من الرقم المرجعي{selectedMethod ? ` عبر ${selectedMethod.name}` : ""} *</span>
              <input {...FIELDS.submitPayment.reference} value={reference}
                inputMode="numeric" autoComplete="off" dir="ltr"
                aria-label="رقم العملية، آخر 4 أرقام من الرقم المرجعي"
                onChange={(e) => setReference(cleanAmountInput(e.target.value).slice(0, 4))}
                placeholder="6789" className={`${inputCls} en text-center text-xl font-black tracking-[.4em]`} />
              <span className="mt-1 block text-sm font-bold text-[var(--dim)]">
                تجده في إشعار التحويل: خذ آخر 4 أرقام فقط من الرقم المرجعي.
              </span></label>
            <label><span className={labelCls}>اسم صاحب التحويل</span>
              <input {...FIELDS.submitPayment.senderName} value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="الاسم كما يظهر في حساب التحويل" className={inputCls} /></label>
            <label><span className={labelCls}>المبلغ المحوَّل ({currency})</span>
              <input value={transferredAmount} inputMode="numeric" aria-label="المبلغ المحوَّل"
                onChange={(e) => setTransferredAmount(cleanAmountInput(e.target.value))}
                placeholder={activeQuote?.payableAmount != null
                  ? activeQuote.payableAmount.toLocaleString("ar-SD") : "المبلغ الذي حوّلته فعلًا"}
                className={inputCls} /></label>
            <label><span className={labelCls}>تاريخ التحويل</span>
              <input {...FIELDS.submitPayment.transferDate} type="date" value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)} className={inputCls} /></label>
            <label><span className={labelCls}>كود خصم مكافأة (إن وجد)</span>
              <input {...FIELDS.submitPayment.couponCode} value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="BASH-A2-XXXXXX" className={`${inputCls} en`} dir="ltr" /></label>
            <label><span className={labelCls}>إرفاق الإشعار — صورة إثبات التحويل (JPG أو PNG) *</span>
              <input type="file" accept="image/jpeg,image/png,image/webp"
                aria-label="إرفاق صورة الإشعار" className={inputCls}
                onChange={(e) => onFile(e.target.files?.[0])} />
              {receipt && (
                <span className="mt-2 flex items-center gap-3">
                  <img src={`data:${receipt.mime};base64,${receipt.base64}`} alt="معاينة الإشعار المرفق"
                    className="h-16 w-16 rounded-xl border border-[var(--border)] object-cover" />
                  <span className="text-sm font-bold text-[var(--good)]">أُرفق الإشعار: {receipt.name}</span>
                </span>
              )}
            </label>
            <div className="sm:col-span-2">
              <p className="mb-3 text-sm font-bold leading-relaxed text-[var(--dim)]">
                الحالة بعد الإرسال: Payment Submitted ثم Payment Under Review عند بدء
                مراجعة الإدارة. رفع إثبات الدفع لا يفعّل الاشتراك؛ التفعيل بعد تحقق
                الإدارة واعتمادها فقط.
              </p>
              <p className="mb-3 rounded-2xl bg-[var(--amber-soft)] p-3.5 text-sm font-bold leading-relaxed">
                تنبيه أمان: التحويل يتم من تطبيق بنكك أو محفظتك بنفسك إلى
                الحساب الظاهر أعلاه. لا نطلب كلمة مرور بنكك ولا رمز تحقق
                بنكي ولا رقم بطاقتك أبدًا — المطلوب هنا صورة إشعار التحويل
                وآخر 4 أرقام من رقمه المرجعي فقط.
              </p>
              {payError && <p className={`${warnCls} mb-3`} role="alert">{payError}</p>}
              <button type="submit" disabled={payMut.isPending}
                className={btnPrimary}>
                <CreditCard size={18} />
                {payMut.isPending ? "جارٍ إرسال إثبات الدفع…" : "إرسال إثبات الدفع"}
              </button>
              {sent && <p className={`${successCls} mt-3`} role="status">وصل إثبات دفعك إلى الإدارة وهو قيد المراجعة.</p>}
              <ErrorNote error={payMut.error} />
              <button type="button" onClick={() => stepMut.mutate("review")} className={`${btnGhost} mt-3`}>
                الرجوع لمراجعة الطلب
              </button>
            </div>
          </form>
        </section>
      )}

      {journey && step === "under_review" && (
        <section className={`${cardCls} mt-5 text-center`}>
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[var(--amber-soft)] text-[var(--coral)]">
            <Lock size={32} />
          </span>
          <h2 className="mt-3 text-2xl font-black">دفعك قيد المراجعة — Payment Under Review</h2>
          <p className="mx-auto mt-2 max-w-lg leading-relaxed text-[var(--dim)]">
            وصل إثبات دفعك إلى إدارة باشمهندس. لن يُفعَّل اشتراكك قبل التحقق واعتماد الدفع،
            وسيصلك إشعار داخل المنصة فور القرار. خطوتك محفوظة هنا مهما خرجت وعدت.
          </p>
          {myPayment && (
            <dl className="mx-auto mt-4 grid max-w-md gap-2 text-start font-bold">
              <div className="flex justify-between gap-2"><dt className="text-[var(--dim)]">رقم الفاتورة</dt><dd className="en" dir="ltr">{myPayment.invoiceNumber}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-[var(--dim)]">الكورس</dt>
                <dd>{myPayment.purpose === "welcome" ? "الوصول الشامل" : levelName(myPayment.level)}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-[var(--dim)]">المبلغ</dt>
                <dd>{fmtMoney(myPayment.amount, myPayment.currency)}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-[var(--dim)]">الحالة</dt>
                <dd>{myPayment.status === "submitted"
                  ? "Payment Submitted — تم إرسال إثبات الدفع"
                  : myPayment.status === "pending"
                    ? "Payment Pending — بانتظار الدفع"
                    : "Payment Under Review — قيد المراجعة"}</dd></div>
              {(myPayment.orderRef || journey.orderRef) && (
                <div className="flex justify-between gap-2"><dt className="text-[var(--dim)]">رقم الطلب</dt>
                  <dd className="en" dir="ltr">{myPayment.orderRef || journey.orderRef}</dd></div>
              )}
            </dl>
          )}
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button type="button" onClick={invalidate} className={btnGhost}>
              <RefreshCw size={17} /> تحديث الحالة
            </button>
            <span className="inline-flex min-h-11 items-center rounded-2xl border-2 border-[var(--border)] px-4 py-2">
              <WhatsAppChannelLink platform={platform} />
            </span>
          </div>
        </section>
      )}

      {journey && (step === "success" || step === "complete") && (
        <section className="mt-5 overflow-hidden rounded-[28px] text-white shadow-lg"
          style={{ background: "linear-gradient(145deg, #052e22 0%, var(--board) 55%, var(--board-2) 100%)" }}>
          <div className="p-6 text-center sm:p-8">
            <PartyPopper size={52} className="mx-auto text-[var(--chalk)]" />
            <h2 className="mt-3 text-3xl font-black">تم تفعيل اشتراكك بنجاح!</h2>
            <p className="mx-auto mt-2 max-w-lg leading-relaxed opacity-95">
              أهلاً بك في باشمهندس التعليمية. أصبح اشتراكك فعالاً ويمكنك الآن بدء الدراسة.
            </p>
            <dl className="mx-auto mt-5 grid max-w-md gap-2 rounded-3xl bg-white/10 p-5 text-start font-bold">
              <div className="flex justify-between gap-2"><dt className="opacity-80">الأكاديمية</dt>
                <dd>{ACADEMIES.find((a) => a.id === journey.academy)?.ar ?? journey.academy}</dd></div>
              <div className="flex justify-between gap-2"><dt className="opacity-80">الكورس</dt>
                <dd>{mySub?.level === "ALL" ? "الوصول الشامل لكل الأكاديميات" : levelName(mySub?.level ?? journey.level)}</dd></div>
              <div className="flex justify-between gap-2"><dt className="opacity-80">تاريخ بداية الاشتراك</dt>
                <dd>{mySub?.startsAt.slice(0, 10) ?? "—"}</dd></div>
              <div className="flex justify-between gap-2"><dt className="opacity-80">تاريخ انتهاء الاشتراك</dt>
                <dd>{mySub?.expiresAt.slice(0, 10) ?? "—"}</dd></div>
              <div className="flex justify-between gap-2"><dt className="opacity-80">رقم الفاتورة</dt>
                <dd className="en" dir="ltr">{myPayment?.invoiceNumber ?? "—"}</dd></div>
            </dl>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button type="button" className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-[var(--chalk)] px-7 py-3 font-black text-[#241a02] shadow-[0_4px_0_rgba(0,0,0,.3)] transition active:translate-y-[2px] active:shadow-none"
                onClick={() => {
                  if (step !== "complete") stepMut.mutate("complete");
                  props.go(journey.academy === "tasahil" ? "tasahil"
                    : journey.academy === "deep" ? "deep" : "basic");
                }}>
                ابدأ الدراسة الآن <ChevronLeft size={18} />
              </button>
              <button type="button" className="inline-flex min-h-[52px] items-center rounded-2xl border-2 border-white/50 px-7 py-3 font-black text-white transition active:scale-95"
                onClick={() => {
                  if (step !== "complete") stepMut.mutate("complete");
                  if (props.openAccountSection) props.openAccountSection("dashboard");
                  else props.go("account");
                }}>
                الانتقال إلى حسابي
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

function ProfileStep(props: PlatformProps & { onDone: () => void }) {
  const { platform } = props;
  const me = platform.me!;
  const profile = platform.journey?.profile;
  const optionsQ = useQuery({
    queryKey: ["profile-options", props.token ?? ""],
    queryFn: () => api.getProfileOptions({ token: props.token }),
  });
  const [form, setForm] = useState({
    name: me.name, country: profile?.country || me.country || "السودان",
    whatsapp: profile?.whatsapp || me.phone || "", field: profile?.field ?? "",
    facultyId: profile?.facultyId ?? "", facultyOther: profile?.facultyId === "other" ? profile.facultyName : "",
    departmentId: profile?.departmentId ?? "", departmentOther: profile?.departmentId === "other" ? profile.departmentName : "",
    specializationId: profile?.specializationId ?? "",
    specializationOther: profile?.specializationId === "other" ? profile.specializationName : "",
    studyLevel: profile?.studyLevel ?? "",
  });
  const saveMut = useMutation({
    mutationFn: () => api.saveStudentProfile({ token: props.token, ...form }),
    onSuccess: props.onDone,
  });
  const skipMut = useMutation({
    mutationFn: () => api.setJourneyStep({ token: props.token, step: "choose_course" }),
    onSuccess: props.onDone,
  });
  const faculties = optionsQ.data?.faculties ?? [];
  const faculty = faculties.find((f) => f.id === form.facultyId);
  const department = faculty?.departments.find((d) => d.id === form.departmentId);
  const pendingEmail = me.emailVerificationStatus !== "verified";
  return (
    <section className={`${cardCls} mt-5`}>
      <h2 className="text-2xl font-black">أكمل إعداد حسابك</h2>
      <p className="mt-1 leading-relaxed text-[var(--dim)]">
        بيانات بسيطة تساعدنا نرشح لك الأكاديمية والكورس المناسبين. الحقول الأكاديمية اختيارية
        إن لم تكن طالبًا جامعيًا، واختر «غير موجود ضمن القائمة» عند الحاجة.
      </p>
      {pendingEmail && (
        <p className={`${warnCls} mt-3`}>
          بريدك ما زال بانتظار التأكيد: احفظ بياناتك وارجع لصفحة إدخال الرمز
          المرسل إلى بريدك، واختيار الكورس والدفع يفتحان بعد توثيق حسابك.
        </p>
      )}
      <form className="mt-4 grid gap-4 sm:grid-cols-2" noValidate onSubmit={(e) => {
        e.preventDefault(); saveMut.mutate();
      }}>
        <label><span className={labelCls}>الاسم الكامل</span>
          <input {...FIELDS.saveStudentProfile.name} required value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} /></label>
        <label><span className={labelCls}>الدولة</span>
          <input {...FIELDS.saveStudentProfile.country} value={form.country}
            onChange={(e) => setForm({ ...form, country: e.target.value })} className={inputCls} /></label>
        <label><span className={labelCls}>رقم واتساب</span>
          <input {...FIELDS.saveStudentProfile.whatsapp} inputMode="tel" value={form.whatsapp}
            onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
            className={inputCls} dir="ltr" placeholder="01xxxxxxxx" /></label>
        <label><span className={labelCls}>المجال الدراسي أو المهني</span>
          <input {...FIELDS.saveStudentProfile.field} value={form.field}
            onChange={(e) => setForm({ ...form, field: e.target.value })}
            className={inputCls} placeholder="مثال: هندسة طبية / طالب جامعي / موظف" /></label>
        <label><span className={labelCls}>الكلية</span>
          <select value={form.facultyId} aria-label="الكلية" className={inputCls}
            onChange={(e) => setForm({ ...form, facultyId: e.target.value, departmentId: "", specializationId: "" })}>
            <option value="">اختر الكلية (اختياري)</option>
            {faculties.map((f) => (
              <option key={f.id} value={f.id}>{f.nameAr} — {f.categoryAr}</option>
            ))}
            <option value="other">غير موجود ضمن القائمة</option>
          </select></label>
        {form.facultyId === "other" && (
          <label><span className={labelCls}>اكتب اسم الكلية</span>
            <input {...FIELDS.saveStudentProfile.facultyOther} value={form.facultyOther}
              onChange={(e) => setForm({ ...form, facultyOther: e.target.value })} className={inputCls} /></label>
        )}
        <label><span className={labelCls}>القسم</span>
          <select value={form.departmentId} aria-label="القسم" className={inputCls}
            disabled={!faculty && form.facultyId !== "other"}
            onChange={(e) => setForm({ ...form, departmentId: e.target.value, specializationId: "" })}>
            <option value="">{faculty ? "اختر القسم (اختياري)" : "اختر الكلية أولًا"}</option>
            {(faculty?.departments ?? []).map((d) => (
              <option key={d.id} value={d.id}>{d.nameAr}</option>
            ))}
            <option value="other">غير موجود ضمن القائمة</option>
          </select></label>
        {form.departmentId === "other" && (
          <label><span className={labelCls}>اكتب اسم القسم</span>
            <input {...FIELDS.saveStudentProfile.departmentOther} value={form.departmentOther}
              onChange={(e) => setForm({ ...form, departmentOther: e.target.value })} className={inputCls} /></label>
        )}
        <label><span className={labelCls}>التخصص</span>
          <select value={form.specializationId} aria-label="التخصص" className={inputCls}
            disabled={!department && form.departmentId !== "other"}
            onChange={(e) => setForm({ ...form, specializationId: e.target.value })}>
            <option value="">{department ? "اختر التخصص (اختياري)" : "اختر القسم أولًا"}</option>
            {(department?.specializations ?? []).map((sp) => (
              <option key={sp.id} value={sp.id}>{sp.nameAr}</option>
            ))}
            <option value="other">غير موجود ضمن القائمة</option>
          </select></label>
        {form.specializationId === "other" && (
          <label><span className={labelCls}>اكتب اسم التخصص</span>
            <input {...FIELDS.saveStudentProfile.specializationOther} value={form.specializationOther}
              onChange={(e) => setForm({ ...form, specializationOther: e.target.value })} className={inputCls} /></label>
        )}
        <label><span className={labelCls}>المستوى الدراسي (إن كنت طالبًا)</span>
          <select value={form.studyLevel} aria-label="المستوى الدراسي" className={inputCls}
            onChange={(e) => setForm({ ...form, studyLevel: e.target.value })}>
            <option value="">اختر المستوى (اختياري)</option>
            {["السنة الأولى", "السنة الثانية", "السنة الثالثة", "السنة الرابعة", "السنة الخامسة",
              "السنة السادسة", "دبلوم", "ماجستير", "دكتوراه", "خريج", "مهني"].map((x) => (
              <option key={x} value={x}>{x}</option>
            ))}
          </select></label>
        <div className="sm:col-span-2">
          <button type="submit" disabled={saveMut.isPending} className={btnPrimary}>
            {saveMut.isPending ? "جارٍ الحفظ…"
              : pendingEmail ? "حفظ البيانات والرجوع لتأكيد البريد" : "حفظ واختيار الأكاديمية والكورس"}
          </button>
          <ErrorNote error={saveMut.error ?? optionsQ.error} />
        </div>
      </form>
      {!pendingEmail && (
        <button type="button" disabled={skipMut.isPending}
          onClick={() => skipMut.mutate()} className={`${btnGhost} mt-3`}>
          {skipMut.isPending ? "جارٍ الانتقال…" : "تخطي واختيار الكورس الآن"}
        </button>
      )}
      <ErrorNote error={skipMut.error} />
    </section>
  );
}

/* ================= إدارة رحلة التسجيل والاشتراكات ================= */
const JOURNEY_STEP_AR: Record<string, string> = {
  verify_email: "تأكيد البريد", profile: "استكمال البيانات",
  choose_course: "اختيار الكورس", review: "مراجعة الطلب",
  payment: "الدفع", under_review: "الدفع قيد المراجعة",
  success: "نجاح الاشتراك", complete: "مكتملة", "—": "حساب سابق",
};
export const PAYMENT_STATUS_AR: Record<string, string> = {
  pending: "Payment Pending — بانتظار الدفع",
  submitted: "Payment Submitted — تم إرسال إثبات الدفع",
  under_review: "Payment Under Review — قيد المراجعة",
  approved: "Payment Approved — معتمد ومؤكد",
  refund_pending: "Refund Pending — الاسترداد قيد التنفيذ",
  rejected: "Payment Rejected — مرفوض",
  failed: "Payment Failed — فاشل",
  refunded: "Payment Refunded — مسترد",
};

export function AuthJourneyAdmin(props: PlatformProps) {
  const { platform } = props;
  const qc = useQueryClient();
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [terms, setTerms] = useState<{ version: string; terms: string; privacy: string } | null>(null);
  const dataQ = useQuery({
    queryKey: ["admin-auth-journey"],
    queryFn: () => api.adminAuthJourney({}),
  });
  const invalidate = () => { void qc.invalidateQueries(); };
  const verifyMut = useMutation({
    mutationFn: (userId: string) => api.adminVerifyEmail({ userId }),
    onSuccess: invalidate,
  });
  const resendMut = useMutation({
    mutationFn: (userId: string) => api.adminResendEmailOtp({ userId }),
    onSuccess: invalidate,
  });
  const termsMut = useMutation({
    mutationFn: () => api.adminSaveTerms({
      termsVersion: terms!.version, termsText: terms!.terms, privacyText: terms!.privacy,
    }),
    onSuccess: invalidate,
  });
  const data = dataQ.data;
  const students = useMemo(() => (data?.students ?? []).filter((st) => {
    if (search && !`${st.name} ${st.email} ${st.phone}`.toLowerCase().includes(search.toLowerCase())) return false;
    if (filter === "unverified") return st.emailVerificationStatus !== "verified";
    if (filter === "verified") return st.emailVerificationStatus === "verified";
    if (filter === "incomplete") return !st.profileComplete && st.journeyStep !== "—";
    if (filter === "manual") return Boolean(st.manualVerificationRequestedAt)
      && st.emailVerificationStatus !== "verified";
    return true;
  }), [data, filter, search]);

  if (dataQ.isPending) return <p className="mt-4 text-[var(--dim)]">جارٍ تحميل رحلة التسجيل…</p>;
  if (!data) return <div className="mt-4"><ErrorNote error={dataQ.error} /></div>;
  const termsValue = terms ?? {
    version: data.termsVersion, terms: data.termsText, privacy: data.privacyText,
  };
  return (
    <div className="mt-4 grid gap-4">
      <section className={cardCls}>
        <h2 className="text-xl font-black">رحلة التسجيل والاشتراكات</h2>
        <p className="mt-1 leading-relaxed text-[var(--dim)]">
          مرحلة كل طالب من إنشاء الحساب حتى تفعيل الاشتراك. الحسابات السابقة موثّقة تلقائيًا،
          ومزود البريد حالته: <b>{data.emailProviderState}</b> — {data.emailProviderNoteAr}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {([
            [data.stats.total, "كل الحسابات"],
            [data.stats.unverified, "غير مؤكدة البريد"],
            [data.stats.verified, "مؤكدة البريد"],
            [data.stats.incompleteProfile, "لم يكملوا بياناتهم"],
            [data.stats.manualVerifyRequests, "طلبات توثيق يدوي"],
            [data.stats.pendingPayments, "دفعات معلقة/قيد المراجعة"],
            [data.stats.approvedPayments, "دفعات معتمدة"],
            [data.stats.rejectedPayments, "دفعات مرفوضة/فاشلة"],
            [data.stats.unverifiedWithPayments, "غير موثّقين ولديهم دفعات سابقة"],
            [data.stats.unverifiedWithActiveSubscription, "غير موثّقين باشتراك نشط سابق"],
            [data.stats.orphanPayments, "طلبات دفع بلا حساب مرتبط"],
          ] as [number, string][]).map(([v, l]) => (
            <div key={l} className="rounded-[20px] border-2 border-[var(--border)] bg-[var(--bg)] p-4 text-center">
              <p className="text-2xl font-black text-[var(--good)]">{v}</p>
              <p className="text-sm font-bold text-[var(--dim)]">{l}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {([["all", "الكل"], ["unverified", "غير المؤكدين"], ["verified", "المؤكدون"],
            ["incomplete", "ناقصو البيانات"], ["manual", "طلبات التوثيق اليدوي"]] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}
              className={`min-h-11 rounded-full px-4 py-2 font-black transition active:scale-95 ${
                filter === id ? "bg-[var(--board)] text-white" : "border-2 border-[var(--border)] bg-[var(--surface)]"}`}>
              {label}
            </button>
          ))}
          <label className="min-w-52 flex-1">
            <span className="sr-only">بحث باسم الطالب أو بريده أو هاتفه</span>
            <input value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث بالاسم أو البريد أو الهاتف" className={inputCls} />
          </label>
        </div>
        <div className="mt-3 grid gap-2.5">
          {students.length === 0 && <p className="text-[var(--dim)]">لا طلاب مطابقين لهذا الفلتر.</p>}
          {students.map((st) => (
            <article key={st.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
              <div className="min-w-56 flex-1">
                <p className="font-black">{st.name}
                  <span className={`ms-2 rounded-full px-2.5 py-0.5 text-xs font-black ${
                    st.emailVerificationStatus !== "verified"
                      ? "bg-[var(--amber-soft)]" : "bg-[var(--good-soft)]"}`}>
                    {st.emailVerificationStatus !== "verified" ? "Pending Email Verification" : "Verified ✅"}
                  </span>
                  <span className="ms-1.5 rounded-full bg-black/5 px-2.5 py-0.5 text-xs font-black dark:bg-white/10">
                    المرحلة: {JOURNEY_STEP_AR[st.journeyStep] ?? st.journeyStep}
                  </span>
                </p>
                <p className="mt-0.5 text-sm text-[var(--dim)]">
                  <span className="en" dir="ltr">{st.email}</span>
                  {st.phone ? <> · <span className="en" dir="ltr">{st.phone}</span></> : ""}
                  {" "}· سجل {st.createdAt.slice(0, 10)}
                  {st.level ? ` · ${levelName(st.level)}` : ""}
                  {st.facultyName ? ` · ${st.facultyName}` : ""}
                  {st.departmentName ? ` / ${st.departmentName}` : ""}
                  {st.profileComplete ? " · البيانات مكتملة" : " · البيانات غير مكتملة"}
                  {st.manualVerificationRequestedAt && st.emailVerificationStatus !== "verified"
                    ? ` · طلب توثيق يدوي ${st.manualVerificationRequestedAt.slice(0, 10)}` : ""}
                  {st.paymentCount > 0
                    ? ` · دفعات سابقة: ${st.paymentCount} (الأحدث: ${st.latestPaymentStatus})` : ""}
                  {st.hasActiveSubscription ? " · اشتراك نشط سابق محفوظ" : ""}
                </p>
              </div>
              {st.emailVerificationStatus !== "verified" && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={verifyMut.isPending}
                    onClick={() => verifyMut.mutate(st.id)}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-2xl bg-[var(--good)] px-4 py-2 font-black text-white shadow-[0_3px_0_rgba(0,0,0,.25)] transition active:translate-y-[2px] active:shadow-none disabled:opacity-60">
                    <MailCheck size={16} /> توثيق البريد يدويًا
                  </button>
                  <button type="button" disabled={resendMut.isPending}
                    onClick={() => resendMut.mutate(st.id)} className={btnGhost}>
                    <RefreshCw size={16} /> إعادة إصدار OTP
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
        <ErrorNote error={verifyMut.error ?? resendMut.error} />
        {resendMut.data && <p className={`${successCls} mt-3`} role="status">{resendMut.data.noteAr}</p>}
      </section>

      <section className={cardCls}>
        <h2 className="font-black">طلبات الاشتراك والفواتير وحالات الدفع</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          الاعتماد والرفض والاسترداد من تبويب «المدفوعات والاشتراكات»؛ هنا سجل الفواتير وحالاتها الست.
        </p>
        <div className="mt-3 grid gap-2.5">
          {platform.payments.length === 0 && <p className="text-[var(--dim)]">لا طلبات دفع بعد.</p>}
          {platform.payments.slice(0, 60).map((p) => (
            <div key={p.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
              <p className="font-black">{p.userName} — {p.purpose === "welcome" ? "العرض الترحيبي" : levelName(p.level)}</p>
              <span className="rounded-full bg-black/5 px-3 py-1 text-sm font-black dark:bg-white/10">
                {PAYMENT_STATUS_AR[p.status] ?? p.status}
              </span>
              <p className="text-sm text-[var(--dim)]">
                فاتورة <span className="en" dir="ltr">{p.invoiceNumber}</span>
                {p.originalAmount !== null ? ` · الأصلي ${fmtMoney(p.originalAmount, p.currency)}` : ""}
                {p.discountAmount ? ` · خصم ${fmtMoney(p.discountAmount, p.currency)} (${p.discountPercent}%)` : ""}
                {p.amount !== null ? ` · المطلوب ${fmtMoney(p.amount, p.currency)}` : ""}
                {" "}· {p.createdAt.slice(0, 10)}
              </p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={cardCls}>
          <h2 className="font-black">سجل محاولات إرسال رموز التحقق OTP</h2>
          <div className="mt-3 grid max-h-96 gap-2 overflow-y-auto">
            {data.otpLog.length === 0 && <p className="text-[var(--dim)]">لا رموز صادرة بعد.</p>}
            {data.otpLog.map((o) => (
              <div key={o.id} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5 text-sm">
                <p className="font-black">{o.userName} — {o.purpose === "email_verify" ? "تأكيد بريد" : "استعادة كلمة مرور"}</p>
                <p className="mt-0.5 text-[var(--dim)]">
                  <span className="en" dir="ltr">{o.email}</span> · {o.createdAt.slice(0, 16).replace("T", " ")}
                  {" "}· التسليم: {o.deliveryStatus} · محاولات الإدخال: {o.attempts}
                  {" "}· {o.consumed ? "مستهلك/مبطل" : `صالح حتى ${o.expiresAt.slice(11, 16)}`}
                </p>
                {o.deliveryError && <p className="mt-0.5 text-[var(--dim)]">{o.deliveryError}</p>}
              </div>
            ))}
          </div>
        </section>
        <section className={cardCls}>
          <h2 className="font-black">سجل أخطاء/انتظار البريد الإلكتروني</h2>
          <div className="mt-3 grid max-h-96 gap-2 overflow-y-auto">
            {data.emailErrors.length === 0 && <p className="text-[var(--dim)]">لا رسائل بريد في الانتظار أو فاشلة.</p>}
            {data.emailErrors.map((e) => (
              <div key={e.id} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5 text-sm">
                <p className="font-black">{e.userName} — {e.eventKey}</p>
                <p className="mt-0.5 text-[var(--dim)]">
                  {e.createdAt.slice(0, 16).replace("T", " ")} · الحالة: {e.status}
                </p>
                {e.error && <p className="mt-0.5 text-[var(--dim)]">{e.error}</p>}
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className={cardCls}>
        <h2 className="font-black">شروط الاستخدام وسياسة الخصوصية</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          تظهر للطالب في إنشاء الحساب، ويُحفظ إصدارها وتاريخ موافقته مع حسابه.
        </p>
        <div className="mt-3 grid gap-4">
          <label><span className={labelCls}>الإصدار</span>
            <input {...FIELDS.adminSaveTerms.termsVersion} value={termsValue.version}
              onChange={(e) => setTerms({ ...termsValue, version: e.target.value })} className={inputCls} /></label>
          <label><span className={labelCls}>نص شروط الاستخدام</span>
            <textarea {...FIELDS.adminSaveTerms.termsText} rows={5} value={termsValue.terms}
              onChange={(e) => setTerms({ ...termsValue, terms: e.target.value })} className={inputCls} /></label>
          <label><span className={labelCls}>نص سياسة الخصوصية</span>
            <textarea {...FIELDS.adminSaveTerms.privacyText} rows={5} value={termsValue.privacy}
              onChange={(e) => setTerms({ ...termsValue, privacy: e.target.value })} className={inputCls} /></label>
          <div>
            <button type="button" disabled={termsMut.isPending}
              onClick={() => termsMut.mutate()} className={btnPrimary}>
              {termsMut.isPending ? "جارٍ الحفظ…" : "حفظ الشروط والخصوصية"}
            </button>
            {termsMut.isSuccess && <p className={`${successCls} mt-3`} role="status">حُفظت الشروط والخصوصية.</p>}
            <ErrorNote error={termsMut.error} />
          </div>
        </div>
      </section>
    </div>
  );
}
