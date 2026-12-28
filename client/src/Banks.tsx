import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Copy, Landmark } from "lucide-react";
import { api, type ApiResponse } from "./api";
import bankakLogo from "./assets/banks/bankak.jpg";
import fawryLogo from "./assets/banks/fawry.jpg";
import ocashLogo from "./assets/banks/ocash.png";
import sahlLogo from "./assets/banks/sahl.jpg";
import mazareLogo from "./assets/banks/mazare.jpg";
import aminPlusLogo from "./assets/banks/aminplus.png";

export type PaymentMethod = ApiResponse<typeof api, "getPlatform">["paymentMethods"][number];

/* البنوك ووسائل الدفع السودانية المعتمدة في المنصة — يختار الطالب البنك
   المتاح عنده، وبالضغط عليه يظهر رقم الحساب واسم صاحب الحساب.
   أرقام الحسابات نفسها تدخلها الإدارة من لوحتها (قسم «حسابات البنوك»)؛
   البنك الذي لم تُضبط بياناته بعد يظهر «غير متوفر الآن» بلا أي رقم مخترع.
   الشعارات صور حقيقية لعلامات البنوك محفوظة داخل المنصة (مصادرها في
   DATA-PLAN.md) حتى يعرف الطالب بنكه من أول نظرة. */
export const BANK_CATALOG = [
  { provider: "bankak", ar: "بنكك", en: "Bankak", color: "#c8102e", logo: bankakLogo as string, aliases: ["بنكك", "bankak"] },
  { provider: "fawry", ar: "فوري", en: "Fawry", color: "#5b0a6e", logo: fawryLogo as string, aliases: ["فوري", "fawry"] },
  { provider: "ocash", ar: "أوكاش", en: "OCash", color: "#15803d", logo: ocashLogo as string, aliases: ["أوكاش", "اوكاش", "ocash"] },
  { provider: "sahl", ar: "ساهل", en: "Sahl", color: "#ea580c", logo: sahlLogo as string, aliases: ["ساهل", "سهل", "sahl"] },
  { provider: "mazare", ar: "مصرف المزارع", en: "Al-Mazare", color: "#166534", logo: mazareLogo as string, aliases: ["مصرف المزارع", "المزارع", "mazare"] },
  { provider: "aminplus", ar: "أمين بلس", en: "Amin Plus", color: "#0a8a4a", logo: aminPlusLogo as string, aliases: ["أمين بلس", "امين بلس", "amin"] },
] as const;

export type BankProvider = (typeof BANK_CATALOG)[number]["provider"];

/* مطابقة وسيلة دفع مسجلة لبنك من الكتالوج: بالمعرّف أولًا، ثم بالاسم
   للحسابات القديمة التي أُدخلت قبل توحيد المعرّفات. */
export function matchBankMethod(
  methods: PaymentMethod[], provider: string, includeInactive = false,
): PaymentMethod | undefined {
  const bank = BANK_CATALOG.find((b) => b.provider === provider);
  if (!bank) return undefined;
  // للطالب لا تظهر إلا الحسابات المفعّلة؛ الإدارة وحدها ترى المعطّلة لتعديلها
  const sudan = methods.filter((m) => m.scope === "sudan" && m.verificationMode === "manual"
    && (includeInactive || m.isActive));
  return sudan.find((m) => m.provider === provider && m.accountNumber.trim())
    ?? sudan.find((m) => m.provider === provider)
    ?? sudan.find((m) => bank.aliases.some((a) => m.name.toLowerCase().includes(a)));
}

export interface BankAccountView {
  provider: BankProvider;
  ar: string;
  en: string;
  color: string;
  logo: string;
  methodId: string; // "" تعني حساب بنكك القديم في إعدادات المستوى
  currency: string;
  accountName: string;
  accountNumber: string;
  instructions: string;
  qrUrl: string | null;
  configured: boolean;
}

export function bankAccounts(
  methods: PaymentMethod[],
  bankakFallback?: { name: string; account: string } | null,
  includeInactive = false,
): BankAccountView[] {
  return BANK_CATALOG.map((bank) => {
    const m = matchBankMethod(methods, bank.provider, includeInactive);
    const fallback = bank.provider === "bankak" && !m?.accountNumber.trim()
      ? bankakFallback : null;
    const accountName = m?.accountName.trim() || fallback?.name.trim() || "";
    const accountNumber = m?.accountNumber.trim() || fallback?.account.trim() || "";
    return {
      provider: bank.provider, ar: bank.ar, en: bank.en, color: bank.color, logo: bank.logo,
      methodId: m && m.accountNumber.trim() ? m.id : "",
      currency: m?.currency || "SDG",
      accountName, accountNumber,
      instructions: m?.instructions ?? "",
      qrUrl: m?.qrUrl ?? null,
      configured: Boolean(accountNumber),
    };
  });
}

