/** Every screen of «Зіпсований телефон» with its CSS and its tasks: a chunk of its own (core/ui/lazy-game.tsx). */
import '../i18n';
import type { GameScreens } from '../../../core/ui/lazy-game';
import { HomeScreen } from './Home';
import { SetupScreen } from './Setup';
import { RulesScreen } from './Rules';
import { telephoneBackGuard, GameScreen } from './Game';
import { OnlineLazy } from './OnlineLazy';
import '../styles/game.css';

export const screens: GameScreens = {
  render(r) {
    switch (r.name) {
      case 'telephone/home':
        return <HomeScreen />;
      case 'telephone/setup':
        return <SetupScreen />;
      case 'telephone/game':
        return <GameScreen />;
      case 'telephone/rules':
        return <RulesScreen />;
      case 'telephone/online':
        return <OnlineLazy />;
      default:
        return null;
    }
  },
  backGuard: telephoneBackGuard,
};
