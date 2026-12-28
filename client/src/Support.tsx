import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check, Download, LifeBuoy, Mail, MessageCircle, Phone, Plus, RefreshCw,
  ScrollText, Search, Send, Trash2,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields";
import type { Actions } from "../../server/src/actions";
import {
  ErrorNote, btnGhost, btnPrimary, cardCls, inputCls, labelCls, successCls, warnCls,
} from "./ui";
import { PoliciesSection, PolicyAckGate } from "./Security";

const FIELDS = actionFields<typeof Actions>();

type ConsentState = NonNullable<ApiResponse<typeof api, "getConsentState">["state"]>;
type Ticket = ApiResponse<typeof api, "getSupportCenter">["tickets"][number];
type AdminSupport = ApiResponse<typeof api, "adminGetSupport">;

export const fmtDateTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("ar-SD", {
    timeZone: "Africa/Khartoum", dateStyle: "medium", timeStyle: "short",
  }) : "—";

export const EMAIL_STATUS_AR: Record<string, string> = {
  queued_no_official_email: "في الانتظار — البريد الرسمي للدعم لم يُدخل بعد، لم يُرسل بالبريد",
  queued_provider_unverified: "في الانتظار — Brevo غير مربوط بمفتاح صالح بعد، لم يُرسل بالبريد",
  queued_not_configured: "في الانتظار — Brevo غير مربوط بعد، لم يُرسل بالبريد",
  skipped_no_consent: "لم يُرسل بالبريد — الطالب أوقف إشعارات البريد",
  sent: "أُرسل بالبريد",
  failed: "فشل الإرسال بالبريد",
};

function downloadCsv(filename: string, header: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const content = "﻿" + [header, ...rows].map((r) => r.map(esc).join(",")).join("\n");
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

/* ================= نوافذ ما بعد التسجيل: إقرار المحتوى ثم السياسات =================
   الإقرار يُحفظ بنسخته وإصداره ولا يتكرر كل زيارة. */
export function ConsentGate(props: { token?: string }) {
  const qc = useQueryClient();
  const [ackChecked, setAckChecked] = useState(false);
  const [ackError, setAckError] = useState("");
  const stateQ = useQuery({
    queryKey: ["consent-state", props.token ?? ""],
    queryFn: () => api.getConsentState({ token: props.token }),
    enabled: Boolean(props.token),
  });
  const state: ConsentState | null = stateQ.data?.state ?? null;
  const invalidate = () => { void qc.invalidateQueries(); };
  const ackMut = useMutation({
    mutationFn: () => api.acknowledgeDisclaimer({
      token: props.token, version: state?.disclaimer.version ?? "1",
    }),
    onSuccess: invalidate,
  });

  if (!props.token || !state) return null;
  const showDisclaimer = state.disclaimer.needsAcknowledgement;
  if (!showDisclaimer) return <PolicyAckGate token={props.token} />;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 p-3 sm:items-center"
      role="dialog" aria-modal="true"
      aria-label="إقرار طبيعة المحتوى التعليمي">
      <div className="slide-in max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-[24px] border-2 border-[var(--border)] bg-[var(--surface)] p-5 pb-safe shadow-2xl">
        {showDisclaimer && (
          <>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--board)] text-[var(--chalk)]">
              <ScrollText size={24} />
            </span>
            <h2 className="mt-3 text-xl font-black leading-snug">
              إقرار وتعريف بطبيعة المحتوى التعليمي
            </h2>
            <div className="mt-3 max-h-[46dvh] overflow-y-auto whitespace-pre-line rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4 leading-relaxed">
              {state.disclaimer.text}
            </div>
            <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl border-2 border-[var(--border)] p-3.5 font-black">
              <input type="checkbox" checked={ackChecked}
                aria-label="أقر بأنني اطلعت على طبيعة المحتوى التعليمي وطريقة تقديم الدروس"
                onChange={(e) => { setAckChecked(e.target.checked); setAckError(""); }}
                className="mt-0.5 h-6 w-6 shrink-0 accent-[#15803d]" />
              أقر بأنني اطلعت على طبيعة المحتوى التعليمي وطريقة تقديم الدروس.
            </label>
            {ackError && <p className={warnCls} role="alert">{ackError}</p>}
            <button type="button" disabled={ackMut.isPending}
              onClick={() => {
                if (!ackChecked) {
                  setAckError("علّم مربع الإقرار أولًا حتى نسجل اطلاعك ونفتح لك الدراسة.");
                  return;
                }
                ackMut.mutate();
              }}
              className={`${btnPrimary} mt-4 w-full`}>
              {ackMut.isPending ? "جارٍ الحفظ…" : "متابعة إلى الدراسة"}
            </button>
            <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
              يُحفظ إقرارك مع نسخة النص وإصداره ({state.disclaimer.version}) وتاريخه، ولا يظهر
              لك في كل زيارة — فقط عند تحديث جوهري يستلزم اطلاعًا جديدًا.
            </p>
            <ErrorNote error={ackMut.error} />
          </>
        )}
      </div>
    </div>
  );
}

