/* Service worker: aplikacija radi bez interneta, a kad je mreža dostupna uvijek uzima svježe datoteke.
   Garmin i ostale tuđe adrese se ne diraju. */
const VERSION = '3.0.4';
const CACHE = 'plan-zagreb-v3-' + VERSION;
const FONT_CACHE = 'plan-zagreb-fonts-v1';
const CORE = [
  './', 'index.html', 'manifest.webmanifest',
  'css/style.css?v=' + VERSION,
  'js/data.js?v=' + VERSION, 'js/lib.js?v=' + VERSION, 'js/core.js?v=' + VERSION, 'js/charts.js?v=' + VERSION,
  'js/garmin.js?v=' + VERSION, 'js/ui.js?v=' + VERSION, 'js/train.js?v=' + VERSION, 'js/stats.js?v=' + VERSION,
  'js/well.js?v=' + VERSION, 'js/more.js?v=' + VERSION, 'js/app.js?v=' + VERSION,
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(CORE.map((u) => fetch(new Request(u, { cache: 'reload' })).then((r) => (r.ok ? c.put(u, r) : null)).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== FONT_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function timeout(ms) {
  return new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms));
}

// mreža prva (4 s), pa spremljena kopija
async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await Promise.race([fetch(req, { cache: 'no-cache' }), timeout(4000)]);
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = (await cache.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? await cache.match('index.html') : null);
    if (hit) return hit;
    throw err;
  }
}

// fontovi: iz spremišta odmah, osvježi u pozadini
async function staleWhileRevalidate(req) {
  const cache = await caches.open(FONT_CACHE);
  const hit = await cache.match(req);
  const net = fetch(req).then((r) => {
    if (r && (r.ok || r.type === 'opaque')) cache.put(req, r.clone());
    return r;
  }).catch(() => hit);
  return hit || net;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    e.respondWith(networkFirst(req));
  } else if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(staleWhileRevalidate(req));
  }
});
