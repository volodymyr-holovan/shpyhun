/**
 * «Підсадна качка»: the drawings of «Balderdash». Wooden decoys float on a pond, all alike, and among them
 * is one that lives: it has just dipped its head, and only around it the water moves. A decoy looks right,
 * floats at y = 0 and is about 190 × 116 units; the living one is upside down at the same place.
 */
import { at, slit, type Place } from '../../core/ui/papercut';

const BODY =
  'M-92 -58C-80 -50 -64 -51 -48 -54C-26 -58 -2 -58 14 -62C24 -65 28 -72 27 -82C24 -101 37 -115 54 -115C70 -115 80 -104 79 -91C78 -81 71 -75 66 -69' +
  'C62 -62 72 -50 74 -34C76 -17 68 -5 54 3L-46 3C-70 0 -84 -22 -92 -58Z';
const BEAK = 'M75 -101C85 -101 96 -96 106 -91C110 -87 106 -82 99 -82C89 -80 80 -81 73 -85C76 -90 77 -96 75 -101Z';
/** Straight cuts of a knife: a wing of three rows, a collar, the tail. */
const CUTS = [
  slit(24, -44, -56, -34, 4.4, -0.14),
  slit(14, -32, -46, -23, 3.6, -0.12),
  slit(2, -21, -34, -14, 3, -0.1),
  slit(30, -71, 66, -66, 4.6, 0.16),
  slit(-80, -46, -62, -42, 2.6, 0.06),
].join('');
const EYE = { x: 60, y: -98, r: 3.8 };
/** What a thing that floats does to the water: two short lines at the foot of it. */
const STILL = slit(-58, 9, 62, 9, 3.4, 0.01) + slit(-24, 19, 34, 19, 2.8, 0);

export function Decoy(place: Place) {
  return (
    <g transform={at(place)}>
      <path fill="var(--shade)" d={BEAK + STILL} />
      <path fill="var(--paper)" d={BODY} />
      <path fill="var(--ground)" d={CUTS} />
      <circle cx={EYE.x} cy={EYE.y} r={EYE.r} fill="var(--shade)" />
    </g>
  );
}

/** The living one is the same duck tipped over: the head and the neck are under the water, the feet kick in the air. */
const TIPPED = 'translate(-28 9) rotate(73)';
/** A webbed foot, the ankle at 0,0 and the toes up. */
const FOOT = 'M-3.4 1C-8 -13 -15 -21 -25 -27C-18 -31 -12 -31 -7 -29C-7 -37 -4 -43 1 -48C6 -43 8 -37 8 -29C14 -31 20 -30 27 -26C17 -20 8 -12 3.4 1Z';
const LEGS = 'M-22 -60L-53 -90M-20 -34L-64 -47';
/** Half of a ring: from one side of it to the other, below. */
const ring = (rx: number, ry: number) => `M${-rx} 2A${rx} ${ry} 0 0 0 ${rx} 2`;

export function Dabbler({ rings = 3, ...place }: Place & { rings?: number }) {
  return (
    <g transform={at(place)}>
      <g fill="none" stroke="var(--paper)" stroke-linecap="round">
        {[...Array(rings).keys()].map((i) => (
          <path key={i} stroke-width={5 - i} d={ring(66 + i * 32, 13 + i * 9)} />
        ))}
      </g>
      <path fill="none" stroke="var(--coral)" stroke-width="6.4" d={LEGS} />
      <path fill="var(--coral)" transform="translate(-52 -89) rotate(-30)" d={FOOT} />
      <path fill="var(--coral)" transform="translate(-63 -46.6) rotate(-68)" d={FOOT} />
      <clipPath id="ba-water">
        <path d="M-200 -200H200V3H-200Z" />
      </clipPath>
      <g clip-path="url(#ba-water)">
        <g transform={TIPPED}>
          <path fill="var(--paper)" stroke="var(--ground)" stroke-width="5" paint-order="stroke" d={BODY} />
          <path fill="var(--ground)" d={CUTS} />
        </g>
      </g>
    </g>
  );
}

/** Reeds at the edge of the pond. */
const REEDS = [slit(0, 0, -14, -150, 5, 0.05), slit(16, 4, 26, -118, 5, -0.06), slit(-18, 6, -44, -96, 5, 0.1), slit(30, 8, 56, -78, 4.4, -0.12)].join('') + 'M-19 -152C-20 -170 -18 -186 -14 -192C-9 -186 -8 -170 -10 -151ZM21 -120C20 -136 23 -150 27 -156C32 -150 33 -136 31 -119Z';

export function DucksArt() {
  return (
    <svg viewBox="0 0 390 300" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <path fill="var(--shade)" transform="translate(356 108) scale(0.5)" d={REEDS} />
      <Decoy x={86} y={122} s={0.62} />
      <Decoy x={232} y={136} s={0.62} />
      <Decoy x={92} y={250} s={0.86} />
      <Dabbler x={274} y={250} s={0.86} flip />
    </svg>
  );
}

export function DucksTile() {
  return (
    <svg viewBox="0 0 230 160" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
      <Decoy x={68} y={140} s={0.55} />
      <Dabbler x={160} y={140} s={0.55} rings={2} flip />
    </svg>
  );
}

/** Over a meaning that is opened: another decoy, or the one that lives. */
export const OneDuck = ({ alive }: { alive?: boolean }) => (
  <svg class="ba-one" viewBox="0 0 230 132" preserveAspectRatio="xMinYMax meet" aria-hidden="true">
    {alive ? <Dabbler x={100} y={104} s={0.78} flip rings={2} /> : <Decoy x={84} y={108} s={0.86} />}
  </svg>
);

/** A decoy cut out of the back of a card. */
export const DuckCut = () => (
  <svg class="ba-cut" viewBox="-96 -120 208 128" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
    <path fill="var(--ground)" d={BODY + BEAK} />
    <path fill="var(--card-back)" d={CUTS} />
    <circle cx={EYE.x} cy={EYE.y} r={EYE.r} fill="var(--card-back)" />
  </svg>
);

const SMALL = 'M-92 -58C-80 -50 -64 -51 -48 -54C-26 -58 -2 -58 14 -62C24 -65 28 -72 27 -82C24 -101 37 -115 54 -115C70 -115 80 -104 79 -95L106 -91C110 -87 106 -82 99 -82L73 -80C62 -66 72 -50 74 -34C76 -17 68 -5 54 3L-46 3C-70 0 -84 -22 -92 -58Z';
/** The meanings so far: a duck on the water for each that is written, a gap in the row for the rest. */
export function Raft({ n, given, label }: { n: number; given: number; label: string }) {
  return (
    <svg class="ba-raft" viewBox={`0 0 ${n * 46 + 4} 34`} preserveAspectRatio="xMinYMid meet" role="img" aria-label={label}>
      {Array.from({ length: n }, (_, i) => (
        <path key={i} class={i < given ? 'ba-duck is-in' : 'ba-duck'} transform={`translate(${23 + i * 46} 29) scale(0.21)`} d={SMALL} />
      ))}
    </svg>
  );
}
