// Hidden owner access 3.0: gesture logic, decision gate, idle guard,
// native plugin wiring, fix-7 SQL, no secrets, preserved admin hiding.
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { createGestureDetector, createIdleGuard, ownerAccessDecision,
  biometricMessage, OWNER_GESTURE, OWNER_IDLE_MS } from "../src/owner-access.js";
const read = p => readFileSync(new URL(p, import.meta.url), "utf8");
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

// 5 rapid taps trigger; normal taps never do
{
  const d = createGestureDetector();
  ok(d.tap(0) === false && d.tap(300) === false, "1-2 taps no trigger");
  ok(d.tap(600) === false && d.tap(900) === false, "3-4 taps no trigger");
  ok(d.tap(1200) === true, "5th rapid tap triggers");
  ok(d.tap(1300) === false, "cooldown blocks immediate re-trigger");
}
{
  const d = createGestureDetector();
  // slow taps spread beyond window never accumulate to 5
  let fired = false;
  for (let i = 0; i < 8; i++) fired = d.tap(i * 2000) || fired;
  ok(!fired, "slow normal taps never trigger");
}
{
  const d = createGestureDetector();
  ok(d.tap(0) === false, "single tap does nothing");
}
// long press 3s triggers; short press does not
{
  const d = createGestureDetector();
  d.pressStart(1000);
  ok(d.longPressReached(3999) === false, "2.999s hold not enough");
  ok(d.longPressReached(4000) === true, "3s hold reached");
  ok(d.pressEnd(4000) === true, "long press triggers on release/timer");
}
{
  const d = createGestureDetector();
  d.pressStart(0);
  ok(d.pressEnd(500) === false, "short press no trigger");
  d.pressStart(10000); d.pressCancel();
  ok(d.pressEnd(14000) === false, "cancelled press no trigger");
}
ok(OWNER_GESTURE.longPressMs === 3000 && OWNER_GESTURE.tapCount === 5, "gesture spec 3s/5 taps");

// Decision gate: panel ONLY for fresh server-confirmed admin
const now = 1_000_000;
ok(ownerAccessDecision({ biometric: "passed", biometricPassedAt: now, now,
  loggedIn: true, serverRole: "admin" }) === "open", "biometric+admin opens");
ok(ownerAccessDecision({ biometric: "passed", biometricPassedAt: now, now,
  loggedIn: true, serverRole: "student" }) === "deny", "student denied even with biometric");
ok(ownerAccessDecision({ biometric: "passed", biometricPassedAt: now, now,
  loggedIn: true, serverRole: null }) === "deny", "unverified role denied");
ok(ownerAccessDecision({ biometric: "failed", biometricPassedAt: null, now,
  loggedIn: true, serverRole: "admin" }) === "deny", "biometric failure denies admin too");
ok(ownerAccessDecision({ biometric: "passed", biometricPassedAt: now, now,
  loggedIn: false, serverRole: null }) === "login", "logged out routes to normal login");
ok(ownerAccessDecision({ biometric: "passed", biometricPassedAt: now - 10 * 60 * 1000, now,
  loggedIn: true, serverRole: "admin" }) === "gesture-again", "stale biometric pass expires");
ok(ownerAccessDecision({ biometric: "unavailable", biometricPassedAt: null, now,
  loggedIn: true, serverRole: "admin" }) === "open", "web/no-hardware: server role still gates");
ok(ownerAccessDecision({ biometric: "unavailable", biometricPassedAt: null, now,
  loggedIn: true, serverRole: "student" }) === "deny", "web student denied");

// Idle guard
{
  const g = createIdleGuard();
  ok(g.expired(now) === false, "not started, not expired");
  g.start(now);
  ok(g.expired(now + OWNER_IDLE_MS - 1) === false, "inside idle window");
  g.activity(now + OWNER_IDLE_MS - 1);
  ok(g.expired(now + OWNER_IDLE_MS) === false, "activity resets idle");
  ok(g.expired(now + 2 * OWNER_IDLE_MS) === true, "idle timeout expires");
  g.stop(); ok(g.expired(now + 99 * OWNER_IDLE_MS) === false, "stopped guard inert");
}
ok(OWNER_IDLE_MS === 10 * 60 * 1000, "idle timeout 10 minutes");

// Error-code mapping is calm Arabic, never mentions admin panel
for (const code of ["cancelled", "lockout", "none_enrolled", "no_hardware", "failed"]) {
  const m = biometricMessage(code);
  ok(/[\u0600-\u06FF]/.test(m) && !m.includes("مدير") && !m.includes("لوحة"),
    "message " + code + " Arabic, reveals nothing");
}
ok(biometricMessage("whatever") === biometricMessage("failed"), "unknown code maps to failed");

// Native plugin: real framework BiometricPrompt, registered, permissions
const java = read("../android/app/src/main/java/com/bashmohandis/app/OwnerBiometricPlugin.java");
ok(java.includes("android.hardware.biometrics.BiometricPrompt"), "framework BiometricPrompt");
ok(java.includes("BiometricManager.Authenticators.BIOMETRIC_STRONG"), "strong biometric");
ok(java.includes("DEVICE_CREDENTIAL"), "device credential fallback");
ok(java.includes("setDeviceCredentialAllowed(true)"), "API28-29 credential fallback");
for (const code of ["cancelled", "lockout", "no_hardware", "none_enrolled"])
  ok(java.includes('"' + code + '"'), "java maps " + code);