/* ================= تفضيلات التواصل والإشعارات ================= */
export function CommunicationPreferencesCard(props: { token?: string }) {
  const qc = useQueryClient();
  const stateQ = useQuery({
    queryKey: ["consent-state", props.token ?? ""],
    queryFn: () => api.getConsentState({ token: props.token }),
    enabled: Boolean(props.token),
  });
  const state = stateQ.data?.state ?? null;
  const [draft, setDraft] = useState<null | {
    whatsappEnabled: boolean; marketing: boolean; educational: boolean;
    emailOptIn: boolean; smsOptIn: boolean;
    announcementsOffers: boolean; subscriptionPayment: boolean;
  }>(null);
  const value = draft ?? (state ? {
    whatsappEnabled: state.whatsappEnabled,
    marketing: state.marketingPref,
    educational: state.educationalPref,
    emailOptIn: state.emailOptIn,
    smsOptIn: state.smsOptIn,
    announcementsOffers: state.announcementsOffers,
    subscriptionPayment: state.subscriptionPayment,
  } : null);
  const saveMut = useMutation({
    mutationFn: () => api.updateCommunicationPrefs({ token: props.token, ...value! }),
    onSuccess: () => { setDraft(null); void qc.invalidateQueries(); },
  });
  if (!state || !value) return null;
  const toggle = (key: keyof typeof value) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setDraft({ ...value, [key]: e.target.checked });
  const row = (key: keyof typeof value, label: string, hint: string, disabled = false) => (
    <label key={key}
      className={`flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5 ${disabled ? "opacity-55" : "cursor-pointer"}`}>
      <input type="checkbox" checked={value[key]} disabled={disabled} onChange={toggle(key)}
        className="mt-0.5 h-6 w-6 shrink-0 accent-[#15803d]" />
      <span><span className="block font-black">{label}</span>
        <span className="block text-sm text-[var(--dim)]">{hint}</span></span>
    </label>
  );
  return (
    <section className={cardCls} aria-label="تفضيلات التواصل والإشعارات">
      <h2 className="flex items-center gap-2 font-black">
        <MessageCircle size={18} /> تفضيلات التواصل والإشعارات
      </h2>
      <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
          {state.phone
            ? <>رقم الهاتف في حسابك: <span dir="ltr" className="font-bold">{state.phone}</span></>
            : "لا رقم هاتف في حسابك بعد."}
          {" "}إشعاراتك تصلك داخل المنصة وبالبريد الإلكتروني.
        </p>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
          إقرار طبيعة المحتوى التعليمي: {state.disclaimer.acknowledged
            ? `اطلعت عليه وسُجل بتاريخ ${fmtDateTime(state.disclaimer.acknowledgedAt)} (إصدار ${state.disclaimer.version})`
            : "لم يُسجل اطلاعك بعد"}.
        </p>
      </div>
      <div className="mt-3 grid gap-2.5">
        {row("subscriptionPayment", "إشعارات الاشتراك والدفع",
          "اعتماد الدفع وتفعيل الاشتراك وقرب الانتهاء والتجديد — داخل المنصة وبالبريد.")}
        {row("educational", "التحديثات التعليمية",
          "دروس وواجبات وامتحانات ونتائج تخص مستواك.")}
        {row("announcementsOffers", "الإعلانات والعروض",
          "كورسات جديدة وعروض المنصة وأخبارها.")}
        {row("marketing", "الرسائل التسويقية",
          "عروض وأخبار تعليمية اختيارية؛ إيقافها لا يؤثر في إشعارات حسابك.")}
        {row("emailOptIn", "إشعارات البريد الإلكتروني",
          "نسخة بريدية من إشعاراتك المهمة.")}
        {row("smsOptIn", "رسائل SMS",
          "تُفعَّل عند ربط مزود SMS فعليًا؛ حتى ذلك الحين إشعاراتك داخل المنصة وبالبريد.")}
      </div>
      <button type="button" disabled={saveMut.isPending || !draft}
        onClick={() => saveMut.mutate()} className={`${btnPrimary} mt-4`}>
        {saveMut.isPending ? "جارٍ الحفظ…" : "حفظ تفضيلات التواصل"}
      </button>
      {saveMut.isSuccess && !draft && (
        <p className={successCls} role="status">
          <Check size={20} className="text-[var(--good)]" strokeWidth={3} /> {saveMut.data.noteAr}
        </p>
      )}
      <ErrorNote error={saveMut.error} />
    </section>
  );
}

