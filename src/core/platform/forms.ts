/**
 * The two Google forms of docs/concepts/25-clearer-play.md §7. The app sends nothing: it opens a form in the
 * browser with the version, the kind of device and the game filled in, where the player can read and change them.
 */
import { currentVersion } from './update';
import { inNativeShell } from './platform';

const FORMS = 'https://docs.google.com/forms/d/e/';
const STORY = { id: '1FAIpQLScAgh8kb18BH7nvt9BiScUNBICaiO0YtFduuknBCZRLRuwVfw', version: 'entry.1039596276', game: 'entry.332051631' };
const BUG = { id: '1FAIpQLScAJ1x9o1xHtKltNBQp3KKrX6c7eNXBvFlBU5z4SM8dwEJRmA', version: 'entry.1051159170', game: 'entry.769233556' };

/** The games as the forms spell them: an answer is filled in only when it is one of the form's own. */
const ANSWERS: Record<string, string> = {
  spy: 'Шпигун / Spion',
  mafia: 'Мафія / Mafia',
  bunker: 'Бункер / Bunker',
  tlumach: 'Alias',
  artist: 'Зайвий художник / Kunstfälscher',
  telephone: 'Зіпсований телефон / Stille Post',
  justone: 'Just One',
  codenames: 'Codenames',
  balderdash: '17%',
  fibs: 'Брехалище',
  /** Only the form for faults asks about it. */
  room: 'Кімната, гра з кількох телефонів / Raum, mehrere Handys',
};

/** «1.12.0, app, Android 14, 390×844»: what somebody who repairs a fault asks first, and nothing about the person. */
export function deviceLine(ua = navigator.userAgent, native = inNativeShell()): string {
  const system = /Android [\d.]+/.exec(ua)?.[0] ?? /(?:iPhone|CPU) OS [\d_]+/.exec(ua)?.[0].replace(/.*OS /, 'iOS ').replace(/_/g, '.') ?? /Windows|Mac OS X|CrOS|Linux/.exec(ua)?.[0] ?? '';
  // Most browsers also name the one they are made of: the first of this list that is there is the one.
  const named = ['Firefox', 'Edg', 'SamsungBrowser', 'CriOS', 'Chrome', 'Version'].find((b) => ua.includes(`${b}/`));
  const browser = native ? 'app' : named ? `${named === 'Version' ? 'Safari' : named} ${parseInt(ua.slice(ua.indexOf(`${named}/`) + named.length + 1), 10)}` : 'browser';
  return [currentVersion.value, browser, system, `${window.innerWidth}×${window.innerHeight}`].filter(Boolean).join(', ');
}

export function formLink(kind: 'story' | 'bug', game?: string): string {
  const f = kind === 'story' ? STORY : BUG;
  const q = new URLSearchParams({ usp: 'pp_url', [f.version]: deviceLine() });
  if (game && Object.hasOwn(ANSWERS, game) && (kind === 'bug' || game !== 'room')) q.set(f.game, ANSWERS[game]!);
  return `${FORMS}${f.id}/viewform?${q}`;
}
