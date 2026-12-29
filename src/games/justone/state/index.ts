/** What the shell asks «Just One» (core/ui/lazy-game.tsx). */
import type { GameState } from '../../../core/ui/lazy-game';
import { game, kit, setup } from './store';

export const state: GameState = {
  boot: kit.boot,
  hasUnfinished: kit.hasUnfinished,
  // The word is a secret from one of them until it is said.
  isSecret: (r) => r.name === 'justone/game' && (game.value?.phase === 'write' || game.value?.phase === 'check'),
  backup: () => setup.value,
  restore: kit.restore,
  reset: kit.reset,
};
