/**
 * The game menu: the app's start screen. One field of colour per game, edge to edge, each with the
 * game's own picture (GameDefinition.tile); the app-wide notices (update, storage) stand above them.
 */
import { GAMES } from '../../games/registry';
import { navigate } from '../ui/nav';
import { Button, IconButton, Screen, toast } from '../ui/components';
import { Icon } from '../ui/icons';
import { storageIssue } from '../state/data';
import { linkError } from '../state/join';
import { shareText } from '../platform/platform';
import { PUBLIC_ADDRESS } from '../platform/address';
import { updateReady, applyUpdate } from '../ui/sw-register';
import { t, tn } from '../i18n';
import { flood } from '../ui/flood';
import { UpdateNotice } from './UpdateCard';

/** The plain address, for someone who has no app yet. */
function share(): void {
  void shareText(t('core.menu.gamesLabel'), `${t('core.menu.shareText')}\n${PUBLIC_ADDRESS}`).then((r) => {
    if (r === 'copied') toast(t('core.menu.shareCopied'));
  });
}

/** App-wide notices: a newer web build, an Android update, a room link that failed, storage trouble. */
function Notices() {
  const issue = storageIssue.value;
  const badLink = linkError.value;
  return (
    <>
      {badLink && (
        <div class="notice" role="alert">
          <p>{t(badLink)}</p>
          <button type="button" class="notice__close" aria-label={t('core.menu.close')} onClick={() => (linkError.value = null)}>
            <Icon name="close" size={18} />
          </button>
        </div>
      )}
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
        {/* Empty unless something is wrong or new; the fields then start right under the status bar. */}
        <div class="menu__notices">
          <Notices />
        </div>
        <nav class="menu__games" aria-label={t('core.menu.gamesLabel')}>
          {GAMES.map((g) => {
            const [min, max] = g.players;
            return (
              <button
                type="button"
                key={g.id}
                class={`game-tile game-tile--${g.id}`}
                aria-label={`${t(g.titleKey)}. ${g.hasUnfinished() ? `${t('core.menu.unfinished')}.` : t(g.descriptionKey)}`}
                onClick={(e) => {
                  const field = e.currentTarget as HTMLElement;
                  void flood(field, async () => g.load?.(), () => navigate(g.home));
                }}
              >
                <span class="game-tile__art" aria-hidden="true">
                  {g.tile()}
                </span>
                <span class="game-tile__name" aria-hidden="true">
                  {t(g.titleKey)}
                </span>
                {g.hasUnfinished() ? (
                  <span class="game-tile__unfinished" aria-hidden="true">
                    {t('core.menu.unfinished')}
                  </span>
                ) : (
                  <span class="game-tile__players" aria-hidden="true">
                    {t('core.menu.playersRange', { min, max, noun: tn('core.units.player', max, { bare: true }) })}
                  </span>
                )}
              </button>
            );
          })}
          <span class="menu__tools">
            {PUBLIC_ADDRESS && <IconButton icon="share" label={t('core.menu.share')} onClick={share} />}
            <IconButton icon="sliders" label={t('core.menu.settings')} class="menu__settings" onClick={() => navigate({ name: 'settings' })} />
          </span>
        </nav>
      </div>
    </Screen>
  );
}
