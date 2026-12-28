/**
 * «Зайвий художник»: one drawing for the whole table, a line each, and one player does not know what is
 * being drawn. Concept: docs/concepts/13-artist.md, online docs/concepts/15-online-all.md §3.
 */
import type { GameDefinition } from '../types';
import { route } from '../../core/ui/nav';
import { onlineBack, onlineSecret } from '../../core/ui/online-flag';
import { bootArtist, game, hasUnfinished, resetArtist, restoreSetup, setup } from './state/store';
import { MAX_PLAYERS, MIN_PLAYERS } from './logic/engine';
import { HenTile } from './drawings';
import { lazyScreens } from '../../core/ui/lazy-game';
import './styles/theme.css';

const lazy = lazyScreens('artist', () => import('./screens'));

export const artistGame: GameDefinition = {
  id: 'artist',
  languages: ['uk'],
  titleKey: 'artist.title',
  descriptionKey: 'artist.description',
  kind: 'draw',
  tags: ['hidden', 'quiet', 'short'],
  home: { name: 'artist/home' },
  online: { name: 'artist/online' },
  players: [MIN_PLAYERS, MAX_PLAYERS],
  tile: () => <HenTile />,

  hasUnfinished,
  render: lazy.render,
  load: lazy.load,
  fetchOnline: () => import('./online/screens/Online'),
  // The whole game until both answers are open; then the drawing may be photographed.
  isSecret: (r) => (r.name === 'artist/game' && game.value !== null && game.value.phase !== 'end') || (r.name === 'artist/online' && onlineSecret.value),
  boot: bootArtist,
  backGuard: () => (route.value.name === 'artist/online' ? (onlineBack.handle?.() ?? true) : lazy.backGuard()),
  backup: () => setup.value,
  restore: restoreSetup,
  reset: resetArtist,
};
