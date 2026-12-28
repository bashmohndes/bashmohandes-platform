// نسخة احتياطية متسقة من قاعدة البيانات + ملفات الرفع.
// الاستعمال: bun run backup
// ينشئ data/backups/<التاريخ>/app.db ونسخة من data/files،
// ويحذف النسخ الأقدم من BACKUP_KEEP_DAYS (افتراضي 14 يومًا).
// انقل النسخ دوريًا إلى مكان خارج الخادم نفسه.
import { Database } from "bun:sqlite";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const DATA_DIR = resolve(ROOT, process.env.DATA_DIR || "data");
const DB_PATH = resolve(ROOT, process.env.DATABASE_PATH || join(DATA_DIR, "app.db"));
const FILES_DIR = resolve(ROOT, process.env.FILES_DIR || join(DATA_DIR, "files"));
const BACKUPS_DIR = join(DATA_DIR, "backups");
const KEEP_DAYS = Number(process.env.BACKUP_KEEP_DAYS || 14);

if (!existsSync(DB_PATH)) {
  console.error(`قاعدة البيانات غير موجودة: ${DB_PATH}`);
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const dest = join(BACKUPS_DIR, stamp);
mkdirSync(dest, { recursive: true });

const db = new Database(DB_PATH, { readonly: true });
db.exec(`VACUUM INTO '${join(dest, "app.db").replace(/'/g, "''")}'`);
db.close();

if (existsSync(FILES_DIR)) {
  cpSync(FILES_DIR, join(dest, "files"), { recursive: true });
}
console.log(`تمت النسخة الاحتياطية: ${dest}`);

const cutoff = Date.now() - KEEP_DAYS * 86400000;
for (const entry of readdirSync(BACKUPS_DIR)) {
  const full = join(BACKUPS_DIR, entry);
  if (statSync(full).isDirectory() && statSync(full).mtimeMs < cutoff) {
    rmSync(full, { recursive: true, force: true });
    console.log(`حُذفت نسخة قديمة: ${entry}`);
  }
}
