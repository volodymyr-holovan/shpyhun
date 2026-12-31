/** One prototype in a frame of the size of a screen. */
import type { ComponentType } from 'preact';
import { useMemo, useRef, useState } from 'preact/hooks';
import { gamesOf, type Count, type Game } from './games';
import { Finder, Opened, type Menu } from './kit';
import { Pile } from './a-pile';
import { Deck } from './b-deck';
import { Bill } from './d-bill';
import { Talk } from './e-talk';
import { Abc } from './f-abc';
import { Land } from './g-land';
import { Evening } from './h-evening';
import { Live } from './i-live';
import { Now } from './j-now';

export const PROTOS: Record<string, ComponentType<Menu>> = { live: Live, pile: Pile, deck: Deck, bill: Bill, talk: Talk, abc: Abc, land: Land, evening: Evening, now: Now };

export function Phone({ id, count, w, h }: { id: string; count: Count; w: number; h: number }) {
  const games = useMemo(() => gamesOf(count), [count]);
  const box = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState<{ g: Game; clip: string } | null>(null);
  const [finding, setFinding] = useState(false);
  const P = PROTOS[id]!;
  const open = (g: Game, from?: Element | null) => {
    const a = box.current!.getBoundingClientRect();
    const b = from?.getBoundingClientRect() ?? a;
    const px = (n: number) => `${Math.max(0, n)}px`;
    setOpened({ g, clip: `inset(${px(b.top - a.top)} ${px(a.right - b.right)} ${px(a.bottom - b.bottom)} ${px(b.left - a.left)})` });
  };
  return (
    <div class="phone" ref={box} style={{ '--pw': `${w}px`, '--ph': `${h}px` }}>
      <div class="proto" inert={!!opened || finding}><P games={games} open={open} find={() => setFinding(true)} /></div>
      {finding && <Finder games={games} open={open} close={() => setFinding(false)} />}
      {opened && <Opened g={opened.g} clip={opened.clip} close={() => { setOpened(null); setFinding(false); }} />}
    </div>
  );
}
