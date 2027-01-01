import { useState } from 'preact/hooks';
import { signal, computed } from '@preact/signals';
import type { GameRoute } from '../../games/routes';
import { parseRoomLink } from '../platform/link';

/** App-level screens (shared by every game). */
export type CoreRoute = { name: 'menu' } | { name: 'games' } | { name: 'settings' } | { name: 'news' } | { name: 'versions' };

/**
 * Every screen in the app. Game routes are namespaced `<gameId>/<screen>`
 * (e.g. `spy/setup`) so games never collide; see src/games/routes.ts.
 */
export type Route = CoreRoute | GameRoute;

/** The bottom of the stack: the game menu. */
let root: Route = { name: 'menu' };

export function setRootRoute(r: Route): void {
  root = r;
}

/**
 * Screen stack + one "trap" history entry. While we are deeper than the home
 * screen, a single extra history entry exists; the browser / Android back
 * button consumes it, we handle the back in-app and re-arm the trap. On the
 * home screen there is no trap, so back leaves the app as users expect.
 * Capacitor later: call `goBack()` from the hardware back-button listener.
 */
export const stack = signal<Route[]>([root]);
export const route = computed(() => stack.value[stack.value.length - 1]!);
/** Direction of the last navigation, for transitions. */
export const navDir = signal<'fwd' | 'back' | 'none'>('none');

/**
 * How far down each screen of the stack was when another one opened over it, by its depth. «Back» finds a
 * list where it was left; a screen that is opened anew begins at its top.
 */
const places: number[] = [];
/** Between a step back and the moment the screen under it is drawn. */
let returning = false;

/** The new screen is on the page (app.tsx): how far down it belongs. */
export function arrive(): number {
  const y = returning ? (places[stack.peek().length - 1] ?? 0) : 0;
  returning = false;
  return y;
}

/** Small state of a screen (what was typed into its search, which sheet was open) that «back» finds as well: `<depth>:<name>`. */
const kept = new Map<string, unknown>();

/**
 * `useState` for a screen that others open over: the value is there again on «back», and gone when the
 * screen is opened anew.
 */
export function useKept<T>(name: string, initial: T): [T, (v: T) => void] {
  const [key] = useState(() => `${stack.peek().length}:${name}`);
  const [value, set] = useState<T>(() => (returning && kept.has(key) ? (kept.get(key) as T) : initial));
  kept.set(key, value);
  return [value, set];
}

type Guard = () => boolean;
let guard: Guard | null = null;
let trapped = false;
let ignoreNextPop = false;
let waitingForLoad = false;

/** While set, the guard decides whether a back gesture may leave the screen. Return true to allow. */
export function setBackGuard(fn: Guard | null): void {
  guard = fn;
}

/**
 * Open sheets/dialogs. Back (system button, Escape, in-app) closes the topmost
 * layer first, before it ever leaves a screen.
 */
/** A layer's close() returns false if it had in fact already closed (its cleanup hasn't run yet). */
const layers: Array<() => boolean> = [];

let layerClosedAt = -Infinity;

/** performance.now() of the last sheet/dialog closing (guards against a double tap landing behind it). */
export function lastLayerClosedAt(): number {
  return layerClosedAt;
}

/** A sheet or a dialog is open. */
export const layersOpen = (): boolean => layers.length > 0;

export function pushLayer(close: () => boolean): () => void {
  layers.push(close);
  syncTrap();
  return () => {
    const i = layers.lastIndexOf(close);
    if (i !== -1) layers.splice(i, 1);
    layerClosedAt = performance.now();
    // Let a closing layer settle before deciding whether the trap is still needed.
    queueMicrotask(syncTrap);
  };
}

function closeTopLayer(): boolean {
  while (layers.length) {
    const top = layers.pop()!;
    if (top()) return true; // closed a really open layer
  }
  return false;
}

