import { useEffect, useState } from 'preact/hooks';
import { settings, patchSettings } from '../state/settings';
import { makeBackup, readBackup, applyBackup, type Backup } from '../../backup';
import { resetApp } from '../../boot';
import { START_ROUTE } from '../../games/registry';
import { Button, Choice, Dialog, Row, Screen, Toggle, TopBar, toast } from '../ui/components';
import { inNativeShell, nativeApi, phoneBrowser, pickTextFile, saveFile, type LinkState } from '../platform/platform';
import { askFeedback } from '../ui/feedback';
import { privacyPage, PUBLIC_ADDRESS } from '../platform/address';
import { shareApp } from './Menu';
import { navigate, resetTo, stack } from '../ui/nav';
import { gameOf } from '../../games/registry';
import type { GameScreens } from '../ui/lazy-game';
import { UpdateSettings } from './UpdateCard';
import { currentVersion } from '../platform/update';
import { setLanguage, t, tn } from '../i18n';
import { LANGUAGES, READY, type Language } from '../../i18n/languages';

/** Opened from inside a game, the settings wear its colour. */
function openedFrom(): string | undefined {
  const st = stack.value;
  const prev = st[st.length - 2];
  return prev && gameOf(prev)?.id;
}

/** Android decides which app opens a room link; the app can only say how it stands and lead to that page. */
function LinkSettings() {
  const [state, setState] = useState<LinkState>('none');
  useEffect(() => {
    const read = () => {
      if (document.visibilityState !== 'visible') return;
      void nativeApi()?.linkState().then(setState, () => {});
    };
    read();
    // Back from the system's settings.
    document.addEventListener('visibilitychange', read);
    return () => document.removeEventListener('visibilitychange', read);
  }, []);
  if (state === 'none') return null;
  return (
    <section class="block">
      <h2 class="block__title">{t('core.settings.linksTitle')}</h2>
      <p class="block__hint">{state === 'on' ? t('core.settings.linksOn') : t('core.settings.linksOff')}</p>
      <div class="block__buttons">
        <Button onClick={() => nativeApi()?.openLinkSettings()}>{t('core.settings.linksButton')}</Button>
      </div>
    </section>
  );
}

/** Nothing to choose while there is one language. The words are fetched first; without them the old language stays. */
function LanguageSettings() {
  if (READY.length < 2) return null;
  const pick = (language: string) =>
    void setLanguage(language).then((ok) => {
      if (ok) patchSettings({ language });
      else toast(t('core.settings.languageFailed'));
    });
  const now = settings.value.language;
  return (
    <section class="block">
      <h2 class="block__title">{t('core.settings.languageTitle')}</h2>
      <Choice on={now === 'system'} title={t('core.settings.languageSystem')} onPick={() => pick('system')} />
      {READY.map((l: Language) => (
        <Choice key={l} on={now === l} title={LANGUAGES[l]} onPick={() => pick(l)} />
      ))}
    </section>
  );
}

function SettingsScreen() {
  const st = settings.value;
  const native = inNativeShell();
  const phone = phoneBrowser();
  const [restore, setRestore] = useState<Backup | null>(null);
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
    <Screen name="settings" game={openedFrom()}>
      <TopBar title={t('core.settings.title')} />
      <div class="settings">
        <section class="block">
          <Toggle checked={st.haptics} onChange={(haptics) => patchSettings({ haptics })} label={t('core.settings.haptics')} hint={native ? undefined : t('core.settings.hapticsHintWeb')} />
          <Toggle checked={st.sound} onChange={(sound) => patchSettings({ sound })} label={t('core.settings.sound')} />
          <Toggle checked={st.keepAwake} onChange={(keepAwake) => patchSettings({ keepAwake })} label={t('core.settings.keepAwake')} />
        </section>

        <LanguageSettings />

        <section class="block">
          <Row label={t('core.feedback.button')} onClick={() => askFeedback(openedFrom())} />
          <Row label={t('core.news.title')} onClick={() => navigate({ name: 'versions' })} />
          {PUBLIC_ADDRESS && <Row label={t('core.menu.share')} onClick={shareApp} />}
          <Row label={t('core.settings.privacy')} href={privacyPage()} />
        </section>

        <LinkSettings />

        <section class="block">
          <h2 class="block__title">{t('core.settings.backupTitle')}</h2>
          <p class="block__hint">
            {native
              ? t('core.settings.backupHintNative')
              : t('core.settings.backupHintWeb')}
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

        <section class="block">
          <h2 class="block__title">{t('core.settings.resetTitle')}</h2>
          <p class="block__hint">{t('core.settings.resetHint')}</p>
          <Button block onClick={() => setResetAsk(true)}>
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
          { label: t('core.common.cancel'), kind: 'secondary', onClick: () => setRestore(null) },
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

export const screens: GameScreens = { render: () => <SettingsScreen /> };
