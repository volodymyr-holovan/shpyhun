/**
 * «Імпорт» — modules from a file or pasted text, with a preview before anything is saved.
 *
 * Class names introduced here (for the stylist):
 *   imp                – sheet body wrapper
 *   imp__pick          – row with «Вибрати файл» and the picked file's name
 *   imp__file          – picked file name (user text)
 *   imp__or            – caption "або вставте текст"
 *   imp__input         – textarea for pasted text (font-size ≥ 16px)
 *   imp__status        – neutral one-line status (e.g. "Файл не вибрано.")
 *   imp__errors        – list of problems (file / parsing)
 *   imp__error         – one problem
 *   imp__summary       – "Знайдено: 3 модулі · 87 локацій"
 *   imp__preview       – <ul> of found modules
 *   imp__limit         – warning when the selection does not fit the limits
 *   imp-mod            – one found module
 *   imp-mod--off       – modifier: unchecked, will be skipped
 *   imp-mod__check     – <label> around the checkbox, name and count
 *   imp-mod__box       – the include checkbox
 *   imp-mod__name      – module name (user text)
 *   imp-mod__count     – "24 локації"
 *   imp-mod__desc      – description (user text, one or two lines)
 *   imp-mod__conflict  – block with the same-name choice («Зберегти обидва» / «Замінити»)
 *   imp-mod__note      – small note (same name as a built-in / as yours, same content)
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  getUserModule,
  importModules,
  library,
  removeModules,
  restoreModules,
  totalUserLocations,
  userModules,
  type UserModule,
} from '../../state/store';
import { LIMITS, parseImport, type ImportResult, type ModuleData } from '../../logic/modules';
import { cleanLine, dedupeKey } from '../../../../core/logic/text';
import { t, tn } from '../../../../core/i18n';
import { pickTextFile } from '../../../../core/platform/platform';
import { Button, Segmented, Sheet, toast } from '../../../../core/ui/components';
import { fmtNum } from './PasteSheet';

type Choice = 'both' | 'replace';

interface Found {
  data: ModuleData;
  /** Your module with the same name (first match only; one target per import). */
  target: UserModule | null;
  /** Same name as a visible built-in: createModule will save it as "Назва (2)". */
  builtinClash: boolean;
  /** Same locations as `target`, in the same order. */
  sameContent: boolean;
}

interface Parsed {
  result: ImportResult;
  found: Found[];
}

const choices = () =>
  [
    { value: 'both', label: t('spy.library.import.choiceBoth') },
    { value: 'replace', label: t('spy.library.import.choiceReplace') },
  ] as const;

const lower = (s: string) => s.toLocaleLowerCase('uk');

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((x, i) => dedupeKey(x) === dedupeKey(b[i]!));
}

function analyse(mods: readonly ModuleData[]): Found[] {
  const mine = new Map<string, UserModule>();
  for (const u of userModules.value) if (!mine.has(lower(u.name))) mine.set(lower(u.name), u);
  const builtinNames = new Set(library.value.filter((m) => m.builtin).map((m) => lower(m.name)));
  const claimed = new Set<string>();
  return mods.map((data) => {
    const k = lower(data.name);
    let target = mine.get(k) ?? null;
    if (target && claimed.has(target.id)) target = null;
    if (target) claimed.add(target.id);
    return { data, target, builtinClash: builtinNames.has(k), sameContent: !!target && sameList(target.locations, data.locations) };
  });
}

/** "kosmos.shpyhun.json" → "kosmos" (used only for a text without a "Назва:" header). */
function nameFromFile(file: string | undefined): string {
  if (!file) return t('spy.library.import.defaultName');
  const base = file.replace(/\.(shpyhun\.)?(json|txt)$/i, '').replace(/[-_]+/g, ' ');
  return cleanLine(base, LIMITS.moduleName) || t('spy.library.import.defaultName');
}

