/** All the words of the game. Its screens import this before anything of theirs is drawn. */
import { addTexts } from '../../../core/i18n';
import { GERMAN } from '../../../i18n/languages';
import { spy } from './uk';

addTexts('spy', { uk: spy, ...(GERMAN ? { de: () => import('./de').then((m) => m.spy) } : {}) });
