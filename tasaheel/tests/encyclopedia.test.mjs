// Encyclopedia tests (local, no deps): content packs, search logic, sources
// registry, fix-5 SQL, service worker + version wiring.
// Run: node tests/encyclopedia.test.mjs   (fails if a content pack is missing)
import assert from "node:assert";
import fs from "node:fs";

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const read = f => fs.readFileSync(new URL(f, import.meta.url), "utf8");
const readJson = f => JSON.parse(read(f)); // throws on invalid JSON

const ENCS = ["medical", "engineering", "humanities"];
const MIN_TERMS = 100;        // per encyclopedia
const MIN_SPECIALTIES = 5;    // per encyclopedia
const MIN_PER_SPECIALTY = 5;  // per specialty
const LEVELS = ["basic", "intermediate", "advanced"];

// Search matching replicated exactly from src/encyclopedia.js matches().
function matches(t, q) {
  q = q.trim().toLowerCase(); if (!q) return true;
  return t.en.toLowerCase().includes(q) || t.ar.includes(q) ||
    (t.abbr && t.abbr.toLowerCase() === q) || (t.abbr && t.abbr.toLowerCase().includes(q)) ||
    (t.syn || []).some(s => s.toLowerCase().includes(q));
}
// Fixture checks for the search logic itself (independent of pack content).
const fx = { en: "Electrocardiogram", ar: "تخطيط القلب", abbr: "ECG", syn: ["EKG"] };
ok(matches(fx, "electro"), "search: EN partial");
ok(matches(fx, "ELECTROCARDIOGRAM"), "search: EN case-insensitive");
ok(matches(fx, "قلب"), "search: AR partial");
ok(matches(fx, "ecg"), "search: abbreviation exact");
ok(matches(fx, "ek"), "search: synonym partial");
ok(matches(fx, "  "), "search: empty query matches all");
ok(!matches(fx, "zzzz-not-a-term"), "search: non-match rejected");

// 1. Content packs: present, valid JSON, minimums, required fields, no dupes.
const summary = {};
for (const enc of ENCS) {
  const file = `../src/encyclopedia-${enc}.json`;
  ok(fs.existsSync(new URL(file, import.meta.url)), `pack present: ${enc}`);
  const pack = readJson(file);
  ok(Array.isArray(pack.terms), `${enc}: terms array`);
  ok(typeof pack.updated === "string" && pack.updated.length >= 8, `${enc}: updated date`);
  if (pack.encyclopedia !== undefined)
    ok(pack.encyclopedia === enc, `${enc}: encyclopedia field matches file`);
  ok(pack.terms.length >= MIN_TERMS,
    `${enc}: >=${MIN_TERMS} terms (got ${pack.terms.length})`);

  const bySpec = {};
  const seenEnSpec = new Set(), seenEn = new Set();
  for (const t of pack.terms) {
    for (const f of ["specialty", "en", "ar", "def_en", "exp_ar", "ex_en", "ex_ar", "level"])
      ok(typeof t[f] === "string" && t[f].trim().length > 0,
        `${enc}: term "${t.en || "?"}" has ${f}`);
    ok(LEVELS.includes(t.level), `${enc}: "${t.en}" level valid`);
    ok(/[A-Za-z]/.test(t.en), `${enc}: "${t.en}" en has Latin letters`);
    ok(/[\u0600-\u06FF]/.test(t.ar), `${enc}: "${t.en}" ar has Arabic script`);
    for (const f of ["ipa", "pron", "abbr", "subfield", "formula", "source", "license"])
      if (t[f] !== undefined && t[f] !== null)
        ok(typeof t[f] === "string", `${enc}: "${t.en}" ${f} is string`);
    for (const f of ["syn", "ant", "related"])
      if (t[f] !== undefined && t[f] !== null) {
        ok(Array.isArray(t[f]), `${enc}: "${t.en}" ${f} is array`);
        ok(t[f].every(s => typeof s === "string" && s.trim()),
          `${enc}: "${t.en}" ${f} entries are non-empty strings`);
      }
    const k = `${t.en.toLowerCase()}|${t.specialty.toLowerCase()}`;
    ok(!seenEnSpec.has(k), `${enc}: no duplicate en+specialty (${k})`);
    seenEnSpec.add(k);
    // Shared terms may appear in multiple departments (2.7); key is enc|dept|en.
    const dk = `${(t.department||"")}|${t.en.toLowerCase()}`;
    ok(!seenEn.has(dk), `${enc}: no duplicate en+department (${dk})`);
    seenEn.add(dk);
    bySpec[t.specialty] = (bySpec[t.specialty] || 0) + 1;
  }
  const specs = Object.keys(bySpec);
  ok(specs.length >= MIN_SPECIALTIES,
    `${enc}: >=${MIN_SPECIALTIES} specialties (got ${specs.length})`);
  for (const s of specs)
    ok(bySpec[s] >= MIN_PER_SPECIALTY,
      `${enc}/${s}: >=${MIN_PER_SPECIALTY} terms (got ${bySpec[s]})`);
  summary[enc] = { terms: pack.terms.length, specialties: bySpec };

  // Search against real pack content: EN partial, AR partial, abbr/syn if any.
  const t0 = pack.terms[0];
  ok(matches(t0, t0.en.slice(0, 4).toLowerCase()), `${enc}: real EN partial search`);
  ok(matches(t0, t0.ar.slice(0, 3)), `${enc}: real AR partial search`);
  const withAbbr = pack.terms.find(t => t.abbr);
  if (withAbbr) ok(matches(withAbbr, withAbbr.abbr.toLowerCase()),
    `${enc}: real abbreviation search (${withAbbr.abbr})`);
  const withSyn = pack.terms.find(t => t.syn && t.syn.length);
  if (withSyn) ok(matches(withSyn, withSyn.syn[0].slice(0, 4).toLowerCase()),
    `${enc}: real synonym search`);
}