export function ImportSheet({ onClose }: { onClose: () => void }) {
  const [pasted, setPasted] = useState('');
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [include, setInclude] = useState<boolean[]>([]);
  const [choice, setChoice] = useState<Choice[]>([]);

  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const source = file ? file.text : pasted;
  useEffect(() => {
    if (!source.trim()) {
      setParsed(null);
      return;
    }
    // Typing re-parses after a short pause; a picked file is parsed at once.
    const t = setTimeout(
      () => {
        const result = parseImport(source, nameFromFile(file?.name));
        const found = analyse(result.modules);
        // Selection defaults are set together with the result, so they never mismatch.
        setParsed({ result, found });
        setInclude(found.map((f) => !f.sameContent));
        setChoice(found.map((): Choice => 'both'));
      },
      file ? 0 : 250,
    );
    return () => clearTimeout(t);
  }, [source, file]);

  const pick = () => {
    setPickError(null);
    setStatus(null);
    void pickTextFile().then((r) => {
      if (!alive.current) return;
      if (r.ok) {
        setPasted('');
        setFile({ name: r.name, text: r.text });
      } else if (r.reason === 'too-big') {
        setPickError(t('spy.library.import.tooBig'));
      } else if (r.reason === 'unreadable') {
        setPickError(t('spy.library.import.unreadable'));
      } else if (!file) {
        setStatus(t('spy.library.import.noFile'));
      }
    });
  };

  const found = parsed?.found ?? [];
  const errors = parsed?.result.errors ?? [];

  // What the current selection would do.
  let selected = 0;
  let newOnes = 0;
  let need = 0;
  let freed = 0;
  found.forEach((f, i) => {
    if (!include[i]) return;
    selected++;
    need += f.data.locations.length;
    if (f.target && choice[i] === 'replace') freed += f.target.locations.length;
    else newOnes++;
  });
  const modRoom = Math.max(0, LIMITS.modules - userModules.value.length);
  const locRoom = Math.max(0, LIMITS.totalLocations - totalUserLocations.value + freed);
  const limitProblems: string[] = [];
  if (newOnes > modRoom) limitProblems.push(t('spy.library.import.limitModules', { max: fmtNum(LIMITS.modules), room: modRoom }));
  if (need > locRoom) {
    limitProblems.push(t('spy.library.import.limitLocations', { max: fmtNum(LIMITS.totalLocations), room: fmtNum(locRoom) }));
  }
  const canImport = selected > 0 && limitProblems.length === 0;

  const setAt = <T,>(set: (fn: (prev: T[]) => T[]) => void, i: number, v: T) =>
    set((prev) => {
      const next = prev.slice();
      next[i] = v;
      return next;
    });

  const doImport = () => {
    if (!parsed || !canImport) return;
    const list: ModuleData[] = [];
    const replace = new Map<number, string>();
    const snapshots: UserModule[] = [];
    parsed.found.forEach((f, i) => {
      if (!include[i]) return;
      if (f.target && choice[i] === 'replace') {
        const cur = getUserModule(f.target.id);
        if (cur) {
          replace.set(list.length, cur.id);
          snapshots.push(cur);
        }
      }
      list.push(f.data);
    });
    if (list.length === 0) return;
    const ids = importModules(list, replace);
    if (ids.length === 0) {
      toast(t('spy.library.import.noRoom'));
      return;
    }
    const replaced = new Set(snapshots.map((s) => s.id));
    const created = ids.filter((id) => !replaced.has(id));
    const msg =
      ids.length < list.length
        ? t('spy.library.import.importedPartial', { done: ids.length, total: list.length })
        : t('spy.library.import.imported', { count: tn('core.units.module', ids.length) });
    toast(msg, {
      label: t('core.common.cancel'),
      run: () => {
        removeModules(created);
        restoreModules(snapshots);
      },
    });
    onClose();
  };

  const totalLocs = found.reduce((a, f) => a + f.data.locations.length, 0);

  return (
    <Sheet
      open
      wide
      onClose={onClose}
      title={t('spy.library.import.title')}
      footer={
        <Button kind="primary" block icon="download" disabled={!canImport} onClick={doImport}>
          {selected > 0 ? t('spy.library.import.importCount', { n: selected }) : t('spy.library.import.importButton')}
        </Button>
      }
    >
      <div class="imp">
        <div class="imp__pick">
          <Button kind="secondary" icon="upload" onClick={pick}>
            {file ? t('spy.library.import.otherFile') : t('spy.library.import.pickFile')}
          </Button>
          {file && (
            <span class="imp__file" dir="auto">
              {file.name}
            </span>
          )}
        </div>
        {status && <p class="imp__status">{status}</p>}

        <p class="imp__or">{t('spy.library.import.or')}</p>
        <textarea
          class="imp__input"
          rows={5}
          value={pasted}
          placeholder={t('spy.library.import.placeholder')}
          aria-label={t('spy.library.import.inputLabel')}
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
          dir="auto"
          onInput={(e) => {
            setPasted(e.currentTarget.value);
            setFile(null);
            setStatus(null);
            setPickError(null);
          }}
        />

        {(pickError || errors.length > 0) && (
          <ul class="imp__errors" role="alert">
            {pickError && <li class="imp__error">{pickError}</li>}
            {errors.map((e) => (
              <li class="imp__error" key={e}>
                {e}
              </li>
            ))}
          </ul>
        )}

        {found.length > 0 && (
          <>
            <p class="imp__summary">
              {t('spy.library.import.summary', { modules: tn('core.units.module', found.length), locations: tn('core.units.location', totalLocs) })}
            </p>
            <ul class="imp__preview">
              {found.map((f, i) => {
                const on = include[i] ?? true;
                return (
                  <li class={on ? 'imp-mod' : 'imp-mod imp-mod--off'} key={i}>
                    <label class="imp-mod__check">
                      <input type="checkbox" class="imp-mod__box" checked={on} onChange={(e) => setAt(setInclude, i, e.currentTarget.checked)} />
                      <span class="imp-mod__name" dir="auto">
                        {f.data.name}
                      </span>
                      <span class="imp-mod__count">{tn('core.units.location', f.data.locations.length)}</span>
                    </label>
                    {f.data.description && (
                      <p class="imp-mod__desc" dir="auto">
                        {f.data.description}
                      </p>
                    )}
                    {f.target && (
                      <div class="imp-mod__conflict">
                        <p class="imp-mod__note">
                          {f.sameContent ? t('spy.library.import.sameContent') : t('spy.library.import.sameName')}
                        </p>
                        {on && (
                          <Segmented
                            label={t('spy.library.import.choiceLabel', { name: f.data.name })}
                            options={choices()}
                            value={choice[i] ?? 'both'}
                            onChange={(v) => setAt(setChoice, i, v)}
                          />
                        )}
                      </div>
                    )}
                    {!f.target && f.builtinClash && <p class="imp-mod__note">{t('spy.library.import.builtinClash')}</p>}
                  </li>
                );
              })}
            </ul>
            {selected > 0 && limitProblems.map((p) => (
              <p class="imp__limit" key={p}>
                {p}
              </p>
            ))}
          </>
        )}
      </div>
    </Sheet>
  );
}
