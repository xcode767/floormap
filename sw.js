// Offline support: keeps the app's own files on the device so it opens without internet.
// Bump VERSION whenever you change index.html so phones pick up the new version.
const VERSION = 'mfm-v42';
const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './images/hero.jpg',
  './images/pallets.jpg',
  './images/lumber.jpg',
  './images/rebar.jpg',
  './images/bricks.jpg',
  './images/pipes.jpg',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// QR libraries: fixed versions, so one saved copy lets labels and scanning work offline.
const LIBS = [
  'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js',
  'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js',
];

// Same-site files: try the network first (to get updates), fall back to the saved copy offline.
// Other sites (the AI library and the AI service) are never cached.
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (LIBS.includes(url.href)) {
    event.respondWith(caches.match(url.href).then(hit => hit || fetch(event.request).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(url.href, copy)); }
      return res;
    })));
    return;
  }
  if (url.pathname.startsWith('/api/')) return; // shared data is never kept in the page cache
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request)
      .then(res => {
        const copy = res.clone();
        caches.open(VERSION).then(c => c.put(event.request, copy));
        return res;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});
