/** What the shell asks «Alias» (core/ui/lazy-game.tsx). */
import type { GameState } from '../../../core/ui/lazy-game';
import { bootTlumach, hasUnfinished, play, resetTlumach, restoreSetup, setup } from './store';

export const state: GameState = {
  boot: bootTlumach,
  hasUnfinished,
  // The whole game until its end, so the flag is already set when the first word appears.
  isSecret: (r) => r.name === 'tlumach/game' && play.value !== null && play.value.phase !== 'end',
  backup: () => setup.value,
  restore: restoreSetup,
  reset: resetTlumach,
};
