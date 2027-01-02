/** All the words of the game. Its screens import this before anything of theirs is drawn. */
import { addTexts } from '../../../core/i18n';
import { artist } from './uk';

addTexts('artist', { uk: artist, de: () => import('./de').then((m) => m.artist), en: () => import('./en').then((m) => m.artist) });
