/**
 * Shared pieces of the «Бункер» game screens: how a player is named («№ 07 · Лікарка»), the record
 * card (облікова картка: card stock, ruled fields, a punched hole), the dossier rows with their fixed
 * two-line height, the places motif and the public audit line (docs/concepts/09-bunker.md §9.2).
 */
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { signal } from '@preact/signals';
import { FitText, IconButton } from '../../../../core/ui/components';
import { t, tn, type TextKey } from '../../../../core/i18n';
import { CAT, inCount, isPublic, type BunkerGame } from '../../logic/engine';
import { auditCounts, type OfflineState } from '../../logic/offline';
import { TRAIT_CATS } from '../../content/lint';

/* ─────────────────────────── Names ─────────────────────────── */

/** «№ 07». */
export const seatNo = (seat: number): string => t('bunker.logic.seat', { seat: String(seat + 1).padStart(2, '0') });

export const catLabel = (c: number): string => t(`bunker.cats.${TRAIT_CATS[c]!}` as TextKey);

/** The public profession, once revealed (round 1 on) or when the player is out. */
export const publicProfession = (g: BunkerGame, seat: number): string | null => (isPublic(g, seat, CAT.profession) ? g.d[seat]![CAT.profession]! : null);

/** What the public screens need: the game and the typed names (offline and online). */
export type TableState = Pick<OfflineState, 'game' | 'names'>;

/** «№ 07 · Лікарка», plus the typed name when there is one («№ 07 · Лікарка · Оля»). */
export function who(s: TableState, seat: number, withName = true): string {
  const parts = [seatNo(seat)];
  const p = publicProfession(s.game, seat);
  if (p) parts.push(p);
  const name = withName ? s.names[seat] : '';
  if (name) parts.push(name);
  return parts.join(t('bunker.logic.sep'));
}

/** Before round 1: the typed name, else «№ 07». */
export const coverName = (s: TableState, seat: number): string => s.names[seat] || seatNo(seat);

/* ─────────────────────────── Fitted type ─────────────────────────── */

/** Flips once the web fonts are in: fitted text is measured again with the real glyphs. */
const fontsReady = signal(typeof document === 'undefined' || !document.fonts || document.fonts.status === 'loaded');
if (typeof document !== 'undefined' && document.fonts && !fontsReady.value) {
  void document.fonts.ready.then(() => (fontsReady.value = true));
}

/** core FitText, fitted again when the fonts arrive (its own observer only watches the box). */
export function Fit({ text, max, min }: { text: string; max: number; min: number }) {
  return <FitText text={text} max={max} min={min} key={fontsReady.value ? 'f' : 'n'} />;
}

/* ─────────────────────────── Band ─────────────────────────── */

export function Band({ meta, aria, onMenu, children }: { meta?: ComponentChildren; aria?: string; onMenu?: () => void; children?: ComponentChildren }) {
  return (
    <div class="bk-band">
      {meta !== undefined && (
        <span class="bk-band__meta" aria-label={aria}>
          {meta}
        </span>
      )}
      {children}
      {onMenu && <IconButton icon="more" label={t('bunker.round.menu')} class="icon-btn--menu bk-band__end" onClick={onMenu} />}
    </div>
  );
}

/* ─────────────────────────── The record card ─────────────────────────── */

/** Card stock with a punched hole and a header line. `kind` picks the cover or the dossier spacing. */
export function RecordCard({ head, kind = 'dossier', children, class: cls }: { head: string; kind?: 'cover' | 'dossier' | 'public'; children: ComponentChildren; class?: string }) {
  return (
    <section class={['bk-card', `bk-card--${kind}`, cls].filter(Boolean).join(' ')}>
      <span class="bk-card__hole" aria-hidden="true" />
      <p class="bk-card__head">{head}</p>
      {children}
    </section>
  );
}

/**
 * Shrink each value until it fits its fixed two-line box. Every row keeps the same height in every
 * dossier (§9.1), so the height of a dossier never tells anything; only the type size adapts.
 */
