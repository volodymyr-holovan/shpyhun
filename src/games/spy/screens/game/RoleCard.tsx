import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import type { ComponentChildren, RefObject } from 'preact';
import { type Card } from '../../logic/engine';
import { t } from '../../../../core/i18n';
import { useReveal, RevealPad as CoreRevealPad } from '../../../../core/ui/deal';
export { useReveal };

import { fontReady, loadFont, slabLines, slabSpec, type SlabSpec } from '../../../../core/ui/slab';

/** Height the folder needs besides the role word: tab, padding, label, the theme line and a two-line hint. */
const CARD_CHROME_PX = 236;

/** The role word on the card: the location, or «Шпигун» for every spy. */
export function heroText(card: Card): string {
  return card.spy ? t('spy.logic.card.spyRole') : card.title;
}

/**
 * One size and line count for every card of a deal, measured against the folder's text width.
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
      // The folder's padding (both sides) and the stacked edges behind it come off the width.
      const inset = parseFloat(getComputedStyle(el).getPropertyValue('--folder-inset')) || 64;
      const measure = Math.floor(el.clientWidth - inset);
      const height = Math.floor(el.clientHeight);
      if (measure <= 0 || (measure === last && height === lastH)) return;
      last = measure;
      lastH = height;
      const spec = slabSpec(texts, measure, [t('spy.logic.card.spyRole')]);
      // The word gets what is left of the stage height, so the card never runs off screen.
      if (height > 0) {
        const byHeight = Math.floor((height - CARD_CHROME_PX) / (spec.lines * 0.94));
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
 * The file folder: the one shape that means "classified" (concept 08). `stack`: how many folders
 * (players still to come, at most 3) peek out behind it; the same for spy and civilian.
 */
export function Folder({ tab, stack = 0, children, class: cls }: { tab: ComponentChildren; stack?: number; children: ComponentChildren; class?: string }) {
  return (
    <article class={['folder', stack > 0 && `folder--stack${Math.min(3, stack)}`, cls].filter(Boolean).join(' ')}>
      <p class="folder__tab" dir="auto">
        {tab}
      </p>
      {children}
    </article>
  );
}

/**
 * The one card template for every role. Spy and civilian cards share the folder, the fields,
 * the type size and the number of lines the role word may take, so a glance from across the
 * table shows the same card either way.
 */
export function RoleCard({ card, who, spec, measure, stack = 0 }: { card: Card; who: string; spec: SlabSpec; measure: number; stack?: number }) {
  const word = heroText(card);
  // Only the lines with text; the block keeps the deal's full height (CSS), so every card has one shape.
  const lines = slabLines(word, spec, measure).filter((l) => l.text);
  return (
    <Folder tab={t('spy.game.card.forYou', { name: who })} stack={stack} class="role-card">
      <div aria-live="off">
        <p class="folder__label">{card.spy ? t('spy.game.card.labelRole') : t('spy.game.card.labelLocation')}</p>
        <div class="role-card__title" style={{ '--slab': `${spec.size}px`, '--lines': String(spec.lines) } as never}>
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
      </div>
      <p class="role-card__note" dir="auto">
        {card.note}
      </p>
      <p class="role-card__hint">{card.spy ? t('spy.game.card.hintSpy') : t('spy.game.card.hintCivilian')}</p>
    </Folder>
  );
}

/** The closed folder of a cover (hand-over, hidden, re-check). */
export function RoleCardCover({ children, stack = 0 }: { children?: ComponentChildren; stack?: number }) {
  return (
    <Folder tab={t('spy.game.card.secret')} stack={stack} class="role-card role-card--cover">
      {children}
    </Folder>
  );
}

/** «Відкрити роль»: the shared tap control with Spy's wording. */
export function RevealPad(props: Omit<Parameters<typeof CoreRevealPad>[0], 'word'> & { word?: string }) {
  return <CoreRevealPad {...props} word={props.word ?? t('spy.game.card.open')} />;
}
