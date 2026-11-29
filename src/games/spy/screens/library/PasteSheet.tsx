/**
 * «Вставити списком» — bulk paste into a user module, with a live preview.
 *
 * Class names introduced here (for the stylist):
 *   paste              – sheet body wrapper
 *   paste__input       – the big textarea (font-size must be ≥ 16px, or iOS zooms)
 *   paste__hint        – helper line under the textarea
 *   paste__opts        – wrapper around the two Segmented controls
 *   paste__opt         – one caption + Segmented pair
 *   paste__opt-label   – caption above a Segmented control
 *   paste__stats       – "Додати 27 · повторів: 3 · порожніх: 2 · задовгих: 1"
 *   paste__note        – extra explanation under the stats (too long, no room, replace warning)
 *   paste__note--warn  – modifier for a note that blocks or loses data
 *   paste__preview     – <ol> with the first parsed items
 *   paste__item        – one previewed item
 *   paste__more        – "і ще 19" after the preview
 */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { getUserModule, totalUserLocations, updateModule, type UserModule } from '../../state/store';
import { cleanList, LIMITS, parseListPreview, type ParsedList, type Separator } from '../../logic/modules';
import { t, tn } from '../../../../core/i18n';
import { Button, Segmented, Sheet, toast } from '../../../../core/ui/components';

/* ───────────────────── Shared list helpers (also used by Editor) ───────────────────── */

/** Error for a location made of punctuation only (a function, so it follows the language). */
export function punctOnlyText(): string {
  return t('spy.library.paste.punctOnly');
}

/**
 * Clean one typed location exactly the way the store will (cleanList: list marker,
 * quotes, trailing punctuation, invisible characters, apostrophes, 40-character cap).
 * '' = unusable.
 */
export function cleanItem(raw: string): string {
  return cleanList([raw]).items[0] ?? '';
}

/** Group numbers the Ukrainian way: 20 000. */
export function fmtNum(n: number): string {
  try {
    return n.toLocaleString('uk');
  } catch {
    return String(n);
  }
}

/** How many locations still fit into `cur`, if its list is kept (`add`) or replaced. */
export function roomFor(cur: UserModule, keepExisting = true): number {
  const others = totalUserLocations.value - cur.locations.length;
  const base = keepExisting ? cur.locations.length : 0;
  return Math.max(0, Math.min(LIMITS.locationsPerModule - base, LIMITS.totalLocations - others - base));
}

/** Plain explanation of which limit stops the user from adding to `cur`. */
export function noRoomText(cur: UserModule): string {
  if (cur.locations.length >= LIMITS.locationsPerModule) {
    return t('spy.library.paste.noRoomModule', { max: fmtNum(LIMITS.locationsPerModule) });
  }
  return t('spy.library.paste.noRoomTotal', { max: fmtNum(LIMITS.totalLocations) });
}

/** Guess the separator the same way parseLocationList does. */
export function detectSeparator(text: string): Separator {
  const lines = text.split(/\r\n|\r|\n/).filter((l) => l.trim() !== '');
  if (lines.length === 1) {
    if (lines[0]!.includes(';')) return 'semicolon';
    if (lines[0]!.includes(',')) return 'comma';
  } else if (lines.length > 1 && lines.every((l) => l.includes(';'))) {
    return 'semicolon';
  }
  return 'line';
}

/**
 * parseListPreview (per-module cap included) plus the total cap across all user
 * modules: `room` is what roomFor() says still fits.
 */
export function previewList(text: string, existing: readonly string[], sep: Separator, room: number): ParsedList {
  const r = parseListPreview(text, existing, sep);
  if (r.items.length <= room) return r;
  return { ...r, items: r.items.slice(0, room), overflow: r.overflow + r.items.length - room, tooLong: Math.min(r.tooLong, room) };
}

/* ───────────────────────────── The sheet ───────────────────────────── */

const sepOptions = () =>
  [
    { value: 'line', label: t('spy.library.paste.sepLine') },
    { value: 'comma', label: t('spy.library.paste.sepComma') },
    {
      value: 'semicolon',
      label: (
        <>
          <span aria-hidden="true">;</span>
          <span class="visually-hidden">{t('spy.library.paste.sepSemicolon')}</span>
        </>
      ),
    },
  ] as const;

const modeOptions = () =>
  [
    { value: 'add', label: t('spy.library.paste.modeAdd') },
    { value: 'replace', label: t('spy.library.paste.modeReplace') },
  ] as const;

type Mode = 'add' | 'replace';

const PREVIEW_COUNT = 8;
const EMPTY: readonly string[] = [];

