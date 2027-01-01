/** The words of «17%» and what they mean, «Word | Meaning» to a line (content/<lang>/words.txt); new ones go to the end of the list. */
import { signal } from '@preact/signals';
import { perLanguage } from '../../../core/i18n';
import { GERMAN } from '../../../i18n/languages';
import { drawIndex, type Deck } from '../../../core/logic/deck';
import { cryptoU32, type U32Source } from '../../../core/logic/random';
import { listOfLines } from '../../../core/logic/lines';
import uk from '../content/uk/words.txt?raw';
import { SPARE, type Word } from './game';

export type Entry = readonly [text: string, means: string];
const read = (text: string): Entry[] => listOfLines(text).map((l) => l.split(' | ') as [string, string]);
export const words = signal<readonly Entry[]>(read(uk));
void perLanguage<string>({ uk, ...(GERMAN ? { de: () => import('../content/de/words.txt?raw').then((m) => m.default) } : {}) }, (text) => (words.value = read(text)), 'balderdash').load();

/** A pack for one game: no word twice, and what this phone has played lately stays out. */
export function drawPack(list: readonly Entry[], deck: Deck, total: number, rng: U32Source = cryptoU32): Word[] {
  const taken = new Set<number>();
  return Array.from({ length: total + SPARE }, () => {
    const at = drawIndex(deck, (i) => !taken.has(i), rng);
    taken.add(at);
    const [text, means] = list[at]!;
    return { text, means, at };
  });
}
/** What has been on the table with the word now: it is not dealt again for a long while. */
export const playedWith = (g: { pack: Word[]; at: number; used: number }): number[] => [g.pack[g.at]!, ...g.pack.slice(g.pack.length - g.used)].map((w) => w.at);
