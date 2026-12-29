/** Every screen of «Balderdash» with its CSS and its words: a chunk of its own (core/ui/lazy-game.tsx). */
import '../i18n';
import type { GameScreens } from '../../../core/ui/lazy-game';
import { HomeScreen } from './Home';
import { SetupScreen } from './Setup';
import { RulesScreen } from './Rules';
import { GameScreen, balderdashBackGuard } from './Game';
import { OnlineLazy } from './OnlineLazy';
import '../styles/game.css';

export const screens: GameScreens = {
  render(r) {
    switch (r.name) {
      case 'balderdash/home':
        return <HomeScreen />;
      case 'balderdash/setup':
        return <SetupScreen />;
      case 'balderdash/game':
        return <GameScreen />;
      case 'balderdash/rules':
        return <RulesScreen />;
      case 'balderdash/online':
        return <OnlineLazy />;
      default:
        return null;
    }
  },
  backGuard: balderdashBackGuard,
};
