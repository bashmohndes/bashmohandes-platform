// Restructure 2.7 tests: no standalone encyclopedias, college/department
// distribution, subscription gate logic, responsive CSS, counts vs 700.
import assert from "node:assert";
import fs from "node:fs";
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const read = f => fs.readFileSync(new URL(f, import.meta.url), "utf8");
const readJson = f => JSON.parse(read(f));

const index = read("../index.html"), app = read("../src/app.js"),
  enc = read("../src/encyclopedia.js"), css = read("../src/styles/tokens.css");

// 1. Standalone encyclopedias removed from home/menu
ok(!index.includes("الموسوعات العلمية المجانية"), "no encyclopedia entry on home/academy");
ok(!index.includes("data-go-enc"), "no encyclopedia nav buttons");
ok(!index.includes('id="screen-encyclopedia"'), "no standalone encyclopedia screen");
ok(!app.includes("renderEncHome"), "app does not render encyclopedia home");

// 2. Structure: colleges/departments expanded, aliases kept
const structure = readJson("../src/structure.json");
const colleges = structure.flatMap(c => c.colleges);
const depts = colleges.reduce((a, c) => a + c.departments.length, 0);
ok(colleges.length >= 46, `colleges >=46 (got ${colleges.length})`);
ok(depts >= 299, `departments >=299 (got ${depts})`);
const names = colleges.map(c => c.name);
for (const must of ["الطب والجراحة", "المختبرات الطبية", "الهندسة الطبية الحيوية",
  "التمريض والقبالة", "الصيدلة", "الهندسة الكهربائية", "هندسة الحاسوب",
  "القانون", "العلوم الإدارية", "الاقتصاد", "هندسة الميكاترونكس", "هندسة الطاقة"])
  ok(names.includes(must), `college present: ${must}`);
const med = colleges.find(c => c.name === "الطب والجراحة");
ok(med.aliases.includes("كلية الطب البشري"), "old/new alias kept for medicine");
ok(med.departments.length >= 20, "medicine departments expanded");
const bme = colleges.find(c => c.name === "الهندسة الطبية الحيوية");
ok(bme.departments.length >= 14, "BME departments expanded");

// 3. All terms distributed into college/department, counts honest vs 700
let total = 0; const perCollege = {};
for (const pack of ["medical", "engineering", "humanities"]) {
  const d = readJson(`../src/encyclopedia-${pack}.json`);
  for (const t of d.terms) {
    ok(t.college && names.includes(t.college), `${pack}: "${t.en}" mapped to real college`);
    ok(typeof t.department === "string" && t.department.length > 0, `${pack}: "${t.en}" has department`);
    ok(["term","definition","concept","law","application","comparison","abbreviation"].includes(t.type || "term"),
      `${pack}: "${t.en}" type valid`);
    perCollege[t.college] = (perCollege[t.college] || 0) + 1;
  }
  total += d.terms.length;
}
ok(total >= 3000, `total items expanded >=3000 (got ${total})`);
console.log("items per college vs 700 target:");
for (const [c, v] of Object.entries(perCollege).sort((a, b) => b[1] - a[1]))
  console.log(`  ${v}\t${c}\t${Math.round(v / 700 * 100)}%`);

// 4. Subscription gate: preview vs full, college opens all departments
ok(enc.includes("termUnlocked"), "term unlock gate exists");
ok(enc.includes("معاينة مجانية"), "free preview labelled");
ok(enc.includes("renderDepartmentRefs"), "department references renderer");
ok(enc.includes("renderCollegeSearch"), "college search renderer");
ok(enc.includes("renderProgressDashboard"), "700-target dashboard");
ok(enc.includes("bulkImportTerms"), "bulk import with checks");
ok(app.includes("collegeUnlocked"), "college unlock logic in app");
ok(app.includes("renderDepartmentRefs(refs,c.name,dept,collegeUnlocked(c))"),
  "department page shows references with gate");

// 5. Responsive CSS checks at target widths (static rules)
for (const w of ["360px", "768px", "1024px"])
  ok(css.includes(w), `responsive breakpoint ${w}`);
ok(css.includes("env(safe-area-inset-bottom)"), "safe-area bottom");
ok(css.includes("env(safe-area-inset-top)"), "safe-area top (notch)");
ok(css.includes("overflow-x:hidden"), "no horizontal scroll");
ok(css.includes("clamp("), "fluid font size");
ok(css.includes("minmax(min("), "fluid grids no fixed overflow");
ok(index.includes("viewport-fit=cover"), "viewport-fit cover");

// 6. fix-6 SQL + version wiring
const sql = read("../supabase/fix-oloumak-6.sql");
ok(sql.includes("has_college_access"), "fix-6 college access function");
ok(sql.includes("content_progress"), "fix-6 progress function");
ok(read("../sw.js").includes("oloumak-v15"), "SW v15");
ok(read("../android/app/build.gradle").includes("versionCode 15"), "versionCode 15");

console.log(`restructure tests: ${n}/${n} passed, total items ${total}`);

// 7. Batch 1 (3.2): Medicine completed to 700, total 3442, counts file honest.
{
  const counts = readJson("../src/content-counts.json");
  ok(counts.total === 3442, `counts total 3442 (got ${counts.total})`);
  ok(counts.per_college["الطب والجراحة"] === 700,
    `medicine 700 (got ${counts.per_college["الطب والجراحة"]})`);
  ok(total === counts.total, "pack total matches counts file");
  ok(perCollege["الطب والجراحة"] === 700, "medicine pack count 700");
  const deptSum = Object.entries(counts.per_department)
    .filter(([k]) => k.startsWith("الطب والجراحة|"))
    .reduce((a, [, v]) => a + v, 0);
  ok(deptSum === 700, `medicine department counts sum 700 (got ${deptSum})`);
  console.log(`batch1: medicine 700/700, total ${counts.total}`);
}
