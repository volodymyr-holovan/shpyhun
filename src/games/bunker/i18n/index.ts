/** All the words of the game. Its screens import this before anything of theirs is drawn. */
import { addTexts } from '../../../core/i18n';
import { GERMAN } from '../../../i18n/languages';
import { bunker } from './uk';

addTexts('bunker', { uk: bunker, ...(GERMAN ? { de: () => import('./de').then((m) => m.bunker) } : {}) });
