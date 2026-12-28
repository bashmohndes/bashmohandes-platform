// Brevo Transactional Email API — عميل رسمي لإرسال بريد المنصة فعليًا
// (رموز OTP، تأكيدات الحساب والدفع، إشعارات البريد، طلبات الدعم).
// مفتاح API يُحفظ في إعدادات الخادم فقط (platform_settings) ولا يُعاد
// للواجهة أبدًا إلا مقنّعًا، ولا يدخل أي سجل أو رسالة خطأ.
// أي فشل يُرجع بصدق مع سبب Brevo، ولا تُعتبر الرسالة مرسلة قبل نجاح فعلي.
//
// إصلاحا انتهاء المهلة (2026-12-27): محاولة واحدة ثم 3 متسلسلة ظلتا
// تفشلان بـ timeout رغم صحة المفتاح، فالإرسال الآن محاولات متوازية
// متدرجة (hedging) مع فحص تشخيصي عند الفشل — التفاصيل عند sendBrevoEmail.

export interface BrevoConfig {
  apiKey: string;
  senderName: string;
  senderEmail: string;
}

export interface BrevoResult {
  ok: boolean;
  status: number;
  summary: string;
  error: string;
  providerRef: string;
  attempts: number;
  /** تصنيف سبب الفشل للإدارة والسجلات فقط — لا يظهر للطلاب أبدًا:
   * ip_blocked (عناوين IP المعتمدة في Brevo تحجب خادم المنصة)،
   * key_rejected (مفتاح غير صالح/نوع خاطئ)، sender_rejected،
   * account_validation، rate_limited، provider_error، network. */
  category: string;
}

/** تصنيف رد Brevo لتشخيص الإدارة: يفرّق حجب IP عن رفض المفتاح عن
 * رفض المرسل، لأن علاج كلٍّ منها مختلف تمامًا. */
export function classifyBrevoFailure(status: number, message: string, code: string): string {
  const text = `${message} ${code}`.toLowerCase();
  if (/authori[sz]ed_ips|unrecogni[sz]ed ip|ip address|ip not/.test(text)) return "ip_blocked";
  if (/blocked contact|contact.*blocked|blocklist|unsubscribed|hard bounce/.test(text)) return "recipient_blocked";
  if (/email is not valid|invalid email|recipient.*invalid|invalid recipient|to.*not valid/.test(text)) return "invalid_recipient";
  if (status === 401 || status === 403 || /key not found|unauthorized|invalid api key/.test(text)) return "key_rejected";
  if (/under_validation|account.*validat|not activated|activate/.test(text)) return "account_validation";
  if (/sender|from.*not|domain.*not|not.*verified sender/.test(text)) return "sender_rejected";
  if (status === 429) return "rate_limited";
  if (status >= 500) return "provider_error";
  if (status === 0) return "network";
  return "provider_error";
}

const escapeHtml = (text: string) => text
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** HTML عربي RTL بسيط مشتق من النص نفسه — لا محتوى إضافي مخترع. */
export function brevoHtmlFromText(senderName: string, subject: string, text: string): string {
  const paragraphs = text.split(/\n{2,}/).map((p) =>
    `<p style="margin:0 0 14px;line-height:1.9">${escapeHtml(p).replace(/\n/g, "<br>")}</p>`,
  ).join("");
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">`
    + `<title>${escapeHtml(subject)}</title></head>`
    + `<body style="margin:0;background:#f6f8fb;font-family:Tahoma,Arial,sans-serif;color:#17202a">`
    + `<div style="max-width:560px;margin:0 auto;padding:24px 16px">`
    + `<div style="background:#0a4a30;color:#ffffff;border-radius:16px 16px 0 0;padding:18px 22px">`
    + `<div style="font-size:20px;font-weight:bold">${escapeHtml(senderName)}</div>`
    + `<div style="font-size:13px;opacity:.85">BAASHMOHANDIS EDUCATIONAL PLATFORM</div></div>`
    + `<div style="background:#ffffff;border:1px solid #e2e8f0;border-top:0;border-radius:0 0 16px 16px;padding:22px;font-size:16px">`
    + paragraphs
    + `</div></div></body></html>`;
}


/**
 * إصلاح ثانٍ لانتهاء المهلة (2026-12-27): حتى بعد 3 محاولات متسلسلة
 * (12/18/25 ثانية) ظل اختبار الإرسال يفشل بـ timeout في كل مرة، بينما
 * نفس الطلب من خارج خادم المنصة يرد عادة في أقل من ثانية وأحيانًا
 * يتأخر 7-15 ثانية — أي أن زمن رد Brevo/الاتصال ثقيل الذيل ومتذبذب،
 * والمحاولة المتسلسلة الواحدة قد تعلق كلها. الحل: محاولات متوازية
 * متدرجة (hedging): تبدأ محاولة، فإن لم يصل رد حاسم خلال 7 ثوانٍ تبدأ
 * ثانية باتصال جديد، ثم ثالثة بعد 7 أخرى؛ أول رد حاسم (نجاح أو رفض
 * صريح) يفوز وتُلغى البقية. قد يصل البريد مرتين نادرًا إن نجحت
 * محاولتان معًا (نفس رمز OTP/نفس نص الاختبار) — مقبول مقابل عدم
 * الوصول أصلًا. وعند فشل الكل يُجرى فحص تشخيصي سريع (GET /v3/senders)
 * ليفرّق الخطأ المعروض بين: الاتصال بـ Brevo محجوب/معلّق أصلًا، أو
 * المفتاح مرفوض، أو نقطة الإرسال وحدها بطيئة.
 */
