/**
 * Which version the player was last told about (docs/concepts/25-clearer-play.md §8): after an update the menu
 * offers its patch notes until they have been opened or closed. A new player is told nothing, for to them all is new.
 */
import { computed, signal } from '@preact/signals';
import { resolveLanguage, supportedLanguages } from '../i18n';
import { currentVersion, isNewer, parseVersion } from '../platform/update';
import { FALLBACK_LANGUAGE } from '../../i18n/languages';
import { isObj, own, type Reader } from './data';
import { patchSettings, settings } from './settings';
import { schedule } from './storage';

const K = 'news';
/** The last version without patch notes. */
const BEFORE = '1.11.0';

const told = signal('');

function tell(version: string): void {
  told.value = version;
  schedule(K, () => ({ seen: told.peek() }));
}

export const newsWaits = computed(() => isNewer(currentVersion.value, told.value));
export const newsSeen = (): void => tell(currentVersion.peek());

const parse = (raw: unknown): string | null => {
  const v = isObj(raw) ? own(raw, 'seen') : null;
  return typeof v === 'string' && parseVersion(v) ? v : null;
};

/** After everything else has been read. */
export function bootNews(raw: ReadonlyMap<string, string>, read: Reader): void {
  const was = read(K, parse);
  if (was) return void (told.value = was);
  if (!raw.size) return newsSeen();
  tell(BEFORE);
  // Until 1.12 the app spoke Ukrainian on every phone. Whoever plays in it already goes on in it; the notes offer the other language.
  if (settings.peek().language === 'system' && resolveLanguage('system', navigator.languages ?? [], supportedLanguages()) !== FALLBACK_LANGUAGE) patchSettings({ language: FALLBACK_LANGUAGE });
}
