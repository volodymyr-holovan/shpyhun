/**
 * «Як курка лапою»: the drawings of «Зайвий художник». A white hen on one leg; the other foot scratches
 * a line, as clumsy as anybody's finger on a phone. She looks left and stands on (x, y), about 270 × 240
 * units with the outstretched foot.
 */
import { at, slit, type Place } from '../../core/ui/papercut';
import { MIN_PLAYERS } from './logic/engine';
import { PENCILS } from './logic/pencils';

const BODY =
  'M-80 -196C-76 -217 -46 -221 -36 -202C-28 -184 -30 -166 -14 -152C6 -136 36 -138 54 -160C62 -180 66 -206 82 -224C90 -232 101 -226 99 -214C108 -223 121 -217 117 -204C127 -210 137 -200 130 -188C139 -189 143 -177 134 -168C124 -150 112 -132 99 -110C92 -78 66 -55 30 -50C-10 -46 -54 -56 -74 -86C-90 -112 -88 -140 -80 -162C-78 -170 -80 -176 -84 -180Z';
/** Feathered thighs: one over the foot she stands on, one reaching forward. */
const THIGHS = 'M2 -64C8 -44 16 -30 25 -25C28 -23 32 -24 34 -27C42 -38 48 -52 50 -68ZM-4 -70C-20 -48 -44 -40 -62 -37C-68 -37 -70 -42 -68 -47C-64 -60 -54 -72 -44 -80Z';
const COMB = 'M-76 -206C-84 -216 -80 -228 -70 -226C-70 -238 -56 -242 -52 -230C-44 -238 -33 -230 -37 -218C-30 -218 -28 -208 -34 -201C-46 -214 -62 -216 -76 -206Z';
const WATTLE = 'M-78 -178C-70 -176 -66 -166 -70 -156C-73 -148 -83 -148 -85 -157C-87 -166 -84 -174 -78 -178Z';
const BEAK = 'M-81 -197C-92 -196 -101 -190 -106 -181C-97 -181 -89 -179 -82 -176Z';
const LEGS = 'M27 -54L30 -7M30 -6L9 0M30 -6L33 1M30 -6L50 -2M-40 -60C-54 -54 -66 -46 -76 -40C-90 -32 -102 -20 -112 -10M-112 -10L-133 -15M-112 -10L-130 -3M-112 -10L-108 0';
const CUTS = [
  // the wing
  slit(-30, -112, 52, -76, 5.4, -0.24),
  slit(-4, -116, 72, -94, 5, -0.2),
  slit(22, -121, 86, -112, 4.4, -0.16),
  // the neck and the breast
  slit(-62, -158, -52, -132, 3.6, 0.16),
  slit(-46, -162, -32, -136, 3.6, 0.16),
  slit(-66, -128, -54, -104, 3.6, 0.16),
  // the tail
  slit(78, -146, 96, -206, 4, -0.1),
  slit(90, -138, 116, -194, 4, -0.06),
  slit(100, -128, 129, -178, 3.6, 0.02),
].join('');
/** Where the line comes out from under her toes. */
const TOE = { x: -131, y: 0 };

function Hen(place: Place) {
  return (
    <g transform={at(place)}>
      <path d={LEGS} fill="none" stroke="var(--shade)" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" />
      {/* Two paths: the outlines run in opposite directions, and as one they would cut a hole where they meet. */}
      <path fill="var(--paper)" d={THIGHS} />
      <path fill="var(--paper)" d={BODY} />
      <path fill="var(--coral)" d={COMB + WATTLE} />
      <path fill="var(--shade)" d={BEAK} />
      <path fill="var(--ground)" d={CUTS} />
      <circle cx="-66" cy="-192" r="4.6" fill="var(--shade)" />
    </g>
  );
}

const Scratch = ({ d, w = 6.4, ...place }: Place & { d: string; w?: number }) => (
  <path transform={at(place)} d={d} fill="none" stroke="var(--shade)" stroke-width={w} stroke-linecap="round" stroke-linejoin="round" />
);

/** A snail in one line, which is one of the subjects: along the ground, up the horns and back into the shell. */
const SNAIL =
  'M0 0C-14 6 -34 3 -52 1C-86 -2 -122 5 -160 3C-178 2 -192 -4 -197 -16C-202 -30 -198 -44 -206 -58C-210 -66 -217 -72 -222 -80C-214 -76 -208 -70 -203 -62C-201 -72 -199 -80 -193 -88C-194 -76 -194 -66 -190 -56C-184 -38 -180 -24 -166 -20C-172 -52 -146 -84 -110 -82C-76 -80 -56 -50 -66 -26C-76 -4 -110 0 -128 -16C-146 -34 -134 -62 -110 -62C-90 -62 -80 -42 -92 -30C-102 -20 -118 -30 -112 -42';

