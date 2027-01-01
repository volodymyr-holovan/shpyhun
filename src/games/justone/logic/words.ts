/** The words of «Just One», a line each (content/<lang>/words.txt); new ones go to the end of the list. */
import { signal } from '@preact/signals';
import { perLanguage } from '../../../core/i18n';
import { GERMAN } from '../../../i18n/languages';
import { drawIndex, type Deck } from '../../../core/logic/deck';
import { cryptoU32, type U32Source } from '../../../core/logic/random';
import { listOfLines } from '../../../core/logic/lines';
import uk from '../content/uk/words.txt?raw';
import { SPARE, type Word } from './game';

export const words = signal<readonly string[]>(listOfLines(uk));
void perLanguage<string>({ uk, ...(GERMAN ? { de: () => import('../content/de/words.txt?raw').then((m) => m.default) } : {}) }, (text) => (words.value = listOfLines(text)), 'justone').load();

/** A pack for one game: no word twice, and what this phone has played lately stays out. */
export function drawPack(list: readonly string[], deck: Deck, total: number, rng: U32Source = cryptoU32): Word[] {
  const taken = new Set<number>();
  return Array.from({ length: total + SPARE }, () => {
    const at = drawIndex(deck, (i) => !taken.has(i), rng);
    taken.add(at);
    return { text: list[at]!, at };
  });
}