const HEDGE_DELAY_MS = 7000;
const MAX_ATTEMPTS = 3;
const ATTEMPT_TIMEOUT_MS = 35000;
const OVERALL_DEADLINE_MS = 45000;

function isTimeoutError(e: unknown): boolean {
  return e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
}

function networkErrorText(e: unknown): string {
  if (isTimeoutError(e)) return "انتهت مهلة الاتصال بـ Brevo";
  const cause = (e as { cause?: { code?: unknown } } | null)?.cause;
  const code = typeof cause?.code === "string" ? ` (${cause.code})` : "";
  const name = e instanceof Error && e.name ? ` [${e.name}]` : "";
  return `تعذّر الاتصال بـ Brevo${code}${name}`;
}

interface AttemptOutcome {
  definitive: boolean;
  result: BrevoResult;
}

/** محاولة إرسال واحدة؛ definitive = نجاح أو رفض صريح لا تنفع معه إعادة. */
async function attemptOnce(
  apiKey: string, payload: string, attempt: number, signal: AbortSignal,
): Promise<AttemptOutcome> {
  const started = Date.now();
  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": "BaashmohandesPlatform/1.0 (+https://api.brevo.com)",
      },
      body: payload,
      signal,
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.ok) {
      const messageId = String(data.messageId ?? "");
      const secs = Math.max(1, Math.round((Date.now() - started) / 1000));
      return {
        definitive: true,
        result: {
          ok: true, status: res.status, error: "", attempts: attempt, category: "sent",
          providerRef: messageId.slice(0, 200),
          summary: `أُرسل البريد فعليًا عبر Brevo (المحاولة ${attempt}، خلال ${secs} ثوانٍ)${messageId ? ` (messageId: ${messageId})` : ""}`,
        },
      };
    }
    const message = String(data.message ?? `HTTP ${res.status}`);
    const code = data.code !== undefined ? ` (${String(data.code)})` : "";
    const retryable = res.status === 429 || res.status >= 500;
    return {
      definitive: !retryable,
      result: {
        ok: false, status: res.status, summary: "", providerRef: "", attempts: attempt,
        category: classifyBrevoFailure(res.status, message, String(data.code ?? "")),
        error: `رفض Brevo الإرسال (HTTP ${res.status}): ${message}${code}`.slice(0, 400),
      },
    };
  } catch (e) {
    return {
      definitive: false,
      result: {
        ok: false, status: 0, summary: "", providerRef: "", attempts: attempt,
        category: isTimeoutError(e) ? "network_timeout" : "network",
        error: networkErrorText(e),
      },
    };
  }
}

/**
 * فحص تشخيصي عند فشل الإرسال كله: هل يصل الخادم إلى Brevo أصلًا؟
 * GET /v3/senders بالمفتاح نفسه — ردّه يفرّق بين حجب الاتصال ورفض
 * المفتاح وبطء نقطة الإرسال وحدها، فيعرف المالك أين المشكلة بالضبط.
 */
