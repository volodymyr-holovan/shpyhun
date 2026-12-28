/**
 * Editor for a user module: name, description, locations. Autosaves.
 *
 * Class names introduced here (for the stylist):
 *   ed                   – editor body wrapper
 *   ed-meta              – block with the name and description fields
 *   ed-field             – one labelled field (label, input, counter, hint)
 *   ed-field__label      – field caption
 *   ed-field__input      – text input (font-size must be ≥ 16px, or iOS zooms)
 *   ed-field__count      – "38/40" counter, shown near the limit
 *   ed-field__count--full – modifier when the limit is reached
 *   ed-field__hint       – note under a field ("Така назва вже є — збережемо як …")
 *   ed-tools             – toolbar above the list («Вставити списком», «А–Я», «Поділитися»)
 *   ed-summary           – counter line "24 локації"
 *   ed-note              – gentle note (fewer than 8 locations, little room left)
 *   ed-note--warn        – stronger warning (fewer than 2 locations, limit reached)
 *   ed-locs              – wrapper of the add field + list
 *   ed-add               – the «Додати» field at the top of the list
 *   ed-add__row          – input + button row
 *   ed-add__input        – the add input (font-size ≥ 16px)
 *   ed-add__btn          – the add button (does not steal focus, keyboard stays open)
 *   ed-add__count        – "36/40" counter near the limit
 *   ed-add__msg          – result line under the add field (role=status)
 *   ed-add__msg--error   – modifier: refused (duplicate, no room, punctuation only)
 *   ed-list              – <ul> of locations (rows are simple <li>: a good place for content-visibility: auto)
 *   ed-row               – one location row
 *   ed-row--editing      – the single row currently turned into an input
 *   ed-row--flash        – brief highlight: the existing row the user just tried to add again
 *   ed-row__text         – tappable text of the row (starts editing; user text)
 *   ed-row__input        – the one live row input
 *   ed-row__del          – delete button of a row
 *   ed-row__err          – inline error under the editing row ("Така локація вже є")
 *   ed-empty             – hint when the list is empty
 *   ed-menu              – content of the «Ще» sheet
 *   ed-menu__danger      – danger zone in that sheet («Видалити модуль»)
 *   ed-focus-proxy       – visually hidden input (inline-styled) that opens the iOS keyboard
 *                          synchronously on tap before the real row input mounts
 */
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  deleteModule,
  getUserModule,
  library,
  removeModules,
  totalUserLocations,
  undoDelete,
  updateModule,
  userModules,
  type UserModule,
} from '../../state/store';
import { flush as flushStorage } from '../../../../core/state/storage';
import { LIMITS, uniqueName, type Difficulty, type ModuleData } from '../../logic/modules';
import { cleanLine, dedupeKey } from '../../../../core/logic/text';
import { formatNumber, t, tn } from '../../../../core/i18n';
import { sortWords } from '../../logic/pool';
import { Button, Dialog, IconButton, Screen, Segmented, Sheet, TopBar, toast } from '../../../../core/ui/components';
import { difficultyWord } from './DifficultyMark';
import { Icon } from '../../../../core/ui/icons';
import { goBack } from '../../../../core/ui/nav';
import { cleanItem, noRoomText, PasteSheet, punctOnlyText, roomFor } from './PasteSheet';
import { ExportSheet } from './ExportSheet';

/* ───────────────────────── Shared with Library / BuiltinView ───────────────────────── */

/** Modules created by «Створити модуль» in this session; dropped on leave if still untouched and empty. */
const freshIds = new Set<string>();

export function markFresh(id: string): void {
  freshIds.add(id);
}

/** Why createModule / duplicateModule returned null. */
export function noNewModuleText(): string {
  if (userModules.value.length >= LIMITS.modules) {
    return t('spy.library.editor.noNewModuleCount', { max: formatNumber(LIMITS.modules) });
  }
  return t('spy.library.editor.noNewModuleTotal', { max: formatNumber(LIMITS.totalLocations) });
}

const cps = (s: string) => Array.from(s).length;
const lower = (s: string) => s.toLowerCase();
const stopMouseFocus = (e: MouseEvent) => e.preventDefault();

/* ───────────────────────────── Autosave ───────────────────────────── */

interface Autosave {
  queue: (patch: Partial<Pick<ModuleData, 'name' | 'description'>>) => void;
  flush: () => void;
}

