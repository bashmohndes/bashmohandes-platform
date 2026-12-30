/* Follower comments for «باشمهندس»: Google sign-in via Supabase Auth.
   Followers can only comment; publishing/editing site content stays
   owner-only by RLS. Comments appear publicly after owner approval. */
(function () {
  var cfg = window.BASHMOHANDES_SITE || {};
  var box = document.getElementById("commentsBox");
  if (!box || !cfg.supabaseUrl || !cfg.supabasePublishableKey) return;
  var KEY = "bashmohandes_follower_session";
  var session = null, user = null;
  try { session = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) {}

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function headers(auth) {
    var h = { apikey: cfg.supabasePublishableKey, "Content-Type": "application/json" };
    h.Authorization = "Bearer " + (auth && session && session.access_token ? session.access_token : cfg.supabasePublishableKey);
    return h;
  }
  function siteUrl() { return location.origin + location.pathname; }

  // Return from Google OAuth: tokens arrive in the URL hash.
  (function handleReturn() {
    var hash = location.hash || "";
    if (hash.indexOf("access_token=") > -1) {
      var q = new URLSearchParams(hash.slice(1));
      session = {
        access_token: q.get("access_token"),
        refresh_token: q.get("refresh_token"),
        expires_at: Math.floor(Date.now() / 1000) + Number(q.get("expires_in") || 3600)
      };
      localStorage.setItem(KEY, JSON.stringify(session));
      history.replaceState(null, "", siteUrl() + "#contact");
      if (typeof route === "function") route();
    } else if (hash.indexOf("error=") > -1 || location.search.indexOf("error=") > -1) {
      history.replaceState(null, "", siteUrl() + "#contact");
      setTimeout(function () {
        var m = $("commentMsg");
        if (m) m.textContent = "تعذر تسجيل الدخول بقوقل حالياً. حاول مرة أخرى لاحقاً.";
        var a = $("commentAuth");
        if (a) a.insertAdjacentHTML("beforeend", '<p role="status">تعذر تسجيل الدخول بقوقل حالياً. حاول مرة أخرى لاحقاً.</p>');
      }, 300);
    }
  })();

  async function refreshIfNeeded() {
    if (!session || !session.refresh_token) return false;
    if (session.expires_at && session.expires_at * 1000 > Date.now() + 60000) return true;
    var r = await fetch(cfg.supabaseUrl + "/auth/v1/token?grant_type=refresh_token", {
      method: "POST", headers: headers(false),
      body: JSON.stringify({ refresh_token: session.refresh_token })
    });
    if (!r.ok) { session = null; localStorage.removeItem(KEY); return false; }
    session = await r.json();
    localStorage.setItem(KEY, JSON.stringify(session));
    return true;
  }

  async function loadUser() {
    if (!session || !session.access_token) return null;
    if (!(await refreshIfNeeded())) return null;
    var r = await fetch(cfg.supabaseUrl + "/auth/v1/user", { headers: headers(true) });
    if (!r.ok) { session = null; localStorage.removeItem(KEY); return null; }
    return r.json();
  }

  function meta(u) {
    var m = (u && u.user_metadata) || {};
    return {
      name: m.full_name || m.name || (u && u.email ? u.email.split("@")[0] : "متابع"),
      avatar: m.avatar_url || m.picture || ""
    };
  }

  function renderAuth() {
    var a = $("commentAuth"), form = $("commentForm");
    if (user) {
      var m = meta(user);
      a.innerHTML = '<div class="comment"><div class="who">' +
        (/^https:\/\//.test(m.avatar) ? '<img src="' + esc(m.avatar) + '" alt="">' : "") +
        "<b>" + esc(m.name) + '</b><small>متابع</small>' +
        '<button class="btn alt" id="commentLogout" type="button">خروج</button></div></div>';
      form.hidden = false;
      $("commentLogout").onclick = async function () {
        try { await fetch(cfg.supabaseUrl + "/auth/v1/logout", { method: "POST", headers: headers(true) }); } catch (e) {}
        session = null; user = null; localStorage.removeItem(KEY);
        renderAuth(); loadMine();
      };
    } else {
      a.innerHTML = '<button class="btn" id="googleLogin" type="button">تسجيل الدخول بقوقل</button>' +
        "<p><small>الدخول للتعليقات والملاحظات فقط.</small></p>";
      form.hidden = true;
      $("googleLogin").onclick = function () {
        location.href = cfg.supabaseUrl + "/auth/v1/authorize?provider=google&redirect_to=" +
          encodeURIComponent(siteUrl());
      };
    }
  }

  function commentHtml(c, statusLabel) {
    var d = c.created_at ? new Date(c.created_at).toLocaleDateString("ar-EG") : "";
    return '<div class="comment"><div class="who">' +
      (/^https:\/\//.test(c.avatar_url || "") ? '<img src="' + esc(c.avatar_url) + '" alt="" loading="lazy">' : "") +
      "<b>" + esc(c.display_name || "متابع") + "</b><small>" + esc(d) +
      (statusLabel ? " · " + esc(statusLabel) : "") + "</small></div><p>" + esc(c.body) + "</p></div>";
  }

  async function loadApproved() {
    var list = $("commentsList");
    try {
      var r = await fetch(cfg.supabaseUrl +
        "/rest/v1/site_comments?select=display_name,avatar_url,body,created_at&status=eq.approved&order=created_at.desc&limit=50",
        { headers: headers(false) });
      if (!r.ok) throw new Error(r.status);
      var rows = await r.json();
      list.innerHTML = rows.length ? rows.map(function (c) { return commentHtml(c, ""); }).join("")
        : "<p>لا توجد تعليقات منشورة بعد. كن أول من يعلّق.</p>";
    } catch (e) {
      list.innerHTML = "<p>التعليقات غير متاحة حالياً.</p>";
    }
  }

  async function loadMine() {
    var mine = $("myComments");
    if (!user) { mine.innerHTML = ""; return; }
    try {
      var r = await fetch(cfg.supabaseUrl +
        "/rest/v1/site_comments?select=display_name,avatar_url,body,status,created_at&user_id=eq." +
        encodeURIComponent(user.id) + "&order=created_at.desc&limit=20",
        { headers: headers(true) });
      if (!r.ok) { mine.innerHTML = ""; return; }
      var rows = (await r.json()).filter(function (c) { return c.status !== "approved"; });
      var labels = { pending: "قيد المراجعة", rejected: "لم يُنشر" };
      mine.innerHTML = rows.length
        ? "<h3 style=\"margin-top:14px\">تعليقاتك</h3>" + rows.map(function (c) { return commentHtml(c, labels[c.status] || c.status); }).join("")
        : "";
    } catch (e) { mine.innerHTML = ""; }
  }

  $("commentForm").onsubmit = async function (e) {
    e.preventDefault();
    var msg = $("commentMsg"), btn = $("commentSend");
    var body = $("commentBody").value.trim();
    if (!user) { msg.textContent = "سجّل دخولك بقوقل أولاً."; return; }
    if (body.length < 2) { msg.textContent = "اكتب تعليقاً أطول قليلاً."; return; }
    if (body.length > 1000) { msg.textContent = "التعليق طويل، الحد 1000 حرف."; return; }
    var last = Number(localStorage.getItem("bashmohandes_last_comment") || 0);
    if (Date.now() - last < 30000) { msg.textContent = "انتظر قليلاً قبل إرسال تعليق آخر."; return; }
    btn.disabled = true; msg.textContent = "جارٍ الإرسال…";
    try {
      await refreshIfNeeded();
      var m = meta(user);
      var r = await fetch(cfg.supabaseUrl + "/rest/v1/site_comments", {
        method: "POST",
        headers: Object.assign(headers(true), { Prefer: "return=representation" }),
        body: JSON.stringify({
          user_id: user.id, display_name: m.name,
          avatar_url: /^https:\/\//.test(m.avatar) ? m.avatar : null,
          body: body, status: "pending"
        })
      });
      if (!r.ok) throw new Error(r.status);
      localStorage.setItem("bashmohandes_last_comment", String(Date.now()));
      $("commentBody").value = "";
      msg.textContent = "وصل تعليقك، وسيظهر بعد مراجعة إدارة الموقع.";
      loadMine();
    } catch (err) {
      msg.textContent = "تعذر إرسال التعليق حالياً. حاول مرة أخرى.";
    } finally { btn.disabled = false; }
  };

  (async function init() {
    user = await loadUser();
    renderAuth();
    loadApproved();
    loadMine();
  })();
})();
