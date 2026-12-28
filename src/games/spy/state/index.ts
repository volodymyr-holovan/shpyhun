/** What the shell asks «Шпигун» (core/ui/lazy-game.tsx). It has no `backup`: its part is the top level of the file (src/backup.ts). */
import type { GameState } from '../../../core/ui/lazy-game';
import { bootSpy, game, resetSpy } from './store';

export const state: GameState = {
  boot: bootSpy,
  hasUnfinished: () => game.value !== null && game.value.phase !== 'reveal',
  isSecret: (r) => r.name === 'spy/game',
  reset: resetSpy,
};
