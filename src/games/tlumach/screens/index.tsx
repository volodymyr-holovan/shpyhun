/** Every screen of Alias with its CSS: a chunk of its own (core/ui/lazy-game.tsx). */
import '../i18n';
import type { GameScreens } from '../../../core/ui/lazy-game';
import { HomeScreen } from './Home';
import { SetupScreen } from './Setup';
import { RulesScreen } from './Rules';
import { GameScreen, tlumachBackGuard } from './Game';
import { OnlineLazy } from './OnlineLazy';
import '../styles/screens.css';
import '../styles/game.css';

export const screens: GameScreens = {
  render(r) {
    switch (r.name) {
      case 'tlumach/home':
        return <HomeScreen />;
      case 'tlumach/setup':
        return <SetupScreen />;
      case 'tlumach/game':
        return <GameScreen />;
      case 'tlumach/rules':
        return <RulesScreen />;
      case 'tlumach/online':
        return <OnlineLazy />;
      default:
        return null;
    }
  },
  backGuard: tlumachBackGuard,
};