// 2. Sources / licensing registry.
const reg = readJson("../src/encyclopedia-sources.json");
ok(typeof reg.policy_ar === "string" && reg.policy_ar.length > 20, "sources: policy_ar");
ok(typeof reg.updated === "string" && reg.updated.length >= 8, "sources: updated date");
ok(Array.isArray(reg.sources) && reg.sources.length >= 1, "sources: non-empty list");
const SRC_FIELDS = ["name", "author", "url", "content_type", "license", "license_url",
  "verified_date", "commercial", "modify_translate", "attribution", "how", "reviewer", "status"];
const srcNames = new Set();
for (const s of reg.sources) {
  for (const f of SRC_FIELDS) ok(f in s, `sources: "${s.name || "?"}" has ${f}`);
  ok(typeof s.name === "string" && s.name.trim(), "sources: name non-empty");
  ok(!srcNames.has(s.name), `sources: no duplicate name (${s.name})`);
  srcNames.add(s.name);
  ok(["approved", "rejected", "needs-review"].includes(s.status),
    `sources: "${s.name}" status valid`);
  for (const f of ["commercial", "modify_translate"])
    ok(s[f] === true || s[f] === false || s[f] === null,
      `sources: "${s.name}" ${f} is boolean|null`);
}
ok(reg.sources.some(s => s.status === "approved" && s.commercial === true),
  "sources: an approved commercially-usable source exists (original content)");

// 3. fix-5 SQL: tables, authenticated-only published read, admin writes, seeds.
const sql = read("../supabase/fix-oloumak-5.sql");
for (const t of ["encyclopedia_terms", "encyclopedia_sources", "encyclopedia_changelog"])
  ok(sql.includes(`create table if not exists public.${t}`), `sql: table ${t} (idempotent)`);
ok(sql.includes("check(encyclopedia in ('medical','engineering','humanities'))"),
  "sql: encyclopedia check");
ok(sql.includes("check(status in ('published','pending','rejected'))"), "sql: status check");
ok(sql.includes("default 'محتوى أصلي — علومك'"), "sql: source default");
ok(sql.includes("default 'Original content © OLOUMAK'"), "sql: license default");
ok(sql.includes("for select to authenticated") && sql.includes("status='published'"),
  "sql: published terms readable by authenticated only");
ok(!/for select to anon/.test(sql), "sql: no anon read policy");
ok((sql.match(/public\.is_admin\(\)/g) || []).length >= 4, "sql: admin-only writes via is_admin()");
ok((sql.match(/enable row level security/g) || []).length >= 3, "sql: RLS on all 3 tables");
ok(sql.includes("on conflict (name) do nothing"), "sql: sources seed idempotent");
ok(sql.includes("'1.0'") && sql.includes("on conflict (version) do nothing"),
  "sql: changelog v1.0 seed idempotent");
for (const s of reg.sources)
  ok(sql.includes(`'${s.name.replace(/'/g, "''")}'`), `sql: seeds source "${s.name}"`);

// 4. Offline precache + versions.
const sw = read("../sw.js");
ok(sw.includes("oloumak-v10"), "sw: cache oloumak-v10");
for (const a of ["src/encyclopedia.js", "src/encyclopedia-sources.json",
  "src/encyclopedia-medical.json", "src/encyclopedia-engineering.json",
  "src/encyclopedia-humanities.json"])
  ok(sw.includes(a), `sw: precaches ${a}`);
ok(readJson("../package.json").version === "2.8.0", "package.json version 2.7.0");
const gradle = read("../android/app/build.gradle");
ok(/versionCode 10\b/.test(gradle) && gradle.includes('versionName "2.8"'),
  "gradle versionCode 10 / versionName 2.8");
ok(readJson("../capacitor.config.json").appName === "علومك", "capacitor appName علومك");

// 5. Copy exception is scoped to encyclopedia term cards only.
const css = read("../src/styles/tokens.css");
ok(css.includes(".enc-allow-copy") && /user-select:text/.test(css), "css: enc-allow-copy exception");
ok(/body\{[^}]*user-select:none/.test(css), "css: global no-select unchanged");

for (const enc of ENCS)
  console.log(`${enc}: ${summary[enc].terms} terms, ` +
    `${Object.keys(summary[enc].specialties).length} specialties ` +
    `(${Object.entries(summary[enc].specialties).map(([s, c]) => `${s}:${c}`).join(", ")})`);
console.log(`encyclopedia tests: ${n}/${n} passed`);
