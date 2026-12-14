/**
 * «Бункер»: a catastrophe, a bunker with room for half the group, a secret dossier each. The phone
 * deals the dossiers, keeps the public record and helps run the votes; the table decides who gets
 * in. Concept: docs/concepts/09-bunker.md (offline on one phone, or online by a room code).
 */
import type { GameDefinition } from '../types';
import { HomeScreen } from './screens/Home';
import { SetupScreen } from './screens/Setup';
import { RulesScreen } from './screens/Rules';
import { LibraryScreen } from './screens/Library';
import { OnlineLazy } from './screens/OnlineLazy';
import { onlineBack, onlineSecret } from './screens/online-flag';
import { GameScreen, bunkerBackGuard, hasUnfinished } from './screens/game/Game';
import { bootBunker, resetBunker } from './state/store';
import { t } from '../../core/i18n';
import { route } from '../../core/ui/nav';
import './styles/theme.css';
import './styles/screens.css';
import './styles/game.css';

export const bunkerGame: GameDefinition = {
  id: 'bunker',
  titleKey: 'bunker.title',
  descriptionKey: 'bunker.description',
  home: { name: 'bunker/home' },
  online: { name: 'bunker/online' },
  players: [4, 16],
  tile: () => (
    <span class="bunker-tile">
      <span class="bunker-tile__card">
        <span class="bunker-tile__hole" />
        <span class="bunker-tile__head">{t('bunker.tile.card')}</span>
        <span class="bunker-tile__logo">{t('bunker.title')}</span>
        <span class="bunker-tile__rule" />
        <span class="bunker-tile__rule" />
      </span>
    </span>
  ),
  hasUnfinished,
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
  isSecret: (r) => r.name === 'bunker/game' || (r.name === 'bunker/online' && onlineSecret.value),
  boot: bootBunker,
  backGuard: () => (route.value.name === 'bunker/online' ? (onlineBack.handle?.() ?? true) : bunkerBackGuard()),
  reset: resetBunker,
};
