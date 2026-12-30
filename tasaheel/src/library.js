// علومك 3.4 — المكتبة الأكاديمية المركزية: لوحة متابعة حقيقية + بحث
// يحترم اشتراك الكلية. المفاتيح والامتحانات الرسمية على الخادم فقط
// (fix-oloumak-9.sql) ولا تصل جهاز الطالب.
import { validateRegistry, libraryTotals, searchLibrary, validateExamBank }
  from "./library/validator.js";
const esc = s => String(s ?? "").replace(/[&<>"]/g,
  c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let cache = null;
async function loadLibrary() {
  if (cache) return cache;
  const get = async f => { const r = await fetch(f); if (!r.ok) throw new Error("LOAD"); return r.json(); };
  const [classification, registry] = await Promise.all([
    get("src/library/classification.json"), get("src/library/registry.json")]);
  let exams = [];
  try { const e = await get("src/library/exams-biomedical.json");
    exams = e.questions || e; } catch { exams = []; }
  cache = { classification, registry, exams,
    validation: validateRegistry(registry, classification),
    totals: libraryTotals(registry, classification),
    examValidation: validateExamBank(exams) };
  return cache;
}
export async function renderLibraryAdmin(box) {
  box.innerHTML = "<p class='notice'>جارٍ تحميل سجل المكتبة…</p>";
  let L;
  try { L = await loadLibrary(); }
  catch { box.innerHTML = "<p class='notice error'>تعذر تحميل سجل المكتبة الآن.</p>"; return; }
  const t = L.totals;
  const rows = t.perCollege.map(c =>
    `<tr><td>${esc(c.college)}</td><td>${c.target}</td><td>${c.downloaded}</td>` +
    `<td>${c.verified}</td><td>${c.licenseApproved}</td><td>${c.published}</td>` +
    `<td>${c.remaining}</td><td>${c.originalItems}</td></tr>`).join("");
  box.innerHTML =
    `<section class="card glass"><h3>📚 المكتبة الأكاديمية المركزية</h3>` +
    `<p class="muted">أرقام حقيقية فقط: الملفات المحملة المرخصة تُحسب نحو هدف ` +
    `650 لكل كلية، وعناصر المحتوى الأصلية تُعرض منفصلة ولا تُضخّم العدد.</p>` +
    `<p>الكليات الفعلية: <b>${t.colleges}</b> (الهدف عند اكتمال 69 كلية: 44,850 ملفاً) · ` +
    `الهدف الحالي: <b>${t.targetTotal.toLocaleString("en-US")}</b> · ` +
    `محمّل فعلياً: <b>${t.downloaded}</b> · موثّق: <b>${t.verified}</b> · ` +
    `معتمد الترخيص: <b>${t.licenseApproved}</b> · منشور: <b>${t.published}</b> · ` +
    `المتبقي: <b>${t.remaining.toLocaleString("en-US")}</b></p>` +
    `<p>عناصر محتوى أصلية: <b>${t.originalItems.toLocaleString("en-US")}</b> · ` +
    `أسئلة امتحانات جاهزة (بلا مفاتيح في التطبيق): <b>${L.examValidation.count}</b> · ` +
    `سلامة السجل: <b>${L.validation.ok ? "✅ سليم" : "⚠️ " + L.validation.errors.length + " خطأ"}</b></p>` +
    `<p class="muted">مفاتيح الإجابات في OFFICIAL ANSWER KEY REPOSITORY على الخادم ` +
    `فقط (fix-oloumak-9.sql) ولا توجد في التطبيق.</p>` +
    `<div style="overflow-x:auto"><table class="lib-table"><thead><tr>` +
    `<th>الكلية</th><th>الهدف</th><th>محمّل</th><th>موثّق</th><th>ترخيص معتمد</th>` +
    `<th>منشور</th><th>المتبقي</th><th>عناصر أصلية</th></tr></thead>` +
    `<tbody>${rows}</tbody></table></div></section>`;
}
export async function renderLibrarySearch(box, college, unlocked, isAdmin) {
  let L;
  try { L = await loadLibrary(); } catch { box.innerHTML = ""; return; }
  const mine = L.registry.records.filter(r => r.college === college &&
    r.kind === "downloaded_file" &&
    r.verification_status === "Approved for Commercial Use");
  box.innerHTML = `<h3>📚 مكتبة ${esc(college)}</h3>` +
    (unlocked || isAdmin
      ? `<p class="muted">${mine.length} ملفاً مرخصاً منشوراً في مكتبة كليتك. ابحث بالعنوان أو المصدر أو القسم.</p>` +
        `<input type="search" class="lib-q" placeholder="ابحث في مكتبة الكلية…" aria-label="بحث المكتبة">` +
        `<div class="lib-results"></div>`
      : `<p class="muted">مكتبة هذه الكلية تفتح كاملة باشتراك الكلية. المعاينة الحالية: ${mine.length} ملفاً مرخصاً منشوراً.</p>`);
  const input = box.querySelector(".lib-q"), out = box.querySelector(".lib-results");
  if (!input) return;
  const draw = () => {
    const res = searchLibrary(L.registry, input.value,
      { unlockedCollege: unlocked ? college : null, isAdmin })
      .filter(r => r.kind === "downloaded_file");
    out.innerHTML = res.length ? res.map(r =>
      `<div class="card glass"><b>${esc(r.title)}</b>` +
      `<p class="muted">${esc(r.department)} · ${esc(r.source_name)} · ${esc(r.license_type)}</p>` +
      (r.file_path ? `<a class="btn small grad" href="${esc(r.file_path)}" target="_blank" rel="noopener">فتح الملف</a> ` : "") +
      (r.source_url ? `<a class="btn small" href="${esc(r.source_url)}" target="_blank" rel="noopener">المصدر الرسمي</a>` : "") +
      (r.attribution ? `<p class="muted">${esc(r.attribution)}</p>` : "") +
      (r.related_lesson ? `<p class="muted">مرتبط بالدرس: ${esc(r.related_lesson)}</p>` : "") +
      `</div>`).join("")
      : "<p class='muted'>لا نتائج مطابقة في مكتبة كليتك.</p>";
  };
  input.addEventListener("input", draw); draw();
}
