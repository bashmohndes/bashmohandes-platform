// علومك service worker v16 — منظومة علومك مراحل 1-3 (3.4) — مراجع الكليات والأقسام (حزم محتوى تعمل دون اتصال) — network-first so updates appear immediately.
// On upgrade from an old cache-first SW: install precaches fresh files
// (cache:'reload' bypasses HTTP cache), skipWaiting takes over without
// waiting for clients to close, activate purges every old cache, claims
// clients and reloads them once so the new UI shows on first launch.
const C = 'oloumak-v16';
const ASSETS = ['./', 'index.html', 'src/styles/tokens.css', 'src/structure.json',
  'src/wisdoms.json', 'src/content-catalog.json', 'src/config.js', 'src/app.js',
  'src/services/auth.js', 'src/services/exams.js', 'src/exam-catalog.json',
  'src/services/payments.js', 'src/encyclopedia.js', 'src/owner-access.js',
  'src/curriculum.js', 'src/curriculum/validator.js', 'src/library.js',
  'src/library/validator.js', 'src/library/classification.json',
  'src/library/registry.json', 'src/library/exams-biomedical.json', 'src/curriculum/index.json',
  'src/curriculum/framework.json', 'src/curriculum/biomedical-lessons-core.json',
  'src/curriculum/biomedical-lessons-beyond.json',
  'src/curriculum/biomedical-projects-placement.json',
  'src/encyclopedia-sources.json', 'src/encyclopedia-medical.json',
  'src/encyclopedia-engineering.json', 'src/encyclopedia-humanities.json',
  'manifest.webmanifest', 'icon.svg',
  'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(C);
    await Promise.all(ASSETS.map(async url => {
      try {
        const res = await fetch(new Request(url, { cache: 'reload' }));
        if (res.ok) await cache.put(url, res);
      } catch (_) { /* offline install: runtime caching will fill in */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    const old = keys.filter(k => k !== C);
    await Promise.all(old.map(k => caches.delete(k)));
    await self.clients.claim();
    if (old.length) {
      // Reload open pages once so they stop running the old cached UI.
      // Fire-and-forget: awaiting navigate() inside activate can deadlock
      // the navigation it is trying to start.
      const clients = await self.clients.matchAll({ type: 'window' });
      clients.forEach(c => { c.navigate(c.url).catch(() => {}); });
    }
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith((async () => {
    try {
      const fresh = await fetch(req);
      if (fresh.ok) {
        const cache = await caches.open(C);
        cache.put(req, fresh.clone()).catch(() => {});
      }
      return fresh;
    } catch (_) {
      const hit = await caches.match(req, { cacheName: C });
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const shell = await caches.match('index.html', { cacheName: C });
        if (shell) return shell;
      }
      throw _;
    }
  })());
});