async function probeBrevo(apiKey: string): Promise<string> {
  const started = Date.now();
  try {
    const res = await fetch("https://api.brevo.com/v3/senders", {
      method: "GET",
      headers: { "api-key": apiKey, Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    const secs = Math.max(1, Math.round((Date.now() - started) / 1000));
    if (res.ok) {
      return `فحص الاتصال: خادم المنصة يصل إلى Brevo والمفتاح مقبول (رد خلال ${secs} ثوانٍ)، لكن نقطة إرسال البريد نفسها لم ترد في الوقت — بطء مؤقت من جهة Brevo غالبًا، أعد الاختبار بعد دقائق.`;
    }
    if (res.status === 401 || res.status === 403) {
      return "فحص الاتصال: Brevo يرد لكنه رفض مفتاح API (401/403) — انسخ مفتاحًا جديدًا كاملًا من Brevo ← SMTP & API ← API Keys والصقه هنا من جديد.";
    }
    return `فحص الاتصال: Brevo رد بـ HTTP ${res.status} خلال ${secs} ثوانٍ، فالاتصال يعمل والمشكلة في طلب الإرسال نفسه — أعد الاختبار، وإن تكرر أرسل لقطة هذه الرسالة للدعم.`;
  } catch (e) {
    return `فحص الاتصال: خادم المنصة لا يصل إلى api.brevo.com أصلًا (${networkErrorText(e)}) — هذه مشكلة اتصال/سماح شبكي من جهة استضافة المنصة، وليست في مفتاحك أو بريد المرسل، وإعادة إنشاء المفتاح لن تصلحها.`;
  }
}

/**
 * إرسال بريد معاملة واحد عبر Brevo:
 * POST https://api.brevo.com/v3/smtp/email
 * النجاح = رد 2xx مع messageId من Brevo؛ غير ذلك فشل صريح بسبب المزود.
 * محاولات متوازية متدرجة حتى 3 باتصالات جديدة؛ أول رد حاسم يفوز.
 */
export interface BrevoSendOptions {
  /** تدرج المحاولات المتوازية ومهلتها — الإرسال المباشر من النسخة
   * العامة (Cloudflare) يستخدم ملفًا أسرع حتى لا ينتظر الطالب أمام
   * صفحة رمز OTP؛ التنفيذ المميّز على المضيف يبقى بالمهل الطويلة
   * لأن اتصاله بـ Brevo ثقيل الذيل كما وثّق أعلاه. */
  hedgeDelayMs?: number;
  attemptTimeoutMs?: number;
  overallDeadlineMs?: number;
  /** الفحص التشخيصي بعد الفشل الكلي (يضيف حتى 8 ثوانٍ) */
  probe?: boolean;
}

export async function sendBrevoEmail(cfg: BrevoConfig, args: {
  toEmail: string;
  toName?: string;
  subject: string;
  text: string;
  replyToEmail?: string;
  replyToName?: string;
}, opts: BrevoSendOptions = {}): Promise<BrevoResult> {
  const hedgeDelayMs = opts.hedgeDelayMs ?? HEDGE_DELAY_MS;
  const attemptTimeoutMs = opts.attemptTimeoutMs ?? ATTEMPT_TIMEOUT_MS;
  const overallDeadlineMs = opts.overallDeadlineMs ?? OVERALL_DEADLINE_MS;
  const subject = args.subject.slice(0, 200);
  const text = args.text.slice(0, 8000);
  // نسخ المفتاح من Brevo قد يلتقط مسافات/أسطرًا زائدة — تُزال قبل الإرسال
  // دون المساس بالمفتاح المحفوظ نفسه.
  const apiKey = cfg.apiKey.replace(/\s+/g, "");
  const senderEmail = cfg.senderEmail.trim();
  const payload = JSON.stringify({
    sender: { name: cfg.senderName, email: senderEmail },
    to: [{ email: args.toEmail.trim(), ...(args.toName ? { name: args.toName.slice(0, 120) } : {}) }],
    ...(args.replyToEmail
      ? { replyTo: { email: args.replyToEmail.trim(), ...(args.replyToName ? { name: args.replyToName.slice(0, 120) } : {}) } }
      : {}),
    subject,
    textContent: text,
    htmlContent: brevoHtmlFromText(cfg.senderName, subject, text),
  });

  const controllers: AbortController[] = [];
  const outcomes: AttemptOutcome[] = [];
  let launched = 0;
  let settled = false;

  const winner = await new Promise<BrevoResult | null>((resolve) => {
    const deadline = setTimeout(() => {
      if (!settled) { settled = true; resolve(null); }
    }, overallDeadlineMs);

    const finish = (result: BrevoResult | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      for (const c of controllers) { try { c.abort(); } catch { /* تجاهل */ } }
      resolve(result);
    };

    const launch = () => {
      if (settled || launched >= MAX_ATTEMPTS) return;
      launched += 1;
      const attempt = launched;
      const controller = new AbortController();
      controllers.push(controller);
      const timer = setTimeout(() => {
        try { controller.abort(); } catch { /* تجاهل */ }
      }, attemptTimeoutMs);
      void attemptOnce(apiKey, payload, attempt, controller.signal).then((outcome) => {
        clearTimeout(timer);
        outcomes.push(outcome);
        if (outcome.definitive) {
          finish({ ...outcome.result, attempts: launched });
          return;
        }
        // فشلت هذه المحاولة سريعًا (شبكة/429/5xx): ابدأ التالية فورًا
        // بدل انتظار موعد التدرج، ما لم تكن كل المحاولات قد انتهت.
        if (launched < MAX_ATTEMPTS) launch();
        else if (outcomes.length >= launched) finish(null);
      });
      // التدرج: إن علقت هذه المحاولة، تبدأ التالية بعد HEDGE_DELAY_MS
      // دون إلغائها — أيهما رد أولًا يفوز.
      if (launched < MAX_ATTEMPTS) {
        setTimeout(() => { if (!settled) launch(); }, hedgeDelayMs);
      }
    };
    launch();
  });

  if (winner) return winner;

  const last = outcomes[outcomes.length - 1]?.result;
  const diagnosis = opts.probe === false ? "" : await probeBrevo(apiKey);
  return {
    ok: false, status: last?.status ?? 0, summary: "", providerRef: "",
    attempts: launched, category: last?.category ?? "network",
    error: `${last?.error ?? "تعذّر الاتصال بـ Brevo"} بعد ${launched} محاولات متوازية.${diagnosis ? ` ${diagnosis}` : ""}`.slice(0, 600),
  };
}
