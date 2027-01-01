/** The built-in subjects of the language in use. Imported by the screens only, so the menu opens without them. */
import { signal } from '@preact/signals';
import { perLanguage } from '../../../core/i18n';
import { GERMAN } from '../../../i18n/languages';
import uk from '../content/uk/themes.json';
import type { Theme } from './engine';

export const allThemes = signal<readonly Theme[]>(uk);
void perLanguage<readonly Theme[]>({ uk, ...(GERMAN ? { de: () => import('../content/de/themes.json').then((m) => m.default) } : {}) }, (list) => (allThemes.value = list), 'artist').load();

/** The themes in play: everything that is not switched off, and never nothing. */
export function themesOn(off: readonly string[]): readonly Theme[] {
  const on = allThemes.value.filter((x) => !off.includes(x.id));
  return on.length ? on : allThemes.value;
}
