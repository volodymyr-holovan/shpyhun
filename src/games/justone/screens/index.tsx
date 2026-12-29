/** Every screen of «Just One» with its CSS and its words: a chunk of its own (core/ui/lazy-game.tsx). */
import '../i18n';
import type { GameScreens } from '../../../core/ui/lazy-game';
import { HomeScreen } from './Home';
import { SetupScreen } from './Setup';
import { RulesScreen } from './Rules';
import { GameScreen, justoneBackGuard } from './Game';
import { OnlineLazy } from './OnlineLazy';
import '../styles/game.css';

export const screens: GameScreens = {
  render(r) {
    switch (r.name) {
      case 'justone/home':
        return <HomeScreen />;
      case 'justone/setup':
        return <SetupScreen />;
      case 'justone/game':
        return <GameScreen />;
      case 'justone/rules':
        return <RulesScreen />;
      case 'justone/online':
        return <OnlineLazy />;
      default:
        return null;
    }
  },
  backGuard: justoneBackGuard,
};
