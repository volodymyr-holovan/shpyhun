/** State of «Codenames» on one phone (docs/concepts/20-codenames.md §7). */
import { randInt, randomId } from '../../../core/logic/random';
import { createKit } from '../../../core/state/kit';
import { createRound, other, turnOf, type Side } from '../logic/game';
import { DEFAULT_SETUP, parseGame, parseSetup, type CodenamesSetup, type Game } from '../logic/persist';
import { drawBoard, words } from '../logic/words';

export const kit = createKit<CodenamesSetup, Game>({
  id: 'codenames',
  setup: DEFAULT_SETUP,
  parseSetup,
  parseGame,
  isOver: (g) => g.phase === 'end',
  turnOf,
  draftMax: 0,
});
export const { setup, game } = kit;

export const newBoard = (first: Side) => drawBoard(words.value, kit.deck('words', words.value.length), first);
/** A board that has been seen is not dealt again for a long while. */
export const seen = (cards: readonly { at: number }[]): void => kit.played('words', words.value.length, cards.map((c) => c.at));
/** Who begins: as it was chosen, or as it falls. */
export const whoBegins = (): Side => (setup.value.first < 0 ? randInt(2) : setup.value.first) as Side;

export function startGame(first: Side = whoBegins()): void {
  // A browser keeps no list of what was played: after a reload only the board itself remembers its words.
  if (game.value) seen(game.value.cards);
  const cards = newBoard(first);
  kit.begin({ v: 1, id: randomId('c'), createdAt: Date.now(), time: setup.value.time, since: 0, ...createRound({ cards, first }) });
  seen(cards);
}
/** New words, and the other team begins. */
export const again = (): void => startGame(game.value ? other(game.value.first) : undefined);

/** One step of the game; the captain and the team each have the whole time. */
export const step = (fn: (g: Game) => Game): boolean => kit.step((g) => {
  const next = fn(g);
  return next !== g && next.phase !== g.phase ? { ...next, since: next.phase === 'board' ? Date.now() : 0, looks: 0 } : next;
});
/** The captain has opened the key: their time goes from now. */
export const startClock = (): void => void kit.step((g) => (g.phase === 'key' && !g.since ? { ...g, since: Date.now() } : g));
