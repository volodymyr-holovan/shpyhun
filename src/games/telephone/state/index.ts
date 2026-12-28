/** What the shell asks «Зіпсований телефон» (core/ui/lazy-game.tsx). */
import type { GameState } from '../../../core/ui/lazy-game';
import { bootTelephone, game, hasUnfinished, resetTelephone, restoreSetup, setup } from './store';

export const state: GameState = {
  boot: bootTelephone,
  hasUnfinished,
  // While the phone goes round. The show is for everybody, and people photograph it.
  isSecret: (r) => r.name === 'telephone/game' && game.value?.phase === 'turn',
  backup: () => setup.value,
  restore: restoreSetup,
  reset: resetTelephone,
};
