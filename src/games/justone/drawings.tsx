/**
 * «Два цапки на містку»: the drawings of «Just One». Two stubborn goats head to head on a narrow bridge:
 * neither gives way, and both fall in, like two hints that are the same. A goat looks right, stands on
 * (x, y) and is about 200 × 165 units; its forehead touches x + 112.
 */
import { at, slit, type Place } from '../../core/ui/papercut';

const BODY =
  'M-78 -92C-60 -101 -38 -98 -16 -95C6 -92 22 -96 36 -106C48 -115 62 -122 78 -121C94 -120 108 -112 111 -100C113 -88 109 -77 106 -67C104 -59 95 -56 88 -60C82 -63 80 -70 76 -76' +
  'C70 -73 63 -67 58 -58C55 -50 53 -46 51 -40L48 -4L50 0H36L35 -4L33 -40C12 -34 -14 -34 -34 -41C-37 -33 -43 -28 -50 -22L-49 -4L-47 0H-61L-62 -4L-63 -24C-70 -34 -77 -42 -82 -56C-87 -70 -87 -84 -78 -92Z';
/** The legs behind, a step ahead of the ones in front. */
const FAR = 'M18 -44L22 -4L20 0H34L34 -4L36 -44ZM-46 -44C-46 -32 -38 -26 -35 -20L-38 -4L-40 0H-26L-25 -4L-22 -22C-20 -30 -20 -38 -22 -44Z';
const TAIL = 'M-74 -88C-78 -100 -86 -110 -98 -114C-99 -104 -94 -90 -82 -78Z';
const HORN = 'M84 -119C82 -138 66 -152 42 -152C34 -152 27 -149 22 -145C42 -146 58 -138 64 -118Z';
const HORN_CUTS = slit(70, -118, 76, -135, 2.4, 0.1) + slit(60, -125, 66, -142, 2.2, 0.1) + slit(47, -135, 51, -149, 2, 0.1);
const EAR = 'M72 -106C62 -112 48 -110 38 -100C50 -94 64 -94 74 -99Z';
const BEARD = 'M77 -74C81 -66 87 -61 94 -59C93 -48 88 -38 79 -30C75 -42 73 -58 77 -74Z';
const EYE = { x: 92, y: -99, r: 3.6 };
const CUTS = [
  // the neck, the shoulder, the thigh, the belly
  slit(44, -100, 50, -70, 3.4, -0.2),
  slit(30, -94, 34, -60, 3.4, -0.22),
  slit(-62, -78, -48, -46, 3.6, 0.3),
  slit(-46, -86, -26, -80, 3, 0.2),
  slit(-18, -84, 4, -80, 3, 0.2),
  slit(-28, -58, -4, -52, 3, 0.2),
  slit(2, -62, 20, -58, 2.8, 0.2),
  // the nose and the mouth
  slit(100, -72, 104, -76, 1.8, 0),
  slit(90, -66, 100, -65, 2, -0.2),
].join('');
/** On its collar. */
const BELL = 'M50 -62C48 -53 45 -48 41 -43C50 -38 62 -39 70 -45C65 -49 62 -54 62 -61C60 -66 52 -67 50 -62Z';
const COLLAR = slit(34, -104, 60, -60, 4.4, 0.02);

export function Goat({ bell, ...place }: Place & { bell?: boolean }) {
  return (
    <g transform={at(place)}>
      <path fill="var(--paper)" d={FAR} />
      <path fill="var(--shade)" d={HORN} />
      <path fill="var(--ground)" d={HORN_CUTS} />
      <path fill="var(--paper)" stroke="var(--ground)" stroke-width="5" paint-order="stroke" d={BODY} />
      <path fill="var(--paper)" d={TAIL + BEARD} />
      <path fill="var(--ground)" d={CUTS} />
      <path fill="var(--paper)" stroke="var(--ground)" stroke-width="4.4" paint-order="stroke" d={EAR} />
      <circle cx={EYE.x} cy={EYE.y} r={EYE.r} fill="var(--shade)" />
      {bell && (
        <>
          <path fill="var(--shade)" d={COLLAR} />
          <path fill="var(--coral)" d={BELL} />
        </>
      )}
    </g>
  );
}

