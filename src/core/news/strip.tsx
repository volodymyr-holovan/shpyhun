/** On the menu after an update, until it is opened or closed; it stands in the page and covers nothing. */
import { newsSeen, newsWaits } from '../state/news';
import { currentVersion } from '../platform/update';
import { Icon } from '../ui/icons';
import { navigate } from '../ui/nav';
import { flood } from '../ui/flood';
import { t } from '../i18n';
import { newsPage } from '../screens/Menu';
import { NewestCut } from './scenes';
import './news.css';

/** «1.12» of 1.12.0, and all of 1.12.1. */
export const short = (v: string): string => v.replace(/\.0$/, '');

/** The picture of the newest version and its name: here, and at the head of the list of all. */
export const NewestField = ({ label }: { label: string }) => (
  <button type="button" class="news-field is-here" onClick={(e) => void flood(e.currentTarget as HTMLElement, () => newsPage.load(), () => navigate({ name: 'news' }))}>
    <span class="news-field__pic">
      <NewestCut />
    </span>
    <span class="news-field__words">
      <b>{label}</b>
      <span>{t('core.news.look')}</span>
    </span>
  </button>
);

export function NewsStrip() {
  if (!newsWaits.value) return null;
  return (
    <aside class="news-strip" aria-label={t('core.news.title')}>
      <NewestField label={t('core.news.strip', { version: short(currentVersion.value) })} />
      <button type="button" class="news-strip__close" aria-label={t('core.common.close')} onClick={newsSeen}>
        <Icon name="close" size={20} />
      </button>
    </aside>
  );
}
