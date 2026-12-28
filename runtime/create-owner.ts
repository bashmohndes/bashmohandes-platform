// إنشاء أو ترقية حساب مالك المنصة على الاستضافة الخارجية.
// خارج Muse لا توجد هوية مالك جاهزة، فدخول بوابة الإدارة (#/admin)
// يكون بحساب موظف بدور super_admin + كلمة مرور + MFA (TOTP يُعدّ
// عند أول دخول من الواجهة نفسها).
//
// الاستعمال (على الخادم، مرة واحدة):
//   OWNER_EMAIL=you@example.com OWNER_PASSWORD='كلمة-قوية' \
//   OWNER_NAME='اسمك' bun run create-owner
// إن وُجد حساب بنفس البريد يُرقّى إلى super_admin وتُضبط كلمة مروره
// إلى OWNER_PASSWORD ويُصفَّر MFA ليُعاد إعداده عند الدخول التالي.
import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const DATA_DIR = resolve(ROOT, process.env.DATA_DIR || "data");
const DB_PATH = resolve(ROOT, process.env.DATABASE_PATH || join(DATA_DIR, "app.db"));

const email = (process.env.OWNER_EMAIL || "").trim().toLowerCase();
const password = process.env.OWNER_PASSWORD || "";
const name = (process.env.OWNER_NAME || "مالك المنصة").trim();

if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error("اضبط OWNER_EMAIL ببريد صحيح.");
  process.exit(1);
}
if (password.length < 10) {
  console.error("اضبط OWNER_PASSWORD بكلمة مرور قوية (10 أحرف على الأقل).");
  process.exit(1);
}
if (!existsSync(DB_PATH)) {
  console.error(
    `قاعدة البيانات غير موجودة في ${DB_PATH}. شغّل الخادم مرة واحدة أولًا (bun run start) لتنشأ وتُطبق الترحيلات، أو ضع لقطة app.db في data/.`,
  );
  process.exit(1);
}

const PBKDF2_ITERATIONS = 310000;
async function hashPassword(salt: string, pw: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2", hash: "SHA-256",
      salt: new TextEncoder().encode(salt), iterations: PBKDF2_ITERATIONS,
    },
    key, 256,
  );
  const hex = [...new Uint8Array(bits)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `pbkdf2$${PBKDF2_ITERATIONS}$${hex}`;
}

const db = new Database(DB_PATH);
const now = Date.now();
const salt = crypto.randomUUID();
const passwordHash = await hashPassword(salt, password);

const existing = db
  .query("SELECT id FROM users WHERE email = ?")
  .get(email) as { id: string } | null;

let userId: string;
if (existing) {
  userId = existing.id;
  db.prepare(
    "UPDATE users SET name = ?, password_hash = ?, salt = ?, status = 'active', " +
      "email_verification_status = 'verified', email_verified_at = COALESCE(email_verified_at, ?), " +
      "mfa_enabled = 0, mfa_required = 1, mfa_secret = '', must_change_password = 0 " +
      "WHERE id = ?",
  ).run(name, passwordHash, salt, now, userId);
  console.log(`رُقّي الحساب الموجود ${email} إلى مالك (super_admin).`);
} else {
  userId = crypto.randomUUID();
  db.prepare(
    "INSERT INTO users (id, name, email, phone, password_hash, salt, role, " +
      "requested_role, age_group, country, track, level, guardian_consent, " +
      "email_opt_in, sms_opt_in, whatsapp_opt_in, status, " +
      "email_verification_status, email_verified_at, mfa_enabled, " +
      "mfa_required, mfa_secret, must_change_password, created_at) " +
      "VALUES (?, ?, ?, '', ?, ?, 'teacher', 'teacher', 'adult', 'السودان', " +
      "'adults', 'C2', 0, 1, 0, 0, 'active', 'verified', ?, 0, 1, '', 0, ?)",
  ).run(userId, name, email, passwordHash, salt, now, now);
  console.log(`أُنشئ حساب المالك ${email}.`);
}

db.prepare(
  "INSERT INTO staff_roles (user_id, role, active, granted_by, reason, " +
    "permissions_json, created_at, updated_at) " +
    "VALUES (?, 'super_admin', 1, 'create-owner', 'مالك المنصة على الاستضافة الخارجية', '', ?, ?) " +
    "ON CONFLICT(user_id) DO UPDATE SET role = 'super_admin', active = 1, updated_at = ?",
).run(userId, now, now, now);

console.log(
  "الخطوة التالية: افتح https://نطاقك/#/admin وسجّل الدخول بهذا البريد " +
    "وكلمة المرور، وسيطلب منك إعداد MFA بتطبيق مصادقة عند أول دخول.",
);
db.close();
