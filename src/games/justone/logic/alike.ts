/**
 * When two hints are one (docs/concepts/19-just-one.md §2): the same letters, another form of the word, or
 * the same word with a slip of the pen. Only an opinion; the table has the last word.
 */
import { perLanguage } from '../../../core/i18n';
import { dedupeKey } from '../../../core/logic/text';
import { endings as uk } from '../content/uk/endings';

let endings: readonly string[] = [];
const use = (l: string) => (endings = l.split(/\s+/).filter(Boolean).sort((a, b) => b.length - a.length));
use(uk);
void perLanguage<string>({ uk }, use).load();

/** A root shorter than this says too little. */
const ROOT_MIN = 3;
/** From this length on one wrong letter is a slip and not another word. */
const SLIP_FROM = 6;

const fold = (s: string): string => dedupeKey(s).replace(/ /g, '');
function root(word: string): string {
  const end = endings.find((e) => word.endsWith(e) && word.length - e.length >= ROOT_MIN);
  return end ? word.slice(0, -end.length) : word;
}

/** One letter wrong, missing, too many, or two in the wrong order. */
function oneSlip(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}

export function alike(a: string, b: string): boolean {
  const [x, y] = [fold(a), fold(b)];
  if (!x || !y) return false;
  return x === y || root(x) === root(y) || (Math.min(x.length, y.length) >= SLIP_FROM && oneSlip(x, y));
}

/** The hint is the word itself, or has it inside: «лісовий» for «ліс». */
export function holds(hint: string, word: string): boolean {
  const [h, w] = [fold(hint), root(fold(word))];
  return alike(hint, word) || (w.length >= ROOT_MIN && h.startsWith(w));
}