function syncTrap(): void {
  // A history.back() of ours is still on its way: an entry pushed now would be stepped off with it,
  // and the next back press would leave the app. The popstate handler syncs once it has landed.
  if (ignoreNextPop) return;
  const deep = stack.value.length > 1 || layers.length > 0;
  if (deep && !trapped) {
    // Firefox adds no entry while the page is loading (a room link opens right on a deep screen).
    if (document.readyState !== 'complete') {
      if (waitingForLoad) return;
      waitingForLoad = true;
      const armed = () => {
        waitingForLoad = false;
        syncTrap();
      };
      window.addEventListener('load', () => setTimeout(armed), { once: true });
      return;
    }
    history.pushState({ shpyhun: 'trap' }, '');
    trapped = true;
  } else if (!deep && trapped) {
    trapped = false;
    ignoreNextPop = true;
    history.back();
  }
}

/** Where we already are: the second of two taps that came before the screen could change. */
const sameRoute = (a: Route, b: Route): boolean => a.name === b.name && JSON.stringify(a) === JSON.stringify(b);

export function navigate(r: Route): void {
  if (sameRoute(route.value, r)) return;
  places[stack.value.length - 1] = window.scrollY;
  returning = false;
  navDir.value = 'fwd';
  stack.value = [...stack.value, r];
  syncTrap();
}

/** Replace the current screen. */
export function replace(r: Route): void {
  returning = false;
  navDir.value = 'fwd';
  stack.value = [...stack.value.slice(0, -1), r];
  syncTrap();
}

/** Jump to `r`: back to it if it is in the stack, otherwise home → r. */
export function resetTo(r: Route): void {
  returning = true;
  navDir.value = 'back';
  const i = stack.value.findIndex((x) => x.name === r.name);
  if (i !== -1) stack.value = [...stack.value.slice(0, i), r];
  else stack.value = r.name === root.name ? [r] : [root, r];
  syncTrap();
}

function popScreen(): void {
  if (stack.value.length <= 1) return;
  returning = true;
  navDir.value = 'back';
  stack.value = stack.value.slice(0, -1);
}

/** In-app back (header arrow, Escape, Capacitor back button). Respects the guard. */
export function goBack(): void {
  if (closeTopLayer()) return;
  if (stack.value.length <= 1) return;
  if (guard && !guard()) return;
  popScreen();
  syncTrap();
}

/**
 * Android hardware/gesture back inside the app. Returns false when there is
 * nothing left to go back to (home, no open layer): the caller then leaves the app.
 */
export function systemBack(): boolean {
  if (closeTopLayer()) return true;
  if (stack.value.length <= 1) return false;
  if (guard && !guard()) return true;
  popScreen();
  syncTrap();
  return true;
}

/**
 * Step off a history entry the browser added by itself (a room link opened over the running app).
 * Resolves once there; nothing on screen moves.
 */
export function dropEntry(): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(tm);
      window.removeEventListener('popstate', done);
      resolve();
    };
    const tm = setTimeout(() => {
      ignoreNextPop = false; // never hang on a browser that reports nothing
      done();
    }, 1000);
    window.addEventListener('popstate', done);
    ignoreNextPop = true;
    history.back();
  });
}

export function initNav(initial: Route[]): void {
  // The app puts every screen where it was left; the browser's own idea of it would come a moment later.
  history.scrollRestoration = 'manual';
  stack.value = initial.length ? initial : [root];
  trapped = false;
  // After a reload on a deep screen the browser still sits on our old trap entry: consume it,
  // otherwise the first back press on the home screen would do nothing.
  const st = history.state as { shpyhun?: string } | null;
  if (st && st.shpyhun === 'trap') {
    ignoreNextPop = true;
    history.back();
  }
  syncTrap();
  window.addEventListener('popstate', () => {
    // Not a back gesture: a room link was opened over the running app (src/room-link.ts).
    if (parseRoomLink(location.hash)) return;
    if (ignoreNextPop) {
      ignoreNextPop = false;
      syncTrap();
      return;
    }
    if (!trapped) return; // at home: the browser is leaving, let it
    trapped = false;
    if (!closeTopLayer() && !(guard && !guard())) popScreen();
    syncTrap();
  });
}
