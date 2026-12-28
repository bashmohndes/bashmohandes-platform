// خادم الاستضافة الخارجية لمنصة باشمهندس التعليمية.
// يشغّل نفس إجراءات المنصة (server/src/actions.ts) على Bun + SQLite
// دون أي تعديل في منطقها، ويقدّم الواجهة المبنية في client/dist.
//
// بدائل بيئة Muse خارجيًا:
// - ctx.db            ← SQLite محلي (data/app.db) عبر Drizzle
// - ctx.blobs         ← ملفات في data/files بروابط موقّعة منتهية
// - ctx.viewer        ← زائر عادي دائمًا (isOwner=false)؛ دخول الإدارة
//                       بحساب موظف super_admin + MFA من بوابة #/admin
// - executePrivileged ← غير متاح، فترسل المنصة بريد Brevo مباشرة
// - ctx.inference     ← اختياري عبر AI_API_KEY (واجهة متوافقة مع
//                       OpenAI)؛ بدونه يعمل محرك قواعد المنصة كما في
//                       النسخة العامة، باسمه الصادق في الواجهة
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import {
  existsSync, mkdirSync, readFileSync, readdirSync, rmSync,
  statSync, writeFileSync,
} from "node:fs";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { z } from "zod";
import { Actions } from "../server/src/actions";
import type { Ctx } from "./sdk";

const ROOT = resolve(import.meta.dir, "..");
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const DATA_DIR = resolve(ROOT, process.env.DATA_DIR || "data");
const DB_PATH = resolve(ROOT, process.env.DATABASE_PATH || join(DATA_DIR, "app.db"));
const FILES_DIR = resolve(ROOT, process.env.FILES_DIR || join(DATA_DIR, "files"));
const DIST_DIR = join(ROOT, "client", "dist");
const MIGRATIONS_DIR = join(ROOT, "drizzle");

mkdirSync(dirname(DB_PATH), { recursive: true });
mkdirSync(FILES_DIR, { recursive: true });

// ---------- قاعدة البيانات والترحيلات ----------
const sqlite = new Database(DB_PATH, { create: true });
sqlite.exec("PRAGMA journal_mode = WAL;");
sqlite.exec("PRAGMA foreign_keys = ON;");
sqlite.exec("PRAGMA busy_timeout = 5000;");

function runMigrations() {
  sqlite.exec(
    "CREATE TABLE IF NOT EXISTS _hosting_migrations (" +
      "name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)",
  );
  const applied = new Set(
    (sqlite.query("SELECT name FROM _hosting_migrations").all() as { name: string }[])
      .map((r) => r.name),
  );
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  const hasUsers = sqlite
    .query("SELECT name FROM sqlite_master WHERE type='table' AND name='users'")
    .get();
  // قاعدة منقولة من المنصة الحالية (لقطة app.db): جداولها موجودة
  // وترحيلاتها مطبقة أصلًا، فنسجّلها كلها دون إعادة تنفيذ.
  if (hasUsers && applied.size === 0) {
    const insert = sqlite.prepare(
      "INSERT OR IGNORE INTO _hosting_migrations (name, applied_at) VALUES (?, ?)",
    );
    for (const f of files) insert.run(f, Date.now());
    console.log(`[db] existing database detected; ${files.length} migrations marked applied`);
    return;
  }
  for (const f of files) {
    if (applied.has(f)) continue;
    const sql = readFileSync(join(MIGRATIONS_DIR, f), "utf8");
    const statements = sql
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter(Boolean);
    sqlite.exec("BEGIN");
    try {
      for (const stmt of statements) sqlite.exec(stmt);
      sqlite
        .prepare("INSERT INTO _hosting_migrations (name, applied_at) VALUES (?, ?)")
        .run(f, Date.now());
      sqlite.exec("COMMIT");
      console.log(`[db] migration applied: ${f}`);
    } catch (e) {
      sqlite.exec("ROLLBACK");
      throw new Error(`migration ${f} failed: ${e instanceof Error ? e.message : e}`);
    }
  }
}

runMigrations();

