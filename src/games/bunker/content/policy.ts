/**
 * «Бункер» content policy (docs/concepts/09-bunker.md §5.5). This is its only location.
 *
 * - `EXCLUDED_TAGS` is the one decision point for catastrophes: a catastrophe with an excluded tag
 *   never enters the deal. The owner has not decided on war content yet, so war stays excluded.
 * - `WAR_STEMS` is a lint over every other text (traits, features, threats, untagged catastrophes,
 *   the `bunker` UI copy and imported items). It is honest, not complete: an allusion without a listed
 *   stem can still slip through, so human review stays part of the process.
 *
 * Self-contained on purpose (no imports, erasable TypeScript only): scripts/check-content.mjs loads
 * this file directly with Node's type stripping, so the validator and the app share one list.
 */

/** Catastrophe tags (§5.1). */
export const CATASTROPHE_TAGS = ['природа', 'космос', 'епідемія', 'техногенна', 'фантастика', 'інше', 'війна'] as const;
export type CatastropheTag = (typeof CATASTROPHE_TAGS)[number];

/** Tags whose catastrophes are filtered out of the pool. Removing 'війна' brings war catastrophes back and changes nothing else. */
export const EXCLUDED_TAGS: readonly string[] = ['війна'];

/** The tag that exempts a catastrophe from the war lint. */
export const WAR_TAG = 'війна';

/**
 * War-adjacent stems, matched at a Cyrillic-safe word start, case-insensitively.
 * A stem is a plain prefix; `ракетн…удар` is the only two-word pattern.
 */
export const WAR_STEMS: readonly string[] = [
  'укритт', // air-raid shelter
  'тривог', // air-raid alert
  'сирен',
  'приліт',
  'прильот',
  'блекаут',
  'евакуац',
  'АЕС',
  'атомн', // atomic: NPPs and weapons
  'ядерн',
  'радіац',
  'дамб',
  'ГЕС',
  'хімзавод',
  'окупант',
  'окупац',
  'шахед',
  'обстріл',
  'ракетн…удар',
  'війн',
  'воєн',
  'мобілізац',
  'фронт',
  'полон',
  'бомб',
  'вибухівк',
  'снаряд',
  'окоп',
  'бліндаж',
  'мінне поле',
  'солдат',
  'армі',
  'танк',
  'кулемет',
  'автомат калашн',
  'вторгнен',
  'диверс',
  'партизан',
];

/**
 * Words that start with a stem but are not war-adjacent. Each entry is a word prefix (lowercase);
 * a hit is ignored when the whole word starts with one of them.
 */
export const WAR_EXCEPTIONS: ReadonlyArray<readonly [prefix: string, why: string]> = [
  ['ракетк', 'a tennis or badminton racket («ракетка»)'],
  ['фронтенд', 'web development («фронтенд»)'],
  ['фронтон', 'architecture: a gable («фронтон»)'],
  ['полонин', 'a mountain meadow in the Carpathians («полонина»)'],
  ['полонез', 'a dance («полонез»)'],
  ['тривожн', '«тривожність» is anxiety, not an alert; listed to document the boundary (the stem «тривог» does not match it)'],
  ['бомбон', 'a sweet («бомбоньєрка»)'],
  ['танкер', 'a tanker ship'],
  ['диверсифік', 'diversification («диверсифікація»)'],
];

const EXEMPT = WAR_EXCEPTIONS.map(([p]) => p);

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Turn a stem into a pattern: `…` joins two words with a bounded gap, a space allows 1–3 spaces. Bounded quantifiers only. */
const stemPattern = (stem: string): string =>
  stem
    .split('…')
    .map((part) => part.split(' ').map(escape).join('\\s{1,3}'))
    .join('\\p{L}{0,12}\\s{1,3}');

/** One alternation of literals behind a Cyrillic-safe word start. Bounded quantifiers only, so matching is linear. */
let warRe: RegExp | null = null;
const WORD_AT = /[\p{L}’'-]{0,40}/uy;

/** Lint input is capped: content texts are at most a few hundred characters. */
const LINT_MAX = 4000;

/** The war-adjacent hits in a text (the matched words), after the exceptions. Empty: clean. */
export function warHits(text: string): string[] {
  if (typeof text !== 'string' || text === '') return [];
  const s = text.length > LINT_MAX ? text.slice(0, LINT_MAX) : text;
  const hits: string[] = [];
  // Made at its first use: no start of the app needs it.
  const re = (warRe ??= new RegExp('(?<!\\p{L})(?:' + WAR_STEMS.map(stemPattern).join('|') + ')', 'giu'));
  re.lastIndex = 0;
  for (let m = re.exec(s); m !== null; m = re.exec(s)) {
    WORD_AT.lastIndex = m.index;
    const word = (WORD_AT.exec(s)?.[0] ?? m[0]).toLocaleLowerCase('uk');
    if (!EXEMPT.some((p) => word.startsWith(p))) hits.push(m[0]);
    if (m[0] === '') re.lastIndex++;
  }
  return hits;
}

/** True when the catastrophe's tags exempt it from the war lint (a war-tagged catastrophe is governed by the tag switch). */
export const isWarTagged = (tags: readonly string[]): boolean => tags.includes(WAR_TAG);

/** True when a catastrophe must stay out of the pool under the given policy. */
export const isExcluded = (tags: readonly string[], excluded: readonly string[] = EXCLUDED_TAGS): boolean =>
  tags.some((t) => excluded.includes(t));

/** True when war content is excluded by the policy (imports then drop items that hit the lint). */
export const warExcluded = (excluded: readonly string[] = EXCLUDED_TAGS): boolean => excluded.includes(WAR_TAG);