export function PasteSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const m = getUserModule(id);
  const [text, setText] = useState('');
  const [sepChoice, setSepChoice] = useState<Separator | null>(null);
  const [modeChoice, setModeChoice] = useState<Mode>('add');

  // The module vanished (deleted, import undone): nothing to paste into.
  useEffect(() => {
    if (!m) onClose();
  }, [m, onClose]);

  const locations = m?.locations ?? EMPTY;
  const mode: Mode = locations.length === 0 ? 'add' : modeChoice;
  const sep = sepChoice ?? detectSeparator(text);
  const tooMuch = text.length > LIMITS.importChars;
  const room = m ? roomFor(m, mode === 'add') : 0;

  const pv = useMemo(
    () => (tooMuch || !text.trim() ? null : previewList(text, mode === 'add' ? locations : EMPTY, sep, room)),
    [text, sep, mode, locations, room, tooMuch],
  );

  const apply = () => {
    const cur = getUserModule(id);
    if (!cur) return;
    // Recompute against the current state, not the last render.
    const keep = mode === 'add';
    const fresh = previewList(text, keep ? cur.locations : EMPTY, sep, roomFor(cur, keep));
    if (fresh.items.length === 0) return;
    const prev = cur.locations;
    updateModule(id, { locations: keep ? [...prev, ...fresh.items] : fresh.items });
    toast(
      keep
        ? tn('spy.library.paste.added', fresh.items.length)
        : t('spy.library.paste.replaced', { count: tn('core.units.location', fresh.items.length) }),
      {
        label: t('core.common.cancel'),
        run: () => {
          if (getUserModule(id)) updateModule(id, { locations: prev.slice() });
        },
      },
    );
    onClose();
  };

  const n = pv?.items.length ?? 0;
  const stats: string[] = [];
  if (pv) {
    stats.push(mode === 'add' ? t('spy.library.paste.statAdd', { n }) : t('spy.library.paste.statReplace', { n }));
    if (pv.duplicates) stats.push(t('spy.library.paste.statDuplicates', { n: pv.duplicates }));
    if (pv.blanks) stats.push(t('spy.library.paste.statBlanks', { n: pv.blanks }));
    if (pv.tooLong) stats.push(t('spy.library.paste.statTooLong', { n: pv.tooLong }));
    if (pv.overflow) stats.push(t('spy.library.paste.statOverflow', { n: pv.overflow }));
  }

  const applyLabel =
    n === 0
      ? mode === 'add'
        ? t('spy.library.paste.applyAdd')
        : t('spy.library.paste.applyReplace')
      : mode === 'add'
        ? t('spy.library.paste.applyAddCount', { n })
        : t('spy.library.paste.applyReplaceCount', { n });

  return (
    <Sheet
      open
      onClose={onClose}
      title={t('spy.library.paste.title')}
      footer={
        <Button kind="primary" block disabled={n === 0} onClick={apply}>
          {applyLabel}
        </Button>
      }
    >
      <div class="paste">
        <textarea
          class="paste__input"
          rows={7}
          value={text}
          placeholder={t('spy.library.paste.placeholder')}
          aria-label={t('spy.library.paste.inputLabel')}
          autocomplete="off"
          autocapitalize="sentences"
          spellcheck
          dir="auto"
          data-autofocus=""
          onInput={(e) => setText(e.currentTarget.value)}
        />
        <p class="paste__hint">{t('spy.library.paste.hint')}</p>

        <div class="paste__opts">
          <div class="paste__opt">
            <p class="paste__opt-label">{t('spy.library.paste.separator')}</p>
            <Segmented label={t('spy.library.paste.separator')} options={sepOptions()} value={sep} onChange={(v) => setSepChoice(v)} />
          </div>
          {locations.length > 0 && (
            <div class="paste__opt">
              <p class="paste__opt-label">{t('spy.library.paste.modeLabel')}</p>
              <Segmented label={t('spy.library.paste.modeAria')} options={modeOptions()} value={mode} onChange={(v) => setModeChoice(v)} />
            </div>
          )}
        </div>

        {tooMuch && <p class="paste__note paste__note--warn">{t('spy.library.paste.tooMuch')}</p>}

        {pv && (
          <>
            <p class="paste__stats" aria-live="polite">
              {stats.join(' · ')}
            </p>
            {pv.tooLong > 0 && <p class="paste__note">{t('spy.library.paste.tooLong', { max: LIMITS.location })}</p>}
            {pv.overflow > 0 && (
              <p class="paste__note paste__note--warn">
                {t('spy.library.paste.overflow', { perModule: fmtNum(LIMITS.locationsPerModule), total: fmtNum(LIMITS.totalLocations) })}
              </p>
            )}
            {mode === 'replace' && n > 0 && (
              <p class="paste__note paste__note--warn">{t('spy.library.paste.replaceWarn', { count: tn('core.units.location', locations.length) })}</p>
            )}
            {n > 0 && (
              <ol class="paste__preview">
                {pv.items.slice(0, PREVIEW_COUNT).map((it) => (
                  <li class="paste__item" key={it} dir="auto">
                    {it}
                  </li>
                ))}
              </ol>
            )}
            {n > PREVIEW_COUNT && <p class="paste__more">{t('spy.library.paste.more', { n: n - PREVIEW_COUNT })}</p>}
          </>
        )}
      </div>
    </Sheet>
  );
}
