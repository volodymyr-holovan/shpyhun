/**
 * When two hints are one (docs/concepts/19-just-one.md §2): the same letters, another form of the word, or
 * the same word with a slip of the pen. Only an opinion; the table has the last word.
 */
import { perLanguage } from '../../../core/i18n';
import { dedupeKey } from '../../../core/logic/text';
import { endings as uk } from '../content/uk/endings';

let endings: readonly string[] = [];
/** What the words of a language do besides their endings. */
let lang = '';
/** From this length on a word is looked for at the end of a hint: «Haustür» for «Tür», «toothbrush» for «brush», but not «service» for «ice». */
const GLUED: Readonly<Record<string, number>> = { de: 3, en: 4 };
const use = (l: string, of = '') => {
  endings = l.split(/\s+/).filter(Boolean).sort((a, b) => b.length - a.length);
  lang = of;
};
use(uk);
void perLanguage<string>({ uk, de: () => import('../content/de/endings').then((m) => m.endings), en: () => import('../content/en/endings').then((m) => m.endings) }, use).load();

/** A root shorter than this says too little. */
const ROOT_MIN = 3;
/** From this length on one wrong letter is a slip and not another word. */
const SLIP_FROM = 6;

const UMLAUTS: Readonly<Record<string, string>> = { ä: 'a', ö: 'o', ü: 'u', ß: 'ss' };
const fold = (s: string): string => dedupeKey(s).replace(/[ äöüß]/g, (c) => UMLAUTS[c] ?? '');
function root(word: string): string {
  const end = endings.find((e) => word.endsWith(e) && word.length - e.length >= ROOT_MIN);
  const bare = end ? word.slice(0, -end.length) : word;
  // «sun» and «sunny», «run» and «running».
  return lang === 'en' && bare.length > ROOT_MIN && bare.at(-1) === bare.at(-2) ? bare.slice(0, -1) : bare;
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
  // «Handy» and «Handys», «Insel» and «Inseln».
  const [short, long] = x.length < y.length ? [x, y] : [y, x];
  if (lang === 'de' && short.length >= 4 && (long === `${short}s` || long === `${short}n`)) return true;
  return x === y || root(x) === root(y) || (Math.min(x.length, y.length) >= SLIP_FROM && oneSlip(x, y));
}

/** The hint is the word itself, or has it inside: «лісовий» for «ліс». */
export function holds(hint: string, word: string): boolean {
  const [h, whole] = [fold(hint), fold(word)];
  const cut = root(whole);
  // What is left of an English word may be the beginning of anything: «town» for «tower».
  const w = lang === 'en' && cut.length < 4 ? whole : cut;
  return alike(hint, word) || (w.length >= ROOT_MIN && h.startsWith(w)) || (whole.length >= (GLUED[lang] ?? Infinity) && h.length >= whole.length + 3 && h.endsWith(whole));
}