/* ================= بطاقة طلب دعم ================= */
function TicketCard(props: {
  ticket: Ticket; token?: string; admin?: boolean; children?: React.ReactNode;
}) {
  const t = props.ticket;
  const qc = useQueryClient();
  const [reply, setReply] = useState("");
  const [replyError, setReplyError] = useState("");
  const replyMut = useMutation({
    mutationFn: () => api.replySupportTicket({
      token: props.token, ticketId: t.id, body: reply,
    }),
    onSuccess: () => { setReply(""); void qc.invalidateQueries(); },
  });
  return (
    <article className="rounded-[20px] border-2 border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <p className="font-black">{t.subject}</p>
        <span className="rounded-full bg-[var(--sky-soft)] px-3 py-1 text-xs font-black">
          {t.statusAr}
        </span>
        <span className="en text-xs font-bold text-[var(--dim)]" dir="ltr">{t.reference}</span>
      </div>
      <p className="mt-1 text-sm font-bold text-[var(--dim)]">
        {t.typeLabel} · {fmtDateTime(t.createdAt)}
        {props.admin && <> · {t.studentName} (<span dir="ltr">{t.studentEmail}</span>) · حساب {t.accountRef}</>}
      </p>
      <p className="mt-2 whitespace-pre-line leading-relaxed">{t.details}</p>
      {t.attachmentName && (
        <p className="mt-2 text-sm font-bold">
          المرفق: {t.attachmentUrl
            ? <a href={t.attachmentUrl} target="_blank" rel="noreferrer" className="text-[var(--accent)] underline">{t.attachmentName}</a>
            : t.attachmentName}
        </p>
      )}
      {props.admin && (
        <p className="mt-2 text-sm font-bold text-[var(--dim)]">
          حالة البريد: {EMAIL_STATUS_AR[t.emailStatus] ?? t.emailStatus}
        </p>
      )}
      {t.messages.length > 1 && (
        <div className="mt-3 grid gap-2">
          {t.messages.slice(1).map((m) => (
            <div key={m.id} className={`rounded-2xl border border-[var(--border)] p-3 ${m.sender === "admin" ? "bg-[var(--good-soft)]" : "bg-[var(--bg)]"}`}>
              <p className="text-xs font-black text-[var(--dim)]">
                {m.sender === "admin" ? "إدارة الدعم" : m.authorName} · {fmtDateTime(m.createdAt)}
              </p>
              <p className="mt-1 whitespace-pre-line font-bold leading-relaxed">{m.body}</p>
            </div>
          ))}
        </div>
      )}
      {!props.admin && t.status !== "closed" && (
        <form className="mt-3" onSubmit={(e) => {
          e.preventDefault();
          if (reply.trim().length < 2) { setReplyError("اكتب ردك أولًا."); return; }
          setReplyError("");
          replyMut.mutate();
        }}>
          <label>
            <span className={labelCls}>ردك على إدارة الدعم</span>
            <textarea {...FIELDS.replySupportTicket.body} rows={2} value={reply}
              onChange={(e) => { setReply(e.target.value); setReplyError(""); }}
              placeholder="اكتب توضيحًا أو معلومة إضافية لفريق الدعم…"
              className={inputCls} />
          </label>
          {replyError && <p className={warnCls} role="alert">{replyError}</p>}
          <button type="submit" disabled={replyMut.isPending} className={`${btnGhost} mt-2`}>
            <Send size={16} /> {replyMut.isPending ? "جارٍ الإرسال…" : "إرسال الرد"}
          </button>
          {replyMut.isSuccess && (
            <p className={successCls} role="status">{replyMut.data.noteAr}</p>
          )}
          <ErrorNote error={replyMut.error} />
        </form>
      )}
      {props.children}
    </article>
  );
}

/* ================= بطاقة تواصل الدعم للطالب =================
   رقم الدعم وبريد الدعم فقط كما يرجعان من الخادم، قابلان للضغط،
   ولا تظهر البطاقة أصلًا إن لم تُدخل قيم بعد. */
export function SupportContactCard(props: { className?: string } = {}) {
  const contactQ = useQuery({
    queryKey: ["support-contact"],
    queryFn: () => api.getSupportContact({}),
    staleTime: 60000,
  });
  const phone = contactQ.data?.phone?.trim() ?? "";
  const email = contactQ.data?.email?.trim() ?? "";
  if (!phone && !email) return null;
  const telHref = `tel:${phone.replace(/[^\d+]/g, "")}`;
  const linkCls = "flex min-h-[56px] min-w-0 items-center gap-3 rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] px-4 py-3 font-black transition active:translate-y-[2px]";
  return (
    <section className={`${cardCls} ${props.className ?? ""}`} aria-label="تواصل الدعم">
      <h2 className="flex items-center gap-2 font-black">
        <LifeBuoy size={18} className="shrink-0 text-[var(--accent)]" /> تواصل مع الدعم
      </h2>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        {phone && (
          <a href={telHref} className={linkCls} aria-label={`الاتصال برقم الدعم ${phone}`}>
            <Phone size={20} className="shrink-0 text-[var(--good)]" />
            <span className="min-w-0">
              <span className="block text-sm font-bold text-[var(--dim)]">رقم الدعم</span>
              <span dir="ltr" className="en block break-all">{phone}</span>
            </span>
          </a>
        )}
        {email && (
          <a href={`mailto:${email}`} className={linkCls} aria-label={`مراسلة بريد الدعم ${email}`}>
            <Mail size={20} className="shrink-0 text-[var(--good)]" />
            <span className="min-w-0">
              <span className="block text-sm font-bold text-[var(--dim)]">بريد الدعم</span>
              <span dir="ltr" className="en block break-all">{email}</span>
            </span>
          </a>
        )}
      </div>
    </section>
  );
}

