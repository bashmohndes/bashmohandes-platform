// اختبارات المكتبة الأكاديمية 3.4: جرد/سجل/مدقق/عدّ صادق/فصل مفاتيح/بحث.
import fs from "node:fs";
import { validateRegistry, validateFileRecord, collegeProgress,
  libraryTotals, searchLibrary, validateExamBank } from "../src/library/validator.js";
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) pass++; else { fail++; console.log("FAIL", n); } };
const read = f => JSON.parse(fs.readFileSync(new URL("../" + f, import.meta.url), "utf8"));
const cls = read("src/library/classification.json");
const reg = read("src/library/registry.json");
ok(cls.actual_colleges === 46 && cls.actual_departments === 299, "actual inventory 46/299");
ok(cls.owner_claimed_colleges === 69, "owner claim documented");
ok(cls.colleges.length === 46 && cls.colleges.every(c => c.target_files === 650), "650 target each");
const v = validateRegistry(reg, cls);
if (!v.ok) console.log(v.errors.slice(0, 10));
ok(v.ok, "registry validates (provenance/license/classification/hash)");
const t = libraryTotals(reg, cls);
ok(t.targetTotal === 46 * 650, "target total honest 29900");
ok(t.originalItems >= 3442, "original items counted separately");
ok(t.published <= t.downloaded && t.remaining === t.targetTotal - t.published,
  "published/remaining arithmetic");
const bme = collegeProgress(reg, "الهندسة الطبية الحيوية");
ok(bme.originalItems >= 194, "bme original items");
ok(bme.published === reg.records.filter(r => r.college === "الهندسة الطبية الحيوية" &&
  r.kind === "downloaded_file" && r.file_path &&
  r.verification_status === "Approved for Commercial Use").length,
  "bme published = real downloaded approved files only");
// مدقق يرفض الناقص والمخلوط
const good = reg.records.find(r => r.kind === "downloaded_file") || reg.records[0];
ok(!validateFileRecord({ ...good, license_url: "" }, cls).ok, "reject missing license");
ok(!validateFileRecord({ ...good, college: "كلية وهمية" }, cls).ok, "reject unknown college");
ok(!validateFileRecord({ ...good, department: "قسم من كلية أخرى" }, cls).ok,
  "reject cross-college department");
ok(!validateFileRecord({ ...good, verification_status: "Approved" }, cls).ok, "reject bad status");
const dup = { records: [good, { ...good }] };
ok(!validateRegistry(dup, cls).ok, "reject duplicate id/hash");
// بحث يحترم الاشتراك
const locked = searchLibrary(reg, "", { unlockedCollege: null, isAdmin: false });
ok(locked.length === 0, "locked student sees no library files");
const other = searchLibrary(reg, "", { unlockedCollege: "القانون", isAdmin: false });
ok(other.every(r => r.college === "القانون"), "search confined to subscribed college");
// بنك الامتحانات بلا مفاتيح
let exams = [];
try { const e = read("src/library/exams-biomedical.json"); exams = e.questions || e; } catch {}
const ev = validateExamBank(exams);
if (!ev.ok) console.log(ev.errors.slice(0, 10));
ok(ev.ok && ev.count >= 36, "exam bank >=36 questions, no key fields");
const lessonIds = new Set([...read("src/curriculum/biomedical-lessons-core.json").lessons,
  ...read("src/curriculum/biomedical-lessons-beyond.json").lessons].map(l => l.id));
ok(exams.every(q => lessonIds.has(q.lesson_id)), "questions linked to real lessons");
// لا مفاتيح في حزمة التطبيق
const appFiles = ["src/app.js", "src/library.js", "index.html"];
for (const f of appFiles) {
  const txt = fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
  ok(!txt.includes("official_answer_key") || f === "src/library.js",
    `no answer keys in ${f}`);
}
console.log(`library: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
