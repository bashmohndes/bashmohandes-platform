const C='bashmohandes-final-v1';
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(['./','index.html','src/styles/tokens.css','src/structure.json','src/wisdoms.json','src/content-catalog.json','src/config.js','src/app.js','src/services/auth.js','src/services/exams.js','src/exam-catalog.json','src/services/payments.js','manifest.webmanifest','icon.svg','icon.svg']))));
self.addEventListener('fetch',e=>e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request))));