/* ================= قسم الدعم للطالب ================= */
export function SupportSection(props: { token?: string; onLogin?: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ typeId: "", subject: "", details: "" });
  const [attachment, setAttachment] = useState<null | {
    name: string; mime: string; base64: string;
  }>(null);
  const [formError, setFormError] = useState("");
  const centerQ = useQuery({
    queryKey: ["support-center", props.token ?? ""],
    queryFn: () => api.getSupportCenter({ token: props.token }),
  });
  const center = centerQ.data;
  const createMut = useMutation({
    mutationFn: () => api.createSupportTicket({
      token: props.token,
      typeId: form.typeId || center?.types[0]?.id || "",
      subject: form.subject, details: form.details,
      attachmentName: attachment?.name ?? "",
      attachmentBase64: attachment?.base64 ?? "",
      attachmentMime: attachment?.mime ?? "",
    }),
    onSuccess: () => {
      setForm({ typeId: "", subject: "", details: "" });
      setAttachment(null);
      void qc.invalidateQueries();
    },
  });
  const onFile = (file?: File) => {
    if (!file) return;
    if (file.size > 4500000) {
      setFormError("حجم المرفق أكبر من 4.5 ميغابايت؛ صغّره ثم أعد الإرسال.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      setAttachment({
        name: file.name, mime: file.type,
        base64: result.includes(",") ? result.split(",")[1] ?? "" : result,
      });
      setFormError("");
    };
    reader.onerror = () => setFormError("تعذّرت قراءة المرفق؛ جرّب ملفًا آخر.");
    reader.readAsDataURL(file);
  };
  return (
    <div className="pt-5">
      <h1 className="flex items-center gap-2 text-2xl font-black">
        <LifeBuoy size={26} className="text-[var(--accent)]" /> الدعم
      </h1>
      <p className="mt-1 leading-relaxed text-[var(--dim)]">
        تواصل معنا مباشرة، أو أرسل طلبك من النموذج وتابع الرد هنا داخل حسابك.
      </p>
      <SupportContactCard className="mt-4" />
      {!props.token ? (
        <div className={`${cardCls} mt-4`}>
          <p className="font-black leading-relaxed">
            سجّل دخولك أولًا حتى يُربط طلبك بحسابك وتتابع رده هنا.
          </p>
          {props.onLogin && (
            <button type="button" onClick={props.onLogin} className={`${btnPrimary} mt-3`}>
              تسجيل الدخول
            </button>
          )}
        </div>
      ) : center && (
        <form noValidate className={`${cardCls} mt-4 grid gap-3`} onSubmit={(e) => {
          e.preventDefault();
          if (form.subject.trim().length < 3) {
            setFormError("اكتب عنوانًا واضحًا لرسالتك (3 أحرف على الأقل)."); return;
          }
          if (form.details.trim().length < 10) {
            setFormError("اكتب تفاصيل المشكلة أو الشكوى (10 أحرف على الأقل)."); return;
          }
          setFormError("");
          createMut.mutate();
        }}>
          <label>
            <span className={labelCls}>نوع الطلب</span>
            <select value={form.typeId || center.types[0]?.id || ""}
              onChange={(e) => setForm({ ...form, typeId: e.target.value })}
              className={inputCls} aria-label="نوع الطلب">
              {center.types.map((t) => (
                <option key={t.id} value={t.id}>{t.labelAr}</option>
              ))}
            </select>
          </label>
          <label>
            <span className={labelCls}>عنوان الرسالة</span>
            <input {...FIELDS.createSupportTicket.subject} value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              placeholder="مثال: لا يفتح درس المستوى A1 رغم تفعيل اشتراكي"
              className={inputCls} />
          </label>
          <label>
            <span className={labelCls}>تفاصيل المشكلة</span>
            <textarea {...FIELDS.createSupportTicket.details} rows={4} value={form.details}
              onChange={(e) => setForm({ ...form, details: e.target.value })}
              placeholder="اشرح ما حدث باختصار…"
              className={inputCls} />
          </label>
          <label>
            <span className={labelCls}>مرفق اختياري (حتى 4.5 ميغابايت)</span>
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf,text/plain"
              aria-label="إرفاق صورة أو ملف مع طلب الدعم"
              onChange={(e) => onFile(e.target.files?.[0])} className={inputCls} />
            {attachment && (
              <span className="mt-1.5 flex items-center gap-2 text-sm font-black">
                المرفق: {attachment.name}
                <button type="button" onClick={() => setAttachment(null)}
                  className="font-black text-[var(--coral)] underline">إزالة المرفق</button>
              </span>
            )}
          </label>
          {formError && <p className={warnCls} role="alert">{formError}</p>}
          <button type="submit" disabled={createMut.isPending} className={btnPrimary}>
            <Send size={18} /> {createMut.isPending ? "جارٍ الإرسال…" : "إرسال طلب الدعم"}
          </button>
          {createMut.isSuccess && (
            <p className={successCls} role="status">
              <Check size={20} className="shrink-0 text-[var(--good)]" strokeWidth={3} />
              {createMut.data.noteAr}
            </p>
          )}
          <ErrorNote error={createMut.error} />
        </form>
      )}
      {center && center.tickets.length > 0 && (
        <section className="mt-6" aria-label="طلباتي السابقة">
          <h2 className="text-xl font-black">طلباتي وحالاتها</h2>
          <div className="mt-3 grid gap-3">
            {center.tickets.map((t) => (
              <TicketCard key={t.id} ticket={t} token={props.token} />
            ))}
          </div>
        </section>
      )}
      {centerQ.isPending && <p className="py-10 text-center text-[var(--dim)]">جارٍ فتح قسم الدعم…</p>}
      <ErrorNote error={centerQ.error} />
      <PoliciesSection token={props.token} />
    </div>
  );
}

