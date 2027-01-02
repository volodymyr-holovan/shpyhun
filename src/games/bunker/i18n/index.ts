/** All the words of the game. Its screens import this before anything of theirs is drawn. */
import { addTexts } from '../../../core/i18n';
import { bunker } from './uk';

addTexts('bunker', { uk: bunker, de: () => import('./de').then((m) => m.bunker), en: () => import('./en').then((m) => m.bunker) });
