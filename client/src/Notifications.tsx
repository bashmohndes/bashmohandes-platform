import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell, Bot, CalendarClock, Check, Copy, Mail, Megaphone, MessageCircle,
  PauseCircle, RotateCcw, Search, Send, Sparkles,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields";
import type { Actions } from "../../server/src/actions";
import type { Platform, PlatformProps } from "./Platform";
import {
  ErrorNote, btnGhost, btnPrimary, cardCls, inputCls, labelCls, successCls, warnCls,
} from "./ui";

const FIELDS = actionFields<typeof Actions>();

export const NOTIF_CATEGORY_AR: Record<string, string> = {
  account: "الحساب Account",
  payment: "الدفع Payment",
  subscription: "الاشتراك Subscription",
  course: "الدورات Course",
  exam: "الامتحانات Exam",
  rewards: "المكافآت Rewards",
  referral: "الإحالات Referral",
  promotional: "ترويجي Promotional",
  announcement: "إعلانات عامة Announcements",
  security: "الأمان Security",
};
export const NOTIF_STATUS_AR: Record<string, string> = {
  delivered: "Delivered — وصل داخل المنصة",
  sent: "Sent — أُرسل/نُشر بتأكيد",
  pending: "Pending — مجدول في الانتظار",
  pending_channel_publish: "Pending — بانتظار نشر القناة",
  queued_not_configured: "Pending — في الانتظار، المزود غير مربوط",
  queued_provider_unverified: "Pending — في الانتظار، الربط غير مختبر",
  queued_template_required: "Pending — في الانتظار، يلزم قالب واتساب معتمد",
  queued_link_required: "Pending — في الانتظار، يلزم ربط رقم واتساب موثق",
  failed: "Failed — فشل",
  cancelled: "Cancelled — ملغي",
  skipped_no_consent: "تُخطي — لا موافقة",
  skipped_preference: "تُخطي — أوقفه الطالب",
};
const CHANNEL_AR: Record<string, string> = {
  in_app: "داخل المنصة", email: "البريد", sms: "SMS",
  whatsapp: "واتساب الخاص", whatsapp_channel: "قناة واتساب",
};
const CATEGORIES = Object.keys(NOTIF_CATEGORY_AR);

type SmartData = ApiResponse<typeof api, "getSmartNotifications">;

