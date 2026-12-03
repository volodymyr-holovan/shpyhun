import { signal, computed } from '@preact/signals';
import type { GameRoute } from '../../games/routes';

/** App-level screens (shared by every game). */
export type CoreRoute = { name: 'settings' };

/**
 * Every screen in the app. Game routes are namespaced `<gameId>/<screen>`
 * (e.g. `spy/setup`) so games never collide; see src/games/routes.ts.
 */
export type Route = CoreRoute | GameRoute;

/** The bottom of the stack: today the single game's home, later the game menu. */
let root: Route = { name: 'spy/home' };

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

type Guard = () => boolean;
let guard: Guard | null = null;
let trapped = false;
let ignoreNextPop = false;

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
  const deep = stack.value.length > 1 || layers.length > 0;
  if (deep && !trapped) {
    history.pushState({ shpyhun: 'trap' }, '');
    trapped = true;
  } else if (!deep && trapped) {
    trapped = false;
    ignoreNextPop = true;
    history.back();
  }
}

export function navigate(r: Route): void {
  navDir.value = 'fwd';
  stack.value = [...stack.value, r];
  syncTrap();
}

/** Replace the current screen. */
export function replace(r: Route): void {
  navDir.value = 'fwd';
  stack.value = [...stack.value.slice(0, -1), r];
  syncTrap();
}

/** Jump to `r`: back to it if it is in the stack, otherwise home → r. */
export function resetTo(r: Route): void {
  navDir.value = 'back';
  const i = stack.value.findIndex((x) => x.name === r.name);
  if (i !== -1) stack.value = [...stack.value.slice(0, i), r];
  else stack.value = r.name === root.name ? [r] : [root, r];
  syncTrap();
}

function popScreen(): void {
  if (stack.value.length <= 1) return;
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

export function initNav(initial: Route[]): void {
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
    if (ignoreNextPop) {
      ignoreNextPop = false;
      return;
    }
    if (!trapped) return; // at home: the browser is leaving, let it
    trapped = false;
    if (!closeTopLayer() && !(guard && !guard())) popScreen();
    syncTrap();
  });
}
