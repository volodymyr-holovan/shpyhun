/** All the words of the game. Its screens import this before anything of theirs is drawn. */
import '../../../core/bluff/i18n';
import { addTexts } from '../../../core/i18n';
import { balderdash } from './uk';

addTexts('balderdash', { uk: balderdash, de: () => import('./de').then((m) => m.balderdash), en: () => import('./en').then((m) => m.balderdash) });
