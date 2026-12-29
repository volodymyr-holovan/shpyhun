/** State of «Just One» on one phone (docs/concepts/19-just-one.md §6). */
import { batch } from '@preact/signals';
import { randomId } from '../../../core/logic/random';
import { createKit } from '../../../core/state/kit';
import { createParty } from '../../../core/state/party';
import { createRound, HINT_MAX, MAX_PLAYERS, MIN_PLAYERS, next, turnOf } from '../logic/game';
import { DEFAULT_SETUP, parseGame, parseSetup, type Game, type JustoneSetup } from '../logic/persist';

export const kit = createKit<JustoneSetup, Game>({
  id: 'justone',
  setup: DEFAULT_SETUP,
  parseSetup,
  parseGame,
  isOver: (g) => g.phase === 'end',
  turnOf,
  draftMax: HINT_MAX,
});
export const { setup, game, step } = kit;
export const party = createParty(kit, MIN_PLAYERS, MAX_PLAYERS);

/** A new game for tonight's players; `pack` comes with the lists. False when there are too few of them. */
export function startGame(pack: Game['pack']): boolean {
  const players = party.players.value;
  if (players.length < MIN_PLAYERS) return false;
  const { first, total } = setup.value;
  kit.begin({ v: 1, id: randomId('j'), createdAt: Date.now(), players, ...createRound({ n: players.length, first, total, pack }) });
  return true;
}

/** The table has said how it was; at the end somebody else will begin the next game. */
export function goOn(change: (g: Game) => Game): void {
  batch(() => {
    if (step((g) => next(change(g))) && game.value!.phase === 'end') kit.patchSetup({ first: (game.value!.first + 1) % game.value!.n });
  });
}
