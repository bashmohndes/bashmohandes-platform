import { spaceQueryClient } from "@hatch/space-sdk/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode, Suspense, lazy, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import appIcon from "./assets/app-icon.png";
import "./theme.css";

/* بوابتان منفصلتان على نفس النظام وقاعدة البيانات:
   العامة للطلاب والزوار، و#/admin بوابة إدارة خاصة لا رابط لها
   في الواجهة العامة ولا تُفتح إلا بجلسة إدارة بعد MFA.
   غرفة الإدارة تُحمَّل كسولًا حتى لا تُنفَّذ وحداتها عند دخول
   الطالب للمنصة العامة، فيفتح الدخول أسرع. */
const AdminPortal = lazy(() =>
  import("./AdminPortal").then((m) => ({ default: m.AdminPortal })));

/* كشف بوابة الإدارة بكل صيغ الرابط الممكنة: بعض التطبيقات
   والمتصفحات تحذف جزء #/admin عند فتح الرابط المشترك أو تعيد
   كتابته، فلا نعتمد على صيغة واحدة. تُقبل #/admin و#admin
   وأقسامهما، و?admin و?portal=admin، ومسار ينتهي بـ/admin،
   ثم تُطبَّع الصيغة إلى #/admin حتى يعمل تنقل أقسام الإدارة. */
function adminFromUrl(): boolean {
  try {
    const { hash, search, pathname } = window.location;
    if (/^#\/?admin(\/|$)/.test(hash)) return true;
    const q = new URLSearchParams(search);
    if (q.has("admin") || q.get("portal") === "admin") return true;
    if (/\/admin\/?$/.test(pathname)) return true;
    return false;
  } catch { return false; }
}

/* أيقونة المنصة بهويتها (أخضر وذهبي) للمتصفح وشاشة الهاتف،
   وهي نفس الأيقونة التي تُستخدم لاحقًا عند تجهيز نسخة APK. */
try {
  const icon = document.createElement("link");
  icon.rel = "icon"; icon.type = "image/png"; icon.href = appIcon;
  document.head.appendChild(icon);
  const touch = document.createElement("link");
  touch.rel = "apple-touch-icon"; touch.href = appIcon;
  document.head.appendChild(touch);
} catch { /* ignore */ }

/* تنبيه انقطاع الاتصال: على شبكات ضعيفة يعرف الطالب فورًا أن
   المشكلة في الاتصال لا في حسابه، ويختفي التنبيه عند عودته. */
function OfflineBanner() {
  const [online, setOnline] = useState(() => navigator.onLine);
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => { setOnline(false); setDismissed(false); };
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);
  if (online || dismissed) return null;
  return (
    <div dir="rtl" role="alert"
      className="fixed inset-x-3 bottom-safe-offset-3 z-[60] flex items-center gap-2 rounded-2xl bg-[#7c2d12] px-4 py-2 text-center font-black text-white shadow-lg">
      <span className="flex-1 py-1">
        انقطع اتصال الإنترنت — حسابك وتقدمك محفوظان، وستكمل من حيث وقفت عند عودة الاتصال.
      </span>
      <button type="button" aria-label="إخفاء تنبيه انقطاع الاتصال"
        onClick={() => setDismissed(true)}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 text-xl font-black active:scale-95">
        ×
      </button>
    </div>
  );
}

function Root() {
  const [adminPortal, setAdminPortal] = useState(adminFromUrl);
  useEffect(() => {
    const sync = () => {
      const admin = adminFromUrl();
      setAdminPortal(admin);
      if (admin && !window.location.hash.startsWith("#/admin")) {
        try {
          window.history.replaceState(null, "",
            `${window.location.pathname}#/admin`);
        } catch { /* ignore */ }
      }
    };
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);
  if (!adminPortal) return <><App /><OfflineBanner /></>;
  return (
    <Suspense fallback={
      <div dir="rtl" className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-5 text-center">
        <p className="font-black text-[var(--dim)]" role="status">جارٍ فتح غرفة الإدارة…</p>
      </div>
    }>
      <AdminPortal />
      <OfflineBanner />
    </Suspense>
  );
}

const rootEl = document.querySelector<HTMLElement>("[data-generated-space-root]");
if (!rootEl) {
  throw new Error("missing generated space root element");
}

// If you edit this file: keep `<QueryClientProvider client={spaceQueryClient}>`
// wrapping the app (every space shares the SDK's QueryClient), and keep
// BOTH the `hatch-space-root` class AND the `data-hatch-space-root`
// attribute on the outer div. The SDK styles select on
// `.hatch-space-root[data-hatch-space-root]` to apply mobile safe-area
// insets (notches, gesture bars, etc.), correct viewport sizing, and the
// hosting header/chrome offsets — dropping either breaks layout silently.
createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={spaceQueryClient}>
      <div className="hatch-space-root" data-hatch-space-root>
        <Root />
      </div>
    </QueryClientProvider>
  </StrictMode>,
);
