/**
 * App-wide device preferences, shared by every game. Stored under the `settings` key.
 */
import { effect, signal } from '@preact/signals';
import { schedule } from './storage';
import { bool, isObj, oneOf, own, type Reader } from './data';

export type Theme = 'system' | 'light' | 'dark';
export type RevealStyle = 'hold' | 'tap';

export interface Settings {
  /** @deprecated Unused since 1.6: every game has its own colour. Kept so older versions can read a backup. */
  theme: Theme;
  /**
   * @deprecated Unused since 1.2: cards always open with a short hold (the tap mode re-opened a
   * brushing leak once cards stay open until passed). Kept so older backups still parse.
   */
  reveal: RevealStyle;
  haptics: boolean;
  sound: boolean;
  keepAwake: boolean;
  /** UI language (BCP 47) or 'system'. See src/core/i18n. */
  language: string;
}

export const DEFAULT_SETTINGS: Settings = { theme: 'system', reveal: 'hold', haptics: true, sound: true, keepAwake: true, language: 'system' };

const LANG_RE = /^(system|[a-z]{2,3}(-[A-Za-z0-9]{2,8})?)$/;

export function parseSettings(raw: unknown): Settings | null {
  if (!isObj(raw)) return null;
  const d = DEFAULT_SETTINGS;
  const lang = own(raw, 'language');
  return {
    theme: oneOf(own(raw, 'theme'), ['system', 'light', 'dark'] as const, d.theme),
    reveal: oneOf(own(raw, 'reveal'), ['hold', 'tap'] as const, d.reveal),
    haptics: bool(own(raw, 'haptics'), d.haptics),
    sound: bool(own(raw, 'sound'), d.sound),
    keepAwake: bool(own(raw, 'keepAwake'), d.keepAwake),
    language: typeof lang === 'string' && LANG_RE.test(lang) ? lang : d.language,
  };
}

export const settings = signal<Settings>(DEFAULT_SETTINGS);

export function patchSettings(patch: Partial<Settings>): void {
  settings.value = { ...settings.value, ...patch };
}

let persisting = false;

/** Read the saved settings and start persisting them. */
export function bootSettings(read: Reader): void {
  settings.value = read('settings', parseSettings) ?? DEFAULT_SETTINGS;
  if (persisting) return;
  persisting = true;
  effect(() => {
    const v = settings.value;
    schedule('settings', () => v);
  });
}

export function resetSettings(): void {
  settings.value = DEFAULT_SETTINGS;
}
