/** All the words of the game. Its screens import this before anything of theirs is drawn. */
import { addTexts } from '../../../core/i18n';
import { spy } from './uk';

addTexts('spy', { uk: spy, de: () => import('./de').then((m) => m.spy), en: () => import('./en').then((m) => m.spy) });
