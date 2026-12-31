/**
 * «Від неба до нори»: one tall picture, and every animal lives where it lives. The unit is one hundredth of
 * the screen's width, so the picture is the same on every phone.
 */
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Game } from './games';
import { Beast, ratio } from './beasts';
import { Tools, type Menu } from './kit';

interface Spot { g: Game; x: number; y: number; h: number; flip: boolean }

/** How tall each animal is in the picture: a whale and a mouse do not have to agree, only to look right together. */
const TALL: Record<string, number> = { crow: 13, stork: 25, bat: 17, parrot: 20, owl: 19, squirrel: 17, snail: 10, elephant: 29, bear: 24, hen: 19, sheep: 18, goat: 21, hares: 15, hare: 15, hound: 21, cat: 18, dachshund: 13, fox: 20, wolf: 20, turtle: 13, goose: 22, hamster: 14, hedgehog: 11, mole: 14, mouse: 12, duck: 13, crocodile: 12, frog: 13, fish: 12, whale: 19 };
const tall = (b: string) => TALL[b] ?? 16;

/** Animals in rows of two (three when there are many), each a little off its place. */
function place(list: Game[], top: number, step: number, x0: number, x1: number, cols: number, k0 = 1): { spots: Spot[]; end: number } {
  const spots: Spot[] = [];
  list.forEach((g, k) => {
    const row = Math.floor(k / cols);
    const col = k % cols;
    const inRow = Math.min(cols, list.length - row * cols);
    const slot = (x1 - x0) / inRow;
    const shift = (((k * 53) % 17) / 17 - 0.5) * slot * 0.16;
    // The second of a row stands lower, as things do when nobody lined them up.
    const drop = col * step * 0.3 + (((k * 31) % 7) / 7) * step * 0.1;
    spots.push({ g, x: x0 + slot * (col + 0.5) + shift, y: top + row * step + step * 0.62 + drop, h: tall(g.beast) * k0, flip: (k * 7) % 3 === 1 });
  });
  const rows = Math.ceil(list.length / cols);
  return { spots, end: top + rows * step + (list.length ? step * 0.34 : 0) };
}

const PLACES: Array<[key: Game['home'], name: string]> = [['sky', 'Небо'], ['tree', 'Гілки'], ['land', 'Луг'], ['hole', 'Нори'], ['water', 'Вода']];

