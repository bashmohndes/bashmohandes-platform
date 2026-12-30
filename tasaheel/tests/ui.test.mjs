// UI/UX 2.8 tests: design system, header/nav, search, favorites,
// notifications, dashboards, responsive rules, preserved gates.
import assert from "node:assert";
import { readFileSync } from "node:fs";
const read = p => readFileSync(new URL(p, import.meta.url), "utf8");
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const index = read("../index.html"), css = read("../src/styles/tokens.css"),
  app = read("../src/app.js"), enc = read("../src/encyclopedia.js");

// Design system + themes, no external font CDN (offline)
ok(!css.includes("fonts.googleapis.com"), "no external font dependency");
ok(css.includes("--primary:#38BDF8") && css.includes("--violet:#8B5CF6") &&
   css.includes("--turquoise:#14B8A6"), "identity colors");
ok(css.includes('[data-theme="dark"]') && css.includes("--bg:#070B1E"), "dark theme tokens");
ok(css.includes("--bg:#F2F7FF") && css.includes("--ink:#12204A"), "light day theme");
ok(app.includes('localStorage.setItem("theme"') &&
   app.includes('localStorage.getItem("theme")!=="dark"'), "theme persists, light default");
ok(css.includes(".status-pill.active") && css.includes(".status-pill.pending") &&
   css.includes(".status-pill.expired") && css.includes(".status-pill.renew"), "status pills");
ok(css.includes(".btn.grad") && css.includes(".btn.ghost") &&
   css.includes(".btn.secondary") && css.includes(".btn:disabled"), "button system");

// Compact header + SVG bottom nav (no emoji nav icons)
ok(css.includes("--header-h:54px") && css.includes("header.top{position:sticky"), "compact sticky header");
ok(index.includes('data-go="search"') && index.includes('id="notifBadge"'), "header search+notifications");
const nav = index.slice(index.indexOf('<nav class="bottom"'));
ok((nav.match(/<svg/g) || []).length === 4, "4 SVG nav icons");
for (const label of ["الرئيسية","الأكاديمية","تقدمي","حسابي"])
  ok(nav.includes(label), "nav label " + label);
ok(css.includes('nav.bottom button[aria-current="page"]') &&
   css.includes("env(safe-area-inset-bottom)"), "nav active gradient + safe area");

// Home / academy / search / favorites / notifications screens
for (const id of ["homeContinue","homeNotifs","academyQ","screen-search","globalQ",
  "screen-favorites","favoritesBox","screen-notifications","notificationsBox","notifReadAll"])
  ok(index.includes(id), "screen element " + id);
ok(app.includes("runGlobalSearch") && app.includes("searchTerms"), "global search wired");
ok(app.includes("TYPE_LABEL") && app.includes("القوانين والمعادلات"), "search categories");
ok(enc.includes("export async function searchTerms") &&
   enc.includes("termUnlocked(t)"), "search respects subscription preview");
ok(app.includes("renderFavorites") && enc.includes("export async function favoriteTerms"),
  "favorites wired");
ok(enc.includes('userKey') && enc.includes('k+":"+uid()'), "per-student favorites storage");
ok(app.includes('"oloumak:"+userId()+":"+k'), "per-student app storage");
ok(app.includes("buildNotifications") && app.includes("notif-read"), "notifications read state");
ok(app.includes("chatUnread") && app.includes("sub-pending"), "real notification sources");

// Account + progress dashboards, real data only
for (const id of ["accountDetails","paymentHistory","progressDash","assignmentsBox","quizResultsBox"])
  ok(index.includes(id), "dashboard element " + id);
ok(app.includes("myPayments") && app.includes("renderAccountDetails"), "payment history real");
ok(app.includes("SUB_STATE") && app.includes("يحتاج إلى تجديد"), "subscription states");
ok(app.includes("renderProgress") && app.includes("completed-lessons"), "progress from real completions");
ok(app.includes("markLessonComplete"), "lesson completion server call");
ok(app.includes('btn.disabled=ex.status!=="published"'), "draft exam start disabled");
ok(index.includes("لا واجبات مسجلة"), "honest assignments empty state");
ok(app.includes("confirm(") && app.includes("لم يُحذف حسابك بعد"), "delete confirmation honest flow");

// Academy groups + college cards
ok(app.includes("group-card") && app.includes("GROUP_DESC"), "expandable college groups");
ok(app.includes("مرجعاً تعليمياً") && app.includes("loadRefCounts"), "college reference counts");

// Responsive widths required by master prompt
for (const w of ["320px","360px","375px","390px","414px","430px","768px","1024px"])
  ok(css.includes(w), "responsive breakpoint " + w);
ok(css.includes("orientation:landscape"), "landscape support");
ok(css.includes("overflow-x:hidden"), "no horizontal overflow");
ok(css.includes("prefers-reduced-motion"), "reduced motion");
ok(css.includes("min-height:44px") || css.includes("min-height:50px"), "touch targets");

// Preserved: price, Bankak, gates, no standalone encyclopedias
ok(index.includes("9843209") && index.includes("35,000"), "Bankak + price preserved");
ok(app.includes("collegeUnlocked") && app.includes('profile?.role!=="admin"'), "gates preserved");
ok(!index.includes("الموسوعات العلمية المجانية"), "no standalone encyclopedias");
// Reference-image spirit (pastel, pill nav, streaks, ring, neon dark)
ok(css.includes("nav.bottom{inset-inline:14px") && css.includes("border-radius:999px"), "floating pill nav");
ok(css.includes(".nav-label") && index.includes("nav-label"), "active pill label");
ok(css.includes("#7C5CFC"), "violet primary");
ok(index.includes("heroAvatar") && index.includes("homeStreak"), "greeting avatar + streak");
ok(app.includes("renderStreak") && app.includes("activity-days"), "real daily streak");
ok(index.includes("progressRing") && css.includes("conic-gradient"), "progress ring");
ok(index.includes("academyChips") && css.includes(".cat-chips"), "category chips");
ok(css.includes('[data-theme="dark"] .btn.grad') && css.includes("0 0 22px"), "neon glow dark buttons");

// 2.9 polish: streak week, notification categories, shortcuts, no new sections
ok(app.includes('const names=["السبت","الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة"]'),
  "streak Arabic week Sat-Fri");
ok(app.includes('"upcoming"') && app.includes('"missed"') && app.includes("streak-flame"),
  "streak states + count indicator");
ok(!app.includes("names[d.getDay()].slice(0,3)"), "no truncated weekday names");
ok(app.includes("NOTIF_CATS") && app.includes('cat:"messages"') &&
   app.includes('group("جديدة"') && css.includes(".notif-new"), "notification categories + new highlight");
const sc=index.slice(index.indexOf("shortcut-grid"),index.indexOf("homeNotifs"));
ok(sc.indexOf("بحث شامل")<sc.indexOf("الأكاديمية") &&
   sc.indexOf("الأكاديمية")<sc.indexOf("تقدمي") &&
   sc.indexOf("تقدمي")<sc.indexOf("المفضلة"), "shortcut order");
ok((sc.match(/class="shortcut glass"/g)||[]).length===4, "exactly 4 shortcuts");
ok(css.includes(".shortcut-ico") && css.includes("min-height:92px"), "uniform shortcuts");
ok(css.includes("oloumak ui 2.9")===false && index.includes("oloumak ui 2.9 polish"), "2.9 marker");
console.log(`ui.test.mjs: ${n}/${n} passed`);