/**
 * Debounced (400 ms) name/description saving. The pending patch lives in a ref, so
 * the timer never runs a stale closure; it is flushed on blur, unmount, pagehide and
 * when the page is hidden (before the storage layer writes to disk).
 */
function useAutosave(id: string): Autosave {
  const st = useRef<{ timer: ReturnType<typeof setTimeout> | null; patch: Partial<ModuleData> }>({ timer: null, patch: {} });
  const api = useMemo<Autosave>(() => {
    const flush = () => {
      const s = st.current;
      if (s.timer !== null) clearTimeout(s.timer);
      s.timer = null;
      const patch = s.patch;
      s.patch = {};
      // updateModule ignores ids that no longer exist (module deleted meanwhile).
      if (patch.name !== undefined || patch.description !== undefined) updateModule(id, patch);
    };
    const queue = (patch: Partial<ModuleData>) => {
      const s = st.current;
      s.patch = { ...s.patch, ...patch };
      if (s.timer !== null) clearTimeout(s.timer);
      s.timer = setTimeout(flush, 400);
    };
    return { queue, flush };
  }, [id]);

  useEffect(() => {
    const now = () => {
      api.flush();
      flushStorage();
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') now();
    };
    window.addEventListener('pagehide', now, true);
    window.addEventListener('visibilitychange', onVis, true);
    return () => {
      window.removeEventListener('pagehide', now, true);
      window.removeEventListener('visibilitychange', onVis, true);
      api.flush();
    };
  }, [api]);
  return api;
}

/* ───────────────────────────── Name & description ───────────────────────────── */

function MetaFields({ m, save, autoFocus }: { m: UserModule; save: Autosave; autoFocus: boolean }) {
  const [name, setName] = useState(m.name);
  const [desc, setDesc] = useState(m.description);
  const focused = useRef<'name' | 'desc' | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  // Follow outside changes (undo, import) unless the user is typing in that field.
  useEffect(() => {
    if (focused.current !== 'name') setName(m.name);
  }, [m.name]);
  useEffect(() => {
    if (focused.current !== 'desc') setDesc(m.description);
  }, [m.description]);

  // A brand-new module: name selected, ready to be typed over. Deferred because App
  // focuses <main> after every screen change (its effect runs after ours).
  useEffect(() => {
    if (!autoFocus) return;
    const t = setTimeout(() => {
      const el = nameRef.current;
      if (!el || (document.activeElement && document.activeElement !== document.body && !document.activeElement.matches('main.screen'))) return;
      el.focus({ preventScroll: true });
      el.select();
    }, 60);
    return () => clearTimeout(t);
  }, []);

  const onBlur = () => {
    focused.current = null;
    save.flush();
    // Show what was actually stored (trimmed, made unique, or the old name if left empty).
    const cur = getUserModule(m.id);
    if (cur) {
      setName(cur.name);
      setDesc(cur.description);
    }
  };
  const blurOnEnter = (e: JSX.TargetedKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      e.currentTarget.blur();
    }
  };

  // Live hint when the typed name is taken: the store will add " (2)".
  const cleaned = cleanLine(name, LIMITS.moduleName);
  const others = library.value.filter((x) => x.id !== m.id).map((x) => x.name);
  const clash = cleaned !== '' && others.some((n) => lower(n) === lower(cleaned));
  const nameLen = cps(name);
  const descLen = cps(desc);

  return (
    <div class="ed-meta">
      <div class="ed-field">
        <label class="ed-field__label" for={`ed-name-${m.id}`}>
          {t('spy.library.editor.nameLabel')}
        </label>
        <input
          id={`ed-name-${m.id}`}
          ref={nameRef}
          class="ed-field__input"
          type="text"
          value={name}
          maxLength={LIMITS.moduleName}
          placeholder={t('spy.library.editor.namePlaceholder')}
          autocomplete="off"
          autocapitalize="sentences"
          spellcheck
          dir="auto"
          enterKeyHint="done"
          onFocus={() => (focused.current = 'name')}
          onBlur={onBlur}
          onKeyDown={blurOnEnter}
          onInput={(e) => {
            const v = e.currentTarget.value;
            setName(v);
            save.queue({ name: v });
          }}
        />
        {nameLen >= LIMITS.moduleName - 10 && (
          <span class={nameLen >= LIMITS.moduleName ? 'ed-field__count ed-field__count--full' : 'ed-field__count'} aria-live="polite">
            {nameLen}/{LIMITS.moduleName}
          </span>
        )}
        {clash && <p class="ed-field__hint">{t('spy.library.editor.nameClash', { name: uniqueName(cleaned, others) })}</p>}
        {name.trim() === '' && <p class="ed-field__hint">{t('spy.library.editor.nameEmpty')}</p>}
      </div>

      <div class="ed-field">
        <label class="ed-field__label" for={`ed-desc-${m.id}`}>
          {t('spy.library.editor.descLabel')}
        </label>
        <input
          id={`ed-desc-${m.id}`}
          class="ed-field__input"
          type="text"
          value={desc}
          maxLength={LIMITS.description}
          placeholder={t('spy.library.editor.descPlaceholder')}
          autocomplete="off"
          autocapitalize="sentences"
          spellcheck
          dir="auto"
          enterKeyHint="done"
          onFocus={() => (focused.current = 'desc')}
          onBlur={onBlur}
          onKeyDown={blurOnEnter}
          onInput={(e) => {
            const v = e.currentTarget.value;
            setDesc(v);
            save.queue({ description: v });
          }}
        />
        {descLen >= LIMITS.description - 20 && (
          <span class={descLen >= LIMITS.description ? 'ed-field__count ed-field__count--full' : 'ed-field__count'} aria-live="polite">
            {descLen}/{LIMITS.description}
          </span>
        )}
      </div>
      <div class="ed-field ed-field--difficulty">
        <span class="ed-field__label" id={`ed-diff-${m.id}`}>
          {t('spy.library.difficulty.label')}
        </span>
        <Segmented<0 | Difficulty>
          label={t('spy.library.difficulty.label')}
          value={m.difficulty ?? 0}
          onChange={(v) => updateModule(m.id, { difficulty: v === 0 ? undefined : v })}
          options={[
            { value: 0, label: t('spy.library.difficulty.unrated') },
            { value: 1, label: difficultyWord(1) },
            { value: 2, label: difficultyWord(2) },
            { value: 3, label: difficultyWord(3) },
          ]}
        />
        <p class="ed-field__hint ed-field__hint--quiet">{t('spy.library.difficulty.hint')}</p>
      </div>
    </div>
  );
}

