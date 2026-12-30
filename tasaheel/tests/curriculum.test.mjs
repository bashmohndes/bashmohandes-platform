// اختبارات منظومة علومك مراحل 1-3: منهج/مدقق/تحديد مستوى/صلاحيات.
import fs from "node:fs";
import { validateBundle, validateImport, scorePlacement, checkAnswer,
  levelForPercent, LEVELS } from "../src/curriculum/validator.js";
let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) pass++; else { fail++; console.log("FAIL", name); } };
const read = f => JSON.parse(fs.readFileSync(new URL("../" + f, import.meta.url), "utf8"));
const structure = read("src/structure.json");
const framework = read("src/curriculum/framework.json");
const index = read("src/curriculum/index.json");
const core = read("src/curriculum/biomedical-lessons-core.json");
const beyond = read("src/curriculum/biomedical-lessons-beyond.json");
const pp = read("src/curriculum/biomedical-projects-placement.json");
const bundle = { lessons: [...core.lessons, ...beyond.lessons],
  projects: pp.projects, placement: pp.placement, references: pp.references };
const v = validateBundle(bundle, { structure });
if (!v.ok) console.log(v.errors.slice(0, 20));
ok(v.ok, "biomedical bundle validates");
ok(v.counts.lessons >= 12, ">=12 lessons");
ok(v.counts.byTrack.english >= 4 && v.counts.byTrack.specialty >= 4 &&
   v.counts.byTrack.beyond >= 4, "three tracks populated");
ok(v.counts.projects >= 2, ">=2 projects");
ok(v.counts.references >= 8, ">=8 references");
ok(pp.placement.english.length >= 12 && pp.placement.specialty.length >= 12,
  "placement both axes");
ok(framework.levels.length === 7 && framework.levels.map(l => l.id).join() === LEVELS.join(),
  "7 levels with goals");
ok(framework.tracks.length === 3 && framework.lesson_sections.length === 9,
  "3 tracks, 9 lesson sections");
ok(index.programs.length === 1 &&
   index.programs[0].college === "الهندسة الطبية الحيوية", "one published program");
// أنواع الأسئلة الستة حاضرة في التقييمات
const types = new Set(bundle.lessons.flatMap(l => l.sections.assessment.map(q => q.type)));
for (const t of ["mcq", "true_false", "matching", "fill_blank", "calculation", "reading"])
  ok(types.has(t), "assessment type " + t);
// مصطلحات مرتبطة بمحتوى موجود فعلاً
const termNames = new Set(["medical", "engineering", "humanities"].flatMap(f =>
  read(`src/encyclopedia-${f}.json`).terms
    .filter(t => t.college === "الهندسة الطبية الحيوية").map(t => t.en)));
const refs = bundle.lessons.flatMap(l => l.sections.vocabulary.map(x => x.term_ref).filter(Boolean));
ok(refs.length >= 12, "vocabulary linked to existing content");
ok(refs.every(r => termNames.has(r)), "every term_ref exists in biomedical content");
// المدقق يرفض التكرار والنقص
const dup = JSON.parse(JSON.stringify(bundle)); dup.lessons.push(dup.lessons[0]);
ok(!validateBundle(dup, { structure }).ok, "validator rejects duplicate ids");
const broken = JSON.parse(JSON.stringify(bundle));
delete broken.lessons[0].sections.homework;
ok(!validateBundle(broken, { structure }).ok, "validator rejects missing section");
const badDept = JSON.parse(JSON.stringify(bundle));
badDept.lessons[0].department = "قسم غير موجود";
ok(!validateBundle(badDept, { structure }).ok, "validator rejects unknown department");
// استيراد CSV/JSON
const csv = "id,college,department,specialty,track,unit,level,title_en,title_ar,language,source,reviewed_at,status,content_version\n" +
  "x-1,الهندسة الطبية الحيوية,الأجهزة الطبية,Biomedical Engineering,english,U1,Beginner,Test,اختبار,en+ar,Original,2026-12-31,Draft,1.0\n";
ok(validateImport(csv, "x.csv", { structure }).ok, "CSV import metadata ok");
ok(!validateImport(csv.replace("Draft", "Published"), "x.csv", { structure }).ok,
  "CSV cannot import as Published");
ok(!validateImport("{bad json", "x.json").ok, "bad JSON rejected");
// تحديد المستوى: محوران منفصلان
const allRight = {}, allWrong = {};
for (const axis of ["english", "specialty"]) for (const q of pp.placement[axis]) {
  allRight[q.id] = q.type === "matching"
    ? Object.fromEntries(q.pairs.map(p => [p.left, p.right])) : q.answer;
  allWrong[q.id] = "wrong-answer-xyz";
}
const hi = scorePlacement(pp.placement, allRight);
ok(hi.english.pct === 100 && hi.specialty.pct === 100, "placement perfect score");
ok(hi.english.level === "Professional", "placement top level");
const lo = scorePlacement(pp.placement, allWrong);
ok(lo.english.level === "Beginner" && lo.english.weakTags.length > 0,
  "placement weak analysis");
ok(lo.specialty.reviewLessonIds.length > 0, "placement review lessons");
const mixed = scorePlacement(pp.placement,
  { ...allWrong, ...Object.fromEntries(pp.placement.specialty.map(q =>
    [q.id, q.type === "matching"
      ? Object.fromEntries(q.pairs.map(p => [p.left, p.right])) : q.answer])) });
ok(mixed.specialty.level === "Professional" && mixed.english.level === "Beginner",
  "strong science weak language axes separate");
ok(levelForPercent(0) === "Beginner" && levelForPercent(100) === "Professional",
  "level mapping bounds");
// تصحيح الأنواع
ok(checkAnswer({ type: "calculation", answer: 60, tolerance: 1 }, "٦٠"),
  "calculation arabic digits");
ok(checkAnswer({ type: "matching", pairs: [{ left: "a", right: "1" }] }, { a: "1" }),
  "matching check");
ok(!checkAnswer({ type: "fill_blank", answer: "sensor" }, "motor"), "fill blank reject");
// صلاحيات: fix-8 يربط الاشتراك بالكلية ويقفل شرح المراجع
const sql8 = fs.readFileSync(new URL("../supabase/fix-oloumak-8.sql", import.meta.url), "utf8");
ok(sql8.includes("subscriptions add column if not exists college"), "fix8 subscription college");
ok(sql8.includes("has_college_access(c.college)"), "fix8 courses policy by subscription");
ok(sql8.includes("get_college_term_preview"), "fix8 preview rpc");
ok(sql8.includes("college locked during active subscription"), "fix8 college change guard");
ok(!/35000|subscription_price\(\)\s*[-+*/]/.test(sql8.replace(/price %/g, "")),
  "fix8 does not change price");
const app = fs.readFileSync(new URL("../src/app.js", import.meta.url), "utf8");
ok(app.includes("subscribedCollegeName"), "client uses subscription college");
ok(app.includes("renderCollegeCurriculum"), "curriculum in college page");
const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
ok(html.includes('data-admin="curriculum"'), "admin curriculum tab");
ok(!html.includes("يفتح كل الكورسات المدفوعة"), "payment copy fixed");
// أعداد المحتوى الحالي محفوظة
const counts = read("src/content-counts.json");
ok(counts.total === 3442 && counts.per_college["الطب والجراحة"] === 700,
  "existing content counts preserved");
console.log(`curriculum: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
