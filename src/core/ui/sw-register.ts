/**
 * The web version keeps a copy of itself (src/sw.js) and opens from it at once, also without a network.
 * This file sees to it that the copy is never an old one for long, and that nobody is asked about it:
 *
 * - while a page starts, it asks the server which build is current (version.json). A newer one is
 *   fetched and shown instead, before the menu is drawn or while nobody has touched it yet;
 * - a player who was quicker than that keeps the version they play in. The new one is put in place once
 *   the page is out of sight with nothing going on, or at the next start.
 *
 * Android and iOS apps never come here: their files ship with the app.
 */
import { flush } from '../state/storage';

/** This page's build: when it was made. vite.config.ts writes the same number into sw.js and version.json. */
const BUILD = Number(typeof document === 'undefined' ? 0 : document.querySelector('meta[name="build"]')?.getAttribute('content')) || 0;

/** The recordings, portraits and word lists are fetched for offline use this long after the start, out of the way of the game. */
const MEDIA_AFTER_MS = 8_000;
/** An untouched menu may still give way to a newer version this long after the start. */
const SWAP_WITHIN_MS = 4_000;
/** A start waits this long for the files of a version that it knows to be newer, rather than draw the old one. */
const HOLD_MS = 2_500;
/** A page that was out of sight for this long starts anew, as far as its version goes. */
const AWAY_MS = 10 * 60_000;
const ASK_MS = 5_000;
/** How long a room link waits to hear whether this version is current. */
const LINK_ASK_MS = 1_200;

const active = (): boolean =>
  import.meta.env.PROD &&
  'serviceWorker' in navigator &&
  /^https?:$/.test(location.protocol) &&
  // Inside a native wrapper (Capacitor serves https://localhost) a service worker would keep serving
  // the old files after a store update.
  !(window as unknown as { Capacitor?: unknown }).Capacitor;

let touched = false;
/** Nothing going on that a new page would interrupt; main.tsx says what that means. */
let idle: () => boolean = () => false;

/* ───────────── Which build is current ───────────── */

/** The server's build, or 0: no answer (no network, a login page of a hotel). */
async function serverBuild(): Promise<number> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), ASK_MS);
  try {
    const r = await fetch('./version.json', { cache: 'no-store', signal: stop.signal });
    const v = r.ok ? ((await r.json()) as { build?: unknown }) : null;
    return typeof v?.build === 'number' ? v.build : 0;
  } catch {
    return 0;
  } finally {
    clearTimeout(timer);
  }
}

/** Bring the files that the newer page starts with, so that going there is one step. */
async function fetchPage(build: number): Promise<boolean> {
  try {
    const r = await fetch(`./?v=${build}`, { cache: 'reload' });
    const html = r.ok ? await r.text() : '';
    // A server that is halfway through a release may still hand out the old page.
    if (Number(/<meta name="build" content="(\d+)"/.exec(html)?.[1]) !== build) return false;
    const files = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]!);
    const got = await Promise.all(files.map((f) => fetch(f).then((x) => x.ok && x.arrayBuffer().then(() => true))));
    return files.length > 0 && got.every(Boolean);
  } catch {
    return false;
  }
}

const TRIED = 'shpyhun.build';
/** One try per build and tab: whatever goes wrong, a page never goes round in circles. */
function firstTry(build: number): boolean {
  try {
    if (sessionStorage.getItem(TRIED) === String(build)) return false;
    sessionStorage.setItem(TRIED, String(build));
    return true;
  } catch {
    return false;
  }
}

/** The page that starts now: is there a newer one, and is it here? */
export interface Newest {
  /**
   * Resolves when the start may draw: at once, unless a newer version is on its way. A room link waits for
   * the answer too: it needs the network anyway, and a room is best joined with the version it is played in.
   */
  hold(): Promise<void>;
  /** Go there, if there is something to go to. True: the page is being replaced. */
  go(): boolean;
}

