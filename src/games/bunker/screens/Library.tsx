/**
 * «Набори» of «Бункер» (docs/concepts/09-bunker.md §5.3, §5.4): the built-in sets, and the user's
 * own with on/off, export and removal. There is no editor yet: own sets come from a file.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { BottomBar, Button, IconButton, Screen, Toggle, TopBar, toast } from '../../../core/ui/components';
import { pickTextFile, saveFile } from '../../../core/platform/platform';
import { t, tn, type TextKey } from '../../../core/i18n';
import { droppedCount, exportModule, itemCount, type BunkerModule } from '../logic/content';
import { builtins, importModuleText, loadBuiltins, prefs, removeModule, restoreModule, setAdult, setModuleEnabled, userModules } from '../state/store';
import { AdultDialog } from './Setup';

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

/** One set: what it is, whether it is in the game, and (an own one) its file and its bin. */
function SetRow({ m, on, onChange, children }: { m: BunkerModule; on: boolean; onChange?: (on: boolean) => void; children?: ComponentChildren }) {
  const name = m.name || t('bunker.logic.untitledModule');
  return (
    <li class="bk-set">
      <Toggle
        checked={on}
        disabled={!onChange}
        onChange={onChange ?? (() => {})}
        label={m.rating === '16' && m.id !== 'adult' ? t('bunker.library.rating16', { name }) : name}
        hint={
          <>
            {m.description && <span class="bk-set__desc">{m.description}</span>}
            {tn('bunker.library.items', itemCount(m))}. {!onChange && t('bunker.library.always')}
          </>
        }
      />
      {children}
    </li>
  );
}

export function LibraryScreen() {
  useEffect(() => {
    void loadBuiltins();
  }, []);
  const [ask, setAsk] = useState<null | { on: () => void }>(null);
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
    if (snap) toast(t('bunker.library.removed', { name: snap.module.name || t('bunker.logic.untitledModule') }), { label: t('bunker.library.undo'), run: () => restoreModule(snap) });
  };

  return (
    <Screen name="library" game="bunker">
      <TopBar title={t('bunker.library.title')} />
      <div class="bk-lib">
        <section>
          <h2 class="block__title">{t('bunker.library.builtin')}</h2>
          <ul class="bk-sets">
            {b && (
              <>
                <SetRow m={b[0]!} on />
                <SetRow m={b[1]!} on={prefs.value.adult} onChange={(on) => (on ? setAsk({ on: () => setAdult(true) }) : setAdult(false))} />
              </>
            )}
          </ul>
        </section>
        <section>
          <h2 class="block__title">{t('bunker.library.user')}</h2>
          {userModules.value.length === 0 ? (
            <p class="note">{t('bunker.library.empty')}</p>
          ) : (
            <ul class="bk-sets">
              {userModules.value.map(({ entry, module }) => (
                <SetRow
                  m={module}
                  key={entry.id}
                  on={entry.enabled}
                  onChange={(on) => (on && module.rating === '16' ? setAsk({ on: () => setModuleEnabled(entry.id, true) }) : setModuleEnabled(entry.id, on))}
                >
                  <div class="bk-set__tools">
                    <Button kind="ghost" onClick={() => doExport(module)}>
                      {t('bunker.library.export')}
                    </Button>
                    <IconButton icon="trash" label={t('bunker.library.remove')} onClick={() => remove(entry.id)} />
                  </div>
                </SetRow>
              ))}
            </ul>
          )}
        </section>
      </div>
      <BottomBar>
        <Button block onClick={doImport}>
          {t('bunker.library.import')}
        </Button>
      </BottomBar>
      <AdultDialog open={ask !== null} onYes={() => ask?.on()} onClose={() => setAsk(null)} />
    </Screen>
  );
}