// ---------- بذرة حساب المالك الرسمي ----------
// قاعدة Railway بلا Volume تُمسح عند إعادة النشر، فكان المالك يُطلب منه
// إنشاء حساب من جديد كل مرة. عند كل إقلاع: إن لم يوجد حساب المالك
// الرسمي بدور super_admin يُبذر تلقائيًا. كلمة المرور من متغير البيئة
// OWNER_PASSWORD إن ضُبط في Railway Variables (اختيار المالك نفسه،
// لا تُجبر على التغيير)، وإلا كلمة مؤقتة قوية مولّدة تظهر في سجلات
// الخادم فقط ويُجبر على تغييرها أول دخول. لا كلمة مرور في الكود أبدًا.
// بقاء البيانات نهائيًا (طلاب، دفعات، إعدادات) يحتاج Volume على
// /app/data؛ البذرة تحل حساب المالك فقط ولا تخترع تخزينًا خارجيًا.
async function seedOwnerAccount() {
  const email = (process.env.OWNER_EMAIL || "yaserwd65@gmail.com").trim().toLowerCase();
  const name = (process.env.OWNER_NAME || "مالك المنصة").trim();
  const envPassword = process.env.OWNER_PASSWORD || "";
  const forceReset = process.env.OWNER_RESET_PASSWORD === "1";
  const existing = sqlite
    .query("SELECT u.id AS id, sr.role AS role, sr.active AS active FROM users u " +
      "LEFT JOIN staff_roles sr ON sr.user_id = u.id WHERE u.email = ?")
    .get(email) as { id: string; role: string | null; active: number | null } | null;
  if (existing && existing.role === "super_admin" && existing.active === 1 && !forceReset) {
    console.log(`[owner] official owner account present: ${email}`);
    return;
  }
  const generated = envPassword.length < 10;
  const password = generated
    ? randomBytes(18).toString("base64url") + "!9"
    : envPassword;
  const salt = crypto.randomUUID();
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256",
      salt: new TextEncoder().encode(salt), iterations: 310000 }, key, 256);
  const passwordHash = `pbkdf2$310000$${[...new Uint8Array(bits)]
    .map((b) => b.toString(16).padStart(2, "0")).join("")}`;
  const now = Date.now();
  let userId: string;
  if (existing) {
    userId = existing.id;
    sqlite.prepare(
      "UPDATE users SET name = ?, password_hash = ?, salt = ?, status = 'active', " +
      "email_verification_status = 'verified', " +
      "email_verified_at = COALESCE(email_verified_at, ?), mfa_required = 1, " +
      "must_change_password = ? WHERE id = ?",
    ).run(name, passwordHash, salt, now, generated ? 1 : 0, userId);
  } else {
    userId = crypto.randomUUID();
    sqlite.prepare(
      "INSERT INTO users (id, name, email, phone, password_hash, salt, role, " +
      "requested_role, age_group, country, track, level, guardian_consent, " +
      "email_opt_in, sms_opt_in, whatsapp_opt_in, status, " +
      "email_verification_status, email_verified_at, mfa_enabled, " +
      "mfa_required, mfa_secret, must_change_password, created_at) " +
      "VALUES (?, ?, ?, '', ?, ?, 'teacher', 'teacher', 'adult', 'السودان', " +
      "'adults', 'C2', 0, 1, 0, 0, 'active', 'verified', ?, 0, 1, '', ?, ?)",
    ).run(userId, name, email, passwordHash, salt, now, generated ? 1 : 0, now);
  }
  sqlite.prepare(
    "INSERT INTO staff_roles (user_id, role, active, granted_by, reason, " +
    "permissions_json, created_at, updated_at) " +
    "VALUES (?, 'super_admin', 1, 'owner-seed', 'حساب المالك الرسمي', '', ?, ?) " +
    "ON CONFLICT(user_id) DO UPDATE SET role = 'super_admin', active = 1, updated_at = ?",
  ).run(userId, now, now, now);
  if (generated) {
    console.log(`[owner] seeded official owner ${email} with a temporary password ` +
      `(server log only, change on first login): ${password}`);
    console.log("[owner] set OWNER_PASSWORD in Railway Variables to choose your own instead.");
  } else {
    console.log(`[owner] seeded official owner ${email} from OWNER_PASSWORD env var.`);
  }
}
await seedOwnerAccount();

