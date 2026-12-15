// EduLaunch service worker: when the network is down, a page opens to a short offline notice instead of the
// browser's error. Nothing a student sees after logging in is cached (results, profile, answers), so no personal
// data stays on the device; only the offline notice and the app icons are kept.
const CACHE = 'edulaunch-v1';
const OFFLINE = '/offline.html';
const KEEP = [OFFLINE, '/pwa/icon-192.png', '/brand/logo.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(KEEP)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE)));
    return;
  }
  const url = new URL(request.url);
  if (url.origin === self.location.origin && KEEP.includes(url.pathname)) {
    event.respondWith(caches.match(request).then((hit) => hit ?? fetch(request)));
  }
});
