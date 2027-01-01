/**
 * The languages of the app (docs/concepts/18-languages.md, docs/I18N.md). A language is listed here from
 * the day somebody starts on it, and offered to players once it stands in READY.
 */
export const LANGUAGES = { uk: 'Українська', de: 'Deutsch', en: 'English', ru: 'Русский' } as const;
export type Language = keyof typeof LANGUAGES;

/** The language everything is written in first; a message missing elsewhere is shown in it. */
export const FALLBACK_LANGUAGE = 'uk' satisfies Language;

/**
 * The German version is being read by a native speaker (docs/concepts/24-german.md). Until then it exists only
 * in builds made for that (`REVIEW=1`, vite.config.ts): players get nothing of it, not even the files.
 */
export const GERMAN: boolean = typeof __DE__ !== 'undefined' && __DE__;

/** Complete enough to be chosen: the shell and at least two games with their content. */
// On the dev server both: the states of the sweep are set up by their Ukrainian names (scripts/review-places.mjs).
export const READY: readonly Language[] = !GERMAN ? ['uk'] : import.meta.env?.DEV ? ['de', 'uk'] : ['de'];
/** What a game says that has its German words and content (`GameDefinition.languages`). */
export const WITH_GERMAN: readonly Language[] = GERMAN ? ['uk', 'de'] : ['uk'];

/** Every message a third longer and in brackets; only on the dev server and in tests (core/i18n/pseudo.ts). */
export const PSEUDO = 'qps';
