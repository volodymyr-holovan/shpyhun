/** All the words of the game. Its screens import this before anything of theirs is drawn. */
import { addTexts } from '../../../core/i18n';
import { telephone } from './uk';

addTexts('telephone', { uk: telephone, de: () => import('./de').then((m) => m.telephone), en: () => import('./en').then((m) => m.telephone) });
