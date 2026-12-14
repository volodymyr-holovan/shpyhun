/**
 * «Шпигун» (Spy): everyone but the spy sees the same location; the spy has to blend in.
 */
import type { GameDefinition } from '../types';
import { HomeScreen } from './screens/Home';
import { SetupScreen } from './screens/Setup';
import { GameScreen, gameBackGuard } from './screens/game/Game';
import { RulesScreen } from './screens/Rules';
import { OnlineLazy } from './screens/OnlineLazy';
import { onlineBack, onlineSecret } from './screens/online-flag';
import { LibraryScreen } from './screens/library/Library';
import { ModuleScreen } from './screens/library/ModuleScreen';
import { bootSpy, resetSpy, game } from './state/store';
import { t } from '../../core/i18n';
import { route } from '../../core/ui/nav';
import './styles/screens.css';
import './styles/game.css';
import './styles/library.css';

export const spyGame: GameDefinition = {
  id: 'spy',
  titleKey: 'spy.title',
  descriptionKey: 'spy.description',
  home: { name: 'spy/home' },
  online: { name: 'spy/online' },
  players: [3, 99],
  tile: () => (
    <span class="spy-tile">
      <span class="spy-tile__folder">
        <span class="spy-tile__tab">{t('spy.game.card.secret')}</span>
        <span class="spy-tile__logo">{t('spy.home.logoLabel')}</span>
      </span>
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
      case 'spy/online':
        return <OnlineLazy />;
      default:
        return null;
    }
  },
  isSecret: (r) => r.name === 'spy/game' || (r.name === 'spy/online' && onlineSecret.value),
  boot: bootSpy,
  backGuard: () => (route.value.name === 'spy/online' ? onlineBack.handle?.() ?? true : gameBackGuard()),
  reset: resetSpy,
};
