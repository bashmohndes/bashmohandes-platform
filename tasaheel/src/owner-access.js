// Hidden owner access — pure logic (unit-tested).
// The gesture is only a doorbell: it grants nothing by itself. Opening the
// owner panel always requires (1) native biometric/device-credential success
// on Android, and (2) a fresh server-side profile role === "admin" check.
// No secret, key or password lives in this file or the APK.

export const OWNER_GESTURE = {
  longPressMs: 3000,   // press-and-hold the logo
  tapCount: 5,         // …or 5 rapid taps
  tapWindowMs: 2500,   // all 5 taps inside this window
  cooldownMs: 4000     // ignore re-triggers right after one fires
};
export const OWNER_IDLE_MS = 10 * 60 * 1000;      // panel idle timeout
export const OWNER_BIOMETRIC_WINDOW_MS = 3 * 60 * 1000; // biometric pass stays valid briefly (login hop)

// State machine fed with timestamps by the UI layer.
// Normal single taps / short presses never trigger.
export function createGestureDetector(opts = {}) {
  const cfg = { ...OWNER_GESTURE, ...opts };
  let taps = [];
  let pressStartAt = null;
  let lastTriggerAt = -Infinity;
  const fire = now => {
    if (now - lastTriggerAt < cfg.cooldownMs) return false;
    lastTriggerAt = now;
    taps = [];
    pressStartAt = null;
    return true;
  };
  return {
    // A completed short tap on the logo.
    tap(now) {
      taps = taps.filter(t => now - t <= cfg.tapWindowMs);
      taps.push(now);
      if (taps.length >= cfg.tapCount) return fire(now);
      return false;
    },
    pressStart(now) { pressStartAt = now; },
    // True while held long enough (UI timer polls this / fires at threshold).
    longPressReached(now) {
      return pressStartAt !== null && now - pressStartAt >= cfg.longPressMs;
    },
    // Finger lifted: triggers only if the hold reached the threshold.
    pressEnd(now) {
      const reached = this.longPressReached(now);
      pressStartAt = null;
      return reached ? fire(now) : false;
    },
    pressCancel() { pressStartAt = null; },
    reset() { taps = []; pressStartAt = null; }
  };
}

// Native plugin error codes → calm Arabic. Never reveals an admin panel.
export const BIOMETRIC_MESSAGES = {
  cancelled: "أُلغي التحقق.",
  lockout: "توقف التحقق مؤقتاً بعد محاولات متكررة. انتظر قليلاً ثم حاول مجدداً.",
  lockout_permanent: "التحقق مقفل. افتح هاتفك برمز القفل ثم حاول مجدداً.",
  none_enrolled: "لا بصمة أو رمز قفل مسجل على هذا الهاتف. فعّل قفل الشاشة من إعدادات الهاتف أولاً.",
  no_hardware: "هذا الهاتف لا يدعم التحقق بالبصمة.",
  hw_unavailable: "حساس البصمة غير متاح الآن. حاول بعد قليل.",
  no_device_credential: "لا رمز قفل مسجل على هذا الهاتف.",
  timeout: "انتهت مهلة التحقق. حاول مجدداً.",
  security_update_required: "يحتاج الهاتف تحديثاً أمنياً قبل استخدام البصمة.",
  unsupported_os: "إصدار نظام الهاتف لا يدعم التحقق بالبصمة.",
  unavailable: "التحقق غير متاح الآن.",
  failed: "لم ينجح التحقق. حاول مجدداً."
};
export const biometricMessage = code =>
  BIOMETRIC_MESSAGES[code] || BIOMETRIC_MESSAGES.failed;

// Decision after gesture (+ biometric where the platform supports it).
// Returns what the UI may do next — panel opens ONLY for server-confirmed admin.
export function ownerAccessDecision({ biometric, biometricPassedAt, now, loggedIn, serverRole }) {
  // biometric: "passed" | "failed" | "unavailable" (web / no hardware)
  if (biometric === "failed") return "deny";
  const fresh = biometric === "passed" &&
    typeof biometricPassedAt === "number" &&
    now - biometricPassedAt <= OWNER_BIOMETRIC_WINDOW_MS;
  if (biometric === "passed" && !fresh) return "gesture-again";
  if (!loggedIn) return "login";            // silent route to normal login
  if (serverRole !== "admin") return "deny"; // student: nothing revealed
  return "open";
}

// Full flow outcome (3.1 fix): every terminal state is explicit — the UI
// must never silently stay put after a successful biometric. Distinguishes
// not-admin (clear message), server error (message + retry), login needed,
// and open. serverError: null | "network" | "auth" | "server".
export function ownerFlowOutcome({ biometric, biometricPassedAt, now, loggedIn, serverRole, serverError }) {
  if (biometric === "failed") return "deny-biometric";
  const fresh = biometric === "passed" &&
    typeof biometricPassedAt === "number" &&
    now - biometricPassedAt <= OWNER_BIOMETRIC_WINDOW_MS;
  if (biometric === "passed" && !fresh) return "gesture-again";
  if (!loggedIn || serverError === "auth") return "login";
  if (serverError) return "server-error";
  if (serverRole !== "admin") return "not-admin";
  return "open";
}

export const OWNER_FLOW_MESSAGES = {
  "not-admin": "نجحت البصمة، لكن الحساب الحالي ليس حساب المالك. سجّل الدخول بحساب المالك ثم أعد الحركة السرية.",
  "server-error": "نجحت البصمة، لكن تعذّر التحقق من صلاحية المالك من الخادم. تحقق من الاتصال ثم أعد المحاولة.",
  "login": "نجحت البصمة. سجّل الدخول بحساب المالك وسيُفتح مركز الإدارة مباشرة.",
  "panel-failed": "تم التحقق من صلاحية المالك، لكن تعذّر فتح مركز الإدارة. أعد المحاولة."
};

// Idle session guard for the open panel.
export function createIdleGuard(opts = {}) {
  const idleMs = opts.idleMs ?? OWNER_IDLE_MS;
  let lastActivityAt = null;
  return {
    start(now) { lastActivityAt = now; },
    activity(now) { if (lastActivityAt !== null) lastActivityAt = now; },
    expired(now) {
      return lastActivityAt !== null && now - lastActivityAt >= idleMs;
    },
    stop() { lastActivityAt = null; },
    remainingMs(now) {
      if (lastActivityAt === null) return null;
      return Math.max(0, idleMs - (now - lastActivityAt));
    }
  };
}
