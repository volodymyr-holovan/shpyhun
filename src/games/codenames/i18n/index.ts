/** All the words of the game. Its screens import this before anything of theirs is drawn. */
import { addTexts } from '../../../core/i18n';
import { codenames } from './uk';

addTexts('codenames', { uk: codenames, de: () => import('./de').then((m) => m.codenames), en: () => import('./en').then((m) => m.codenames) });
