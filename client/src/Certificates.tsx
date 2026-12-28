// BAASHMOHANDIS CERTIFICATE MANAGEMENT SYSTEM — واجهة الشهادات:
// «شهاداتي | My Certificates» للطالب، صفحة Verify Certificate العامة،
// ولوحة Certificate Management للإدارة (قالب/متطلبات/سجل/إلغاء/إعادة إصدار).
// كل البيانات من الخادم؛ العرض والتنزيل يفحصان الملكية على الخادم أولًا.

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award, BadgeCheck, Ban, Check, ClipboardCheck, Copy, Download, Eye,
  GraduationCap, ImagePlus, Loader2, RefreshCw, Search, ShieldCheck,
  ShieldX, Trash2, X,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields";
import type { Actions } from "../../server/src/actions";
const FIELDS = actionFields<typeof Actions>();
import {
  ErrorNote, ProgressBar, btnGhost, btnPrimary, cardCls, inputCls, labelCls,
  successCls, warnCls,
} from "./ui";
import {
  buildCertificatePdf, canvasToJpeg, downloadBytes, formatCertDate,
  renderCertificate, validateCertificatePdf,
  type CertSnapshot, type CertTemplate,
} from "./cert-render";

type MyCerts = ApiResponse<typeof api, "getMyCertificates">;
type Cert = MyCerts["certificates"][number];
type Eligibility = MyCerts["eligibility"][number];
type AdminData = ApiResponse<typeof api, "adminCertificates">;
type Requirement = AdminData["requirements"][number];

export const CERT_LEVEL_OPTIONS = [
  { id: "KIDS", label: "إنجليزي الأطفال KIDS" },
  { id: "A1", label: "المبتدئ A1" },
  { id: "A2", label: "الأساسي A2" },
  { id: "B1", label: "المتوسط B1" },
  { id: "B2", label: "فوق المتوسط B2" },
  { id: "C1", label: "المتقدم C1" },
  { id: "C2", label: "الإتقان C2" },
  { id: "MED", label: "الإنجليزي الطبي MED" },
  { id: "TASAHIL", label: "تساهيل العلمي TASAHIL" },
  { id: "DEEP", label: "الإنجليزية العميقة DEEP" },
] as const;
type CertLevelId = (typeof CERT_LEVEL_OPTIONS)[number]["id"];

export function certStatusBadge(status: string) {
  if (status === "valid") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--good-soft)] px-3 py-1 text-sm font-black text-[var(--good)]">
        <BadgeCheck size={15} /> صالحة · Valid
      </span>
    );
  }
  if (status === "revoked") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-3 py-1 text-sm font-black text-red-700 dark:bg-red-950 dark:text-red-300">
        <ShieldX size={15} /> ملغاة · Certificate Revoked
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--amber-soft)] px-3 py-1 text-sm font-black text-[var(--coral)]">
      <RefreshCw size={15} /> مستبدلة بنسخة مصححة · Replaced
    </span>
  );
}

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * تنزيل PDF شهادة: يجلب التفاصيل من الخادم (فحص ملكية)، يرسم، يبني PDF،
 * يتحقق من سلامته، ثم ينزّل ويسجل النتيجة. أي فشل يُسجل ويُعرض ولا يُنزَّل
 * ملف تالف أبدًا.
 */
export async function downloadCertificatePdf(
  token: string | undefined,
  certificateId: string,
): Promise<string> {
  const detail = await api.getCertificateDetail({ token, certificateId });
  const cert = detail.certificate;
  if (cert.status !== "valid") {
    throw new Error(cert.status === "revoked"
      ? "هذه الشهادة ملغاة (Certificate Revoked) ولا تُنزّل باعتبارها شهادة صالحة."
      : "هذه نسخة سابقة مستبدلة بنسخة مصححة؛ نزّل النسخة الصالحة الحالية من «شهاداتي».");
  }
  try {
    const { canvas, qrOk } = await renderCertificate(
      cert as CertSnapshot, detail.template as CertTemplate,
      { verifyPayload: detail.verifyPayload },
    );
    if (canvas.width !== 2970 || canvas.height !== 2100) {
      throw new Error("أبعاد رسم الشهادة غير سليمة.");
    }
    const jpeg = await canvasToJpeg(canvas);
    const pdf = buildCertificatePdf(jpeg, cert as CertSnapshot);
    const validation = validateCertificatePdf(pdf, jpeg);
    if (!validation.ok) throw new Error(`فشل التحقق من ملف PDF: ${validation.reason}.`);
    downloadBytes(pdf, `Bashmohandis-Certificate-${cert.code}.pdf`, "application/pdf");
    await api.recordCertificatePdf({
      token, certificateId, result: "downloaded",
      details: qrOk ? "PDF A4 Landscape + QR" : "PDF A4 Landscape (QR تعذر لطول الرابط، الرقم مطبوع)",
    }).catch(() => undefined);
    return cert.code;
  } catch (e) {
    await api.recordCertificatePdf({
      token, certificateId, result: "pdf_failed",
      details: errMsg(e).slice(0, 280),
    }).catch(() => undefined);
    throw new Error(
      `تعذّر إنشاء ملف PDF سليم لشهادتك (${errMsg(e)}). لم يُنزَّل أي ملف تالف؛ حاول مرة أخرى، وإن تكرر تواصل مع الدعم برقم الشهادة ${cert.code}.`,
    );
  }
}

