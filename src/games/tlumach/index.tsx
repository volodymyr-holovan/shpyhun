/**
 * Alias: teams explain words against the clock, one phone. The phone draws the words, keeps the
 * time and adds up the table's own taps. Concept: docs/concepts/11-tlumach.md. Offline only.
 */
import type { GameDefinition } from '../types';
import { bootTlumach, hasUnfinished, play, resetTlumach, restoreSetup, setup } from './state/store';
import { PerchTile } from './drawings';
import { lazyScreens } from '../../core/ui/lazy-game';
import './styles/theme.css';

const lazy = lazyScreens('tlumach', () => import('./screens'));

export const tlumachGame: GameDefinition = {
  id: 'tlumach',
  titleKey: 'tlumach.title',
  descriptionKey: 'tlumach.description',
  home: { name: 'tlumach/home' },
  players: [4, 30],
  tile: () => <PerchTile />,

  hasUnfinished,
  render: lazy.render,
  load: lazy.load,
  // The whole game until its end, so the flag is already set when the first word appears. Reads the
  // signal, so the shell's effect follows the phase without a route change.
  isSecret: (r) => r.name === 'tlumach/game' && play.value !== null && play.value.phase !== 'end',
  boot: bootTlumach,
  backGuard: lazy.backGuard,
  backup: () => setup.value,
  restore: restoreSetup,
  reset: resetTlumach,
};
