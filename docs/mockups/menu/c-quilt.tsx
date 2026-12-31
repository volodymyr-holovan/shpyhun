/** The quilt: every game on one screen, a field each. How many stand in a row follows from the room there is. */
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Game } from './games';
import { Beast } from './beasts';
import { breadth, paint, type Menu } from './kit';

interface Cut { cols: number; w: number; h: number; size: number }

/** The columns that leave the fields nearest to a good shape, without scrolling if it can be had. */
function cut(games: Game[], w: number, h: number): Cut {
  const least = games.length > 36 ? 41 : 40;
  let best = { cols: 2, w: w / 2, h: least, score: 1e9 };
  for (let cols = 2; cols <= 12 && w / cols >= (games.length > 36 ? 92 : 100); cols++) {
    const rows = Math.ceil(games.length / cols);
    const tall = Math.max(least, h / rows);
    const score = (rows * least > h ? 10 + rows : 0) + Math.abs(Math.log(w / cols / tall / 1.75)) + (games.length % cols ? 0.3 : 0);
    if (score < best.score) best = { cols, w: w / cols, h: tall, score };
  }
  const widest = Math.max(...games.flatMap((g) => g.name.split(' ')).map(breadth));
  const size = Math.max(12.5, Math.min(26, best.h * 0.36, (best.w - 15) / widest));
  return { cols: best.cols, w: best.w, h: best.h, size: Math.floor(size * 2) / 2 };
}

/** The animal's width: under a short name, beside the last line of a long one, or none where the name takes it all. */
function room(g: Game, c: Cut): number {
  let line = 0;
  let lines = 1;
  for (const word of g.name.split(' ')) {
    const more = (line ? line + breadth(' ') : 0) + breadth(word);
    if (more * c.size > c.w - 12 && line) {
      lines++;
      line = breadth(word);
    } else line = more;
  }
  if (c.h - lines * c.size - 8 > c.h * 0.42) return c.w * 0.58;
  const free = c.w - line * c.size - 20;
  return free > 26 ? Math.min(free, c.w * 0.58) : 0;
}

export function Quilt({ games, open, suits = () => true, none }: Pick<Menu, 'games' | 'open'> & { suits?: (g: Game) => boolean; none?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [[w, h], setRoom] = useState([390, 640]);
  useLayoutEffect(() => {
    const el = box.current!;
    const see = new ResizeObserver(() => setRoom([el.clientWidth, el.clientHeight]));
    see.observe(el);
    return () => see.disconnect();
  }, []);
  const c = useMemo(() => cut(games, w, h), [games, w, h]);
  return (
    <div class="quilt" ref={box}>
      <div class="quilt__all" style={{ gridTemplateColumns: `repeat(${c.cols}, minmax(0, 1fr))`, gridAutoRows: `${c.h}px`, '--size': `${c.size}px` }}>
        {games.map((g) => (
          <button type="button" key={g.id} class={`patch ${suits(g) ? '' : 'is-off'}`} style={paint(g)} onClick={(e) => open(g, e.currentTarget)}>
            <b>{g.name}</b>
            {room(g, c) > 0 && <Beast id={g.beast} at="xMaxYMax" style={{ width: `${room(g, c)}px` }} />}
          </button>
        ))}
      </div>
      {none && !games.some(suits) && <p class="quilt__none">{none}</p>}
    </div>
  );
}
