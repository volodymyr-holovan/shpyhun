/** The words these games share; each of them imports this beside its own. */
import { addTexts } from '../../i18n';
import { bluff } from './uk';

addTexts('bluff', { uk: bluff, de: () => import('./de').then((m) => m.bluff), en: () => import('./en').then((m) => m.bluff) });
