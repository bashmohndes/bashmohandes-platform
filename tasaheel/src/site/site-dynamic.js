/* lit-parts-v2. Additive dynamic content for «باشمهندس».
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

  var litCategories = ["thoughts", "poetry", "essays", "quotes", "novels"];
  /* Written literary texts may be split into numbered parts, encoded in
     body with a marker line by the admin. The marker is never shown. */
  var PART_MARKER = "<!--bashmohndes-part-->";
  var partOrdinals = ["الأول","الثاني","الثالث","الرابع","الخامس","السادس","السابع","الثامن","التاسع","العاشر"];
  function partName(n) { return "الجزء " + (partOrdinals[n - 1] || n); }
  function parseParts(body) {
    var text = String(body || "");
    if (text.indexOf(PART_MARKER) === -1) return { intro: text.trim(), parts: [] };
    var segs = text.split(PART_MARKER).map(function (x) { return x.replace(/^\n+|\n+$/g, ""); });
    return { intro: segs[0].trim(), parts: segs.slice(1).filter(function (x) { return x.trim(); }) };
  }
  function bodyHtml(body) {
    var parsed = parseParts(body), html = "";
    if (parsed.intro) html += '<p style="white-space:pre-line">' + esc(parsed.intro) + "</p>";
    parsed.parts.forEach(function (part, idx) {
      html += "<details" + (idx === 0 ? " open" : "") + ' style="margin-top:10px"><summary style="cursor:pointer;font-weight:700">' +
        partName(idx + 1) + '</summary><p style="white-space:pre-line;margin-top:8px">' + esc(part.trim()) + "</p></details>";
    });
    return html;
  }
  function makeCard(i, novel) {
    var fileUrl = safeUrl(i.file_url), url = safeUrl(i.url);
    var card = document.createElement("div");
    card.className = "card";
    card.innerHTML =
      (safeUrl(i.image_url) ? '<img src="' + esc(i.image_url) + '" alt="" style="width:100%;border-radius:12px;margin-bottom:8px" loading="lazy">' : "") +
      "<h3>" + esc(i.title) + "</h3>" +
      (i.body ? bodyHtml(i.body) : "") +
      (fileUrl ? '<a class="btn" href="' + esc(fileUrl) + '" target="_blank" rel="noopener">' + (novel ? "فتح / تحميل الرواية" : "افتح الملف") + "</a>" : "") +
      (url ? '<a class="btn" href="' + esc(url) + '" target="_blank" rel="noopener">افتح</a>' : "");
    return card;
  }
  function appendSection(view, heading, list, novel) {
    if (!view || !list.length) return;
    var h = document.createElement("h2"); h.textContent = heading; view.appendChild(h);
    var grid = document.createElement("div"); grid.className = "grid";
    list.forEach(function (i) { grid.appendChild(makeCard(i, novel)); });
    view.appendChild(grid);
  }

  fetch(cfg.supabaseUrl + "/rest/v1/site_items?select=*&published=eq.true&order=sort.asc,created_at.desc", { headers: headers })
    .then(function (r) { return r.ok ? r.json() : []; })
    .then(function (items) {
      if (!Array.isArray(items) || !items.length) return;
      Object.keys(targets).forEach(function (type) {
        if (type === "literary") return;
        var list = items.filter(function (i) { return i.type === type; });
        appendSection(document.querySelector('[data-v="' + targets[type] + '"]'), headings[type], list, false);
      });
      var lit = items.filter(function (i) { return i.type === "literary"; });
      // Categorised texts go inside their own literary section; novels to the library.
      litCategories.forEach(function (cat) {
        var list = lit.filter(function (i) { return i.category === cat; });
        if (!list.length) return;
        if (cat === "novels") {
          var empty = document.getElementById("libraryEmpty");
          if (empty) empty.hidden = true;
          appendSection(document.querySelector('[data-v="library"]'), "رواياتي", list, true);
          return;
        }
        var box = document.querySelector('[data-lit-cat="' + cat + '"] .lit-items');
        var placeholder = document.querySelector('[data-lit-cat="' + cat + '"] .lit-empty');
        if (!box) return;
        if (placeholder) placeholder.hidden = true;
        list.forEach(function (i) { box.appendChild(makeCard(i, false)); });
      });
      // Older texts without a category stay visible under «نصوص مضافة».
      var uncategorised = lit.filter(function (i) { return litCategories.indexOf(i.category) === -1; });
      appendSection(document.querySelector('[data-v="lit"]'), headings.literary, uncategorised, false);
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
