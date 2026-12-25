// Core styles first: every game's CSS (imported by its index) builds on them.
import './core/styles/fonts.css';
import './core/styles/tokens.css';
import './core/styles/base.css';
import './core/styles/components.css';
import './core/styles/pages.css';
import './core/styles/stage.css';
import './core/styles/menu.css';
import './core/styles/home.css';
import { render } from 'preact';
import { App } from './app';
import { initNav, route, setBackGuard, setRootRoute } from './core/ui/nav';
import { backGuardFor, GAMES, START_ROUTE } from './games/registry';
import { bootApp } from './boot';
import { registerServiceWorker } from './core/ui/sw-register';
import { inNativeShell, nativeApi, requestPersistence } from './core/platform/platform';
import { inFrame, showFramed } from './core/platform/frame';
import { openRoomLink, takeRoomLink, watchRoomLinks } from './room-link';
import { warmFonts } from './core/ui/slab';
import { t } from './core/i18n';

async function start(): Promise<void> {
  if (inFrame()) return showFramed();
  // First of all: the room code must not stay in the address bar or the history.
  let link = takeRoomLink();
  if (inNativeShell()) {
    // The Android shell: back button, files, vibration, tablet scale. Browsers never execute this chunk.
    await import('./core/platform/native').then((m) => m.initNative()).catch(() => {});
  }
  await bootApp();
  // An unfinished game is offered on its home screen ("Продовжити"), never
  // reopened straight onto a card.
  setRootRoute(START_ROUTE);
  initNav([START_ROUTE]);
  setBackGuard(() => backGuardFor(route.value)?.() ?? true);
  watchRoomLinks();
  link ??= (await nativeApi()?.links((l) => void openRoomLink(l)).catch(() => null)) ?? null;
  if (link) await openRoomLink(link);
  render(<App />, document.getElementById('app')!);
  void loadGames();
  if (import.meta.env.DEV) {
    await Promise.all(GAMES.map((g) => g.load()));
    // Test hook for scripts/layout-sweep.mjs (dev server only): the app's own module instances.
    const [nav, store, engine, mstore, mengine] = await Promise.all([
      import('./core/ui/nav'),
      import('./games/spy/state/store'),
      import('./games/spy/logic/engine'),
      import('./games/mafia/state/store'),
      import('./games/mafia/logic/engine'),
    ]);
    (window as unknown as { __shpyhun: unknown }).__shpyhun = { nav, store, engine, mstore, mengine };
    Object.assign((window as unknown as { __shpyhun: object }).__shpyhun, (await import('./games/bunker/dev')).devHook(), (await import('./games/tlumach/dev')).devHook(), (await import('./games/artist/dev')).devHook());
  }
  requestPersistence();
  registerServiceWorker();
}

/** The type and the games' screens (core/ui/lazy-game.tsx), one at a time while the phone has nothing else to do. */
async function loadGames(): Promise<void> {
  const idle = () =>
    new Promise<void>((r) => {
      if (window.requestIdleCallback) window.requestIdleCallback(() => r(), { timeout: 1500 });
      else setTimeout(r, 200); // Safari
    });
  await idle();
  await warmFonts();
  for (const g of GAMES) {
    await idle();
    await g.load();
  }
}

/** Last resort: never leave a blank screen. Built with DOM APIs, no innerHTML. */
function showFatal(): void {
  const root = document.getElementById('app');
  if (!root) return;
  root.textContent = '';
  const box = document.createElement('div');
  box.className = 'fatal';
  const p = document.createElement('p');
  p.textContent = t('core.common.fatalError');
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = t('core.common.reload');
  b.addEventListener('click', () => location.reload());
  box.append(p, b);
  root.append(box);
}

start().catch(showFatal);
