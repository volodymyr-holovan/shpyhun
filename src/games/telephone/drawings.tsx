/**
 * «Робити з мухи слона»: the drawings of «Зіпсований телефон». An elephant that was a fly a moment ago:
 * the wings are still there. It draws with its trunk, looks left and stands on (x, y), about 350 × 340 units.
 */
import { at, slit, type Place } from '../../core/ui/papercut';

const BODY =
  'M-96 -176C-86 -204 -54 -216 -24 -202C-10 -196 4 -201 26 -206C80 -216 124 -190 134 -142C139 -112 134 -88 130 -64C127 -44 127 -26 129 -10Q129 0 119 0L81 0Q72 0 72 -9C73 -28 69 -44 60 -58C40 -50 14 -50 -8 -57C-11 -40 -11 -24 -9 -9Q-9 0 -18 0L-56 0Q-65 0 -65 -9C-65 -32 -67 -54 -74 -76C-80 -84 -88 -88 -95 -90C-101 -78 -105 -64 -109 -50C-114 -30 -126 -20 -141 -21C-158 -22 -168 -36 -165 -51C-163 -61 -152 -65 -147 -57C-144 -51 -148 -47 -143 -43C-136 -39 -131 -47 -129 -59C-125 -84 -126 -100 -122 -120C-119 -142 -107 -158 -96 -176Z';
/** The two legs behind. */
const FAR = 'M-4 -66C-3 -42 -2 -24 -3 -9Q-3 0 5 0H27Q35 0 34 -9C33 -28 35 -44 40 -66ZM48 -70C51 -46 49 -26 48 -9Q48 0 56 0H100V-70Z';
const EAR = 'M-42 -184C-14 -196 22 -180 28 -150C32 -122 18 -104 6 -88C-2 -74 -15 -67 -25 -76C-34 -85 -36 -97 -45 -109C-58 -126 -64 -170 -42 -184Z';
const TAIL = 'M130 -150C148 -142 156 -122 156 -100C160 -92 162 -84 158 -76C150 -80 147 -90 149 -99C148 -116 142 -132 128 -138Z';
/** Shut, with a corner that is pleased with itself. */
const MOUTH = slit(-101, -93, -76, -110, 4, 0.26);
/** A small calm eye under a lid. */
const EYE = { x: -83, y: -146, r: 5.4 };
const LID = slit(-97, -150, -70, -153, 3.4, -0.36);
/** A pencil in the curl of the trunk: the painted wood, the sharpened cone, the lead that touches the ground. */
const PENCIL = 'M-198.4 -22.3L-125.3 -81.5L-115.3 -69.1L-188.4 -9.9L-191 -17.6Z';
const CONE = 'M-198.4 -22.3L-191 -17.6L-188.4 -9.9L-203.1 -4.4L-206.9 -9Z';
const LEAD = 'M-206.9 -9L-203.1 -4.4L-212 -1Z';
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
      <path fill="var(--coral)" d={PENCIL} />
      <path fill="var(--paper)" d={CONE} />
      <path fill="var(--shade)" d={LEAD} />
      {/* A gap round the body: the legs behind it and the wings are pieces of their own. */}
      <path fill="var(--paper)" stroke="var(--ground)" stroke-width="9" stroke-linejoin="round" paint-order="stroke" d={BODY} />
      <path fill="none" stroke="var(--ground)" stroke-width="5.4" stroke-linejoin="round" d={EAR} />
      <path fill="var(--ground)" d={CUTS + MOUTH + LID} />
      <circle cx={EYE.x} cy={EYE.y} r={EYE.r} fill="var(--shade)" />
    </g>
  );
}

export function ElephantArt() {
  return (
    <svg viewBox="0 0 390 330" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <Elephant x={204} y={311} s={0.9} />
      <path d="M-900 330V318C-300 300 120 311 390 306S1100 300 1300 312V330Z" fill="var(--shade)" />
    </svg>
  );
}

export function ElephantTile() {
  return (
    <svg viewBox="0 0 230 160" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
      <Elephant x={150} y={149} s={0.42} />
      <path d="M-2400 400V151C-1200 146 -300 152 300 146C700 142 1100 148 1500 145V400Z" fill="var(--shade)" />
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
    <circle cx={EYE.x} cy={EYE.y} r="6.4" fill="var(--card-back)" />
  </svg>
);