ok(!/password|secret|api[_-]?key/i.test(
  java.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "")),
  "no secret material in plugin code");
const main = read("../android/app/src/main/java/com/bashmohandis/app/MainActivity.java");
ok(main.includes("registerPlugin(OwnerBiometricPlugin.class)"), "plugin registered");
const manifest = read("../android/app/src/main/AndroidManifest.xml");
ok(manifest.includes("android.permission.USE_BIOMETRIC"), "USE_BIOMETRIC permission");

// Web wiring: gesture on brand, fresh server check, silent student path, no fake prompt
const app = read("../src/app.js"), index = read("../index.html"), css = read("../src/styles/tokens.css");
ok(app.includes("createGestureDetector") && app.includes('$(".brand")'), "gesture wired on logo");
ok(app.includes("OwnerBiometric") && app.includes("plugin.authenticate"), "native bridge call");
ok(app.includes("const fresh=await myProfile()"), "fresh server role query");
ok(app.includes('logOwner("denied_not_admin"'), "unauthorized attempt logged");
ok(app.includes('logOwner("denied_biometric"'), "biometric failure logged");
ok(app.includes("signOutOtherSessions"), "revoke other sessions wired");
ok(app.includes("renderOwnerSecurity") && index.includes('data-admin="owner"'), "owner security tab");
ok(css.includes(".brand.owner-glow"), "subtle glow transition");
ok(!app.includes("بصمة وهمية") && !index.includes("زر المالك"), "no fake/visible owner button");
ok(app.includes('if(name==="admin"&&profile?.role!=="admin")name="account"'),
  "existing admin gate preserved");

// fix-7 SQL: log table, RLS admin read, whitelisted RPC
const sql = read("../supabase/fix-oloumak-7.sql");
ok(sql.includes("owner_access_log") && sql.includes("enable row level security"), "fix-7 table+RLS");
ok(sql.includes("public.is_admin()"), "fix-7 admin-only read");
ok(sql.includes("log_owner_attempt") && sql.includes("security definer"), "fix-7 logging RPC");
ok(sql.includes("denied_not_admin") && sql.includes("idle_timeout"), "fix-7 result whitelist");

// Versions
ok(read("../sw.js").includes("oloumak-v13"), "SW v13");
ok(read("../sw.js").includes("src/owner-access.js"), "SW precaches owner-access");
const gradle = read("../android/app/build.gradle");
ok(/versionCode 13\b/.test(gradle) && gradle.includes('versionName "3.1"'), "version 3.1/13");

console.log(`owner-access tests: ${n}/${n} passed`);

// 3.1 fix scenarios A-D: explicit outcomes, never silent after biometric
import { ownerFlowOutcome, OWNER_FLOW_MESSAGES } from "../src/owner-access.js";
const t0 = 2_000_000;
ok(ownerFlowOutcome({biometric:"passed",biometricPassedAt:t0,now:t0,loggedIn:true,serverRole:"admin",serverError:null})==="open","A biometric+admin opens center");
ok(ownerFlowOutcome({biometric:"failed",biometricPassedAt:null,now:t0,loggedIn:true,serverRole:"admin",serverError:null})==="deny-biometric","B biometric fail stays normal");
ok(ownerFlowOutcome({biometric:"passed",biometricPassedAt:t0,now:t0,loggedIn:true,serverRole:"student",serverError:null})==="not-admin","C biometric ok but not owner denied with message");
ok(ownerFlowOutcome({biometric:"passed",biometricPassedAt:t0,now:t0,loggedIn:true,serverRole:null,serverError:"network"})==="server-error","D server unreachable error+retry");
ok(ownerFlowOutcome({biometric:"passed",biometricPassedAt:t0,now:t0,loggedIn:true,serverRole:null,serverError:"auth"})==="login","expired session routes to login");
ok(ownerFlowOutcome({biometric:"passed",biometricPassedAt:t0,now:t0,loggedIn:false,serverRole:null,serverError:null})==="login","logged out routes to login");
ok(OWNER_FLOW_MESSAGES["not-admin"].includes("ليس حساب المالك"),"not-admin Arabic message");
ok(OWNER_FLOW_MESSAGES["server-error"].includes("أعد المحاولة"),"server-error retry message");
const appSrc = read("../src/app.js");
ok(appSrc.includes("verifyOwnerRole") && appSrc.includes("refreshSession"),"role verify refreshes expired token");
ok(appSrc.includes("ownerRetryBanner") && appSrc.includes("إعادة المحاولة"),"retry banner wired");
ok(appSrc.includes('$("#screen-admin").classList.contains("active")'),"panel open verified, not assumed");
ok(!appSrc.includes("صمت كامل"),"silent denial removed");
console.log("owner-access tests:", n);
