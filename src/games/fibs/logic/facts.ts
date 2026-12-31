/**
 * The facts of «Брехалище», a file for a category (content/<lang>/<id>.txt), each a chunk that comes when
 * it may be needed. A line is «fact with ___ | answer | other ways to say it; … | lie; lie; lie; lie»;
 * docs/facts/ holds the same lines with their sources. New ones go to the end of a file.
 */
import { drawIndex, type Deck } from '../../../core/logic/deck';
import { listOfLines } from '../../../core/logic/lines';
import { cryptoU32, type U32Source } from '../../../core/logic/random';
import { locale } from '../../../core/i18n';
import { FALLBACK_LANGUAGE } from '../../../i18n/languages';

export const CATEGORIES = [
  'animals', 'nature', 'space', 'science', 'medicine', 'people', 'politics', 'history', 'places', 'laws', 'money', 'inventions', 'internet',
  'sport', 'videogames', 'cinema', 'music', 'art', 'books', 'food', 'fashion', 'customs', 'records', 'crooks', 'transport', 'ukraine',
] as const;
export type Category = (typeof CATEGORIES)[number];

export interface Fact {
  cat: string;
  /** Its line in the list, and how many lines that has: each phone remembers what it has seen. */
  at: number;
  of: number;
  /** With BLANK in it. */
  text: string;
  answer: string;
  also: string[];
  lies: string[];
}
export const BLANK = '___';

type Entry = Pick<Fact, 'text' | 'answer' | 'also' | 'lies'>;
const some = (s: string | undefined): string[] => (s ? s.split(';').map((x) => x.trim()).filter(Boolean) : []);
export const readFacts = (text: string): Entry[] =>
  listOfLines(text).map((l) => {
    const [fact = '', answer = '', also, lies] = l.split(' | ');
    return { text: fact, answer, also: some(also), lies: some(lies) };
  });

/** By language: how to fetch each file. */
const files: Readonly<Record<string, Record<string, () => Promise<string>>>> = {
  uk: import.meta.glob<string>('../content/uk/*.txt', { query: '?raw', import: 'default' }),
};
const lists = new Map<string, Promise<readonly Entry[]>>();

/** The facts of a category; rejects when it cannot be fetched, and may be asked again. */
export function factsOf(cat: string): Promise<readonly Entry[]> {
  const lang = files[locale.peek()] ? locale.peek() : FALLBACK_LANGUAGE;
  const key = `../content/${lang}/${cat}.txt`;
  let list = lists.get(key);
  if (!list) {
    const load = files[lang]![key];
    list = load ? load().then(readFacts) : Promise.reject(new Error(`no facts: ${cat}`));
    lists.set(key, list);
    list.catch(() => lists.delete(key));
  }
  return list;
}

/** One that this phone has not seen for the longest time. `not`: the one on the table, when somebody knows it. */
export async function drawFact(cat: string, deckOf: (cat: string, size: number) => Deck, not = -1, rng: U32Source = cryptoU32): Promise<Fact> {
  const list = await factsOf(cat);
  const at = drawIndex(deckOf(cat, list.length), (i) => i !== not, rng);
  return { cat, at, of: list.length, ...list[at]! };
}
