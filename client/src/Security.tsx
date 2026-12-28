import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle, Check, Download, FileText, KeyRound, Laptop, Lock, Mail, Phone, RefreshCw, ScrollText, ShieldCheck, Upload,
  UserCog, Wallet, X
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields";
import type { Actions } from "../../server/src/actions";
import {
  ErrorNote, btnGhost, btnPrimary, cardCls, cleanAmountInput, inputCls,
  labelCls, parseAmount, successCls, warnCls,
} from "./ui";
import type { Platform } from "./Platform";
export { deviceLabel } from "./shared";

const FIELDS = actionFields<typeof Actions>();

export const fmtDateTimeSec = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("ar-SD", {
    timeZone: "Africa/Khartoum", dateStyle: "medium", timeStyle: "short",
  }) : "—";
const money = (amount: number | null | undefined, currency: string) =>
  amount === null || amount === undefined ? "—"
    : `${amount.toLocaleString("ar-SD")} ${currency === "SDG" ? "جنيه" : currency}`;

export const REFUND_STATUS_AR: Record<string, string> = {
  new: "طلب جديد", under_review: "قيد المراجعة", verified: "تم التحقق واعتماد الاسترداد",
  processing: "قيد تنفيذ الاسترداد", refunded: "تم الاسترداد", rejected: "مرفوض",
};
const DATA_REQUEST_STATUS_AR: Record<string, string> = {
  new: "طلب جديد", under_review: "قيد المراجعة", approved: "معتمد",
  completed: "اكتمل التنفيذ", rejected: "مرفوض",
};
const STAFF_ROLE_OPTIONS: [string, string][] = [
  ["", "بلا دور إداري"],
  ["super_admin", "Super Admin — مسؤول أعلى"],
  ["admin", "Admin — مدير منصة"],
  ["academic_manager", "Academic Manager — مدير أكاديمي"],
  ["finance_manager", "Finance Manager — مدير مالي"],
  ["exam_manager", "Exam Manager — مدير امتحانات"],
  ["certificate_manager", "Certificate Manager — مدير شهادات"],
  ["support_agent", "Support Agent — موظف دعم"],
  ["content_manager", "Content Manager — مدير محتوى"],
];

