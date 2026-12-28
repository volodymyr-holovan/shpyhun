/**
 * Alias: teams explain words against the clock. The phone draws the words, keeps the time and adds up
 * the table's own taps. Concept: docs/concepts/11-tlumach.md, online docs/concepts/15-online-all.md §4.
 */
import type { GameDefinition } from '../types';
import { route } from '../../core/ui/nav';
import { onlineBack, onlineSecret } from '../../core/ui/online-flag';
import { bootTlumach, hasUnfinished, play, resetTlumach, restoreSetup, setup } from './state/store';
import { PerchTile } from './drawings';
import { lazyScreens } from '../../core/ui/lazy-game';
import './styles/theme.css';

const lazy = lazyScreens('tlumach', () => import('./screens'));

export const tlumachGame: GameDefinition = {
  id: 'tlumach',
  languages: ['uk'],
  titleKey: 'tlumach.title',
  descriptionKey: 'tlumach.description',
  kind: 'words',
  tags: ['teams', 'loud', 'short'],
  home: { name: 'tlumach/home' },
  online: { name: 'tlumach/online' },
  players: [4, 30],
  tile: () => <PerchTile />,

  hasUnfinished,
  render: lazy.render,
  load: lazy.load,
  fetchOnline: () => import('./online/screens/Online'),
  // The whole game until its end, so the flag is already set when the first word appears. Reads the
  // signal, so the shell's effect follows the phase without a route change.
  isSecret: (r) => (r.name === 'tlumach/game' && play.value !== null && play.value.phase !== 'end') || (r.name === 'tlumach/online' && onlineSecret.value),
  boot: bootTlumach,
  backGuard: () => (route.value.name === 'tlumach/online' ? (onlineBack.handle?.() ?? true) : lazy.backGuard()),
  backup: () => setup.value,
  restore: restoreSetup,
  reset: resetTlumach,
};
