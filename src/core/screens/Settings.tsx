import { useState } from 'preact/hooks';
import { settings, patchSettings } from '../state/settings';
// Backups hold the spy game's data today; with more games each will add its own section.
import { makeBackup, readBackup, applyBackup, userModules, type BackupPreview } from '../../games/spy/state/store';
import { resetApp } from '../../boot';
import { START_ROUTE } from '../../games/registry';
import { Button, Dialog, Screen, Segmented, Toggle, TopBar, toast } from '../ui/components';
import { inNativeShell, phoneBrowser, pickTextFile, saveFile } from '../platform/platform';
import { resetTo, stack } from '../ui/nav';
import { gameOf } from '../../games/registry';
import { UpdateSettings } from './UpdateCard';
import { currentVersion } from '../platform/update';
import { t, tn } from '../i18n';

/** Opened from inside Mafia (always night), the settings wear its night too. */
function openedFrom(): { game?: string; dark?: boolean } {
  const st = stack.value;
  const prev = st[st.length - 2];
  return prev && gameOf(prev)?.id === 'mafia' ? { game: 'mafia', dark: true } : {};
}

export function SettingsScreen() {
  const st = settings.value;
  const native = inNativeShell();
  const phone = phoneBrowser();
  const [restore, setRestore] = useState<BackupPreview | null>(null);
  const [resetAsk, setResetAsk] = useState(false);

  const backup = () => {
    const date = new Date().toISOString().slice(0, 10);
    void saveFile(`shpyhun-backup-${date}.json`, makeBackup()).then((r) => {
      if (r === 'saved') toast(native ? t('core.settings.savedNative') : t('core.settings.savedWeb'));
      else if (r === 'failed') toast(t('core.settings.saveFailed'));
    });
  };
  const pick = async () => {
    const r = await pickTextFile();
    if (!r.ok) {
      if (r.reason === 'too-big') toast(t('core.settings.fileTooBig'));
      else if (r.reason === 'unreadable') toast(t('core.settings.fileUnreadable'));
      return;
    }
    const b = readBackup(r.text);
    if (!b) toast(t('core.settings.notBackup'));
    else setRestore(b);
  };

  return (
    <Screen name="settings" {...openedFrom()}>
      <TopBar title={t('core.settings.title')} />
      <div class="settings">
        <section class="block">
          <h2 class="block__title">{t('core.settings.themeTitle')}</h2>
          <Segmented
            label={t('core.settings.themeLabel')}
            value={st.theme}
            onChange={(theme) => patchSettings({ theme })}
            options={[
              { value: 'system', label: t('core.settings.themeSystem') },
              { value: 'light', label: t('core.settings.themeLight') },
              { value: 'dark', label: t('core.settings.themeDark') },
            ]}
          />
          <p class="block__hint">{t('core.settings.themeHint')}</p>
        </section>

        <section class="block">
          <Toggle checked={st.haptics} onChange={(haptics) => patchSettings({ haptics })} label={t('core.settings.haptics')} hint={native ? undefined : t('core.settings.hapticsHintWeb')} />
          <Toggle checked={st.sound} onChange={(sound) => patchSettings({ sound })} label={t('core.settings.sound')} />
          <Toggle checked={st.keepAwake} onChange={(keepAwake) => patchSettings({ keepAwake })} label={t('core.settings.keepAwake')} />
        </section>

        <section class="block">
          <h2 class="block__title">{t('core.settings.backupTitle')}</h2>
          <p class="block__hint">
            {native
              ? t('core.settings.backupHintNative')
              : t('core.settings.backupHintWeb')}
            {/* a space separates this sentence from the hint above */}
            {userModules.value.length > 0 && ` ${t('core.settings.backupModules', { modules: tn('core.units.module', userModules.value.length) })}`}
          </p>
          <div class="block__buttons">
            <Button icon="download" onClick={backup}>
              {t('core.settings.backupSave')}
            </Button>
            <Button icon="upload" onClick={pick}>
              {t('core.settings.backupRestore')}
            </Button>
          </div>
        </section>

        {phone && (
          <section class="block">
            <p class="block__hint">{phone === 'ios' ? t('core.settings.homeScreenIos') : t('core.settings.homeScreenAndroid')}</p>
          </section>
        )}

        <UpdateSettings />

        <section class="block block--danger">
          <h2 class="block__title">{t('core.settings.resetTitle')}</h2>
          <p class="block__hint">{t('core.settings.resetHint')}</p>
          <Button kind="danger" block onClick={() => setResetAsk(true)}>
            {t('core.settings.resetButton')}
          </Button>
          <Dialog
            open={resetAsk}
            title={t('core.settings.resetAsk')}
            onClose={() => setResetAsk(false)}
            actions={[
              { label: t('core.settings.resetCancel'), kind: 'secondary', onClick: () => setResetAsk(false) },
              {
                label: t('core.settings.resetConfirm'),
                kind: 'danger',
                onClick: () => {
                  setResetAsk(false);
                  void resetApp().then(() => {
                    toast(t('core.settings.resetDone'));
                    resetTo(START_ROUTE);
                  });
                },
              },
            ]}
          >
            <p>{t('core.settings.resetHint')}</p>
          </Dialog>
        </section>

        <footer class="about">
          <p>{t('core.settings.aboutVersion', { version: currentVersion.value })}</p>
          <p>{t('core.settings.aboutPrivacy')}</p>
        </footer>
      </div>

      <Dialog
        open={restore !== null}
        title={t('core.settings.restoreTitle')}
        onClose={() => setRestore(null)}
        actions={[
          {
            label: t('core.settings.restoreConfirm'),
            kind: 'primary',
            onClick: () => {
              if (restore) applyBackup(restore);
              setRestore(null);
              toast(t('core.settings.restoreDone'));
            },
          },
          { label: t('core.common.cancel'), kind: 'ghost', onClick: () => setRestore(null) },
        ]}
      >
        {restore && (
          <p>
            {t('core.settings.restoreSummary', {
              modules: tn('core.units.module', restore.modules.length),
              players: tn('core.units.player', restore.roster.length),
            })}
          </p>
        )}
      </Dialog>
    </Screen>
  );
}
