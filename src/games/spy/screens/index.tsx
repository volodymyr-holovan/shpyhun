/** Every screen of «Шпигун» with its CSS: a chunk of its own (core/ui/lazy-game.tsx). */
import '../i18n';
import type { GameScreens } from '../../../core/ui/lazy-game';
import { HomeScreen } from './Home';
import { SetupScreen } from './Setup';
import { GameScreen, gameBackGuard } from './game/Game';
import { RulesScreen } from './Rules';
import { OnlineLazy } from './OnlineLazy';
import { LibraryScreen } from './library/Library';
import { ModuleScreen } from './library/ModuleScreen';
import '../styles/screens.css';
import '../styles/game.css';
import '../styles/library.css';

export const screens: GameScreens = {
  render(r) {
    switch (r.name) {
      case 'spy/home':
        return <HomeScreen />;
      case 'spy/setup':
        return <SetupScreen />;
      case 'spy/game':
        return <GameScreen />;
      case 'spy/library':
        return <LibraryScreen />;
      case 'spy/module':
        return <ModuleScreen id={r.id} key={r.id} />;
      case 'spy/rules':
        return <RulesScreen />;
      case 'spy/online':
        return <OnlineLazy />;
      default:
        return null;
    }
  },
  backGuard: gameBackGuard,
};
