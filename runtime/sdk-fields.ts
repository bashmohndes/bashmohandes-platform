// بديل خارجي عن @hatch/space-sdk/fields.
// في بيئة Muse تُستخرج حدود الحقول (maxLength وغيرها) من مخططات
// الخادم وقت البناء عبر macro. خارجيًا نعيد كائنًا فارغًا لأي مسار
// FIELDS.action.field فتنتشر {...} بلا خصائص، وتبقى حدود الخادم
// نفسها مفروضة عند كل طلب (التحقق الحقيقي في runtime/server.ts).
// عند تجهيز الحزمة تُحذف عبارة `with { type: "macro" }` من نسخ
// ملفات الواجهة حتى يعمل هذا الاستيراد كاستيراد عادي.
const empty: Record<string, unknown> = {};
const deepEmpty: unknown = new Proxy(empty, {
  get: (_target, prop) => {
    if (prop === Symbol.iterator) return undefined;
    return deepEmpty;
  },
  ownKeys: () => [],
  getOwnPropertyDescriptor: () => undefined,
});

// كل إجراء ← كل حقل في طلبه ← خصائص إدخال فارغة تنتشر بلا أثر.
export type ActionFields<T> = {
  [K in keyof T]: T[K] extends {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    handler: (ctx: any, args: infer A) => any;
  }
    ? { [P in keyof A]: Record<string, never> }
    : Record<string, never>;
};

export function actionFields<T = unknown>(): ActionFields<T> {
  return deepEmpty as ActionFields<T>;
}
