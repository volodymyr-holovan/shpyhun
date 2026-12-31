/** «Колода»: one game at a time, the whole screen; the edges of the others are under the thumb. */
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { KINDS, PLAYED, type Kind } from './games';
import { Beast } from './beasts';
import { Play, Tools, breadth, facts, paint, type Menu } from './kit';

const ORDER = Object.keys(KINDS) as Kind[];

/** The name in one line or two, whichever lets it be larger, and as large as the poster is wide. */
function title(name: string, w: number, low: boolean): { lines: string[]; size: number } {
  const words = name.split(' ');
  const cuts = words.map((_, k) => (k ? [words.slice(0, k).join(' '), words.slice(k).join(' ')] : [name]));
  const sized = cuts.map((lines) => ({ lines, size: Math.min(w / Math.max(...lines.map(breadth)), (lines.length > 1 ? 78 : 124) * (low ? 0.66 : 1)) }));
  return sized.sort((a, b) => b.size - a.size)[0]!;
}

export function Deck({ games, open, find }: Menu) {
  const deck = [...games].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  const [k, setK] = useState(() => Math.max(0, deck.findIndex((g) => g.id === PLAYED[0])));
  const fan = useRef<HTMLDivElement>(null);
  const [[w, low], setRoom] = useState([350, false]);
  useLayoutEffect(() => {
    const el = fan.current!.parentElement!;
    const see = new ResizeObserver(() => {
      const flat = el.clientHeight < 480 && el.clientWidth > el.clientHeight;
      setRoom([Math.min(560, flat ? el.clientWidth * 0.54 - 40 : el.clientWidth - 40), el.clientHeight < 620]);
    });
    see.observe(el);
    return () => see.disconnect();
  }, []);
  const i = Math.min(k, deck.length - 1);
  const g = deck[i]!;
  const { lines, size } = title(g.name, w, low);
  const pick = (x: number) => {
    const r = fan.current!.getBoundingClientRect();
    setK(Math.max(0, Math.min(deck.length - 1, Math.floor(((x - r.left) / r.width) * deck.length))));
  };
  const step = (d: number) => setK((now) => (Math.min(now, deck.length - 1) + d + deck.length) % deck.length);
  return (
    <div class="deck" style={paint(g)} onKeyDown={(e) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); }}>
      <div class="top"><button type="button" class="k-room">До кімнати</button><Tools find={find} /></div>
      <h4 key={`n${g.id}`} style={{ fontSize: `${size}px` }}>{lines.map((l) => <span key={l}>{l} </span>)}</h4>
      <p>{g.line}. {facts(g)}.</p>
      <div class="deck__stage">
        <button type="button" aria-label="Попередня гра" onClick={() => step(-1)} />
        <Beast key={g.id} id={g.beast} />
        <button type="button" aria-label="Наступна гра" onClick={() => step(1)} />
      </div>
      <Play onClick={(e) => open(g, e.currentTarget as Element)} />
      <div class="deck__kind">{KINDS[g.kind]}</div>
      <div
        class="deck__fan" ref={fan} role="slider" tabIndex={0} aria-label="Перегорнути ігри" aria-valuemin={1} aria-valuemax={deck.length} aria-valuenow={i + 1} aria-valuetext={g.name}
        onPointerDown={(e) => { (e.currentTarget as Element).setPointerCapture(e.pointerId); pick(e.clientX); }}
        onPointerMove={(e) => { if (e.buttons) pick(e.clientX); }}
      >
        {deck.map((c, n) => {
          const far = Math.abs(n - i);
          return <i key={c.id} class={n && c.kind !== deck[n - 1]!.kind ? 'is-new' : ''} style={{ background: c.ground, '--up': far === 0 ? 1 : far === 1 ? 0.62 : far === 2 ? 0.3 : 0, flexGrow: far === 0 ? 2.6 : far === 1 ? 1.5 : 1 }} />;
        })}
      </div>
    </div>
  );
}