function downloadText(filename: string, text: string) {
  const blob = new Blob([text], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

function readFileAsBase64(file: File, onDone: (f: { name: string; base64: string; mime: string }) => void,
  onError: (msg: string) => void) {
  if (file.size > 4500000) {
    onError("حجم الصورة أكبر من 4.5 ميغابايت؛ صغّرها ثم أعد المحاولة.");
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const result = String(reader.result ?? "");
    onDone({ name: file.name, base64: result.split(",")[1] ?? "", mime: file.type });
  };
  reader.onerror = () => onError("تعذّرت قراءة الملف؛ جرّب ملفًا آخر.");
  reader.readAsDataURL(file);
}

/* ================= مركز أمان الطالب ================= */
type SecurityCenter = ApiResponse<typeof api, "getSecurityCenter">;

export function SecuritySection(props: {
  token?: string;
  setToken: (t: string | undefined, remember?: boolean) => void;
  openPolicies?: () => void;
}) {
  const qc = useQueryClient();
  const centerQ = useQuery({
    queryKey: ["security-center", props.token ?? ""],
    queryFn: () => api.getSecurityCenter({ token: props.token }),
    enabled: Boolean(props.token),
  });
  const center: SecurityCenter | undefined = centerQ.data;
  const [note, setNote] = useState("");
  const [mfaPassword, setMfaPassword] = useState("");
  const [pwForm, setPwForm] = useState({ current: "", next: "", confirm: "" });
  const [emailForm, setEmailForm] = useState({ newEmail: "", password: "", code: "" });
  const [emailStep, setEmailStep] = useState<"form" | "code">("form");
  const [phoneForm, setPhoneForm] = useState({ phone: "", password: "" });
  const [dataForm, setDataForm] = useState<{ kind: "correction" | "deletion"; details: string }>(
    { kind: "correction", details: "" });
  const [confirmLogoutAll, setConfirmLogoutAll] = useState(false);
  const [formError, setFormError] = useState("");

  const invalidate = () => { void qc.invalidateQueries(); };
  const done = (noteAr: string) => { setNote(noteAr); setFormError(""); invalidate(); };

  const mfaMut = useMutation({
    mutationFn: (enabled: boolean) => api.setMfa({ token: props.token, enabled, password: mfaPassword }),
    onSuccess: (r) => { setMfaPassword(""); done(r.noteAr); },
  });
  const pwMut = useMutation({
    mutationFn: () => api.changePassword({
      token: props.token, currentPassword: pwForm.current,
      newPassword: pwForm.next, confirmPassword: pwForm.confirm,
    }),
    onSuccess: (r) => { setPwForm({ current: "", next: "", confirm: "" }); done(r.noteAr); },
  });
  const revokeMut = useMutation({
    mutationFn: (sessionId: string) => api.revokeSession({ token: props.token, sessionId }),
    onSuccess: (r) => done(r.noteAr),
  });
  const logoutAllMut = useMutation({
    mutationFn: () => api.logoutAllDevices({ token: props.token }),
    onSuccess: () => { props.setToken(undefined); invalidate(); },
  });
  const emailReqMut = useMutation({
    mutationFn: () => api.requestEmailChange({
      token: props.token, newEmail: emailForm.newEmail, password: emailForm.password,
    }),
    onSuccess: (r) => { setEmailStep("code"); done(r.noteAr); },
  });
  const emailConfirmMut = useMutation({
    mutationFn: () => api.confirmEmailChange({ token: props.token, code: emailForm.code }),
    onSuccess: (r) => {
      setEmailStep("form");
      setEmailForm({ newEmail: "", password: "", code: "" });
      done(r.noteAr);
    },
  });
  const phoneMut = useMutation({
    mutationFn: () => api.updatePhoneSecure({
      token: props.token, phone: phoneForm.phone, password: phoneForm.password,
    }),
    onSuccess: (r) => { setPhoneForm({ phone: "", password: "" }); done(r.noteAr); },
  });
  const exportMut = useMutation({
    mutationFn: () => api.exportMyData({ token: props.token }),
    onSuccess: (r) => {
      downloadText(r.filename, r.json);
      done("نُزّلت نسخة بياناتك. احفظ الملف في مكان آمن لأنه يحتوي بيانات حسابك ودراستك ومدفوعاتك.");
    },
  });
  const dataReqMut = useMutation({
    mutationFn: () => api.createDataRequest({
      token: props.token, kind: dataForm.kind, details: dataForm.details,
    }),
    onSuccess: (r) => { setDataForm({ kind: "correction", details: "" }); done(r.noteAr); },
  });

  if (!props.token) {
    return (
      <div className="pt-5">
        <section className={`${cardCls} mx-auto max-w-xl text-center`}>
          <ShieldCheck size={38} className="mx-auto text-[var(--good)]" />
          <h1 className="mt-3 text-xl font-black">الأمان والخصوصية</h1>
          <p className="mt-1 text-[var(--dim)]">سجّل دخولك لإدارة أمان حسابك وجلساتك وبياناتك.</p>
        </section>
      </div>
    );
  }
  if (centerQ.isPending) return <p className="pt-6 font-black text-[var(--dim)]">جارٍ تحميل مركز الأمان…</p>;
  if (centerQ.error || !center) {
    return (
      <div className="pt-5">
        <ErrorNote error={centerQ.error ?? new Error("تعذّر تحميل مركز الأمان.")} />
        <button type="button" onClick={() => void centerQ.refetch()} className={`${btnGhost} mt-3`}>
          <RefreshCw size={16} /> إعادة المحاولة
        </button>
      </div>
    );
  }

  const anyError = mfaMut.error ?? pwMut.error ?? revokeMut.error ?? logoutAllMut.error
    ?? emailReqMut.error ?? emailConfirmMut.error ?? phoneMut.error
    ?? exportMut.error ?? dataReqMut.error;

  return (
    <div className="pt-5">
      <h1 className="flex items-center gap-2.5 text-2xl font-black">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--board)] text-white">
          <ShieldCheck size={22} />
        </span>
        الأمان والخصوصية
      </h1>
      <p className="mt-2 leading-relaxed text-[var(--dim)]">
        حسابك معزول تمامًا عن بقية الطلاب: بياناتك ودراستك ومدفوعاتك وإشعاراتك وملفاتك
        لا تظهر في حساب أي طالب آخر، والتحقق من الملكية يتم في الخادم عند كل طلب.
        من هنا تدير كلمة مرورك والمصادقة متعددة العوامل وجلساتك وحقوق بياناتك.
      </p>
      {note && <p className={successCls} role="status"><Check size={18} /> {note}</p>}
      {formError && <p className={warnCls} role="alert">{formError}</p>}
      <ErrorNote error={anyError} />

      <section className={`${cardCls} mt-5`} aria-label="حالة حماية حسابي">
        <h2 className="flex items-center gap-2 font-black"><Lock size={18} /> حالة حماية حسابي</h2>
        <dl className="mt-3 grid gap-2 sm:grid-cols-2">
          {([
            ["البريد الإلكتروني", center.email],
            ["رقم الهاتف", center.phone || "غير مضاف"],
            ["كلمة المرور", center.passwordModern
              ? "مجزأة بخوارزمية PBKDF2 البطيئة المخصصة لكلمات المرور"
              : "ستُرقّى تلقائيًا إلى PBKDF2 عند دخولك التالي"],
            ["المصادقة متعددة العوامل MFA", center.mfaEnabled || center.mfaRequired
              ? `مفعّلة${center.mfaRequired ? " (إلزامية لدورك الإداري)" : ""} — رمز بريد عند كل دخول`
              : "غير مفعّلة — فعّلها أسفله لحماية أقوى"],
            ...(center.staffRole
              ? [["دورك الإداري", center.staffRoleAr] as [string, string]] : []),
            ["إقرارات السياسات المعلّقة", center.pendingPolicies > 0
              ? `${center.pendingPolicies} وثيقة بانتظار إقرارك` : "لا شيء معلّق — أكملت إقراراتك"],
          ] as [string, string][]).map(([k, v]) => (
            <div key={k} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
              <dt className="text-sm font-bold text-[var(--dim)]">{k}</dt>
              <dd className="mt-0.5 font-black" dir={v.includes("@") ? "ltr" : undefined}>{v}</dd>
            </div>
          ))}
        </dl>
        {props.openPolicies && (
          <button type="button" onClick={props.openPolicies} className={`${btnGhost} mt-4`}>
            <ScrollText size={16} /> السياسات والخصوصية
          </button>
        )}
      </section>

      <section className={`${cardCls} mt-4`} aria-label="المصادقة متعددة العوامل">
        <h2 className="flex items-center gap-2 font-black"><KeyRound size={18} /> المصادقة متعددة العوامل (MFA)</h2>
        <p className="mt-1 leading-relaxed text-[var(--dim)]">
          عند التفعيل يصلك رمز تأكيد من 6 أرقام إلى بريدك عند كل تسجيل دخول، إضافة إلى
          كلمة مرورك. الرمز صالح 5 دقائق ولمرة واحدة، ولا يطلبه منك فريق المنصة أبدًا.
          {center.mfaRequired && " وهي إلزامية لحسابك الإداري ولا يمكن إيقافها."}
        </p>
        <form className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end" noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!mfaPassword) { setFormError("أكّد كلمة مرورك الحالية أولًا."); return; }
            setFormError("");
            mfaMut.mutate(!(center.mfaEnabled || center.mfaRequired));
          }}>
          <label><span className={labelCls}>كلمة مرورك الحالية للتأكيد</span>
            <input {...FIELDS.setMfa.password} type="password" autoComplete="current-password"
              value={mfaPassword} onChange={(e) => setMfaPassword(e.target.value)} className={inputCls} /></label>
          <button type="submit" disabled={mfaMut.isPending || (center.mfaRequired && center.mfaEnabled)}
            className={center.mfaEnabled || center.mfaRequired ? btnGhost : btnPrimary}>
            {mfaMut.isPending ? "جارٍ الحفظ…"
              : center.mfaEnabled || center.mfaRequired ? "إيقاف MFA" : "تفعيل MFA"}
          </button>
        </form>
      </section>

      <section className={`${cardCls} mt-4`} aria-label="جلساتي وأجهزتي">
        <h2 className="flex items-center gap-2 font-black"><Laptop size={18} /> جلساتي وأجهزتي</h2>
        <p className="mt-1 leading-relaxed text-[var(--dim)]">
          كل دخول ينشئ جلسة مستقلة. أنهِ أي جلسة لا تعرفها فورًا، وغيّر كلمة مرورك إن شككت
          في دخول غريب. سننبهك داخل المنصة عند الدخول من جهاز جديد.
        </p>
        <div className="mt-3 grid gap-2.5">
          {center.sessions.map((sess) => (
            <article key={sess.id}
              className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
              <div className="min-w-0 flex-1">
                <p className="font-black">
                  {sess.deviceLabel}
                  {sess.current && (
                    <span className="ms-2 rounded-full bg-[var(--good-soft)] px-2.5 py-0.5 text-xs font-black text-[var(--good)]">
                      هذا الجهاز
                    </span>
                  )}
                </p>
                <p className="text-sm text-[var(--dim)]">
                  بدأت {fmtDateTimeSec(sess.createdAt)}
                  {sess.lastSeenAt ? ` · آخر نشاط ${fmtDateTimeSec(sess.lastSeenAt)}` : ""}
                  {" · "}تنتهي {fmtDateTimeSec(sess.expiresAt)}
                </p>
              </div>
              {!sess.current && (
                <button type="button" disabled={revokeMut.isPending}
                  onClick={() => revokeMut.mutate(sess.id)} className={btnGhost}>
                  إنهاء الجلسة
                </button>
              )}
            </article>
          ))}
          {center.sessions.length === 0 && (
            <p className="font-bold text-[var(--dim)]">لا جلسات نشطة مسجلة.</p>
          )}
        </div>
        {!confirmLogoutAll ? (
          <button type="button" onClick={() => setConfirmLogoutAll(true)}
            className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-2xl border-2 border-[var(--coral)] px-5 py-2.5 font-black text-[var(--coral)] transition active:scale-95">
            تسجيل الخروج من كل الأجهزة
          </button>
        ) : (
          <div className="mt-4 rounded-2xl border-2 border-[var(--coral)] bg-[var(--amber-soft)] p-4">
            <p className="font-black">سيُسجل خروجك من كل الأجهزة بما فيها هذا الجهاز. بياناتك وتقدمك محفوظة.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={logoutAllMut.isPending}
                onClick={() => logoutAllMut.mutate()}
                className="min-h-12 rounded-2xl bg-[var(--coral)] px-6 py-2.5 font-black text-white transition active:scale-95 disabled:opacity-60">
                {logoutAllMut.isPending ? "جارٍ الخروج…" : "نعم، خروج من الكل"}
              </button>
              <button type="button" onClick={() => setConfirmLogoutAll(false)} className={btnGhost}>
                إلغاء
              </button>
            </div>
          </div>
        )}
      </section>

      <section className={`${cardCls} mt-4`} aria-label="تغيير كلمة المرور">
        <h2 className="flex items-center gap-2 font-black"><KeyRound size={18} /> تغيير كلمة المرور</h2>
        <p className="mt-1 text-[var(--dim)]">
          تغييرها يبطل كل جلساتك الأخرى ورموز التحقق السابقة فورًا.
        </p>
        <form className="mt-3 grid gap-3" noValidate onSubmit={(e) => {
          e.preventDefault();
          if (!pwForm.current) { setFormError("اكتب كلمة مرورك الحالية."); return; }
          if (pwForm.next.length < 8 || !/[A-Za-z]/.test(pwForm.next) || !/\d/.test(pwForm.next)) {
            setFormError("كلمة المرور الجديدة 8 أحرف على الأقل وتحتوي حرفًا ورقمًا."); return;
          }
          if (pwForm.next !== pwForm.confirm) { setFormError("كلمتا المرور الجديدتان غير متطابقتين."); return; }
          setFormError("");
          pwMut.mutate();
        }}>
          <label><span className={labelCls}>كلمة المرور الحالية</span>
            <input {...FIELDS.changePassword.currentPassword} type="password" autoComplete="current-password"
              value={pwForm.current} onChange={(e) => setPwForm({ ...pwForm, current: e.target.value })}
              className={inputCls} /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label><span className={labelCls}>كلمة المرور الجديدة</span>
              <input {...FIELDS.changePassword.newPassword} type="password" autoComplete="new-password"
                value={pwForm.next} onChange={(e) => setPwForm({ ...pwForm, next: e.target.value })}
                className={inputCls} /></label>
            <label><span className={labelCls}>تأكيد كلمة المرور الجديدة</span>
              <input {...FIELDS.changePassword.confirmPassword} type="password" autoComplete="new-password"
                value={pwForm.confirm} onChange={(e) => setPwForm({ ...pwForm, confirm: e.target.value })}
                className={inputCls} /></label>
          </div>
          <button type="submit" disabled={pwMut.isPending} className={`${btnPrimary} justify-self-start`}>
            {pwMut.isPending ? "جارٍ التغيير…" : "تغيير كلمة المرور"}
          </button>
        </form>
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className={cardCls} aria-label="تغيير البريد الإلكتروني">
          <h2 className="flex items-center gap-2 font-black"><Mail size={18} /> تغيير البريد الإلكتروني</h2>
          {emailStep === "form" ? (
            <form className="mt-3 grid gap-3" noValidate onSubmit={(e) => {
              e.preventDefault();
              if (!emailForm.newEmail.includes("@")) { setFormError("اكتب بريدًا إلكترونيًا صحيحًا."); return; }
              if (!emailForm.password) { setFormError("أكّد كلمة مرورك الحالية."); return; }
              setFormError("");
              emailReqMut.mutate();
            }}>
              <label><span className={labelCls}>البريد الجديد</span>
                <input {...FIELDS.requestEmailChange.newEmail} type="email" dir="ltr" autoComplete="email"
                  value={emailForm.newEmail}
                  onChange={(e) => setEmailForm({ ...emailForm, newEmail: e.target.value })}
                  className={inputCls} /></label>
              <label><span className={labelCls}>كلمة مرورك الحالية</span>
                <input {...FIELDS.requestEmailChange.password} type="password" autoComplete="current-password"
                  value={emailForm.password}
                  onChange={(e) => setEmailForm({ ...emailForm, password: e.target.value })}
                  className={inputCls} /></label>
              <button type="submit" disabled={emailReqMut.isPending} className={`${btnPrimary} justify-self-start`}>
                {emailReqMut.isPending ? "جارٍ الإرسال…" : "إرسال رمز التأكيد للبريد الجديد"}
              </button>
            </form>
          ) : (
            <form className="mt-3 grid gap-3" noValidate onSubmit={(e) => {
              e.preventDefault();
              if (emailForm.code.replace(/\D/g, "").length !== 6) {
                setFormError("أدخل رمز التأكيد المكوّن من 6 أرقام."); return;
              }
              setFormError("");
              emailConfirmMut.mutate();
            }}>
              <label><span className={labelCls}>رمز التأكيد المرسل إلى {emailForm.newEmail}</span>
                <input {...FIELDS.confirmEmailChange.code} inputMode="numeric" dir="ltr"
                  autoComplete="one-time-code" value={emailForm.code}
                  onChange={(e) => setEmailForm({ ...emailForm, code: e.target.value })}
                  className={`${inputCls} text-center text-xl tracking-[0.4em]`} /></label>
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={emailConfirmMut.isPending} className={btnPrimary}>
                  {emailConfirmMut.isPending ? "جارٍ التأكيد…" : "تأكيد تغيير البريد"}
                </button>
                <button type="button" onClick={() => setEmailStep("form")} className={btnGhost}>
                  رجوع
                </button>
              </div>
            </form>
          )}
        </section>

        <section className={cardCls} aria-label="تغيير رقم الهاتف">
          <h2 className="flex items-center gap-2 font-black"><Phone size={18} /> تغيير رقم الهاتف</h2>
          <form className="mt-3 grid gap-3" noValidate onSubmit={(e) => {
            e.preventDefault();
            if (phoneForm.phone.replace(/\D/g, "").length < 9) {
              setFormError("اكتب رقم هاتف صحيحًا (9 أرقام على الأقل)."); return;
            }
            if (!phoneForm.password) { setFormError("أكّد كلمة مرورك الحالية."); return; }
            setFormError("");
            phoneMut.mutate();
          }}>
            <label><span className={labelCls}>رقم الهاتف الجديد (واتساب)</span>
              <input {...FIELDS.updatePhoneSecure.phone} type="tel" dir="ltr" autoComplete="tel"
                value={phoneForm.phone}
                onChange={(e) => setPhoneForm({ ...phoneForm, phone: e.target.value })}
                className={inputCls} /></label>
            <label><span className={labelCls}>كلمة مرورك الحالية</span>
              <input {...FIELDS.updatePhoneSecure.password} type="password" autoComplete="current-password"
                value={phoneForm.password}
                onChange={(e) => setPhoneForm({ ...phoneForm, password: e.target.value })}
                className={inputCls} /></label>
            <button type="submit" disabled={phoneMut.isPending} className={`${btnPrimary} justify-self-start`}>
              {phoneMut.isPending ? "جارٍ الحفظ…" : "حفظ رقم الهاتف"}
            </button>
          </form>
        </section>
      </div>

      <section className={`${cardCls} mt-4`} aria-label="حقوق بياناتي">
        <h2 className="flex items-center gap-2 font-black"><FileText size={18} /> حقوق بياناتي</h2>
        <p className="mt-1 leading-relaxed text-[var(--dim)]">
          نزّل نسخة كاملة من بيانات حسابك وحدك في أي وقت، أو اطلب تصحيح بياناتك أو حذف
          حسابك. الحذف يُجهّل هويتك ويبقي السجلات المالية مجهّلة وفق الالتزامات القانونية
          والمحاسبية، ولا يلغي أي حق قانوني لك.
        </p>
        <button type="button" disabled={exportMut.isPending}
          onClick={() => exportMut.mutate()} className={`${btnPrimary} mt-3`}>
          <Download size={17} /> {exportMut.isPending ? "جارٍ التجهيز…" : "تنزيل نسخة من بياناتي"}
        </button>
        <form className="mt-4 grid gap-3" noValidate onSubmit={(e) => {
          e.preventDefault();
          if (dataForm.details.trim().length < 5) { setFormError("اكتب تفاصيل طلبك."); return; }
          setFormError("");
          dataReqMut.mutate();
        }}>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="نوع طلب البيانات">
            {([["correction", "تصحيح بياناتي"], ["deletion", "حذف حسابي وبياناتي"]] as const).map(([kind, label]) => (
              <button key={kind} type="button" aria-pressed={dataForm.kind === kind}
                onClick={() => setDataForm({ ...dataForm, kind })}
                className={`min-h-12 rounded-full px-4 py-2.5 font-black transition active:scale-95 ${
                  dataForm.kind === kind
                    ? "bg-[var(--board)] text-white shadow-[0_3px_0_rgba(0,0,0,.28)]"
                    : "border-2 border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}>
                {label}
              </button>
            ))}
          </div>
          <label><span className={labelCls}>تفاصيل الطلب</span>
            <textarea {...FIELDS.createDataRequest.details} rows={3} value={dataForm.details}
              onChange={(e) => setDataForm({ ...dataForm, details: e.target.value })}
              placeholder={dataForm.kind === "deletion"
                ? "أطلب حذف حسابي وبياناتي الشخصية من المنصة…"
                : "البيان الخاطئ هو… والصحيح هو…"}
              className={inputCls} /></label>
          <button type="submit" disabled={dataReqMut.isPending} className={`${btnGhost} justify-self-start`}>
            {dataReqMut.isPending ? "جارٍ الإرسال…" : "إرسال الطلب للإدارة"}
          </button>
        </form>
        {center.dataRequests.length > 0 && (
          <div className="mt-4 grid gap-2.5">
            <h3 className="font-black">طلباتي السابقة</h3>
            {center.dataRequests.map((r) => (
              <article key={r.id} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
                <p className="font-black">
                  {r.kind === "deletion" ? "حذف حساب وبيانات" : "تصحيح بيانات"}
                  <span className="ms-2 rounded-full bg-black/5 px-2.5 py-0.5 text-xs font-black dark:bg-white/10">
                    {DATA_REQUEST_STATUS_AR[r.status] ?? r.status}
                  </span>
                </p>
                <p className="mt-1 text-sm text-[var(--dim)]">{r.details}</p>
                {r.adminNote && <p className="mt-1 text-sm font-bold">رد الإدارة: {r.adminNote}</p>}
                <p className="mt-1 text-xs text-[var(--dim)]">{fmtDateTimeSec(r.createdAt)}</p>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className={`${cardCls} mt-4`} aria-label="آخر أحداث أمان حسابي">
        <h2 className="flex items-center gap-2 font-black"><AlertTriangle size={18} /> آخر أحداث أمان حسابي</h2>
        <div className="mt-3 grid gap-2">
          {center.events.map((e, i) => (
            <article key={`${e.createdAt}-${i}`}
              className="flex flex-wrap items-baseline gap-x-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5">
              <p className="font-black">{e.summary || e.kind}</p>
              {e.details && <p className="text-sm text-[var(--dim)]">{e.details}</p>}
              <p className="ms-auto text-xs font-bold text-[var(--dim)]">{fmtDateTimeSec(e.createdAt)}</p>
            </article>
          ))}
          {center.events.length === 0 && (
            <p className="font-bold text-[var(--dim)]">لا أحداث أمان مسجلة بعد على حسابك.</p>
          )}
        </div>
      </section>
    </div>
  );
}

/* ================= السياسات والخصوصية ================= */
type PolicyDoc = ApiResponse<typeof api, "getPolicies">["policies"][number];

export function PoliciesSection(props: { token?: string }) {
  const policiesQ = useQuery({
    queryKey: ["policies", props.token ?? ""],
    queryFn: () => api.getPolicies({ token: props.token }),
  });
  const [openKey, setOpenKey] = useState("");
  const policies: PolicyDoc[] = policiesQ.data?.policies ?? [];
  return (
    <section className={`${cardCls} mt-5`} aria-label="السياسات والخصوصية">
      <h2 className="flex items-center gap-2 text-xl font-black">
        <ScrollText size={21} className="text-[var(--good)]" /> السياسات والخصوصية
      </h2>
      <p className="mt-1 leading-relaxed text-[var(--dim)]">
        وثائق المنصة الرسمية بإصداراتها وتاريخ آخر تحديث لكل منها. إقرارك بها لا يلغي
        أي حق قانوني لك ولا يمنعك من الدعم أو الشكوى في أي وقت.
      </p>
      {policiesQ.isPending && <p className="mt-3 font-black text-[var(--dim)]">جارٍ تحميل السياسات…</p>}
      <ErrorNote error={policiesQ.error} />
      <div className="mt-4 grid gap-2.5">
        {policies.map((doc) => {
          const open = openKey === doc.key;
          return (
            <article key={doc.key} className="rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)]">
              <button type="button" aria-expanded={open}
                onClick={() => setOpenKey(open ? "" : doc.key)}
                className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-start">
                <span className="min-w-0 flex-1">
                  <span className="block font-black">{doc.titleAr}</span>
                  <span className="block text-sm text-[var(--dim)]">
                    إصدار {doc.version} · آخر تحديث {fmtDateTimeSec(doc.updatedAt)}
                    {doc.acknowledged
                      ? ` · أقررت بها ${fmtDateTimeSec(doc.acknowledgedAt)}`
                      : doc.needsAck ? " · بانتظار إقرارك" : ""}
                  </span>
                </span>
                <span className="shrink-0 font-black text-[var(--good)]">{open ? "إغلاق" : "قراءة"}</span>
              </button>
              {open && (
                <div className="border-t border-[var(--border)] px-4 py-3">
                  <p className="font-bold leading-relaxed">{doc.summaryAr}</p>
                  <div className="mt-2 whitespace-pre-line leading-relaxed text-[var(--dim)]">
                    {doc.bodyAr}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

/* شاشة إقرار السياسات عند أول دخول أو تحديث جوهري — ملخص واضح وروابط
   قراءة كاملة لكل وثيقة ومربعات منفصلة، وتفضيلات الإشعارات منفصلة
   تمامًا في شاشتها الخاصة. */
export function PolicyAckGate(props: { token?: string; onDone?: () => void }) {
  const qc = useQueryClient();
  const policiesQ = useQuery({
    queryKey: ["policies", props.token ?? ""],
    queryFn: () => api.getPolicies({ token: props.token }),
    enabled: Boolean(props.token),
  });
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [openKey, setOpenKey] = useState("");
  const [error, setError] = useState("");
  const ackMut = useMutation({
    mutationFn: (keys: string[]) => api.acknowledgePolicies({ token: props.token, keys }),
    onSuccess: () => { void qc.invalidateQueries(); props.onDone?.(); },
  });
  const pending = (policiesQ.data?.policies ?? []).filter((d) => d.needsAck);
  if (!props.token || policiesQ.isPending || pending.length === 0) return null;
  const allChecked = pending.every((d) => checked[d.key]);
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 p-3 sm:items-center"
      role="dialog" aria-modal="true" aria-label="إقرار سياسات المنصة">
      <div className="slide-in max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-[24px] border-2 border-[var(--border)] bg-[var(--surface)] p-5 pb-safe shadow-2xl">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--board)] text-[var(--chalk)]">
          <ScrollText size={24} />
        </span>
        <h2 className="mt-3 text-xl font-black leading-snug">سياسات منصة باشمهندس التعليمية</h2>
        <p className="mt-2 leading-relaxed text-[var(--dim)]">
          قبل المتابعة اطّلع على وثائق المنصة. لكل وثيقة ملخص واضح وقراءة كاملة،
          ويُحفظ إقرارك مع رقم إصدارها وتاريخه. إقرارك لا يتنازل عن أي حق قانوني لك،
          وموافقتك على رسائل واتساب التسويقية منفصلة تمامًا عن هذا الإقرار.
        </p>
        <div className="mt-4 grid gap-2.5">
          {pending.map((doc) => (
            <article key={doc.key} className="rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] p-3.5">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-black">{doc.titleAr}
                    <span className="ms-2 text-xs font-bold text-[var(--dim)]">
                      إصدار {doc.version} · {fmtDateTimeSec(doc.updatedAt)}
                    </span>
                  </p>
                  <p className="mt-0.5 text-sm leading-relaxed text-[var(--dim)]">{doc.summaryAr}</p>
                </div>
                <button type="button" aria-expanded={openKey === doc.key}
                  onClick={() => setOpenKey(openKey === doc.key ? "" : doc.key)}
                  className="shrink-0 font-black text-[var(--good)] underline">
                  {openKey === doc.key ? "إغلاق" : "قراءة كاملة"}
                </button>
              </div>
              {openKey === doc.key && (
                <div className="mt-2 max-h-[36dvh] overflow-y-auto whitespace-pre-line rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 leading-relaxed">
                  {doc.bodyAr}
                </div>
              )}
              <label className="mt-3 flex cursor-pointer items-start gap-3 font-black">
                <input type="checkbox" checked={Boolean(checked[doc.key])}
                  aria-label={doc.ackLabelAr || `اطلعت على ${doc.titleAr}`}
                  onChange={(e) => {
                    setChecked({ ...checked, [doc.key]: e.target.checked });
                    setError("");
                  }}
                  className="mt-0.5 h-6 w-6 shrink-0 accent-[#15803d]" />
                {doc.ackLabelAr || `اطلعت على ${doc.titleAr}`}
              </label>
            </article>
          ))}
        </div>
        {error && <p className={warnCls} role="alert">{error}</p>}
        <ErrorNote error={ackMut.error} />
        <button type="button" disabled={ackMut.isPending}
          onClick={() => {
            if (!allChecked) {
              setError("علّم مربعات الإقرار كلها بعد الاطلاع على الوثائق للمتابعة.");
              return;
            }
            ackMut.mutate(pending.map((d) => d.key));
          }}
          className={`${btnPrimary} mt-4 w-full`}>
          {ackMut.isPending ? "جارٍ الحفظ…" : "حفظ الإقرار والمتابعة"}
        </button>
        <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
          تجد الوثائق كاملة في أي وقت في «الدعم والمساعدة ← السياسات والخصوصية»،
          ولن يظهر هذا الإقرار في كل زيارة — فقط عند تحديث جوهري بإصدار جديد.
        </p>
      </div>
    </div>
  );
}

/* ================= طلب استرداد مبلغ زائد ================= */
export function OverpaymentRefundCard(props: { token?: string; platform: Platform }) {
  const qc = useQueryClient();
  const refundsQ = useQuery({
    queryKey: ["overpayment-refunds", props.token ?? ""],
    queryFn: () => api.getOverpaymentRefunds({ token: props.token }),
    enabled: Boolean(props.token && props.platform.me),
  });
  const [openPaymentId, setOpenPaymentId] = useState("");
  const [form, setForm] = useState({ transferred: "", reference: "", contact: "" });
  const [proof, setProof] = useState<{ name: string; base64: string; mime: string } | null>(null);
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState("");
  const createMut = useMutation({
    mutationFn: (paymentId: string) => api.createOverpaymentRefund({
      token: props.token, paymentId,
      claimedTransferred: parseAmount(form.transferred) ?? 0,
      transferReference: form.reference,
      contactInfo: form.contact,
      proofName: proof?.name ?? "", proofBase64: proof?.base64 ?? "",
      proofMime: proof?.mime ?? "",
    }),
    onSuccess: (r) => {
      setNote(r.noteAr);
      setOpenPaymentId("");
      setForm({ transferred: "", reference: "", contact: "" });
      setProof(null);
      void qc.invalidateQueries();
    },
  });

  if (!props.platform.me || props.platform.isOwner) return null;
  const data = refundsQ.data;
  const eligible = data?.eligible ?? [];
  const requests = data?.requests ?? [];
  if (!refundsQ.isPending && eligible.length === 0 && requests.length === 0) return null;

  return (
    <section className={`${cardCls} mt-5`} aria-label="طلب استرداد مبلغ زائد">
      <h2 className="flex items-center gap-2 text-xl font-black">
        <Wallet size={21} className="text-[var(--good)]" /> طلب استرداد مبلغ زائد
      </h2>
      <p className="mt-2 rounded-2xl border-2 border-[var(--good)] bg-[var(--good-soft)] p-4 font-black leading-relaxed">
        حقك محفوظ. إذا قمت بتحويل مبلغ أكبر من قيمة الكورس بالخطأ، سنراجع العملية
        ونعيد إليك المبلغ الزائد بعد التحقق من الدفع واعتماد الطلب.
      </p>
      {note && <p className={successCls} role="status"><Check size={18} /> {note}</p>}
      {formError && <p className={warnCls} role="alert">{formError}</p>}
      <ErrorNote error={createMut.error ?? refundsQ.error} />
      {refundsQ.isPending && <p className="mt-3 font-black text-[var(--dim)]">جارٍ تحميل دفعاتك المعتمدة…</p>}

      <div className="mt-4 grid gap-3">
        {eligible.map((p) => {
          const open = openPaymentId === p.paymentId;
          const transferred = parseAmount(form.transferred);
          const excessPreview = p.receivedAmount !== null
            ? p.knownExcess
            : transferred !== null && !Number.isNaN(transferred)
              ? transferred - p.dueAmount : null;
          return (
            <article key={p.paymentId}
              className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-black">
                  {p.purpose === "welcome" ? "الوصول الشامل (العرض الترحيبي)" : `دورة ${p.level}`}
                </p>
                <span className="rounded-full bg-black/5 px-2.5 py-0.5 text-xs font-black dark:bg-white/10">
                  فاتورة {p.invoiceNumber}
                </span>
                {p.hasActiveRequest && (
                  <span className="rounded-full bg-[var(--amber-soft)] px-2.5 py-0.5 text-xs font-black">
                    طلب استرداد قائم
                  </span>
                )}
              </div>
              <dl className="mt-2 grid gap-1.5 text-sm sm:grid-cols-3">
                <div><dt className="font-bold text-[var(--dim)]">السعر المستحق وقت الشراء</dt>
                  <dd className="font-black">{money(p.dueAmount, p.currency)}</dd></div>
                <div><dt className="font-bold text-[var(--dim)]">المبلغ المستلم فعليًا</dt>
                  <dd className="font-black">
                    {p.receivedAmount !== null ? money(p.receivedAmount, p.currency) : "بانتظار تأكيد الإدارة"}
                  </dd></div>
                <div><dt className="font-bold text-[var(--dim)]">المبلغ الزائد</dt>
                  <dd className="font-black text-[var(--good)]">
                    {p.knownExcess !== null && p.knownExcess > 0
                      ? money(p.knownExcess, p.currency) : "—"}
                  </dd></div>
              </dl>
              {p.canRequest && !open && (
                <button type="button"
                  onClick={() => {
                    setOpenPaymentId(p.paymentId);
                    setForm({
                      transferred: p.receivedAmount !== null ? String(p.receivedAmount) : "",
                      reference: "", contact: props.platform.me?.phone ?? "",
                    });
                    setProof(null); setFormError("");
                  }}
                  className={`${btnGhost} mt-3`}>
                  طلب استرداد مبلغ زائد لهذه الدفعة
                </button>
              )}
              {p.canRequest && open && (
                <form className="mt-3 grid gap-3" noValidate onSubmit={(e) => {
                  e.preventDefault();
                  const amount = parseAmount(form.transferred);
                  if (p.receivedAmount === null
                    && (amount === null || Number.isNaN(amount) || amount <= p.dueAmount)) {
                    setFormError(`اكتب المبلغ الذي حوّلته فعليًا، ويجب أن يتجاوز المستحق ${money(p.dueAmount, p.currency)} حتى يوجد مبلغ زائد.`);
                    return;
                  }
                  if (!form.reference.trim() && !proof) {
                    setFormError("اكتب رقم عملية التحويل أو ارفع صورة إثبات التحويل.");
                    return;
                  }
                  if (form.contact.trim().length < 5) {
                    setFormError("اكتب وسيلة التواصل أو بيانات الاسترداد (رقم بنكك مثلًا).");
                    return;
                  }
                  setFormError("");
                  createMut.mutate(p.paymentId);
                }}>
                  <p className="font-bold text-[var(--dim)]">
                    اسم الطالب: {props.platform.me?.name} · الكورس:{" "}
                    {p.purpose === "welcome" ? "الوصول الشامل" : p.level} ·
                    السعر وقت الشراء: {money(p.dueAmount, p.currency)}
                  </p>
                  <label><span className={labelCls}>المبلغ الذي حوّلته فعليًا ({p.currency})</span>
                    <input {...FIELDS.createOverpaymentRefund.claimedTransferred}
                      inputMode="numeric" dir="ltr" value={form.transferred}
                      disabled={p.receivedAmount !== null}
                      onChange={(e) => setForm({ ...form, transferred: cleanAmountInput(e.target.value) })}
                      className={inputCls} /></label>
                  {excessPreview !== null && (
                    <p className={excessPreview > 0 ? successCls : warnCls} role="status">
                      {excessPreview > 0
                        ? `المبلغ الزائد المحسوب: ${money(excessPreview, p.currency)} — يُحسب ويُتحقق منه في الخادم من دفعتك المعتمدة.`
                        : "المبلغ المدخل لا يتجاوز المستحق، فلا مبلغ زائد في هذه الدفعة."}
                    </p>
                  )}
                  <label><span className={labelCls}>رقم عملية التحويل (إن توفر)</span>
                    <input {...FIELDS.createOverpaymentRefund.transferReference} dir="ltr"
                      value={form.reference}
                      onChange={(e) => setForm({ ...form, reference: e.target.value })}
                      className={inputCls} /></label>
                  <label><span className={labelCls}>صورة إثبات التحويل</span>
                    <input type="file" accept="image/jpeg,image/png,image/webp"
                      aria-label="صورة إثبات التحويل"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) readFileAsBase64(file, setProof, setFormError);
                      }}
                      className={inputCls} /></label>
                  {proof && <p className="text-sm font-bold">المرفق: {proof.name}</p>}
                  <label><span className={labelCls}>وسيلة التواصل أو بيانات الاسترداد</span>
                    <input {...FIELDS.createOverpaymentRefund.contactInfo} value={form.contact}
                      onChange={(e) => setForm({ ...form, contact: e.target.value })}
                      placeholder="رقم بنكك أو واتساب لاستلام المبلغ الزائد"
                      className={inputCls} /></label>
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" disabled={createMut.isPending} className={btnPrimary}>
                      {createMut.isPending ? "جارٍ الإرسال…" : "إرسال طلب الاسترداد"}
                    </button>
                    <button type="button" onClick={() => setOpenPaymentId("")} className={btnGhost}>
                      إلغاء
                    </button>
                  </div>
                </form>
              )}
            </article>
          );
        })}
      </div>

      {requests.length > 0 && (
        <div className="mt-5 grid gap-2.5">
          <h3 className="font-black">طلبات الاسترداد الخاصة بي</h3>
          {requests.map((r) => (
            <article key={r.id} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
              <p className="font-black">
                مبلغ زائد {money(r.excessAmount, r.currency)}
                <span className="ms-2 rounded-full bg-black/5 px-2.5 py-0.5 text-xs font-black dark:bg-white/10">
                  {REFUND_STATUS_AR[r.status] ?? r.status}
                </span>
              </p>
              <p className="mt-1 text-sm text-[var(--dim)]">
                المستحق {money(r.dueAmount, r.currency)} · المحوَّل {money(r.claimedTransferred, r.currency)}
                {r.verifiedTransferred !== null
                  ? ` · المتحقق منه ${money(r.verifiedTransferred, r.currency)}` : ""}
                {r.refundedAmount !== null
                  ? ` · المسترد إليك ${money(r.refundedAmount, r.currency)}` : ""}
                {" · "}{fmtDateTimeSec(r.createdAt)}
              </p>
              {r.status === "rejected" && r.rejectReason && (
                <p className="mt-1 font-bold">سبب الرفض: {r.rejectReason}</p>
              )}
              {r.adminNote && <p className="mt-1 text-sm font-bold">ملاحظة الإدارة: {r.adminNote}</p>}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

/* ================= مراقبة الأداء والاستقرار =================
   أرقام حقيقية فقط: قياسات فتح الواجهة من متصفحات الزوار والطلاب
   (مجهولة الهوية)، جلسات نشطة من آخر ظهور، مسبار زمن قاعدة البيانات،
   طابور الإشعارات والبريد، وأحجام الجداول. استهلاك موارد الخادم
   وشبكة التوصيل تديره الاستضافة ولا يظهر من داخل المنصة. */
function PerfMonitor(props: { token?: string }) {
  const q = useQuery({
    queryKey: ["admin-perf", props.token ?? ""],
    queryFn: () => api.adminPerfOverview({ token: props.token }),
    refetchInterval: 30000,
  });
  if (q.isPending) {
    return <p className="mt-4 font-black text-[var(--dim)]" role="status">جارٍ قياس الأداء…</p>;
  }
  if (q.error || !q.data) {
    return <div className="mt-4"><ErrorNote error={q.error ?? new Error("تعذّر تحميل مراقبة الأداء.")} /></div>;
  }
  const d = q.data;
  const sec = (ms: number | null) => ms === null ? "لا عينات بعد" : `${(ms / 1000).toFixed(2)} ث`;
  const cards: [string, string][] = [
    [sec(d.entry.avgMs24h), `متوسط ظهور واجهة الدخول (24 ساعة · ${d.entry.samples24h} قياس)`],
    [sec(d.entry.p95Ms24h), "95% من الزيارات ظهرت خلال (24 ساعة)"],
    [sec(d.entry.platformAvgMs24h), "متوسط تحميل بيانات المنصة بعد الدخول"],
    [`${d.dbProbeMs}ms`, "زمن مسبار قاعدة البيانات الآن"],
    [String(d.activity.activeSessions15m), "جلسة نشطة (آخر 15 دقيقة)"],
    [String(d.activity.activeSessions24h), "جلسة نشطة (24 ساعة)"],
    [String(d.activity.totalUsers), `حساب مسجل (${d.activity.students} طالب · ${d.activity.teachers} معلم)`],
    [String(d.activity.newUsers7d), "حساب جديد (7 أيام)"],
    [String(d.activity.activeSubscriptions), "اشتراك مفعّل حاليًا"],
    [String(d.activity.pendingPayments), "دفعة بانتظار المراجعة"],
    [String(d.deliveries24h.failed), "إشعار/بريد فاشل (24 ساعة)"],
    [String(d.deliveries24h.queuedTotal), "رسالة في طابور الانتظار الآن"],
    [String(d.security24h.failedLogins), "محاولة دخول فاشلة (24 ساعة)"],
    [sec(d.entry.avgMs7d), `متوسط ظهور الواجهة (7 أيام · ${d.entry.samples7d} قياس)`],
  ];
  return (
    <div className="mt-4 grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="font-black">الأداء والاستقرار — أرقام فعلية من المنصة</h3>
        <span className="text-sm font-bold text-[var(--dim)]">
          آخر قياس: {new Date(d.generatedAt).toLocaleString("ar-SD")}
        </span>
        <button type="button" onClick={() => void q.refetch()} disabled={q.isFetching}
          className="ms-auto inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-2 font-black transition active:scale-95">
          <RefreshCw size={16} className={q.isFetching ? "animate-spin" : ""} /> تحديث القياس
        </button>
      </div>
      {d.entry.samples24h === 0 && (
        <p className={warnCls} role="status">
          لا قياسات فتح واجهة بعد في آخر 24 ساعة؛ ستظهر الأرقام تلقائيًا مع أول زيارات حقيقية للرابط العام.
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {cards.map(([v, l]) => (
          <div key={l} className="rounded-[20px] border-2 border-[var(--border)] bg-[var(--surface)] p-4 text-center">
            <p className="text-2xl font-black text-[var(--good)]">{v}</p>
            <p className="text-sm font-bold text-[var(--dim)]">{l}</p>
          </div>
        ))}
      </div>
      {d.alerts.length > 0 && (
        <section className="rounded-[24px] border-2 border-[var(--coral)] bg-[var(--amber-soft)] p-5"
          aria-label="تنبيهات الأداء">
          <h3 className="flex items-center gap-2 font-black">
            <AlertTriangle size={19} /> تنبيهات أداء واستقرار
          </h3>
          <ul className="mt-2 grid gap-1.5 font-bold leading-relaxed">
            {d.alerts.map((a) => <li key={a}>• {a}</li>)}
          </ul>
        </section>
      )}
      <section className={cardCls} aria-label="حالة الخدمات الخارجية">
        <h3 className="font-black">الخدمات الخارجية</h3>
        <ul className="mt-2 grid gap-1.5 font-bold leading-relaxed">
          <li>البريد (Brevo): {d.services.emailState === "connected" ? "متصل ومختبر بإرسال فعلي" : d.services.emailNoteAr || d.services.emailState}</li>
          <li>قناة واتساب العامة: رابط رسمي للإعلانات والنشر يدوي من تطبيق واتساب — لا بوت واتساب خاص في المنصة.</li>
          <li>الإشعارات آخر 24 ساعة: {d.deliveries24h.delivered} داخل المنصة · {d.deliveries24h.sent} مرسلة خارجيًا · {d.deliveries24h.failed} فاشلة · {d.deliveries24h.queued} في الانتظار.</li>
        </ul>
      </section>
      <section className={cardCls} aria-label="أحجام جداول قاعدة البيانات">
        <h3 className="font-black">أحجام الجداول الساخنة</h3>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {d.tables.map((t) => (
            <p key={t.name} className="flex items-baseline justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 font-bold">
              <span className="en text-sm">{t.name}</span>
              <strong>{t.rows.toLocaleString("ar-SD")} صف</strong>
            </p>
          ))}
        </div>
        <p className="mt-3 text-sm font-bold leading-relaxed text-[var(--dim)]">
          الاستعلامات محصورة بنطاق كل طالب ومفهرسة، والقوائم الطويلة محدودة بالأحدث.
          توزيع الحمل وشبكة التوصيل وموارد الخادم تديرها الاستضافة؛ عند نمو الطلاب
          بآلاف المتزامنين تكون الخطوة التالية ترقية الاستضافة وقاعدة البيانات،
          وستنبهك هذه اللوحة قبلها من أزمنة الفتح والمسبار.
        </p>
      </section>
    </div>
  );
}

/* ================= BAASHMOHANDIS SECURITY MONITOR ================= */
type AdminOverview = ApiResponse<typeof api, "adminSecurityOverview">;
type AdminRefund = ApiResponse<typeof api, "adminGetRefunds">["refunds"][number];

export function SecurityAdmin(props: { token?: string; platform: Platform }) {
  const qc = useQueryClient();
  const overviewQ = useQuery({
    queryKey: ["admin-security", props.token ?? ""],
    queryFn: () => api.adminSecurityOverview({ token: props.token }),
  });
  const overview: AdminOverview | undefined = overviewQ.data;
  const perms = overview?.permissions ?? props.platform.me?.permissions ?? [];
  // أسماء صلاحيات قديمة في تبويبات هذه الصفحة تُترجم للصلاحية الدقيقة
  // نفس ترجمة الخادم، حتى تظهر التبويبات للموظف المخول لا للمالك فقط.
  const LEGACY: Record<string, string> = {
    refunds: "finance.approve", policies: "content.update",
    staff: "staff.update", data_requests: "support.update",
    backup: "security.export",
  };
  const can = (p: string) => props.platform.isOwner
    || perms.includes(LEGACY[p] ?? p);
  const [tab, setTab] = useState<"monitor" | "perf" | "refunds" | "policies" | "staff" | "data" | "backup">("monitor");
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState("");
  const invalidate = () => { void qc.invalidateQueries(); };
  const done = (noteAr: string) => { setNote(noteAr); setFormError(""); invalidate(); };

  const refundsQ = useQuery({
    queryKey: ["admin-refunds", props.token ?? ""],
    queryFn: () => api.adminGetRefunds({ token: props.token }),
    enabled: can("refunds"),
  });
  const policiesQ = useQuery({
    queryKey: ["policies", props.token ?? ""],
    queryFn: () => api.getPolicies({ token: props.token }),
    enabled: can("policies"),
  });

  const [refundDraft, setRefundDraft] = useState<Record<string, {
    verified: string; refunded: string; reason: string; note: string;
    proof: { name: string; base64: string; mime: string } | null;
  }>>({});
  const refundMut = useMutation({
    mutationFn: (a: { refund: AdminRefund; status: "under_review" | "verified" | "processing" | "refunded" | "rejected" }) => {
      const d = refundDraft[a.refund.id];
      return api.adminUpdateRefund({
        token: props.token, refundId: a.refund.id, status: a.status,
        verifiedTransferred: d?.verified ? parseAmount(d.verified) : null,
        refundedAmount: d?.refunded ? parseAmount(d.refunded) : null,
        rejectReason: d?.reason ?? "", adminNote: d?.note ?? "",
        proofName: d?.proof?.name ?? "", proofBase64: d?.proof?.base64 ?? "",
        proofMime: d?.proof?.mime ?? "",
      });
    },
    onSuccess: (r) => done(r.noteAr),
  });

  const [staffDraft, setStaffDraft] = useState<Record<string, { role: string; reason: string }>>({});
  const staffMut = useMutation({
    mutationFn: (a: { userId: string; role: string; active: boolean; reason: string }) =>
      api.adminSetStaffRole({
        token: props.token, userId: a.userId,
        role: a.role as "" | "super_admin" | "admin" | "academic_manager" | "finance_manager" | "exam_manager" | "certificate_manager" | "support_agent" | "content_manager",
        active: a.active, reason: a.reason,
      }),
    onSuccess: (r) => done(r.noteAr),
  });

  const [policyDraft, setPolicyDraft] = useState<Record<string, {
    titleAr: string; summaryAr: string; bodyAr: string; version: string; requiresAck: boolean;
  }>>({});
  const policyMut = useMutation({
    mutationFn: (key: string) => {
      const d = policyDraft[key]!;
      return api.adminSavePolicyDoc({ token: props.token, key, ...d });
    },
    onSuccess: (r) => done(r.noteAr),
  });

  const [dataDraft, setDataDraft] = useState<Record<string, string>>({});
  const dataMut = useMutation({
    mutationFn: (a: { requestId: string; decision: "under_review" | "approved" | "rejected" | "completed" }) =>
      api.adminDecideDataRequest({
        token: props.token, requestId: a.requestId, decision: a.decision,
        note: dataDraft[a.requestId] ?? "",
      }),
    onSuccess: (r) => done(r.noteAr),
  });

  const backupMut = useMutation({
    mutationFn: () => api.adminExportBackup({ token: props.token }),
    onSuccess: (r) => {
      downloadText(r.filename, r.json);
      done(`نُزّلت النسخة الاحتياطية: ${r.tablesCount} جدولًا و${r.rowsCount.toLocaleString("ar-SD")} صفًا، بصمتها ${r.checksum.slice(0, 16)}… احفظها مشفرة في مكان منفصل وآمن، فهي تحتوي بيانات الطلاب.`);
    },
  });
  const [verifyNote, setVerifyNote] = useState("");
  const verifyMut = useMutation({
    mutationFn: (json: string) => api.adminVerifyBackup({ token: props.token, backupJson: json }),
    onSuccess: (r) => { setVerifyNote(r.noteAr); invalidate(); },
  });

  if (overviewQ.isPending) {
    return <p className="pt-6 font-black text-[var(--dim)]">جارٍ تحميل مراقبة الأمان…</p>;
  }
  if (overviewQ.error || !overview) {
    return (
      <div className="pt-5">
        <ErrorNote error={overviewQ.error ?? new Error("تعذّر تحميل مراقبة الأمان.")} />
      </div>
    );
  }

  const tabs: { id: typeof tab; label: string; show: boolean; badge?: number }[] = [
    { id: "monitor", label: "مراقبة الأمان", show: true },
    { id: "perf", label: "الأداء والاستقرار", show: true },
    { id: "refunds", label: "استرداد المبلغ الزائد", show: can("refunds"), badge: overview.counts.pendingRefunds },
    { id: "policies", label: "إدارة السياسات", show: can("policies") },
    { id: "staff", label: "الموظفون والصلاحيات", show: can("staff") },
    { id: "data", label: "طلبات حقوق البيانات", show: can("data_requests"), badge: overview.counts.pendingDataRequests },
    { id: "backup", label: "النسخ الاحتياطي", show: can("backup") },
  ];
  const anyError = refundMut.error ?? staffMut.error ?? policyMut.error
    ?? dataMut.error ?? backupMut.error ?? verifyMut.error;

  return (
    <div className="mt-4">
      <h2 className="flex flex-wrap items-center gap-2.5 text-2xl font-black">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--board)] text-white">
          <ShieldCheck size={22} />
        </span>
        <span className="en text-xl">BAASHMOHANDIS SECURITY MONITOR</span>
      </h2>
      <p className="mt-1 text-[var(--dim)]">
        دورك: <strong className="text-[var(--text)]">{overview.roleAr}</strong> —
        ترى وتعمل في نطاق صلاحيات دورك فقط، وكل عملية حساسة مسجلة باسمك وتوقيتها.
      </p>
      {note && <p className={successCls} role="status"><Check size={18} /> {note}</p>}
      {verifyNote && <p className={successCls} role="status"><Check size={18} /> {verifyNote}</p>}
      {formError && <p className={warnCls} role="alert">{formError}</p>}
      <ErrorNote error={anyError} />

      <nav className="mt-4 flex flex-wrap gap-2" aria-label="أقسام مراقبة الأمان">
        {tabs.filter((t) => t.show).map((t) => (
          <button key={t.id} type="button" aria-current={tab === t.id ? "page" : undefined}
            onClick={() => setTab(t.id)}
            className={`relative min-h-12 rounded-full px-5 py-2.5 font-black transition active:scale-95 ${
              tab === t.id
                ? "bg-[var(--board)] text-white shadow-[0_3px_0_rgba(0,0,0,.28)]"
                : "border-2 border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}>
            {t.label}
            {t.badge ? (
              <span className="absolute -top-2 -end-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-[var(--coral)] px-1.5 text-xs font-black text-white">
                {t.badge}
              </span>
            ) : null}
          </button>
        ))}
      </nav>

      {tab === "perf" && <PerfMonitor token={props.token} />}

      {tab === "monitor" && (
        <div className="mt-4 grid gap-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              [overview.counts.failedLogins24h, "دخول فاشل (24 ساعة)"],
              [overview.counts.failedLogins7d, "دخول فاشل (7 أيام)"],
              [overview.counts.activeSessions, "جلسة نشطة"],
              [overview.counts.unauthorized24h, "وصول مرفوض (24 ساعة)"],
              [overview.counts.staffCount, "موظف بصلاحية"],
              [overview.counts.pendingRefunds, "استرداد بانتظار المعالجة"],
              [overview.counts.pendingDataRequests, "طلب بيانات معلّق"],
            ].map(([v, l]) => (
              <div key={l} className="rounded-[20px] border-2 border-[var(--border)] bg-[var(--surface)] p-4 text-center">
                <p className="text-2xl font-black text-[var(--good)]">{v}</p>
                <p className="text-sm font-bold text-[var(--dim)]">{l}</p>
              </div>
            ))}
          </div>
          {overview.alerts.length > 0 && (
            <section className="rounded-[24px] border-2 border-[var(--coral)] bg-[var(--amber-soft)] p-5"
              aria-label="تنبيهات أمنية">
              <h3 className="flex items-center gap-2 font-black">
                <AlertTriangle size={19} /> تنبيهات تحتاج انتباهك
              </h3>
              <ul className="mt-2 grid gap-1.5 font-bold leading-relaxed">
                {overview.alerts.map((a) => <li key={a}>• {a}</li>)}
              </ul>
            </section>
          )}
          <section className={cardCls} aria-label="أحداث الأمان الأخيرة">
            <h3 className="font-black">أحداث الأمان الأخيرة في نطاق دورك</h3>
            <div className="mt-3 grid gap-2">
              {overview.events.map((e, i) => (
                <article key={`${e.createdAt}-${i}`}
                  className="flex flex-wrap items-baseline gap-x-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-black ${
                    e.severity === "critical" ? "bg-[var(--coral)] text-white"
                    : e.severity === "warning" ? "bg-[var(--amber-soft)]" : "bg-[var(--good-soft)]"}`}>
                    {e.severity === "critical" ? "حرج" : e.severity === "warning" ? "تنبيه" : "عادي"}
                  </span>
                  <p className="font-black">{e.summary || e.kind}</p>
                  {e.userName && <p className="text-sm font-bold">{e.userName}</p>}
                  {e.actor && <p className="text-sm text-[var(--dim)]" dir="ltr">{e.actor}</p>}
                  {e.details && <p className="w-full text-sm text-[var(--dim)]">{e.details}</p>}
                  <p className="ms-auto text-xs font-bold text-[var(--dim)]">{fmtDateTimeSec(e.createdAt)}</p>
                </article>
              ))}
              {overview.events.length === 0 && (
                <p className="font-bold text-[var(--dim)]">لا أحداث أمان مسجلة بعد في نطاق دورك.</p>
              )}
            </div>
          </section>
        </div>
      )}

      {tab === "refunds" && can("refunds") && (
        <div className="mt-4 grid gap-3">
          <p className="leading-relaxed text-[var(--dim)]">
            راجع كل طلب: تحقق من التحويل، ثم اعتمد، ثم نفّذ التحويل يدويًا بالطريقة
            المتاحة، ثم أكّد «تم الاسترداد» مع إثباته إن توفر. لا يُدّعى استرداد لم يتم،
            ولا يُسترد المبلغ نفسه مرتين.
          </p>
          <ErrorNote error={refundsQ.error} />
          {(refundsQ.data?.refunds ?? []).map((r) => {
            const d = refundDraft[r.id] ?? { verified: "", refunded: "", reason: "", note: "", proof: null };
            const setD = (patch: Partial<typeof d>) =>
              setRefundDraft({ ...refundDraft, [r.id]: { ...d, ...patch } });
            const terminal = r.status === "refunded" || r.status === "rejected";
            return (
              <article key={r.id} className={`${cardCls} !p-4`}>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-black">{r.userName}</p>
                  <span className="text-sm text-[var(--dim)]" dir="ltr">{r.userEmail}</span>
                  <span className="rounded-full bg-black/5 px-2.5 py-0.5 text-xs font-black dark:bg-white/10">
                    {REFUND_STATUS_AR[r.status] ?? r.status}
                  </span>
                  <span className="text-sm text-[var(--dim)]">
                    {r.level} · فاتورة {r.invoiceNumber} · {fmtDateTimeSec(r.createdAt)}
                  </span>
                </div>
                <dl className="mt-2 grid gap-1.5 text-sm sm:grid-cols-4">
                  <div><dt className="font-bold text-[var(--dim)]">المستحق وقت الشراء</dt>
                    <dd className="font-black">{money(r.dueAmount, r.currency)}</dd></div>
                  <div><dt className="font-bold text-[var(--dim)]">المحوَّل (ادعاء الطالب)</dt>
                    <dd className="font-black">{money(r.claimedTransferred, r.currency)}</dd></div>
                  <div><dt className="font-bold text-[var(--dim)]">المتحقق منه</dt>
                    <dd className="font-black">{money(r.verifiedTransferred, r.currency)}</dd></div>
                  <div><dt className="font-bold text-[var(--dim)]">الزائد / المسترد</dt>
                    <dd className="font-black text-[var(--good)]">
                      {money(r.excessAmount, r.currency)}
                      {r.refundedAmount !== null ? ` / ${money(r.refundedAmount, r.currency)}` : ""}
                    </dd></div>
                </dl>
                <p className="mt-2 text-sm leading-relaxed">
                  <strong>بيانات الاسترداد:</strong> {r.contactInfo}
                  {r.transferReference ? <> · <strong>مرجع التحويل:</strong> <span dir="ltr">{r.transferReference}</span></> : null}
                  {r.reviewedBy ? <> · <strong>آخر مراجعة:</strong> <span dir="ltr">{r.reviewedBy}</span></> : null}
                </p>
                {r.rejectReason && <p className="mt-1 font-bold">سبب الرفض: {r.rejectReason}</p>}
                {r.adminNote && <p className="mt-1 text-sm font-bold">ملاحظة: {r.adminNote}</p>}
                <div className="mt-2 flex flex-wrap gap-3">
                  {r.proofUrl && (
                    <a href={r.proofUrl} target="_blank" rel="noreferrer"
                      className="font-black text-[var(--good)] underline">إثبات تحويل الطالب</a>
                  )}
                  {r.adminProofUrl && (
                    <a href={r.adminProofUrl} target="_blank" rel="noreferrer"
                      className="font-black text-[var(--good)] underline">إثبات الاسترداد</a>
                  )}
                </div>
                {r.proofUrl && (
                  <img src={r.proofUrl} alt={`إثبات تحويل ${r.userName}`}
                    className="mt-3 max-h-64 rounded-2xl border border-[var(--border)] object-contain" />
                )}
                {!terminal && (
                  <div className="mt-3 grid gap-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label><span className={labelCls}>المبلغ المتحقق منه فعليًا ({r.currency})</span>
                        <input inputMode="numeric" dir="ltr" value={d.verified}
                          aria-label={`المبلغ المتحقق منه لطلب ${r.userName}`}
                          onChange={(e) => setD({ verified: cleanAmountInput(e.target.value) })}
                          placeholder={String(r.claimedTransferred)} className={inputCls} /></label>
                      <label><span className={labelCls}>المبلغ المسترد فعليًا ({r.currency})</span>
                        <input inputMode="numeric" dir="ltr" value={d.refunded}
                          aria-label={`المبلغ المسترد لطلب ${r.userName}`}
                          onChange={(e) => setD({ refunded: cleanAmountInput(e.target.value) })}
                          placeholder={String(r.excessAmount)} className={inputCls} /></label>
                      <label><span className={labelCls}>سبب الرفض (عند الرفض)</span>
                        <input value={d.reason} aria-label={`سبب رفض طلب ${r.userName}`}
                          onChange={(e) => setD({ reason: e.target.value })} className={inputCls} /></label>
                      <label><span className={labelCls}>ملاحظة للطالب</span>
                        <input value={d.note} aria-label={`ملاحظة لطلب ${r.userName}`}
                          onChange={(e) => setD({ note: e.target.value })} className={inputCls} /></label>
                    </div>
                    <label><span className={labelCls}>إثبات تنفيذ الاسترداد (صورة اختيارية)</span>
                      <input type="file" accept="image/jpeg,image/png,image/webp"
                        aria-label={`إثبات استرداد ${r.userName}`}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) readFileAsBase64(file, (f) => setD({ proof: f }), setFormError);
                        }} className={inputCls} /></label>
                    {d.proof && <p className="text-sm font-bold">المرفق: {d.proof.name}</p>}
                    <div className="flex flex-wrap gap-2">
                      {r.status === "new" && (
                        <button type="button" disabled={refundMut.isPending}
                          onClick={() => refundMut.mutate({ refund: r, status: "under_review" })}
                          className={btnGhost}>بدء المراجعة</button>
                      )}
                      {(r.status === "new" || r.status === "under_review") && (
                        <button type="button" disabled={refundMut.isPending}
                          onClick={() => refundMut.mutate({ refund: r, status: "verified" })}
                          className={btnPrimary}>تم التحقق واعتماد الاسترداد</button>
                      )}
                      {r.status === "verified" && (
                        <button type="button" disabled={refundMut.isPending}
                          onClick={() => refundMut.mutate({ refund: r, status: "processing" })}
                          className={btnPrimary}>قيد تنفيذ الاسترداد</button>
                      )}
                      {r.status === "processing" && (
                        <button type="button" disabled={refundMut.isPending}
                          onClick={() => refundMut.mutate({ refund: r, status: "refunded" })}
                          className={btnPrimary}>تأكيد: تم الاسترداد فعليًا</button>
                      )}
                      <button type="button" disabled={refundMut.isPending}
                        onClick={() => {
                          if (!d.reason.trim()) {
                            setFormError("اكتب سبب الرفض حتى يصل الطالب بوضوح.");
                            return;
                          }
                          setFormError("");
                          refundMut.mutate({ refund: r, status: "rejected" });
                        }}
                        className="inline-flex min-h-12 items-center gap-1.5 rounded-2xl bg-[var(--coral)] px-5 py-2.5 font-black text-white transition active:scale-95 disabled:opacity-60">
                        <X size={16} /> رفض مع السبب
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
          {!refundsQ.isPending && (refundsQ.data?.refunds ?? []).length === 0 && (
            <p className="font-bold text-[var(--dim)]">لا طلبات استرداد مبلغ زائد بعد.</p>
          )}
        </div>
      )}

      {tab === "policies" && can("policies") && (
        <div className="mt-4 grid gap-3">
          <p className="leading-relaxed text-[var(--dim)]">
            عدّل نصوص السياسات وإصداراتها دون تعديل الكود. رفع رقم الإصدار لوثيقة
            تتطلب إقرارًا يطلب إقرارًا جديدًا من الطلاب عند دخولهم. هذه نصوص تشغيلية
            للمنصة ولا تُقدَّم كاعتماد قانوني؛ يُنصح بمراجعتها قانونيًا قبل الاعتماد النهائي.
          </p>
          <ErrorNote error={policiesQ.error} />
          {(policiesQ.data?.policies ?? []).map((doc) => {
            const d = policyDraft[doc.key] ?? {
              titleAr: doc.titleAr, summaryAr: doc.summaryAr, bodyAr: doc.bodyAr,
              version: doc.version, requiresAck: doc.requiresAck,
            };
            const setD = (patch: Partial<typeof d>) =>
              setPolicyDraft({ ...policyDraft, [doc.key]: { ...d, ...patch } });
            return (
              <article key={doc.key} className={`${cardCls} !p-4`}>
                <p className="font-black">{doc.titleAr}
                  <span className="ms-2 text-sm font-bold text-[var(--dim)]">
                    إصدار حالي {doc.version} · آخر تحديث {fmtDateTimeSec(doc.updatedAt)}
                  </span>
                </p>
                <div className="mt-3 grid gap-3">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label><span className={labelCls}>العنوان</span>
                      <input value={d.titleAr} aria-label={`عنوان ${doc.titleAr}`}
                        onChange={(e) => setD({ titleAr: e.target.value })} className={inputCls} /></label>
                    <label><span className={labelCls}>رقم الإصدار</span>
                      <input value={d.version} dir="ltr" aria-label={`إصدار ${doc.titleAr}`}
                        onChange={(e) => setD({ version: e.target.value })} className={inputCls} /></label>
                    <label className="flex cursor-pointer items-center gap-3 self-end pb-2 font-black">
                      <input type="checkbox" checked={d.requiresAck}
                        aria-label={`تتطلب إقرار الطالب: ${doc.titleAr}`}
                        onChange={(e) => setD({ requiresAck: e.target.checked })}
                        className="h-6 w-6 accent-[#15803d]" />
                      تتطلب إقرار الطالب
                    </label>
                  </div>
                  <label><span className={labelCls}>الملخص الواضح قبل الإقرار</span>
                    <textarea rows={2} value={d.summaryAr} aria-label={`ملخص ${doc.titleAr}`}
                      onChange={(e) => setD({ summaryAr: e.target.value })} className={inputCls} /></label>
                  <label><span className={labelCls}>النص الكامل</span>
                    <textarea rows={8} value={d.bodyAr} aria-label={`نص ${doc.titleAr}`}
                      onChange={(e) => setD({ bodyAr: e.target.value })} className={inputCls} /></label>
                  <button type="button" disabled={policyMut.isPending}
                    onClick={() => {
                      setPolicyDraft({ ...policyDraft, [doc.key]: d });
                      policyMut.mutate(doc.key);
                    }}
                    className={`${btnPrimary} justify-self-start`}>
                    {policyMut.isPending ? "جارٍ الحفظ…" : `حفظ ${doc.titleAr}`}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {tab === "staff" && can("staff") && (
        <div className="mt-4 grid gap-4">
          <p className="leading-relaxed text-[var(--dim)]">
            كل دور يرى ويعمل في نطاقه فقط: المالية للمدفوعات والاسترداد، والدعم للشكاوى
            وطلبات البيانات دون بيانات دفع، والمحتوى للسياسات والمحتوى دون حسابات أو
            مدفوعات، والأكاديمي للامتحانات. منح أي دور يُلزم صاحبه بـ MFA، والتعطيل
            فوري وينهي جلساته. لا أحد يغيّر صلاحياته بنفسه، ومنح Super Admin للمالك فقط.
          </p>
          <section className={cardCls} aria-label="الموظفون الحاليون">
            <h3 className="flex items-center gap-2 font-black"><UserCog size={18} /> الموظفون الحاليون</h3>
            <div className="mt-3 grid gap-2.5">
              {overview.staff.map((s) => (
                <article key={s.userId}
                  className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="font-black">{s.name}
                      <span className={`ms-2 rounded-full px-2.5 py-0.5 text-xs font-black ${
                        s.active ? "bg-[var(--good-soft)] text-[var(--good)]" : "bg-[var(--amber-soft)]"}`}>
                        {s.active ? "مفعّل" : "معطّل"}
                      </span>
                    </p>
                    <p className="text-sm text-[var(--dim)]">
                      <span dir="ltr">{s.email}</span> · {s.roleAr} ·
                      MFA {s.mfaEnabled ? "مفعّلة" : "إلزامية بالرمز عند الدخول"} ·
                      آخر تحديث {fmtDateTimeSec(s.updatedAt)}
                    </p>
                  </div>
                  {s.active ? (
                    <button type="button" disabled={staffMut.isPending}
                      onClick={() => staffMut.mutate({
                        userId: s.userId, role: s.role, active: false,
                        reason: "تعطيل فوري من مراقبة الأمان",
                      })}
                      className="inline-flex min-h-12 items-center gap-1.5 rounded-2xl border-2 border-[var(--coral)] px-4 py-2 font-black text-[var(--coral)] transition active:scale-95 disabled:opacity-60">
                      تعطيل فورًا
                    </button>
                  ) : (
                    <button type="button" disabled={staffMut.isPending}
                      onClick={() => staffMut.mutate({
                        userId: s.userId, role: s.role, active: true,
                        reason: "إعادة تفعيل من مراقبة الأمان",
                      })} className={btnGhost}>
                      إعادة تفعيل
                    </button>
                  )}
                </article>
              ))}
              {overview.staff.length === 0 && (
                <p className="font-bold text-[var(--dim)]">
                  لا موظفون بصلاحيات بعد. امنح دورًا من قائمة المستخدمين أسفله.
                </p>
              )}
            </div>
          </section>
          <section className={cardCls} aria-label="منح دور لمستخدم">
            <h3 className="font-black">منح أو تغيير دور مستخدم</h3>
            <div className="mt-3 grid gap-2.5">
              {overview.users.map((u) => {
                const d = staffDraft[u.id] ?? { role: u.staffRole, reason: "" };
                const setD = (patch: Partial<typeof d>) =>
                  setStaffDraft({ ...staffDraft, [u.id]: { ...d, ...patch } });
                return (
                  <article key={u.id}
                    className="grid gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
                    <p className="font-black">{u.name}
                      <span className="ms-2 text-sm font-bold text-[var(--dim)]" dir="ltr">{u.email}</span>
                      <span className="ms-2 text-sm font-bold text-[var(--dim)]">
                        {u.role === "teacher" ? "معلم" : "طالب"}
                        {u.staffRole ? ` · دوره الحالي: ${STAFF_ROLE_OPTIONS.find(([v]) => v === u.staffRole)?.[1] ?? u.staffRole}` : ""}
                      </span>
                    </p>
                    <div className="grid gap-2.5 sm:grid-cols-[1fr_1fr_auto]">
                      <label><span className={labelCls}>الدور الإداري</span>
                        <select value={d.role} aria-label={`دور ${u.name}`}
                          onChange={(e) => setD({ role: e.target.value })} className={inputCls}>
                          {STAFF_ROLE_OPTIONS
                            .filter(([v]) => v !== "super_admin" || props.platform.isOwner)
                            .map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                        </select></label>
                      <label><span className={labelCls}>سبب المنح أو التغيير</span>
                        <input {...FIELDS.adminSetStaffRole.reason} value={d.reason} aria-label={`سبب تغيير دور ${u.name}`}
                          onChange={(e) => setD({ reason: e.target.value })} className={inputCls} /></label>
                      <button type="button" disabled={staffMut.isPending}
                        onClick={() => staffMut.mutate({
                          userId: u.id, role: d.role, active: true, reason: d.reason,
                        })}
                        className={`${btnPrimary} self-end`}>
                        حفظ الدور
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {tab === "data" && can("data_requests") && (
        <div className="mt-4 grid gap-3">
          <p className="leading-relaxed text-[var(--dim)]">
            طلبات تصحيح البيانات وحذف الحسابات. اعتماد الحذف يُجهّل هوية الحساب ويلغي
            جلساته فورًا، وتبقى السجلات المالية مجهّلة للالتزامات المحاسبية.
          </p>
          {overview.dataRequests.map((r) => (
            <article key={r.id} className={`${cardCls} !p-4`}>
              <p className="font-black">
                {r.kind === "deletion" ? "حذف حساب وبيانات" : "تصحيح بيانات"} — {r.userName}
                <span className="ms-2 rounded-full bg-black/5 px-2.5 py-0.5 text-xs font-black dark:bg-white/10">
                  {DATA_REQUEST_STATUS_AR[r.status] ?? r.status}
                </span>
              </p>
              <p className="mt-1 text-sm text-[var(--dim)]">
                <span dir="ltr">{r.userEmail}</span> · {fmtDateTimeSec(r.createdAt)}
                {r.handledBy ? <> · عالجه <span dir="ltr">{r.handledBy}</span></> : null}
              </p>
              <p className="mt-2 leading-relaxed">{r.details}</p>
              {r.adminNote && <p className="mt-1 text-sm font-bold">ملاحظة الإدارة: {r.adminNote}</p>}
              {!["completed", "rejected"].includes(r.status) && (
                <div className="mt-3 grid gap-2.5">
                  <label><span className={labelCls}>ملاحظة للطالب</span>
                    <input {...FIELDS.adminDecideDataRequest.note} value={dataDraft[r.id] ?? ""} aria-label={`ملاحظة لطلب ${r.userName}`}
                      onChange={(e) => setDataDraft({ ...dataDraft, [r.id]: e.target.value })}
                      className={inputCls} /></label>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={dataMut.isPending}
                      onClick={() => dataMut.mutate({ requestId: r.id, decision: "under_review" })}
                      className={btnGhost}>قيد المراجعة</button>
                    <button type="button" disabled={dataMut.isPending}
                      onClick={() => dataMut.mutate({
                        requestId: r.id,
                        decision: r.kind === "deletion" ? "approved" : "completed",
                      })}
                      className={btnPrimary}>
                      {r.kind === "deletion" ? "اعتماد وتنفيذ الحذف" : "اكتمل التصحيح"}
                    </button>
                    <button type="button" disabled={dataMut.isPending}
                      onClick={() => dataMut.mutate({ requestId: r.id, decision: "rejected" })}
                      className="inline-flex min-h-12 items-center gap-1.5 rounded-2xl bg-[var(--coral)] px-5 py-2.5 font-black text-white transition active:scale-95 disabled:opacity-60">
                      <X size={16} /> رفض
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}
          {overview.dataRequests.length === 0 && (
            <p className="font-bold text-[var(--dim)]">لا طلبات حقوق بيانات بعد.</p>
          )}
        </div>
      )}

      {tab === "backup" && can("backup") && (
        <div className="mt-4 grid gap-4">
          <section className={cardCls} aria-label="النسخ الاحتياطي">
            <h3 className="flex items-center gap-2 font-black"><Download size={18} /> النسخ الاحتياطي والاستعادة</h3>
            <p className="mt-2 leading-relaxed text-[var(--dim)]">
              صدّر نسخة JSON من قاعدة البيانات ببصمة تحقق (SHA-256) واحفظها مشفرة في
              مكان منفصل وآمن بعيدًا عن المنصة، وكرر ذلك دوريًا. النسخة تستبعد أسرار
              الخدمات (مفاتيح Brevo وواتساب) والجلسات ورموز التحقق، فلا تتسرب معها.
              اختبر سلامة أي نسخة هنا قبل الاعتماد عليها؛ الاستعادة الفعلية على
              البيانات الحالية تتم عبر إدارة الاستضافة ولا تُطبق من هذه الصفحة حتى
              لا تُستبدل بيانات الطلاب الحالية بالخطأ.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button type="button" disabled={backupMut.isPending}
                onClick={() => backupMut.mutate()} className={btnPrimary}>
                <Download size={17} />
                {backupMut.isPending ? "جارٍ التصدير…" : "تصدير نسخة احتياطية الآن"}
              </button>
              <label className={`${btnGhost} cursor-pointer`}>
                <Upload size={16} /> اختبار سلامة نسخة محفوظة
                <input type="file" accept="application/json,.json" className="hidden"
                  aria-label="ملف النسخة الاحتياطية للتحقق"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    void file.text().then((text) => verifyMut.mutate(text));
                  }} />
              </label>
            </div>
            {verifyMut.isPending && <p className="mt-3 font-black text-[var(--dim)]">جارٍ فحص النسخة…</p>}
          </section>
          <section className={cardCls} aria-label="سجل النسخ الاحتياطية">
            <h3 className="font-black">سجل النسخ واختبارات السلامة</h3>
            <div className="mt-3 grid gap-2">
              {overview.backups.map((b) => (
                <article key={b.id}
                  className="flex flex-wrap items-baseline gap-x-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5">
                  <p className="font-black">{b.kind === "export" ? "تصدير نسخة" : "اختبار سلامة"}</p>
                  <p className="text-sm text-[var(--dim)]">
                    {b.tablesCount} جدولًا · {b.rowsCount.toLocaleString("ar-SD")} صفًا ·
                    {(b.sizeBytes / 1024).toFixed(0)} كيلوبايت · بصمة{" "}
                    <span dir="ltr">{b.checksum.slice(0, 12)}…</span>
                  </p>
                  <p className="w-full text-sm text-[var(--dim)]">{b.note}</p>
                  <p className="ms-auto text-xs font-bold text-[var(--dim)]">
                    <span dir="ltr">{b.actor}</span> · {fmtDateTimeSec(b.createdAt)}
                  </p>
                </article>
              ))}
              {overview.backups.length === 0 && (
                <p className="font-bold text-[var(--dim)]">
                  لا نسخ مصدّرة مسجلة بعد. صدّر أول نسخة الآن واحفظها في مكان آمن منفصل.
                </p>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
