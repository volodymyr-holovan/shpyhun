/**
 * «За двома зайцями»: the drawings of «Codenames». Two hares run apart over the snow, and a fox behind a
 * drift cannot choose. Both ears of the blue hare are up, one of the red one's hangs, so the teams are told apart
 * without their colours. A hare runs to the right, its feet reach y = 0, and it is about 230 × 130 units.
 */
import { at, slit, type Place } from '../../core/ui/papercut';
import type { Owner, Side } from './logic/game';

const BODY =
  'M-94 -56C-94 -80 -74 -98 -46 -98C-20 -98 0 -84 22 -82C36 -81 44 -88 52 -97C60 -107 74 -113 88 -111C102 -109 113 -101 118 -91C122 -83 119 -76 111 -73C101 -69 92 -66 86 -60' +
  'C82 -54 78 -50 72 -46C84 -38 100 -30 118 -26C124 -24 125 -17 118 -16C98 -16 74 -24 54 -36C34 -31 10 -31 -10 -36C-20 -30 -34 -24 -50 -18C-66 -12 -84 -6 -104 0C-111 2 -114 -5 -108 -9' +
  'C-92 -18 -78 -25 -68 -34C-84 -36 -94 -44 -94 -56Z';
/** The legs behind: reaching out in front, stretched back. */
const FAR = 'M58 -52C76 -46 96 -44 116 -46C123 -46 124 -38 118 -37C96 -32 72 -34 50 -42ZM-62 -40C-78 -30 -96 -26 -114 -24C-121 -23 -121 -15 -114 -14C-92 -14 -66 -20 -46 -32Z';
const TAIL = 'M-84 -72C-88 -90 -104 -98 -112 -90C-119 -82 -110 -66 -92 -60Z';
/** The blue one's ears both lie back in the wind; one of the red one's hangs. */
const EARS = {
  up: { back: 'M72 -100C54 -114 30 -128 4 -130C-3 -130 -4 -123 2 -121C24 -114 46 -103 60 -90C66 -92 70 -96 72 -100Z', front: 'M84 -104C70 -124 48 -142 22 -151C15 -153 12 -146 18 -142C38 -129 54 -112 64 -95C72 -96 80 -99 84 -104Z' },
  one: { back: 'M72 -100C54 -114 30 -128 4 -130C-3 -130 -4 -123 2 -121C24 -114 46 -103 60 -90C66 -92 70 -96 72 -100Z', front: 'M88 -108C76 -118 62 -114 55 -102C47 -88 35 -78 34 -62C34 -49 50 -46 58 -57C66 -68 70 -82 80 -94C84 -98 87 -103 88 -108Z' },
};
const CUTS = [
  slit(-80, -70, -46, -38, 4.4, 0.42), // the thigh
  slit(-62, -89, -36, -87, 3, 0.1),
  slit(-26, -84, 0, -76, 3.2, 0.15),
  slit(-14, -58, 12, -53, 3, 0.18),
  slit(27, -74, 42, -46, 3.8, -0.3), // the shoulder
  slit(108, -88, 113, -83, 2.4, 0.2), // the nose
].join('');

const INK = ['var(--blue)', 'var(--red)'] as const;

export function Hare({ side, ...place }: Place & { side: Side }) {
  const ears = side === 0 ? EARS.up : EARS.one;
  const ink = INK[side];
  return (
    <g transform={at(place)}>
      <path fill={ink} d={FAR + TAIL + ears.back} />
      <path fill={ink} stroke="var(--paper)" stroke-width="5" paint-order="stroke" d={BODY} />
      <path fill="var(--paper)" d={CUTS} />
      <path fill={ink} stroke="var(--paper)" stroke-width="4" paint-order="stroke" d={ears.front} />
      <circle cx="94" cy="-93" r="4.4" fill="var(--paper)" />
    </g>
  );
}

/** From the front, its chin on (x, y), about 100 wide; the drift hides what is below. */
const FOX = 'M0 6C-8 6 -15 -2 -22 -14C-30 -20 -42 -26 -50 -36C-44 -40 -42 -46 -43 -56C-45 -70 -45 -86 -40 -98C-30 -92 -20 -82 -14 -72C-5 -75 5 -75 14 -72C20 -82 30 -92 40 -98C45 -86 45 -70 43 -56C42 -46 44 -40 50 -36C42 -26 30 -20 22 -14C15 -2 8 6 0 6Z';
const CHEEKS = 'M-47 -35C-38 -40 -26 -38 -18 -28C-12 -20 -8 -12 -4 -4C-12 -2 -18 -10 -22 -15C-30 -20 -40 -26 -47 -35ZM47 -35C38 -40 26 -38 18 -28C12 -20 8 -12 4 -4C12 -2 18 -10 22 -15C30 -20 40 -26 47 -35Z';
const FOX_CUTS = slit(-37, -88, -30, -66, 5, 0.1) + slit(37, -88, 30, -66, 5, -0.1);
export function Fox(place: Place) {
  return (
    <g transform={at(place)}>
      <path fill="var(--shade)" d={FOX} />
      <path fill="var(--paper)" d={CHEEKS} />
      <path fill="var(--ground)" d={FOX_CUTS} />
      <path fill="var(--act-lit)" d={slit(-26, -45, -11, -39, 4.4, 0.12) + slit(26, -45, 11, -39, 4.4, -0.12)} />
      <ellipse cx="0" cy="1" rx="6" ry="4.4" fill="var(--shade)" />
    </g>
  );
}

