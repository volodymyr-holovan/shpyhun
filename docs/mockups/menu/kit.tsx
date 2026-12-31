/** What every prototype uses: a game's colours, the few buttons, the game that was opened, the search. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Game } from './games';
import { people } from './games';
export { people };
import { Beast } from './beasts';

export interface Menu {
  games: Game[];
  /** Opens a game; it grows out of what was tapped. */
  open: (g: Game, from?: Element | null) => void;
  /** Opens the search over the menu. */
  find: () => void;
}

export const paint = (g: Pick<Game, 'ground' | 'shade' | 'ink' | 'dark'>): Record<string, string> => ({
  '--ground': g.ground,
  '--shade': g.dark ? '#fbf5e6' : g.shade,
  '--paper': g.dark ? g.shade : '#fbf5e6',
  '--earth': g.shade,
  '--ink': g.ink === 'paper' ? '#fbf5e6' : g.shade,
  '--act': g.ink === 'paper' ? '#f6b92c' : g.shade,
  '--on-act': g.ink === 'paper' ? '#231203' : '#f6b92c',
  '--tone': g.ink === 'paper' ? 'rgba(251,245,230,.17)' : 'color-mix(in srgb, var(--earth) 15%, transparent)',
});

let pen: CanvasRenderingContext2D | null = null;
/** How wide a name is in the heaviest cut of the face, in ems. */
export const breadth = (s: string): number => {
  pen ??= document.createElement('canvas').getContext('2d')!;
  pen.font = '900 100px "Alegreya Sans"';
  return pen.measureText(s).width / 100;
};

export const facts = (g: Game) => `${people(g.players)}\u00a0гравців, ${g.min}\u00a0хвилин`;
export const short = (g: Game) => `${people(g.players)}, ${g.min} хв`;

const ICONS = {
  find: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.5 15.5 20 20',
  set: 'M4 8h7.5M18.5 8H20M4 16.5h2.5M13.5 16.5H20M15 10.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6ZM10 19.3a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6Z',
  back: 'M15 5.5 8.5 12l6.5 6.5',
  close: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  star: 'M12 4.2l2.4 5 5.500.7-4 3.800 1 5.500-4.900-2.700-4.900 2.700 1-5.500-4-3.800 5.500-.7Z',
  swap: 'M5 9h12.5M14 5.5 17.5 9 14 12.5M19 16H6.500M10 12.500 6.500 16 10 19.500',
};
export const Icon = ({ name, size = 24 }: { name: keyof typeof ICONS; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d={ICONS[name]} />
  </svg>
);
export const IconBtn = ({ name, label, onClick, class: cls = '' }: { name: keyof typeof ICONS; label: string; onClick?: () => void; class?: string }) => (
  <button type="button" class={`k-icon ${cls}`} aria-label={label} onClick={onClick}>
    <Icon name={name} />
  </button>
);
/** The search and the settings, the same two in every menu. */
export const Tools = ({ find }: { find: () => void }) => (
  <>
    <IconBtn name="find" label="Знайти гру" onClick={find} />
    <IconBtn name="set" label="Налаштування" />
  </>
);
export const Play = ({ onClick, children = 'Грати' }: { onClick?: (e: MouseEvent) => void; children?: string }) => (
  <button type="button" class="k-play" onClick={onClick}>{children}</button>
);

/** The game's home, as far as a prototype goes. */
export function Opened({ g, clip, close }: { g: Game; clip: string; close: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.current?.animate?.([{ clipPath: clip }, { clipPath: 'inset(0px 0px 0px 0px)' }], { duration: quiet ? 0 : 230, easing: 'cubic-bezier(.3,.7,.2,1)' });
  }, []);
  return (
    <div class="opened" ref={box} style={paint(g)}>
      <IconBtn name="back" label="Назад до меню" onClick={close} />
      <h4>{g.name}</h4>
      <p>{g.line}. {facts(g)}.</p>
      <Beast id={g.beast} />
      <Play onClick={close} />
    </div>
  );
}

const fold = (s: string) => s.toLowerCase().replace(/[’'ґ]/g, (c) => (c === 'ґ' ? 'г' : ''));
export function Finder({ games, open, close }: Pick<Menu, 'games' | 'open'> & { close: () => void }) {
  const [text, setText] = useState('');
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => field.current?.focus({ preventScroll: true }), []);
  const found = useMemo(() => {
    const q = fold(text.trim());
    return q ? games.filter((g) => fold(`${g.name} ${g.line}`).includes(q)) : games;
  }, [text, games]);
  return (
    <div class="finder">
      <div class="finder__top">
        <input ref={field} value={text} onInput={(e) => setText(e.currentTarget.value)} placeholder="Назва або що в ній роблять" aria-label="Знайти гру" />
        <IconBtn name="close" label="Закрити пошук" onClick={close} />
      </div>
      <div class="finder__list">
        {found.map((g) => (
          <button type="button" key={g.id} style={paint(g)} onClick={(e) => open(g, e.currentTarget)}>
            <b>{g.name}</b>
            <Beast id={g.beast} at="xMaxYMax" />
          </button>
        ))}
        {!found.length && <p>Такої гри ще немає</p>}
      </div>
    </div>
  );
}
