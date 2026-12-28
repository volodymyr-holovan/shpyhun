import { useEffect } from 'preact/hooks';
import { navDir, route, goBack, stack, type Route } from './core/ui/nav';
import { Toasts } from './core/ui/components';
import { SettingsScreen } from './core/screens/Settings';
import { gamesPage, MenuScreen } from './core/screens/Menu';
import { gameOf } from './games/registry';
import { JoinAsk } from './core/screens/JoinAsk';

/** App-level screens first, then the game the route belongs to. */
function renderRoute(r: Route) {
  if (r.name === 'menu') return <MenuScreen />;
  if (r.name === 'games') return gamesPage.render(r);
  if (r.name === 'settings') return <SettingsScreen />;
  return gameOf(r)?.render(r) ?? null;
}

export function App() {
  const r = route.value;

  // Escape = back on desktop (sheets/dialogs handle Escape first and stop it).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      // Escape inside a text field belongs to the field (e.g. cancel a row edit).
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') && !document.documentElement.classList.contains('has-layer')) return;
      goBack(); // closes the top sheet/dialog first, then the screen
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // New screen: start at the top and move focus to it (screen readers, keyboard).
  useEffect(() => {
    // «Back» to the games finds them where they were (core/screens/Games.tsx sees to it).
    if (!((r.name === 'games' || r.name === 'menu') && navDir.peek() === 'back')) window.scrollTo(0, 0);
    const main = document.querySelector<HTMLElement>('main.screen');
    // Don't steal focus from a field the new screen has already focused.
    if (main && !main.contains(document.activeElement)) main.focus({ preventScroll: true });
  }, [stack.value.length, r.name]);

  return (
    <>
      {renderRoute(r)}
      <JoinAsk />
      <Toasts />
    </>
  );
}