/** Called first thing in a start. `hash`: the room link this page was opened with, to be handed on. */
export function newestVersion(hash: string): Newest {
  if (location.search.includes('v=')) history.replaceState(history.state, '', location.pathname + location.hash);
  // Without a service worker the page has come from the server a moment ago.
  if (!active() || !navigator.serviceWorker.controller || !BUILD) return { hold: async () => {}, go: () => false };
  const startedAt = Date.now();
  let newer = 0;
  let ready = false;
  let gone = false;
  const mark = () => (touched = true);
  for (const e of ['pointerdown', 'keydown'] as const) window.addEventListener(e, mark, { capture: true, once: true });
  const asked = serverBuild();
  const fetching = (async () => {
    const build = await asked;
    if (build <= BUILD || !firstTry(build)) return;
    newer = build;
    ready = await fetchPage(build);
    if (ready && !touched && idle() && Date.now() - startedAt < SWAP_WITHIN_MS) go();
  })();
  function go(): boolean {
    if (!ready || gone || document.visibilityState === 'hidden') return gone;
    gone = true;
    // No history entry; the room's code stays behind the #, which is never sent.
    location.replace(`${location.pathname}?v=${newer}${hash}`);
    return true;
  }
  return {
    hold: async () => {
      if (hash) await Promise.race([asked, new Promise((r) => setTimeout(r, LINK_ASK_MS))]);
      if (newer) await Promise.race([fetching, new Promise((r) => setTimeout(r, HOLD_MS))]);
    },
    go,
  };
}

/* ───────────── The offline copy ───────────── */

/** Which build a worker holds. */
function buildOf(w: ServiceWorker): Promise<number> {
  return new Promise((done) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = (e) => done(Number(e.data) || 0);
    w.postMessage('build', [ch.port2]);
    setTimeout(() => done(0), 3_000);
  });
}

let waiting: ServiceWorker | null = null;

/** A complete newer copy is here. This very version: it takes over at once. A newer one: when nobody looks. */
async function arrived(w: ServiceWorker | null): Promise<void> {
  if (!w || !navigator.serviceWorker.controller) return;
  waiting = w;
  if ((await buildOf(w)) <= BUILD) w.postMessage('skip-waiting');
  else if (document.visibilityState === 'hidden') replaceUnseen();
}

/** The page is out of sight and nothing goes on in it: the new version takes its place. */
function replaceUnseen(): void {
  if (!waiting || !idle()) return;
  const w = waiting;
  waiting = null;
  flush();
  navigator.serviceWorker.addEventListener('controllerchange', () => idle() && location.reload(), { once: true });
  w.postMessage('skip-waiting');
}

export function registerServiceWorker(isIdle: () => boolean): void {
  if (!active()) return;
  idle = isIdle;
  const go = () => {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then((reg) => {
        void arrived(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          nw?.addEventListener('statechange', () => nw.state === 'installed' && void arrived(nw));
        });
        let hiddenAt = 0;
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'hidden') {
            hiddenAt = Date.now();
            replaceUnseen();
          } else if (Date.now() - hiddenAt >= AWAY_MS) void reg.update().catch(() => {});
        });
      })
      .catch(() => {
        /* offline support is a bonus, never a blocker */
      });
    setTimeout(() => {
      navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage('media')).catch(() => {});
    }, MEDIA_AFTER_MS);
  };
  // A part of this version is gone from here and from the server (a release came while the page was
  // open): only the new version can go on. Everything the player had is saved.
  window.addEventListener('vite:preloadError', () => {
    void serverBuild().then((build) => {
      if (build <= BUILD || !firstTry(build)) return;
      flush();
      location.replace(`${location.pathname}?v=${build}`);
    });
  });
  // Registering after the load event avoids competing with the first render; never miss it.
  if (document.readyState === 'complete') go();
  else window.addEventListener('load', go, { once: true });
}
