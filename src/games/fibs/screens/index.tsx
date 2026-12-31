/** Every screen of «Брехалище» with its CSS and its words: a chunk of its own (core/ui/lazy-game.tsx). */
import '../i18n';
import type { GameScreens } from '../../../core/ui/lazy-game';
import { HomeScreen } from './Home';
import { SetupScreen } from './Setup';
import { RulesScreen } from './Rules';
import { GameScreen, fibsBackGuard } from './Game';
import { OnlineLazy } from './OnlineLazy';
import '../styles/game.css';

export const screens: GameScreens = {
  render(r) {
    switch (r.name) {
      case 'fibs/home':
        return <HomeScreen />;
      case 'fibs/setup':
        return <SetupScreen />;
      case 'fibs/game':
        return <GameScreen />;
      case 'fibs/rules':
        return <RulesScreen />;
      case 'fibs/online':
        return <OnlineLazy />;
      default:
        return null;
    }
  },
  backGuard: fibsBackGuard,
};
