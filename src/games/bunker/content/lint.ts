/**
 * «Бункер» content rules for the built-in modules (docs/concepts/09-bunker.md §6.1, §7), read by
 * scripts/check-content.mjs and the unit tests. The war policy lives in policy.ts; these are the
 * other stop-lists and the style checks. Human review stays part of the process: a stem list
 * catches the obvious, not everything.
 *
 * Self-contained on purpose (no imports, erasable TypeScript only): the validator loads this file
 * directly with Node's type stripping.
 *
 * Every pattern is a literal stem behind a Cyrillic-safe word start `(?<!\p{L})`, with the `u` and
 * `i` flags; a trailing `$` asks for a whole word. No unbounded quantifier is ever nested, so
 * matching is linear.
 */

/** Hard caps in characters (§5.1). */
export const CAPS = {
  trait: 32,
  body: 20,
  catTitle: 40,
  catText: 280,
  feature: 60,
  threat: 120,
  name: 40,
  description: 120,
  perCategory: 500,
} as const;

/** Trait categories in dossier order, then the bunker categories. */
export const TRAIT_CATS = ['profession', 'body', 'health', 'hobby', 'baggage', 'fact'] as const;
export const ALL_CATS = [...TRAIT_CATS, 'catastrophe', 'feature', 'threat'] as const;

/** Content counts: the hard minimums (errors) and the targets (warnings) per module rating (§5.6). */
export const MINIMUMS = {
  base: { profession: 40, body: 20, health: 30, hobby: 30, baggage: 30, fact: 30, catastrophe: 10, feature: 15, threat: 10 },
  // The 16+ module adds to the base and is never dealt alone; its floor is about a third of its target.
  '16': { profession: 10, body: 4, health: 6, hobby: 6, baggage: 8, fact: 10, catastrophe: 4, feature: 4, threat: 4 },
} as const;
export const TARGETS = {
  base: { profession: 120, body: 40, health: 60, hobby: 80, baggage: 80, fact: 80, catastrophe: 25, feature: 40, threat: 30 },
  '16': { profession: 30, body: 10, health: 20, hobby: 20, baggage: 25, fact: 30, catastrophe: 10, feature: 10, threat: 10 },
} as const;

/**
 * Awkward feminine forms (§5.2). A profession whose `f` form is on this list is rephrased
 * («Пілот» → «Льотчик / Льотчиця») or written as a common-gender `t`. Most collide with another word.
 */
export const FEMININE_BLOCKLIST: readonly string[] = [
  'Пілотка', // a cap
  'Капітанка',
  'Штурманка',
  'Боцманка',
  'Майорка', // an island
  'Сантехніка', // plumbing
  'Механіка', // mechanics
  'Фізика', // physics
  'Хіміка',
  'Математика', // mathematics
  'Ботаніка', // botany
  'Технічка',
  'Машиністка', // a typist
  'Лікарша', // colloquial, dismissive
  'Директриса',
  'Кухарша',
  'Столярка', // a joinery shop
  'Слюсарка', // a metalwork shop
  'Двірничка', // also a cleaning cupboard
];

/** Alcohol, drugs and crime: errors in a `rating: "base"` module. */
export const BASE_FORBIDDEN: readonly string[] = [
  'алкогол', 'горілк', 'горілоч', 'пиво$', 'пива$', 'пивн', 'вино$', 'вина$', 'винн', 'коньяк', 'віскі$', 'ром$', 'самогон', 'настоянк', 'наливк',
  'п’ян', 'похміл', 'бар$', 'наркот', 'наркоман', 'травичк', 'косяк', 'кайф', 'тютюн', 'цигар', 'сигар', 'кальян', 'вейп', 'курець', 'курц', 'курил',
  'в’язниц', 'тюрм', 'зек$', 'ув’язн', 'злочин', 'кримінал', 'крадіж', 'краде', 'вкрад', 'злоді', 'грабіж', 'пограбув', 'контрабанд', 'шахра', 'бандит',
  'казино', 'азартн', 'ставки$', 'букмекер',
];

/** Psychiatric and neurodevelopmental diagnoses and disabilities: errors in base health. */
export const BASE_HEALTH_FORBIDDEN: readonly string[] = [
  'депрес', 'тривожн', 'розлад', 'шизо', 'біполяр', 'аутизм', 'аутист', 'сдуг$', 'гіперактивн', 'обсесив', 'компульс', 'окр$', 'панічн', 'психоз',
  'психіч', 'неврасте', 'невроз', 'дислекс', 'птср$', 'фобі', 'клаустро', 'деменц', 'альцгеймер', 'епілеп', 'синдром дауна', 'інвалід', 'візок',
  'ампут', 'протез', 'незряч', 'сліп', 'глух', 'німот', 'паралі', 'параліч', 'церебральн',
];

/** Pregnancy and fertility: errors in every module. */
export const PREGNANCY_FORBIDDEN: readonly string[] = [
  'вагітн', 'безплід', 'плідн', 'фертильн', 'пологи$', 'пологів$', 'пологов', 'ЕКО$', 'контрацеп', 'дітородн', 'зачат', 'репродукт',
];

/** Taboos (§6.1): errors anywhere, 16+ included. Slurs, sexual content, self-harm, real brands and Russian-culture references. */
export const TABOO: readonly string[] = [
  'самогуб', 'суїцид', 'самоушкодж', 'зґвалт', 'сексуал', 'секс$', 'сексі$', 'порн', 'еротик', 'інтим',
  'кацап', 'москал', 'жид', 'нігер', 'негр', 'педик', 'гомик', 'дебіл', 'ідіот', 'кретин', 'даун$', 'каліка', 'жирун', 'товстун', 'карлик', 'циган',
  'росія$', 'росії$', 'росією$', 'росіян', 'російськ', 'москв', 'путін', 'кремл', 'радянськ', 'ссср$',
  'айфон', 'iphone', 'samsung', 'кока-кол', 'макдональдз', 'макдак', 'google', 'гугл', 'інстаграм', 'тікток', 'ютуб', 'фейсбук', 'нетфлікс', 'lego', 'лего$',
];

