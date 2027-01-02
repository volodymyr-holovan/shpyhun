/**
 * The Google forms of docs/concepts/25-clearer-play.md §7: two for every language of the interface. The app sends
 * nothing: it opens a form in the browser with the version, the kind of device and the game filled in, where the player
 * can read and change them.
 */
import { FALLBACK_LANGUAGE, type Language } from '../../i18n/languages';
import { locale, t, type TextKey } from '../i18n';
import { currentVersion } from './update';
import { inNativeShell } from './platform';

type Kind = 'story' | 'bug';

const FORMS: Record<Language, Record<Kind, string>> = {
  uk: { story: '1FAIpQLSfCrWArc8NZ6EAN5nLMeoObcN24MG77ztI5LpDxSws4TvJeOg', bug: '1FAIpQLSdb1Cz3KP4kosJUwkMg_t31afyb9i0NOv9nAo6tZYI0uWCsTg' },
  de: { story: '1FAIpQLSfW8mGd5ctF__8h3FDJnHTyuZYISUMVYiEls20z7mHkPpjj9Q', bug: '1FAIpQLSfw5HX8hIrLu7EtHSlNxSYXB5v_H7FwwnfOSM6C6c5S0VijPw' },
  en: { story: '1FAIpQLSdP9QKz2HoJUAoagSB7SDV709kV2KG2W7QWvYakKL5lBSZuqg', bug: '1FAIpQLSf8K6z9j9hQColgPjmB01CreEufLdf6QPYDBsjTl5DhTYBMGA' },
  ru: { story: '1FAIpQLSffzgcLPlRP9MhnCE3YAl0pyWYqHnvjGQHslQ5dFymyCJtSRg', bug: '1FAIpQLSfMgHjcgxbnJkBBMSDSU-xtM52a0z91kHxnWpl1rL610U6KUA' },
};

/** The fields have the same numbers in every language: the forms are copies of one. */
const FIELDS: Record<Kind, { version: string; game: string }> = {
  story: { version: 'entry.1165522143', game: 'entry.1920827366' },
  bug: { version: 'entry.1709054638', game: 'entry.1282094450' },
};

/** An answer is filled in only when it is one of the form's own, letter for letter: the forms name a game by its title. */
const ASKED: readonly string[] = ['spy', 'mafia', 'bunker', 'tlumach', 'artist', 'telephone', 'justone', 'codenames', 'balderdash', 'fibs'];
/** «Брехалище» is not in the forms of the languages it is not made in. */
const NO_FIBS: readonly string[] = ['de', 'en'];
/** Only the form for faults asks about the room. */
const ROOM: Record<Language, string> = {
  uk: 'Кімната, гра з кількох телефонів',
  de: 'Raum, mehrere Handys',
  en: 'A room, several phones',
  ru: 'Комната, игра с нескольких телефонов',
};

function answer(kind: Kind, lang: Language, game: string): string | null {
  if (game === 'room') return kind === 'bug' ? ROOM[lang] : null;
  if (!ASKED.includes(game) || (game === 'fibs' && NO_FIBS.includes(lang))) return null;
  return t(`${game}.title` as TextKey).replace(/\u00a0%/, '%').replace(/\u00a0/g, ' ');
}

/** «1.12.0, app, Android 14, 390×844»: what somebody who repairs a fault asks first, and nothing about the person. */
export function deviceLine(ua = navigator.userAgent, native = inNativeShell()): string {
  const system = /Android [\d.]+/.exec(ua)?.[0] ?? /(?:iPhone|CPU) OS [\d_]+/.exec(ua)?.[0].replace(/.*OS /, 'iOS ').replace(/_/g, '.') ?? /Windows|Mac OS X|CrOS|Linux/.exec(ua)?.[0] ?? '';
  // Most browsers also name the one they are made of: the first of this list that is there is the one.
  const named = ['Firefox', 'Edg', 'SamsungBrowser', 'CriOS', 'Chrome', 'Version'].find((b) => ua.includes(`${b}/`));
  const browser = native ? 'app' : named ? `${named === 'Version' ? 'Safari' : named} ${parseInt(ua.slice(ua.indexOf(`${named}/`) + named.length + 1), 10)}` : 'browser';
  return [currentVersion.value, browser, system, `${window.innerWidth}×${window.innerHeight}`].filter(Boolean).join(', ');
}

/** The form in the language of the interface. */
export function formLink(kind: Kind, game = ''): string {
  const lang = Object.hasOwn(FORMS, locale.value) ? (locale.value as Language) : FALLBACK_LANGUAGE;
  const fields = FIELDS[kind];
  const q = new URLSearchParams({ usp: 'pp_url', [fields.version]: deviceLine() });
  const known = answer(kind, lang, game);
  if (known) q.set(fields.game, known);
  return `https://docs.google.com/forms/d/e/${FORMS[lang][kind]}/viewform?${q}`;
}
