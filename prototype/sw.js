/* ConstructFlow service worker: app shell cached so the app opens with no signal. */
const VERSION = 'cf-proto-v61';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/data.js', './js/i18n.js', './js/gfx.js', './js/xlsx.js', './js/docs.js', './js/app.js',
  './icons/icon.svg', './icons/favicon.svg', './icons/favicon.ico', './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png',
  './img/site-p1.jpg', './img/site-p2.jpg', './img/site-p3.jpg', './img/site-p4.jpg', './img/splash.jpg',
  './img/g-plaster2.jpg', './img/g-mixing.jpg', './img/g-walls.jpg', './img/g-mixer.jpg', './img/g-rebar.jpg', './img/g-beams.jpg', './img/g-basement.jpg', './img/g-trenches.jpg', './img/g-excavation.jpg', './img/g-finished.jpg', './img/g-entrance.jpg', './img/g-nearly.jpg',
  './img/mat-wood.jpg', './img/mat-bricks.jpg', './img/mat-cement.jpg', './img/mat-steel.jpg', './img/mat-m40.jpg', './img/mat-m20.jpg', './img/mat-blocks.jpg', './img/mat-tiles.jpg',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Google Fonts: cache as they are used
  if (url.hostname.endsWith('googleapis.com') || url.hostname.endsWith('gstatic.com')) {
    e.respondWith(caches.open(VERSION).then(async (c) => {
      const hit = await c.match(req); if (hit) return hit;
      try { const res = await fetch(req); c.put(req, res.clone()); return res; } catch (err) { return hit || Response.error(); }
    }));
    return;
  }
  if (url.origin !== location.origin) return;
  // app shell: network first (so edits show up), cache as fallback when offline
  e.respondWith(fetch(req).then((res) => {
    const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html'))));
});
