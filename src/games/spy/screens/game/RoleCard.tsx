import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import type { ComponentChildren, RefObject } from 'preact';
import { type Card } from '../../logic/engine';
import { t } from '../../../../core/i18n';
import { useReveal, RevealPad as CoreRevealPad } from '../../../../core/ui/deal';
export { useReveal };

import { Crow } from '../../drawings';
import { fontReady, loadFont, slabLines, slabSpec, type SlabSpec } from '../../../../core/ui/slab';

/** Height the card needs besides the role word: the first line, one line about the set and a three-line hint. */
const CARD_CHROME_PX = 150;
const NOTE_LINE_PX = 24;

/** The role word on the card: the location, or «Шпигун» for every spy. */
export function heroText(card: Card): string {
  return card.spy ? t('spy.logic.card.spyRole') : card.title;
}

/**
 * When the spies know one another, a spy's card says more than a civilian's. This is the longest line it
 * may need in this game, made of what everybody knows (the names, the sets, the number of spies): every
 * card and cover keeps room for it, so no card has a shape of its own.
 */
export function noteRoom(players: readonly string[], spies: number, sets: readonly string[]): string {
  const long = (a: string, b: string) => b.length - a.length;
  const names = [...players].sort(long).slice(0, spies - 1).join(', ');
  const set = [t('spy.logic.card.themeUnknown'), ...sets.map((theme) => t('spy.logic.card.theme', { theme }))].sort(long)[0]!;
  return `${set}. ${t(spies > 2 ? 'spy.logic.card.otherSpies' : 'spy.logic.card.anotherSpy', { names })}`;
}

/** Laid out like the line on the card, never seen or read. */
const Room = ({ text }: { text: string }) => (
  <p class="role-card__room" aria-hidden="true">
    {text}
  </p>
);

/**
 * One size and line count for every card of a deal, measured against the card's text width.
 * `texts` is the public location list (plus the spy's role word), so the size says nothing
 * about which location was dealt.
 */
export function useSlab(texts: readonly string[], ref: RefObject<HTMLElement>, key: string): { spec: SlabSpec; measure: number } {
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
      const spec = slabSpec(texts, measure, [t('spy.logic.card.spyRole')]);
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

/**
 * The one card for every role. Spy and civilian cards share the layout, the type size and the number
 * of lines the word may take, so a glance from across the table shows the same card either way.
 * `room`: see noteRoom.
 */
export function RoleCard({ card, who, spec, measure, room }: { card: Card; who: string; spec: SlabSpec; measure: number; room?: string }) {
  // Only the lines with text; the block keeps the deal's full height (CSS), so every card has one shape.
  const lines = slabLines(heroText(card), spec, measure).filter((l) => l.text);
  return (
    <article class="role-card">
      <p class="role-card__who" dir="auto">
        {t('spy.game.card.forYou', { name: who })}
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
          {card.note}
        </p>
        {room && <Room text={room} />}
      </div>
      <p class="role-card__hint">{card.spy ? t('spy.game.card.hintSpy') : t('spy.game.card.hintCivilian')}</p>
    </article>
  );
}

/** The back of the card: whose turn it is. Nothing of the role is on the page while this is shown. */
export function RoleCardCover({ room, children }: { room?: string; children?: ComponentChildren }) {
  return (
    <article class="role-card role-card--cover">
      <svg class="role-card__crow" viewBox="-112 -112 200 113" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
        <Crow x={0} y={0} ink="var(--ground)" ground="var(--card-back)" />
      </svg>
      {children}
      {room && <Room text={room} />}
    </article>
  );
}

/** «Відкрити роль»: the shared tap control with Spy's wording. */
export function RevealPad(props: Omit<Parameters<typeof CoreRevealPad>[0], 'word'> & { word?: string }) {
  return <CoreRevealPad {...props} word={props.word ?? t('spy.game.card.open')} />;
}
