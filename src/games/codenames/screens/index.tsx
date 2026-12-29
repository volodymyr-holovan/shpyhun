/** Every screen of «Codenames» with its CSS and its words: a chunk of its own (core/ui/lazy-game.tsx). */
import '../i18n';
import type { GameScreens } from '../../../core/ui/lazy-game';
import { HomeScreen } from './Home';
import { SetupScreen } from './Setup';
import { RulesScreen } from './Rules';
import { GameScreen, codenamesBackGuard } from './Game';
import { OnlineLazy } from './OnlineLazy';
import '../styles/game.css';

export const screens: GameScreens = {
  render(r) {
    switch (r.name) {
      case 'codenames/home':
        return <HomeScreen />;
      case 'codenames/setup':
        return <SetupScreen />;
      case 'codenames/game':
        return <GameScreen />;
      case 'codenames/rules':
        return <RulesScreen />;
      case 'codenames/online':
        return <OnlineLazy />;
      default:
        return null;
    }
  },
  backGuard: codenamesBackGuard,
};