const db = drizzle(sqlite);

// ---------- الملفات المرفوعة (إيصالات، QR، مرفقات) ----------
function fileSecret(): string {
  if (process.env.FILE_SIGNING_SECRET) return process.env.FILE_SIGNING_SECRET;
  const path = join(DATA_DIR, ".file-secret");
  if (existsSync(path)) return readFileSync(path, "utf8").trim();
  const secret = randomBytes(32).toString("hex");
  writeFileSync(path, secret, { mode: 0o600 });
  return secret;
}
const FILE_SECRET = fileSecret();
const FILE_URL_TTL_MS = 24 * 3600 * 1000;

function signFile(key: string, exp: number): string {
  return createHmac("sha256", FILE_SECRET)
    .update(`${key}:${exp}`)
    .digest("hex")
    .slice(0, 40);
}
function safeKeyPath(key: string): string {
  const clean = normalize(key).replace(/^(\.\.[/\\])+/, "");
  const full = resolve(FILES_DIR, clean);
  if (!full.startsWith(FILES_DIR + "/")) throw new Error("invalid file key");
  return full;
}

const blobs = {
  async put(key: string, bytes: Uint8Array, opts?: { contentType?: string }) {
    const full = safeKeyPath(key);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, bytes);
    writeFileSync(
      `${full}.meta.json`,
      JSON.stringify({ contentType: opts?.contentType || "application/octet-stream" }),
    );
  },
  async getUrl(key: string) {
    const full = safeKeyPath(key);
    if (!existsSync(full)) throw new Error("file not found");
    const exp = Date.now() + FILE_URL_TTL_MS;
    return `/files/${key.split("/").map(encodeURIComponent).join("/")}` +
      `?exp=${exp}&sig=${signFile(key, exp)}`;
  },
  async delete(key: string) {
    const full = safeKeyPath(key);
    rmSync(full, { force: true });
    rmSync(`${full}.meta.json`, { force: true });
  },
  async head(key: string) {
    const full = safeKeyPath(key);
    if (!existsSync(full)) return null;
    try {
      const meta = JSON.parse(readFileSync(`${full}.meta.json`, "utf8")) as {
        contentType?: string;
      };
      return { contentType: meta.contentType };
    } catch {
      return {};
    }
  },
};

// ---------- ذكاء اصطناعي اختياري (OpenAI-compatible) ----------
async function inferenceComplete<T>(
  prompt: string,
  opts: { schema: z.ZodType<T>; system?: string; timeout_secs?: number },
): Promise<T> {
  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) throw new Error("inference unavailable: AI_API_KEY is not set");
  const base = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.AI_MODEL || "gpt-4o-mini";
  const jsonSchema = z.toJSONSchema(opts.schema as z.ZodType);
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        ...(opts.system ? [{ role: "system", content: opts.system }] : []),
        { role: "user", content: prompt },
      ],
      response_format: {
        type: "json_schema",
        json_schema: { name: "result", strict: false, schema: jsonSchema },
      },
    }),
    signal: AbortSignal.timeout((opts.timeout_secs || 60) * 1000),
  });
  if (!res.ok) throw new Error(`inference provider error: HTTP ${res.status}`);
  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("inference provider returned no content");
  return opts.schema.parse(JSON.parse(content));
}

// ---------- سياق الإجراءات ----------
const ctx: Ctx = {
  db: () => db as never,
  blobs,
  // خارجيًا لا هوية مالك Muse: كل زائر عادي، والإدارة بحساب موظف
  // super_admin + MFA (انظر runtime/create-owner.ts). source ليست
  // "cloudflare" حتى تحاول المنصة الذكاء الاصطناعي إن ضُبط مفتاحه،
  // وتقع على محرك القواعد عند تعذره كما هي مصممة.
  viewer: { isOwner: false, source: "external", role: "guest" },
  inference: { complete: inferenceComplete },
  invalidateQueries: () => undefined,
  executePrivileged: async () => {
    throw new Error("privileged host unavailable on external hosting");
  },
  agent: {
    spawnTask: async () => {
      throw new Error("agent tasks unavailable on external hosting");
    },
  },
  tool: new Proxy(
    {},
    {
      get: () => async () => {
        throw new Error("host tools unavailable on external hosting");
      },
    },
  ) as Ctx["tool"],
};

