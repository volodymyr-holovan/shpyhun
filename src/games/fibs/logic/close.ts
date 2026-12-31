/**
 * «Занадто схоже на правду» (docs/concepts/22-fibs.md §4): whether somebody who made something up has hit
 * the answer. Read by the writing page and by scripts/check-content.mjs; erasable TypeScript only.
 *
 * A wrong alarm costs a player one more idea, a missed one puts the truth on the table twice, so in
 * doubt it is close. Never for what stands in the fact itself or in the prepared lies: such words are
 * common property («синдром», «кілометрів»).
 */
import { mistakes } from '../../../core/logic/mistakes.ts';

export interface Known {
  text: string;
  answer: string;
  /** Other ways to say the answer. */
  also: readonly string[];
  lies: readonly string[];
}

/** Latin letters as a Ukrainian would write what is heard; the longest first. */
const SOUNDS: readonly (readonly [string, string])[] = [
  ['shch', 'щ'], ['sch', 'ш'], ['sh', 'ш'], ['ch', 'ч'], ['zh', 'ж'], ['kh', 'х'], ['ph', 'ф'], ['th', 'т'], ['ts', 'ц'], ['ck', 'к'], ['qu', 'кв'], ['ya', 'я'], ['yu', 'ю'], ['ye', 'є'], ['yi', 'ї'], ['oo', 'у'], ['ee', 'і'],
  ['a', 'а'], ['b', 'б'], ['c', 'к'], ['d', 'д'], ['e', 'е'], ['f', 'ф'], ['g', 'г'], ['h', 'х'], ['i', 'і'], ['j', 'дж'], ['k', 'к'], ['l', 'л'], ['m', 'м'], ['n', 'н'], ['o', 'о'], ['p', 'п'], ['q', 'к'], ['r', 'р'], ['s', 'с'], ['t', 'т'], ['u', 'у'], ['v', 'в'], ['w', 'в'], ['x', 'кс'], ['y', 'і'], ['z', 'з'],
];
const LIKE: Readonly<Record<string, string>> = { ґ: 'г', є: 'е', э: 'е', ё: 'е', ї: 'і', й: 'і', и: 'і', ы: 'і', ъ: '', ь: '' };

const light = (word: string): string => word.toLowerCase().normalize('NFD').replace(/(?<![иі])\p{M}/gu, '').normalize('NFC');
/** One spelling for what sounds alike. */
function fold(word: string): string {
  let w = word;
  if (/[a-z]/.test(w)) for (const [from, to] of SOUNDS) w = w.replaceAll(from, to);
  return w.replace(/[ґєэёїйиыъь]/g, (c) => LIKE[c]!).replace(/(.)\1+/gu, '$1');
}
const wordsOf = (s: string): string[] => light(s).replace(/['’ʼ`´‘]/g, '').match(/[\p{L}\p{N}]+/gu) ?? [];

/** The same word, perhaps in another case or with a slip of the finger. */
function same(a: string, b: string): boolean {
  if (a === b) return true;
  if (/\p{N}/u.test(a + b)) return false;
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  // «кіт» and «кит», «рак» and «мак» are different things: a short word may only get an ending.
  if (short.length < 5) return short.length > 2 && long.length - short.length <= 2 && long.startsWith(short);
  const [x, y] = [fold(short), fold(long)];
  let start = 0;
  while (start < x.length && x[start] === y[start]) start++;
  if (start >= 5 && start >= y.length * 0.6) return true;
  // «Кубики» and «бублики»: a hand seldom slips more than once at the beginning.
  const most = !start || y.length < 9 ? 1 : y.length < 13 ? 2 : 3;
  return mistakes(x, y, most) <= most;
}

export function tooClose(guess: string, fact: Known): boolean {
  const said = wordsOf(guess);
  if (!said.length) return false;
  const joined = said.join('');
  const common = [fact.text, ...fact.lies].flatMap(wordsOf);
  return [fact.answer, ...fact.also].some((target) => {
    const words = wordsOf(target);
    const whole = words.join('');
    if (joined === whole) return true;
    // In one piece, or in too many: «дартвейдер»; or in other letters, which are read by ear.
    if ((said.length !== words.length || /[a-z]/.test(joined)) && whole.length > 5 && same(joined, whole)) return true;
    const telling = words.filter((w) => (w.length > 3 || /\p{N}/u.test(w) || (words.length === 1 && w.length > 2)) && !common.some((c) => c === w || (w.length > 4 && same(c, w))));
    return telling.length > 0 && telling.every((w) => said.some((s) => same(s, w)));
  });
}