/* ───────────────────────────── Location list ───────────────────────────── */

/** Put a deleted location back where it was (if it is not there already and still fits). */
function restoreLocation(id: string, text: string, index: number): void {
  const cur = getUserModule(id);
  if (!cur) return;
  const key = dedupeKey(text);
  if (cur.locations.some((l) => dedupeKey(l) === key)) return;
  if (roomFor(cur) <= 0) {
    toast(t('spy.library.editor.restoreFailed', { text, reason: noRoomText(cur) }));
    return;
  }
  const next = cur.locations.slice();
  next.splice(Math.min(index, next.length), 0, text);
  updateModule(id, { locations: next });
}

/** Undo for «А–Я»: the old order; anything added since stays on top, anything deleted since stays deleted. */
function restoreOrder(id: string, prev: readonly string[]): void {
  const cur = getUserModule(id);
  if (!cur) return;
  const pos = new Map(prev.map((l, i) => [dedupeKey(l), i]));
  const items = cur.locations.map((l) => ({ l, p: pos.get(dedupeKey(l)) }));
  const added = items.filter((x) => x.p === undefined).map((x) => x.l);
  const kept = items
    .filter((x): x is { l: string; p: number } => x.p !== undefined)
    .sort((a, b) => a.p - b.p)
    .map((x) => x.l);
  updateModule(id, { locations: [...added, ...kept] });
}

