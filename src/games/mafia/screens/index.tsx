/** Every screen of «Мафія» with its CSS: a chunk of its own (core/ui/lazy-game.tsx). */
import '../i18n';
import type { GameScreens } from '../../../core/ui/lazy-game';
import { HomeScreen } from './Home';
import { SetupScreen } from './Setup';
import { RolesScreen } from './Roles';
import { RulesScreen } from './Rules';
import { GameScreen, mafiaBackGuard } from './game/Game';
import { OnlineLazy } from './OnlineLazy';
import '../styles/pages.css';
import '../styles/game.css';

export const screens: GameScreens = {
  render(r) {
    switch (r.name) {
      case 'mafia/home':
        return <HomeScreen />;
      case 'mafia/setup':
        return <SetupScreen />;
      case 'mafia/roles':
        return <RolesScreen focus={r.role} />;
      case 'mafia/rules':
        return <RulesScreen />;
      case 'mafia/game':
        return <GameScreen />;
      case 'mafia/online':
        return <OnlineLazy />;
      default:
        return null;
    }
  },
  backGuard: mafiaBackGuard,
};
