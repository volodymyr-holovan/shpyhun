/**
 * Shared pieces of the «Бункер» game screens: how a player is called, the strip of sand on top (the
 * band, with the clock in it), a player's cards as they are read across a table, and the public line
 * about second looks. Used offline and online.
 */
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Course, type CourseOf } from '../../../../core/ui/course';
import { FitText, IconButton } from '../../../../core/ui/components';
import { formatClock } from '../../../../core/ui/clock';
import { NextButton } from '../../../../core/ui/deal';
import { keepFitted, largestSize } from '../../../../core/ui/fit';
import { inSentence, t, type TextKey } from '../../../../core/i18n';
import { CAT, isPublic, type BunkerGame } from '../../logic/engine';
import { auditCounts, type OfflineState } from '../../logic/offline';
import { TRAIT_CATS } from '../../content/lint';

/* ─────────────────────────── Names ─────────────────────────── */

/** «№ 7». */
export const seatNo = (seat: number): string => t('bunker.logic.seat', { seat: seat + 1 });

export const catLabel = (c: number): string => t(`bunker.cats.${TRAIT_CATS[c]!}` as TextKey);
export const listed = (items: readonly string[]): string => items.join(t('bunker.logic.listSep'));

/** A card's text as a sentence of its own. */
export const stop = (text: string): string => (/[.!?…]$/.test(text) ? text : `${text}.`);
/** Cards that have commas inside, one after another: «Аптечка без інструкції. Стіни, що чують усе.» */
export const told = (items: readonly string[]): string => items.map(stop).join(' ');

/** The public profession, once revealed (round 1 on) or when the player is out. */
export const publicProfession = (g: BunkerGame, seat: number): string | null => (isPublic(g, seat, CAT.profession) ? g.d[seat]![CAT.profession]! : null);

/** What the public screens need: the game and the typed names (offline and online). */
export type TableState = Pick<OfflineState, 'game' | 'names'>;

/** What the table calls a player: the typed name, else the seat number. */
export const called = (s: TableState, seat: number): string => s.names[seat] || seatNo(seat);

/** «Оля, лікарка». */
export function who(s: TableState, seat: number): string {
  const p = publicProfession(s.game, seat);
  return p ? t('bunker.logic.withProfession', { who: called(s, seat), profession: inSentence(p) }) : called(s, seat);
}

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

/**
 * One type size (`--v`) for all the cards of a player: the largest at which every value keeps to its
 * row and nothing sticks out of the box. The rows themselves never change, so a dossier looks the
 * same from outside whatever is written in it.
 */
export function useFitCards<T extends HTMLElement = HTMLDivElement>(deps: unknown[], max = 30) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const spills = () => {
      if (el.scrollHeight > el.clientHeight + 1) return true;
      for (const v of el.querySelectorAll<HTMLElement>('.bk-prof, .bk-body-line, .bk-trait')) if (v.scrollHeight > v.clientHeight + 1 || v.scrollWidth > v.clientWidth + 1) return true;
      // A row's lower padding is the air before the next row, and scrollHeight does not count text lying in it.
      for (const v of el.querySelectorAll<HTMLElement>('.bk-trait')) {
        const value = v.querySelector<HTMLElement>('dd');
        if (value && value.offsetTop + value.offsetHeight > v.offsetTop + v.offsetHeight - parseFloat(getComputedStyle(v).paddingBottom) + 1) return true;
      }
      // A value next to its label may stick out into the padding, and a centred one over both edges.
      for (const v of el.querySelectorAll<HTMLElement>('dd, .bk-pick__value')) if (v.scrollWidth > v.clientWidth) return true;
      for (const v of el.querySelectorAll<HTMLElement>('.bk-pick__value')) if (v.offsetHeight > v.closest('.bk-pick')!.clientHeight - 6) return true;
      return false;
    };
    const largest = (min: number): boolean => {
      // A tablet lies further from the eyes, and has the room.
      const top = window.innerWidth >= 700 && window.innerHeight >= 700 ? Math.round(max * 1.3) : max;
      return largestSize(min, top, 1, (size) => {
        el.style.setProperty('--v', `${size}px`);
        return !spills();
      });
    };
    const fit = () => {
      // Whole words first; a word is broken only where that would make everything too small to read.
      el.classList.add('is-whole');
      if (largest(17)) return;
      el.classList.remove('is-whole');
      largest(13);
    };
    return keepFitted(el, fit);
  }, [...deps, max, fontsReady.value]);
  return ref;
}

/* ─────────────────────────── The band ─────────────────────────── */

