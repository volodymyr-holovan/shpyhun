/**
 * «Шпигун» (Spy): everyone but the spy sees the same location; the spy has to blend in.
 */
import type { GameDefinition } from '../types';
import { HomeScreen } from './screens/Home';
import { SetupScreen } from './screens/Setup';
import { GameScreen, gameBackGuard } from './screens/game/Game';
import { RulesScreen } from './screens/Rules';
import { LibraryScreen } from './screens/library/Library';
import { ModuleScreen } from './screens/library/ModuleScreen';
import { bootSpy, resetSpy, game } from './state/store';
import { t } from '../../core/i18n';
import './styles/screens.css';
import './styles/game.css';
import './styles/library.css';

export const spyGame: GameDefinition = {
  id: 'spy',
  titleKey: 'spy.title',
  descriptionKey: 'spy.description',
  home: { name: 'spy/home' },
  players: [3, 99],
  tile: () => (
    <span class="spy-tile">
      <span class="spy-tile__logo">
        <span>{t('spy.home.logoLine1')}</span>
        <span>{t('spy.home.logoLine2')}</span>
      </span>
      <span class="spy-tile__snipe">{t('spy.home.snipe')}</span>
    </span>
  ),
  hasUnfinished: () => {
    const g = game.value;
    return !!g && g.phase !== 'reveal';
  },
  render(r) {
    switch (r.name) {
      case 'spy/home':
        return <HomeScreen />;
      case 'spy/setup':
        return <SetupScreen />;
      case 'spy/game':
        return <GameScreen />;
      case 'spy/library':
        return <LibraryScreen />;
      case 'spy/module':
        return <ModuleScreen id={r.id} key={r.id} />;
      case 'spy/rules':
        return <RulesScreen />;
      default:
        return null;
    }
  },
  isSecret: (r) => r.name === 'spy/game',
  boot: bootSpy,
  backGuard: gameBackGuard,
  reset: resetSpy,
};
