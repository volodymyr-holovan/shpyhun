/** State of «Брехалище» on one phone (docs/concepts/22-fibs.md §7). */
import { batch } from '@preact/signals';
import { cryptoU32, randomId } from '../../../core/logic/random';
import { createKit } from '../../../core/state/kit';
import { createParty } from '../../../core/state/party';
import { circlesFor, createRound, LIE_MAX, MAX_PLAYERS, MIN_PLAYERS, reveal, turnOf } from '../logic/game';
import { DEFAULT_SETUP, parseGame, parseSetup, type FibsSetup, type Game } from '../logic/persist';

export const kit = createKit<FibsSetup, Game>({
  id: 'fibs',
  setup: DEFAULT_SETUP,
  parseSetup,
  parseGame,
  isOver: (g) => g.phase === 'end',
  turnOf,
  draftMax: LIE_MAX,
});
export const { setup, game, step } = kit;
export const party = createParty(kit, MIN_PLAYERS, MAX_PLAYERS);

/** A new game for tonight's players. False when there are too few of them. */
export function startGame(): boolean {
  const players = party.players.value;
  if (players.length < MIN_PLAYERS) return false;
  const { first, circles } = setup.value;
  kit.begin({ v: 1, id: randomId('f'), createdAt: Date.now(), players, ...createRound({ n: players.length, first, circles: circlesFor(players.length, circles), mix: cryptoU32() }) });
  return true;
}

/** A step of the opening; at the end somebody else will begin the next game. */
export function openNext(): void {
  batch(() => {
    if (step(reveal) && game.value!.phase === 'end') kit.patchSetup({ first: (game.value!.first + 1) % game.value!.n });
  });
}