export function HaresArt() {
  return (
    <svg viewBox="0 0 390 300" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <Fox x={196} y={166} s={1.06} />
      <path fill="var(--paper)" d="M-900 154C-500 106 -200 130 0 144C80 148 130 150 200 150C270 150 316 142 392 138C600 128 900 118 1300 154V900H-900Z" />
      <Hare side={0} x={94} y={262} s={0.72} flip />
      <Hare side={1} x={298} y={276} s={0.72} />
    </svg>
  );
}
export function HaresTile() {
  return (
    <svg viewBox="0 0 230 160" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
      <Fox x={117} y={92} s={0.5} />
      <path fill="var(--paper)" d="M-900 88C-500 60 -200 74 0 81C50 84 80 85 118 85C160 85 190 81 232 78C360 72 500 62 900 88V400H-900Z" />
      <Hare side={0} x={58} y={144} s={0.43} flip />
      <Hare side={1} x={172} y={150} s={0.43} />
    </svg>
  );
}

/* ─────────── The same animals from the front: the numbers of the teams, the corners of the words ─────────── */

const HEAD = 'M20 22C28 22 33 28 33 35C33 42 27 46 20 46C13 46 7 42 7 35C7 28 12 22 20 22Z';
const UP = 'M17 25C10 19 5 8 9 2C14 -3 19 10 20 24ZM23 25C30 19 35 8 31 2C26 -3 21 10 20 24Z';
const HANGS = 'M17 25C10 19 5 8 9 2C14 -3 19 10 20 24ZM20 24C22 14 28 9 35 13C41 17 41 27 37 32C33 34 31 30 31 26C31 22 28 21 25 26Z';
const FACE = slit(14, 33, 14, 38, 2.6) + slit(26, 33, 26, 38, 2.6) + slit(18, 41, 22, 41, 1.8);
const FOX_HEAD = 'M20 44C15 44 12 39 9 36L3 30C5 25 4 18 6 10C11 12 15 16 17 20C19 19 21 19 23 20C25 16 29 12 34 10C36 18 35 25 37 30L31 36C28 39 25 44 20 44Z';

/** A side's hare looking at you, in the ink of the text around it. */
export const HareHead = ({ side, face = true }: { side: Side; face?: boolean }) => (
  <svg class="cn-head" viewBox="0 -2 40 50" aria-hidden="true">
    <path fill="currentColor" d={HEAD + (side === 0 ? UP : HANGS)} />
    {face && <path fill="var(--ground)" d={FACE} />}
  </svg>
);

/** The corner of a word: a hare of either side, the fox; nobody's has none. */
export const Mark = ({ owner }: { owner: Owner }) =>
  owner === 2 ? null : owner === 3 ? (
    <svg class="cn-mark" viewBox="0 6 40 40" aria-hidden="true">
      <path fill="currentColor" d={FOX_HEAD} />
    </svg>
  ) : (
    <svg class="cn-mark" viewBox="0 -2 40 50" aria-hidden="true">
      <path fill="currentColor" d={HEAD + (owner === 0 ? UP : HANGS)} />
    </svg>
  );

/** A captain's cover: their hare, cut out of the back of the card. */
export const HareCut = ({ side }: { side: Side }) => (
  <svg class="cn-cut" viewBox="-116 -154 240 158" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
    <path fill={INK[side]} d={FAR + TAIL + (side === 0 ? EARS.up : EARS.one).back} />
    <path fill={INK[side]} stroke="var(--card-back)" stroke-width="5" paint-order="stroke" d={BODY} />
    <path fill="var(--card-back)" d={CUTS} />
    <path fill={INK[side]} stroke="var(--card-back)" stroke-width="4" paint-order="stroke" d={(side === 0 ? EARS.up : EARS.one).front} />
    <circle cx="94" cy="-93" r="4.4" fill="var(--card-back)" />
  </svg>
);
