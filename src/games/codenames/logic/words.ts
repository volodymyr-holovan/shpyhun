/** The words of «Codenames», a line each (content/<lang>/words.txt), and how a board is laid from them. */
import { signal } from '@preact/signals';
import { perLanguage } from '../../../core/i18n';
import { GERMAN } from '../../../i18n/languages';
import { drawIndex, type Deck } from '../../../core/logic/deck';
import { cryptoU32, shuffle, type U32Source } from '../../../core/logic/random';
import { listOfLines } from '../../../core/logic/lines';
import { dedupeKey } from '../../../core/logic/text';
import uk from '../content/uk/words.txt?raw';
import { BLACK, BOARD, FIRST_WORDS, NOBODY, SECOND_WORDS, other, type Card, type Owner, type Side } from './game';

export const words = signal<readonly string[]>(listOfLines(uk));
void perLanguage<string>({ uk, ...(GERMAN ? { de: () => import('../content/de/words.txt?raw').then((m) => m.default) } : {}) }, (text) => (words.value = listOfLines(text)), 'codenames').load();

/**
 * On a phone upright the board has four columns, and three places are twice as wide: the first, the middle
 * and the last one. The longest words lie there, so all of them are set in one size.
 */
export const WIDE = [0, 12, 24] as const;
/** A word of more letters than this wants a wide place; there may be only as many of them. */
export const LONG = 7;
/** «Лампа» and «Лампочка» on one board would make every clue about one a clue about both. */
const STEM = 4;
const stem = (w: string): string => dedupeKey(w).slice(0, STEM);

export function drawBoard(list: readonly string[], deck: Deck, first: Side, rng: U32Source = cryptoU32): Card[] {
  const taken: number[] = [];
  const stems = new Set<string>();
  let long = 0;
  while (taken.length < BOARD) {
    const at = drawIndex(deck, (i) => !taken.includes(i) && !stems.has(stem(list[i]!)) && (list[i]!.length <= LONG || long < WIDE.length), rng);
    taken.push(at);
    stems.add(stem(list[at]!));
    if (list[at]!.length > LONG) long++;
  }
  const byLength = shuffle(taken, rng).sort((a, b) => list[b]!.length - list[a]!.length);
  const wide = shuffle(byLength.slice(0, WIDE.length), rng);
  const rest = shuffle(byLength.slice(WIDE.length), rng);
  const places = Array.from({ length: BOARD }, (_, i) => ((WIDE as readonly number[]).includes(i) ? wide.pop()! : rest.pop()!));
  const owners: Owner[] = [
    ...Array<Owner>(FIRST_WORDS).fill(first),
    ...Array<Owner>(SECOND_WORDS).fill(other(first)),
    BLACK,
    ...Array<Owner>(BOARD - FIRST_WORDS - SECOND_WORDS - 1).fill(NOBODY),
  ];
  const key = shuffle(owners, rng);
  return places.map((at, i) => ({ text: list[at]!, at, owner: key[i]!, open: false }));
}
