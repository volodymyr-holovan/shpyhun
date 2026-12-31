/** «Афіша»: a bill set in wood type. What is played most stands first and is printed largest; below, the lines grow closer. */
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { PLAYED, type Game } from './games';
import { Beast, ratio } from './beasts';
import { Tools, breadth, paint, type Menu } from './kit';

const PAD = 26;
interface Line { games: Game[]; size: number; beast: boolean }

/** Every line fills the width and none is larger than the one above it; what is left over is the animal's. */
function set(games: Game[], w: number, h: number): Line[] {
  const known = PLAYED.map((id) => games.find((g) => g.id === id)).filter((g): g is Game => !!g);
  const queue = [...known, ...games.filter((g) => !known.includes(g))];
  const least = games.length > 40 ? 25 : 31;
  const top = Math.min(w * 0.235, h * 0.2, 128);
  const out: Line[] = [];
  let above = top * 1.12;
  while (queue.length) {
    const want = Math.max(least, top * 0.8 ** out.length);
    const row = [queue.shift()!];
    const wide = () => row.reduce((s, g) => s + breadth(g.name), 0);
    for (;;) {
      const n = row.length + 1;
      // The next that fits, not the next in order: a compositor fills the line with what fills it.
      const k = queue.slice(0, out.length < 4 ? 3 : 9).findIndex((g) => (w - n * PAD) / (wide() + breadth(g.name)) >= want);
      if (k < 0) break;
      row.push(...queue.splice(k, 1));
    }
    const size = Math.min(above, (w - row.length * PAD) / wide());
    above = size;
    const over = w - row.length * PAD - wide() * size;
    out.push({ games: row, size, beast: over > size * 0.9 });
  }
  return out;
}

export function Bill({ games, open, find }: Menu) {
  const box = useRef<HTMLDivElement>(null);
  const [[w, h], setRoom] = useState([390, 700]);
  useLayoutEffect(() => {
    const el = box.current!;
    const see = new ResizeObserver(() => setRoom([el.clientWidth, el.clientHeight]));
    see.observe(el);
    return () => see.disconnect();
  }, []);
  const lines = useMemo(() => set(games, w, h), [games, w, h]);
  const poster = h > w;
  return (
    <div class="bill">
      <div class="bill__scroll" ref={box}>
        {lines.map(({ games: row, size, beast }, k) => {
          const last = row[row.length - 1]!;
          return (
            <div class="bill__row" key={row[0]!.id} style={{ '--size': `${size}px` }}>
              {row.map((g) => {
                const own = beast && g === last && (k > 0 || !poster);
                const big = k === 0 && poster && g === row[0];
                return (
                  <button type="button" key={g.id} class={big ? 'is-first' : ''} style={{ ...paint(g), flex: `${own || !beast || big ? 1 : 0} 0 ${breadth(g.name) * size + PAD - 0.5}px` }} onClick={(e) => open(g, e.currentTarget)}>
                    {big && <Beast id={g.beast} at="xMaxYMax" />}
                    <b>{g.name}</b>
                    {own && <Beast id={g.beast} at="xMaxYMax" style={{ width: `${Math.min(size * 1.05 * ratio(g.beast), size * 2.4)}px` }} />}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
      <div class="bar-low"><button type="button" class="k-room">До кімнати</button><Tools find={find} /></div>
    </div>
  );
}