/* ================= لوحة إدارة التواصل والدعم (للمالك فقط) ================= */
const STATUS_OPTIONS = [
  ["new", "جديد"], ["under_review", "قيد المراجعة"], ["in_progress", "قيد المعالجة"],
  ["awaiting_student", "بانتظار رد الطالب"], ["resolved", "تم الحل"], ["closed", "مغلق"],
] as const;

function AdminTicketActions(props: { ticket: Ticket; token?: string }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState(props.ticket.status);
  const [assignedTo, setAssignedTo] = useState(props.ticket.assignedTo ?? "");
  const [priority, setPriority] = useState(props.ticket.priority ?? "normal");
  const [reply, setReply] = useState("");
  const [formError, setFormError] = useState("");
  const updateMut = useMutation({
    mutationFn: () => api.adminUpdateSupportTicket({
      token: props.token,
      ticketId: props.ticket.id,
      status: status as typeof STATUS_OPTIONS[number][0],
      reply, assignedTo, priority: priority as "low" | "normal" | "high" | "urgent",
    }),
    onSuccess: () => { setReply(""); void qc.invalidateQueries(); },
  });
  const retryMut = useMutation({
    mutationFn: () => api.adminRetryTicketEmail({ token: props.token, ticketId: props.ticket.id }),
    onSuccess: () => { void qc.invalidateQueries(); },
  });
  return (
    <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <label>
          <span className={labelCls}>حالة الطلب</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)}
            className={inputCls} aria-label={`حالة الطلب ${props.ticket.reference}`}>
            {STATUS_OPTIONS.map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
        </label>
        <label>
          <span className={labelCls}>الموظف المسؤول</span>
          <input {...FIELDS.adminUpdateSupportTicket.assignedTo} value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}
            className={inputCls} placeholder="اسم/بريد الموظف"
            aria-label={`تعيين موظف للطلب ${props.ticket.reference}`} />
        </label>
        <label>
          <span className={labelCls}>الأولوية</span>
          <select value={priority} onChange={(e) => setPriority(e.target.value)}
            className={inputCls} aria-label={`أولوية الطلب ${props.ticket.reference}`}>
            <option value="low">منخفضة</option>
            <option value="normal">عادية</option>
            <option value="high">عالية</option>
            <option value="urgent">عاجلة</option>
          </select>
        </label>
        <button type="button" disabled={retryMut.isPending}
          onClick={() => retryMut.mutate()} className={btnGhost}>
          <RefreshCw size={16} /> إعادة تجهيز إرسال البريد
        </button>
      </div>
      <label className="mt-3 block">
        <span className={labelCls}>رد الإدارة على الطالب</span>
        <textarea {...FIELDS.adminUpdateSupportTicket.reply} rows={3} value={reply}
          onChange={(e) => { setReply(e.target.value); setFormError(""); }}
          placeholder="اكتب ردك؛ يصل الطالب داخل المنصة، وبالبريد عند ربط مزوده…"
          className={inputCls} />
      </label>
      {formError && <p className={warnCls} role="alert">{formError}</p>}
      <button type="button" disabled={updateMut.isPending}
        onClick={() => {
          if (!reply.trim() && status === props.ticket.status
            && assignedTo === (props.ticket.assignedTo ?? "")
            && priority === (props.ticket.priority ?? "normal")) {
            setFormError("اكتب ردًا أو غيّر الحالة/التعيين/الأولوية أولًا.");
            return;
          }
          updateMut.mutate();
        }}
        className={`${btnPrimary} mt-3`}>
        <Send size={17} /> {updateMut.isPending ? "جارٍ الحفظ…" : "حفظ الرد والحالة"}
      </button>
      {updateMut.isSuccess && (
        <p className={successCls} role="status">
          <Check size={20} className="text-[var(--good)]" strokeWidth={3} /> {updateMut.data.noteAr}
        </p>
      )}
      {retryMut.isSuccess && (
        <p className={successCls} role="status">
          <Mail size={20} className="shrink-0 text-[var(--good)]" /> {retryMut.data.noteAr}
        </p>
      )}
      <ErrorNote error={updateMut.error} />
      <ErrorNote error={retryMut.error} />
    </div>
  );
}

