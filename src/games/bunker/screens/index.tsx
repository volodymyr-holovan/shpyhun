/** Every screen of «Бункер» with its CSS: a chunk of its own (core/ui/lazy-game.tsx). */
import '../i18n';
import type { GameScreens } from '../../../core/ui/lazy-game';
import { HomeScreen } from './Home';
import { SetupScreen } from './Setup';
import { RulesScreen } from './Rules';
import { LibraryScreen } from './Library';
import { OnlineLazy } from './OnlineLazy';
import { GameScreen, bunkerBackGuard } from './game/Game';
import '../styles/screens.css';
import '../styles/game.css';

export const screens: GameScreens = {
  render(r) {
    switch (r.name) {
      case 'bunker/home':
        return <HomeScreen />;
      case 'bunker/setup':
        return <SetupScreen />;
      case 'bunker/game':
        return <GameScreen />;
      case 'bunker/library':
        return <LibraryScreen />;
      case 'bunker/rules':
        return <RulesScreen />;
      case 'bunker/online':
        return <OnlineLazy />;
      default:
        return null;
    }
  },
  backGuard: bunkerBackGuard,
};
