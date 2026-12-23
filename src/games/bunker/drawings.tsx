/** «Хом’як і нора»: the drawings of «Бункер». The figures stand on (x, y); one is up, about 104 × 96 units, one asleep, about 104 × 54. */
import { at, drop, slit, type Place } from '../../core/ui/papercut';

/** An eye: a plain bead. */
const bead = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0Z`;

// The face is turned to us and widest at the mouth: that is where a hamster keeps everything.
const BODY =
  'M-26 0C-33 0 -38 -2 -40 -5C-48 -3 -51 -12 -43 -14C-45 -28 -40 -40 -30 -46C-36 -59 -28 -76 -15 -83C-20 -89 -17 -96 -11 -96C-7 -96 -4 -94 -2 -91' +
  'C7 -95 21 -95 29 -91C31 -94 34 -96 38 -95C43 -94 45 -88 41 -82C53 -75 59 -58 51 -47C48 -43 44 -41 40 -40C43 -30 43 -17 36 -8C42 -8 43 0 37 0Z';
const CUTS = [
  // the ears, the eyes, the nose and the mouth
  drop(-11.5, -90.5, -8, -86.5, 1.7),
  drop(37, -90, 34, -86.5, 1.6),
  bead(-1, -74, 4.4),
  bead(30, -75, 4.1),
  'M13 -68C14.5 -69.5 18.5 -69.5 20 -68C19.5 -66 18 -64.8 16.5 -64.8C15 -64.8 13.5 -66 13 -68Z',
  slit(16.5, -65, 16.5, -61.5, 0.9),
  // the cheeks, both full
  slit(-26, -59, 1, -47, 3, 0.4),
  slit(32, -47, 51, -59, 2.7, 0.36),
  // the seed, a hand round it from each side, the arms, the thigh
  drop(16.5, -38.5, 16.5, -57.5, 4.8),
  slit(0, -39, 12, -51.5, 2.6, -0.42),
  slit(33, -39, 21, -51.5, 2.6, 0.42),
  slit(-14, -27, 13, -34, 3, 0.2),
  slit(20, -34, 38, -28, 2.6, 0.2),
  slit(-22, -4, 4, -8, 3, -0.4),
].join('');

/** Small in a full row, where fine cuts would run together into a grimace: the face alone, bolder. */
const FACE = [
  bead(-2, -73, 6.4),
  bead(31, -74, 6),
  'M10 -67C12 -69.5 21 -69.5 23 -67C22 -63 19 -60.5 16.5 -60.5C14 -60.5 11 -63 10 -67Z',
  slit(-30, -56, 0, -42, 5, 0.38),
  slit(33, -42, 53, -56, 4.6, 0.34),
].join('');
const SMALL = 0.5;

export function Hamster({ cut = 'var(--earth)', ...place }: Place & { cut?: string }) {
  return (
    <g transform={at(place)}>
      <path fill="var(--paper)" d={BODY} />
      <path fill={cut} d={(place.s ?? 1) < SMALL ? FACE : CUTS} />
    </g>
  );
}

const BALL = 'M-48 -7C-54 -32 -32 -54 -4 -54C9 -54 19 -51 27 -45.5C29 -51 36 -52 39 -48C41 -45 41 -41 39 -39C49 -32 55 -20 52 -10C50 -4 46 0 40 0H-44C-52 0 -53 -7 -48 -7Z';
const BALL_CUTS = [
  drop(35, -46, 33, -42.5, 1.5),
  // the eye, shut; the nose; the cheek
  slit(29, -25, 39, -24, 2.6, 0.5),
  slit(50, -19, 46, -17.5, 1.4),
  slit(16, -30, 38, -8, 3, 0.42),
  // along the curl: the back and the thigh
  slit(-37, -28, -20, -43, 2.8, -0.2),
  slit(-32, -9, -8, -15, 3, -0.45),
].join('');

/** Asleep in its hole, curled up. `over` another one: with a cut along its edge. */
export function Asleep({ cut = 'var(--hole)', over, ...place }: Place & { cut?: string; over?: boolean }) {
  return (
    <g transform={at(place)}>
      <path fill="var(--paper)" d={BALL} {...(over ? { stroke: cut, 'stroke-width': 9, 'paint-order': 'stroke' } : {})} />
      <path fill={cut} d={BALL_CUTS} />
    </g>
  );
}

/** A hole in the ground with a flat floor at y, `w` wide to each side and `h` high. */
export function hole(x: number, y: number, w: number, h: number): string {
  const p = (dx: number, dy: number) => `${Math.round(x + dx)} ${Math.round(y - dy)}`;
  return `M${p(-w, 0)}C${p(-w - 4, h * 0.8)} ${p(-w * 0.5, h)} ${p(0, h)}C${p(w * 0.55, h)} ${p(w + 5, h * 0.75)} ${p(w, 0)}Z`;
}

/** The burrow: three holes, three asleep, and one left outside by the shut hatch. The earth goes on below. */
export function BurrowArt() {
  return (
    <svg viewBox="0 0 390 326" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <path fill="var(--earth)" d="M-900 116C-500 128 -200 112 60 118C200 121 330 112 460 116C700 124 1000 112 1300 118V1200H-900Z" />
      <path fill="var(--hole)" d={hole(92, 226, 64, 82) + hole(300, 220, 64, 82) + hole(190, 318, 68, 82)} />
      <path stroke="var(--hole)" stroke-width="15" fill="none" d="M200 114V270M200 208H130M200 204H262" />
      <Asleep x={90} y={226} s={0.96} />
      <Asleep x={300} y={220} s={0.96} flip />
      <Asleep x={189} y={318} s={1.02} />
      <path fill="var(--shade)" d="M176 105H226L229 118H173Z" />
      <Hamster x={106} y={117} s={0.96} />
    </svg>
  );
}

/** The menu's field: outside, and the hole it did not get into. */
export function BurrowTile() {
  return (
    <svg viewBox="0 0 230 160" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
      <path fill="var(--earth)" d="M-900 116C-500 128 -200 100 40 102C120 103 200 98 700 102V500H-900Z" />
      <path fill="var(--hole)" d={hole(168, 156, 48, 44)} />
      <Asleep x={167} y={156} s={0.74} />
      <Hamster x={72} y={102.5} s={0.92} />
    </svg>
  );
}

/** The ground of the counting burrow: nearly level, so a row of figures stands on it. */
const GROUND = 48;
const ground = (x: number) => GROUND + 2.5 * Math.sin(x / 61);

/**
 * The rule of the game as a picture: a hole for every place, and everybody who is still in standing
 * over them (`up`; of those only the first `landed` have come yet, while the dossiers go round). In the
 * finale the ones who got a place are `asleep` in it, one on another when the game was ended early and
 * more of them stayed than there are places. The sand above the line is the element's own
 * background (game.css), the earth runs on under the screen.
 */
export function Burrow({ places, up, landed = up, asleep = 0 }: { places: number; up: number; landed?: number; asleep?: number }) {
  const place = Math.min(390 / places, 92);
  const w = Math.min(36, place * 0.43);
  const h = w * 1.12;
  const floor = GROUND + 16 + h;
  const hx = (i: number) => 195 + (i - (places - 1) / 2) * place;
  const step = up ? Math.min(390 / up, 62) : 0;
  const s = Math.min(0.4, (step * 0.94) / 104);
  return (
    <svg class="bk-burrow" viewBox={`0 0 390 ${Math.round(floor + 8)}`} preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <path fill="var(--earth)" d={`M-1200 ${GROUND - 3}C-800 ${GROUND + 6} -400 ${GROUND - 4} -60 ${GROUND + 1}${Array.from({ length: 11 }, (_, i) => `L${i * 39} ${Math.round(ground(i * 39) * 10) / 10}`).join('')}C700 ${GROUND + 6} 1200 ${GROUND - 4} 1600 ${GROUND + 2}V9000H-1200Z`} />
      {Array.from({ length: places }, (_, i) => (
        <path key={i} fill="var(--hole)" d={`${hole(hx(i), floor - (i % 2) * 3, w, h)}M${hx(i) + 6} ${GROUND - 1}l-2 ${h}h-11l1 ${-h}Z`} />
      ))}
      {Array.from({ length: Math.min(asleep, places * 2) }, (_, i) => {
        const on = asleep - places; // this many holes have two in them
        const at = i < on * 2 ? i >> 1 : i - on;
        const top = i < on * 2 && i % 2 === 1;
        const s = (w * (at < on ? 1.35 : 1.66)) / 104;
        return (
          <g key={i} class="bk-burrow__in">
            <Asleep x={hx(at)} y={floor - (at % 2) * 3 - (top ? 40 * s : 0)} s={s} flip={(at % 2 === 1) !== top} over={top} />
          </g>
        );
      })}
      {Array.from({ length: Math.min(up, landed) }, (_, i) => {
        const x = 195 + (i - (up - 1) / 2) * step;
        return (
          <g key={i} class="bk-burrow__up">
            <Hamster x={x} y={ground(x) + 1} s={s} flip={i % 3 === 1} />
          </g>
        );
      })}
    </svg>
  );
}