function CopyAccountNumber({ number, bankAr }: { number: string; bankAr: string }) {
  const [state, setState] = useState<"" | "done" | "manual">("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(number);
      setState("done");
    } catch {
      setState("manual");
    }
    window.setTimeout(() => setState(""), 3000);
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" onClick={copy} aria-label={`نسخ رقم حساب ${bankAr}`}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border-2 border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-sm font-black transition active:scale-95">
        {state === "done" ? <Check size={16} className="text-[var(--good)]" strokeWidth={3.5} /> : <Copy size={16} />}
        {state === "done" ? "نُسخ الرقم" : "نسخ الرقم"}
      </button>
      {state === "manual" && (
        <span className="text-sm font-bold text-[var(--dim)]">انسخ الرقم يدويًا من الأعلى</span>
      )}
    </span>
  );
}

/* شعار البنك داخل بلاطة بيضاء ثابتة: الشعارات الحقيقية بخلفيات مختلفة،
   والبلاطة البيضاء تجعلها كلها واضحة في الوضعين الفاتح والليلي. */
function BankLogo({ account, className }: { account: BankAccountView; className?: string }) {
  return (
    <span className={`flex items-center justify-center overflow-hidden rounded-2xl border border-black/10 bg-white ${className ?? "h-14 w-full"}`}>
      <img src={account.logo} alt={`شعار ${account.ar}`}
        className={`h-full w-full object-contain p-1 ${account.configured ? "" : "opacity-50 grayscale"}`}
        loading="lazy" />
    </span>
  );
}

/* منتقي البنوك: شبكة بطاقات بشعار كل بنك، والضغط على أي بنك يفتح بيانات
   حسابه (اسم صاحب الحساب + رقم الحساب) أسفل الشبكة ويختاره وسيلةً للدفع
   إن كان مضبوطًا. */
