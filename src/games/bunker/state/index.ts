/** What the shell asks «Бункер» (core/ui/lazy-game.tsx). */
import type { GameState } from '../../../core/ui/lazy-game';
import { backupBunker, bootBunker, hasUnfinished, resetBunker, restoreBunker } from './store';

export const state: GameState = {
  boot: bootBunker,
  hasUnfinished,
  isSecret: (r) => r.name === 'bunker/game',
  backup: backupBunker,
  restore: restoreBunker,
  reset: resetBunker,
};
