/** What the shell asks «Codenames» (core/ui/lazy-game.tsx). */
import type { GameState } from '../../../core/ui/lazy-game';
import { game, kit, setup } from './store';

export const state: GameState = {
  boot: kit.boot,
  hasUnfinished: kit.hasUnfinished,
  // The key may be looked at from every page but the last (⋯).
  isSecret: (r) => r.name === 'codenames/game' && !!game.value && game.value.phase !== 'end',
  backup: () => setup.value,
  restore: kit.restore,
  reset: kit.reset,
};
