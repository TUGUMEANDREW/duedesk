/* DueDesk offline cache. Only used when DueDesk is served from a web address (https). */
const VERSION = 'duedesk-3.8.1';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'js/00-util.js', 'js/05-merge.js', 'js/06-sync-rules.js', 'js/10-store.js', 'js/14-procedure.js', 'js/15-sample.js', 'js/20-model.js', 
  'js/25-score.js', 'js/26-recur.js', 'js/30-ui.js', 'js/32-parts.js', 'js/34-attach.js', 'js/36-sky.js', 'js/40-views.js', 'js/42-today.js', 'js/50-routines.js', 'js/52-insights.js', 'js/55-settings.js', 'js/56-app-update.js', 'js/57-accounts.js', 'js/58-collect.js', 'js/59-link.js', 'js/60-dialogs.js', 'js/61-sync.js', 'js/70-guide.js', 'js/90-main.js', 'icons/icon-192.png', 
  'icons/icon-512.png', 'icons/icon-maskable-512.png', 'fonts/dm-sans-latin-wght-normal.woff2', 'fonts/figtree-latin-wght-normal.woff2', 
  'fonts/fraunces-latin-wght-normal.woff2', 'fonts/geist-latin-wght-normal.woff2', 'fonts/hanken-grotesk-latin-wght-normal.woff2', 
  'fonts/ibm-plex-mono-latin-400-normal.woff2', 'fonts/ibm-plex-mono-latin-500-normal.woff2', 'fonts/ibm-plex-sans-condensed-latin-500-normal.woff2', 
  'fonts/ibm-plex-sans-condensed-latin-600-normal.woff2', 'fonts/ibm-plex-sans-latin-400-italic.woff2', 'fonts/ibm-plex-sans-latin-400-normal.woff2', 
  'fonts/ibm-plex-sans-latin-500-normal.woff2', 'fonts/ibm-plex-sans-latin-600-normal.woff2', 'fonts/ibm-plex-serif-latin-500-normal.woff2', 
  'fonts/ibm-plex-serif-latin-600-normal.woff2', 'fonts/instrument-sans-latin-wght-normal.woff2', 'fonts/inter-latin-wght-normal.woff2', 
  'fonts/lexend-latin-wght-normal.woff2', 'fonts/manrope-latin-wght-normal.woff2', 'fonts/nunito-sans-latin-wght-normal.woff2', 
  'fonts/onest-latin-wght-normal.woff2', 'fonts/plus-jakarta-sans-latin-wght-normal.woff2', 'fonts/public-sans-latin-wght-normal.woff2', 
  'fonts/source-sans-3-latin-wght-normal.woff2', 'fonts/source-serif-4-latin-wght-normal.woff2'];
self.addEventListener('install', (ev) => { ev.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (ev) => { ev.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (ev) => {
  const req = ev.request; if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  ev.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => { if (res && res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); } return res; }).catch(() => caches.match('index.html'))));
});
