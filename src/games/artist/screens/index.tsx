/** Every screen of «Зайвий художник» with its CSS and its subjects: a chunk of its own (core/ui/lazy-game.tsx). */
import '../i18n';
import type { GameScreens } from '../../../core/ui/lazy-game';
import { HomeScreen } from './Home';
import { SetupScreen } from './Setup';
import { RulesScreen } from './Rules';
import { artistBackGuard, GameScreen } from './Game';
import { OnlineLazy } from './OnlineLazy';
import '../styles/game.css';

export const screens: GameScreens = {
  render(r) {
    switch (r.name) {
      case 'artist/home':
        return <HomeScreen />;
      case 'artist/setup':
        return <SetupScreen />;
      case 'artist/game':
        return <GameScreen />;
      case 'artist/rules':
        return <RulesScreen />;
      case 'artist/online':
        return <OnlineLazy />;
      default:
        return null;
    }
  },
  backGuard: artistBackGuard,
};
