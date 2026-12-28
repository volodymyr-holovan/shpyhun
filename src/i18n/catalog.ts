/**
 * The message catalog: every namespace of every area, per language.
 * Ukrainian ships with the app and is the fallback for missing keys. The start needs little of it: the
 * shell's own words and each game's name (src/games/<id>/i18n/uk/shell.ts); a game brings the rest
 * together with its screens (src/games/<id>/i18n/index.ts).
 *
 * Adding a language (docs/I18N.md):
 *   1. create src/core/i18n/<lang>/ and src/games/<id>/i18n/<lang>/ with the same keys,
 *   2. add `<lang>: () => import('./<lang>').then((m) => m.catalog)` to LOADERS,
 *   3. add the built-in content for it (src/games/spy/content/<lang>/).
 */
import { core } from '../core/i18n/uk';
import type { spy } from '../games/spy/i18n/uk';
import type { mafia } from '../games/mafia/i18n/uk';
import type { bunker } from '../games/bunker/i18n/uk';
import type { tlumach } from '../games/tlumach/i18n/uk';
import type { artist } from '../games/artist/i18n/uk';
import { shell as spyShell } from '../games/spy/i18n/uk/shell';
import { shell as mafiaShell } from '../games/mafia/i18n/uk/shell';
import { shell as bunkerShell } from '../games/bunker/i18n/uk/shell';
import { shell as tlumachShell } from '../games/tlumach/i18n/uk/shell';
import { shell as artistShell } from '../games/artist/i18n/uk/shell';

export const FALLBACK_LANGUAGE = 'uk';

/** Every message there is, as the code may ask for it. */
export type Catalog = { core: typeof core; spy: typeof spy; mafia: typeof mafia; bunker: typeof bunker; tlumach: typeof tlumach; artist: typeof artist };

/** What is there from the first moment. */
export const uk = { core, spy: spyShell, mafia: mafiaShell, bunker: bunkerShell, tlumach: tlumachShell, artist: artistShell };

/** Lazily loaded languages (none yet). */
export const LOADERS: Record<string, () => Promise<unknown>> = {};
