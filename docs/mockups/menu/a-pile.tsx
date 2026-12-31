/** «Стос»: board games on shelves, seen from the side. The longer the game, the longer its box. */
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { KINDS, type Kind } from './games';
import { Beast } from './beasts';
import { Tools, breadth, paint, type Menu } from './kit';

/** From 46% of the shelf for ten minutes to all of it for forty-five. */
const long = (min: number) => 0.46 + Math.min(1, (min - 10) / 35) * 0.54;

export function Pile({ games, open, find }: Menu) {
  const shelf = useRef<HTMLElement>(null);
  const [w, setW] = useState(390);
  useLayoutEffect(() => {
    const el = shelf.current!;
    const see = new ResizeObserver(() => setW(el.clientWidth));
    see.observe(el);
    return () => see.disconnect();
  }, []);
  const shelves = (Object.keys(KINDS) as Kind[]).map((k) => [k, games.filter((g) => g.kind === k).sort((a, b) => a.min - b.min)] as const).filter(([, l]) => l.length);
  return (
    <div class="pile">
      <div class="pile__scroll">
        {shelves.map(([kind, list], n) => (
          <section key={kind} ref={n ? undefined : shelf}>
            {list.map((g) => {
              // The length is the time and nothing else: a long name is set smaller, and its animal stays at home.
              const width = long(g.min) * w;
              const size = Math.min(21, (width - 26) / breadth(g.name));
              return (
                <button type="button" key={g.id} class="box" style={{ ...paint(g), width: `${width}px`, '--size': `${size}px` }} onClick={(e) => open(g, e.currentTarget)}>
                  <b>{g.name}</b>
                  {width - 26 - size * breadth(g.name) > 62 && <Beast id={g.beast} at="xMaxYMax" />}
                </button>
              );
            })}
            <h4>{KINDS[kind]}</h4>
          </section>
        ))}
      </div>
      <div class="bar-low"><button type="button" class="k-room">До кімнати</button><Tools find={find} /></div>
    </div>
  );
}
