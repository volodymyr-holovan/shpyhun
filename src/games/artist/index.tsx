/**
 * «Зайвий художник»: one drawing for the whole table, a line each, and one player does not know what is
 * being drawn. Concept: docs/concepts/13-artist.md. Offline only.
 */
import type { GameDefinition } from '../types';
import { bootArtist, game, hasUnfinished, resetArtist, restoreSetup, setup } from './state/store';
import { MAX_PLAYERS, MIN_PLAYERS } from './logic/engine';
import { HenTile } from './drawings';
import { lazyScreens } from '../../core/ui/lazy-game';
import './styles/theme.css';

const lazy = lazyScreens('artist', () => import('./screens'));

export const artistGame: GameDefinition = {
  id: 'artist',
  titleKey: 'artist.title',
  descriptionKey: 'artist.description',
  home: { name: 'artist/home' },
  players: [MIN_PLAYERS, MAX_PLAYERS],
  tile: () => <HenTile />,

  hasUnfinished,
  render: lazy.render,
  load: lazy.load,
  // The whole game until both answers are open; then the drawing may be photographed.
  isSecret: (r) => r.name === 'artist/game' && game.value !== null && game.value.phase !== 'end',
  boot: bootArtist,
  backGuard: lazy.backGuard,
  backup: () => setup.value,
  restore: restoreSetup,
  reset: resetArtist,
};
