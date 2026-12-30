/* Additive dynamic content for «باشمهندس».
   Static original content always remains; published database items are
   appended as extra cards. If the DB is empty/unreachable, nothing changes. */
(function () {
  var cfg = window.BASHMOHANDES_SITE || {};
  if (!cfg.supabaseUrl || !cfg.supabasePublishableKey) return;
  var headers = { apikey: cfg.supabasePublishableKey, Authorization: "Bearer " + cfg.supabasePublishableKey };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function safeUrl(u) { return /^https?:\/\//i.test(u || "") ? u : ""; }
  var targets = { device: "devices", article: "articles", literary: "lit", project: "prog", link: "channels" };
  var headings = { device: "أجهزة مضافة", article: "مقالات مضافة", literary: "نصوص مضافة", project: "مشاريع مضافة", link: "روابط مضافة" };

  fetch(cfg.supabaseUrl + "/rest/v1/site_items?select=*&published=eq.true&order=sort.asc,created_at.desc", { headers: headers })
    .then(function (r) { return r.ok ? r.json() : []; })
    .then(function (items) {
      if (!Array.isArray(items) || !items.length) return;
      Object.keys(targets).forEach(function (type) {
        var list = items.filter(function (i) { return i.type === type; });
        var view = document.querySelector('[data-v="' + targets[type] + '"]');
        if (!list.length || !view) return;
        var h = document.createElement("h2"); h.textContent = headings[type]; view.appendChild(h);
        var grid = document.createElement("div"); grid.className = "grid";
        list.forEach(function (i) {
          var url = safeUrl(i.url) || safeUrl(i.file_url);
          var card = document.createElement(url ? "a" : "div");
          card.className = "card";
          if (url) { card.href = url; card.target = "_blank"; card.rel = "noopener"; }
          card.innerHTML =
            (safeUrl(i.image_url) ? '<img src="' + esc(i.image_url) + '" alt="" style="width:100%;border-radius:12px;margin-bottom:8px" loading="lazy">' : "") +
            "<h3>" + esc(i.title) + "</h3>" +
            (i.body ? "<p>" + esc(i.body) + "</p>" : "") +
            (url ? '<span class="btn">افتح</span>' : "");
          grid.appendChild(card);
        });
        view.appendChild(grid);
      });
    }).catch(function () { /* static content remains */ });

  fetch(cfg.supabaseUrl + "/rest/v1/site_texts?select=key,value", { headers: headers })
    .then(function (r) { return r.ok ? r.json() : []; })
    .then(function (rows) {
      if (!Array.isArray(rows)) return;
      var t = {}; rows.forEach(function (r) { t[r.key] = r.value; });
      if (t.hero_title) { var h1 = document.querySelector(".hero h1"); if (h1) h1.textContent = t.hero_title; }
      if (t.hero_text) { var hp = document.querySelector(".hero p"); if (hp) hp.textContent = t.hero_text; }
      if (t.about_text) { var ap = document.querySelector('[data-v="about"] .panel p'); if (ap) ap.textContent = t.about_text; }
      if (t.app_url && safeUrl(t.app_url)) {
        var dl = document.getElementById("dl");
        if (dl) { dl.disabled = false; dl.onclick = function () { location.href = t.app_url; }; }
        document.querySelectorAll(".status").forEach(function (e) {
          e.textContent = "أحدث إصدار " + (t.app_version || "") + (t.app_size ? "، الحجم " + t.app_size : "") + (t.app_date ? "، تحديث " + t.app_date : "");
        });
      }
    }).catch(function () { /* static content remains */ });
})();
