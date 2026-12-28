/**
 * «Робити з мухи слона»: the drawings of «Зіпсований телефон». An elephant that was a fly a moment ago:
 * the wings are still there, and so is the eye. It looks left and stands on (x, y), about 330 × 340 units.
 */
import { at, slit, type Place } from '../../core/ui/papercut';
import type { Kind } from './logic/chain';

const BODY =
  'M-96 -176C-86 -204 -54 -216 -24 -202C-10 -196 4 -201 26 -206C80 -216 124 -190 134 -142C139 -112 134 -88 130 -64C127 -44 127 -26 129 -10Q129 0 119 0L81 0Q72 0 72 -9C73 -28 69 -44 60 -58C40 -50 14 -50 -8 -57C-11 -40 -11 -24 -9 -9Q-9 0 -18 0L-56 0Q-65 0 -65 -9C-65 -32 -67 -54 -74 -76C-80 -84 -88 -88 -95 -90C-101 -78 -105 -64 -109 -50C-114 -30 -126 -20 -141 -21C-158 -22 -168 -36 -165 -51C-163 -61 -152 -65 -147 -57C-144 -51 -148 -47 -143 -43C-136 -39 -131 -47 -129 -59C-125 -84 -126 -100 -122 -120C-119 -142 -107 -158 -96 -176Z';
/** The two legs behind. */
const FAR = 'M-4 -66C-3 -42 -2 -24 -3 -9Q-3 0 5 0H27Q35 0 34 -9C33 -28 35 -44 40 -66ZM48 -70C51 -46 49 -26 48 -9Q48 0 56 0H100V-70Z';
const EAR = 'M-42 -184C-14 -196 22 -180 28 -150C32 -122 18 -104 6 -88C-2 -74 -15 -67 -25 -76C-34 -85 -36 -97 -45 -109C-58 -126 -64 -170 -42 -184Z';
const TAIL = 'M130 -150C148 -142 156 -122 156 -100C160 -92 162 -84 158 -76C150 -80 147 -90 149 -99C148 -116 142 -132 128 -138Z';
/** Shut, with a corner that is pleased with itself. */
const MOUTH = slit(-104, -92, -82, -108, 3.8, 0.24);
/** Round and much too small for what they have to carry. */
const WINGS = 'M34 -201C30 -240 56 -296 98 -322C126 -338 152 -326 150 -297C147 -258 96 -218 46 -199ZM20 -203C-6 -232 -20 -282 -2 -318C12 -342 38 -338 46 -312C54 -278 46 -232 30 -202Z';
const VEINS = [
  slit(132, -306, 48, -212, 4.6, 0.05),
  slit(140, -276, 76, -238, 3.8, -0.06),
  slit(98, -300, 66, -248, 3.8, 0.1),
  slit(24, -322, 26, -214, 4.6, -0.05),
  slit(2, -296, 20, -252, 3.8, -0.1),
  slit(41, -292, 31, -250, 3.8, 0.06),
].join('');
const CUTS = [
  // the creases of the trunk
  slit(-126, -96, -106, -92, 3.4, 0.14),
  slit(-125, -78, -106, -74, 3.4, 0.14),
  slit(-125, -60, -109, -56, 3.2, 0.14),
  // the toes
  slit(-54, -2, -50, -13, 3.6, 0.3),
  slit(-40, -2, -37, -13, 3.6, 0.3),
  slit(84, -2, 88, -13, 3.6, 0.3),
  slit(98, -2, 101, -13, 3.6, 0.3),
].join('');

export function Elephant(place: Place) {
  return (
    <g transform={at(place)}>
      <path fill="var(--paper)" d={FAR + TAIL} />
      <path fill="var(--paper)" d={WINGS} />
      <path fill="var(--ground)" d={VEINS} />
      {/* A gap round the body: the legs behind it and the wings are pieces of their own. */}
      <path fill="var(--paper)" stroke="var(--ground)" stroke-width="9" stroke-linejoin="round" paint-order="stroke" d={BODY} />
      <path fill="none" stroke="var(--ground)" stroke-width="5.4" stroke-linejoin="round" d={EAR} />
      <path fill="var(--ground)" d={CUTS + MOUTH} />
      {/* What is left of the fly. */}
      <circle cx="-86" cy="-150" r="13.5" fill="var(--coral)" />
      <path fill="var(--paper)" d={slit(-93, -155, -82, -160, 3.2, 0.3)} />
    </g>
  );
}

