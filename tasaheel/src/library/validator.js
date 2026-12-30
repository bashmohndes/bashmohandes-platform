// علومك 3.4 — مدقّق المكتبة الأكاديمية المركزية
export const FILE_STATUSES = ["Discovered","Downloaded","License Pending","Under Review",
  "Verified","Approved for Commercial Use","Rejected","Needs Update"];
export const PROVENANCE_FIELDS = ["id","title","college","department","specialty",
  "classification","content_type","source_name","author_publisher","source_url",
  "published_date","acquired_date","license_type","license_url","attribution",
  "commercial_allowed","redistribution_allowed","derivatives_allowed",
  "verification_status","last_reviewed"];
export function validateFileRecord(rec, classification) {
  const errors = [];
  for (const f of PROVENANCE_FIELDS)
    if (rec[f] === undefined || rec[f] === null || rec[f] === "")
      errors.push(`missing:${f}`);
  if (!FILE_STATUSES.includes(rec.verification_status))
    errors.push("bad_status");
  const approved = rec.verification_status === "Approved for Commercial Use";
  if (approved) {
    if (rec.commercial_allowed !== true) errors.push("approved_without_commercial");
    if (rec.redistribution_allowed !== true) errors.push("approved_without_redistribution");
    if (!rec.license_url) errors.push("approved_without_license_url");
    if (rec.kind === "downloaded_file" && !/^[0-9a-f]{64}$/.test(rec.sha256 || ""))
      errors.push("approved_downloaded_without_hash");
    if (rec.kind === "downloaded_file" && !rec.file_path)
      errors.push("approved_downloaded_without_file");
  }
  if (classification) {
    const col = classification.colleges.find(c => c.name === rec.college);
    if (!col) errors.push("unknown_college");
    else if (rec.department && col.departments.length &&
      !col.departments.some(d => d.name === rec.department))
      errors.push("department_not_in_college");
  }
  return { ok: errors.length === 0, errors };
}
export function validateRegistry(registry, classification) {
  const errors = [], ids = new Set(), hashes = new Set();
  for (const rec of registry.records || []) {
    const v = validateFileRecord(rec, classification);
    if (!v.ok) errors.push({ id: rec.id, errors: v.errors });
    if (ids.has(rec.id)) errors.push({ id: rec.id, errors: ["duplicate_id"] });
    ids.add(rec.id);
    if (rec.sha256) {
      if (hashes.has(rec.sha256)) errors.push({ id: rec.id, errors: ["duplicate_hash"] });
      hashes.add(rec.sha256);
    }
  }
  return { ok: errors.length === 0, errors,
    counts: libraryTotals(registry, classification) };
}
// العدّ الصادق: ملفات محملة مرخصة تُحسب نحو هدف 650؛ عناصر المحتوى
// الأصلية تُعرض منفصلة ولا تُضخّم عدد الملفات.
export function collegeProgress(registry, collegeName, target = 650) {
  const recs = (registry.records || []).filter(r => r.college === collegeName);
  const files = recs.filter(r => r.kind === "downloaded_file");
  const downloaded = files.filter(r => r.file_path).length;
  const verified = files.filter(r =>
    ["Verified","Approved for Commercial Use"].includes(r.verification_status)).length;
  const licenseApproved = files.filter(r =>
    r.verification_status === "Approved for Commercial Use").length;
  const published = files.filter(r =>
    r.verification_status === "Approved for Commercial Use" && r.file_path).length;
  const originalItems = recs.filter(r => r.kind === "original_content")
    .reduce((a, r) => a + (r.item_count || 0), 0);
  return { college: collegeName, target, downloaded, verified, licenseApproved,
    published, remaining: Math.max(0, target - published), originalItems };
}
export function libraryTotals(registry, classification) {
  const colleges = classification ? classification.colleges.map(c => c.name)
    : [...new Set((registry.records || []).map(r => r.college))];
  const perCollege = colleges.map(n => collegeProgress(registry, n));
  const sum = k => perCollege.reduce((a, c) => a + c[k], 0);
  return { colleges: colleges.length, targetPerCollege: 650,
    targetTotal: colleges.length * 650, downloaded: sum("downloaded"),
    verified: sum("verified"), licenseApproved: sum("licenseApproved"),
    published: sum("published"), remaining: sum("remaining"),
    originalItems: sum("originalItems"), perCollege };
}
export function searchLibrary(registry, query, { unlockedCollege = null, isAdmin = false } = {}) {
  const q = String(query || "").trim().toLowerCase();
  return (registry.records || []).filter(r => {
    if (!isAdmin) {
      if (r.verification_status !== "Approved for Commercial Use") return false;
      if (r.college !== unlockedCollege) return false;
    }
    if (!q) return true;
    return [r.title, r.college, r.department, r.specialty, r.classification,
      r.content_type, r.source_name, r.author_publisher]
      .join(" ").toLowerCase().includes(q);
  });
}
export function validateExamBank(questions) {
  const errors = [], ids = new Set();
  const KEY_FIELDS = ["correct_answer","answer","accepted_alternatives",
    "solution_steps","grading_criteria","explanation_ar"];
  for (const q of questions || []) {
    for (const f of ["id","exam_id","lesson_id","college","type","prompt_en","points"])
      if (q[f] === undefined || q[f] === "") errors.push(`${q.id||"?"}:missing:${f}`);
    for (const f of KEY_FIELDS)
      if (f in q) errors.push(`${q.id}:key_field_leaked:${f}`);
    if (ids.has(q.id)) errors.push(`${q.id}:duplicate`);
    ids.add(q.id);
  }
  return { ok: errors.length === 0, errors, count: (questions || []).length };
}