export function SupportAdmin(props: { token?: string } = {}) {
  const qc = useQueryClient();
  const [filters, setFilters] = useState({ search: "", status: "", typeId: "" });
  const dataQ = useQuery({
    queryKey: ["admin-support", filters, props.token ?? ""],
    queryFn: () => api.adminGetSupport({ ...filters, token: props.token }),
  });
  const data: AdminSupport | undefined = dataQ.data;
  const invalidate = () => { void qc.invalidateQueries(); };

  const [settingsDraft, setSettingsDraft] = useState<null | {
    officialEmail: string; disclaimerText: string;
    disclaimerVersion: string; consentTextVersion: string;
  }>(null);
  const settingsValue = settingsDraft ?? (data ? {
    officialEmail: data.settings.officialEmail,
    disclaimerText: data.settings.disclaimerText,
    disclaimerVersion: data.settings.disclaimerVersion,
    consentTextVersion: data.settings.consentTextVersion,
  } : null);
  const settingsMut = useMutation({
    mutationFn: () => api.adminSaveSupportSettings({ ...settingsValue! }),
    onSuccess: () => { setSettingsDraft(null); invalidate(); },
  });

  const [typeForm, setTypeForm] = useState({
    id: "", labelAr: "", labelEn: "", enabled: true, sortOrder: 99,
  });
  const [typeError, setTypeError] = useState("");
  const typeMut = useMutation({
    mutationFn: () => api.adminSaveTicketType(typeForm),
    onSuccess: () => {
      setTypeForm({ id: "", labelAr: "", labelEn: "", enabled: true, sortOrder: 99 });
      invalidate();
    },
  });
  const deleteTypeMut = useMutation({
    mutationFn: (id: string) => api.adminDeleteTicketType({ id }),
    onSuccess: invalidate,
  });

  if (dataQ.isPending) return <p className="py-10 text-center text-[var(--dim)]">جارٍ فتح لوحة التواصل والدعم…</p>;
  if (!data) return <ErrorNote error={dataQ.error} />;

  const exportTickets = () => downloadCsv("support-tickets.csv",
    ["الرقم المرجعي", "الطالب", "البريد", "رقم الحساب", "النوع", "العنوان", "التفاصيل", "الحالة", "حالة بريد الدعم", "تاريخ الإرسال", "آخر رد"],
    data.tickets.map((t) => [
      t.reference, t.studentName, t.studentEmail, t.accountRef, t.typeLabel,
      t.subject, t.details, t.statusAr, EMAIL_STATUS_AR[t.emailStatus] ?? t.emailStatus,
      t.createdAt, t.lastReplyAt ?? "",
    ]));

  return (
    <div className="mt-4 grid gap-4">
      <section className={cardCls} aria-label="ملخص التواصل والدعم">
        <h2 className="flex items-center gap-2 text-xl font-black">
          <LifeBuoy size={21} /> إدارة التواصل والدعم
        </h2>
        <p className="mt-1 leading-relaxed text-[var(--dim)]">
          طلبات الدعم والشكاوى، البريد الرسمي، أنواع الطلبات، ونص إقرار
          المحتوى التعليمي. سجلات الإشعارات والرسائل التفصيلية في «الإشعارات الذكية» و«إدارة
          مساعد باشمهندس الذكي».
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            [`${data.stats.total}`, "طلب دعم"],
            [`${data.stats.open}`, "طلب مفتوح"],
            [`${data.consentStats.total}`, "طالب مسجل"],
          ].map(([v, l]) => (
            <div key={l} className="rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] p-3.5 text-center">
              <p className="text-2xl font-black text-[var(--good)]">{v}</p>
              <p className="text-sm font-bold text-[var(--dim)]">{l}</p>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {data.stats.byStatus.map((s) => (
            <span key={s.status} className="rounded-full bg-black/5 px-3 py-1 text-sm font-black dark:bg-white/10">
              {s.statusAr}: {s.count}
            </span>
          ))}
        </div>
      </section>

      <section className={cardCls} aria-label="البريد الرسمي وإعدادات الإقرار">
        <h2 className="flex items-center gap-2 font-black"><Mail size={18} /> البريد الرسمي للدعم ونص الإقرار</h2>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
          أدخل بريد منصة باشمهندس الرسمي هنا متى جهز — لا بريد تجريبي أو وهمي. الطلبات تصل
          هذه اللوحة فورًا، وإرسالها بالبريد يتم فعليًا عبر Brevo بعد إدخال مفتاحه وبريد المرسل في «الإشعارات الذكية» ونجاح اختبار الإرسال.
          {" "}{data.settings.emailProviderNoteAr}
        </p>
        {settingsValue && (
          <div className="mt-3 grid gap-3">
            <label>
              <span className={labelCls}>البريد الرسمي للدعم والشكاوى (اتركه فارغًا حتى يجهز)</span>
              <input {...FIELDS.adminSaveSupportSettings.officialEmail} type="email" dir="ltr"
                value={settingsValue.officialEmail}
                onChange={(e) => setSettingsDraft({ ...settingsValue, officialEmail: e.target.value })}
                placeholder="support@…" className={inputCls} />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                <span className={labelCls}>إصدار نص إقرار المحتوى (رفعه يعيد إظهاره للطلاب مرة واحدة)</span>
                <input {...FIELDS.adminSaveSupportSettings.disclaimerVersion} dir="ltr"
                  value={settingsValue.disclaimerVersion}
                  onChange={(e) => setSettingsDraft({ ...settingsValue, disclaimerVersion: e.target.value })}
                  className={inputCls} />
              </label>
            </div>
            <label>
              <span className={labelCls}>نص إقرار وتعريف طبيعة المحتوى التعليمي</span>
              <textarea {...FIELDS.adminSaveSupportSettings.disclaimerText} rows={10}
                value={settingsValue.disclaimerText}
                onChange={(e) => setSettingsDraft({ ...settingsValue, disclaimerText: e.target.value })}
                className={inputCls} />
              <span className="mt-1 block text-sm font-bold text-[var(--dim)]">
                تُحفظ نسخة النص الذي اطّلع عليه كل طالب مع إصداره وتاريخه. عند تعديل جوهري ارفع رقم الإصدار.
              </span>
            </label>
            <div className="flex flex-wrap gap-3">
              <button type="button" disabled={settingsMut.isPending || !settingsDraft}
                onClick={() => settingsMut.mutate()} className={btnPrimary}>
                {settingsMut.isPending ? "جارٍ الحفظ…" : "حفظ البريد الرسمي والنصوص"}
              </button>
              {settingsDraft && (
                <button type="button" onClick={() => setSettingsDraft(null)} className={btnGhost}>
                  إلغاء التعديلات
                </button>
              )}
            </div>
            {settingsMut.isSuccess && !settingsDraft && (
              <p className={successCls} role="status">
                <Check size={20} className="shrink-0 text-[var(--good)]" strokeWidth={3} /> {settingsMut.data.noteAr}
              </p>
            )}
            <ErrorNote error={settingsMut.error} />
          </div>
        )}
      </section>

      <section className={cardCls} aria-label="طلبات الدعم والشكاوى">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="flex-1 font-black">طلبات الدعم والشكاوى ({data.tickets.length})</h2>
          <button type="button" onClick={exportTickets} className={btnGhost}>
            <Download size={16} /> تصدير سجل الطلبات CSV
          </button>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label>
            <span className={labelCls}>بحث برقم الطلب أو اسم الطالب أو بريده</span>
            <span className="relative block">
              <Search size={17} className="absolute start-3 top-3.5 text-[var(--dim)]" />
              <input {...FIELDS.adminGetSupport.search} value={filters.search}
                onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                placeholder="SUP-… أو اسم الطالب" className={`${inputCls} ps-10`} />
            </span>
          </label>
          <label>
            <span className={labelCls}>الحالة</span>
            <select value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
              className={inputCls} aria-label="تصفية طلبات الدعم بالحالة">
              <option value="">كل الحالات</option>
              {STATUS_OPTIONS.map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
          </label>
          <label>
            <span className={labelCls}>نوع الطلب</span>
            <select value={filters.typeId}
              onChange={(e) => setFilters({ ...filters, typeId: e.target.value })}
              className={inputCls} aria-label="تصفية طلبات الدعم بالنوع">
              <option value="">كل الأنواع</option>
              {data.types.map((t) => (
                <option key={t.id} value={t.id}>{t.labelAr}</option>
              ))}
            </select>
          </label>
        </div>
        {data.tickets.length === 0 && (
          <p className="mt-4 text-[var(--dim)]">
            لا طلبات مطابقة. عندما يرسل طالب طلب دعم أو شكوى سيظهر هنا برقمه المرجعي وحالته.
          </p>
        )}
        <div className="mt-4 grid gap-3">
          {data.tickets.map((t) => (
            <TicketCard key={t.id} ticket={t} admin>
              <AdminTicketActions ticket={t} token={props.token} />
            </TicketCard>
          ))}
        </div>
      </section>

      <section className={cardCls} aria-label="أنواع طلبات الدعم">
        <h2 className="font-black">إدارة أنواع الطلبات</h2>
        <div className="mt-3 grid gap-2.5">
          {data.types.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
              <p className="min-w-0 flex-1 font-black">
                {t.sortOrder}. {t.labelAr}
                {t.labelEn && <span className="en ms-2 text-sm font-bold text-[var(--dim)]">{t.labelEn}</span>}
              </p>
              <span className={`rounded-full px-3 py-1 text-sm font-black ${t.enabled ? "bg-[var(--good-soft)]" : "bg-[var(--amber-soft)]"}`}>
                {t.enabled ? "مفعّل" : "معطّل"}
              </span>
              <button type="button" className={btnGhost}
                onClick={() => setTypeForm({
                  id: t.id, labelAr: t.labelAr, labelEn: t.labelEn,
                  enabled: t.enabled, sortOrder: t.sortOrder,
                })}>
                تعديل
              </button>
              <button type="button" disabled={deleteTypeMut.isPending}
                onClick={() => deleteTypeMut.mutate(t.id)}
                className="inline-flex min-h-12 items-center gap-1.5 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 font-black text-[var(--coral)] transition active:translate-y-[2px] disabled:opacity-60">
                <Trash2 size={16} /> حذف
              </button>
            </div>
          ))}
        </div>
        <ErrorNote error={deleteTypeMut.error} />
        {deleteTypeMut.isSuccess && (
          <p className={successCls} role="status">
            <Check size={20} className="text-[var(--good)]" strokeWidth={3} /> {deleteTypeMut.data.noteAr}
          </p>
        )}
        <form className="mt-4 grid gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4" noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (typeForm.labelAr.trim().length < 2) { setTypeError("اكتب اسم النوع بالعربية أولًا."); return; }
            setTypeError("");
            typeMut.mutate();
          }}>
          <p className="font-black">{typeForm.id ? "تعديل نوع طلب" : "إضافة نوع طلب جديد"}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <span className={labelCls}>اسم النوع بالعربية</span>
              <input {...FIELDS.adminSaveTicketType.labelAr} value={typeForm.labelAr}
                onChange={(e) => setTypeForm({ ...typeForm, labelAr: e.target.value })}
                className={inputCls} />
            </label>
            <label>
              <span className={labelCls}>الاسم بالإنجليزية (اختياري)</span>
              <input {...FIELDS.adminSaveTicketType.labelEn} dir="ltr" value={typeForm.labelEn}
                onChange={(e) => setTypeForm({ ...typeForm, labelEn: e.target.value })}
                className={inputCls} />
            </label>
            <label>
              <span className={labelCls}>الترتيب</span>
              <input {...FIELDS.adminSaveTicketType.sortOrder} value={typeForm.sortOrder}
                onChange={(e) => setTypeForm({ ...typeForm, sortOrder: Number(e.target.value) || 0 })}
                className={inputCls} aria-label="ترتيب نوع الطلب" />
            </label>
            <label className="flex cursor-pointer items-center gap-3 self-end rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 font-black">
              <input type="checkbox" checked={typeForm.enabled}
                aria-label="مفعّل ويظهر للطلاب"
                onChange={(e) => setTypeForm({ ...typeForm, enabled: e.target.checked })}
                className="h-6 w-6 shrink-0 accent-[#15803d]" />
              مفعّل ويظهر للطلاب
            </label>
          </div>
          {typeError && <p className={warnCls} role="alert">{typeError}</p>}
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={typeMut.isPending} className={btnPrimary}>
              <Plus size={17} /> {typeMut.isPending ? "جارٍ الحفظ…" : typeForm.id ? "حفظ تعديل النوع" : "إضافة النوع"}
            </button>
            {typeForm.id && (
              <button type="button" className={btnGhost}
                onClick={() => setTypeForm({ id: "", labelAr: "", labelEn: "", enabled: true, sortOrder: 99 })}>
                إلغاء التعديل
              </button>
            )}
          </div>
          {typeMut.isSuccess && (
            <p className={successCls} role="status">
              <Check size={20} className="text-[var(--good)]" strokeWidth={3} /> {typeMut.data.noteAr}
            </p>
          )}
          <ErrorNote error={typeMut.error} />
        </form>
      </section>

    </div>
  );
}
