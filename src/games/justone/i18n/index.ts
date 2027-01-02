/** All the words of the game. Its screens import this before anything of theirs is drawn. */
import { addTexts } from '../../../core/i18n';
import { justone } from './uk';

addTexts('justone', { uk: justone, de: () => import('./de').then((m) => m.justone), en: () => import('./en').then((m) => m.justone) });