export function Land({ games, open, find }: Menu) {
  const scroll = useRef<HTMLDivElement>(null);
  const [flat, setFlat] = useState(false);
  useLayoutEffect(() => {
    const el = scroll.current!;
    const see = new ResizeObserver(() => setFlat(el.clientWidth > el.clientHeight * 1.2));
    see.observe(el);
    return () => see.disconnect();
  }, []);
  const many = games.length > 40;
  /** On its side the screen shows less of the height, so everything in the picture is half as large. */
  const z = flat ? 0.5 : 1;
  const of = (h: Game['home']) => games.filter((g) => g.home === h);
  const cols = (many ? 3 : 2) * (flat ? 2 : 1);
  const step = (many ? 32 : 37) * z;
  const k0 = (many ? 0.72 : 1) * z;
  const one = flat ? 2 : 1;
  const sky = place(of('sky'), 16 * z, 40 * z, 4, 96, cols, z);
  const treeTop = sky.end + 8;
  const tree = place(of('tree'), treeTop + 6 * z, step + 2 * z, 4, 96, cols, k0);
  const landTop = tree.end + 10;
  const land = place(of('land'), landTop + 4 * z, step, 3, 97, cols, k0);
  const bank = land.end + 10;
  // The bank of the pond, cut through: burrows in the earth on the left, water on the right, one floor for both.
  const hole = place(of('hole'), bank + 8 * z, step + 4 * z, 2, 47, one, z);
  const swim = of('water').filter((g) => g.beast !== 'whale').sort((a, b) => Number(b.beast === 'duck') - Number(a.beast === 'duck'));
  const water = place(swim, bank - 11 * z, step - 2 * z, 53, 98, one, z);
  const deep = Math.max(hole.end, water.end) + 6;
  const last = place(of('water').filter((g) => g.beast === 'whale'), deep + 4, 40 * z, 4, 96, 1, z);
  const end = Math.max(last.end, deep) + 24;
  const tops: Record<Game['home'], number> = { sky: 0, tree: treeTop, land: landTop, hole: bank, water: bank };
  const has = PLACES.filter(([k]) => of(k).length);
  const spots: Array<Spot & { on: Game['home'] }> = [
    ...sky.spots.map((s) => ({ ...s, on: 'sky' as const })), ...tree.spots.map((s) => ({ ...s, on: 'tree' as const })), ...land.spots.map((s) => ({ ...s, on: 'land' as const })),
    ...hole.spots.map((s) => ({ ...s, on: 'hole' as const })), ...[...water.spots, ...last.spots].map((s) => ({ ...s, on: 'water' as const })),
  ];
  // Sheets of paper one before another: a strip of ground for every row of animals.
  const wave = (y: number, k: number, a: number) => {
    const s = k % 2 ? -1 : 1;
    return `M0 ${y + a * s}C16 ${y - a * 1.6 * s} 34 ${y - a * 1.5 * s} 50 ${y - a * 0.1}C66 ${y + a * 1.5 * s} 84 ${y + a * 1.4 * s} 100 ${y - a * 1.1 * s}V${end}H0Z`;
  };
  const landRows = Math.ceil(of('land').length / cols);
  const GRASS = ['#c6d264', '#b7c550', '#a8b741', '#99a936'];
  const DEEP = ['#1c7d97', '#167089', '#11627a', '#0d556b'];
  const waterRows = water.spots.length;
  const crown = `M0 ${treeTop + 2}C6 ${treeTop - 6} 15 ${treeTop - 7} 21 ${treeTop - 1}C27 ${treeTop - 9} 42 ${treeTop - 9} 47 ${treeTop}C55 ${treeTop - 7} 66 ${treeTop - 5} 70 ${treeTop + 2}C77 ${treeTop - 6} 92 ${treeTop - 6} 100 ${treeTop - 1}V${end}H0Z`;
  const earth = `M0 ${bank - 2}C16 ${bank - 5} 34 ${bank - 4} 44 ${bank + 1}C52 ${bank + 5} 50 ${bank + 24} 49 ${bank + 40}C48 ${deep - 40} 52 ${deep - 20} 47 ${deep - 8}C40 ${deep + 2} 18 ${deep + 4} 0 ${deep + 2}Z`;
  const pond = `M40 ${bank + 6}C60 ${bank + 5} 80 ${bank + 6.500} 100 ${bank + 5.500}V${end}H0V${deep - 12}C24 ${deep - 8} 40 ${deep - 14} 44 ${deep - 40}Z`;
  const bough = (s: Spot, k: number) => {
    const from = s.x < 50 ? -4 : 104;
    const w = from < 0 ? 1 : -1;
    const x = s.x + w * 14;
    const up = 7 + (k % 2) * 2;
    // It comes down to the feet from the edge, so that the name under them stays clear.
    return `M${from} ${s.y - up - 3}C${from + w * 18} ${s.y - up + 1} ${s.x - w * 9} ${s.y - 1.400} ${x} ${s.y - 1}L${x} ${s.y - 0.300}C${s.x - w * 5} ${s.y + 1.400} ${from + w * 20} ${s.y - up + 5} ${from} ${s.y - up + 2.500}Z`;
  };
  const den = (s: Spot) => {
    const w = Math.max(15, ratio(s.g.beast) * s.h * 0.5 + 5);
    const h = s.h + 9;
    return `M${s.x - w} ${s.y}C${s.x - w - 2} ${s.y - h * 0.8} ${s.x - w * 0.5} ${s.y - h} ${s.x} ${s.y - h}C${s.x + w * 0.55} ${s.y - h} ${s.x + w + 2} ${s.y - h * 0.75} ${s.x + w} ${s.y}Z`;
  };
  const go = (h: Game['home']) => {
    const el = scroll.current!;
    el.scrollTo({ top: ((tops[h] + (h === 'hole' ? 4 : h === 'water' ? 0 : -8)) / 100) * el.clientWidth, behavior: 'smooth' });
  };
  return (
    <div class={`land ${flat ? 'is-flat' : ''}`}>
      <div class="land__scroll" ref={scroll}>
        <div class="top"><button type="button" class="k-room">До кімнати</button><Tools find={find} /></div>
        <div class="land__all" style={{ height: `${end}cqw` }}>
          <svg viewBox={`0 0 100 ${end}`} preserveAspectRatio="none" aria-hidden="true">
            <path fill="#b9dcec" d={wave(sky.end * 0.62, 1, 3)} />
            <path fill="#2c7263" d={crown} />
            <path fill="#1f5c50" d={wave(treeTop + step * 1.05, 0, 3.4)} />
            {Array.from({ length: landRows }, (_, k) => <path key={k} fill={GRASS[Math.min(k, 3) === 3 ? 2 + (k % 2) : k]} d={wave(landTop + 4 + k * step + (k ? 2 : -2), k, k ? 3 : 5)} />)}
            <path fill={DEEP[0]} d={pond} />
            {Array.from({ length: waterRows }, (_, k) => k > 0 && <path key={k} fill={DEEP[Math.min(3, k)]} d={wave(bank - 3 + k * (step - 2), k, 1.6)} />)}
            <path fill="#0a485c" d={wave(deep + 8, 1, 3)} />
            <path fill="#5b3a1c" d={earth} />
            {tree.spots.map((s) => (s.g.beast === 'bat' ? { ...s, y: s.y - s.h * 0.93 } : s)).map((s, k) => <path key={s.g.id} fill="#0c3029" d={bough(s, k)} />)}
            {sky.spots.filter((s) => s.g.beast === 'crow').map((s) => <path key={s.g.id} d={`M-2 ${s.y - 2}Q${s.x} ${s.y + 2.400} 102 ${s.y - 6}`} fill="none" stroke="#14384d" stroke-width=".9" />)}
            {hole.spots.map((s) => <path key={s.g.id} fill="#96602a" d={den(s)} />)}
          </svg>
          {spots.map(({ g, x, y, h, flip, on }) => (
            <button type="button" key={g.id} class={`spot on-${on} ${g.beast === 'bat' ? 'is-hung' : ''}`} style={{ left: `${x}cqw`, top: `${y}cqw`, '--h': `${h}cqw`, '--room': `${on === 'hole' || on === 'water' ? (g.beast === 'whale' ? 60 : 42 / one) : cols > 2 ? 86 / cols : 42}cqw` }} onClick={(e) => open(g, e.currentTarget)}>
              <Beast id={g.beast} flip={flip} />
              <b>{g.name}</b>
            </button>
          ))}
        </div>
      </div>
      <div class="land__bar">
        {has.map(([k, name]) => <button type="button" key={k} onClick={() => go(k)}>{name}</button>)}
      </div>
    </div>
  );
}
