/**
 * «Тлумач»: teams explain words against the clock, one phone. The phone draws the words, keeps the
 * time and adds up the table's own taps. Concept: docs/concepts/11-tlumach.md. Offline only.
 */
import type { GameDefinition } from '../types';
import { HomeScreen } from './screens/Home';
import { SetupScreen } from './screens/Setup';
import { RulesScreen } from './screens/Rules';
import { GameScreen, tlumachBackGuard } from './screens/Game';
import { Entry } from './screens/parts';
import { bootTlumach, hasUnfinished, play, resetTlumach } from './state/store';
import './styles/theme.css';
import './styles/screens.css';
import './styles/game.css';

export const tlumachGame: GameDefinition = {
  id: 'tlumach',
  titleKey: 'tlumach.title',
  descriptionKey: 'tlumach.description',
  home: { name: 'tlumach/home' },
  players: [4, 30],
  tile: () => (
    <span class="tlumach-tile">
      <Entry />
    </span>
  ),
  hasUnfinished,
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
      default:
        return null;
    }
  },
  // The whole game until its end, so the flag is already set when the first word appears. Reads the
  // signal, so the shell's effect follows the phase without a route change.
  isSecret: (r) => r.name === 'tlumach/game' && play.value !== null && play.value.phase !== 'end',
  boot: bootTlumach,
  backGuard: tlumachBackGuard,
  reset: resetTlumach,
};