/**
 * Neutral `t` texts in profession and fact that look gendered (warnings): past-tense verbs anywhere,
 * and -ий/-ій adjectives as the last word (an adjective before a noun agrees with the noun, not the person).
 */
const PAST_SUFFIXES = ['ав', 'яв', 'ив', 'їв', 'ла'];
const ADJ_SUFFIXES = ['ий', 'ій'];
/** Common nouns with those endings that are not gendered (lowercase whole words). */
const GENDERED_OK = new Set([
  'школа', 'сила', 'бджола', 'стола', 'мила', 'ракетка', 'голова', 'хвилина', 'будівля', 'земля', 'неділя', 'стіл', 'острів', 'рукав', 'лев',
  'київ', 'львів', 'харків', 'чернігів', 'кліщів', 'пів', 'днів', 'років', 'тижнів', 'місяців', 'братів', 'друзів', 'мов', 'слів', 'кілометрів',
  'метрів', 'годинників', 'ключів', 'грибів', 'птахів', 'вареників', 'кактусів', 'зошитів', 'листів', 'сусідів', 'вузлів', 'анекдотів', 'віршів',
  'пісень', 'рецептів', 'вишибала', 'пародій', 'мрій', 'історій', 'подій', 'лінощів', 'дерев', 'рекордів', 'ведмедів', 'кролів', 'котів', 'собак', 'хлопців', 'мовчазний', 'останній', 'той', 'мій', 'свій',
  'чай', 'край', 'рай', 'покрій', 'кий', 'вулкан', 'пілотів', 'потягів', 'турнірів', 'фокусів', 'конкурсів', 'тракторів', 'автобусів', 'човнів',
]);
const WORD_RE = /(?<!\p{L})\p{L}[\p{L}’]{0,40}/gu;

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Compile a stem list into one linear, case-insensitive matcher. */
export function stemMatcher(stems: readonly string[]): (text: string) => string[] {
  // Made at its first use: no start of the app needs it.
  let re: RegExp | null = null;
  const parts = () => stems.map((s) => (s.endsWith('$') ? escape(s.slice(0, -1)) + '(?!\\p{L})' : escape(s)).replace(/ /g, '\\s{1,3}'));
  return (text: string): string[] => {
    if (typeof text !== 'string' || text === '') return [];
    const s = text.length > 4000 ? text.slice(0, 4000) : text;
    re ??= new RegExp('(?<!\\p{L})(?:' + parts().join('|') + ')', 'giu');
    return Array.from(s.matchAll(re), (m) => m[0]);
  };
}

export const baseForbiddenHits = stemMatcher(BASE_FORBIDDEN);
export const baseHealthHits = stemMatcher(BASE_HEALTH_FORBIDDEN);
export const pregnancyHits = stemMatcher(PREGNANCY_FORBIDDEN);
export const tabooHits = stemMatcher(TABOO);

/** Words of a neutral text that look gendered (a warning, not an error). */
export function genderedWords(text: string): string[] {
  if (typeof text !== 'string') return [];
  const out: string[] = [];
  const words = Array.from(text.slice(0, 400).matchAll(WORD_RE), (m) => m[0]);
  words.forEach((word, i) => {
    const w = word.toLocaleLowerCase('uk');
    if (w.length < 4 || GENDERED_OK.has(w)) return;
    if (PAST_SUFFIXES.some((s) => w.endsWith(s)) || (i === words.length - 1 && ADJ_SUFFIXES.some((s) => w.endsWith(s)))) out.push(word);
  });
  return out;
}

const RQ = String.fromCodePoint(0x2019);
/** Wrong apostrophes: straight, backtick, modifier letter, acute, left quote (use ’). */
export const BAD_APOSTROPHE = /['`ʼ´‘]/u;
export const STRAIGHT_QUOTES = /["„“”]/u;
export const SPACED_HYPHEN = / - /u;
export const TRAILING_PUNCT = /[.!?,;:]$/u;
export const INVISIBLE = new RegExp(
  '[' +
    [[0, 8], [11, 12], [14, 31], [127, 159], [0xad, 0xad], [0x200b, 0x200f], [0x202a, 0x202e], [0x2060, 0x206f], [0xfeff, 0xfeff]]
      .map(([a, b]) => String.fromCodePoint(a!) + '-' + String.fromCodePoint(b!))
      .join('') +
    ']',
  'u',
);

/** Typography problems of one content text (errors). */
export function typographyProblems(text: string): string[] {
  const out: string[] = [];
  if (text !== text.trim() || /\s{2}/u.test(text)) out.push('extra spaces');
  if (BAD_APOSTROPHE.test(text)) out.push(`wrong apostrophe (use ${RQ})`);
  if (STRAIGHT_QUOTES.test(text)) out.push('straight quotes (use «»)');
  if (SPACED_HYPHEN.test(text)) out.push('« - » where — is meant');
  if (INVISIBLE.test(text)) out.push('invisible character');
  if (TRAILING_PUNCT.test(text)) out.push('trailing punctuation');
  const first = text.charAt(0);
  if (first !== first.toLocaleUpperCase('uk')) out.push('lowercase start');
  return out;
}
