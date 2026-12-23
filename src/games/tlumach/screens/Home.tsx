/** «Тлумач» home (docs/concepts/11-tlumach.md §2.1): the dictionary entry, «Правила», one action. */
import { useEffect, useState } from 'preact/hooks';
import { Button, Dialog, IconButton, Row, Screen } from '../../../core/ui/components';
import { Icon } from '../../../core/ui/icons';
import { navigate, resetTo } from '../../../core/ui/nav';
import { t } from '../../../core/i18n';
import { START_ROUTE } from '../../registry';
import { endGame, hasUnfinished, loadWords } from '../state/store';
import { Entry } from './parts';

export function HomeScreen() {
  const unfinished = hasUnfinished();
  const [confirmDrop, setConfirmDrop] = useState(false);
  useEffect(() => {
    void loadWords();
  }, []);
  return (
    <Screen name="tlumach-home" game="tlumach" night>
      <div class="tl-home">
        <div class="tl-band">
          <button type="button" class="tl-band__back" onClick={() => resetTo(START_ROUTE)}>
            <Icon name="back" />
            <span>{t('tlumach.home.back')}</span>
          </button>
          <IconButton icon="gear" label={t('core.menu.settings')} class="tl-band__end" onClick={() => navigate({ name: 'settings' })} />
        </div>
        <div class="tl-home__body">
          <Entry heading />
        </div>
        <nav class="tl-home__rows" aria-label={t('tlumach.home.sectionsLabel')}>
          <Row label={t('tlumach.home.rules')} onClick={() => navigate({ name: 'tlumach/rules' })} />
        </nav>
        <div class="tl-dock">
          {unfinished ? (
            <>
              <Button kind="ghost" block onClick={() => setConfirmDrop(true)}>
                {t('tlumach.home.drop')}
              </Button>
              <Button kind="primary" size="lg" block onClick={() => navigate({ name: 'tlumach/game' })}>
                {t('tlumach.home.continue')}
              </Button>
            </>
          ) : (
            <Button kind="primary" size="lg" block onClick={() => navigate({ name: 'tlumach/setup' })}>
              {t('tlumach.home.newGame')}
            </Button>
          )}
        </div>
      </div>
      <Dialog
        open={confirmDrop}
        title={t('tlumach.home.dropTitle')}
        onClose={() => setConfirmDrop(false)}
        actions={[
          {
            label: t('tlumach.home.drop'),
            kind: 'primary',
            onClick: () => {
              endGame();
              setConfirmDrop(false);
            },
          },
          { label: t('tlumach.home.dropKeep'), kind: 'secondary', onClick: () => setConfirmDrop(false) },
        ]}
      >
        <p>{t('tlumach.home.dropBody')}</p>
      </Dialog>
    </Screen>
  );
}
