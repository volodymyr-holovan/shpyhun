import { signal } from '@preact/signals';

/** True when a new version is installed and waiting. */
export const updateReady = signal(false);
let waiting: ServiceWorker | null = null;

/** The recordings and portraits are fetched for offline use this long after the start, out of the way of the game. */
const MEDIA_AFTER_MS = 8_000;

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD) return;
  if (!('serviceWorker' in navigator)) return;
  if (!/^https?:$/.test(location.protocol)) return; // file: — nothing to cache
  // Inside a native wrapper (Capacitor serves https://localhost) the assets ship with the app;
  // a service worker there would keep serving the old bundle after a store update.
  if ((window as unknown as { Capacitor?: unknown }).Capacitor) return;
  const go = () => {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then((reg) => {
        const check = (w: ServiceWorker | null) => {
          if (w && navigator.serviceWorker.controller) {
            waiting = w;
            updateReady.value = true;
          }
        };
        check(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          nw?.addEventListener('statechange', () => {
            if (nw.state === 'installed') check(nw);
          });
        });
      })
      .catch(() => {
        /* offline support is a bonus, never a blocker */
      });
    setTimeout(() => {
      navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage('media')).catch(() => {});
    }, MEDIA_AFTER_MS);
  };
  // Registering after the load event avoids competing with the first render; never miss it.
  if (document.readyState === 'complete') go();
  else window.addEventListener('load', go, { once: true });
}

/** Activate the waiting version and reload once it controls the page. */
export function applyUpdate(): void {
  if (!waiting) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  waiting.postMessage('skip-waiting');
}