function AddField({ id, onDuplicate }: { id: string; onDuplicate: (key: string) => void }) {
  const [value, setValue] = useState('');
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null);
  const ref = useRef<HTMLInputElement>(null);

  const add = () => {
    // Keep the keyboard open: focus is restored inside the same tap / keypress.
    const el = ref.current;
    el?.focus({ preventScroll: true });
    // The DOM value, not state: an IME may commit its last word together with Enter.
    const raw = el ? el.value : value;
    if (raw.trim() === '') return;
    const cur = getUserModule(id);
    if (!cur) return;
    const item = cleanItem(raw);
    if (!item) {
      setMsg({ text: punctOnlyText(), error: true });
      return;
    }
    const key = dedupeKey(item);
    const existing = cur.locations.find((l) => dedupeKey(l) === key);
    if (existing !== undefined) {
      setMsg({ text: t('spy.library.editor.addDuplicate', { text: existing }), error: true });
      onDuplicate(key);
      return;
    }
    if (roomFor(cur) <= 0) {
      setMsg({ text: noRoomText(cur), error: true });
      return;
    }
    // New items go on top, right under the field, so the user sees them land.
    updateModule(id, { locations: [item, ...cur.locations] });
    setValue('');
    setMsg(item !== cleanLine(raw, LIMITS.location) ? { text: t('spy.library.editor.addedAs', { text: item }), error: false } : null);
  };

  const len = cps(value);
  return (
    <div class="ed-add">
      <div class="ed-add__row">
        <input
          ref={ref}
          class="ed-add__input"
          type="text"
          value={value}
          maxLength={LIMITS.location}
          placeholder={t('spy.library.editor.addPlaceholder')}
          aria-label={t('spy.library.editor.addPlaceholder')}
          autocomplete="off"
          autocapitalize="sentences"
          spellcheck
          dir="auto"
          enterKeyHint="done"
          onInput={(e) => {
            setValue(e.currentTarget.value);
            if (msg) setMsg(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.isComposing) {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" class="ed-add__btn" aria-label={t('spy.library.editor.add')} title={t('spy.library.editor.add')} onMouseDown={stopMouseFocus} onClick={add}>
          <Icon name="plus" />
        </button>
      </div>
      {len >= LIMITS.location - 8 && (
        <span class="ed-add__count" aria-live="polite">
          {len}/{LIMITS.location}
        </span>
      )}
      <p class={msg?.error ? 'ed-add__msg ed-add__msg--error' : 'ed-add__msg'} role="status">
        {msg?.text ?? ''}
      </p>
    </div>
  );
}

function EditRow({
  text,
  error,
  onCommit,
  onCancel,
  onDelete,
}: {
  text: string;
  error: string | null;
  onCommit: (value: string) => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  const [draft, setDraft] = useState(text);
  const ref = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    const end = el.value.length;
    el.setSelectionRange(end, end);
  }, []);
  const len = cps(draft);
  return (
    <li class="ed-row ed-row--editing">
      <input
        ref={ref}
        class="ed-row__input"
        type="text"
        value={draft}
        maxLength={LIMITS.location}
        aria-label={t('spy.library.editor.editRow', { text })}
        aria-invalid={error ? 'true' : undefined}
        autocomplete="off"
        autocapitalize="sentences"
        spellcheck
        dir="auto"
        enterKeyHint="done"
        onInput={(e) => setDraft(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.isComposing) {
            e.preventDefault();
            onCommit(e.currentTarget.value);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            onCancel();
          }
        }}
        onBlur={(e) => onCommit(e.currentTarget.value)}
      />
      {len >= LIMITS.location - 8 && (
        <span class="ed-field__count" aria-live="polite">
          {len}/{LIMITS.location}
        </span>
      )}
      <IconButton icon="trash" label={t('spy.library.editor.deleteRow', { text })} class="ed-row__del" onMouseDown={stopMouseFocus} onClick={onDelete} />
      {error && (
        <p class="ed-row__err" role="alert">
          {error}
        </p>
      )}
    </li>
  );
}

const PROXY_STYLE: JSX.CSSProperties = {
  position: 'fixed',
  top: '0',
  left: '0',
  width: '1px',
  height: '1px',
  padding: '0',
  border: '0',
  opacity: '0',
  pointerEvents: 'none',
  fontSize: '16px',
};

/**
 * Rows are plain text; only the row being edited is an input (one live input at a time).
 * The edit is tracked by the row's dedupeKey, not its index, so the list may change
 * underneath (undo toasts, import undo) without editing the wrong row.
 */
