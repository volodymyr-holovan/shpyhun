/** What the shell asks «Мафія» (core/ui/lazy-game.tsx). */
import type { GameState } from '../../../core/ui/lazy-game';
import { backupMafia, bootMafia, game, isOver, resetMafia, restoreMafia } from './store';

export const state: GameState = {
  boot: bootMafia,
  hasUnfinished: () => game.value !== null && !isOver(game.value),
  isSecret: (r) => r.name === 'mafia/game',
  backup: backupMafia,
  restore: restoreMafia,
  reset: resetMafia,
};
