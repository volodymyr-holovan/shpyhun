/**
 * The message catalog: every namespace of every area. The start needs little of it, the shell's own words
 * and each game's name (src/games/<id>/i18n/<lang>/shell.ts); a game brings the rest together with its
 * screens (src/games/<id>/i18n/index.ts).
 *
 * Another language adds `src/i18n/<lang>.ts` with the same shape as `uk` here, and a line to SHELLS
 * (docs/I18N.md, «Adding a language»).
 */
import type { Begun, Sources, Translation } from '../core/i18n';
import { core } from '../core/i18n/uk';
import type { bluff } from '../core/bluff/i18n/uk';
import type { spy } from '../games/spy/i18n/uk';
import type { mafia } from '../games/mafia/i18n/uk';
import type { bunker } from '../games/bunker/i18n/uk';
import type { tlumach } from '../games/tlumach/i18n/uk';
import type { artist } from '../games/artist/i18n/uk';
import type { telephone } from '../games/telephone/i18n/uk';
import type { justone } from '../games/justone/i18n/uk';
import type { codenames } from '../games/codenames/i18n/uk';
import type { balderdash } from '../games/balderdash/i18n/uk';
import type { fibs } from '../games/fibs/i18n/uk';
import { shell as spyShell } from '../games/spy/i18n/uk/shell';
import { shell as mafiaShell } from '../games/mafia/i18n/uk/shell';
import { shell as bunkerShell } from '../games/bunker/i18n/uk/shell';
import { shell as tlumachShell } from '../games/tlumach/i18n/uk/shell';
import { shell as artistShell } from '../games/artist/i18n/uk/shell';
import { shell as telephoneShell } from '../games/telephone/i18n/uk/shell';
import { shell as justoneShell } from '../games/justone/i18n/uk/shell';
import { shell as codenamesShell } from '../games/codenames/i18n/uk/shell';
import { shell as balderdashShell } from '../games/balderdash/i18n/uk/shell';
import { shell as fibsShell } from '../games/fibs/i18n/uk/shell';

/** Every message there is, as the code may ask for it. */
export type Catalog = { core: typeof core; bluff: typeof bluff; spy: typeof spy; mafia: typeof mafia; bunker: typeof bunker; tlumach: typeof tlumach; artist: typeof artist; telephone: typeof telephone; justone: typeof justone; codenames: typeof codenames; balderdash: typeof balderdash; fibs: typeof fibs };

/** What is there from the first moment. */
export const uk = { core, spy: spyShell, mafia: mafiaShell, bunker: bunkerShell, tlumach: tlumachShell, artist: artistShell, telephone: telephoneShell, justone: justoneShell, codenames: codenamesShell, balderdash: balderdashShell, fibs: fibsShell };

/** The same for the other languages, fetched when one is chosen: `de: () => import('./de').then((m) => m.shell)`. */
export const SHELLS: Sources<Translation<typeof uk> | Begun<typeof uk>> = {
  uk,
  de: () => import('./de').then((m) => m.shell),
  en: () => import('./en').then((m) => m.shell),
  ru: () => import('./ru').then((m) => m.shell),
};