/** The bridge: a row of planks from `x0` to `x1`, on two ropes that hang a little. */
const PLANK = 15;
const sag = (x: number, mid: number, half: number, low: number) => low - 7 * ((x - mid) / half) ** 2;
function planks(x0: number, x1: number, low: number): string {
  const mid = (x0 + x1) / 2;
  const half = (x1 - x0) / 2;
  let d = '';
  for (let x = x0; x < x1; x += PLANK) {
    const y = sag(x + PLANK / 2, mid, half, low);
    // Sawn by hand: no two of one height.
    const h = 9 + (Math.abs(Math.round(x) * 7) % 3);
    d += `M${x + 1} ${y.toFixed(1)}h${PLANK - 3}l${(Math.abs(Math.round(x)) % 2) - 0.5} ${h}h${3 - PLANK}Z`;
  }
  return d;
}
const WAVES = [slit(-10, 34, 40, 34, 2.6, 0.1), slit(66, 44, 118, 44, 2.8, -0.1), slit(150, 32, 210, 32, 2.8, 0.1), slit(236, 46, 290, 46, 2.6, -0.1), slit(320, 34, 372, 34, 2.6, 0.1)].join('');

export function GoatsArt() {
  return (
    <svg viewBox="0 0 390 300" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <path fill="var(--shade)" d={planks(-880, 1280, 236)} />
      <g transform="translate(0 246)">
        <path fill="var(--shade)" d={WAVES} />
      </g>
      <Goat x={83} y={234} s={1} bell />
      <Goat x={307} y={234} s={1} flip />
    </svg>
  );
}

export function GoatsTile() {
  return (
    <svg viewBox="0 0 230 160" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
      <path fill="var(--shade)" d={planks(-890, 700, 139)} />
      <Goat x={57} y={138} s={0.52} bell />
      <Goat x={173} y={138} s={0.52} flip />
    </svg>
  );
}

/** A goat cut out of the back of a card. */
export const GoatCut = () => (
  <svg class="jo-cut" viewBox="-104 -156 220 158" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
    <path fill="var(--ground)" d={FAR + TAIL + HORN} />
    <path fill="var(--card-back)" d={HORN_CUTS} />
    <path fill="var(--ground)" stroke="var(--card-back)" stroke-width="5" paint-order="stroke" d={BODY} />
    <path fill="var(--ground)" d={BEARD} />
    <path fill="var(--card-back)" d={CUTS} />
    <path fill="var(--ground)" stroke="var(--card-back)" stroke-width="4.4" paint-order="stroke" d={EAR} />
    <circle cx={EYE.x} cy={EYE.y} r={EYE.r} fill="var(--card-back)" />
  </svg>
);

/** What became of a word: a plank that lies, one that is gone, one still to come, the one people stand on. */
export type Plank = 'won' | 'lost' | 'left' | 'now';
const ROAD = 390;

/** The bridge of a game: a plank for every word between two posts, and a rail over them. */
export function Bridge({ planks: list, label }: { planks: readonly Plank[]; label: string }) {
  const w = (ROAD - 12) / list.length;
  const low = (x: number) => 23 + 9 * (1 - ((x - ROAD / 2) / (ROAD / 2)) ** 2);
  const hung = (dy: number) => `M4 ${low(4) + dy}Q${ROAD / 2} ${low(ROAD / 2) + 9 + dy} ${ROAD - 4} ${low(4) + dy}`;
  const ties = Array.from({ length: list.length - 1 }, (_, i) => 6 + (i + 1) * w)
    .map((x) => `M${x.toFixed(1)} ${low(x).toFixed(1)}v-20`)
    .join('');
  return (
    <svg class="jo-bridge" viewBox={`0 0 ${ROAD} 46`} role="img" aria-label={label}>
      <path fill="none" stroke="var(--edge)" stroke-width="2" d={hung(-20) + ties} />
      <path fill="none" stroke="var(--edge)" stroke-width="3" d={hung(1)} />
      <path fill="none" stroke="var(--edge)" stroke-width="5" d={`M4 0V46M${ROAD - 4} 0V46`} />
      {list.map((k, i) => {
        if (k === 'lost') return null;
        const x = 6 + i * w;
        return <path key={i} class={`jo-plank jo-plank--${k}`} d={`M${(x + 1).toFixed(1)} ${(low(x + w / 2) - 5 + ((i * 7) % 3) - 1).toFixed(1)}h${(w - 2).toFixed(1)}l${((i * 5) % 3) - 1} 11h${(2 - w).toFixed(1)}Z`} />;
      })}
    </svg>
  );
}
