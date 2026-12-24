/** The built-in subjects. Imported by the screens only, so the menu opens without them. */
import list from '../content/uk/themes.json';
import type { Theme } from './engine';

export const THEMES: readonly Theme[] = list;

/** The themes in play: everything that is not switched off, and never nothing. */
export function themesOn(off: readonly string[]): readonly Theme[] {
  const on = THEMES.filter((x) => !off.includes(x.id));
  return on.length ? on : THEMES;
}