/** صورة الشهادة المرسومة من بيانات الخادم (عرض فقط). */
export function CertificateCanvasImage(props: {
  cert: CertSnapshot;
  template: CertTemplate;
  verifyPayload?: string;
  sample?: boolean;
}) {
  const [src, setSrc] = useState("");
  const [error, setError] = useState("");
  const certKey = `${props.cert.id}:${props.cert.code}:${props.cert.status}:${props.sample ? "sample" : "real"}`;
  const templateKey = JSON.stringify(props.template);
  useEffect(() => {
    let alive = true;
    setSrc(""); setError("");
    renderCertificate(props.cert, props.template, {
      sample: props.sample, verifyPayload: props.verifyPayload,
    })
      .then(({ canvas }) => { if (alive) setSrc(canvas.toDataURL("image/jpeg", 0.92)); })
      .catch((e: unknown) => { if (alive) setError(errMsg(e)); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [certKey, templateKey, props.verifyPayload]);
  if (error) {
    return <p className={warnCls} role="alert">تعذّر رسم معاينة الشهادة: {error}</p>;
  }
  if (!src) {
    return (
      <div className="flex aspect-[297/210] w-full items-center justify-center rounded-2xl bg-[var(--bg)] font-black text-[var(--dim)]">
        <Loader2 size={22} className="me-2 animate-spin" /> جارٍ رسم الشهادة…
      </div>
    );
  }
  return (
    <img src={src}
      alt={`شهادة إكمال ${props.cert.levelAr} باسم ${props.cert.studentName} برقم ${props.cert.code}`}
      className="w-full rounded-2xl border border-[var(--border)] shadow-sm" />
  );
}

/** نافذة عرض شهادة واحدة لصاحبها أو الإدارة، مع زر تحميل PDF. */
export function CertificateViewer(props: {
  token: string | undefined;
  certificateId: string;
  onClose: () => void;
}) {
  const detailQ = useQuery({
    queryKey: ["certificateDetail", props.token ?? "", props.certificateId],
    queryFn: () => api.getCertificateDetail({
      token: props.token, certificateId: props.certificateId,
    }),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const cert = detailQ.data?.certificate;

  const download = async () => {
    setBusy(true); setError(""); setDone("");
    try {
      const code = await downloadCertificatePdf(props.token, props.certificateId);
      setDone(`نُزّلت شهادتك ${code} بصيغة PDF (A4 أفقي، جاهزة للطباعة).`);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-black/60 p-3 pb-safe pt-safe sm:p-6"
      role="dialog" aria-modal="true" aria-label="عرض الشهادة">
      <div className="mx-auto max-w-5xl rounded-[24px] bg-[var(--surface)] p-4 shadow-2xl sm:p-6">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h2 className="flex min-w-0 flex-1 items-center gap-2 text-lg font-black">
            <Award size={22} className="shrink-0 text-[var(--chalk)]" />
            <span className="truncate">
              {cert ? `شهادة ${cert.levelAr} — ${cert.studentName}` : "الشهادة"}
            </span>
          </h2>
          {cert && certStatusBadge(cert.status)}
          <button type="button" onClick={props.onClose} aria-label="إغلاق عرض الشهادة"
            className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[var(--border)] transition active:scale-95">
            <X size={19} />
          </button>
        </div>
        {detailQ.isPending && (
          <p className="flex items-center gap-2 py-10 font-black text-[var(--dim)]">
            <Loader2 size={20} className="animate-spin" /> جارٍ جلب بيانات شهادتك من حسابك…
          </p>
        )}
        <ErrorNote error={detailQ.error} />
        {detailQ.data && cert && (
          <>
            {cert.status !== "valid" && (
              <p className={warnCls} role="alert">
                {cert.status === "revoked"
                  ? `Certificate Revoked — هذه الشهادة ملغاة${cert.revokeReason ? `، والسبب الموثق: ${cert.revokeReason}` : ""}. لا تُنزّل باعتبارها صالحة.`
                  : "هذه نسخة سابقة استُبدلت بنسخة مصححة برقم جديد؛ النسخة الصالحة هي الحالية في «شهاداتي»."}
              </p>
            )}
            <div className="mt-3">
              <CertificateCanvasImage
                cert={cert as CertSnapshot}
                template={detailQ.data.template as CertTemplate}
                verifyPayload={detailQ.data.verifyPayload}
              />
            </div>
            <dl className="mt-4 grid gap-2 text-sm font-bold sm:grid-cols-2">
              <div>الأكاديمية: {cert.academyAr}</div>
              <div>الكورس: {cert.courseAr}</div>
              <div>المستوى: {cert.levelAr}</div>
              <div>تاريخ الإكمال: {formatCertDate(cert.completedAt)}</div>
              <div>تاريخ الإصدار: {formatCertDate(cert.issuedAt)}</div>
              <div>رقم الشهادة: <span dir="ltr" className="font-mono">{cert.code}</span></div>
            </dl>
            {error && <p className={warnCls} role="alert">{error}</p>}
            {done && <p className={successCls}><Check size={18} /> {done}</p>}
            <div className="mt-5 flex flex-wrap gap-3">
              <button type="button" onClick={download} disabled={busy || cert.status !== "valid"}
                className={btnPrimary}>
                {busy ? <Loader2 size={19} className="animate-spin" /> : <Download size={19} />}
                {busy ? "جارٍ إنشاء PDF…" : "تحميل الشهادة PDF"}
              </button>
              <button type="button" onClick={props.onClose} className={btnGhost}>إغلاق</button>
            </div>
            <p className="mt-3 text-sm text-[var(--dim)]">
              ملف PDF بمقاس A4 أفقي عالي الدقة، صفحة واحدة جاهزة للطباعة والمشاركة.
              أي جهة تستطيع التحقق من صحته بمسح QR أو إدخال رقم الشهادة في صفحة
              Verify Certificate.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function EligibilityCard({ item }: { item: Eligibility }) {
  const done = item.hasCertificate || item.eligible;
  return (
    <article className={cardCls}>
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="font-black">{item.levelAr}</h3>
          <p className="text-sm font-bold text-[var(--dim)]">{item.academyAr} · {item.courseAr}</p>
        </div>
        {done ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--good-soft)] px-3 py-1 text-sm font-black text-[var(--good)]">
            <ClipboardCheck size={15} /> Level Completed — أكمل المستوى
          </span>
        ) : item.state === "disabled" ? (
          <span className="rounded-full bg-[var(--amber-soft)] px-3 py-1 text-sm font-black text-[var(--coral)]">
            شهادات هذا المستوى موقوفة من الإدارة حاليًا
          </span>
        ) : (
          <span className="rounded-full bg-[var(--sky-soft)] px-3 py-1 text-sm font-black">
            قيد الإكمال — تبقّى {item.remainingAr.length}
          </span>
        )}
      </div>
      {item.metrics.totalLessons > 0 && (
        <div className="mt-3">
          <p className="mb-1 text-sm font-bold text-[var(--dim)]">
            الدروس: {item.metrics.completedLessons} من {item.metrics.totalLessons}
          </p>
          <ProgressBar value={item.metrics.completedLessons} total={item.metrics.totalLessons} color="var(--good)" />
        </div>
      )}
      {item.metrics.totalHomework > 0 && (
        <div className="mt-3">
          <p className="mb-1 text-sm font-bold text-[var(--dim)]">
            الواجبات المعتمدة: {item.metrics.approvedHomework} من {item.metrics.totalHomework}
          </p>
          <ProgressBar value={item.metrics.approvedHomework} total={item.metrics.totalHomework} />
        </div>
      )}
      <ul className="mt-3 grid gap-1.5">
        {item.checks.map((check) => (
          <li key={check.key} className="flex items-start gap-2 font-bold">
            {check.done ? (
              <Check size={18} className="mt-0.5 shrink-0 text-[var(--good)]" />
            ) : (
              <X size={18} className="mt-0.5 shrink-0 text-[var(--coral)]" />
            )}
            <span>
              {check.labelAr}
              {!check.required && <span className="text-[var(--dim)]"> (غير مطلوب لهذا المستوى)</span>}
              <span className="block text-sm font-bold text-[var(--dim)]">{check.detailAr}</span>
            </span>
          </li>
        ))}
      </ul>
      {!done && item.remainingAr.length > 0 && (
        <div className="mt-3 rounded-2xl bg-[var(--bg)] p-3.5">
          <p className="font-black">ما تبقّى عليك لاستحقاق الشهادة:</p>
          <ul className="mt-1 list-inside list-disc font-bold text-[var(--dim)]">
            {item.remainingAr.map((r) => <li key={r}>{r}</li>)}
          </ul>
        </div>
      )}
    </article>
  );
}

/** قسم «شهاداتي | My Certificates» داخل حساب الطالب. */
export function MyCertificatesSection(props: { token: string | undefined }) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["myCertificates", props.token ?? ""],
    queryFn: () => api.getMyCertificates({ token: props.token }),
    enabled: Boolean(props.token),
  });
  const [viewId, setViewId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [copied, setCopied] = useState("");

  useEffect(() => {
    if (query.data && query.data.newlyIssued.length > 0) {
      qc.invalidateQueries({ queryKey: ["platform"] });
    }
  }, [query.data, qc]);

  const download = async (cert: Cert) => {
    setBusyId(cert.id); setError(""); setDone("");
    try {
      const code = await downloadCertificatePdf(props.token, cert.id);
      setDone(`نُزّلت شهادتك ${code} بصيغة PDF (A4 أفقي، جاهزة للطباعة).`);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusyId(null);
    }
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
    } catch {
      setError(`انسخ رقم الشهادة يدويًا: ${code}`);
    }
  };

  const data = query.data;
  return (
    <section className="pt-5" aria-label="شهاداتي">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--board)] text-[var(--chalk)]">
          <Award size={26} />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-black">شهاداتي | My Certificates</h1>
          <p className="font-bold text-[var(--dim)]">
            شهادات إكمال مستوياتك من منصة باشمهندس التعليمية — تظهر هنا تلقائيًا
            فور استيفاء شروط كل مستوى، وتبقى متاحة لك حتى بعد انتهاء اشتراكك.
          </p>
        </div>
        <button type="button" className={btnGhost} disabled={query.isFetching}
          onClick={() => { void query.refetch(); }}>
          <RefreshCw size={17} className={query.isFetching ? "animate-spin" : ""} /> تحديث
        </button>
      </div>

      {query.isPending && (
        <p className="mt-6 flex items-center gap-2 font-black text-[var(--dim)]">
          <Loader2 size={20} className="animate-spin" /> جارٍ مراجعة استحقاقك وشهاداتك…
        </p>
      )}
      <ErrorNote error={query.error} />
      {error && <p className={warnCls} role="alert">{error}</p>}
      {done && <p className={successCls}><Check size={18} /> {done}</p>}

      {data && data.newlyIssued.length > 0 && (
        <div className="mt-4 rounded-[24px] border-2 border-[var(--good)] bg-[var(--good-soft)] p-5">
          <p className="flex items-center gap-2 text-lg font-black">
            <GraduationCap size={24} className="text-[var(--good)]" />
            مبروك! لقد أكملت المستوى بنجاح
          </p>
          <p className="mt-1 font-bold">
            أصبحت شهادتك جاهزة، يمكنك الآن تحميل شهادة إكمال المستوى بصيغة PDF.
            رقمها: <span dir="ltr" className="font-mono font-black">{data.newlyIssued.join("، ")}</span>
          </p>
        </div>
      )}
      {data && !data.certificatesEnabled && (
        <p className={warnCls}>
          إصدار الشهادات موقوف مؤقتًا من إدارة المنصة؛ شهاداتك الصادرة سابقًا تبقى
          ظاهرة وقابلة للتحميل، وستصدر شهادات المستويات المستوفاة فور إعادة التفعيل.
        </p>
      )}

      {data && data.certificates.length === 0 && (
        <div className={`${cardCls} mt-5 text-center`}>
          <Award size={44} className="mx-auto text-[var(--chalk)]" />
          <p className="mt-3 text-lg font-black">
            لم تحصل على أي شهادة حتى الآن. أكمل أحد المستويات المؤهلة وستظهر شهادتك هنا.
          </p>
          <p className="mt-1 font-bold text-[var(--dim)]">
            أسفل هذه الصفحة ترى لكل مستوى بدأته: ما أنجزته وما تبقّى عليك بالضبط.
          </p>
        </div>
      )}

      {data && data.certificates.length > 0 && (
        <div className="mt-5 grid gap-4">
          {data.certificates.map((cert) => (
            <article key={cert.id} className={cardCls}>
              <div className="flex flex-wrap items-start gap-2">
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-black">
                    {cert.kind === "academy"
                      ? "شهادة إكمال الأكاديمية بالكامل"
                      : "شهادة إكمال مستوى"} — {cert.levelAr}
                  </h2>
                  <p className="font-bold text-[var(--dim)]">{cert.academyAr} · {cert.courseAr}</p>
                </div>
                {certStatusBadge(cert.status)}
              </div>
              <dl className="mt-3 grid gap-1.5 font-bold sm:grid-cols-2">
                <div>اسم صاحب الشهادة: {cert.studentName}</div>
                <div>تاريخ الإكمال: {formatCertDate(cert.completedAt)}</div>
                <div>تاريخ الإصدار: {formatCertDate(cert.issuedAt)}</div>
                <div className="flex flex-wrap items-center gap-2">
                  رقم الشهادة:
                  <span dir="ltr" className="font-mono font-black">{cert.code}</span>
                  <button type="button" onClick={() => { void copyCode(cert.code); }}
                    aria-label={`نسخ رقم الشهادة ${cert.code}`}
                    className="inline-flex min-h-11 items-center gap-1 rounded-full border-2 border-[var(--border)] px-3 py-1 text-sm font-black transition active:scale-95">
                    {copied === cert.code ? <Check size={14} /> : <Copy size={14} />}
                    {copied === cert.code ? "نُسخ" : "نسخ الرقم"}
                  </button>
                </div>
                {cert.score !== null && <div>النتيجة: {Math.round(cert.score)}%</div>}
              </dl>
              {cert.status === "revoked" && (
                <p className={warnCls}>
                  Certificate Revoked — هذه الشهادة ملغاة
                  {cert.revokeReason ? `، والسبب الموثق: ${cert.revokeReason}` : ""}.
                  إن كان ذلك خطأ تواصل مع الدعم والشكاوى.
                </p>
              )}
              {cert.status === "superseded" && (
                <p className={warnCls}>
                  هذه نسخة سابقة استُبدلت بنسخة مصححة؛ استخدم النسخة الصالحة الحالية
                  في التحقق والتنزيل.
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" className={btnGhost} onClick={() => setViewId(cert.id)}>
                  <Eye size={18} /> عرض الشهادة
                </button>
                <button type="button" className={btnPrimary}
                  disabled={busyId === cert.id || cert.status !== "valid"}
                  onClick={() => { void download(cert); }}>
                  {busyId === cert.id
                    ? <Loader2 size={18} className="animate-spin" />
                    : <Download size={18} />}
                  {busyId === cert.id ? "جارٍ إنشاء PDF…" : "تحميل الشهادة PDF"}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {data && data.eligibility.length > 0 && (
        <>
          <h2 className="mb-3 mt-8 flex items-center gap-2 text-lg font-black">
            <ClipboardCheck size={22} className="text-[var(--good)]" />
            استحقاق الشهادات وما تبقّى لكل مستوى
          </h2>
          <div className="grid gap-4">
            {data.eligibility.map((item) => (
              <EligibilityCard key={item.level} item={item} />
            ))}
          </div>
        </>
      )}

      {viewId && (
        <CertificateViewer token={props.token} certificateId={viewId}
          onClose={() => setViewId(null)} />
      )}
    </section>
  );
}



/** صفحة التحقق العامة — بلا تسجيل دخول، وبلا أي بيانات شخصية زائدة. */
export function VerifyCertificatePage(props: { initialCode?: string }) {
  const [code, setCode] = useState(props.initialCode ?? "");
  const [error, setError] = useState("");
  const verifyMut = useMutation({
    mutationFn: (value: string) => api.verifyCertificate({ code: value }),
    onError: (e) => setError(errMsg(e)),
    onSuccess: () => setError(""),
  });
  const autoRan = useRef(false);
  useEffect(() => {
    if (props.initialCode && !autoRan.current) {
      autoRan.current = true;
      verifyMut.mutate(props.initialCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.initialCode]);

  const submit = () => {
    const value = code.trim();
    if (value.length < 4) {
      setError("أدخل رقم الشهادة كاملًا كما هو مطبوع عليها، مثال: BASH-A1-2026-XXXXXX");
      return;
    }
    setError("");
    verifyMut.mutate(value);
  };
  const result = verifyMut.data;

  return (
    <section className="mx-auto max-w-2xl pt-6" aria-label="التحقق من صحة الشهادة">
      <div className={cardCls}>
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--board)] text-[var(--chalk)]">
          <ShieldCheck size={30} />
        </span>
        <h1 className="mt-3 text-2xl font-black">
          Verify Certificate <span className="text-[var(--dim)]">· التحقق من صحة الشهادة</span>
        </h1>
        <p className="mt-1 font-bold leading-relaxed text-[var(--dim)]">
          امسح QR Code المطبوع على الشهادة، أو أدخل رقم الشهادة هنا للتحقق من
          صحتها من منصة باشمهندس التعليمية. لا حاجة لتسجيل الدخول، ولا يعرض
          التحقق أي بريد أو هاتف أو بيانات حساب.
        </p>
        <form className="mt-5" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <label className={labelCls} htmlFor="cert-verify-code">رقم الشهادة · Certificate Number</label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input id="cert-verify-code" className={`${inputCls} flex-1 text-center font-mono`}
              dir="ltr" autoComplete="off" autoCapitalize="characters"
              placeholder="BASH-A1-2026-XXXXXX" {...FIELDS.verifyCertificate.code}
              value={code} onChange={(e) => setCode(e.target.value)} />
            <button type="submit" className={btnPrimary} disabled={verifyMut.isPending}>
              {verifyMut.isPending
                ? <Loader2 size={18} className="animate-spin" />
                : <Search size={18} />}
              {verifyMut.isPending ? "جارٍ التحقق…" : "تحقق الآن"}
            </button>
          </div>
        </form>
        {error && <p className={warnCls} role="alert">{error}</p>}

        {result && !result.found && (
          <div className="mt-5 rounded-2xl border-2 border-[var(--coral)] bg-[var(--amber-soft)] p-5" role="status">
            <p className="flex items-center gap-2 text-lg font-black">
              <ShieldX size={24} className="text-[var(--coral)]" />
              لا توجد شهادة بهذا الرقم · Certificate Not Found
            </p>
            <p className="mt-1 font-bold">
              تأكد من كتابة الرقم كما هو مطبوع على الشهادة تمامًا
              (<span dir="ltr" className="font-mono">{result.code}</span>)،
              أو امسح QR Code من الشهادة نفسها.
            </p>
          </div>
        )}
        {result && result.found && (
          <div className={`mt-5 rounded-2xl border-2 p-5 ${
            result.status === "valid"
              ? "border-[var(--good)] bg-[var(--good-soft)]"
              : "border-red-500 bg-red-50 dark:bg-red-950/40"}`} role="status">
            <p className="flex flex-wrap items-center gap-2 text-xl font-black">
              {result.status === "valid" ? (
                <><BadgeCheck size={26} className="text-[var(--good)]" /> Valid — شهادة صالحة وسارية</>
              ) : result.status === "revoked" ? (
                <><ShieldX size={26} className="text-red-600" /> Certificate Revoked — شهادة ملغاة</>
              ) : (
                <><ShieldX size={26} className="text-red-600" /> Certificate Replaced — نسخة سابقة مستبدلة، ليست الصالحة الحالية</>
              )}
            </p>
            <dl className="mt-3 grid gap-1.5 font-bold">
              <div>صاحب الشهادة: {result.studentName}</div>
              <div>الأكاديمية: {result.academyAr} · <span dir="ltr">{result.academyEn}</span></div>
              <div>الكورس: {result.courseAr}</div>
              <div>
                {result.kind === "academy" ? "الإكمال" : "المستوى المكتمل"}: {result.levelAr}
                {" · "}<span dir="ltr">{result.levelEn}</span>
              </div>
              {result.completedAt && <div>تاريخ الإكمال: {formatCertDate(result.completedAt)}</div>}
              {result.issuedAt && <div>تاريخ الإصدار: {formatCertDate(result.issuedAt)}</div>}
              <div>رقم الشهادة: <span dir="ltr" className="font-mono font-black">{result.code}</span></div>
            </dl>
            {result.status !== "valid" && (
              <p className="mt-2 font-black text-red-700 dark:text-red-300">
                لا تعتمد هذه النسخة باعتبارها شهادة صالحة؛ اطلب من صاحبها النسخة
                الحالية الصالحة أو تواصل مع إدارة المنصة.
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/* ================= Certificate Management — إدارة الشهادات ================= */

const EVENT_AR: Record<string, string> = {
  issued: "إصدار آلي",
  manual_issue: "إصدار يدوي موثق",
  reissued: "إعادة إصدار مصححة",
  revoked: "إلغاء",
  superseded: "استبدال نسخة سابقة",
  downloaded: "تنزيل PDF",
  pdf_failed: "فشل توليد PDF",
  verified: "تحقق عام",
  template_saved: "حفظ القالب",
  requirement_saved: "حفظ متطلبات مستوى",
};
const SOURCE_AR: Record<string, string> = {
  auto: "آلي", manual: "يدوي موثق", reissue: "إعادة إصدار مصححة",
};

function Toggle(props: {
  label: string; checked: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 font-black">
      <input type="checkbox" checked={props.checked}
        onChange={(e) => props.onChange(e.target.checked)}
        className="h-6 w-6 shrink-0 accent-[var(--good)]" />
      <span>{props.label}</span>
    </label>
  );
}

function RequirementEditor(props: {
  token: string | undefined;
  requirement: Requirement;
  onSaved: () => void;
}) {
  const [req, setReq] = useState<Requirement>(props.requirement);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const saveMut = useMutation({
    mutationFn: () => api.adminSaveCertificateRequirement({
      token: props.token,
      level: req.level as CertLevelId,
      enabled: req.enabled,
      requireLessons: req.requireLessons, lessonsPercent: req.lessonsPercent,
      requireHomework: req.requireHomework, homeworkPercent: req.homeworkPercent,
      requireFinalExam: req.requireFinalExam, minScore: req.minScore,
      requireProject: req.requireProject, projectMinScore: req.projectMinScore,
    }),
    onError: (e) => { setError(errMsg(e)); setDone(false); },
    onSuccess: () => { setError(""); setDone(true); props.onSaved(); },
  });
  const num = (v: string, fallback: number) => {
    const n = Number(v.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))));
    return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : fallback;
  };
  const label = CERT_LEVEL_OPTIONS.find((l) => l.id === req.level)?.label ?? req.level;
  return (
    <article className={cardCls}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="min-w-0 flex-1 font-black">{label}</h3>
        <Toggle label="شهادات المستوى مفعّلة" checked={req.enabled}
          onChange={(v) => setReq({ ...req, enabled: v })} />
      </div>
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <div>
          <Toggle label="إكمال الدروس الإلزامية" checked={req.requireLessons}
            onChange={(v) => setReq({ ...req, requireLessons: v })} />
          <label className={labelCls} htmlFor={`lessons-${req.level}`}>نسبة الدروس المطلوبة %</label>
          <input id={`lessons-${req.level}`} className={inputCls} inputMode="numeric"
            {...FIELDS.adminSaveCertificateRequirement.lessonsPercent}
            value={req.lessonsPercent}
            onChange={(e) => setReq({ ...req, lessonsPercent: num(e.target.value, req.lessonsPercent) })} />
        </div>
        <div>
          <Toggle label="إكمال الواجبات الإلزامية" checked={req.requireHomework}
            onChange={(v) => setReq({ ...req, requireHomework: v })} />
          <label className={labelCls} htmlFor={`hw-${req.level}`}>نسبة الواجبات المعتمدة %</label>
          <input id={`hw-${req.level}`} className={inputCls} inputMode="numeric"
            {...FIELDS.adminSaveCertificateRequirement.homeworkPercent}
            value={req.homeworkPercent}
            onChange={(e) => setReq({ ...req, homeworkPercent: num(e.target.value, req.homeworkPercent) })} />
        </div>
        <div>
          <Toggle label="اجتياز الاختبار النهائي" checked={req.requireFinalExam}
            onChange={(v) => setReq({ ...req, requireFinalExam: v })} />
          <label className={labelCls} htmlFor={`min-${req.level}`}>
            الحد الأدنى للدرجة % (فارغ = درجة نجاح المستوى)
          </label>
          <input id={`min-${req.level}`} className={inputCls} inputMode="numeric"
            {...FIELDS.adminSaveCertificateRequirement.minScore}
            placeholder="درجة نجاح المستوى"
            value={req.minScore ?? ""}
            onChange={(e) => setReq({
              ...req,
              minScore: e.target.value.trim() === "" ? null : num(e.target.value, req.minScore ?? 70),
            })} />
        </div>
        <div>
          <Toggle label="استيفاء المشروع العملي" checked={req.requireProject}
            onChange={(v) => setReq({ ...req, requireProject: v })} />
          <label className={labelCls} htmlFor={`proj-${req.level}`}>الحد الأدنى لدرجة المشروع %</label>
          <input id={`proj-${req.level}`} className={inputCls} inputMode="numeric"
            {...FIELDS.adminSaveCertificateRequirement.projectMinScore}
            value={req.projectMinScore}
            onChange={(e) => setReq({ ...req, projectMinScore: num(e.target.value, req.projectMinScore) })} />
        </div>
      </div>
      {(req.level === "TASAHIL" || req.level === "DEEP") && (
        <p className="mt-2 text-sm font-bold text-[var(--dim)]">
          هذا البرنامج لا يملك الاختبار النهائي الرسمي ذا الستة أقسام الخاص
          بالإنجليزية الأساسية؛ افتراضيًا يعتمد على إكمال دروس البرنامج، ويمكنك
          إضافة المشروع العملي شرطًا من هنا.
        </p>
      )}
      {error && <p className={warnCls} role="alert">{error}</p>}
      {done && <p className={successCls}><Check size={17} /> حُفظت متطلبات {label}.</p>}
      <button type="button" className={`${btnPrimary} mt-4`} disabled={saveMut.isPending}
        onClick={() => saveMut.mutate()}>
        {saveMut.isPending ? <Loader2 size={17} className="animate-spin" /> : <Check size={17} />}
        حفظ متطلبات {label}
      </button>
    </article>
  );
}

interface ImagePick { base64: string; mime: string; previewUrl: string }

async function pickImage(file: File): Promise<ImagePick> {
  if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type)) {
    throw new Error("الصورة يجب أن تكون PNG أو JPEG أو WEBP أو GIF.");
  }
  if (file.size > 4_500_000) throw new Error("حجم الصورة كبير؛ اختر صورة أصغر من 4.5 ميغابايت.");
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("تعذّرت قراءة الصورة."));
    reader.readAsDataURL(file);
  });
  const base64 = dataUrl.split(",")[1] ?? "";
  if (!base64) throw new Error("تعذّرت قراءة الصورة.");
  return { base64, mime: file.type, previewUrl: dataUrl };
}

function TemplateEditor(props: {
  token: string | undefined;
  template: AdminData["template"];
  onSaved: () => void;
}) {
  const t = props.template;
  const [form, setForm] = useState({
    platformNameAr: t.platformNameAr, platformNameEn: t.platformNameEn,
    titleEn: t.titleEn, titleAr: t.titleAr,
    certifyAr: t.certifyAr, certifyEn: t.certifyEn,
    bodyAr: t.bodyAr, bodyEn: t.bodyEn, footerAr: t.footerAr,
    signatoryName: t.signatoryName,
    signatoryTitleAr: t.signatoryTitleAr, signatoryTitleEn: t.signatoryTitleEn,
    primaryColor: t.primaryColor, accentColor: t.accentColor, paperColor: t.paperColor,
    fontFamily: t.fontFamily, verifyBaseUrl: t.verifyBaseUrl,
  });
  const [logo, setLogo] = useState<ImagePick | null>(null);
  const [signature, setSignature] = useState<ImagePick | null>(null);
  const [stamp, setStamp] = useState<ImagePick | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [removeSignature, setRemoveSignature] = useState(false);
  const [removeStamp, setRemoveStamp] = useState(false);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const saveMut = useMutation({
    mutationFn: () => api.adminSaveCertificateTemplate({
      token: props.token, ...form,
      logo: logo ? { base64: logo.base64, mime: logo.mime } : null,
      signature: signature ? { base64: signature.base64, mime: signature.mime } : null,
      stamp: stamp ? { base64: stamp.base64, mime: stamp.mime } : null,
      removeLogo, removeSignature, removeStamp,
    }),
    onError: (e) => { setError(errMsg(e)); setDone(false); },
    onSuccess: () => { setError(""); setDone(true); props.onSaved(); },
  });

  const field = (
    key: keyof typeof form, label: string, opts?: { dir?: "ltr" | "rtl"; area?: boolean; hint?: string },
  ) => (
    <div>
      <label className={labelCls} htmlFor={`tpl-${key}`}>{label}</label>
      {opts?.area ? (
        <textarea id={`tpl-${key}`} className={inputCls} rows={3} dir={opts?.dir}
          value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
      ) : (
        <input id={`tpl-${key}`} className={inputCls} dir={opts?.dir}
          value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
      )}
      {opts?.hint && <p className="mt-1 text-sm font-bold text-[var(--dim)]">{opts.hint}</p>}
    </div>
  );

  const imageField = (
    label: string, currentUrl: string | null, pick: ImagePick | null,
    setPick: (p: ImagePick | null) => void,
    remove: boolean, setRemove: (v: boolean) => void, id: string,
  ) => (
    <div className="rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] p-4">
      <p className="font-black">{label}</p>
      {(pick?.previewUrl || (!remove && currentUrl)) ? (
        <img src={pick?.previewUrl ?? currentUrl ?? ""} alt={label}
          className="mt-2 max-h-24 rounded-xl border border-[var(--border)] bg-white object-contain p-1" />
      ) : (
        <p className="mt-1 text-sm font-bold text-[var(--dim)]">
          لا توجد صورة مرفوعة — يُستخدم الرسم الافتراضي الأنيق للمنصة.
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label htmlFor={id}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-2 font-black shadow-[0_3px_0_var(--border)] transition active:translate-y-[2px] active:shadow-none">
          <ImagePlus size={17} /> {pick || currentUrl ? "استبدال الصورة" : "رفع صورة"}
        </label>
        <input id={id} type="file" accept="image/png,image/jpeg,image/webp,image/gif"
          className="sr-only" aria-label={label}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            pickImage(file)
              .then((p) => { setPick(p); setRemove(false); setError(""); })
              .catch((err: unknown) => setError(errMsg(err)));
          }} />
        {(pick || currentUrl) && !remove && (
          <button type="button" className={btnGhost}
            onClick={() => { setPick(null); setRemove(true); }}>
            <Trash2 size={16} /> إزالة واستخدام الافتراضي
          </button>
        )}
        {remove && <span className="font-black text-[var(--coral)]">ستُزال عند الحفظ</span>}
      </div>
    </div>
  );

  const sampleCert: CertSnapshot = {
    id: "sample-preview", userId: "sample", kind: "level", status: "valid",
    level: "A1", code: "BASH-A1-2026-SAMPLE",
    studentName: "اسم طالب تجريبي للمعاينة",
    academyAr: "أكاديمية الإنجليزية الأساسية", academyEn: "Basic English Academy",
    courseAr: "الإنجليزية العامة", courseEn: "General English",
    levelAr: "المبتدئ A1", levelEn: "Beginner A1",
    score: 92, startedAt: new Date().toISOString(),
    completedAt: new Date().toISOString(), issuedAt: new Date().toISOString(),
    issueSource: "manual",
  };
  const previewTemplate: CertTemplate = {
    ...form, version: t.version,
    logoUrl: removeLogo ? null : (logo?.previewUrl ?? t.logoUrl),
    signatureUrl: removeSignature ? null : (signature?.previewUrl ?? t.signatureUrl),
    stampUrl: removeStamp ? null : (stamp?.previewUrl ?? t.stampUrl),
  };

  return (
    <article className={cardCls}>
      <h3 className="font-black">قالب الشهادة · Certificate Template <span className="text-[var(--dim)]">(إصدار {t.version})</span></h3>
      <p className="mt-1 font-bold text-[var(--dim)]">
        A4 أفقي فخم بالأخضر الداكن والذهبي. في نص الإكمال استخدم
        {" {level} "}و{" {course} "}و{" {academy} "}وستُملأ تلقائيًا من بيانات
        الشهادة الثابتة. عاين ببيانات تجريبية واضحة قبل الحفظ.
      </p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {field("platformNameAr", "اسم المنصة بالعربية")}
        {field("platformNameEn", "اسم المنصة بالإنجليزية", { dir: "ltr" })}
        {field("titleEn", "عنوان الشهادة بالإنجليزية", { dir: "ltr" })}
        {field("titleAr", "عنوان الشهادة بالعربية")}
        {field("certifyAr", "عبارة الشهادة بالعربية")}
        {field("certifyEn", "عبارة الشهادة بالإنجليزية", { dir: "ltr" })}
        {field("bodyAr", "نص الإكمال بالعربية", { area: true })}
        {field("bodyEn", "نص الإكمال بالإنجليزية", { area: true, dir: "ltr" })}
        {field("signatoryName", "اسم الموقّع / الإدارة المعتمدة")}
        {field("signatoryTitleAr", "لقب الموقّع بالعربية")}
        {field("signatoryTitleEn", "لقب الموقّع بالإنجليزية", { dir: "ltr" })}
        {field("footerAr", "تذييل الشهادة", {
          area: true,
          hint: "يبقى واضحًا أن الشهادة إكمال مستوى داخل المنصة، لا شهادة جامعية أو اعتماد خارجي.",
        })}
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        {([
          ["primaryColor", "اللون الأساسي (الأخضر)"],
          ["accentColor", "لون الزخرفة (الذهبي)"],
          ["paperColor", "لون الورق"],
        ] as const).map(([key, label]) => (
          <div key={key}>
            <label className={labelCls} htmlFor={`tpl-${key}`}>{label}</label>
            <div className="flex items-center gap-2">
              <input id={`tpl-${key}`} type="color" value={form[key]}
                aria-label={label}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                className="h-12 w-16 shrink-0 cursor-pointer rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] p-1" />
              <input className={`${inputCls} font-mono`} dir="ltr" value={form[key]}
                aria-label={`${label} بصيغة hex`}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelCls} htmlFor="tpl-font">خط الشهادة</label>
          <select id="tpl-font" className={inputCls} value={form.fontFamily}
            onChange={(e) => setForm({
              ...form, fontFamily: e.target.value as typeof form.fontFamily,
            })}>
            <option value="kufi">كوفي حديث (هوية المنصة)</option>
            <option value="naskh">نسخ أكاديمي كلاسيكي</option>
            <option value="serif">Serif إنجليزي مع نسخ عربي</option>
          </select>
        </div>
        {field("verifyBaseUrl", "رابط المنصة العام للتحقق عبر QR", {
          dir: "ltr",
          hint: "الصق رابط المنصة العام كما تشاركه مع الطلاب؛ سيفتح QR صفحة Verify Certificate برقم الشهادة. إن تركته فارغًا يحمل QR رقم الشهادة نفسه للتحقق اليدوي.",
        })}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {imageField("شعار المنصة", t.logoUrl, logo, setLogo, removeLogo, setRemoveLogo, "tpl-logo")}
        {imageField("توقيع الإدارة", t.signatureUrl, signature, setSignature, removeSignature, setRemoveSignature, "tpl-signature")}
        {imageField("ختم المنصة", t.stampUrl, stamp, setStamp, removeStamp, setRemoveStamp, "tpl-stamp")}
      </div>
      {error && <p className={warnCls} role="alert">{error}</p>}
      {done && <p className={successCls}><Check size={17} /> حُفظ قالب الشهادة بإصدار جديد، وسيُستخدم في كل عرض وتنزيل لاحق.</p>}
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" className={btnGhost} onClick={() => setPreview((p) => !p)}>
          <Eye size={17} /> {preview ? "إخفاء المعاينة التجريبية" : "معاينة القالب ببيانات تجريبية"}
        </button>
        <button type="button" className={btnPrimary} disabled={saveMut.isPending}
          onClick={() => saveMut.mutate()}>
          {saveMut.isPending ? <Loader2 size={17} className="animate-spin" /> : <Check size={17} />}
          حفظ القالب
        </button>
      </div>
      {preview && (
        <div className="mt-4">
          <p className={warnCls}>
            معاينة فقط ببيانات تجريبية وهمية وعلامة SAMPLE — لا تصدر منها أي
            شهادة حقيقية، ولا تُحفظ في سجل الشهادات.
          </p>
          <div className="mt-3">
            <CertificateCanvasImage cert={sampleCert} template={previewTemplate}
              verifyPayload={sampleCert.code} sample />
          </div>
        </div>
      )}
    </article>
  );
}

export function AdminCertificatesPage(props: { token: string | undefined }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [viewId, setViewId] = useState<string | null>(null);
  const [actionCert, setActionCert] = useState<Cert | null>(null);
  const [actionKind, setActionKind] = useState<"revoke" | "reissue">("revoke");
  const [reason, setReason] = useState("");
  const [correctedName, setCorrectedName] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [manual, setManual] = useState({
    userId: "", level: "A1" as CertLevelId, reason: "", override: false,
  });

  const dataQ = useQuery({
    queryKey: ["adminCertificates", props.token ?? "", query],
    queryFn: () => api.adminCertificates({ token: props.token, query }),
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["adminCertificates"] });
    qc.invalidateQueries({ queryKey: ["platform"] });
    qc.invalidateQueries({ queryKey: ["myCertificates"] });
  };

  const manualMut = useMutation({
    mutationFn: () => api.adminManualIssueCertificate({
      token: props.token, userId: manual.userId, level: manual.level,
      reason: manual.reason, overrideEligibility: manual.override,
    }),
    onError: (e) => { setError(errMsg(e)); setDone(""); },
    onSuccess: (r) => {
      setError("");
      setDone(`صدرت الشهادة اليدوية الموثقة برقم ${r.certificate.code} لصالح ${r.certificate.studentName}، ووصل الطالب إشعار بها.`);
      setManual({ ...manual, reason: "", override: false });
      refresh();
    },
  });
  const revokeMut = useMutation({
    mutationFn: (cert: Cert) => api.adminRevokeCertificate({
      token: props.token, certificateId: cert.id, reason,
    }),
    onError: (e) => { setError(errMsg(e)); setDone(""); },
    onSuccess: () => {
      setError("");
      setDone("أُلغيت الشهادة بسبب موثق، وستظهر Certificate Revoked في التحقق العام، ووصل صاحبها إشعار.");
      setActionCert(null); setReason("");
      refresh();
    },
  });
  const reissueMut = useMutation({
    mutationFn: (cert: Cert) => api.adminReissueCertificate({
      token: props.token, certificateId: cert.id, reason, correctedName,
    }),
    onError: (e) => { setError(errMsg(e)); setDone(""); },
    onSuccess: (r) => {
      setError("");
      setDone(`أُعيد إصدار الشهادة برقم جديد ${r.certificate.code} باسم ${r.certificate.studentName}، وبقي سجل النسخة السابقة مستبدلة.`);
      setActionCert(null); setReason(""); setCorrectedName("");
      refresh();
    },
  });

  const data = dataQ.data;
  const stats = data ? [
    ["كل الشهادات", data.stats.total],
    ["صالحة Valid", data.stats.valid],
    ["ملغاة Revoked", data.stats.revoked],
    ["مستبدلة", data.stats.superseded],
    ["إصدار يدوي", data.stats.manual],
  ] as const : [];

  return (
    <section aria-label="إدارة الشهادات">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--board)] text-[var(--chalk)]">
          <Award size={26} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-black">Certificate Management · إدارة الشهادات</h2>
          <p className="font-bold text-[var(--dim)]">
            BAASHMOHANDIS CERTIFICATE MANAGEMENT SYSTEM — قالب ومتطلبات كل مستوى
            وسجل إصدار وبحث وإلغاء وإعادة إصدار موثقة. بيانات كل شهادة ثابتة بعد
            إصدارها، والتصحيح بإعادة إصدار تحفظ سجل النسخة السابقة.
          </p>
        </div>
      </div>

      {dataQ.isPending && (
        <p className="mt-6 flex items-center gap-2 font-black text-[var(--dim)]">
          <Loader2 size={20} className="animate-spin" /> جارٍ جلب سجل الشهادات…
        </p>
      )}
      <ErrorNote error={dataQ.error} />
      {error && <p className={warnCls} role="alert">{error}</p>}
      {done && <p className={successCls}><Check size={17} /> {done}</p>}

      {data && (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {stats.map(([label, value]) => (
              <div key={label} className="rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] p-4 text-center">
                <p className="text-2xl font-black">{value}</p>
                <p className="text-sm font-black text-[var(--dim)]">{label}</p>
              </div>
            ))}
          </div>

          <form className={`${cardCls} mt-5`}
            onSubmit={(e) => { e.preventDefault(); setQuery(search.trim()); }}>
            <label className={labelCls} htmlFor="cert-admin-search">
              بحث في سجل الشهادات والطلاب برقم الشهادة أو اسم الطالب أو User ID
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input id="cert-admin-search" className={`${inputCls} flex-1`}
                {...FIELDS.adminCertificates.query}
                placeholder="BASH-A1-2026-… أو اسم الطالب أو User ID"
                value={search} onChange={(e) => setSearch(e.target.value)} />
              <button type="submit" className={btnPrimary}>
                <Search size={17} /> بحث
              </button>
              {query && (
                <button type="button" className={btnGhost}
                  onClick={() => { setSearch(""); setQuery(""); }}>
                  عرض الكل
                </button>
              )}
            </div>
          </form>

          <h3 className="mb-3 mt-7 text-lg font-black">سجل الشهادات الصادرة</h3>
          {data.certificates.length === 0 ? (
            <p className={cardCls}>
              {query
                ? "لا شهادات مطابقة لبحثك. جرّب رقم الشهادة كاملًا أو اسم الطالب أو User ID."
                : "لم تصدر أي شهادة بعد. تصدر الشهادة آليًا فور استيفاء الطالب شروط مستوى، أو يدويًا من النموذج أسفل هذه الصفحة بسبب موثق."}
            </p>
          ) : (
            <div className="grid gap-3">
              {data.certificates.map((cert) => (
                <article key={cert.id} className={cardCls}>
                  <div className="flex flex-wrap items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <h4 className="font-black">
                        {cert.studentName} — {cert.levelAr}
                        {cert.kind === "academy" ? " (شهادة أكاديمية كاملة)" : ""}
                      </h4>
                      <p className="text-sm font-bold text-[var(--dim)]">
                        {cert.academyAr} · {cert.courseAr} · إصدار {SOURCE_AR[cert.issueSource] ?? cert.issueSource}
                        {cert.issuedBy ? ` بواسطة ${cert.issuedBy}` : ""}
                      </p>
                      <p className="mt-1 text-sm font-bold">
                        الرقم: <span dir="ltr" className="font-mono font-black">{cert.code}</span>
                        {" · "}الإكمال: {formatCertDate(cert.completedAt)}
                        {" · "}الإصدار: {formatCertDate(cert.issuedAt)}
                        {cert.score !== null ? ` · النتيجة: ${Math.round(cert.score)}%` : ""}
                      </p>
                      <p className="text-sm font-bold text-[var(--dim)]">
                        User ID: <span dir="ltr" className="font-mono">{cert.userId}</span>
                      </p>
                      {cert.issueReason && (
                        <p className="mt-1 text-sm font-bold">سبب الإصدار الموثق: {cert.issueReason}</p>
                      )}
                      {cert.status === "revoked" && cert.revokeReason && (
                        <p className="mt-1 text-sm font-black text-red-700 dark:text-red-300">
                          سبب الإلغاء: {cert.revokeReason}
                        </p>
                      )}
                    </div>
                    {certStatusBadge(cert.status)}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2.5">
                    <button type="button" className={btnGhost} onClick={() => setViewId(cert.id)}>
                      <Eye size={16} /> عرض الشهادة
                    </button>
                    {cert.status === "valid" && (
                      <button type="button" className={btnGhost}
                        onClick={() => {
                          setActionCert(cert); setActionKind("revoke");
                          setReason(""); setError(""); setDone("");
                        }}>
                        <Ban size={16} /> إلغاء موثق
                      </button>
                    )}
                    {cert.status !== "superseded" && (
                      <button type="button" className={btnGhost}
                        onClick={() => {
                          setActionCert(cert); setActionKind("reissue");
                          setReason(""); setCorrectedName(""); setError(""); setDone("");
                        }}>
                        <RefreshCw size={16} /> إعادة إصدار بعد تصحيح
                      </button>
                    )}
                  </div>
                  {actionCert?.id === cert.id && (
                    <div className="mt-4 rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] p-4">
                      <p className="font-black">
                        {actionKind === "revoke"
                          ? `إلغاء شهادة ${cert.code} — ستظهر Certificate Revoked في التحقق العام ويُشعر الطالب.`
                          : `إعادة إصدار شهادة ${cert.code} برقم جديد — تبقى النسخة السابقة في السجل مستبدلة أو ملغاة، ويُشعر الطالب.`}
                      </p>
                      {actionKind === "reissue" && (
                        <div className="mt-3">
                          <label className={labelCls} htmlFor="cert-corrected-name">
                            الاسم المصحح الكامل (اتركه فارغًا إن لم يتغير الاسم)
                          </label>
                          <input id="cert-corrected-name" className={inputCls}
                            {...FIELDS.adminReissueCertificate.correctedName}
                            value={correctedName}
                            onChange={(e) => setCorrectedName(e.target.value)}
                            placeholder={cert.studentName} />
                        </div>
                      )}
                      <div className="mt-3">
                        <label className={labelCls} htmlFor="cert-action-reason">
                          السبب الموثق (إلزامي، يظهر في سجل الأحداث)
                        </label>
                        <textarea id="cert-action-reason" className={inputCls} rows={2}
                          {...FIELDS.adminRevokeCertificate.reason}
                          value={reason} onChange={(e) => setReason(e.target.value)}
                          placeholder={actionKind === "revoke"
                            ? "مثال: صدرت بناء على نتيجة أُلغيت بعد مراجعة الغش في الامتحان النهائي"
                            : "مثال: تصحيح خطأ إملائي في اسم الطالب كما في بطاقة الهوية"} />
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2.5">
                        <button type="button" className={btnPrimary}
                          disabled={reason.trim().length < 3 || revokeMut.isPending || reissueMut.isPending}
                          onClick={() => {
                            if (actionKind === "revoke") revokeMut.mutate(cert);
                            else reissueMut.mutate(cert);
                          }}>
                          {(revokeMut.isPending || reissueMut.isPending)
                            ? <Loader2 size={16} className="animate-spin" />
                            : actionKind === "revoke" ? <Ban size={16} /> : <RefreshCw size={16} />}
                          {actionKind === "revoke" ? "تأكيد الإلغاء الموثق" : "تأكيد إعادة الإصدار"}
                        </button>
                        <button type="button" className={btnGhost}
                          onClick={() => setActionCert(null)}>
                          إلغاء الإجراء
                        </button>
                      </div>
                      {reason.trim().length < 3 && (
                        <p className="mt-2 text-sm font-bold text-[var(--dim)]">
                          اكتب سببًا واضحًا من 3 أحرف على الأقل قبل التأكيد.
                        </p>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}

          <article className={`${cardCls} mt-7`}>
            <h3 className="font-black">إصدار يدوي موثق</h3>
            <p className="mt-1 font-bold text-[var(--dim)]">
              لطالب مستوفٍ شروط المستوى، أو عند استحقاق مثبت خارج النظام بتجاوز
              صريح. يُسجل المسؤول والسبب، ولا تصدر شهادة مكررة لمستوى له شهادة
              صالحة — للتصحيح استخدم إعادة الإصدار.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelCls} htmlFor="cert-manual-student">الطالب</label>
                <select id="cert-manual-student" className={inputCls} value={manual.userId}
                  onChange={(e) => setManual({ ...manual, userId: e.target.value })}>
                  <option value="">اختر طالبًا…</option>
                  {data.students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} — {s.email} — {s.level}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-sm font-bold text-[var(--dim)]">
                  القائمة تعرض أحدث 50 حسابًا؛ ابحث أعلاه بالاسم أو User ID لتضييقها.
                </p>
              </div>
              <div>
                <label className={labelCls} htmlFor="cert-manual-level">المستوى المكتمل</label>
                <select id="cert-manual-level" className={inputCls} value={manual.level}
                  onChange={(e) => setManual({ ...manual, level: e.target.value as CertLevelId })}>
                  {CERT_LEVEL_OPTIONS.map((l) => (
                    <option key={l.id} value={l.id}>{l.label}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mt-4">
              <label className={labelCls} htmlFor="cert-manual-reason">
                سبب الإصدار اليدوي الموثق (إلزامي)
              </label>
              <textarea id="cert-manual-reason" className={inputCls} rows={2}
                {...FIELDS.adminManualIssueCertificate.reason}
                value={manual.reason}
                onChange={(e) => setManual({ ...manual, reason: e.target.value })}
                placeholder="مثال: أكمل المستوى واجتاز الامتحان النهائي، وتأخر الإصدار الآلي لمراجعة الواجب الأخير" />
            </div>
            <div className="mt-3 rounded-2xl bg-[var(--amber-soft)] p-3.5">
              <Toggle
                label="تجاوز موثق لشروط غير مستوفاة داخل النظام (استحقاق مثبت خارجيًا فقط)"
                checked={manual.override}
                onChange={(v) => setManual({ ...manual, override: v })} />
              <p className="text-sm font-bold text-[var(--dim)]">
                بدونه يرفض النظام الإصدار ويعرض ما تبقّى على الطالب. معه يُحفظ
                التجاوز والشروط الناقصة داخل سبب الإصدار في السجل.
              </p>
            </div>
            <button type="button" className={`${btnPrimary} mt-4`}
              disabled={!manual.userId || manual.reason.trim().length < 3 || manualMut.isPending}
              onClick={() => manualMut.mutate()}>
              {manualMut.isPending ? <Loader2 size={17} className="animate-spin" /> : <Award size={17} />}
              إصدار الشهادة يدويًا
            </button>
            {(!manual.userId || manual.reason.trim().length < 3) && (
              <p className="mt-2 text-sm font-bold text-[var(--dim)]">
                اختر الطالب واكتب سببًا موثقًا من 3 أحرف على الأقل لتفعيل الإصدار.
              </p>
            )}
          </article>

          <h3 className="mb-1 mt-8 text-lg font-black">متطلبات استحقاق كل مستوى</h3>
          <p className="mb-3 font-bold text-[var(--dim)]">
            لا تصدر الشهادة لمجرد دخول المستوى أو مشاهدة بعض الدروس. عند استيفاء
            كل الشروط تصبح حالة الطالب Level Completed وتصدر شهادته آليًا مرة
            واحدة مهما تكررت الطلبات.
          </p>
          <div className="grid gap-4">
            {data.requirements.map((req) => (
              <RequirementEditor
                key={`${req.level}:${JSON.stringify(req)}`}
                token={props.token} requirement={req} onSaved={refresh} />
            ))}
          </div>

          <div className="mt-7">
            <TemplateEditor
              key={`tpl:${data.template.version}:${data.template.logoUrl ?? ""}:${data.template.signatureUrl ?? ""}:${data.template.stampUrl ?? ""}`}
              token={props.token} template={data.template} onSaved={refresh} />
          </div>

          <h3 className="mb-3 mt-8 text-lg font-black">سجل أحداث الشهادات</h3>
          {data.events.length === 0 ? (
            <p className={cardCls}>لا أحداث مسجلة بعد؛ سيظهر هنا الإصدار والتنزيل والتحقق والإلغاء وإعادة الإصدار وحفظ القالب والمتطلبات.</p>
          ) : (
            <div className={`${cardCls} overflow-x-auto p-0`}>
              <table className="w-full min-w-[640px] text-start text-sm font-bold">
                <thead>
                  <tr className="border-b-2 border-[var(--border)] text-[var(--dim)]">
                    <th className="p-3.5 text-start">الوقت</th>
                    <th className="p-3.5 text-start">الحدث</th>
                    <th className="p-3.5 text-start">رقم الشهادة</th>
                    <th className="p-3.5 text-start">المسؤول</th>
                    <th className="p-3.5 text-start">السبب / التفاصيل</th>
                  </tr>
                </thead>
                <tbody>
                  {data.events.map((ev) => (
                    <tr key={ev.id} className="border-b border-[var(--border)] last:border-0">
                      <td className="whitespace-nowrap p-3.5">
                        {new Intl.DateTimeFormat("ar-EG-u-ca-gregory-nu-latn", {
                          day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
                          timeZone: "Africa/Khartoum",
                        }).format(new Date(ev.createdAt))}
                      </td>
                      <td className="p-3.5 font-black">{EVENT_AR[ev.event] ?? ev.event}</td>
                      <td className="p-3.5">
                        {ev.code
                          ? <span dir="ltr" className="font-mono">{ev.code}</span>
                          : "—"}
                      </td>
                      <td className="p-3.5" dir="auto">{ev.actor}</td>
                      <td className="p-3.5">{[ev.reason, ev.details].filter(Boolean).join(" · ") || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {viewId && (
        <CertificateViewer token={props.token} certificateId={viewId}
          onClose={() => setViewId(null)} />
      )}
    </section>
  );
}
