/**
 * Alias rules for the built-in words (docs/concepts/11-tlumach.md §4, docs/content/tlumach-style.md),
 * read by scripts/check-content.mjs and the unit tests. The war policy is Bunker's
 * (src/games/bunker/content/policy.ts), applied by the script; this file holds the rest.
 *
 * Self-contained on purpose (no imports, erasable TypeScript only): the script loads this file with
 * Node's type stripping. Every pattern is linear.
 */

export const LEVELS = ['easy', 'normal', 'hard'] as const;
export type Level = (typeof LEVELS)[number];

/** Words per level: below the minimum is an error, below the target a warning. */
export const MINIMUMS: Record<Level, number> = { easy: 3000, normal: 11000, hard: 5000 };
export const TARGETS: Record<Level, number> = { easy: 3100, normal: 11800, hard: 5100 };

/** Longest single token (it must fit 320 px in poster type) and longest phrase. */
export const TOKEN_MAX = 14;
export const PHRASE_MAX = 24;

/** Lowercase Ukrainian letters, the typographic apostrophe, hyphens, and single spaces between words. */
export const WORD_RE = /^[а-щьюяґєії’-]+(?: [а-щьюяґєії’-]+){0,3}$/u;

/**
 * Prefixes that must not appear at the start of any token: war and weapons the Bunker list does not
 * cover, death and grief, sex, slurs and insults, drugs. A trailing `$` asks for the whole token.
 */
export const TABOO: readonly string[] = [
  'зброя$', 'збро', 'пістолет', 'рушниц', 'гвинтівк', 'гармат', 'куля$', 'гранат$', 'граната$', 'дрон$', 'ракет', 'вибух', 'військ', 'генерал', 'полковник', 'штурм', 'облог', 'полонен', 'біжен',
  'ворог$', 'бойов', 'бою$', 'десант', 'дезертир', 'капітул', 'мобіліз', 'обеззбро', 'бронежилет', 'госпітал', 'заручник', 'маскувальн', 'муштр', 'призов$', 'призовник', 'протигаз', 'рядовий$', 'снайпер',
  'геноцид', 'депортац', 'терор', 'смерт', 'труна$', 'похорон', 'могил', 'цвинтар', 'вдова$', 'вдівець$', 'сирота$', 'вбив', 'убив', 'самогуб', 'страта$', 'шибениц', 'катуван', 'тортур', 'рабств',
  'секс', 'еротик', 'еротом', 'порно', 'ґвалтув', 'зґвалт', 'згвалт', 'дефлорац', 'еякуляц', 'домаган', 'коханк', 'коханець$', 'проститу',
  'наркот', 'наркоман', 'героїн$', 'кокаїн', 'алкоголік', 'п’яниц',
  'рак$', 'інсульт', 'інфаркт', 'аборт', 'вагітн', 'безплідд', 'інвалід', 'дурдом', 'психлікарн', 'дебіл', 'ідіот', 'кретин', 'циган', 'жид$', 'негр',
  'росія', 'росій', 'москв', 'кремл', 'радянськ', 'совок$',
];

/**
 * Pairs that share a beginning but are clearly different things to explain. Everything else with a
 * long common beginning is reported, because guessing one gives the other away.
 */
export const SAME_START_OK: ReadonlyArray<readonly [string, string]> = [
  ['голуб', 'голубці'],
  ['комплекс', 'комплімент'],
  ['конспект', 'конспірація'],
  ['мікрофон', 'мікрохвильовка'],
  ['переможець', 'перемотувати'],
  ['принцеса', 'принциповий'],
  ['темперамент', 'температура'],
];

const letters = (s: string): string => s.replace(/[’ -]/g, '');

/**
 * True when two single words begin alike for most of the shorter one («гойдалка» / «гойдатися»). Set
 * phrases are exempt: «крокодил» does not give away «крокодилячі сльози».
 */
export function sameStart(a: string, b: string): boolean {
  if (a.includes(' ') || b.includes(' ')) return false;
  const x = letters(a);
  const y = letters(b);
  const n = Math.min(x.length, y.length);
  let i = 0;
  while (i < n && x[i] === y[i]) i++;
  return i >= 5 && i >= n * 0.6;
}

/** The problems of one word on its own. Empty: clean. */
export function wordProblems(w: unknown): string[] {
  if (typeof w !== 'string' || w === '') return ['not a word'];
  const out: string[] = [];
  if (!WORD_RE.test(w)) out.push('only lowercase Ukrainian letters, ’, hyphens and single spaces');
  if ([...w].length > PHRASE_MAX) out.push(`over ${PHRASE_MAX} characters`);
  const tokens = w.split(' ');
  for (const t of tokens) {
    if ([...t].length > TOKEN_MAX) out.push(`«${t}» is over ${TOKEN_MAX} characters`);
    for (const p of TABOO) if (p.endsWith('$') ? t === p.slice(0, -1) : t.startsWith(p)) out.push(`taboo «${p.replace('$', '')}»`);
  }
  if ([...w].length < 2) out.push('too short');
  return out;
}