export function useFitValues<T extends HTMLElement = HTMLDListElement>(deps: unknown[]) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const fit = () => {
      for (const el of root.querySelectorAll<HTMLElement>('.bk-row__text')) {
        el.style.fontSize = '';
        const box = el.parentElement!;
        let size = parseFloat(getComputedStyle(el).fontSize) || 16;
        while (size > 11 && (el.scrollHeight > box.clientHeight + 1 || el.scrollWidth > box.clientWidth + 1)) {
          size -= 0.5;
          el.style.fontSize = `${size}px`;
        }
      }
    };
    fit();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    ro?.observe(root);
    return () => ro?.disconnect();
  }, [...deps, fontsReady.value]);
  return ref;
}

/**
 * The six rows in dossier order. `private`: everything (the owner's own dossier); `open`: everything
 * (out of the game, the finale); `public`: revealed traits, the word «приховано» for the rest.
 */
export function DossierRows({ g, seat, mode, only }: { g: BunkerGame; seat: number; mode: 'private' | 'open' | 'public'; only?: readonly number[] }) {
  const d = g.d[seat]!;
  const cats = only ?? TRAIT_CATS.map((_, i) => i);
  const ref = useFitValues<HTMLDListElement>([g.d, seat, mode, cats.join()]);
  return (
    <dl class={`bk-rows bk-rows--${mode}`} ref={ref}>
      {cats.map((c) => {
        const hidden = mode === 'public' && !isPublic(g, seat, c);
        return (
          <div class={['bk-row', hidden && 'is-hidden'].filter(Boolean).join(' ')} key={c}>
            <dt class="bk-row__label">{catLabel(c)}</dt>
            <dd class="bk-row__value">{hidden ? <span class="bk-row__hidden">{t('bunker.pager.hidden')}</span> : <span class="bk-row__text">{d[c]}</span>}</dd>
          </div>
        );
      })}
    </dl>
  );
}

/* ─────────────────────────── Places motif ─────────────────────────── */

/** «Місць: 4 · у грі: 6» in poster numerals: the one hero motif of the game. */
export function Places({ g, small }: { g: BunkerGame; small?: boolean }) {
  const n = inCount(g);
  return (
    <p class={small ? 'bk-places bk-places--small' : 'bk-places'} aria-label={t('bunker.briefing.placesLine', { places: g.places, in: n })}>
      <span class="bk-places__cell" aria-hidden="true">
        <b class="bk-places__n">{g.places}</b>
        <span class="bk-places__k">{tn('bunker.briefing.places', g.places, { bare: true })}</span>
      </span>
      <span class="bk-places__slash" aria-hidden="true" />
      <span class="bk-places__cell" aria-hidden="true">
        <b class="bk-places__n bk-places__n--in">{n}</b>
        <span class="bk-places__k">{t('bunker.briefing.inGame')}</span>
      </span>
    </p>
  );
}

/* ─────────────────────────── Audit ─────────────────────────── */

/** «Досьє № 03 відкривали ще раз: 1»; with several, the two highest and «і ще 2». */
export function auditText(s: OfflineState): string | null {
  const counts = auditCounts(s)
    .map((n, seat) => ({ seat, n }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || a.seat - b.seat);
  if (counts.length === 0) return null;
  if (counts.length === 1) return t('bunker.recheck.auditOne', { seat: seatNo(counts[0]!.seat), n: counts[0]!.n });
  const list = counts
    .slice(0, 2)
    .map((x) => t('bunker.recheck.auditItem', { seat: seatNo(x.seat), n: x.n }))
    .join(t('bunker.recheck.auditSep'));
  const more = counts.length > 2 ? t('bunker.recheck.auditMore', { n: counts.length - 2 }) : '';
  return t('bunker.recheck.auditMany', { list: list + more });
}

export function Audit({ s }: { s: OfflineState }) {
  const text = auditText(s);
  if (!text) return null;
  return (
    <p class="bk-audit" role="note">
      <svg class="bk-audit__eye" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" fill="none" stroke="currentColor" stroke-width="1.8" />
        <circle cx="12" cy="12" r="3" fill="currentColor" />
      </svg>
      <span>{text}</span>
    </p>
  );
}

/** mm:ss */
export function clock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
