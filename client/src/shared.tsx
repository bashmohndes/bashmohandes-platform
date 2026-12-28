/* وحدات خفيفة مشتركة بين واجهة الدخول/التسجيل وبقية المنصة.
   منفصلة عن Platform.tsx الثقيل حتى تفتح واجهة التسجيل الخارجية
   بسرعة عند الضغط على الرابط، دون انتظار تحميل صفحات المنصة
   الداخلية (الأكاديميات والإدارة والشهادات...) التي تُحمّل لاحقًا
   عند الحاجة فقط. */
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LogOut, MessageCircle, Trash2 } from "lucide-react";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields";
import type { Actions } from "../../server/src/actions";
import { LEVELS, type LevelId } from "./curriculum";
import {
  ErrorNote, btnGhost, btnPrimary, cardCls, inputCls, labelCls, warnCls,
} from "./ui";

const FIELDS = actionFields<typeof Actions>();

export type Platform = ApiResponse<typeof api, "getPlatform">;
export type PageId = "home" | "levels" | "lesson" | "vocab" | "grammar" | "quizzes" | "speaking" | "progress" | "placement"
  | "phonics" | "kids" | "terms" | "fees" | "account" | "admin" | "teacher" | "exams" | "about"
  | "homework" | "academic" | "adminRoom" | "tasahil"
  | "academies" | "basic" | "deep" | "referrals" | "verify";

export interface PlatformProps {
  platform: Platform;
  token: string | undefined;
  setToken: (t: string | undefined, remember?: boolean) => void;
  go: (p: PageId) => void;
  /* زر الدفع داخل أي كورس: ينقل الطالب مباشرة لصفحة الدفع والكورس مختار */
  goPay?: (level: LevelId) => void;
  openLesson: (id: string) => void;
  unlockedLevels: Set<string>;
  openHomework: (id: string) => void;
}

export const levelName = (id: string) => {
  if (id === "ALL") return "الوصول الشامل (كل الدورات)";
  if (id === "PREA1") return "Pre-A1 التأسيسي";
  const lv = LEVELS.find((l) => l.id === id);
  return lv ? `${lv.nameAr}${id === "KIDS" || id === "MED" || id === "TASAHIL" || id === "DEEP" ? "" : " " + id}` : id;
};
export const fmtDate = (iso: string) => iso.slice(0, 10);
export const subStatusAr: Record<string, string> = {
  active: "مفعّل", grace: "فترة سماح", expired: "منتهٍ — مقفل",
  suspended: "موقوف", completed: "مكتمل",
};
export const accountStatusAr: Record<string, string> = {
  registered: "مسجل Registered",
  pending_payment: "بانتظار الدفع Pending Payment",
  pending_verification: "بانتظار تأكيد الدفع Pending Payment Verification",
  pending_email_verification: "بانتظار تأكيد البريد Pending Email Verification",
  active: "مفعّل Active",
  expired: "منتهي الاشتراك Expired",
  frozen: "مجمّد Frozen",
  completed: "أكمل المستوى Completed",
  suspended: "موقوف Suspended",
};
export const payStatusAr: Record<string, string> = {
  pending: "Payment Pending — بانتظار الدفع",
  submitted: "Payment Submitted — تم إرسال إثبات الدفع",
  under_review: "Payment Under Review — قيد المراجعة",
  approved: "Payment Approved — معتمد ومؤكد",
  rejected: "Payment Rejected — مرفوض",
  failed: "Payment Failed — فاشل",
  refund_pending: "Refund Pending — الاسترداد قيد التنفيذ",
  refunded: "Payment Refunded — مسترد",
};
// حالات رحلة اختيار الكورس والدفع وتفعيل الاشتراك (تُشتق على الخادم)
export const journeyStatusAr: Record<string, string> = {
  registered: "Registered — تم التسجيل",
  pending_email_verification: "Pending Email Verification — بانتظار تأكيد البريد",
  email_verified: "Email Verified — تم تأكيد البريد",
  course_selection_pending: "Course Selection Pending — لم تختر الكورس بعد",
  checkout_pending: "Checkout Pending — بدأت عملية الاشتراك",
  payment_pending: "Payment Pending — بانتظار الدفع",
  payment_under_review: "Payment Under Review — الدفع قيد المراجعة",
  payment_confirmed: "Payment Confirmed — تم اعتماد الدفع",
  subscription_active: "Subscription Active — الاشتراك مفعّل",
  subscription_expired: "Subscription Expired — انتهى الاشتراك",
};

export function WhatsAppChannelLink({ platform, className }: { platform: Platform; className?: string }) {
  const url = platform.settings?.whatsappChannelUrl;
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noreferrer"
      className={className ?? "inline-flex items-center gap-2 rounded-full bg-[#128c4b] px-5 py-2.5 font-black text-white active:scale-95 transition"}>
      <MessageCircle size={18} /> تابع قناة باشمهندس
    </a>
  );
}