// ---------- أتمتة دورية (انتهاء الاشتراكات وطابور الإشعارات) ----------
// داخل Muse كانت تُشغَّل من الإدارة؛ خارجيًا يشغّلها الخادم وحده
// بجلسة إدارة داخلية قصيرة لحساب super_admin تُحذف فور الانتهاء.
async function runAutomationTick() {
  try {
    const staff = sqlite
      .query(
        "SELECT user_id AS userId FROM staff_roles " +
          "WHERE role = 'super_admin' AND active = 1 LIMIT 1",
      )
      .get() as { userId: string } | null;
    if (!staff) return;
    const token = `${crypto.randomUUID()}.${crypto.randomUUID()}`;
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(token),
    );
    const tokenHash = [...new Uint8Array(digest)]
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    const now = Date.now();
    sqlite
      .prepare(
        "INSERT INTO sessions (token_hash, id, user_id, device_label, scope, " +
          "mfa_verified_at, last_seen_at, expires_at, created_at) " +
          "VALUES (?, ?, ?, 'automation', 'admin', ?, ?, ?, ?)",
      )
      .run(tokenHash, crypto.randomUUID(), staff.userId, now, now, now + 10 * 60000, now);
    try {
      const action = Actions.runAutomation;
      await action.handler(ctx, action.request.parse({ token }));
    } finally {
      sqlite.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
    }
  } catch (e) {
    console.error("[automation]", e instanceof Error ? e.message : e);
  }
}
// تشخيص إقلاع آمن: هل وصل BREVO_API_KEY للخدمة فعلًا؟ يُسجل الوجود
// والنوع والطول فقط، لا القيمة أبدًا — يظهر في سجلات Railway للإدارة.
{
  const raw = (process.env.BREVO_API_KEY ?? "").trim().replace(/^["']+|["']+$/g, "");
  const kind = !raw ? "missing"
    : raw.startsWith("xkeysib-") ? "api-key"
    : raw.startsWith("xsmtpsib-") ? "smtp-key-wrong-type" : "unknown-format";
  console.log(`[brevo] BREVO_API_KEY ${kind}${raw ? ` length=${raw.length}` : ""}`);
}

const automationMinutes = Number(process.env.AUTOMATION_INTERVAL_MINUTES ?? 360);
if (automationMinutes > 0) {
  setTimeout(runAutomationTick, 2 * 60000);
  setInterval(runAutomationTick, automationMinutes * 60000);
}

// ---------- تقديم الواجهة والملفات ----------
const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

const securityHeaders = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "SAMEORIGIN",
  "permissions-policy": "camera=(), geolocation=(), microphone=(self)",
  "strict-transport-security": "max-age=31536000",
};

function serveStatic(pathname: string): Response | null {
  const clean = normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, "");
  const full = resolve(DIST_DIR, `.${clean.startsWith("/") ? clean : `/${clean}`}`);
  if (!full.startsWith(DIST_DIR)) return null;
  if (!existsSync(full) || !statSync(full).isFile()) return null;
  const isAsset = clean.startsWith("/assets/");
  return new Response(Bun.file(full), {
    headers: {
      ...securityHeaders,
      "content-type": MIME[extname(full).toLowerCase()] || "application/octet-stream",
      "cache-control": isAsset
        ? "public, max-age=31536000, immutable"
        : "no-cache",
    },
  });
}