/** Online: `end` is the room's corner (its code and menu), `said` what is wrong with the line, in the place of `meta`. */
export function Band({ meta, aria, course, still, clock, said, end, onMenu, onBack }: { meta?: string; aria?: string; /** In the place of `meta`; `still`: the page shows somebody's cards. */ course?: CourseOf; still?: boolean; clock?: ComponentChildren; said?: ComponentChildren; end?: ComponentChildren; onMenu?: () => void; onBack?: () => void }) {
  return (
    <div class={clock ? 'band bk-band bk-band--clock bk-sand' : 'band bk-band bk-sand'}>
      {onBack && <IconButton icon="back" label={t('bunker.finale.toHome')} class="band__start" onClick={onBack} />}
      {clock || said || (course && <Course of={course} said={aria ?? meta} still={still} />) || (
        <span class="band__meta" aria-label={aria}>
          {meta}
        </span>
      )}
      {end}
      {onMenu && <IconButton icon="more" label={t('bunker.round.menu')} class="icon-btn--menu band__end" onClick={() => onMenu()} />}
    </div>
  );
}

/** The clock in the band: the time, and what can be done with it. */
export function ClockFace({ left, running, label, onToggle, onMinute }: { left: number; running: boolean; label: string; onToggle?: () => void; onMinute?: () => void }) {
  return (
    <div class={running || left <= 0 ? 'bk-clock' : 'bk-clock is-paused'} role="timer" aria-live="off" aria-label={label}>
      <span class="bk-clock__time">{formatClock(left)}</span>
      {onToggle && left > 0 && (
        <button type="button" class="chip" onClick={onToggle}>
          {running ? t('bunker.clock.pause') : t('bunker.clock.resume')}
        </button>
      )}
      {onMinute && (
        <button type="button" class="chip" aria-label={t('bunker.clock.minuteAria')} onClick={onMinute}>
          {t('bunker.clock.minute')}
        </button>
      )}
    </div>
  );
}

/* ─────────────────────────── Buttons ─────────────────────────── */

/** «Що відкрито» and «Моє досьє»: what anyone at the table may ask the phone for (offline and online). */
export function LookPair({ onBoard, onMine }: { onBoard: () => void; onMine?: () => void }) {
  return (
    <div class="pair">
      <NextButton kind="secondary" onTap={onBoard}>
        {t('bunker.round.board')}
      </NextButton>
      {onMine && (
        <NextButton kind="secondary" onTap={onMine}>
          {t('bunker.round.mine')}
        </NextButton>
      )}
    </div>
  );
}

/* ─────────────────────────── A player's cards ─────────────────────────── */

/**
 * The cards as a person, not as a form: the profession is the headline, «Вік і тіло» goes under it,
 * and only what has to be told apart (health, hobby, baggage, fact) carries a label. `cats` are the
 * cards on show; the caller says in words how many are not.
 */
export function Cards({ g, seat, cats = [0, 1, 2, 3, 4, 5] }: { g: BunkerGame; seat: number; cats?: readonly number[] }) {
  const d = g.d[seat]!;
  const rest = cats.filter((c) => c !== CAT.profession && c !== CAT.body);
  return (
    <>
      {cats.includes(CAT.profession) && <p class="bk-prof">{d[CAT.profession]}</p>}
      {cats.includes(CAT.body) && <p class="bk-body-line">{d[CAT.body]}</p>}
      {rest.length > 0 && (
        <dl class="bk-traits">
          {rest.map((c) => (
            <div class="bk-trait" key={c}>
              <dt>{catLabel(c)}</dt>
              <dd>{d[c]}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}

export const publicCats = (g: BunkerGame, seat: number): number[] => TRAIT_CATS.map((_, c) => c).filter((c) => isPublic(g, seat, c));

/* ─────────────────────────── Second looks ─────────────────────────── */

/** «Своє досьє дивилися ще раз: № 3 ×2, Оля ×1», the three most curious by name. */
export function auditText(s: OfflineState): string | null {
  const counts = auditCounts(s)
    .map((n, seat) => ({ seat, n }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || a.seat - b.seat);
  if (counts.length === 0) return null;
  const list = listed(counts.slice(0, 3).map((x) => t('bunker.recheck.auditItem', { who: called(s, x.seat), n: x.n })));
  return t('bunker.recheck.audit', { list: counts.length > 3 ? t('bunker.recheck.auditMore', { list, n: counts.length - 3 }) : list });
}

export function Audit({ s }: { s: OfflineState }) {
  const text = auditText(s);
  return text ? (
    <p class="note bk-audit" role="note">
      {text}
    </p>
  ) : null;
}
