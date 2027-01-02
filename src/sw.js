/* Service worker template. vite.config.ts fills in VERSION and ASSETS at build time. */
const VERSION = '__VERSION__';
/** When this version was built: the page asks, to tell its own copy from a newer one. */
const BUILD = __BUILD__;
const ASSETS = __ASSETS__;
/** The test version lives in a folder of the site (docs/RELEASING.md) with a copy of its own; neither touches the other's. */
const TEST = 'beta/';
const MINE = new URL('./', self.location.href).pathname.endsWith('/' + TEST) ? 'shpyhun-test-' : 'shpyhun-';
const CACHE = MINE + VERSION;
const isMine = (name) => name.startsWith(MINE) && (MINE === 'shpyhun-test-' || !name.startsWith('shpyhun-test-'));

/** The narrator's recordings, Mafia's portraits and the word lists of «Alias»: most of the weight, and the first screens do without them. */
const isMedia = (url) => /\.(?:m4a|webp)$|\/words-[^/]*\.js$/.test(url);

/**
 * Everything the app needs to run without a network. A file under assets/ has its content's hash in the
 * name, so one that the previous version already had is copied over: an update downloads only what has
 * changed. Media that is not here yet comes later, a file or two at a time (see `media`): fetched
 * together with the rest it kept a weak connection busy for the first half a minute, while the player
 * was already waiting for a game or a room.
 */
async function fill() {
  const cache = await caches.open(CACHE);
  const missing = [];
  await Promise.all(
    ASSETS.map(async (url) => {
      const had = url.startsWith('./assets/') ? await caches.match(url) : undefined;
      if (had) await cache.put(url, had);
      // A name with a hash never changes its content: what the page has just fetched is not fetched again.
      else if (!isMedia(url)) missing.push(url.startsWith('./assets/') ? url : new Request(url, { cache: 'reload' }));
    }),
  );
  await cache.addAll(missing);
}

let filling = null;

/** The rest of the offline copy. The page asks for it on every visit once it is quiet; a complete copy costs one look. */
async function media() {
  const cache = await caches.open(CACHE);
  const have = new Set((await cache.keys()).map((r) => r.url));
  const left = ASSETS.filter((url) => isMedia(url) && !have.has(new URL(url, self.location.href).href));
  const next = async () => {
    for (let url = left.shift(); url; url = left.shift()) await cache.add(new Request(url, { priority: 'low' }));
  };
  await Promise.all([next(), next()]);
}

/**
 * Where the browser knows how (Chromium), the page and its files come straight from the cache: waking a
 * service worker takes an old phone longer than drawing the menu. A miss goes to the network, as below.
 */
async function routes(event) {
  if (!event.addRoutes || typeof URLPattern === 'undefined') return;
  const base = new URL('./', self.location.href);
  const source = { cacheName: CACHE };
  try {
    await event.addRoutes([
      { condition: { urlPattern: new URLPattern({ protocol: base.protocol, hostname: base.hostname, port: base.port, pathname: base.pathname, search: '' }), requestMode: 'navigate' }, source },
      { condition: { urlPattern: new URLPattern({ protocol: base.protocol, hostname: base.hostname, port: base.port, pathname: base.pathname + 'assets/*', search: '' }) }, source },
    ]);
  } catch {
    /* an early version of the interface: the fetch handler does the same */
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(Promise.all([fill(), routes(event)]));
  // No skipWaiting here: swapping files under a running game could break it.
  // The page asks us to take over (core/ui/sw-register.ts) when it is safe.
});

/** Copies of older versions go, once no other page may still be running on one. */
async function prune() {
  const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  // (A copy that waits to take over is newer, not older.)
  if (pages.length > 1 || self.registration.waiting || self.registration.installing) return;
  const keys = await caches.keys();
  await Promise.all(keys.filter((k) => isMine(k) && k !== CACHE).map((k) => caches.delete(k)));
}

self.addEventListener('activate', (event) => {
  event.waitUntil(prune().then(() => self.clients.claim()));
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
  if (event.data === 'build') event.ports[0]?.postMessage(BUILD);
  if (event.data === 'media') {
    // A lost connection leaves the rest for the next visit.
    filling ??= media()
      .catch(() => {})
      .then(prune)
      .catch(() => {})
      .then(() => (filling = null));
    event.waitUntil(filling);
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith(new URL(TEST, self.location.href).pathname)) return;

  // The two pages beside the app.
  if (req.mode === 'navigate' && !/\/(?:privacy\.html|licenses\.txt)$/.test(url.pathname)) {
    // The page comes from here, so the game opens at once and offline. `?v=…`: that page has found out
    // that the server has a newer one (core/ui/sw-register.ts).
    const own = () => caches.open(CACHE).then((cache) => cache.match('./').then((hit) => hit || fetch(req)));
    event.respondWith(url.searchParams.has('v') ? fetch(url.href, { cache: 'no-cache' }).then((r) => (r.ok ? r : own()), own) : own());
    return;
  }
  // The question which version is current is for the server.
  if (url.pathname.endsWith('/version.json')) return;
  event.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
});
