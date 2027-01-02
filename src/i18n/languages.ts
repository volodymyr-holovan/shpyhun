/**
 * The languages of the app (docs/concepts/18-languages.md, docs/I18N.md). A language is listed here from
 * the day somebody starts on it, and offered to players once it stands in READY.
 */
export const LANGUAGES = { uk: 'Українська', de: 'Deutsch', en: 'English', ru: 'Русский' } as const;
export type Language = keyof typeof LANGUAGES;

/** The language everything is written in first; a message missing elsewhere is shown in it. */
export const FALLBACK_LANGUAGE = 'uk' satisfies Language;
/** What a phone gets whose own languages the app does not speak. */
export const DEFAULT_LANGUAGE = 'en' satisfies Language;

/**
 * A build for the native speaker who reads a translation (`REVIEW=1`, docs/concepts/24-german.md): it speaks
 * German only and lets the page around it change the texts. Players never get one.
 */
export const REVIEW: boolean = typeof __REVIEW__ !== 'undefined' && __REVIEW__;

/**
 * Begun but without a single game: they can be chosen, the menu and the settings speak them (src/i18n/<lang>.ts), and
 * every game stands in grey. What they lack, words and content, is the Ukrainian one, so that saved games and sets stay
 * whole and a room can be joined.
 */
export const STUBS: readonly Language[] = ['en', 'ru'];
/**
 * What a phone opens in until its language has games: an English one, and one the app has no language for, in German
 * (the owner's wish of 2 January 2027). English can still be chosen in the settings. Goes away with the English games.
 */
export const INSTEAD: { readonly [lang: string]: Language } = { en: 'de' };
/** Offered to players. Complete (the shell and at least two games with their content) or one of STUBS. */
// On the dev server the review too has both: the states of the sweep are set up by their Ukrainian names (scripts/review-places.mjs).
export const READY: readonly Language[] = !REVIEW ? ['uk', 'de', ...STUBS] : import.meta.env?.DEV ? ['de', 'uk'] : ['de'];
/** What a game says that has its German words and content (`GameDefinition.languages`). */
export const WITH_GERMAN: readonly Language[] = ['uk', 'de'];

/** Every message a third longer and in brackets; only on the dev server and in tests (core/i18n/pseudo.ts). */
export const PSEUDO = 'qps';
