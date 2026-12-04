/**
 * The game menu: the app's start screen. One poster per game, each drawn by the game itself
 * (GameDefinition.tile) in its own look; the app-wide notices (update, storage) live here.
 */
import { GAMES } from '../../games/registry';
import { navigate } from '../ui/nav';
import { Button, IconButton, Screen } from '../ui/components';
import { Icon } from '../ui/icons';
import { storageIssue } from '../state/data';
import { updateReady, applyUpdate } from '../ui/sw-register';
import { t, tn } from '../i18n';
import { UpdateNotice } from './UpdateCard';

/** App-wide notices: a newer web build, an Android update, storage trouble. */
function Notices() {
  const issue = storageIssue.value;
  return (
    <>
      {updateReady.value && (
        <div class="notice notice--update">
          <p>{t('core.menu.updateAvailable')}</p>
          <Button kind="secondary" onClick={applyUpdate}>
            {t('core.menu.updateButton')}
          </Button>
        </div>
      )}
      <UpdateNotice />
      {issue !== 'none' && (
        <div class="notice">
          <p>{issue === 'unavailable' ? t('core.menu.storageUnavailable') : issue === 'quota' ? t('core.menu.storageQuota') : t('core.menu.storageCorrupt')}</p>
          <button type="button" class="notice__close" aria-label={t('core.menu.close')} onClick={() => (storageIssue.value = 'none')}>
            <Icon name="close" size={18} />
          </button>
        </div>
      )}
    </>
  );
}

export function MenuScreen() {
  return (
    <Screen name="menu">
      <div class="menu">
        <header class="menu__top">
          <IconButton icon="gear" label={t('core.menu.settings')} class="menu__settings" onClick={() => navigate({ name: 'settings' })} />
        </header>
        <div class="menu__notices">
          <Notices />
        </div>
        <nav class="menu__games" aria-label={t('core.menu.gamesLabel')}>
          {GAMES.map((g) => {
            const [min, max] = g.players;
            const unfinished = g.hasUnfinished();
            return (
              <button
                type="button"
                key={g.id}
                class={`game-tile game-tile--${g.id}`}
                aria-label={`${t(g.titleKey)}. ${t(g.descriptionKey)}`}
                onClick={() => navigate(g.home)}
              >
                <span class="game-tile__art" aria-hidden="true">
                  {g.tile()}
                </span>
                <span class="game-tile__meta" aria-hidden="true">
                  <span class="game-tile__players">{t('core.menu.playersRange', { min, max, noun: tn('core.units.player', max, { bare: true }) })}</span>
                  {unfinished && <span class="game-tile__unfinished">{t('core.menu.unfinished')}</span>}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    </Screen>
  );
}
