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
import { initNav, layersOpen, route, setBackGuard, setRootRoute } from './core/ui/nav';
import { backGuardFor, GAMES, gamesHere, START_ROUTE } from './games/registry';
import { bootApp } from './boot';
import { newestVersion, registerServiceWorker } from './core/ui/sw-register';
import { liveRoom } from './core/state/join';
import { inNativeShell, nativeApi, requestPersistence } from './core/platform/platform';
import { otherPage } from './core/platform/tester';
import { inFrame, showFramed } from './core/platform/frame';
import { fetchRoom, openRoomLink, takeRoomLink, watchRoomLinks } from './room-link';
import { gamesPage, newsPage, newsStrip, settingsPage, shellNotice } from './core/screens/Menu';
import { FIELDS_MAX } from './core/logic/shelf';
import { newsWaits } from './core/state/news';
import { warmFonts } from './core/ui/type';
import { t } from './core/i18n';
import { REVIEW } from './i18n/languages';

async function start(): Promise<void> {
  // The page for the German review is made of frames (docs/concepts/24-german.md).
  if (inFrame() && !REVIEW) return showFramed();
  // A tester's page opens in the test version, everybody else's never does (core/platform/tester.ts).
  if (await otherPage(location.hash)) return;
  // The web version opens from its own copy; is there a newer one on the server?
  const newest = newestVersion(location.hash);
  // First of all: the room code must not stay in the address bar or the history.
  let link = takeRoomLink();
  if (inNativeShell()) {
    // The Android shell: back button, files, vibration, tablet scale. Browsers never execute this chunk.
    // Only the Android app updates itself, so the menu's notice about it comes with the shell too.
    await Promise.all([
      import('./core/platform/native').then((m) => m.initNative()).catch(() => {}),
      import('./core/screens/UpdateCard').then((m) => (shellNotice.view = m.UpdateNotice)).catch(() => {}),
    ]);
  }
  await bootApp();
  if (link) fetchRoom(link);
  await newest.hold();
  if (newest.go()) return;
  // An unfinished game is offered on its home screen ("Продовжити"), never
  // reopened straight onto a card.
  setRootRoute(START_ROUTE);
  initNav([START_ROUTE]);
  setBackGuard(() => backGuardFor(route.value)?.() ?? true);
  watchRoomLinks();
  link ??= (await nativeApi()?.links((l) => void openRoomLink(l)).catch(() => null)) ?? null;
  if (link) await openRoomLink(link);
  if (gamesHere().length > FIELDS_MAX) await gamesPage.load(); // it is the menu
  // Patch notes: the line on the menu is there from the first moment, or not at all.
  if (newsWaits.value && !REVIEW) await import('./core/news/strip').then((m) => (newsStrip.view = m.NewsStrip)).catch(() => {});
  render(<App />, document.getElementById('app')!);
  if (REVIEW) (await import('./review-hook')).offer();
  void loadGames();
  if (import.meta.env.DEV) {
    await Promise.all(GAMES.map((g) => g.load()));
    // Test hook for scripts/layout-sweep.mjs (dev server only): the app's own module instances.
    const [i18n, nav, store, engine, mstore, mengine] = await Promise.all([
      import('./core/i18n'),
      import('./core/ui/nav'),
      import('./games/spy/state/store'),
      import('./games/spy/logic/engine'),
      import('./games/mafia/state/store'),
      import('./games/mafia/logic/engine'),
    ]);
    (window as unknown as { __shpyhun: unknown }).__shpyhun = { i18n, nav, store, engine, mstore, mengine };
    Object.assign((window as unknown as { __shpyhun: object }).__shpyhun, (await import('./games/bunker/dev')).devHook(), (await import('./games/tlumach/dev')).devHook(), (await import('./games/artist/dev')).devHook(), (await import('./games/telephone/dev')).devHook(), (await import('./games/justone/dev')).devHook(), (await import('./games/codenames/dev')).devHook(), (await import('./games/balderdash/dev')).devHook(), (await import('./games/fibs/dev')).devHook());
  }
  requestPersistence();
  registerServiceWorker(nothingGoesOn);
}

/** Only the menu is open, so a newer version of the page may take its place: it opens on the menu too. */
const nothingGoesOn = (): boolean => route.value.name === START_ROUTE.name && !liveRoom() && !layersOpen();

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
  await idle();
  await gamesPage.load();
  await settingsPage.load();
  if (newsWaits.value) await newsPage.load();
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
