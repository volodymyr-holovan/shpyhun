/** Everything the search needs in Ukrainian: one chunk, fetched with the page of games. */
import { language } from '../../core/i18n/uk/find';
import { find as spy } from '../../games/spy/i18n/uk/find';
import { find as mafia } from '../../games/mafia/i18n/uk/find';
import { find as bunker } from '../../games/bunker/i18n/uk/find';
import { find as tlumach } from '../../games/tlumach/i18n/uk/find';
import { find as artist } from '../../games/artist/i18n/uk/find';
import { find as telephone } from '../../games/telephone/i18n/uk/find';
import { find as justone } from '../../games/justone/i18n/uk/find';
import { find as codenames } from '../../games/codenames/i18n/uk/find';
import { find as balderdash } from '../../games/balderdash/i18n/uk/find';
import { find as fibs } from '../../games/fibs/i18n/uk/find';
import type { FindTexts } from '../../core/logic/find';

export { language };
/** By game id. */
export const texts: Readonly<Record<string, FindTexts>> = { spy, mafia, bunker, tlumach, artist, telephone, justone, codenames, balderdash, fibs };
