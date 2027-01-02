/** Every game's words, as on a phone where all the screens have been fetched. */
import '../../src/games/spy/i18n';
import '../../src/games/mafia/i18n';
import '../../src/games/bunker/i18n';
import '../../src/games/tlumach/i18n';
import '../../src/games/artist/i18n';
import '../../src/games/telephone/i18n';
import '../../src/games/justone/i18n';
import '../../src/games/codenames/i18n';
import '../../src/games/balderdash/i18n';
import '../../src/games/fibs/i18n';

// Node takes its language from the computer (English on GitHub), and the app opens in it: the tests speak Ukrainian.
Object.defineProperty(navigator, 'languages', { configurable: true, get: () => ['uk-UA'] });