export function BankPicker(props: {
  methods: PaymentMethod[];
  methodId: string;
  onSelect: (methodId: string, currency: string) => void;
  bankakFallback?: { name: string; account: string } | null;
  amountLabel?: string;
}) {
  const accounts = bankAccounts(props.methods, props.bankakFallback);
  const matchedIds = new Set(accounts.map((a) => a.methodId).filter(Boolean));
  const extras = props.methods.filter(
    (m) => m.scope === "sudan" && m.verificationMode === "manual" && m.isActive && !matchedIds.has(m.id));
  const selectedProvider = accounts.find(
    (a) => a.configured && a.methodId === props.methodId)?.provider;
  const [open, setOpen] = useState<string>(
    () => accounts.find((a) => a.configured)?.provider ?? "bankak");
  const openAccount = accounts.find((a) => a.provider === open) ?? accounts[0];

  // البنك المفتوح أول مرة هو المختار فعليًا للدفع، فلا يُرسل الطلب بوسيلة
  // مختلفة عن الحساب الظاهر أمام الطالب
  const autoSelected = useRef(false);
  useEffect(() => {
    if (autoSelected.current || props.methodId) return;
    const first = accounts.find((a) => a.configured);
    if (first) {
      autoSelected.current = true;
      props.onSelect(first.methodId, first.currency);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.methodId]);

  const pick = (a: BankAccountView) => {
    setOpen(a.provider);
    if (a.configured) props.onSelect(a.methodId, a.currency);
  };

  return (
    <div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3" role="group" aria-label="اختر البنك المتاح عندك">
        {accounts.map((a) => {
          const isSelected = a.configured && selectedProvider === a.provider;
          const isOpen = open === a.provider;
          return (
            <button key={a.provider} type="button" onClick={() => pick(a)}
              aria-pressed={isSelected} aria-expanded={isOpen}
              aria-label={`${a.ar} ${a.en}${a.configured ? " — اضغط لعرض رقم الحساب واسم صاحب الحساب" : " — غير متوفر الآن"}`}
              className={`relative rounded-3xl border-2 p-3 text-start transition active:scale-[.98] ${
                isSelected
                  ? "border-[var(--good)] bg-[var(--good-soft)]"
                  : isOpen
                    ? "border-[var(--chalk)] bg-[var(--surface)]"
                    : "border-[var(--border)] bg-[var(--surface)]"}`}>
              {isSelected && (
                <span className="absolute -top-2 -end-2 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-[var(--good)] text-white shadow" aria-hidden>
                  <Check size={16} strokeWidth={3.5} />
                </span>
              )}
              <BankLogo account={a} />
              <span className="mt-2 flex items-baseline gap-1.5">
                <span className="text-base font-black leading-snug">{a.ar}</span>
                <span className="en text-xs font-bold text-[var(--dim)]" dir="ltr">{a.en}</span>
                <ChevronDown size={16} aria-hidden
                  className={`ms-auto shrink-0 self-center text-[var(--dim)] transition ${isOpen ? "rotate-180" : ""}`} />
              </span>
              <span className={`mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-xs font-black ${
                a.configured
                  ? "bg-[var(--good)] text-white"
                  : "bg-[var(--amber-soft)] text-[var(--text)]"}`}>
                {a.configured ? (isSelected ? "مختار للدفع" : "متاح — اضغط لعرض الحساب") : "غير متوفر الآن"}
              </span>
            </button>
          );
        })}
      </div>

      {openAccount && (
        <div className="slide-in mt-3 rounded-3xl border-2 border-[var(--border)] bg-[var(--bg)] p-4 sm:p-5"
          aria-live="polite">
          {openAccount.configured ? (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <BankLogo account={openAccount} className="h-12 w-20 shrink-0" />
                <p className="min-w-0 flex-1 font-black leading-snug">
                  حوّل إلى حساب {openAccount.ar}
                  <span className="en block text-sm font-bold text-[var(--dim)]" dir="ltr">{openAccount.en}</span>
                </p>
                {props.amountLabel && (
                  <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--good-soft)] px-3 py-1.5 text-sm font-black text-[var(--good)]">
                    المبلغ: {props.amountLabel}
                  </span>
                )}
              </div>
              <dl className="mt-3 grid gap-2.5">
                <div className="rounded-2xl bg-[var(--surface)] px-4 py-3">
                  <dt className="text-sm font-bold text-[var(--dim)]">اسم صاحب الحساب</dt>
                  <dd className="mt-0.5 text-lg font-black leading-snug" data-allow-copy>
                    {openAccount.accountName || "—"}
                  </dd>
                </div>
                <div className="rounded-2xl bg-[var(--surface)] px-4 py-3">
                  <dt className="text-sm font-bold text-[var(--dim)]">رقم الحساب</dt>
                  <dd className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
                    <span className="en text-[26px] font-black leading-none tracking-wider" dir="ltr" data-allow-copy>
                      {openAccount.accountNumber}
                    </span>
                    <CopyAccountNumber number={openAccount.accountNumber} bankAr={openAccount.ar} />
                  </dd>
                </div>
              </dl>
              {openAccount.instructions && (
                <p className="mt-3 leading-relaxed text-[var(--dim)]">{openAccount.instructions}</p>
              )}
              {openAccount.qrUrl && (
                <img src={openAccount.qrUrl} alt={`رمز QR لحساب ${openAccount.ar}`}
                  className="mt-3 h-40 w-40 rounded-2xl border border-[var(--border)] object-contain" />
              )}
              <p className="mt-3 text-sm font-bold leading-relaxed text-[var(--dim)]">
                بعد التحويل أرفق صورة الإشعار واكتب رقم العملية — آخر 4 أرقام من
                الرقم المرجعي — في النموذج أسفله، وتراجع الإدارة الدفع قبل تفعيل اشتراكك.
              </p>
            </>
          ) : (
            <>
              <p className="flex items-center gap-2 font-black">
                <Landmark size={20} style={{ color: openAccount.color }} />
                {openAccount.ar} غير متوفر الآن
              </p>
              <p className="mt-2 leading-relaxed text-[var(--dim)]">
                الدفع عبر {openAccount.ar} غير متاح حاليًا. اختر أحد البنوك المتاحة
                أعلاه لإتمام دفعك، أو تواصل مع الدعم إن كان {openAccount.ar} وسيلتك الوحيدة.
              </p>
            </>
          )}
        </div>
      )}

      {extras.length > 0 && (
        <div className="mt-3 grid gap-2">
          <p className="text-sm font-black text-[var(--dim)]">وسائل دفع أخرى مفعّلة</p>
          {extras.map((m) => (
            <button key={m.id} type="button" aria-pressed={props.methodId === m.id}
              onClick={() => props.onSelect(m.id, m.currency)}
              className={`rounded-2xl border-2 p-3.5 text-start font-bold transition active:scale-[.99] ${
                props.methodId === m.id
                  ? "border-[var(--good)] bg-[var(--good-soft)]" : "border-[var(--border)]"}`}>
              {m.name}
              <span className="block text-sm font-normal text-[var(--dim)]">
                {m.accountName}{m.accountNumber ? ` · ${m.accountNumber}` : ""}
              </span>
              {m.instructions && (
                <span className="mt-1 block text-sm font-normal leading-relaxed">{m.instructions}</span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
