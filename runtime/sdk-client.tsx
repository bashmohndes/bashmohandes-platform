// بديل خارجي عن @hatch/space-sdk/client لتشغيل واجهة المنصة على
// استضافة مستقلة: عميل إجراءات يرسل POST إلى ./actions بنفس شكل
// بروتوكول Muse ({action, args})، وخادم runtime/server.ts يرد
// بالنتيجة مباشرة أو {error:{message}} عند الفشل.
import { QueryClient } from "@tanstack/react-query";
import type { CSSProperties, ReactNode } from "react";
import type { z } from "zod";

export const spaceQueryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false },
  },
});

export class SpaceActionError extends Error {
  issues?: unknown;
  constructor(message: string, issues?: unknown) {
    super(message);
    this.name = "SpaceActionError";
    this.issues = issues;
  }
}

export function setFailureNoticeText(
  _fn: (error: unknown, message: string) => string,
): void {
  // تنبيهات الفشل العامة من المضيف؛ خارجيًا تعرض الواجهة أخطاءها
  // بجانب كل زر كما هي مصممة، فلا حاجة لبديل هنا.
}

// خريطة الإجراءات في الخادم قيمها ActionSpec (طلب/رد/معالج)، بينما
// الواجهة تناديها كدوال: هذا النوع يحوّل كل إجراء إلى دالة بوسائط
// طلبه وتعيد وعدًا برده، حتى ينجح فحص الأنواع كما في بيئة Muse.
export type ActionClient<T> = {
  [K in keyof T]: T[K] extends {
    request: infer Req extends z.ZodType;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    handler: (ctx: any, args: any) => infer R;
  }
    ? (args: z.input<Req>) => Promise<Awaited<R>>
    : never;
};

export function createActionClient<T>(): ActionClient<T> {
  const call = async (action: string, args: unknown) => {
    let res: Response;
    try {
      res = await fetch("./actions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, args: args ?? {} }),
      });
    } catch {
      throw new SpaceActionError(
        "تعذّر الاتصال بالخادم. تحقق من الإنترنت ثم حاول مجددًا.",
      );
    }
    const data = (await res.json().catch(() => null)) as
      | { error?: { message?: string; issues?: unknown } }
      | null;
    if (!res.ok || (data && typeof data === "object" && "error" in data && data.error)) {
      throw new SpaceActionError(
        data?.error?.message || "حدث خطأ غير متوقع. حاول مجددًا.",
        data?.error?.issues,
      );
    }
    return data;
  };
  return new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (typeof prop !== "string") return undefined;
        return (args?: unknown) => call(prop, args);
      },
    },
  ) as ActionClient<T>;
}

// يقبل T خريطة إجراءات الخادم أو عميل الواجهة نفسه (typeof api).
type Callable<T, K extends keyof T> = T[K] extends (
  ...args: never[]
) => unknown
  ? T[K]
  : ActionClient<T>[K];
export type ApiResponse<
  T,
  K extends keyof T,
> = Callable<T, K> extends (...args: never[]) => Promise<infer R>
  ? R
  : never;
export type ApiRequest<
  T,
  K extends keyof T,
> = Callable<T, K> extends (args: infer A) => unknown ? A : never;

// شريط حماية المنطقة الآمنة أعلى الشاشة (نوتش الهاتف)؛ في المتصفح
// العادي ارتفاعه صفر فلا يغيّر التخطيط.
export function SafeAreaTopScrim({
  backgroundColor,
  children,
}: {
  backgroundColor?: string;
  children?: ReactNode;
}) {
  const style: CSSProperties = {
    position: "fixed",
    top: 0,
    left: 0,
    right: 0,
    height: "env(safe-area-inset-top, 0px)",
    backgroundColor: backgroundColor ?? "transparent",
    zIndex: 50,
    pointerEvents: "none",
  };
  return <div aria-hidden="true" style={style}>{children}</div>;
}

export async function fileToBase64(
  file: File,
): Promise<{ dataBase64: string; mimeType: string }> {
  const buf = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < buf.length; i += chunk) {
    binary += String.fromCharCode(...buf.subarray(i, i + chunk));
  }
  return { dataBase64: btoa(binary), mimeType: file.type };
}
