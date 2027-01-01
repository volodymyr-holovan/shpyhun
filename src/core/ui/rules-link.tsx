/** The rules for rooms and the privacy policy: a page of the site, opened in the browser. */
import { privacyPage } from '../platform/address';
import { t } from '../i18n';

export const RulesLink = () => (
  <>
    {t('core.online.accept')}{' '}
    <a class="text-link" href={privacyPage()} target="_blank" rel="noopener noreferrer">
      {t('core.online.rules')}
    </a>
    .
  </>
);
