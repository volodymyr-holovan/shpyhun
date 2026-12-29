/**
 * The one card for every role of a deal (used by «Шпигун» and «Зайвий художник»). Whoever knows and
 * whoever does not get the same layout, the same type size and the same number of lines, so a glance
 * from across the table shows the same card either way.
 */
import type { ComponentChildren, RefObject } from 'preact';
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { slabLines, slabSpec, type SlabSpec } from './slab';
import { fontReady, loadFont } from './type';
import { t } from '../i18n';

/** Height the card needs besides the big word: the first line, one line of note and a three-line hint. */
const CARD_CHROME_PX = 150;
const NOTE_LINE_PX = 24;

/** What is written on a card: the big word, the small line under it, and the advice. */
export interface CardFace {
  word: string;
  note: string;
  hint: string;
}

/** Laid out like the line on the card, never seen or read. */
const Room = ({ text }: { text: string }) => (
  <p class="role-card__room" aria-hidden="true">
    {text}
  </p>
);

/**
 * One size and line count for every card of a deal, measured against the card's text width.
 * `texts` is everything that might have been dealt and `odd` the word of whoever does not know it, so
 * the size says nothing about what was dealt.
 */
export function useSlab(texts: readonly string[], ref: RefObject<HTMLElement>, key: string, odd: string): { spec: SlabSpec; measure: number } {
  const [state, setState] = useState<{ spec: SlabSpec; measure: number }>({ spec: { size: 64, lines: 2 }, measure: 280 });
  const [fontOk, setFontOk] = useState(fontReady);
  useEffect(() => {
    if (fontOk) return;
    let live = true;
    void loadFont().then(() => live && setFontOk(true));
    return () => {
      live = false;
    };
  }, [fontOk]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let last = -1;
    let lastH = -1;
    const run = () => {
      // The cover and the open card are the same box, so either tells the size of the word.
      const box = el.querySelector<HTMLElement>('.role-card');
      if (!box) return;
      const css = getComputedStyle(box);
      const measure = Math.floor(box.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight));
      const height = Math.floor(box.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom));
      if (measure <= 0 || (measure === last && height === lastH)) return;
      last = measure;
      lastH = height;
      const spec = slabSpec(texts, measure, [odd]);
      // The word gets what is left of the card's height, so nothing in it is cut.
      if (height > 0) {
        const more = Math.max(0, (box.querySelector<HTMLElement>('.role-card__room')?.offsetHeight ?? 0) - NOTE_LINE_PX);
        const byHeight = Math.floor((height - CARD_CHROME_PX - more) / (spec.lines * 0.94));
        if (byHeight < spec.size) spec.size = Math.max(28, byHeight);
      }
      // A role word never needs to be bigger than this, even on a tablet.
      spec.size = Math.min(spec.size, 120);
      setState({ spec, measure });
    };
    run();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(run) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
    // texts is memoised per deal by the caller; key changes with it.
  }, [key, fontOk]);
  return state;
}

/** `room`: the longest line any card of this game may need, so that no card has a shape of its own. */
export function RoleCard({ face, who, spec, measure, room }: { face: CardFace; who: string; spec: SlabSpec; measure: number; room?: string }) {
  // Only the lines with text; the block keeps the deal's full height (CSS), so every card has one shape.
  const lines = slabLines(face.word, spec, measure).filter((l) => l.text);
  return (
    <article class="role-card">
      <p class="role-card__who" dir="auto">
        {t('core.deal.forYou', { name: who })}
      </p>
      <div class="role-card__title" aria-live="off" style={{ '--slab': `${spec.size}px`, '--lines': String(spec.lines) } as never}>
        {lines.map((l, i) => {
          const prev = lines[i - 1];
          const glue = i > 0 && l.text && prev && !prev.cut && !prev.text.endsWith('-') ? ' ' : '';
          return (
            <span class="slab__line" key={i}>
              {glue}
              {l.text && (
                <span class={l.cut ? 'slab__word slab__word--cut' : 'slab__word'} dir="auto">
                  {l.text}
                </span>
              )}
            </span>
          );
        })}
      </div>
      <div class="role-card__notes">
        <p class="role-card__note" dir="auto">
          {face.note}
        </p>
        {room && <Room text={room} />}
      </div>
      <p class="role-card__hint">{face.hint}</p>
    </article>
  );
}

/** The back of the card: whose turn it is, and the game's own picture. Nothing of the role is on the page while this is shown. */
export function RoleCardCover({ art, room, children }: { art?: ComponentChildren; room?: string; children?: ComponentChildren }) {
  return (
    <article class="role-card role-card--cover">
      {art}
      {children}
      {room && <Room text={room} />}
    </article>
  );
}
