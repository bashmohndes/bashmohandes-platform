// علومك 3.3 — منظومة تعليمية متكاملة (مراحل 1-3)
// داخل كل كلية: مساري، تحديد المستوى، الوحدات والدروس، مسار الإنجليزية،
// Beyond University، المراجع، المصطلحات، المشروعات، الامتحانات، التقدم.
// الكليات بلا منهج منشور بعد تظهر «المنهج قيد البناء» بصدق، ومحتواها
// الحالي يبقى متاحاً كما هو. التقدم وتحديد المستوى محفوظان محلياً لكل
// حساب على هذا الجهاز (الخادم يحفظ الاشتراكات ودروس الكورسات وامتحانات
// المستويات الحالية؛ مزامنة تقدم المناهج للخادم مرحلة لاحقة).
import { validateBundle, validateImport, scorePlacement, checkAnswer, LEVELS }
  from "./curriculum/validator.js";

const $ = s => document.querySelector(s);
let ctx = { go: () => {}, toast: () => {}, userData: (k, d) => d,
  saveUserData: () => {}, isAdmin: () => false,
  isUnlockedCollege: () => false, goPayment: () => {},
  openDepartment: () => {}, structure: () => [] };
export function initCurriculum(c) { ctx = { ...ctx, ...c }; }
const esc = s => String(s ?? "").replace(/[&<>"']/g,
  c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const TRACK_AR = { english: "مسار الإنجليزية", specialty: "محتوى التخصص",
  beyond: "Beyond University — ما وراء الجامعة" };
let cache = null;
async function loadBundle() {
  if (cache) return cache;
  const get = async f => { const r = await fetch(f); if (!r.ok) throw new Error("LOAD"); return r.json(); };
  const [index, framework] = await Promise.all([
    get("src/curriculum/index.json"), get("src/curriculum/framework.json")]);
  const programs = {};
  for (const p of index.programs) {
    const [core, beyond, pp] = await Promise.all([
      get(p.files.lessons_core), get(p.files.lessons_beyond),
      get(p.files.projects_placement)]);
    const bundle = { program: p, lessons: [...(core.lessons || []), ...(beyond.lessons || [])],
      projects: pp.projects || [], placement: pp.placement || {},
      references: pp.references || [] };
    bundle.validation = validateBundle(bundle, { structure: ctx.structure() });
    programs[p.college] = bundle;
  }
  cache = { index, framework, programs };
  return cache;
}
export async function curriculumCounts() {
  const { programs } = await loadBundle();
  const b = Object.values(programs)[0];
  return b ? b.validation.counts : { lessons: 0, projects: 0, references: 0, placement: 0 };
}
const completed = () => new Set(ctx.userData("curriculum-completed", []));
const assessments = () => ctx.userData("curriculum-assessments", {});
const placementResult = () => ctx.userData("curriculum-placement", null);
function weakTags(bundle) {
  const tags = {};
  const pr = placementResult();
  if (pr) for (const axis of ["english", "specialty"])
    for (const w of pr.axes?.[axis]?.weakTags || []) tags[w.tag] = (tags[w.tag] || 0) + w.n;
  const res = assessments();
  for (const l of bundle.lessons) {
    const r = res[l.id];
    if (r && r.pct < 70) for (const q of l.sections.assessment)
      if (r.wrong?.includes(q.id)) tags[q.tag] = (tags[q.tag] || 0) + 1;
  }
  return Object.entries(tags).sort((a, b) => b[1] - a[1]).map(([tag, n]) => ({ tag, n }));
}
function recommended(bundle) {
  const done = completed(), pr = placementResult(), out = [], seen = new Set();
  const push = id => { const l = bundle.lessons.find(x => x.id === id);
    if (l && !done.has(id) && !seen.has(id)) { seen.add(id); out.push(l); } };
  if (pr) for (const axis of ["english", "specialty"])
    (pr.axes?.[axis]?.reviewLessonIds || []).forEach(push);
  const order = Object.fromEntries(LEVELS.map((l, i) => [l, i]));
  [...bundle.lessons].sort((a, b) => order[a.level] - order[b.level])
    .forEach(l => push(l.id));
  return out.slice(0, 4);
}
function questionInput(q, name) {
  if (q.type === "matching") {
    const rights = [...new Set((q.pairs || []).map(p => p.right))];
    return (q.pairs || []).map((p, i) => `
      <label class="curr-match"><span lang="en" dir="ltr">${esc(p.left)}</span>
      <select name="${name}__${i}" aria-label="مطابقة ${esc(p.left)}">
        <option value="">اختر…</option>
        ${rights.map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join("")}
      </select></label>`).join("");
  }
  if (Array.isArray(q.options) && q.options.length)
    return q.options.map(o => `
      <label class="curr-opt"><input type="radio" name="${name}" value="${esc(o)}">
      <span lang="en" dir="ltr">${esc(o)}</span></label>`).join("");
  return `<input name="${name}" type="text" autocomplete="off" dir="ltr"
    placeholder="${q.type === "calculation" ? "اكتب الرقم" : "اكتب إجابتك بالإنجليزية"}"
    aria-label="إجابتك">`;
}
function readAnswer(form, q, name) {
  if (q.type === "matching") {
    const v = {};
    (q.pairs || []).forEach((p, i) => { v[p.left] = form.elements[`${name}__${i}`]?.value || ""; });
    return v;
  }
  const el = form.elements[name];
  if (!el) return "";
  return el.value ?? "";
}
function questionBlock(q, name, i) {
  return `<fieldset class="curr-q"><legend>${i + 1}. <span lang="en" dir="ltr">${esc(q.question_en)}</span></legend>
    <p class="muted">${esc(q.question_ar)}</p>${questionInput(q, name)}
    <p class="curr-explain" hidden></p></fieldset>`;
}

export async function renderCollegeCurriculum(box, college) {
  box.innerHTML = `<div class="card glass"><p class="muted">جارٍ تحميل المنهج…</p></div>`;
  let data;
  try { data = await loadBundle(); }
  catch { box.innerHTML = `<div class="card glass"><p class="notice">تعذّر تحميل المنهج الآن. محتوى الكلية الحالي متاح أسفل الصفحة كما هو.</p></div>`; return; }
  const bundle = data.programs[college.name];
  if (!bundle) {
    box.innerHTML = `<div class="card glass curr-card">
      <h3>🎓 المنهج المتكامل — ${esc(data.index.default_program_status_ar)}</h3>
      <p class="muted">منهج «${esc(college.name)}» بمساراته الثلاثة (الإنجليزية من خلال التخصص،
      محتوى التخصص، وBeyond University) قيد البناء والمراجعة، ولن تظهر عناوين دروس
      قبل وجود محتوى حقيقي قابل للدراسة. مراجع الكلية ومصطلحاتها الحالية متاحة
      أسفل هذه الصفحة كما هي.</p>
      <p class="chip-row">${data.framework.tracks.map(t =>
        `<span class="chip">${esc(t.title_ar)}</span>`).join("")}</p></div>`;
    return;
  }
  const unlocked = ctx.isAdmin() || ctx.isUnlockedCollege(college.name);
  const c = bundle.validation.counts;
  box.innerHTML = `<div class="card glass curr-card">
    <span class="badge">منهج نموذجي منشور</span>
    <h3>🎓 ${esc(bundle.program.title_ar)}</h3>
    <p lang="en" dir="ltr" class="muted">${esc(bundle.program.title_en)} — Learn English. Master Your Specialty. Go Beyond University.</p>
    <p class="muted">${c.lessons} درساً متكاملاً (${c.byTrack.english} إنجليزية · ${c.byTrack.specialty} تخصص · ${c.byTrack.beyond} ما وراء الجامعة)
    · ${c.projects} مشروعان عمليان · ${c.references} مراجع مرتبطة · اختبار تحديد مستوى ${c.placement} سؤالاً.
    ${unlocked ? "كل الدروس مفتوحة لك باشتراك كليتك." : "المعاينة وتحديد المستوى مجاناً، والدروس الكاملة باشتراك الكلية."}</p>
    <nav class="curr-nav" aria-label="أقسام المنهج"></nav>
    <div class="curr-body" aria-live="polite"></div></div>`;
  const nav = box.querySelector(".curr-nav"), body = box.querySelector(".curr-body");
  const sections = [
    ["path", "مساري التعليمي"], ["placement", "اختبار تحديد المستوى"],
    ["lessons", "الوحدات والدروس"], ["english", "مسار الإنجليزية"],
    ["beyond", "Beyond University"], ["references", "المراجع"],
    ["terms", "المصطلحات"], ["projects", "التطبيقات والمشروعات"],
    ["exams", "الامتحانات"], ["progress", "التقدم والنتائج"]];
  const show = id => {
    nav.querySelectorAll("button").forEach(b =>
      b.setAttribute("aria-selected", b.dataset.sec === id ? "true" : "false"));
    ({ path: renderPath, placement: renderPlacement, lessons: () => renderLessons(),
       english: () => renderLessons("english"), beyond: () => renderLessons("beyond"),
       references: renderReferences, terms: renderTerms, projects: renderProjects,
       exams: renderExams, progress: renderProgress }[id] || renderPath)();
    body.scrollIntoView({ block: "nearest" });
  };
  sections.forEach(([id, label]) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label; b.dataset.sec = id;
    b.setAttribute("aria-selected", "false"); b.onclick = () => show(id);
    nav.append(b);
  });
  const lessonBtn = l => {
    const done = completed().has(l.id), res = assessments()[l.id];
    return `<button type="button" class="college-card glass curr-lesson" data-lesson="${esc(l.id)}">
      <span><b lang="en" dir="ltr">${esc(l.title_en)}</b>
      <span class="muted">${esc(l.title_ar)} · ${esc(TRACK_AR[l.track])} · ${esc(l.level)} · ${l.duration_min} دقيقة
      ${done ? " · ✅ مكتمل" : ""}${res ? ` · تقييمك ${res.pct}%` : ""}${unlocked ? "" : " · 🔒 معاينة"}</span></span>
      <span class="muted">‹</span></button>`;
  };
  const bindLessons = root => root.querySelectorAll("[data-lesson]").forEach(b =>
    b.onclick = () => renderLesson(bundle.lessons.find(l => l.id === b.dataset.lesson)));
  function renderPath() {
    const pr = placementResult(), done = completed();
    const pct = bundle.lessons.length ? Math.round(
      bundle.lessons.filter(l => done.has(l.id)).length / bundle.lessons.length * 100) : 0;
    body.innerHTML = `
      ${pr ? `<div class="notice ok">مستواك الحالي — الإنجليزية: <b lang="en">${esc(pr.axes.english.level)}</b>
        (${pr.axes.english.pct}%) · التخصص: <b lang="en">${esc(pr.axes.specialty.level)}</b>
        (${pr.axes.specialty.pct}%). المحوران منفصلان: قوتك العلمية لا تُعاد بسبب اللغة، والعكس.</div>`
      : `<div class="notice">ابدأ باختبار تحديد المستوى لتعرف نقطة بدايتك في الإنجليزية وفي التخصص كلاً على حدة.</div>
         <button type="button" class="btn grad" data-go-sec="placement">ابدأ اختبار تحديد المستوى</button>`}
      <h4>تقدمك في المنهج: ${pct}%</h4>
      <div class="progress"><i style="width:${pct}%"></i></div>
      <h4>المستويات السبعة</h4>
      <div class="curr-levels">${data.framework.levels.map(lv => `
        <div class="curr-level glass"><b lang="en" dir="ltr">${esc(lv.id)}</b>
        <span class="muted">${esc(lv.title_ar)} · ${esc(lv.cefr_hint)}</span>
        <span>${lv.goals_ar.map(esc).join("؛ ")}</span>
        <span class="muted small">${esc(lv.mastery_gate_ar)}</span></div>`).join("")}</div>
      <h4>المحاور الثلاثة</h4>
      ${data.framework.tracks.map(t => `<p><b>${esc(t.title_ar)}</b> — ${esc(t.description_ar)}</p>`).join("")}
      <h4>دروس مقترحة لك الآن</h4>
      ${recommended(bundle).map(lessonBtn).join("") || `<p class="muted">أكملت الدروس المقترحة كلها 🎉</p>`}`;
    body.querySelector("[data-go-sec]")?.addEventListener("click", () => show("placement"));
    bindLessons(body);
  }
  function renderPlacement() {
    const pr = placementResult();
    const axes = [["english", "المحور الأول: اللغة الإنجليزية"],
                  ["specialty", "المحور الثاني: معرفة التخصص"]];
    body.innerHTML = `
      <p class="muted">اختبار حقيقي من ${c.placement} سؤالاً يحدد مستوى بدايتك في كل محور على حدة،
      ويحلل نقاط ضعفك ويقترح دروس مراجعة. نتيجتك تُحفظ على جهازك لحسابك.</p>
      ${pr ? `<div class="notice ok">آخر نتيجة: إنجليزية ${esc(pr.axes.english.level)} (${pr.axes.english.pct}%)
        · تخصص ${esc(pr.axes.specialty.level)} (${pr.axes.specialty.pct}%)
        · ${new Date(pr.at).toLocaleDateString("ar-SD")}. يمكنك إعادة الاختبار.</div>` : ""}
      <form class="curr-form">${axes.map(([axis, title]) => `
        <h4>${title}</h4>
        ${(bundle.placement[axis] || []).map((q, i) => questionBlock(q, `pl_${q.id}`, i)).join("")}`).join("")}
        <button type="submit" class="btn grad">احسب مستواي</button>
        <div class="curr-result" aria-live="polite"></div></form>`;
    body.querySelector("form").onsubmit = e => {
      e.preventDefault();
      const form = e.target, answers = {};
      for (const axis of ["english", "specialty"])
        for (const q of bundle.placement[axis] || [])
          answers[q.id] = readAnswer(form, q, `pl_${q.id}`);
      const result = { axes: scorePlacement(bundle.placement, answers), at: Date.now() };
      ctx.saveUserData("curriculum-placement", result);
      const weak = weakTags(bundle);
      form.querySelector(".curr-result").innerHTML = `
        <div class="notice ok">الإنجليزية: <b lang="en">${esc(result.axes.english.level)}</b>
        (${result.axes.english.correct}/${result.axes.english.total}) ·
        التخصص: <b lang="en">${esc(result.axes.specialty.level)}</b>
        (${result.axes.specialty.correct}/${result.axes.specialty.total})</div>
        ${weak.length ? `<p><b>نقاط تحتاج مراجعة:</b> ${weak.map(w =>
          `<span class="chip" lang="en" dir="ltr">${esc(w.tag)}</span>`).join(" ")}</p>` : ""}
        <h4>دروس مراجعة مقترحة</h4>${recommended(bundle).map(lessonBtn).join("")}`;
      bindLessons(form);
      ctx.toast("حُفظت نتيجة تحديد المستوى ✅");
    };
  }
  function renderLessons(track = null) {
    const list = bundle.lessons.filter(l => !track || l.track === track);
    const units = [...new Set(list.map(l => l.unit))];
    body.innerHTML = (track === "beyond" ? `
      <p class="muted">مسار ما وراء الجامعة: ${data.framework.beyond_categories.map(esc).join(" · ")} —
      محتوى عملي ومهني وبحثي يتجاوز المحاضرات، خاص بهذا التخصص.</p>` : "")
      + units.map(u => `<h4>${esc(u)}</h4>` +
        list.filter(l => l.unit === u).map(lessonBtn).join("")).join("");
    bindLessons(body);
  }
  function renderLesson(l) {
    if (!l) return;
    const s = l.sections, done = completed().has(l.id);
    const head = `<button type="button" class="back" data-back>→ رجوع للدروس</button>
      <h4 lang="en" dir="ltr">${esc(l.title_en)}</h4>
      <p class="muted">${esc(l.title_ar)} · ${esc(TRACK_AR[l.track])} · ${esc(l.level)} · ${l.duration_min} دقيقة
      ${l.beyond_category ? ` · <span lang="en">${esc(l.beyond_category)}</span>` : ""}</p>
      <p><b>هدف الدرس:</b> ${esc(l.objective_ar)}</p>
      <p lang="en" dir="ltr" class="muted">${esc(l.objective_en)}</p>`;
    if (!unlocked) {
      body.innerHTML = head + `
        <div class="notice">معاينة مجانية — الدرس الكامل بأقسامه التسعة يفتح باشتراك «${esc(college.name)}».</div>
        <h5>1) English Introduction</h5><p lang="en" dir="ltr">${esc(s.english_introduction)}</p>
        <h5>مصطلحات الدرس</h5><p class="chip-row">${s.vocabulary.map(v =>
          `<span class="chip" lang="en" dir="ltr">${esc(v.term_en)} — ${esc(v.term_ar)}</span>`).join("")}</p>
        <button type="button" class="btn grad" data-pay>فعّل اشتراك كليتك لفتح الدرس</button>`;
      body.querySelector("[data-back]").onclick = () => renderLessons(l.track);
      body.querySelector("[data-pay]").onclick = () => ctx.goPayment();
      return;
    }
    const sec = (n, en, ar, inner, open = false) => `
      <details class="curr-sec glass" ${open ? "open" : ""}>
      <summary>${n}) ${esc(ar)} — <span lang="en" dir="ltr">${esc(en)}</span></summary>${inner}</details>`;
    body.innerHTML = head +
      sec(1, "English Introduction", "مقدمة إنجليزية",
        `<p lang="en" dir="ltr">${esc(s.english_introduction)}</p>`, true) +
      sec(2, "Arabic Scientific Explanation", "شرح عربي علمي",
        `<p>${esc(s.arabic_explanation)}</p>`, true) +
      sec(3, "Technical Vocabulary", "مصطلحات الدرس", s.vocabulary.map(v => `
        <div class="curr-vocab"><b lang="en" dir="ltr">${esc(v.term_en)}</b>
        <span class="muted" lang="en" dir="ltr">${esc(v.pronunciation)}</span> — ${esc(v.term_ar)}
        <p lang="en" dir="ltr">${esc(v.definition_en)}</p><p>${esc(v.explanation_ar)}</p>
        <p class="muted" lang="en" dir="ltr">${esc(v.context_en)}</p>
        <p lang="en" dir="ltr">“${esc(v.example_en)}”</p>
        ${(v.related || []).length ? `<p class="muted">مرتبط: <span lang="en" dir="ltr">${v.related.map(esc).join(" · ")}</span></p>` : ""}
        ${v.term_ref ? `<button type="button" class="btn small secondary" data-term-dept="${esc(l.department)}">افتح مصطلح «${esc(v.term_ref)}» في مراجع القسم</button>` : ""}
        </div>`).join("")) +
      sec(4, "Scientific Content", "المحتوى العلمي", `
        <p lang="en" dir="ltr">${esc(s.scientific_content.en)}</p>
        <p>${esc(s.scientific_content.ar)}</p>
        ${(s.scientific_content.equations || []).map(eq => `
          <div class="curr-eq"><b lang="en" dir="ltr">${esc(eq.formula)}</b>
          <p>${esc(eq.meaning_ar)}</p><p class="muted">${esc(eq.example)}</p></div>`).join("")}`) +
      sec(5, "English Language Practice", "تدريب لغوي", s.language_practice.map((t, i) => `
        <div class="curr-task"><span class="chip" lang="en" dir="ltr">${esc(t.skill)}</span>
        <p lang="en" dir="ltr">${esc(t.prompt_en)}</p><p class="muted">${esc(t.prompt_ar)}</p>
        <button type="button" class="btn small ghost" data-reveal="${i}">إظهار الإجابة النموذجية</button>
        <div hidden id="practice-${i}"><p lang="en" dir="ltr">${esc(t.answer_en)}</p>
        <p class="muted">${esc(t.explanation_ar)}</p></div></div>`).join("")) +
      sec(6, "Practical Application", "تطبيق عملي", `
        <p lang="en" dir="ltr">${esc(s.practical_application.en)}</p>
        <p>${esc(s.practical_application.ar)}</p>
        <ol>${(s.practical_application.steps || []).map(st =>
          `<li lang="en" dir="ltr">${esc(st)}</li>`).join("")}</ol>`) +
      sec(7, "Academic Discussion", "مناقشة أكاديمية", s.discussion.map(d => `
        <div class="curr-task"><p lang="en" dir="ltr">${esc(d.question_en)}</p>
        <p class="muted">${esc(d.question_ar)}</p>
        <p class="muted small">تلميح: ${esc(d.hint_ar)}</p></div>`).join("")) +
      sec(8, "Lesson Assessment", "تقييم الدرس", `
        <p class="muted">تقييم تدريبي بتصحيح فوري يقيس اللغة والفهم العلمي معاً.
        الامتحانات الرسمية بمفاتيح على الخادم تأتي في مرحلة لاحقة.</p>
        <form class="curr-form">${s.assessment.map((q, i) =>
          questionBlock(q, `as_${q.id}`, i)).join("")}
        <button type="submit" class="btn grad">صحّح تقييمي</button>
        <div class="curr-result" aria-live="polite"></div></form>`) +
      sec(9, "Homework", "واجب", `
        <p lang="en" dir="ltr">${esc(s.homework.en)}</p><p>${esc(s.homework.ar)}</p>
        <p><b>المطلوب تسليمه:</b> ${esc(s.homework.deliverable_ar)}</p>`) +
      `<button type="button" class="btn ${done ? "secondary" : "grad"}" data-complete>
        ${done ? "أكملت هذا الدرس ✅" : "أكملت هذا الدرس"}</button>
       <p class="muted small">المصدر: ${esc(l.source)} · مراجعة ${esc(l.reviewed_at)} · إصدار المحتوى ${esc(l.content_version)}</p>`;
    body.querySelector("[data-back]").onclick = () => renderLessons(l.track);
    body.querySelectorAll("[data-term-dept]").forEach(b =>
      b.onclick = () => ctx.openDepartment(college.name, b.dataset.termDept));
    body.querySelectorAll("[data-reveal]").forEach(b => b.onclick = () => {
      const el = body.querySelector("#practice-" + b.dataset.reveal);
      el.hidden = !el.hidden; });
    body.querySelector("[data-complete]").onclick = e => {
      const set = completed(); set.add(l.id);
      ctx.saveUserData("curriculum-completed", [...set]);
      e.target.textContent = "أكملت هذا الدرس ✅";
      ctx.toast("أحسنت ✅ سُجّل إكمال الدرس");
    };
    body.querySelector("form").onsubmit = e => {
      e.preventDefault();
      const form = e.target; let correct = 0; const wrong = [];
      s.assessment.forEach((q, i) => {
        const ok = checkAnswer(q, readAnswer(form, q, `as_${q.id}`));
        if (ok) correct++; else wrong.push(q.id);
        const ex = form.querySelectorAll(".curr-explain")[i];
        ex.hidden = false;
        ex.innerHTML = (ok ? "✅ إجابة صحيحة. " : "❌ راجع: ") + esc(q.explanation_ar);
      });
      const pct = Math.round(correct / s.assessment.length * 100);
      const all = assessments();
      all[l.id] = { pct, correct, total: s.assessment.length, wrong, at: Date.now() };
      ctx.saveUserData("curriculum-assessments", all);
      form.querySelector(".curr-result").innerHTML =
        `<div class="notice ${pct >= 70 ? "ok" : ""}">نتيجتك ${correct}/${s.assessment.length} (${pct}%)
        ${pct >= 70 ? "— أتقنت أساسيات الدرس ✅" : "— راجع الشرح أعلاه ثم أعد المحاولة."}</div>`;
    };
    body.scrollIntoView({ block: "start" });
  }
  function renderReferences() {
    body.innerHTML = `<p class="muted">مراجع مرتبطة بالدروس من مصادر مفتوحة ومؤسسية؛
      شروحات علومك أصلية، والروابط للإحالة والتوسع مع ترخيص كل مصدر.</p>` +
      bundle.references.map(r => `<div class="curr-ref glass">
        <b lang="en" dir="ltr">${esc(r.title)}</b>
        <p class="muted">${esc(r.author_or_org)}${r.publisher ? " · " + esc(r.publisher) : ""}${r.year ? " · " + r.year : ""}</p>
        <p class="muted small">الترخيص: ${esc(r.license)}${r.license_note_ar ? " — " + esc(r.license_note_ar) : ""}</p>
        <p class="muted small">مرتبط بدروس: ${(r.linked_lesson_ids || []).map(id =>
          esc(bundle.lessons.find(l => l.id === id)?.title_ar || id)).join("، ") || "—"}</p>
        <a class="btn small secondary" href="${esc(r.url)}" target="_blank" rel="noopener">فتح المصدر</a></div>`).join("");
  }
  function renderTerms() {
    const depts = [...new Set(bundle.lessons.map(l => l.department))];
    body.innerHTML = `<p class="muted">مصطلحات الكلية الحالية في مراجع أقسامها، مرتبطة بدروس المنهج.
      المعاينة مجانية والشرح الكامل باشتراك الكلية.</p>` +
      depts.map(d => `<button type="button" class="college-card glass" data-dept="${esc(d)}">
        <span><b>${esc(d)}</b><span class="muted">مصطلحات ومراجع القسم</span></span><span class="muted">‹</span></button>`).join("");
    body.querySelectorAll("[data-dept]").forEach(b =>
      b.onclick = () => ctx.openDepartment(college.name, b.dataset.dept));
  }
  function renderProjects() {
    const saved = ctx.userData("curriculum-projects", {});
    body.innerHTML = `<p class="muted">مشروعات عملية تعليمية بمعايير تقييم معلنة؛
      ليست تدريباً مهنياً معتمداً ولا تُنفَّذ على جهاز موصول بمريض.</p>` +
      bundle.projects.map(p => `<div class="curr-ref glass">
        <b lang="en" dir="ltr">${esc(p.title_en)}</b><p>${esc(p.title_ar)} · ${esc(p.level)}</p>
        <p>${esc(p.objective_ar)}</p>
        ${unlocked ? `<ol>${p.instructions_en.map(s => `<li lang="en" dir="ltr">${esc(s)}</li>`).join("")}</ol>
        <p class="muted">${esc(p.help_ar)}</p>
        <p><b>التسليم:</b> ${p.deliverables.map(esc).join("؛ ")}</p>
        <div class="curr-rubric">${p.rubric.map(r => `<p><b>${r.weight}%</b> — ${esc(r.criterion_ar)}
          <span class="muted" lang="en" dir="ltr">${esc(r.criterion_en)}</span><br>
          <span class="muted small">${esc(r.descriptor_ar)}</span></p>`).join("")}</div>
        <p class="warn-box">${esc(p.safety_ar)}</p>
        <label>مسودة مشروعك (تُحفظ على جهازك لحسابك)
          <textarea rows="4" data-project-draft="${esc(p.id)}"
            placeholder="Write your project draft in English…">${esc(saved[p.id]?.draft || "")}</textarea></label>
        <button type="button" class="btn small grad" data-project-save="${esc(p.id)}">حفظ المسودة</button>
        ${saved[p.id]?.at ? `<span class="muted small">آخر حفظ ${new Date(saved[p.id].at).toLocaleDateString("ar-SD")}</span>` : ""}`
        : `<div class="notice">تفاصيل المشروع ومعاييره تفتح باشتراك الكلية.</div>
           <button type="button" class="btn grad" data-pay>فعّل اشتراك كليتك</button>`}
        </div>`).join("");
    body.querySelectorAll("[data-pay]").forEach(b => b.onclick = () => ctx.goPayment());
    body.querySelectorAll("[data-project-save]").forEach(b => b.onclick = () => {
      const all = ctx.userData("curriculum-projects", {});
      all[b.dataset.projectSave] = {
        draft: body.querySelector(`[data-project-draft="${b.dataset.projectSave}"]`).value,
        at: Date.now() };
      ctx.saveUserData("curriculum-projects", all);
      ctx.toast("حُفظت مسودة المشروع ✅");
    });
  }
  function renderExams() {
    const res = assessments(), pr = placementResult();
    body.innerHTML = `
      <p class="muted">تقييمات الدروس تدريبية بتصحيح فوري داخل التطبيق. الامتحانات الرسمية
      بمفاتيح محفوظة على الخادم فقط مرحلة لاحقة (6)، ولا ندّعي أن مفاتيح التدريب سرية.</p>
      <button type="button" class="college-card glass" data-go-sec="placement">
        <span><b>اختبار تحديد المستوى</b><span class="muted">${pr
          ? `آخر نتيجة: إنجليزية ${pr.axes.english.pct}% · تخصص ${pr.axes.specialty.pct}%`
          : "لم تنجزه بعد"}</span></span><span class="muted">‹</span></button>
      <h4>تقييمات الدروس</h4>
      ${bundle.lessons.map(l => `<button type="button" class="college-card glass" data-lesson="${esc(l.id)}">
        <span><b>${esc(l.title_ar)}</b><span class="muted">${l.sections.assessment.length} أسئلة
        ${res[l.id] ? `· نتيجتك ${res[l.id].pct}%` : "· لم تُنجز بعد"}</span></span>
        <span class="muted">‹</span></button>`).join("")}`;
    body.querySelector("[data-go-sec]").onclick = () => show("placement");
    bindLessons(body);
  }
  function renderProgress() {
    const done = completed(), res = assessments(), pr = placementResult();
    const doneCount = bundle.lessons.filter(l => done.has(l.id)).length;
    const pct = Math.round(doneCount / bundle.lessons.length * 100);
    const weak = weakTags(bundle);
    body.innerHTML = `
      <div class="dash-grid">
        <div class="dash-card glass"><b>${doneCount}/${bundle.lessons.length}</b><span>دروس مكتملة</span></div>
        <div class="dash-card glass"><b>${pct}%</b><span>تقدم المنهج</span></div>
        <div class="dash-card glass"><b>${Object.keys(res).length}</b><span>تقييمات منجزة</span></div>
        <div class="dash-card glass"><b>${pr ? esc(pr.axes.english.level) : "—"}</b><span>مستوى الإنجليزية</span></div>
      </div>
      <div class="progress"><i style="width:${pct}%"></i></div>
      ${pr ? `<p>مستوى التخصص: <b lang="en">${esc(pr.axes.specialty.level)}</b> (${pr.axes.specialty.pct}%)</p>`
           : `<p class="muted">لا نتيجة تحديد مستوى بعد.</p>`}
      <h4>نقاط ضعف مقترح مراجعتها</h4>
      ${weak.length ? `<p class="chip-row">${weak.map(w =>
        `<span class="chip" lang="en" dir="ltr">${esc(w.tag)} ×${w.n}</span>`).join("")}</p>`
        : `<p class="muted">لا نقاط ضعف مسجلة من بياناتك الفعلية حتى الآن.</p>`}
      <h4>التالي المقترح</h4>${recommended(bundle).map(lessonBtn).join("")}
      <p class="muted small">تقدم المنهج وتحديد المستوى محفوظان محلياً لحسابك على هذا الجهاز؛
      اشتراكك ودروس الكورسات وامتحانات المستويات محفوظة على الخادم.</p>`;
    bindLessons(body);
  }
  show("path");
}

// لوحة المدير: استيراد حزم المناهج JSON/CSV للمعاينة والتحقق فقط —
// القبول يحفظ مسودة محلية للمراجعة ولا ينشر أي محتوى تلقائياً.
export async function renderCurriculumAdmin(box) {
  let summary = "";
  try {
    const { programs } = await loadBundle();
    summary = Object.values(programs).map(b => {
      const v = b.validation;
      return `<p><b>${esc(b.program.college)}</b>: ${v.counts.lessons} درساً ·
        ${v.counts.projects} مشروعاً · ${v.counts.references} مرجعاً ·
        تحديد مستوى ${v.counts.placement} سؤالاً ·
        تدقيق الحزمة: ${v.ok ? "✅ سليمة" : "❌ " + v.errors.length + " خطأ"}</p>`;
    }).join("");
  } catch { summary = `<p class="notice">تعذّر تحميل حزمة المنهج الحالية للفحص.</p>`; }
  const draft = ctx.userData("curriculum-import-draft", null);
  box.innerHTML = `<div class="card glass">
    <h3>🎓 مناهج علومك المتكاملة</h3>${summary}
    <p class="muted">استيراد حزمة منهج جديدة (JSON كاملة بالأقسام التسعة، أو CSV بالبيانات
    الوصفية) للتحقق من سلامتها وعلاقاتها وعدم تكرارها. القبول يحفظها مسودة
    للمراجعة على هذا الجهاز فقط، ولا يُنشر أي محتوى طبي أو هندسي أو قانوني تلقائياً.</p>
    ${draft ? `<p class="notice">مسودة مستوردة محفوظة: ${esc(draft.filename)} ·
      ${esc(JSON.stringify(draft.counts))} · ${new Date(draft.at).toLocaleDateString("ar-SD")}</p>` : ""}
    <label>ملف الحزمة<input type="file" id="currImportFile" accept=".json,.csv,application/json,text/csv"></label>
    <div id="currImportResult" aria-live="polite"></div></div>`;
  const input = box.querySelector("#currImportFile");
  input.onchange = async () => {
    const file = input.files?.[0]; if (!file) return;
    const out = box.querySelector("#currImportResult");
    out.innerHTML = `<p class="muted">جارٍ التحقق…</p>`;
    const text = await file.text();
    const res = validateImport(text, file.name, { structure: ctx.structure() });
    out.innerHTML = `
      <p class="${res.ok ? "ok" : "error"}">${res.ok
        ? "✅ الحزمة سليمة: " + esc(JSON.stringify(res.counts))
        : "❌ رُفضت الحزمة: " + res.errors.length + " خطأ"}</p>
      ${res.errors.slice(0, 20).map(e => `<p class="error small" lang="en" dir="ltr">${esc(e)}</p>`).join("")}
      ${res.warnings.map(w => `<p class="muted small">${esc(w)}</p>`).join("")}
      ${res.ok ? `<button type="button" class="btn grad" id="currImportAccept">قبول كمسودة للمراجعة</button>
        <button type="button" class="btn ghost" id="currImportReject">رفض</button>` : ""}`;
    out.querySelector("#currImportAccept")?.addEventListener("click", () => {
      ctx.saveUserData("curriculum-import-draft",
        { filename: file.name, counts: res.counts, at: Date.now(),
          status: "Draft", note: "بانتظار مراجعة واعتماد المالك قبل أي نشر" });
      ctx.toast("حُفظت الحزمة مسودة للمراجعة ✅ لم يُنشر شيء");
      renderCurriculumAdmin(box);
    });
    out.querySelector("#currImportReject")?.addEventListener("click", () => {
      out.innerHTML = `<p class="muted">رُفضت الحزمة ولم تُحفظ.</p>`; input.value = "";
    });
  };
}
