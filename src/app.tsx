import { useEffect } from 'preact/hooks';
import { route, goBack, stack } from './ui/nav';
import { Toasts } from './ui/components';
import { HomeScreen } from './screens/Home';
import { SetupScreen } from './screens/Setup';
import { GameScreen } from './screens/game/Game';
import { SettingsScreen } from './screens/Settings';
import { RulesScreen } from './screens/Rules';
import { LibraryScreen } from './screens/library/Library';
import { ModuleScreen } from './screens/library/ModuleScreen';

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
    window.scrollTo(0, 0);
    const main = document.querySelector<HTMLElement>('main.screen');
    // Don't steal focus from a field the new screen has already focused.
    if (main && !main.contains(document.activeElement)) main.focus({ preventScroll: true });
  }, [stack.value.length, r.name]);

  let screen;
  switch (r.name) {
    case 'home':
      screen = <HomeScreen />;
      break;
    case 'setup':
      screen = <SetupScreen />;
      break;
    case 'game':
      screen = <GameScreen />;
      break;
    case 'library':
      screen = <LibraryScreen />;
      break;
    case 'module':
      screen = <ModuleScreen id={r.id} key={r.id} />;
      break;
    case 'settings':
      screen = <SettingsScreen />;
      break;
    case 'rules':
      screen = <RulesScreen />;
      break;
  }

  return (
    <>
      {screen}
      <Toasts />
    </>
  );
}
