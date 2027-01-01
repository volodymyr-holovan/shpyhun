/** German: what the start needs (the same as `uk` in catalog.ts). «Брехалище» is not in the German version yet. */
import type { Translation } from '../core/i18n';
import type { uk } from './catalog';
import { core } from '../core/i18n/de';
import { shell as spy } from '../games/spy/i18n/de/shell';
import { shell as mafia } from '../games/mafia/i18n/de/shell';
import { shell as bunker } from '../games/bunker/i18n/de/shell';
import { shell as tlumach } from '../games/tlumach/i18n/de/shell';
import { shell as artist } from '../games/artist/i18n/de/shell';
import { shell as telephone } from '../games/telephone/i18n/de/shell';
import { shell as justone } from '../games/justone/i18n/de/shell';
import { shell as codenames } from '../games/codenames/i18n/de/shell';
import { shell as balderdash } from '../games/balderdash/i18n/de/shell';
import { shell as fibs } from '../games/fibs/i18n/uk/shell';

export const shell: Translation<typeof uk> = { core, spy, mafia, bunker, tlumach, artist, telephone, justone, codenames, balderdash, fibs };
