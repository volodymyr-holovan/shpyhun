/* Service worker template. vite.config.ts fills in VERSION and ASSETS at build time. */
const VERSION = '__VERSION__';
const ASSETS = __ASSETS__;
const CACHE = 'shpyhun-' + VERSION;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))));
  // No skipWaiting here: swapping files under a running game could break it.
  // The page asks us to take over (see 'skip-waiting') when it is safe.
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('shpyhun-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    // App shell: always the cached index, so the game opens offline.
    event.respondWith(
      caches.open(CACHE).then((cache) => cache.match('./').then((hit) => hit || fetch(req))),
    );
    return;
  }
  event.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
});