export const currencyAr: Record<string, string> = {
  SDG: "جنيه سوداني", USD: "دولار أمريكي", EUR: "يورو", GBP: "جنيه إسترليني",
  SAR: "ريال سعودي", AED: "درهم إماراتي", EGP: "جنيه مصري",
};
export const fmtMoney = (amount: number | null | undefined, currency: string) =>
  amount === null || amount === undefined ? "—" : `${amount.toLocaleString("ar-SD")} ${currencyAr[currency] ?? currency}`;

/* ================= نظام العروض الدائمة ================= */
export const offerStateAr: Record<string, string> = {
  eligible: "مؤهل للعرض الترحيبي",
  pending: "طلب العرض الترحيبي قيد المراجعة",
  active: "وصول شامل فعال",
  used: "استخدم العرض الترحيبي — خصم دائم",
  ineligible: "غير مؤهل للعرض الترحيبي",
  guest: "زائر",
  staff: "إدارة/معلم",
};
// السعر الأصلي لدورة بعملة معينة من إعدادات الإدارة (نفس منطق الخادم)
export function coursePrice(platform: Platform, level: string, currency: string): number | null {
  const prices = (platform.levelPrices ?? []).filter((r) => r.level === level);
  const country = platform.me?.country ?? "";
  const row = prices.find((r) => r.currency === currency && r.country === country)
    ?? prices.find((r) => r.currency === currency && !r.country)
    ?? (currency === "SDG" ? prices.find((r) => r.currency === "SDG") : undefined);
  if (row) return row.amount;
  if (currency !== "SDG") return null;
  return platform.configs.find((c) => c.level === level)?.feeSdg ?? null;
}
export const afterDiscount = (base: number, percent: number) =>
  base - Math.floor((base * percent) / 100);
// خصم الإنجليزية العميقة الخاص بالطالب السابق (أساسيات/تساهيل) — يطابق حساب الخادم
export function deepDiscountFor(platform: Platform, level: string): number {
  const d = platform.deep;
  return level === "DEEP" && d?.discountEnabled && d.eligible ? d.discountPercent : 0;
}
// أساس سعر العرض الترحيبي: سعر اشتراك كامل واحد موحّد لكل طالب جديد
export function welcomeBase(platform: Platform, baseLevel: string, currency: string): number | null {
  const o = platform.offers;
  if (currency === "SDG") return o?.fullPriceSdg ?? 40000;
  if (currency === "USD") return o?.fullPriceUsd ?? null;
  return coursePrice(platform, baseLevel, currency);
}

export type AccountSection =
  | "dashboard" | "journey" | "academies" | "lessons" | "progress" | "exams" | "homework"
  | "certificates" | "fees" | "rewards" | "notifications" | "messages" | "assistant"
  | "settings" | "support" | "security";


/* وصف جهاز تقريبي من المتصفح لعرضه في جلسات الحساب وتنبيه الجهاز الجديد —
   وصف عام فقط (نوع الجهاز والمتصفح)، لا بصمة تتبع ولا موقع. */
export function deviceLabel(): string {
  try {
    const ua = navigator.userAgent;
    const device = /iPhone/i.test(ua) ? "iPhone"
      : /iPad/i.test(ua) ? "iPad"
      : /Android/i.test(ua) ? "هاتف Android"
      : /Windows/i.test(ua) ? "كمبيوتر Windows"
      : /Macintosh/i.test(ua) ? "كمبيوتر Mac"
      : /Linux/i.test(ua) ? "كمبيوتر Linux" : "جهاز";
    const browser = /Edg\//i.test(ua) ? "Edge"
      : /Chrome\//i.test(ua) ? "Chrome"
      : /Firefox\//i.test(ua) ? "Firefox"
      : /Safari\//i.test(ua) ? "Safari" : "متصفح";
    return `${device} · ${browser}`;
  } catch {
    return "";
  }
}

/* الخروج أو حذف الحساب: خياران واضحان ومنفصلان تمامًا.
   تظهر أيضًا قبل تفعيل الاشتراك وفي صفحة تأكيد البريد حتى يقدر أي طالب
   يحذف حسابه في أي مرحلة، لا بعد الدفع فقط. */
