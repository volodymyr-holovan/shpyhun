/**
 * «Мафія»: the town against the family. The phone deals the roles secretly and either serves as
 * the host's notebook or hosts the game itself. Concept: docs/concepts/06-mafia.md.
 */
import type { GameDefinition } from '../types';
import { HomeScreen } from './screens/Home';
import { SetupScreen } from './screens/Setup';
import { RolesScreen } from './screens/Roles';
import { RulesScreen } from './screens/Rules';
import { GameScreen, mafiaBackGuard } from './screens/game/Game';
import { bootMafia, resetMafia, game } from './state/store';
import { artUrl } from './art';
import { t } from '../../core/i18n';
import './styles/theme.css';
import './styles/screens.css';
import './styles/setup.css';
import './styles/info.css';
import './styles/game.css';

export const mafiaGame: GameDefinition = {
  id: 'mafia',
  titleKey: 'mafia.title',
  descriptionKey: 'mafia.description',
  home: { name: 'mafia/home' },
  players: [5, 30],
  tile: () => (
    <span class="mafia-tile">
      {artUrl('back') && <img class="mafia-tile__art" src={artUrl('back')} alt="" decoding="async" />}
      <span class="mafia-tile__name">{t('mafia.home.logo')}</span>
    </span>
  ),
  hasUnfinished: () => {
    const g = game.value;
    return !!g && g.phase !== 'end';
  },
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
      default:
        return null;
    }
  },
  isSecret: (r) => r.name === 'mafia/game',
  boot: bootMafia,
  backGuard: mafiaBackGuard,
  reset: resetMafia,
};
