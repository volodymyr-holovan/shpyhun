/**
 * «Модулі» of «Бункер» (docs/concepts/09-bunker.md §5.3, §5.4): the built-in modules, and the user's
 * imported modules with on/off, export and removal. The category editor comes in stage 6; until then
 * modules arrive by import only. Follows the phone's theme (a reference screen, not a game screen).
 */
import { useEffect, useState } from 'preact/hooks';
import { Button, Dialog, Screen, Toggle, TopBar, toast } from '../../../core/ui/components';
import { pickTextFile, saveFile } from '../../../core/platform/platform';
import { t, tn, type TextKey } from '../../../core/i18n';
import { droppedCount, exportModule, itemCount, type BunkerModule } from '../logic/content';
import { builtins, importModuleText, loadBuiltins, prefs, removeModule, restoreModule, setAdult, setModuleEnabled, userModules } from '../state/store';

const ERRORS: Record<string, TextKey> = {
  tooBig: 'bunker.library.errTooBig',
  json: 'bunker.library.errJson',
  format: 'bunker.library.errFormat',
  empty: 'bunker.library.errEmpty',
  limitModules: 'bunker.library.errLimitModules',
  limitItems: 'bunker.library.errLimitItems',
  limitSize: 'bunker.library.errLimitSize',
};

function fileName(m: BunkerModule): string {
  const base = (m.name || 'module')
    .toLocaleLowerCase('uk')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `${base || 'module'}.shpyhun-bunker.json`;
}

function ModuleCard({ m, children }: { m: BunkerModule; children?: preact.ComponentChildren }) {
  return (
    <li class="bk-mod">
      <p class="bk-mod__name">
        {m.name || t('bunker.logic.untitledModule')}
        {m.rating === '16' && <span class="bk-16">{t('bunker.library.rating16')}</span>}
      </p>
      {m.description && <p class="bk-mod__desc">{m.description}</p>}
      <p class="bk-mod__count">{tn('bunker.library.items', itemCount(m))}</p>
      {children}
    </li>
  );
}

export function LibraryScreen() {
  useEffect(() => {
    void loadBuiltins();
  }, []);
  const [ask16, setAsk16] = useState<string | null>(null);
  const b = builtins.value;

  const doImport = async () => {
    const f = await pickTextFile();
    if (!f.ok) {
      if (f.reason !== 'cancelled') toast(t(f.reason === 'too-big' ? 'bunker.library.errTooBig' : 'bunker.library.errRead'));
      return;
    }
    const r = importModuleText(f.text);
    if (!r.ok) {
      toast(t(ERRORS[r.reason] ?? 'bunker.library.errFormat'));
      return;
    }
    const name = r.module.name || t('bunker.logic.untitledModule');
    const dropped = droppedCount(r.report);
    toast(dropped ? t('bunker.library.importedDropped', { name, n: dropped }) : t('bunker.library.imported', { name }));
    if (r.report.newer) toast(t('bunker.library.newer'));
  };
  const doExport = async (m: BunkerModule) => {
    const res = await saveFile(fileName(m), exportModule(m));
    if (res === 'saved') toast(t('bunker.library.saved'));
    else if (res === 'failed') toast(t('bunker.library.saveFailed'));
  };
  const remove = (id: string) => {
    const snap = removeModule(id);
    if (snap) toast(t('bunker.library.removed', { name: snap.module.name }), { label: t('bunker.library.undo'), run: () => restoreModule(snap) });
  };

  return (
    <Screen name="bunker-library" game="bunker">
      <TopBar title={t('bunker.library.title')}>
        <Button kind="ghost" icon="upload" onClick={doImport}>
          {t('bunker.library.import')}
        </Button>
      </TopBar>
      <div class="bk-lib">
        <h2 class="bk-lib__h">{t('bunker.library.builtin')}</h2>
        <ul class="bk-lib__list">
          {b && (
            <>
              <ModuleCard m={b[0]!}>
                <p class="bk-mod__on">{t('bunker.library.on')}</p>
              </ModuleCard>
              <ModuleCard m={b[1]!}>
                <Toggle checked={prefs.value.adult} onChange={setAdult} label={t('bunker.library.on')} />
              </ModuleCard>
            </>
          )}
        </ul>
        <h2 class="bk-lib__h">{t('bunker.library.user')}</h2>
        {userModules.value.length === 0 ? (
          <p class="bk-note">{t('bunker.library.empty')}</p>
        ) : (
          <ul class="bk-lib__list">
            {userModules.value.map(({ entry, module }) => (
              <ModuleCard m={module} key={entry.id}>
                <Toggle
                  checked={entry.enabled}
                  onChange={(on) => (on && module.rating === '16' ? setAsk16(entry.id) : setModuleEnabled(entry.id, on))}
                  label={t('bunker.library.on')}
                />
                <div class="bk-mod__tools">
                  <Button kind="ghost" icon="download" onClick={() => doExport(module)}>
                    {t('bunker.library.export')}
                  </Button>
                  <Button kind="ghost" icon="trash" onClick={() => remove(entry.id)}>
                    {t('bunker.library.remove')}
                  </Button>
                </div>
              </ModuleCard>
            ))}
          </ul>
        )}
        <p class="bk-note bk-lib__later">{t('bunker.library.editorLater')}</p>
      </div>
      <Dialog
        open={ask16 !== null}
        title={t('bunker.setup.adultConfirmTitle')}
        onClose={() => setAsk16(null)}
        actions={[
          {
            label: t('bunker.setup.adultConfirmYes'),
            kind: 'primary',
            onClick: () => {
              if (ask16) setModuleEnabled(ask16, true);
              setAsk16(null);
            },
          },
          { label: t('bunker.setup.adultConfirmNo'), kind: 'secondary', onClick: () => setAsk16(null) },
        ]}
      >
        <p>{t('bunker.setup.adultConfirmBody')}</p>
      </Dialog>
    </Screen>
  );
}
