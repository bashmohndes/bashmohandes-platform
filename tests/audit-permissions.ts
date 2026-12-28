// مراجعة صلاحيات كل الإجراءات: تصنيف ثابت من المصدر + تجربة حية
// (بدون جلسة) لكل إجراء إداري للتأكد أن الخادم يرفضه.
// التشغيل: BASE=http://127.0.0.1:3199 bun run tests/audit-permissions.ts
import { readFileSync } from "node:fs";

const BASE = process.env.BASE || "http://127.0.0.1:3199";
const src = readFileSync(new URL("../server/src/actions.ts", import.meta.url), "utf8");

// تقسيم خريطة Actions إلى أجسام إجراءات بحسب بداية كل إجراء
const starts = [...src.matchAll(/^  ([A-Za-z][A-Za-z0-9]*): defineAction\(\{/gm)];
const actions = starts.map((m, i) => ({
  name: m[1],
  body: src.slice(m.index, starts[i + 1]?.index ?? src.length),
}));
console.log(`total actions: ${actions.length}`);

const guards: [string, RegExp][] = [
  ["admin-permission", /requirePermission\(/],
  ["staff", /requireStaff\(|hasPermission\(|staffRoleOf\(/],
  ["verified-user", /requireVerifiedUser\(|assertEmailVerified\(/],
  ["user", /requireUser\(/],
  ["barrier/active", /assertBarrierCleared\(|requireActiveStudent\(|assertLessonAccess\(|activeLevels\(/],
  ["token-identity", /userFromToken\(/],
  ["owner", /isOwner\(/],
  ["rate-limited-public", /assertAuthRate\(/],
];
const unguarded: string[] = [];
const counts = new Map<string, number>();
for (const a of actions) {
  const hits = guards.filter(([, re]) => re.test(a.body)).map(([n]) => n);
  for (const h of hits) counts.set(h, (counts.get(h) || 0) + 1);
  if (!hits.length) unguarded.push(a.name);
}
console.log("guard coverage:", Object.fromEntries(counts));
console.log(`unguarded (intentional public expected): ${unguarded.join(", ")}`);

// إجراءات إدارية بلا requirePermission/staff/owner في جسمها مباشرة
const adminWeak = actions
  .filter((a) => a.name.startsWith("admin"))
  .filter((a) => !/requirePermission\(|requireStaff\(|hasPermission\(|adminIdentityOf\(|isOwner\(|verifyPassword\(|staffRoleOf\(/.test(a.body))
  .map((a) => a.name);
console.log(`admin actions without direct guard in body: ${adminWeak.join(", ") || "none"}`);

// تجربة حية: كل إجراء admin* بدون جلسة يجب أن يُرفض أو يرد بلا بيانات
let rejected = 0, answered = 0;
const answeredNames: string[] = [];
for (const a of actions.filter((x) => x.name.startsWith("admin"))) {
  const res = await fetch(`${BASE}/actions`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: a.name, args: {} }),
  });
  const data = (await res.json().catch(() => null)) as any;
  if (data?.error) rejected++;
  else { answered++; answeredNames.push(a.name); }
}
console.log(`live admin* without session: rejected=${rejected} answered=${answered} [${answeredNames.join(", ")}]`);
