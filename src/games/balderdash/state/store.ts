/** State of «Balderdash» on one phone (docs/concepts/21-balderdash.md §6). */
import { batch } from '@preact/signals';
import { cryptoU32, randomId } from '../../../core/logic/random';
import { createKit } from '../../../core/state/kit';
import { createParty } from '../../../core/state/party';
import { createRound, MAX_PLAYERS, MEANING_MAX, MIN_PLAYERS, reveal, turnOf } from '../logic/game';
import { DEFAULT_SETUP, parseGame, parseSetup, type BalderdashSetup, type Game } from '../logic/persist';

export const kit = createKit<BalderdashSetup, Game>({
  id: 'balderdash',
  setup: DEFAULT_SETUP,
  parseSetup,
  parseGame,
  isOver: (g) => g.phase === 'end',
  turnOf,
  draftMax: MEANING_MAX,
});
export const { setup, game, step } = kit;
export const party = createParty(kit, MIN_PLAYERS, MAX_PLAYERS);

/** A new game for tonight's players; `pack` comes with the list. False when there are too few of them. */
export function startGame(pack: Game['pack']): boolean {
  const players = party.players.value;
  if (players.length < MIN_PLAYERS) return false;
  const { first, total } = setup.value;
  kit.begin({ v: 1, id: randomId('b'), createdAt: Date.now(), players, ...createRound({ n: players.length, first, total, pack, mix: cryptoU32() }) });
  return true;
}

/** A step of the opening; at the end somebody else will begin the next game. */
export function openNext(): void {
  batch(() => {
    if (step(reveal) && game.value!.phase === 'end') kit.patchSetup({ first: (game.value!.first + 1) % game.value!.n });
  });
}