function serveFile(key: string, url: URL): Response {
  const exp = Number(url.searchParams.get("exp") || 0);
  const sig = url.searchParams.get("sig") || "";
  const expected = signFile(key, exp);
  const ok =
    exp > Date.now() &&
    sig.length === expected.length &&
    timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  if (!ok) return new Response("رابط الملف منتهٍ أو غير صالح.", { status: 403 });
  let full: string;
  try {
    full = safeKeyPath(key);
  } catch {
    return new Response("غير موجود.", { status: 404 });
  }
  if (!existsSync(full)) return new Response("غير موجود.", { status: 404 });
  let contentType = "application/octet-stream";
  try {
    const meta = JSON.parse(readFileSync(`${full}.meta.json`, "utf8")) as {
      contentType?: string;
    };
    if (meta.contentType) contentType = meta.contentType;
  } catch { /* بلا بيانات وصفية */ }
  return new Response(Bun.file(full), {
    headers: {
      ...securityHeaders,
      "content-type": contentType,
      "content-security-policy": "sandbox",
      "cache-control": "private, max-age=3600",
    },
  });
}

// ---------- توزيع الإجراءات ----------
const MAX_BODY_BYTES = 12 * 1024 * 1024;

async function handleAction(req: Request): Promise<Response> {
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) {
    return Response.json(
      { error: { message: "الطلب كبير جدًا. قلّل حجم المرفق ثم حاول مجددًا." } },
      { status: 413 },
    );
  }
  let payload: { action?: string; args?: unknown };
  try {
    payload = JSON.parse(text) as { action?: string; args?: unknown };
  } catch {
    return Response.json({ error: { message: "طلب غير صالح." } }, { status: 400 });
  }
  const name = payload.action || "";
  const action = (Actions as Record<string, (typeof Actions)[keyof typeof Actions]>)[name];
  if (!action) {
    return Response.json({ error: { message: "إجراء غير معروف." } }, { status: 404 });
  }
  try {
    const args = action.request.parse(payload.args ?? {});
    const result = await action.handler(ctx, args as never);
    return Response.json(action.response.parse(result) as object, {
      headers: { "cache-control": "no-store" },
    });
  } catch (e) {
    if (e instanceof z.ZodError) {
      const first = e.issues[0];
      const field = first?.path.join(".") || "";
      const custom = first && /[\u0600-\u06FF]/.test(first.message);
      return Response.json(
        {
          error: {
            message: custom
              ? first.message
              : `بيانات غير صحيحة${field ? ` في حقل «${field}»` : ""}. راجع الحقول ثم حاول مجددًا.`,
            issues: e.issues.map((i) => ({ path: i.path, message: i.message })),
          },
        },
        { status: 400 },
      );
    }
    const message = e instanceof Error ? e.message : "حدث خطأ غير متوقع.";
    console.error(`[action:${name}]`, message);
    return Response.json({ error: { message } }, { status: 400 });
  }
}

const server = Bun.serve({
  port: PORT,
  hostname: HOST,
  maxRequestBodySize: MAX_BODY_BYTES,
  async fetch(req) {
    const url = new URL(req.url);
    const started = Date.now();
    let res: Response;
    let badPath = false;
    try { decodeURIComponent(url.pathname); } catch { badPath = true; }
    if (badPath) {
      res = new Response("طلب غير صالح.", { status: 400 });
    } else if (url.pathname === "/healthz") {
      res = Response.json({ ok: true, service: "bashmohandes-platform" });
    } else if (url.pathname === "/actions" && req.method === "POST") {
      res = await handleAction(req);
    } else if (url.pathname.startsWith("/files/")) {
      res = serveFile(decodeURIComponent(url.pathname.slice("/files/".length)), url);
    } else if (req.method === "GET" || req.method === "HEAD") {
      res =
        serveStatic(url.pathname) ??
        serveStatic("/index.html") ??
        new Response(
          "واجهة المنصة غير مبنية بعد. شغّل: bun run build",
          { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } },
        );
    } else {
      res = new Response("غير موجود.", { status: 404 });
    }
    if (url.pathname !== "/healthz") {
      console.log(`${req.method} ${url.pathname} ${res.status} ${Date.now() - started}ms`);
    }
    return res;
  },
});

console.log(
  `باشمهندس التعليمية تعمل على http://${HOST}:${server.port} ` +
    `(قاعدة البيانات: ${DB_PATH})`,
);