export function HenArt() {
  const hen = { x: 268, y: 262, s: 0.84 };
  return (
    <svg viewBox="0 0 390 290" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <Scratch d={SNAIL} x={hen.x + TOE.x * hen.s} y={hen.y + TOE.y} s={0.64} w={9} />
      <Hen {...hen} />
    </svg>
  );
}

/** A long line that wanders off to the left, under the words of the menu. */
const TRAIL = 'M0 0C-14 8 -26 7 -40 3C-60 -3 -56 -20 -44 -18C-31 -15 -40 7 -64 6C-104 4 -128 -3 -168 1C-232 8 -292 -4 -392 1C-592 11 -792 -7 -1092 -1C-1492 7 -1900 -7 -2400 0';

export function HenTile() {
  const hen = { x: 138, y: 146, s: 0.62 };
  return (
    <svg viewBox="0 0 230 160" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
      <Scratch d={TRAIL} x={hen.x + TOE.x * hen.s} y={hen.y} w={4.6} />
      <Hen {...hen} />
    </svg>
  );
}

/** The hen cut out of the back of a card. */
export const HenCut = () => (
  <svg class="role-card__hen" viewBox="-136 -244 280 246" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
    <path d={LEGS} fill="none" stroke="var(--ground)" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" />
    <path fill="var(--ground)" d={THIGHS} />
    <path fill="var(--ground)" d={BODY} />
    <path fill="var(--ground)" d={COMB + BEAK} />
    <path fill="var(--card-back)" d={CUTS} />
  </svg>
);

/* ─────────────────────────── The pencils ─────────────────────────── */

/** Height of the strip of pencils, in the units of a sheet 1000 wide. */
export const TRAY = 128;

/** One pencil standing on its end, the tip at (0, 0). */
function Pencil({ colour, w }: { colour: string; w: number }) {
  const h = w / 2;
  const cone = w * 1.05;
  const tip = cone * 0.36;
  const lead = h * 0.36;
  return (
    <>
      <path class="pencil__wood" d={`M${-h} ${cone + 9}L${-lead} ${tip}H${lead}L${h} ${cone + 9}Z`} />
      <path fill={colour} d={`M${-lead} ${tip}L0 0L${lead} ${tip}ZM${-h} 200V${cone}Q${-h * 0.66} ${cone + 14} ${-h / 3} ${cone}Q0 ${cone + 14} ${h / 3} ${cone}Q${h * 0.66} ${cone + 14} ${h} ${cone}V200Z`} />
    </>
  );
}

/**
 * The pencils that count the players, in the order given. `up`: the one whose turn it is, or everybody
 * who has seen their card. The strip is a part of a sheet of paper: half of the colours need it.
 */
export function Pencils({ seats, up }: { seats: readonly number[]; up: (seat: number) => boolean }) {
  const slot = 1000 / Math.max(seats.length, MIN_PLAYERS + 2);
  const left = (1000 - slot * seats.length) / 2;
  const w = Math.min(52, slot * 0.6);
  return (
    <svg width="1000" height={TRAY} overflow="hidden">
      {seats.map((seat, k) => (
        <g key={seat} transform={`translate(${left + slot * (k + 0.5)} 6)`}>
          <g class={up(seat) ? 'pencil is-up' : 'pencil'}>
            <Pencil colour={PENCILS[seat]!} w={w} />
          </g>
        </g>
      ))}
    </svg>
  );
}

/** Votes the way they are counted on paper: four strokes and the fifth across them. */
export function Tally({ n }: { n: number }) {
  let d = '';
  for (let i = 0; i < n; i++) {
    const x = Math.floor(i / 5) * 25 + (i % 5) * 5 + 2;
    // No two strokes of a hand are the same.
    const lean = [0.6, -0.4, 0.9, 0.2][i % 4]!;
    d += i % 5 === 4 ? `M${x - 22} 9.5L${x - 2} 2.5` : `M${x + lean} 1.5L${x - lean * 0.6} ${10.5 + (i % 2) * 0.8}`;
  }
  return (
    <svg class="tally" viewBox="0 0 60 12" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
    </svg>
  );
}

/** The same strip alone, over the cards of the deal. */
export const PencilStrip = ({ n, up }: { n: number; up: (seat: number) => boolean }) => (
  <svg class="pencils" viewBox={`0 0 1000 ${TRAY}`} aria-hidden="true">
    <path fill="var(--paper)" d={`M16 0H980Q1000 1 999 20L1000 ${TRAY - 16}Q998 ${TRAY} 984 ${TRAY}H18Q1 ${TRAY - 1} 1 ${TRAY - 20}L0 18Q2 1 16 0Z`} />
    <Pencils seats={Array.from({ length: n }, (_, i) => i)} up={up} />
  </svg>
);
