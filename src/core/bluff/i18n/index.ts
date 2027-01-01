/** The words these games share; each of them imports this beside its own. */
import { addTexts } from '../../i18n';
import { GERMAN } from '../../../i18n/languages';
import { bluff } from './uk';

addTexts('bluff', { uk: bluff, ...(GERMAN ? { de: () => import('./de').then((m) => m.bluff) } : {}) });
