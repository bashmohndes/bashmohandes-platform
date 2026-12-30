// علومك — مدقّق حزم المناهج (يعمل في المتصفح وNode).
// يتحقق من الحقول والعلاقات والتكرار قبل اعتماد أي حزمة؛ لا ينشر شيئاً.
export const TRACKS = ["english", "specialty", "beyond"];
export const LEVELS = ["Beginner", "Elementary", "Pre-Intermediate", "Intermediate",
  "Upper-Intermediate", "Advanced", "Professional"];
export const STATUSES = ["Draft", "Under Review", "Approved", "Published", "Needs Update"];
export const BEYOND_CATEGORIES = ["Advanced Knowledge", "Practical Skills",
  "Research & Innovation", "Industry & Career", "Modern Technologies",
  "Professional Development", "International Standards", "Real-World Applications"];
export const LESSON_SECTIONS = ["english_introduction", "arabic_explanation", "vocabulary",
  "scientific_content", "language_practice", "practical_application", "discussion",
  "assessment", "homework"];
export const QUESTION_TYPES = ["mcq", "true_false", "matching", "fill_blank",
  "calculation", "reading"];
const META = ["id", "college", "department", "specialty", "track", "unit", "level",
  "language", "source", "reviewed_at", "status", "content_version"];
const blank = v => v === undefined || v === null || (typeof v === "string" && !v.trim());

