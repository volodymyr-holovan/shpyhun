/** All the words of the game. Its screens import this before anything of theirs is drawn. */
import { addTexts } from '../../../core/i18n';
import { tlumach } from './uk';

addTexts('tlumach', { uk: tlumach, de: () => import('./de').then((m) => m.tlumach), en: () => import('./en').then((m) => m.tlumach) });