export function ElephantArt() {
  return (
    <svg viewBox="0 0 390 330" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <Elephant x={196} y={311} s={0.92} />
      <path d="M-900 330V318C-300 300 120 311 390 306S1100 300 1300 312V330Z" fill="var(--shade)" />
    </svg>
  );
}

export function ElephantTile() {
  return (
    <svg viewBox="0 0 230 160" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
      <Elephant x={150} y={151} s={0.43} />
      <path d="M-2400 160V151C-1200 146 -300 152 400 145V160Z" fill="var(--shade)" />
    </svg>
  );
}

/** The elephant cut out of the back of a card. */
export const ElephantCut = () => (
  <svg class="tel-cut" viewBox="-170 -340 344 342" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
    <path fill="var(--ground)" d={FAR + TAIL} />
    <path fill="var(--ground)" d={WINGS} />
    <path fill="var(--card-back)" d={VEINS} />
    <path fill="var(--ground)" stroke="var(--card-back)" stroke-width="9" stroke-linejoin="round" paint-order="stroke" d={BODY} />
    <path fill="none" stroke="var(--card-back)" stroke-width="5.4" stroke-linejoin="round" d={EAR} />
    <path fill="var(--card-back)" d={CUTS + MOUTH} />
    <circle cx="-86" cy="-150" r="9" fill="var(--card-back)" />
  </svg>
);

/* ─────────────────────────── The chain ─────────────────────────── */

const SLOT = 52;
/** A slip cut by hand; `w` × `h` round the origin. */
const slipPath = (w: number, h: number, k: number): string => {
  const a = k % 2 ? 1.6 : -1.2;
  return `M${-w / 2 + a} ${-h / 2}L${w / 2} ${-h / 2 - a}L${w / 2 - a} ${h / 2}L${-w / 2} ${h / 2 + a}Z`;
};
const SQUIGGLE = 'M-11 7C-9 -9 -2 -10 -2 -1S6 9 11 -8';

/**
 * The chain so far, a slip for every turn: drawings and words that are there, the one that is being
 * made, the ones to come. Nothing of what is on them.
 */
export function ChainRow({ n, step, kindAt, label, open }: { n: number; step: number; kindAt: (k: number) => Kind | undefined; label: string; /** What is not there may still come: nobody was skipped. */ open?: boolean }) {
  return (
    <svg class="tel-chain" viewBox={`0 0 ${Math.max(n, 6) * SLOT} 60`} role="img" aria-label={label}>
      <g transform={`translate(${((Math.max(n, 6) - n) * SLOT) / 2} 32)`}>
        {Array.from({ length: n }, (_, k) => {
          const kind = k < step ? kindAt(k) : undefined;
          return (
            <g key={k} transform={`translate(${SLOT * (k + 0.5)} ${k === step ? -4 : 0})`}>
              {k === step ? (
                <path d={slipPath(44, 44, k)} fill="var(--ink-2)" />
              ) : k > step || (open && !kind) ? (
                <path d={slipPath(36, 36, k)} fill="var(--tone)" />
              ) : kind === 'draw' ? (
                <>
                  <path d={slipPath(36, 36, k)} fill="var(--paper)" />
                  <path d={SQUIGGLE} fill="none" stroke="var(--shade)" stroke-width="3.4" stroke-linecap="round" />
                </>
              ) : kind === 'say' ? (
                <>
                  <path d={slipPath(38, 24, k)} fill="var(--paper)" />
                  <path d="M-12 -3H11M-12 4H5" stroke="var(--shade)" stroke-width="3" stroke-linecap="round" />
                </>
              ) : (
                // Somebody was skipped.
                <path d="M-8 0H8" stroke="var(--edge)" stroke-width="4" stroke-linecap="round" />
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}
