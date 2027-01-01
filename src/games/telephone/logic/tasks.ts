/**
 * The tasks: somebody and what they do, «Пінгвін смажить яєчню» (docs/concepts/16-broken-telephone.md §8).
 * A language may bring whole sentences instead: all of them in `who`, and one empty line in `what`.
 */
import { signal } from '@preact/signals';
import { perLanguage } from '../../../core/i18n';
import { GERMAN } from '../../../i18n/languages';
import { drawIndex, type Deck } from '../../../core/logic/deck';
import { cryptoU32, type U32Source } from '../../../core/logic/random';
import uk from '../content/uk/tasks.json';
import type { Task } from './chain';

export interface TaskLists {
  who: readonly string[];
  what: readonly string[];
}

export const lists = signal<TaskLists>(uk);
void perLanguage<TaskLists>({ uk, ...(GERMAN ? { de: () => import('../content/de/tasks.json').then((m) => m.default) } : {}) }, (l) => (lists.value = l), 'telephone').load();

/** Letters by which two forms of a word are known: «Жирафа» and «жирафу». */
const ROOT = 4;
/** Small words that say nothing of the thing: «einen Hund», «ohne seine Brille». */
const SMALL = /^(eine[mnrs]?|(s|m|d|k)?eine[mnrs]?|ihre?[mnrs]?|ohne|über|unter|nach|beim|sich|gegen|durch|zwischen|neben|hinter|einer|dem|den)$/;
/** «Жирафа фотографує жирафу»: the same thing twice is no joke. */
export function repeats(who: string, what: string): boolean {
  const roots = (s: string) => s.toLowerCase().split(' ').filter((w) => w.length >= ROOT && !SMALL.test(w)).map((w) => w.slice(0, ROOT));
  const mine = roots(who);
  return roots(what).some((r) => mine.includes(r));
}

/** A task nobody at this table has now. `decks`: what has been played of the two lists. */
export function drawTask(l: TaskLists, decks: { who: Deck; what: Deck }, taken: readonly Task[] = [], rng: U32Source = cryptoU32): Task {
  const who = drawIndex(decks.who, (i) => !taken.some((x) => x.at[0] === i), rng);
  // One line in the list (whole sentences) may be taken by everybody.
  const what = drawIndex(decks.what, (i) => !repeats(l.who[who]!, l.what[i]!) && (l.what.length < 2 || !taken.some((x) => x.at[1] === i)), rng);
  return { text: [l.who[who], l.what[what]].filter(Boolean).join(' '), at: [who, what] };
}