export function AccountExitCard(props: PlatformProps) {
  const { platform } = props;
  const qc = useQueryClient();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [formError, setFormError] = useState("");
  const logoutMut = useMutation({
    mutationFn: () => api.logout({ token: props.token }),
    onSuccess: () => {
      try {
        if (platform.me?.email) {
          localStorage.setItem("bashmohandes-last-email", platform.me.email);
        }
      } catch { /* تخزين محلي اختياري */ }
      props.setToken(undefined);
      void qc.invalidateQueries();
      props.go("home");
    },
  });
  const deleteMut = useMutation({
    mutationFn: () => api.deleteMyAccount({
      token: props.token, password, confirmText: confirmText.trim(),
    }),
    onSuccess: () => {
      try { localStorage.removeItem("bashmohandes-last-email"); } catch { /* تجاهل */ }
      props.setToken(undefined);
      void qc.invalidateQueries();
      props.go("home");
    },
  });
  // المنع بحسب دور الحساب نفسه لا بحسب مالك المنصة المشاهد: المالك لو
  // جرّب بحساب طالب يقدر يحذفه، والمعلم/الموظف فقط هو المحمي من الحذف الذاتي
  const staff = platform.me?.role === "teacher" || Boolean(platform.me?.staffRole);
  return (
    <section className={`${cardCls} mt-4`} aria-label="تسجيل الخروج أو حذف الحساب">
      <h2 className="flex items-center gap-2 font-black"><LogOut size={18} /> الخروج أو حذف الحساب</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
          <p className="font-black">تسجيل الخروج مع حفظ البيانات</p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            تطلع من حسابك وكل بياناتك وتقدمك واشتراكك محفوظة. متى ما سجلت
            دخولك تاني حتخش طوالي وتكمل من حيث وقفت.
          </p>
          {!confirmLogout ? (
            <button type="button" onClick={() => setConfirmLogout(true)}
              className={`${btnPrimary} mt-3 w-full`}>
              <LogOut size={18} /> تسجيل الخروج (مع حفظ البيانات)
            </button>
          ) : (
            <div className="mt-3 flex gap-2">
              <button type="button" disabled={logoutMut.isPending}
                onClick={() => logoutMut.mutate()}
                className="min-h-12 flex-1 rounded-2xl bg-[var(--board)] px-4 py-2.5 font-black text-white transition active:scale-95 disabled:opacity-60">
                {logoutMut.isPending ? "جارٍ الخروج…" : "نعم، خروج"}
              </button>
              <button type="button" onClick={() => setConfirmLogout(false)}
                className={`${btnGhost} flex-1`}>إلغاء</button>
            </div>
          )}
          <ErrorNote error={logoutMut.error} />
        </div>
        <div className="rounded-2xl border-2 border-[var(--coral)] bg-[var(--bg)] p-4">
          <p className="font-black text-[var(--coral)]">حذف الحساب نهائيًا (اختياري)</p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            بيحذف حسابك وكل بياناتك نهائيًا: تقدمك واشتراكك ومدفوعاتك
            وإشعاراتك ومكافآتك. ما في تراجع، والعودة إلا بتسجيل جديد من الصفر.
          </p>
          {staff ? (
            <p className="mt-3 text-sm font-bold text-[var(--dim)]">
              حسابات المعلمين والإدارة لا تُحذف من هنا حتى لا تتأثر فصول الطلاب؛
              تواصل مع إدارة المنصة.
            </p>
          ) : !deleteOpen ? (
            <button type="button" onClick={() => { setDeleteOpen(true); setFormError(""); }}
              className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-[var(--coral)] px-5 py-2.5 font-black text-[var(--coral)] transition active:scale-95">
              <Trash2 size={18} /> حذف حسابي وكل بياناتي
            </button>
          ) : (
            <div className="mt-3 grid gap-3">
              <label><span className={labelCls}>كلمة مرور حسابك للتأكيد</span>
                <input {...FIELDS.deleteMyAccount.password} type="password"
                  autoComplete="current-password" value={password}
                  onChange={(e) => setPassword(e.target.value)} className={inputCls} /></label>
              <label><span className={labelCls}>اكتب كلمة «حذف» للتأكيد النهائي</span>
                <input {...FIELDS.deleteMyAccount.confirmText} value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)} className={inputCls}
                  placeholder="حذف" /></label>
              {formError && <p className={warnCls} role="alert">{formError}</p>}
              <div className="flex gap-2">
                <button type="button" disabled={deleteMut.isPending}
                  onClick={() => {
                    if (!password) { setFormError("اكتب كلمة مرور حسابك أولًا."); return; }
                    if (confirmText.replace(/[ً-ٰٟـ\s]/g, "") !== "حذف") {
                      setFormError("اكتب كلمة «حذف» في خانة التأكيد النهائي."); return;
                    }
                    setFormError("");
                    deleteMut.mutate();
                  }}
                  className="min-h-12 flex-1 rounded-2xl bg-[var(--coral)] px-4 py-2.5 font-black text-white transition active:scale-95 disabled:opacity-60">
                  {deleteMut.isPending ? "جارٍ حذف الحساب…" : "نعم، احذف نهائيًا"}
                </button>
                <button type="button"
                  onClick={() => { setDeleteOpen(false); setPassword(""); setConfirmText(""); }}
                  className={`${btnGhost} flex-1`}>إلغاء</button>
              </div>
              <ErrorNote error={deleteMut.error} />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

