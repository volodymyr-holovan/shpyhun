/**
 * The message catalog: every namespace of every area, per language.
 * Ukrainian ships in the bundle and is the fallback for missing keys.
 *
 * Adding a language (docs/I18N.md):
 *   1. create src/core/i18n/<lang>/ and src/games/<id>/i18n/<lang>/ with the same keys,
 *   2. add `<lang>: () => import('./<lang>').then((m) => m.catalog)` to LOADERS,
 *   3. add the built-in content for it (src/games/spy/content/<lang>/).
 */
import { core } from '../core/i18n/uk';
import { spy } from '../games/spy/i18n/uk';
import { mafia } from '../games/mafia/i18n/uk';
import { bunker } from '../games/bunker/i18n/uk';
import { tlumach } from '../games/tlumach/i18n/uk';
import { artist } from '../games/artist/i18n/uk';

export const FALLBACK_LANGUAGE = 'uk';

export const uk = { core, spy, mafia, bunker, tlumach, artist };

export type Catalog = typeof uk;

/** Lazily loaded languages (none yet). */
export const LOADERS: Record<string, () => Promise<unknown>> = {};
