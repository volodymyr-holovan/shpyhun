/** Another language, chosen by the player: from now on the app opens in it, whatever the phone is set to. */
import { setLanguage, t } from '../i18n';
import { patchSettings } from '../state/settings';
import { toast } from './components';

/** Everything changes at once, once the words are here; without them the old language stays. */
export function speak(language: string): void {
  void setLanguage(language).then((ok) => (ok ? patchSettings({ language }) : toast(t('core.settings.languageFailed'))));
}
