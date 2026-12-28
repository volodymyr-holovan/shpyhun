/** What the shell asks «Зайвий художник» (core/ui/lazy-game.tsx). */
import type { GameState } from '../../../core/ui/lazy-game';
import { bootArtist, game, hasUnfinished, resetArtist, restoreSetup, setup } from './store';

export const state: GameState = {
  boot: bootArtist,
  hasUnfinished,
  // The whole game until both answers are open; then the drawing may be photographed.
  isSecret: (r) => r.name === 'artist/game' && game.value !== null && game.value.phase !== 'end',
  backup: () => setup.value,
  restore: restoreSetup,
  reset: resetArtist,
};
