/* Service worker template. vite.config.ts fills in VERSION and ASSETS at build time. */
const VERSION = '__VERSION__';
const ASSETS = __ASSETS__;
const CACHE = 'shpyhun-' + VERSION;

/**
 * Everything the app needs without a network. A file under assets/ has its content's hash in the name, so
 * one that the previous version already had is copied over: an update downloads only what has changed
 * (the narrator's recordings and the cards are most of the weight and rarely do).
 */
async function fill() {
  const cache = await caches.open(CACHE);
  const missing = [];
  for (const url of ASSETS) {
    const had = url.startsWith('./assets/') ? await caches.match(url) : undefined;
    if (had) await cache.put(url, had);
    else missing.push(new Request(url, { cache: 'reload' }));
  }
  await cache.addAll(missing);
}

self.addEventListener('install', (event) => {
  event.waitUntil(fill());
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
