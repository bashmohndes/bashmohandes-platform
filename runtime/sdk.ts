// بديل خارجي عن @hatch/space-sdk لتشغيل المنصة على استضافة مستقلة
// (VPS أو Docker) بنفس كود الخادم دون أي تعديل في منطق المنصة.
// tsconfig.json في جذر الحزمة يوجّه استيرادات "@hatch/space-sdk"
// إلى هذا الملف، و"@space/privileged" إلى server/src/privileged.ts.
import { z } from "zod";
import type { BunSQLiteDatabase } from "drizzle-orm/bun-sqlite";

export { z };

export interface Viewer {
  isOwner: boolean;
  source: string;
  role?: string;
  museId?: string;
}

export interface BlobStore {
  put: (
    key: string,
    bytes: Uint8Array,
    opts?: { contentType?: string },
  ) => Promise<void>;
  getUrl: (key: string) => Promise<string>;
  delete: (key: string) => Promise<void>;
  head?: (key: string) => Promise<{ contentType?: string } | null>;
}

export interface Inference {
  complete: <T>(
    prompt: string,
    opts: {
      schema: z.ZodType<T>;
      system?: string;
      timeout_secs?: number;
      images?: unknown[];
    },
  ) => Promise<T>;
}

export interface Ctx {
  db: <T extends Record<string, unknown>>() => BunSQLiteDatabase<T>;
  blobs: BlobStore;
  viewer: Viewer | null;
  inference: Inference;
  invalidateQueries: () => void;
  executePrivileged: (contract: unknown, args: unknown) => Promise<never>;
  agent: {
    spawnTask: (task: unknown) => Promise<never>;
  };
  tool: Record<string, (...args: unknown[]) => Promise<never>>;
}

export interface ActionSpec<Req extends z.ZodType, Res extends z.ZodType> {
  description: string;
  request: Req;
  response: Res;
  privileged?: unknown[];
  handler: (
    ctx: Ctx,
    args: z.infer<Req>,
  ) => Promise<z.infer<Res>> | z.infer<Res>;
}

// في بيئة Muse تسجّل هذه الدالة الإجراء لدى المضيف؛ خارجيًا هي
// هوية فقط، وخادم runtime/server.ts يوزّع الطلبات على خريطة Actions.
export function defineAction<Req extends z.ZodType, Res extends z.ZodType>(
  spec: ActionSpec<Req, Res>,
): ActionSpec<Req, Res> {
  return spec;
}

export type ActionsModule = Record<
  string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ActionSpec<any, any>
>;

// عقود التنفيذ المميّز (إرسال Brevo عبر مضيف Muse) لا مضيف لها
// خارجيًا: تبقى التعريفات كما هي، وعند الاستدعاء يرمي الخادم خطأ
// "unavailable" فتقع المنصة تلقائيًا على الإرسال المباشر إلى Brevo
// (نفس مسار النسخة العامة)، وهو ما يعمل على أي خادم خارجي.
export function definePrivilegedContracts<
  T extends Record<string, { request: z.ZodType; response: z.ZodType }>,
>(contracts: T): T {
  return contracts;
}

export function definePrivilegedHandlers<
  T extends Record<string, { request: z.ZodType; response: z.ZodType }>,
>(
  _contracts: T,
  handlers: {
    [K in keyof T]: (
      args: z.infer<T[K]["request"]>,
    ) => Promise<z.infer<T[K]["response"]>>;
  },
): typeof handlers {
  return handlers;
}
