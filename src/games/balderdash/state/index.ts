/** What the shell asks «Balderdash» (core/ui/lazy-game.tsx). */
import type { GameState } from '../../../core/ui/lazy-game';
import { game, kit, setup } from './store';

export const state: GameState = {
  boot: kit.boot,
  hasUnfinished: kit.hasUnfinished,
  // What one makes up is a secret until it lies on the table with the others.
  isSecret: (r) => r.name === 'balderdash/game' && game.value?.phase === 'write',
  backup: () => setup.value,
  restore: kit.restore,
  reset: kit.reset,
};
