/**
 * The languages of the app (docs/concepts/18-languages.md, docs/I18N.md). A language is listed here from
 * the day somebody starts on it, and offered to players once it stands in READY.
 */
export const LANGUAGES = { uk: 'Українська', de: 'Deutsch', en: 'English', ru: 'Русский' } as const;
export type Language = keyof typeof LANGUAGES;

/** The language everything is written in first; a message missing elsewhere is shown in it. */
export const FALLBACK_LANGUAGE = 'uk' satisfies Language;

/** Complete enough to be chosen: the shell and at least two games with their content. */
export const READY: readonly Language[] = ['uk'];

/** Every message a third longer and in brackets; only on the dev server and in tests (core/i18n/pseudo.ts). */
export const PSEUDO = 'qps';