function checkMeta(item, kind, errors, structure) {
  const at = `${kind}:${item?.id || "?"}`;
  for (const f of META) if (blank(item?.[f])) errors.push(`${at} missing ${f}`);
  if (item?.track && !TRACKS.includes(item.track)) errors.push(`${at} bad track ${item.track}`);
  if (item?.level && !LEVELS.includes(item.level)) errors.push(`${at} bad level ${item.level}`);
  if (item?.status && !STATUSES.includes(item.status)) errors.push(`${at} bad status ${item.status}`);
  if (item?.track === "beyond" && kind === "lesson" &&
      !BEYOND_CATEGORIES.includes(item.beyond_category))
    errors.push(`${at} bad beyond_category`);
  if (item?.reviewed_at && !/^\d{4}-\d{2}-\d{2}$/.test(item.reviewed_at))
    errors.push(`${at} reviewed_at must be YYYY-MM-DD`);
  if (structure && item?.college) {
    let college = null;
    for (const cat of structure) for (const c of cat.colleges || [])
      if (c.name === item.college) college = c;
    if (!college) errors.push(`${at} unknown college ${item.college}`);
    else if (item.department && !(college.departments || []).includes(item.department))
      errors.push(`${at} department not in college: ${item.department}`);
  }
}
function checkQuestion(q, at, errors) {
  if (!q || blank(q.id)) { errors.push(`${at} question missing id`); return; }
  if (!QUESTION_TYPES.includes(q.type)) errors.push(`${at}:${q.id} bad type ${q.type}`);
  if (blank(q.question_en) || blank(q.question_ar)) errors.push(`${at}:${q.id} missing question text`);
  if (blank(q.explanation_ar)) errors.push(`${at}:${q.id} missing explanation_ar`);
  if (q.type === "matching") {
    if (!Array.isArray(q.pairs) || q.pairs.length < 2 ||
        q.pairs.some(p => blank(p.left) || blank(p.right)))
      errors.push(`${at}:${q.id} matching needs >=2 complete pairs`);
  } else if (q.answer === undefined || q.answer === null || q.answer === "") {
    errors.push(`${at}:${q.id} missing answer`);
  }
  if ((q.type === "mcq" || q.type === "reading") &&
      (!Array.isArray(q.options) || q.options.length < 2))
    errors.push(`${at}:${q.id} needs >=2 options`);
  if ((q.type === "mcq" || q.type === "reading" || q.type === "true_false") &&
      Array.isArray(q.options) && q.options.length && !q.options.includes(q.answer))
    errors.push(`${at}:${q.id} answer not among options`);
  if (q.type === "calculation" && typeof Number(q.answer) !== "number")
    errors.push(`${at}:${q.id} calculation answer must be numeric`);
}
export function validateBundle(bundle, { structure = null } = {}) {
  const errors = [], warnings = [];
  if (!bundle || typeof bundle !== "object") return { ok: false, errors: ["bundle is not an object"], warnings, counts: {} };
  const lessons = bundle.lessons || [], projects = bundle.projects || [],
    references = bundle.references || [];
  const placement = bundle.placement || {};
  const ids = new Map();
  const reg = (id, kind) => {
    if (blank(id)) return;
    if (ids.has(id)) errors.push(`duplicate id ${id} (${ids.get(id)} and ${kind})`);
    else ids.set(id, kind);
  };
  for (const l of lessons) {
    reg(l.id, "lesson"); checkMeta(l, "lesson", errors, structure);
    if (blank(l.title_en) || blank(l.title_ar)) errors.push(`lesson:${l.id} missing title`);
    if (blank(l.objective_en) || blank(l.objective_ar)) errors.push(`lesson:${l.id} missing objective`);
    const s = l.sections || {};
    for (const sec of LESSON_SECTIONS)
      if (s[sec] === undefined || s[sec] === null || s[sec] === "")
        errors.push(`lesson:${l.id} missing section ${sec}`);
    if (!Array.isArray(s.vocabulary) || s.vocabulary.length < 3)
      errors.push(`lesson:${l.id} vocabulary needs >=3 terms`);
    else for (const v of s.vocabulary)
      for (const f of ["term_en", "term_ar", "definition_en", "explanation_ar",
                       "pronunciation", "context_en", "example_en"])
        if (blank(v[f])) errors.push(`lesson:${l.id} vocabulary ${v.term_en || "?"} missing ${f}`);
    if (!s.scientific_content || blank(s.scientific_content.en) || blank(s.scientific_content.ar))
      errors.push(`lesson:${l.id} scientific_content needs en+ar`);
    if (!Array.isArray(s.language_practice) || s.language_practice.length < 3)
      errors.push(`lesson:${l.id} language_practice needs >=3 tasks`);
    if (!Array.isArray(s.discussion) || !s.discussion.length)
      errors.push(`lesson:${l.id} discussion needs >=1 question`);
    if (!Array.isArray(s.assessment) || s.assessment.length < 3)
      errors.push(`lesson:${l.id} assessment needs >=3 questions`);
    else s.assessment.forEach(q => { reg(q.id, "question"); checkQuestion(q, `lesson:${l.id}`, errors); });
    if (!s.homework || blank(s.homework.en) || blank(s.homework.ar))
      errors.push(`lesson:${l.id} homework needs en+ar`);
    if (l.status === "Published" && blank(l.source))
      errors.push(`lesson:${l.id} published without source`);
  }
  const lessonIds = new Set(lessons.map(l => l.id));
  for (const l of lessons) for (const p of l.prerequisites || [])
    if (!lessonIds.has(p)) warnings.push(`lesson:${l.id} prerequisite ${p} not in bundle`);
  for (const p of projects) {
    reg(p.id, "project"); checkMeta(p, "project", errors, structure);
    const total = (p.rubric || []).reduce((a, r) => a + Number(r.weight || 0), 0);
    if (total !== 100) errors.push(`project:${p.id} rubric weights sum ${total} != 100`);
    if (!Array.isArray(p.instructions_en) || p.instructions_en.length < 3)
      errors.push(`project:${p.id} needs >=3 instruction steps`);
    if (blank(p.safety_ar)) errors.push(`project:${p.id} missing safety_ar`);
  }
  for (const r of references) {
    reg(r.id, "reference");
    for (const f of ["title", "author_or_org", "url", "license", "college", "status",
                     "reviewed_at", "content_version"])
      if (blank(r[f])) errors.push(`reference:${r.id || "?"} missing ${f}`);
    if (r.url && !/^https:\/\//.test(r.url)) errors.push(`reference:${r.id} url must be https`);
    for (const lid of r.linked_lesson_ids || [])
      if (!lessonIds.has(lid)) warnings.push(`reference:${r.id} linked lesson ${lid} not in bundle`);
  }
  let placementCount = 0;
  for (const axis of ["english", "specialty"]) {
    const qs = placement[axis] || [];
    placementCount += qs.length;
    for (const q of qs) {
      reg(q.id, "placement"); checkQuestion(q, `placement:${axis}`, errors);
      if (q.axis !== axis) errors.push(`placement:${q.id} axis mismatch`);
      if (blank(q.tag)) errors.push(`placement:${q.id} missing tag`);
      for (const lid of q.review_lesson_ids || [])
        if (!lessonIds.has(lid)) warnings.push(`placement:${q.id} review lesson ${lid} not in bundle`);
    }
  }
  const counts = { lessons: lessons.length, projects: projects.length,
    references: references.length, placement: placementCount,
    assessmentQuestions: lessons.reduce((a, l) => a + (l.sections?.assessment?.length || 0), 0),
    byTrack: Object.fromEntries(TRACKS.map(t => [t, lessons.filter(l => l.track === t).length])) };
  return { ok: errors.length === 0, errors, warnings, counts };
}
// استيراد: JSON (حزمة كاملة أو {lessons} أو مصفوفة دروس) أو CSV (بيانات وصفية).
export function parseCsv(text) {
  const rows = []; let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false; else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some(c => c.trim())) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell); if (row.some(c => c.trim())) rows.push(row);
  if (!rows.length) return [];
  const head = rows[0].map(h => h.trim());
  return rows.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] || "").trim()])));
}
export function validateImport(text, filename = "", opts = {}) {
  const isCsv = /\.csv$/i.test(filename) || (!/^\s*[[{]/.test(text) && text.includes(","));
  if (isCsv) {
    let items;
    try { items = parseCsv(text); } catch { return { ok: false, errors: ["CSV parse failed"], warnings: [], counts: {} }; }
    const errors = [], warnings = ["CSV يحمل البيانات الوصفية فقط؛ الأقسام التسعة الكاملة مطلوبة في JSON قبل النشر."];
    const seen = new Set();
    for (const it of items) {
      if (seen.has(it.id)) errors.push(`duplicate id ${it.id}`); seen.add(it.id);
      checkMeta(it, "csv-item", errors, opts.structure || null);
      if (blank(it.title_en) || blank(it.title_ar)) errors.push(`csv-item:${it.id || "?"} missing title`);
      if (it.status === "Published")
        errors.push(`csv-item:${it.id} cannot import as Published; use Draft/Under Review`);
    }
    return { ok: errors.length === 0, errors, warnings,
      counts: { items: items.length }, items };
  }
  let data;
  try { data = JSON.parse(text); }
  catch { return { ok: false, errors: ["JSON parse failed"], warnings: [], counts: {} }; }
  const bundle = Array.isArray(data) ? { lessons: data } : data;
  const res = validateBundle(bundle, opts);
  const published = (bundle.lessons || []).filter(l => l.status === "Published").length;
  if (published) res.warnings.push(
    `${published} درساً بحالة Published داخل الملف؛ الاستيراد يحفظها مسودة للمراجعة ولا ينشرها تلقائياً.`);
  return { ...res, bundle };
}
export function checkAnswer(q, value) {
  if (!q) return false;
  if (q.type === "matching") {
    if (!value || typeof value !== "object") return false;
    return (q.pairs || []).every(p => value[p.left] === p.right);
  }
  if (q.type === "calculation") {
    const got = Number(String(value).replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)));
    return Number.isFinite(got) &&
      Math.abs(got - Number(q.answer)) <= Math.abs(Number(q.tolerance ?? 0.01));
  }
  const norm = v => String(v ?? "").trim().toLowerCase().replace(/\s+/g, " ")
    .replace(/[.!?]+$/, "");
  const accepted = Array.isArray(q.answer) ? q.answer : [q.answer];
  return accepted.some(a => norm(a) === norm(value));
}
export function levelForPercent(pct) {
  if (pct >= 92) return "Professional";
  if (pct >= 82) return "Advanced";
  if (pct >= 70) return "Upper-Intermediate";
  if (pct >= 55) return "Intermediate";
  if (pct >= 40) return "Pre-Intermediate";
  if (pct >= 25) return "Elementary";
  return "Beginner";
}
// تحديد المستوى: محوران منفصلان — قوي علمياً ضعيف لغوياً لا يعيد العلم.
export function scorePlacement(placement, answers = {}) {
  const axes = {};
  for (const axis of ["english", "specialty"]) {
    const qs = placement?.[axis] || [];
    let correct = 0; const weakTags = {}, review = new Set();
    for (const q of qs) {
      if (checkAnswer(q, answers[q.id])) correct++;
      else {
        weakTags[q.tag] = (weakTags[q.tag] || 0) + 1;
        (q.review_lesson_ids || []).forEach(id => review.add(id));
      }
    }
    const pct = qs.length ? Math.round(correct / qs.length * 100) : 0;
    axes[axis] = { total: qs.length, correct, pct, level: levelForPercent(pct),
      weakTags: Object.entries(weakTags).sort((a, b) => b[1] - a[1]).map(([tag, n]) => ({ tag, n })),
      reviewLessonIds: [...review] };
  }
  return axes;
}
