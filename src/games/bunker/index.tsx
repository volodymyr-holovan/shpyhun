/**
 * «Бункер»: a catastrophe, a bunker with room for half the group, a secret dossier each. The phone
 * deals the dossiers, keeps the public record and helps run the votes; the table decides who gets
 * in. Concept: docs/concepts/09-bunker.md (stage 2: offline play on one phone).
 */
import type { GameDefinition } from '../types';
import { HomeScreen } from './screens/Home';
import { SetupScreen } from './screens/Setup';
import { RulesScreen } from './screens/Rules';
import { LibraryScreen } from './screens/Library';
import { GameScreen, bunkerBackGuard, hasUnfinished } from './screens/game/Game';
import { bootBunker, resetBunker } from './state/store';
import { t } from '../../core/i18n';
import './styles/theme.css';
import './styles/screens.css';
import './styles/game.css';

export const bunkerGame: GameDefinition = {
  id: 'bunker',
  titleKey: 'bunker.title',
  descriptionKey: 'bunker.description',
  home: { name: 'bunker/home' },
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
      default:
        return null;
    }
  },
  isSecret: (r) => r.name === 'bunker/game',
  boot: bootBunker,
  backGuard: bunkerBackGuard,
  reset: resetBunker,
};
