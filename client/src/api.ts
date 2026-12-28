// Typed RPC client. Types come straight from `server/src/actions.ts` — no
// codegen. `createActionClient` returns a proxy that POSTs `{action, args}`
// to `./actions` and returns the typed response.
//
// `import type { Actions }` is type-only by design: the client bundle never
// pulls in any server runtime (bun:sqlite, file APIs, etc.). With
// `verbatimModuleSyntax: true`, dropping `type` is a compile error.

import type { Actions } from "../../server/src/actions";
import { createActionClient } from "@hatch/space-sdk/client";

const rawApi = createActionClient<typeof Actions>();

// بوابة الإدارة المنفصلة (#/admin): جلسة الإدارة محفوظة وحدها في
// localStorage (تبقى بعد إغلاق الصفحة والرجوع، لا تُطلب إعادة إنشاء
// حساب) وتُحقن في كل إجراء إداري حتى تعمل مكونات الإدارة
// الحالية للموظفين كما للمالك. في الواجهة العامة لا يُحقن شيء أبدًا،
// والخادم يرفض أي جلسة غير إدارية مهما عرف الطالب عنوان الإجراء.
export const ADMIN_TOKEN_KEY = "bash-admin-token";
export function adminToken(): string | undefined {
  try {
    return localStorage.getItem(ADMIN_TOKEN_KEY)
      ?? sessionStorage.getItem(ADMIN_TOKEN_KEY) ?? undefined;
  } catch { return undefined; }
}
export function setAdminToken(token: string | undefined) {
  try {
    if (token) localStorage.setItem(ADMIN_TOKEN_KEY, token);
    else { localStorage.removeItem(ADMIN_TOKEN_KEY); sessionStorage.removeItem(ADMIN_TOKEN_KEY); }
  } catch { /* ignore */ }
}
const ADMIN_ACTIONS = new Set(["getSmartNotifications", "runAutomation"]);
export const api = new Proxy(rawApi, {
  get(target, prop, receiver) {
    const value = Reflect.get(target, prop, receiver);
    if (typeof prop !== "string" || typeof value !== "function") return value;
    const isAdminAction = prop.startsWith("admin") || ADMIN_ACTIONS.has(prop);
    if (!isAdminAction) return value.bind(target);
    return (args: Record<string, unknown> = {}) => {
      let inPortal = false;
      try {
        const q = new URLSearchParams(window.location.search);
        inPortal = /^#\/?admin(\/|$)/.test(window.location.hash)
          || q.has("admin") || q.get("portal") === "admin"
          || /\/admin\/?$/.test(window.location.pathname);
      } catch { /* ignore */ }
      const token = inPortal ? adminToken() : undefined;
      return value.call(target, {
        ...args,
        token: (args as { token?: string }).token ?? token,
      });
    };
  },
}) as typeof rawApi;

// Re-exported for convenience so client code can do
//
//     import { api, type ApiResponse } from "./api";
//     type Article = ApiResponse<typeof api, "listArticles">["articles"][number];
//
// They are also available directly from "@hatch/space-sdk/client".
export type { ApiRequest, ApiResponse } from "@hatch/space-sdk/client";