function LocList({ id, locations }: { id: string; locations: readonly string[] }) {
  const keys = useMemo(() => locations.map(dedupeKey), [locations]);
  const [editKey, setEditKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flashKey, setFlashKey] = useState<string | null>(null);
  // Mirrors editKey synchronously: blur events after Enter/Escape must see "no edit".
  const editRef = useRef<string | null>(null);
  const proxyRef = useRef<HTMLInputElement>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (flashTimer.current !== null) clearTimeout(flashTimer.current);
    },
    [],
  );

  const stopEdit = () => {
    editRef.current = null;
    setEditKey(null);
    setError(null);
  };

  // The row being edited disappeared from the list: drop the edit.
  useEffect(() => {
    if (editKey !== null && !keys.includes(editKey)) stopEdit();
  }, [keys, editKey]);

  const startEdit = (key: string) => {
    // Focus something editable inside the tap itself, or iOS will not show the keyboard
    // for the input that mounts a moment later.
    proxyRef.current?.focus({ preventScroll: true });
    editRef.current = key;
    setError(null);
    setEditKey(key);
  };

  const removeAt = (cur: UserModule, idx: number) => {
    const text = cur.locations[idx]!;
    updateModule(id, { locations: cur.locations.filter((_, i) => i !== idx) });
    toast(t('spy.library.editor.rowDeleted', { text }), { label: t('core.common.cancel'), run: () => restoreLocation(id, text, idx) });
  };

  const removeByKey = (key: string) => {
    if (editRef.current === key) stopEdit();
    const cur = getUserModule(id);
    if (!cur) return;
    const idx = cur.locations.findIndex((l) => dedupeKey(l) === key);
    if (idx !== -1) removeAt(cur, idx);
  };

  const commit = (raw: string) => {
    const key = editRef.current;
    if (key === null) return;
    const cur = getUserModule(id);
    const idx = cur ? cur.locations.findIndex((l) => dedupeKey(l) === key) : -1;
    if (!cur || idx === -1) {
      stopEdit();
      return;
    }
    if (raw.trim() === '') {
      stopEdit();
      removeAt(cur, idx);
      return;
    }
    const item = cleanItem(raw);
    if (!item) {
      setError(punctOnlyText());
      return;
    }
    const k = dedupeKey(item);
    if (k !== key && cur.locations.some((l, i) => i !== idx && dedupeKey(l) === k)) {
      setError(t('spy.library.editor.rowDuplicate'));
      return;
    }
    stopEdit();
    if (item !== cur.locations[idx]) {
      const next = cur.locations.slice();
      next[idx] = item;
      updateModule(id, { locations: next });
    }
  };

  const flash = (key: string) => {
    if (flashTimer.current !== null) clearTimeout(flashTimer.current);
    setFlashKey(key);
    flashTimer.current = setTimeout(() => {
      flashTimer.current = null;
      setFlashKey(null);
    }, 1600);
  };

  return (
    <div class="ed-locs">
      <input
        ref={proxyRef}
        class="ed-focus-proxy"
        style={PROXY_STYLE}
        type="text"
        tabIndex={-1}
        aria-hidden="true"
        autocomplete="off"
        onInput={(e) => (e.currentTarget.value = '')}
      />
      <AddField id={id} onDuplicate={flash} />
      {locations.length === 0 ? (
        <p class="ed-empty">{t('spy.library.editor.empty')}</p>
      ) : (
        <ul class="ed-list">
          {locations.map((text, i) => {
            const key = keys[i]!;
            if (key === editKey) {
              return <EditRow key={key} text={text} error={error} onCommit={commit} onCancel={stopEdit} onDelete={() => removeByKey(key)} />;
            }
            return (
              <li key={key} class={key === flashKey ? 'ed-row ed-row--flash' : 'ed-row'}>
                <button type="button" class="ed-row__text" dir="auto" onClick={() => startEdit(key)}>
                  {text}
                </button>
                <IconButton icon="trash" label={t('spy.library.editor.deleteRow', { text })} class="ed-row__del" onClick={() => removeByKey(key)} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ───────────────────────────── Editor screen ───────────────────────────── */

export function Editor({ id }: { id: string }) {
  const m = getUserModule(id);
  const save = useAutosave(id);
  const [fresh] = useState(() => freshIds.has(id));
  const [menuOpen, setMenuOpen] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Leaving the screen: save, and drop a module created here that was never touched.
  useEffect(
    () => () => {
      save.flush();
      if (!freshIds.delete(id)) return;
      const cur = getUserModule(id);
      if (cur && cur.locations.length === 0 && !cur.description && cur.updatedAt === cur.createdAt) {
        removeModules([id]);
        toast(t('spy.library.editor.emptyDropped'));
      }
    },
    [id, save],
  );

  // Memoised element: typing in the name field re-renders the editor, not 1000 rows.
  const locations = m?.locations;
  const list = useMemo(() => (locations ? <LocList id={id} locations={locations} /> : null), [id, locations]);

  if (!m) return null;
  const n = m.locations.length;

  const sortAz = () => {
    const cur = getUserModule(id);
    if (!cur || cur.locations.length < 2) return;
    const sorted = sortWords(cur.locations);
    if (sorted.every((l, i) => l === cur.locations[i])) {
      toast(t('spy.library.editor.alreadySorted'));
      return;
    }
    const prev = cur.locations;
    updateModule(id, { locations: sorted });
    toast(t('spy.library.editor.sorted'), { label: t('core.common.cancel'), run: () => restoreOrder(id, prev) });
  };

  const doDelete = () => {
    setConfirmDelete(false);
    save.flush();
    freshIds.delete(id);
    const snap = deleteModule(id);
    if (!snap) return;
    toast(t('spy.library.editor.moduleDeleted', { name: snap.name }), { label: t('core.common.cancel'), run: () => undoDelete(snap) });
    goBack();
  };

  const fromMenu = (open: (v: boolean) => void) => () => {
    setMenuOpen(false);
    open(true);
  };

  const totalRoom = LIMITS.totalLocations - totalUserLocations.value;

  return (
    <Screen name="module" game="spy">
      <TopBar title={t('spy.library.editor.title')}>
        <IconButton icon="share" label={t('spy.library.editor.share')} onClick={() => setExportOpen(true)} />
        <IconButton icon="more" label={t('spy.library.editor.moreActions')} class="icon-btn--menu" onClick={() => setMenuOpen(true)} />
      </TopBar>

      <div class="ed">
        <MetaFields m={m} save={save} autoFocus={fresh && n === 0} />

        <div class="ed-tools">
          <Button kind="ghost" icon="list" onClick={() => setPasteOpen(true)}>
            {t('spy.library.editor.pasteList')}
          </Button>
          <Button kind="ghost" icon="sort" disabled={n < 2} onClick={sortAz} aria-label={t('spy.library.editor.sortAria')}>
            {t('spy.library.editor.sortShort')}
          </Button>
          <Button kind="ghost" icon="share" onClick={() => setExportOpen(true)}>
            {t('spy.library.editor.share')}
          </Button>
        </div>

        <p class="ed-summary" aria-live="polite">
          {n >= LIMITS.locationsPerModule
            ? t('spy.library.editor.summaryAtMax', { count: tn('core.units.location', n) })
            : tn('core.units.location', n)}
        </p>
        {n === 1 && <p class="ed-note ed-note--warn">{t('spy.library.editor.noteOne')}</p>}
        {n >= 2 && n < 8 && (
          <p class="ed-note">{t('spy.library.editor.noteFew')}</p>
        )}
        {totalRoom <= 0 ? (
          <p class="ed-note ed-note--warn">
            {t('spy.library.editor.totalFull', {
              max: formatNumber(LIMITS.totalLocations),
              unit: tn('core.units.location', LIMITS.totalLocations, { bare: true }),
            })}
          </p>
        ) : (
          totalRoom < 200 && <p class="ed-note">{t('spy.library.editor.roomLeft', { count: formatNumber(totalRoom) })}</p>
        )}

        {list}
      </div>

      {menuOpen && (
        <Sheet open onClose={() => setMenuOpen(false)} title={t('spy.library.editor.menuTitle')}>
          <div class="ed-menu">
            <Button block icon="list" onClick={fromMenu(setPasteOpen)}>
              {t('spy.library.editor.pasteList')}
            </Button>
            <Button
              block
              icon="sort"
              disabled={n < 2}
              onClick={() => {
                setMenuOpen(false);
                sortAz();
              }}
            >
              {t('spy.library.editor.sortMenu')}
            </Button>
            <Button block icon="share" onClick={fromMenu(setExportOpen)}>
              {t('spy.library.editor.share')}
            </Button>
            <div class="ed-menu__danger">
              <Button block kind="danger" icon="trash" onClick={fromMenu(setConfirmDelete)}>
                {t('spy.library.editor.deleteModule')}
              </Button>
            </div>
          </div>
        </Sheet>
      )}

      {pasteOpen && <PasteSheet id={id} onClose={() => setPasteOpen(false)} />}
      {exportOpen && <ExportSheet modules={[m]} onClose={() => setExportOpen(false)} />}

      <Dialog
        open={confirmDelete}
        title={t('spy.library.editor.deleteTitle', { name: m.name })}
        onClose={() => setConfirmDelete(false)}
        actions={[
          { label: t('spy.library.editor.deleteConfirm'), kind: 'danger', onClick: doDelete },
          { label: t('spy.library.editor.deleteCancel'), kind: 'ghost', onClick: () => setConfirmDelete(false) },
        ]}
      >
        <p>{t('spy.library.editor.deleteText', { count: tn('core.units.location', n) })}</p>
      </Dialog>
    </Screen>
  );
}
