/** All the words of the game. Its screens import this before anything of theirs is drawn. */
import { addTexts } from '../../../core/i18n';
import { mafia } from './uk';

addTexts('mafia', { uk: mafia, de: () => import('./de').then((m) => m.mafia), en: () => import('./en').then((m) => m.mafia) });