/* ================= إعدادات إشعارات الطالب ================= */
export function NotificationSettingsCard(props: PlatformProps) {
  const { platform } = props;
  const me = platform.me;
  const qc = useQueryClient();
  const [draft, setDraft] = useState<null | {
    emailOptIn: boolean; whatsappOptIn: boolean; smsOptIn: boolean;
    educational: boolean; subscriptionPayment: boolean;
    announcementsOffers: boolean; marketing: boolean; phone: string;
  }>(null);
  const value = draft ?? (me ? {
    emailOptIn: me.emailOptIn, whatsappOptIn: me.whatsappOptIn, smsOptIn: me.smsOptIn,
    educational: platform.notificationPrefs.educational,
    subscriptionPayment: platform.notificationPrefs.subscriptionPayment,
    announcementsOffers: platform.notificationPrefs.announcementsOffers,
    marketing: platform.notificationPrefs.marketing,
    phone: me.phone,
  } : null);
  const saveMut = useMutation({
    mutationFn: () => api.updateNotificationPrefs({ token: props.token, ...value! }),
    onSuccess: () => { setDraft(null); void qc.invalidateQueries(); },
  });
  if (!me || !value) return null;
  const toggle = (key: keyof typeof value) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setDraft({ ...value, [key]: e.target.checked });
  const row = (key: "emailOptIn" | "whatsappOptIn" | "smsOptIn" | "educational"
    | "subscriptionPayment" | "announcementsOffers" | "marketing",
    label: string, hint: string) => (
    <label key={key} className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
      <input type="checkbox" checked={value[key]} onChange={toggle(key)}
        className="mt-0.5 h-6 w-6 shrink-0 accent-[#15803d]" />
      <span><span className="block font-black">{label}</span>
        <span className="block text-sm text-[var(--dim)]">{hint}</span></span>
    </label>
  );
  return (
    <section className={cardCls} aria-label="إعدادات الإشعارات">
      <h2 className="flex items-center gap-2 font-black"><Bell size={18} /> إعدادات الإشعارات</h2>
      <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
        إشعارات المنصة الداخلية تصلك هنا فورًا، ونسخة بريدية بموافقتك.
        رسائل الأمان والدفع الضرورية تُدار وفق متطلبات الخدمة ولا تختلط بالتسويق.
      </p>
      <div className="mt-3 grid gap-2.5">
        {row("emailOptIn", "إشعارات البريد الإلكتروني", "تأكيد التسجيل والدفع وتفعيل الاشتراك وقرب الانتهاء والعروض.")}
        {row("smsOptIn", "رسائل SMS", "تنبيهات قصيرة عند ربط مزود الرسائل.")}
        {row("educational", "الإشعارات التعليمية", "الدروس والواجبات والامتحانات والنتائج وتحديثات أكاديميتك.")}
        {row("subscriptionPayment", "إشعارات الاشتراك والدفع", "حالة الدفع والتفعيل والتجديد وقرب الانتهاء.")}
        {row("announcementsOffers", "الإعلانات والعروض", "إعلانات المنصة العامة والعروض التعليمية.")}
        {row("marketing", "الرسائل التسويقية", "موافقة مستقلة: إيقافها يمنع الحملات التسويقية عنك فورًا دون التأثير في إشعارات الخدمة.")}
      </div>
      <label className="mt-3 block">
        <span className={labelCls}>رقم الهاتف / واتساب للتواصل عند الحاجة</span>
        <input {...FIELDS.updateNotificationPrefs.phone} inputMode="tel" dir="ltr"
          value={value.phone} onChange={(e) => setDraft({ ...value, phone: e.target.value })}
          className={inputCls} placeholder="01xxxxxxxx" />
      </label>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" disabled={saveMut.isPending || !draft}
          onClick={() => saveMut.mutate()} className={btnPrimary}>
          {saveMut.isPending ? "جارٍ الحفظ…" : "حفظ إعدادات الإشعارات"}
        </button>
        {platform.settings.whatsappChannelUrl && (
          <a href={platform.settings.whatsappChannelUrl} target="_blank" rel="noreferrer"
            className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[#128c4b] px-5 py-2.5 font-black text-white active:scale-95 transition">
            <MessageCircle size={18} /> تابع قناة باشمهندس
          </a>
        )}
      </div>
      {saveMut.isSuccess && !draft && (
        <p className={successCls} role="status"><Check size={20} className="text-[var(--good)]" strokeWidth={3} /> حُفظت إعدادات إشعاراتك وستُحترم في كل رسالة قادمة.</p>
      )}
      <ErrorNote error={saveMut.error} />
    </section>
  );
}

/* ================= إدارة الإشعارات الذكية ================= */
export function SmartNotificationsAdmin(props: PlatformProps) {
  const { platform } = props;
  const qc = useQueryClient();
  const [filters, setFilters] = useState({ status: "", category: "", channel: "", search: "" });
  const smartQ = useQuery({
    queryKey: ["smart-notifications", filters],
    queryFn: () => api.getSmartNotifications(filters),
  });
  const smart: SmartData | undefined = smartQ.data;
  const invalidate = () => { void qc.invalidateQueries(); };

  const [campaign, setCampaign] = useState({
    title: "", body: "مرحبًا {student_name}، ", category: "announcement",
    channels: ["in_app", "email", "whatsapp"] as string[],
    targetType: "all", targetValue: "", scheduledAt: "", confirm: false,
  });
  const [preview, setPreview] = useState<ApiResponse<typeof api, "adminPreviewCampaign"> | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [copied, setCopied] = useState("");
  const campaignArgs = () => ({
    title: campaign.title, body: campaign.body,
    category: campaign.category as never,
    channels: campaign.channels as never,
    targetType: campaign.targetType as never,
    targetValue: campaign.targetValue,
  });
  const previewMut = useMutation({
    mutationFn: () => api.adminPreviewCampaign(campaignArgs()),
    onSuccess: (r) => { setPreview(r); setFormError(null); },
  });
  const createMut = useMutation({
    mutationFn: () => api.adminCreateCampaign({
      ...campaignArgs(), scheduledAt: campaign.scheduledAt, confirm: campaign.confirm,
    }),
    onSuccess: () => { setPreview(null); setCampaign({ ...campaign, confirm: false }); invalidate(); },
  });
  const draftMut = useMutation({
    mutationFn: () => api.adminDraftNotification({
      title: campaign.title, body: campaign.body, category: campaign.category as never,
    }),
    onSuccess: (r) => {
      setCampaign({ ...campaign, title: r.title, body: r.body });
      setFormError(r.noteAr);
    },
  });
  const stopMut = useMutation({
    mutationFn: (campaignId: string) => api.adminStopCampaign({ campaignId }),
    onSuccess: invalidate,
  });
  const publishMut = useMutation({
    mutationFn: (campaignId: string) => api.adminMarkChannelPublished({ campaignId }),
    onSuccess: invalidate,
  });
  const retryMut = useMutation({
    mutationFn: (deliveryId: string) => api.adminRetryDelivery({ deliveryId }),
    onSuccess: invalidate,
  });
  const queueMut = useMutation({
    mutationFn: () => api.adminProcessNotificationQueue({}),
    onSuccess: invalidate,
  });

  const [providerForm, setProviderForm] = useState<null | Record<string, string | boolean>>(null);
  const pf = providerForm ?? {
    emailProvider: platform.settings.emailProvider,
    emailFrom: platform.settings.emailFrom,
    emailDomainVerified: platform.settings.emailDomainVerified,
    whatsappBusinessNumber: platform.settings.whatsappBusinessNumber,
    whatsappPhoneNumberId: platform.settings.whatsappPhoneNumberId,
    whatsappTemplateNamespace: platform.settings.whatsappTemplateNamespace,
    whatsappChannelName: platform.settings.whatsappChannelName || "منصة باشمهندس التعليمية 🎓",
    whatsappChannelUrl: platform.settings.whatsappChannelUrl,
    supportWhatsapp: platform.settings.supportWhatsapp,
  };
  const providerMut = useMutation({
    mutationFn: () => api.adminSaveNotificationSettings({
      emailProvider: String(pf.emailProvider), emailFrom: String(pf.emailFrom),
      emailDomainVerified: Boolean(pf.emailDomainVerified),
      whatsappBusinessNumber: String(pf.whatsappBusinessNumber),
      whatsappPhoneNumberId: String(pf.whatsappPhoneNumberId),
      whatsappTemplateNamespace: String(pf.whatsappTemplateNamespace),
      whatsappChannelName: String(pf.whatsappChannelName),
      whatsappChannelUrl: String(pf.whatsappChannelUrl),
      supportWhatsapp: String(pf.supportWhatsapp),
    }),
    onSuccess: () => { setProviderForm(null); invalidate(); },
  });

  // إعدادات Brevo: المفتاح يُدخل هنا مرة واحدة ويُحفظ في الخادم فقط،
  // ولا يعود للواجهة إلا مقنّعًا. تركه فارغًا عند الحفظ يبقي المحفوظ.
  const brevo = smart?.providers.email.brevo;
  const [brevoDraft, setBrevoDraft] = useState<null | {
    apiKey: string; senderName: string; senderEmail: string; testEmail: string;
  }>(null);
  const bf = brevoDraft ?? {
    apiKey: "",
    senderName: brevo?.senderName || "باشمهندس التعليمية",
    senderEmail: brevo?.senderEmail ?? "",
    testEmail: brevo?.senderEmail ?? "",
  };
  const [brevoFormError, setBrevoFormError] = useState<string | null>(null);
  const [confirmClearKey, setConfirmClearKey] = useState(false);
  const brevoSaveMut = useMutation({
    mutationFn: (clearApiKey: boolean) => api.adminSaveBrevoSettings({
      apiKey: clearApiKey ? "" : bf.apiKey,
      clearApiKey,
      senderName: bf.senderName,
      senderEmail: bf.senderEmail,
    }),
    onSuccess: () => {
      setBrevoDraft(null); setBrevoFormError(null); setConfirmClearKey(false);
      invalidate();
    },
  });
  const brevoTestMut = useMutation({
    mutationFn: () => api.adminTestBrevoEmail({ testEmail: bf.testEmail }),
    onSuccess: invalidate,
  });
  const validateBrevo = () => {
    if (!bf.senderName.trim()) {
      setBrevoFormError("اكتب اسم المرسل كما سيظهر للطلاب، مثل: باشمهندس التعليمية.");
      return false;
    }
    if (bf.senderEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(bf.senderEmail.trim())) {
      setBrevoFormError("اكتب بريد مرسل صحيحًا — وهو البريد الموثّق في Brevo ضمن Senders.");
      return false;
    }
    if (bf.apiKey.trim() && bf.apiKey.trim().startsWith("xsmtpsib-")) {
      setBrevoFormError("هذا مفتاح SMTP، والمنصة تحتاج مفتاح API يبدأ بـ xkeysib- من Brevo ← SMTP & API ← API Keys.");
      return false;
    }
    setBrevoFormError(null);
    return true;
  };

  const templates = platform.templates ?? [];
  const [eventKey, setEventKey] = useState("payment_confirmed");
  const current = templates.find((t) => t.eventKey === eventKey);
  const [tplDraft, setTplDraft] = useState<null | {
    title: string; body: string; channels: string[]; enabled: boolean;
    category: string; whatsappTemplateName: string;
  }>(null);
  const tpl = tplDraft ?? {
    title: current?.title ?? "", body: current?.body ?? "",
    channels: (current?.channels ?? "in_app").split(",").filter(Boolean),
    enabled: current?.enabled ?? true,
    category: current?.category ?? "announcement",
    whatsappTemplateName: current?.whatsappTemplateName ?? "",
  };
  const tplMut = useMutation({
    mutationFn: () => api.adminSaveTemplate({
      eventKey, title: tpl.title, body: tpl.body, channels: tpl.channels.join(","),
      enabled: tpl.enabled, category: tpl.category,
      whatsappTemplateName: tpl.whatsappTemplateName,
    }),
    onSuccess: () => { setTplDraft(null); invalidate(); },
  });

  const students = useMemo(
    () => (platform.students ?? []).filter((s) => s.role === "student"), [platform.students]);
  const validateCampaign = () => {
    if (!campaign.title.trim()) { setFormError("اكتب عنوان الإشعار أولًا."); return false; }
    if (campaign.channels.length === 0 && campaign.targetType !== "channel") {
      setFormError("اختر قناة إرسال واحدة على الأقل."); return false;
    }
    if (campaign.targetType === "student" && !campaign.targetValue) {
      setFormError("اختر الطالب المستلم."); return false;
    }
    if ((campaign.targetType === "academy" || campaign.targetType === "subscription_status"
      || campaign.targetType === "level") && !campaign.targetValue) {
      setFormError("اختر الفئة المستهدفة."); return false;
    }
    setFormError(null); return true;
  };
  const copyText = async (label: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(label); } catch { setCopied(""); }
  };

  return (
    <div className="mt-4 grid gap-4">
      <section className="overflow-hidden rounded-[24px] text-white shadow-lg"
        style={{ background: "linear-gradient(145deg, #052e22, var(--board) 55%, var(--board-2))" }}>
        <div className="p-5 sm:p-6">
          <p className="en text-sm font-black tracking-wide text-[var(--chalk)]" dir="ltr">
            BAASHMOHANDIS SMART NOTIFICATION CENTER
          </p>
          <h2 className="mt-1 flex items-center gap-2 text-2xl font-black">
            <Bot size={26} /> إدارة الإشعارات الذكية
            <span className="en text-sm font-bold opacity-80" dir="ltr">SMART NOTIFICATIONS MANAGEMENT</span>
          </h2>
          <p className="mt-2 max-w-3xl leading-relaxed opacity-95">
            <b>BAASHMOHANDIS AI NOTIFICATION BOT</b> يستقبل أحداث التسجيل والدفع والاشتراكات والدورات
            والامتحانات والعروض والمكافآت والإحالات والإدارة، فيصنفها ويخصصها باسم الطالب وحالته
            وأكاديميته ودوراته وتفضيلاته، ويختار القناة، ويسجل كل محاولة. لا يخترع معلومة دفع أو
            اشتراك أو عرض، ولا يملك تعديل مدفوعات أو منح اشتراكات.
          </p>
          {smart && (
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              {[
                [smart.stats.total, "رسالة مسجلة"], [smart.stats.delivered, "Delivered وصلت"],
                [smart.stats.pending, "Pending في الانتظار"], [smart.stats.failed, "Failed فاشلة"],
                [smart.stats.skipped, "تُخطيت لموافقة/تفضيل"], [smart.stats.cancelled, "Cancelled ملغاة"],
              ].map(([v, l]) => (
                <div key={String(l)} className="rounded-2xl bg-white/10 p-3 text-center">
                  <p className="text-xl font-black text-[var(--chalk)]">{v}</p>
                  <p className="text-xs font-bold opacity-90">{l}</p>
                </div>
              ))}
            </div>
          )}
          <button type="button" disabled={queueMut.isPending} onClick={() => queueMut.mutate()}
            className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[var(--chalk)] px-5 py-2.5 font-black text-[#241a02] active:scale-95 transition disabled:opacity-60">
            <RotateCcw size={18} /> {queueMut.isPending ? "جارٍ تشغيل الطابور…" : "تشغيل طابور الإشعارات الآن"}
          </button>
          {queueMut.data && (
            <p className="mt-2 font-bold" role="status">
              حملات مجدولة أُرسلت: {queueMut.data.campaignsSent} · تسليمات عولجت: {queueMut.data.deliveriesProcessed} · إعادة محاولة: {queueMut.data.retries}
            </p>
          )}
        </div>
      </section>

      {/* قنوات الإرسال وحالة الربط الصادقة */}
      <section className={cardCls} aria-label="قنوات الإشعارات وربط المزودين">
        <h2 className="font-black">قنوات الإرسال — البريد وقناة المنصة</h2>
        {smartQ.isPending && <p className="mt-2 text-[var(--dim)]">جارٍ تحميل حالة المركز…</p>}
        <ErrorNote error={smartQ.error} />
        {smart && (
          <div className="mt-3 grid gap-3 lg:grid-cols-3">
            {[
              { icon: <Mail size={20} />, title: "البريد الإلكتروني — Brevo", state: smart.providers.email.state, note: smart.providers.email.noteAr },
              { icon: <Megaphone size={20} />, title: `قناة واتساب — ${smart.providers.channel.name}`, state: smart.providers.channel.state, note: smart.providers.channel.noteAr },
            ].map((c) => (
              <article key={c.title} className="rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] p-4">
                <p className="flex items-center gap-2 font-black">{c.icon} {c.title}</p>
                <p className={`mt-1.5 inline-block rounded-full px-3 py-0.5 text-sm font-black text-white ${c.state === "connected" ? "bg-[#15803d]" : c.state === "not_configured" ? "bg-[var(--coral)]" : "bg-[#b45309]"}`}>
                  {c.state === "connected" ? "متصل ومختبر بإرسال فعلي" : c.state === "not_configured" ? "غير مربوط بعد" : c.state === "channel_ready_manual" ? "الرابط جاهز — النشر يدوي مؤكد" : "بيانات محفوظة — الربط غير مختبر"}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{c.note}</p>
              </article>
            ))}
          </div>
        )}
        <form noValidate className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(e) => {
          e.preventDefault(); providerMut.mutate();
        }}>
          {([
            ["whatsappChannelName", "قناة باشمهندس الرسمية — اسم القناة", "rtl"],
            ["whatsappChannelUrl", "قناة باشمهندس الرسمية — رابط القناة", "ltr"],
            ["supportWhatsapp", "رقم واتساب الدعم للطلاب", "ltr"],
          ] as const).map(([key, label, dir]) => (
            <label key={key}><span className={labelCls}>{label}</span>
              <input value={String(pf[key] ?? "")} dir={dir} className={inputCls}
                onChange={(e) => setProviderForm({ ...pf, [key]: e.target.value })} /></label>
          ))}
          <label className="flex cursor-pointer items-center gap-2.5 font-bold">
            <input type="checkbox" checked={Boolean(pf.emailDomainVerified)}
              onChange={(e) => setProviderForm({ ...pf, emailDomainVerified: e.target.checked })}
              className="h-6 w-6 accent-[#15803d]" />
            تحققت من إعدادات نطاق إرسال البريد (SPF/DKIM)
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={providerMut.isPending} className={btnPrimary}>
              {providerMut.isPending ? "جارٍ الحفظ…" : "حفظ إعدادات القنوات"}
            </button>
            {providerMut.isSuccess && !providerForm && (
              <p className={successCls} role="status"><Check size={20} className="text-[var(--good)]" strokeWidth={3} /> حُفظت إعدادات القنوات. إعدادات Brevo ومفتاحه في القسم التالي وتُحفظ في الخادم فقط.</p>
            )}
          </div>
          <ErrorNote error={providerMut.error} />
        </form>
      </section>

      {/* مزود البريد Brevo: مفتاح في الخادم فقط + اختبار إرسال فعلي */}
      <section className={cardCls} aria-label="إعدادات Brevo للبريد الإلكتروني">
        <h2 className="flex items-center gap-2 font-black">
          <Mail size={19} /> إعدادات Brevo — بريد المنصة
          <span className="en text-sm font-bold text-[var(--dim)]" dir="ltr">BREVO TRANSACTIONAL EMAIL</span>
        </h2>
        <p className="mt-1 leading-relaxed text-[var(--dim)]">
          بهذا الربط تُرسل رموز OTP وتأكيدات الحساب والدفع وإشعارات البريد وطلبات الدعم
          فعليًا عبر Brevo. مفتاح API يُحفظ في الخادم فقط ويظهر هنا مقنّعًا، ولا يُعرض
          كاملًا أبدًا. عند غياب المفتاح أو فشل الإرسال تبقى الرسائل في الانتظار أو
          فاشلة بصدق في سجل التسليم، دون ادعاء إرسال.
        </p>
        {brevo && (
          <p className="mt-3">
            <span className={`inline-block rounded-full px-3 py-1 text-sm font-black text-white ${
              brevo.connected ? "bg-[#15803d]"
                : brevo.status === "error" ? "bg-[var(--coral)]"
                : brevo.configured ? "bg-[#b45309]" : "bg-[var(--coral)]"}`}>
              {brevo.connected ? "Brevo متصل ومختبر بإرسال فعلي ناجح"
                : brevo.status === "error" ? "Brevo مهيأ لكن آخر إرسال فشل"
                : brevo.configured ? "إعدادات Brevo محفوظة — اختبر الإرسال للتأكد"
                : "Brevo غير مربوط بعد"}
            </span>
            {brevo.hasApiKey && (
              <span className="ms-2 font-bold">
                المفتاح المحفوظ: <span className="en" dir="ltr">{brevo.apiKeyMasked}</span>
              </span>
            )}
          </p>
        )}
        {brevo && (!brevo.hasApiKey || brevo.keyKind === "smtp" || brevo.lastError) && (
          <p className={warnCls} role="status">
            تشخيص آخر فشل إرسال (للإدارة فقط)
            {brevo.lastErrorAt ? ` (${brevo.lastErrorAt.slice(0, 16).replace("T", " ")})` : ""}:{" "}
            {!brevo.hasApiKey
              ? "لا مفتاح Brevo واصل للخدمة: لا في متغيرات Railway المنشورة ولا محفوظ هنا، فالرمز لم يُرسل أصلًا. الحل الفوري: الصق مفتاح API يبدأ بـ xkeysib- في حقل «مفتاح Brevo API» تحت واضغط «حفظ إعدادات Brevo»، ثم «اختبار إرسال Brevo» لبريد الطالب، ثم يطلب الطالب رمزًا جديدًا. أو ضع BREVO_API_KEY في Variables الخاصة بخدمة bashmohandes-platform في Railway واضغط Deploy."
              : brevo.keyKind === "smtp"
              ? "المفتاح المضبوط مفتاح SMTP يبدأ بـ xsmtpsib-، والمنصة تحتاج مفتاح API يبدأ بـ xkeysib- من Brevo ← SMTP & API ← API Keys."
              : brevo.lastErrorCategory === "ip_blocked"
                ? "Brevo يحجب عنوان IP الخاص بخادم المنصة (عناوين IP المعتمدة). افتح Brevo ← الأمان ← عناوين IP المعتمدة وعطّل حجب العناوين غير المعروفة، لأن عنوان خادم Railway يتغير، ثم اطلب رمزًا جديدًا."
                : brevo.lastErrorCategory === "key_rejected"
                  ? "Brevo رفض مفتاح API. أنشئ مفتاحًا جديدًا يبدأ بـ xkeysib- وحدّث BREVO_API_KEY في Railway ثم أعد النشر."
                  : brevo.lastErrorCategory === "network" || brevo.lastErrorCategory === "network_timeout"
                    ? "خادم المنصة لم يصل إلى Brevo (شبكة صادرة مقيدة أو مهلة). تحقق من حساب Railway عبر railway.com/verify ثم أعد النشر."
                    : brevo.lastError}
            {brevo.keySource === "env" ? " مصدر المفتاح: متغيرات Railway." : ""}
          </p>
        )}
        {brevo && (!brevo.hasApiKey || brevo.lastError) && (
          <button type="button" className={btnGhost}
            onClick={() => {
              const text = `تشخيص Brevo: hasApiKey=${brevo.hasApiKey} keySource=${brevo.keySource} keyKind=${brevo.keyKind} category=${brevo.lastErrorCategory || "-"} at=${brevo.lastErrorAt || "-"} error=${brevo.lastError || "لا مفتاح واصل للخدمة"}`;
              void navigator.clipboard?.writeText(text);
              setCopied("brevo-diag");
            }}>
            <Copy size={17} /> {copied === "brevo-diag" ? "نُسخ التشخيص ✓" : "نسخ التشخيص"}
          </button>
        )}
        {brevo?.lastTestSummary && (
          <p className={brevo.lastTestStatus === "success" ? successCls : warnCls} role="status">
            آخر اختبار{brevo.lastTestAt ? ` (${brevo.lastTestAt.slice(0, 16).replace("T", " ")})` : ""}: {brevo.lastTestSummary}
          </p>
        )}
        <form noValidate className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(e) => {
          e.preventDefault();
          if (validateBrevo()) brevoSaveMut.mutate(false);
        }}>
          <label className="sm:col-span-2">
            <span className={labelCls}>
              مفتاح Brevo API {brevo?.hasApiKey ? `(محفوظ: ${brevo.apiKeyMasked} — اتركه فارغًا للإبقاء عليه)` : ""}
            </span>
            <input {...FIELDS.adminSaveBrevoSettings.apiKey} type="password" dir="ltr"
              autoComplete="off" value={bf.apiKey}
              onChange={(e) => setBrevoDraft({ ...bf, apiKey: e.target.value })}
              className={`${inputCls} en`}
              placeholder={brevo?.hasApiKey ? "•••••••• — الصق مفتاحًا جديدًا للاستبدال" : "xkeysib-…"} />
            <span className="mt-1 block text-sm text-[var(--dim)]">
              من Brevo: SMTP &amp; API ← API Keys ← إنشاء مفتاح يبدأ بـ
              {" "}<span className="en" dir="ltr">xkeysib-</span> (ليس مفتاح SMTP).
            </span>
          </label>
          <label>
            <span className={labelCls}>اسم المرسل</span>
            <input {...FIELDS.adminSaveBrevoSettings.senderName} value={bf.senderName}
              onChange={(e) => setBrevoDraft({ ...bf, senderName: e.target.value })}
              className={inputCls} placeholder="باشمهندس التعليمية" />
          </label>
          <label>
            <span className={labelCls}>بريد المرسل (الموثّق في Brevo ضمن Senders)</span>
            <input {...FIELDS.adminSaveBrevoSettings.senderEmail} type="email" dir="ltr"
              value={bf.senderEmail}
              onChange={(e) => setBrevoDraft({ ...bf, senderEmail: e.target.value })}
              className={`${inputCls} en`} placeholder="school@example.com" />
          </label>
          <label className="sm:col-span-2">
            <span className={labelCls}>بريد استلام رسالة الاختبار</span>
            <input {...FIELDS.adminTestBrevoEmail.testEmail} type="email" dir="ltr"
              value={bf.testEmail}
              onChange={(e) => setBrevoDraft({ ...bf, testEmail: e.target.value })}
              className={`${inputCls} en`} placeholder="بريدك الشخصي لاستلام الاختبار" />
          </label>
          {brevoFormError && <p className={`${warnCls} sm:col-span-2`} role="alert">⚠️ {brevoFormError}</p>}
          <div className="flex flex-wrap items-center gap-2.5 sm:col-span-2">
            <button type="submit" disabled={brevoSaveMut.isPending} className={btnPrimary}>
              {brevoSaveMut.isPending ? "جارٍ الحفظ…" : "حفظ إعدادات Brevo"}
            </button>
            <button type="button" disabled={brevoTestMut.isPending}
              onClick={() => {
                if (brevoDraft && (bf.apiKey.trim() || bf.senderEmail !== (brevo?.senderEmail ?? ""))) {
                  setBrevoFormError("احفظ إعدادات Brevo أولًا، ثم اضغط اختبار الإرسال.");
                  return;
                }
                setBrevoFormError(null);
                brevoTestMut.mutate();
              }}
              className={btnGhost}>
              <Send size={17} /> {brevoTestMut.isPending ? "جارٍ إرسال الاختبار… يعيد المحاولة تلقائيًا عند بطء الاتصال، انتظر حتى دقيقة" : "اختبار إرسال Brevo"}
            </button>
            {brevo?.hasApiKey && !confirmClearKey && (
              <button type="button" onClick={() => setConfirmClearKey(true)} className={btnGhost}>
                حذف مفتاح Brevo
              </button>
            )}
            {confirmClearKey && (
              <>
                <span className="font-bold">حذف المفتاح يوقف إرسال البريد فورًا. تأكيد؟</span>
                <button type="button" disabled={brevoSaveMut.isPending}
                  onClick={() => brevoSaveMut.mutate(true)} className={btnGhost}>
                  نعم، احذف المفتاح
                </button>
                <button type="button" onClick={() => setConfirmClearKey(false)} className={btnGhost}>
                  تراجع
                </button>
              </>
            )}
          </div>
          {brevoSaveMut.data && !brevoDraft && (
            <p className={`${successCls} sm:col-span-2`} role="status">
              <Check size={20} className="text-[var(--good)]" strokeWidth={3} /> {brevoSaveMut.data.noteAr}
            </p>
          )}
          {brevoTestMut.data && (
            <p className={`${brevoTestMut.data.ok ? successCls : warnCls} sm:col-span-2`} role="status">
              {brevoTestMut.data.ok
                ? <Check size={20} className="text-[var(--good)]" strokeWidth={3} />
                : "⚠️ "} {brevoTestMut.data.noteAr}
            </p>
          )}
          <div className="sm:col-span-2">
            <ErrorNote error={brevoSaveMut.error ?? brevoTestMut.error} />
          </div>
        </form>
      </section>

      {/* إنشاء إشعار / حملة */}
      <section className={cardCls} aria-label="إنشاء إشعار أو حملة">
        <h2 className="flex items-center gap-2 font-black"><Send size={19} /> إنشاء إشعار جديد أو حملة</h2>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
          المتغيرات: <span className="en" dir="ltr">{"{student_name} {level_name} {expiry_date} {days_remaining}"}</span>
          {" "}تُستبدل ببيانات كل طالب الحقيقية. عاين أولًا، وراجع نموذج الرسالة وعدد المستلمين،
          ثم أكّد الإرسال الجماعي.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label><span className={labelCls}>عنوان الإشعار</span>
            <input {...FIELDS.adminCreateCampaign.title} value={campaign.title}
              onChange={(e) => { setCampaign({ ...campaign, title: e.target.value }); setPreview(null); }}
              className={inputCls} placeholder="مثال: دورة جديدة في أكاديميتك" /></label>
          <label><span className={labelCls}>نوع الرسالة</span>
            <select value={campaign.category} className={inputCls}
              onChange={(e) => { setCampaign({ ...campaign, category: e.target.value }); setPreview(null); }}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{NOTIF_CATEGORY_AR[c]}</option>)}
            </select></label>
          <label className="sm:col-span-2"><span className={labelCls}>نص الرسالة</span>
            <textarea {...FIELDS.adminCreateCampaign.body} rows={4} value={campaign.body}
              onChange={(e) => { setCampaign({ ...campaign, body: e.target.value }); setPreview(null); }}
              className={inputCls} /></label>
          <label><span className={labelCls}>الجمهور المستهدف</span>
            <select value={campaign.targetType} className={inputCls}
              onChange={(e) => setCampaign({ ...campaign, targetType: e.target.value, targetValue: "" })}>
              <option value="all">كل الطلاب المسجلين</option>
              <option value="student">طالب محدد (رسالة خاصة)</option>
              <option value="academy">أكاديمية محددة</option>
              <option value="subscription_status">حسب حالة الاشتراك</option>
              <option value="level">دورة/مستوى مشترك فيه</option>
              <option value="channel">قناة واتساب الرسمية (إعلان عام)</option>
            </select></label>
          {campaign.targetType === "student" && (
            <label><span className={labelCls}>الطالب</span>
              <select value={campaign.targetValue} className={inputCls}
                onChange={(e) => setCampaign({ ...campaign, targetValue: e.target.value })}>
                <option value="">اختر طالبًا…</option>
                {students.map((s) => <option key={s.id} value={s.id}>{s.name} — {s.email}</option>)}
              </select></label>
          )}
          {campaign.targetType === "academy" && (
            <label><span className={labelCls}>الأكاديمية</span>
              <select value={campaign.targetValue} className={inputCls}
                onChange={(e) => setCampaign({ ...campaign, targetValue: e.target.value })}>
                <option value="">اختر أكاديمية…</option>
                <option value="basic">Basic English Academy — الأساسيات</option>
                <option value="tasahil">Tasahil Scientific Academy — تساهيل العلمي</option>
                <option value="deep">Deep English Academy — الإنجليزية العميقة</option>
              </select></label>
          )}
          {campaign.targetType === "subscription_status" && (
            <label><span className={labelCls}>حالة الاشتراك</span>
              <select value={campaign.targetValue} className={inputCls}
                onChange={(e) => setCampaign({ ...campaign, targetValue: e.target.value })}>
                <option value="">اختر الحالة…</option>
                <option value="active">اشتراك مفعّل</option>
                <option value="expired">اشتراك منتهٍ</option>
                <option value="pending_payment">دفع بانتظار الاعتماد</option>
                <option value="none">مسجل بلا اشتراك</option>
              </select></label>
          )}
          {campaign.targetType === "level" && (
            <label><span className={labelCls}>الدورة/المستوى</span>
              <select value={campaign.targetValue} className={inputCls}
                onChange={(e) => setCampaign({ ...campaign, targetValue: e.target.value })}>
                <option value="">اختر دورة…</option>
                {["KIDS", "A1", "A2", "B1", "B2", "C1", "C2", "MED", "TASAHIL", "DEEP"]
                  .map((l) => <option key={l} value={l}>{l}</option>)}
              </select></label>
          )}
          <fieldset>
            <legend className="text-sm font-black">قنوات الإرسال</legend>
            <div className="mt-1.5 flex flex-wrap gap-3">
              {([["in_app", "داخل المنصة"], ["email", "حملة بريد"], ["whatsapp", "حملة واتساب"], ["sms", "SMS"]] as const).map(([ch, label]) => (
                <label key={ch} className="flex cursor-pointer items-center gap-2 font-bold">
                  <input type="checkbox" disabled={campaign.targetType === "channel"}
                    checked={campaign.targetType === "channel" ? false : campaign.channels.includes(ch)}
                    onChange={(e) => setCampaign({
                      ...campaign,
                      channels: e.target.checked
                        ? [...campaign.channels, ch]
                        : campaign.channels.filter((c) => c !== ch),
                    })} className="h-6 w-6 accent-[#15803d]" />
                  {label}
                </label>
              ))}
            </div>
            {campaign.targetType === "channel" && (
              <p className="mt-1 text-sm font-bold text-[var(--dim)]">
                إعلان عام للقناة فقط — بلا أي بيانات طالب شخصية، ومنفصل عن الرسائل الخاصة.
              </p>
            )}
          </fieldset>
          <label><span className={labelCls}>جدولة الإرسال (اختياري — فارغ = الآن)</span>
            <input type="datetime-local" value={campaign.scheduledAt} className={inputCls}
              onChange={(e) => setCampaign({ ...campaign, scheduledAt: e.target.value })} /></label>
        </div>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <button type="button" disabled={draftMut.isPending}
            onClick={() => { if (validateCampaign()) draftMut.mutate(); }} className={btnGhost}>
            <Sparkles size={18} /> {draftMut.isPending ? "المساعد يصوغ…" : "صياغة بالمساعد الذكي"}
          </button>
          <button type="button" disabled={previewMut.isPending}
            onClick={() => { if (validateCampaign()) previewMut.mutate(); }} className={btnGhost}>
            <Search size={18} /> {previewMut.isPending ? "جارٍ المعاينة…" : "معاينة قبل الإرسال"}
          </button>
        </div>
        {formError && <p className={warnCls} role="alert">{formError}</p>}
        <ErrorNote error={previewMut.error ?? draftMut.error} />
        {preview && (
          <div className="mt-4 rounded-2xl border-2 border-[var(--good)] bg-[var(--good-soft)] p-4" role="region" aria-label="معاينة الحملة">
            <p className="font-black">
              المستلمون فعليًا: {preview.recipients}
              {preview.excludedSuspended > 0 ? ` · مستبعد موقوفون: ${preview.excludedSuspended}` : ""}
              {preview.excludedMarketingOff > 0 ? ` · مستبعد أوقفوا التسويق: ${preview.excludedMarketingOff}` : ""}
            </p>
            <p className="mt-1 text-sm font-bold">
              التصنيف المقترح من النص: {NOTIF_CATEGORY_AR[preview.suggestedCategory] ?? preview.suggestedCategory}
              {preview.suggestedCategory !== campaign.category ? " — راجع اختيارك قبل الإرسال." : " — مطابق لاختيارك."}
            </p>
            <div className="mt-3 rounded-2xl bg-[var(--surface)] p-4">
              <p className="text-xs font-black text-[var(--dim)]">نموذج كما سيصل إلى: {preview.sampleName}</p>
              <p className="mt-1 font-black">{preview.sampleTitle}</p>
              <p className="mt-1 whitespace-pre-wrap leading-relaxed">{preview.sampleBody}</p>
            </div>
            {preview.warnings.map((w) => <p key={w} className="mt-2 font-bold text-[var(--coral)]">⚠️ {w}</p>)}
            {preview.recipients > 1 && (
              <label className="mt-3 flex cursor-pointer items-start gap-2.5 font-black">
                <input type="checkbox" checked={campaign.confirm}
                  onChange={(e) => setCampaign({ ...campaign, confirm: e.target.checked })}
                  className="mt-0.5 h-6 w-6 accent-[#15803d]" />
                أؤكد إرسال هذه الحملة الجماعية إلى {preview.recipients} طالبًا بعد مراجعة المعاينة.
              </label>
            )}
            <button type="button" disabled={createMut.isPending || (preview.recipients > 1 && !campaign.confirm)}
              onClick={() => createMut.mutate()} className={`${btnPrimary} mt-3`}>
              <CalendarClock size={18} />
              {createMut.isPending ? "جارٍ التنفيذ…"
                : campaign.scheduledAt ? "جدولة الحملة" : "إرسال الآن"}
            </button>
          </div>
        )}
        {createMut.data && (
          <p className={successCls} role="status">
            <Check size={20} className="text-[var(--good)]" strokeWidth={3} /> {createMut.data.noteAr}
          </p>
        )}
        <ErrorNote error={createMut.error} />
      </section>

      {/* الحملات */}
      <section className={cardCls} aria-label="الحملات والإعلانات">
        <h2 className="font-black">الحملات وإعلانات القناة</h2>
        {smart && smart.campaigns.length === 0 && (
          <p className="mt-2 text-[var(--dim)]">لا حملات بعد. أنشئ أول إشعار من النموذج أعلاه.</p>
        )}
        <div className="mt-3 grid gap-2.5">
          {(smart?.campaigns ?? []).map((c) => (
            <article key={c.id} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-black">{c.title}</p>
                <span className="rounded-full bg-black/5 px-2.5 py-0.5 text-xs font-black dark:bg-white/10">
                  {NOTIF_CATEGORY_AR[c.category] ?? c.category}
                </span>
                <span className="rounded-full bg-black/5 px-2.5 py-0.5 text-xs font-black dark:bg-white/10">
                  {c.status === "scheduled" ? `مجدولة ${c.scheduledAt?.slice(0, 16).replace("T", " ") ?? ""}`
                    : c.status === "sent" ? "أُرسلت داخل المنصة"
                    : c.status === "partially_failed" ? "أُرسلت جزئيًا — فيها فشل"
                    : c.status === "stopped" ? "موقوفة" : c.status}
                </span>
                <span className="text-sm font-bold text-[var(--dim)]">
                  {c.targetType === "channel" ? "قناة واتساب" : `${c.totalRecipients} مستلم`}
                  {" · "}{c.channels.split(",").map((ch) => CHANNEL_AR[ch] ?? ch).join(" + ")}
                  {" · "}{c.createdAt.slice(0, 10)}
                </span>
              </div>
              {c.body && <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-[var(--dim)]">{c.body}</p>}
              <div className="mt-2.5 flex flex-wrap gap-2">
                {c.targetType === "channel" && (
                  <>
                    <button type="button" className={btnGhost}
                      onClick={() => void copyText(c.id, `${c.title}\n\n${c.body}`)}>
                      <Copy size={17} /> {copied === c.id ? "نُسخ النص ✓" : "نسخ نص الإعلان للنشر"}
                    </button>
                    <button type="button" disabled={publishMut.isPending} className={btnGhost}
                      onClick={() => publishMut.mutate(c.id)}>
                      <Check size={17} /> نشرتُه في القناة — تأكيد
                    </button>
                  </>
                )}
                {(c.status === "scheduled" || c.status === "sending") && (
                  <button type="button" disabled={stopMut.isPending} className={btnGhost}
                    onClick={() => stopMut.mutate(c.id)}>
                    <PauseCircle size={17} /> إيقاف الحملة
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
        <ErrorNote error={stopMut.error ?? publishMut.error} />
      </section>

      {/* القوالب مصنفة */}
      <section className={cardCls} aria-label="قوالب رسائل الإشعارات">
        <h2 className="font-black">قوالب الرسائل حسب التصنيف</h2>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
          المتغيرات: <span className="en" dir="ltr">{"{student_name} {level_name} {days_remaining} {expiry_date} {discount_percentage} {coupon_code} {score}"}</span>
          {" "}— تُستبدل ببيانات الطالب الحقيقية من قاعدة البيانات فقط.
        </p>
        <div className="mt-3 grid gap-4 lg:grid-cols-[260px_1fr]">
          <div className="grid content-start gap-1.5" role="group" aria-label="أحداث الإشعارات">
            {CATEGORIES.map((cat) => {
              const items = templates.filter((t) => t.category === cat);
              if (!items.length) return null;
              return (
                <div key={cat}>
                  <p className="px-2 pb-1 pt-2 text-xs font-black text-[var(--dim)]">{NOTIF_CATEGORY_AR[cat]}</p>
                  {items.map((t) => (
                    <button key={t.eventKey} type="button" aria-pressed={eventKey === t.eventKey}
                      onClick={() => { setEventKey(t.eventKey); setTplDraft(null); }}
                      className={`mb-1 min-h-12 w-full rounded-2xl border-2 px-4 py-2.5 text-start text-sm font-black transition active:translate-y-[2px] ${eventKey === t.eventKey ? "border-[var(--good)] bg-[var(--good-soft)]" : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--good)]"}`}>
                      {t.title}
                      <span className="en block text-xs font-bold opacity-70" dir="ltr">
                        {t.eventKey}{t.isCustom ? " · معدّل" : ""}{t.enabled ? "" : " · معطل"}
                      </span>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
          <form noValidate className="grid content-start gap-3" onSubmit={(e) => {
            e.preventDefault();
            if (!tpl.title.trim()) { setFormError("اكتب عنوان القالب أولًا."); return; }
            tplMut.mutate();
          }}>
            <label><span className={labelCls}>عنوان القالب</span>
              <input {...FIELDS.adminSaveTemplate.title} value={tpl.title}
                onChange={(e) => setTplDraft({ ...tpl, title: e.target.value })} className={inputCls} /></label>
            <label><span className={labelCls}>نص الرسالة</span>
              <textarea {...FIELDS.adminSaveTemplate.body} rows={6} value={tpl.body}
                onChange={(e) => setTplDraft({ ...tpl, body: e.target.value })} className={inputCls} /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label><span className={labelCls}>تصنيف القالب</span>
                <select value={tpl.category} className={inputCls}
                  onChange={(e) => setTplDraft({ ...tpl, category: e.target.value })}>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{NOTIF_CATEGORY_AR[c]}</option>)}
                </select></label>
              <label><span className={labelCls}>اسم قالب واتساب المعتمد (عند الحاجة)</span>
                <input {...FIELDS.adminSaveTemplate.whatsappTemplateName} dir="ltr"
                  value={tpl.whatsappTemplateName}
                  onChange={(e) => setTplDraft({ ...tpl, whatsappTemplateName: e.target.value })}
                  className={`${inputCls} en`} placeholder="payment_confirmed_ar" /></label>
            </div>
            <fieldset>
              <legend className="text-sm font-black">قنوات الإرسال</legend>
              <div className="mt-1.5 flex flex-wrap gap-3">
                {([["in_app", "داخل المنصة"], ["email", "البريد"], ["whatsapp", "واتساب الخاص"], ["sms", "SMS"]] as const).map(([ch, label]) => (
                  <label key={ch} className="flex cursor-pointer items-center gap-2 font-bold">
                    <input type="checkbox" checked={tpl.channels.includes(ch)} className="h-6 w-6 accent-[#15803d]"
                      onChange={(e) => setTplDraft({
                        ...tpl,
                        channels: e.target.checked
                          ? [...tpl.channels, ch]
                          : tpl.channels.filter((c) => c !== ch),
                      })} />
                    {label}
                  </label>
                ))}
                <label className="flex cursor-pointer items-center gap-2 font-bold">
                  <input type="checkbox" checked={tpl.enabled} className="h-6 w-6 accent-[#15803d]"
                    onChange={(e) => setTplDraft({ ...tpl, enabled: e.target.checked })} />
                  القالب مفعّل
                </label>
              </div>
            </fieldset>
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" disabled={tplMut.isPending} className={btnPrimary}>
                {tplMut.isPending ? "جارٍ الحفظ…" : "حفظ القالب"}
              </button>
              {tplMut.isSuccess && !tplDraft && (
                <p className={successCls} role="status"><Check size={20} className="text-[var(--good)]" strokeWidth={3} /> حُفظ القالب وسيُستخدم في الإشعارات القادمة.</p>
              )}
            </div>
            <ErrorNote error={tplMut.error} />
          </form>
        </div>
      </section>

      {/* سجل الإشعارات المركزي */}
      <section className={cardCls} aria-label="سجل الإشعارات المركزي">
        <h2 className="font-black">سجل الإشعارات المركزي — المستلم والنوع والقناة والحالة والمرجع</h2>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <label><span className={labelCls}>الحالة</span>
            <select value={filters.status} className={inputCls}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
              <option value="">كل الحالات</option>
              {Object.entries(NOTIF_STATUS_AR).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select></label>
          <label><span className={labelCls}>التصنيف</span>
            <select value={filters.category} className={inputCls}
              onChange={(e) => setFilters({ ...filters, category: e.target.value })}>
              <option value="">كل التصنيفات</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{NOTIF_CATEGORY_AR[c]}</option>)}
            </select></label>
          <label><span className={labelCls}>القناة</span>
            <select value={filters.channel} className={inputCls}
              onChange={(e) => setFilters({ ...filters, channel: e.target.value })}>
              <option value="">كل القنوات</option>
              {Object.entries(CHANNEL_AR).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select></label>
          <label><span className={labelCls}>بحث بالمستلم أو العنوان</span>
            <input {...FIELDS.getSmartNotifications.search} value={filters.search} className={inputCls} placeholder="اسم طالب…"
              onChange={(e) => setFilters({ ...filters, search: e.target.value })} /></label>
        </div>
        {smart && smart.deliveries.length === 0 && (
          <p className="mt-3 text-[var(--dim)]">لا رسائل مطابقة لهذه الفلاتر.</p>
        )}
        <div className="mt-3 grid gap-2.5">
          {(smart?.deliveries ?? []).map((d) => (
            <article key={d.id} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-black">{d.recipientName}</p>
                <span className="rounded-full bg-black/5 px-2.5 py-0.5 text-xs font-black dark:bg-white/10">
                  {NOTIF_CATEGORY_AR[d.category] ?? d.category}
                </span>
                <span className="rounded-full bg-black/5 px-2.5 py-0.5 text-xs font-black dark:bg-white/10">
                  {CHANNEL_AR[d.channel] ?? d.channel}
                </span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-black text-white ${
                  d.status === "delivered" || d.status === "sent" ? "bg-[var(--good)]"
                    : d.status === "failed" ? "bg-[var(--coral)]" : "bg-[#b45309]"}`}>
                  {NOTIF_STATUS_AR[d.status] ?? d.status}
                </span>
                <span className="en text-xs font-bold text-[var(--dim)]" dir="ltr">
                  {d.eventKey} · ref {d.providerRef}
                </span>
              </div>
              <p className="mt-1.5 font-bold">{d.title}</p>
              {d.body && <p className="mt-0.5 whitespace-pre-wrap text-sm leading-relaxed text-[var(--dim)]">{d.body}</p>}
              <p className="mt-1.5 text-sm font-bold text-[var(--dim)]">
                {d.createdAt.slice(0, 16).replace("T", " ")} · محاولات {d.attempts}
                {d.recipientContact ? ` · إلى ${d.recipientContact}` : ""}
                {d.scheduledAt ? ` · مجدولة ${d.scheduledAt.slice(0, 16).replace("T", " ")}` : ""}
                {d.nextRetryAt ? ` · إعادة محاولة ${d.nextRetryAt.slice(0, 16).replace("T", " ")}` : ""}
              </p>
              {d.error && <p className="mt-0.5 text-sm font-bold text-[var(--coral)]">{d.error}</p>}
              {(d.status === "failed" || d.status.startsWith("queued")) && (
                <button type="button" disabled={retryMut.isPending}
                  onClick={() => retryMut.mutate(d.id)} className={`${btnGhost} mt-2`}>
                  <RotateCcw size={16} /> إعادة المحاولة
                </button>
              )}
            </article>
          ))}
        </div>
        <ErrorNote error={retryMut.error} />
      </section>
    </div>
  );
}

export type { Platform };
