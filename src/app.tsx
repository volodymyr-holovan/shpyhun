import { useEffect, useLayoutEffect } from 'preact/hooks';
import { arrive, route, goBack, stack, type Route } from './core/ui/nav';
import { Toasts } from './core/ui/components';
import { gamesPage, MenuScreen, newsPage, settingsPage } from './core/screens/Menu';
import { gameOf } from './games/registry';
import { FeedbackDoor } from './core/ui/feedback';
import { JoinAsk } from './core/screens/JoinAsk';
import { t } from './core/i18n';

/** App-level screens first, then the game the route belongs to. */
function renderRoute(r: Route) {
  if (r.name === 'menu') return <MenuScreen />;
  if (r.name === 'games') return gamesPage.render(r);
  if (r.name === 'settings') return settingsPage.render(r);
  if (r.name === 'news' || r.name === 'versions') return newsPage.render(r);
  return gameOf(r)?.render(r) ?? null;
}

export function App() {
  const r = route.value;

  const title = t('core.menu.pageTitle');
  useEffect(() => void (document.title = title), [title]);

  // Escape = back on desktop (sheets/dialogs handle Escape first and stop it).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const on = e.target as HTMLElement | null;
      // Escape inside a text field belongs to the field (e.g. cancel a row edit).
      if (on && (on.tagName === 'INPUT' || on.tagName === 'TEXTAREA') && !document.documentElement.classList.contains('has-layer')) return;
      goBack(); // closes the top sheet/dialog first, then the screen
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // A new screen starts at the top, «back» finds the old one where it was left: before it is painted.
  useLayoutEffect(() => {
    const y = arrive();
    const page = document.documentElement.classList;
    // Rows that are not laid out while they are off the screen have a guessed height: here all of them count.
    if (y) page.add('is-arriving');
    window.scrollTo(0, y);
    if (y) requestAnimationFrame(() => requestAnimationFrame(() => page.remove('is-arriving')));
  }, [stack.value.length, r.name]);
  // Focus goes to it (screen readers, keyboard).
  useEffect(() => {
    const main = document.querySelector<HTMLElement>('main.screen');
    // Don't steal focus from a field the new screen has already focused.
    if (main && !main.contains(document.activeElement)) main.focus({ preventScroll: true });
  }, [stack.value.length, r.name]);

  return (
    <>
      {renderRoute(r)}
      <JoinAsk />
      <FeedbackDoor />
      <Toasts />
    </>
  );
}
