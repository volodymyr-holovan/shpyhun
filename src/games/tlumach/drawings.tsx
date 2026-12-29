/**
 * «Папуга з прищіпкою»: the drawings of Alias. A cockatoo that knows the word and must not say it. It
 * looks left, claws on (x, y), about 170 × 240 units with the crest and the tail. What makes it a parrot
 * and not a cockerel: one crest laid back in the colour of the head, a heavy hooked beak, a thick neck.
 */
import { at, slit, type Place } from '../../core/ui/papercut';

const BODY =
  'M-15 -139C-8 -160 14 -170 36 -166C56 -162 66 -146 66 -128C76 -112 86 -86 89 -58C91 -36 98 -12 108 22L118 58L99 52L92 64L78 50L66 58C58 36 50 18 40 2C14 8 -18 0 -31 -26C-41 -48 -36 -74 -20 -92Z';
/** Two long feathers from the forehead, laid back past the nape and curling up at the ends. */
const CREST = 'M2 -152C18 -176 44 -184 72 -180C90 -177 104 -184 112 -198C116 -174 102 -158 84 -154C96 -152 108 -154 118 -162C112 -138 92 -128 66 -127Z';
const CREST_CUT = slit(28, -160, 92, -158, 4.4, 0.13);
/** The upper half comes down over the lower one and ends in a hook. */
const BEAK = 'M-10 -145C-43 -154 -74 -134 -77 -101C-79 -81 -71 -63 -59 -51C-60 -70 -54 -85 -42 -92C-31 -98 -21 -100 -9 -102C-13 -115 -14 -131 -10 -145Z';
const JAW = 'M-10 -104C-22 -102 -34 -98 -45 -92C-47 -79 -38 -70 -27 -72C-16 -74 -9 -87 -10 -104Z';
/** The mouth, shut, with a corner that knows something. */
const MOUTH = slit(-50, -88, 0, -107, 4.2, 0.09);
/** The bare skin round the eye ends in this crescent. */
const PATCH = slit(20, -140, 6, -98, 4, -0.42);
const CUTS = [
  // the wing: its front edge and three long feathers
  slit(26, -88, 52, 0, 6, 0.2),
  slit(44, -82, 72, 18, 5, 0.1),
  slit(62, -70, 88, 30, 4.4, 0.05),
].join('');
/** Two feet of three toes each, over the perch. */
const TOES = [0.5, 7.3, 14.1, 22.5, 29.3, 36.1].map((x) => `M${x + 2.9} -8V11.5C${x + 2.9} 17.5 ${x - 2.9} 17.5 ${x - 2.9} 11.5V-8Z`).join('');

/**
 * A wooden clothes-peg from the side, jaws at the right, handles at the left. One prong: straight outside;
 * inside a flat jaw with a notch, the seat of the spring, and the bevel that lets the handles stand apart.
 */
const PRONG = 'M15 -1.4L13 -8Q10 -12 4 -12.6L-62 -21.5Q-68 -22 -68 -17L-67 -12.5L-37 -3.4Q-34 -10 -26 -10Q-18 -10 -16 -1.4L-5 -1.4Q-4 -4.2 -1 -4.2Q2 -4.2 3 -1.4Z';
/** The spring: three turns of wire, and an end over each prong. */
const TURNS = 'M-33.5 -8L-30.5 8M-27.5 -8.5L-24.5 8.5M-21.5 -8L-18.5 8';
const LEG = 'M-20 -8L-7 -14.4';

/** `free`: the game is over and it may talk. */
export function Parrot({ free, ...place }: Place & { free?: boolean }) {
  return (
    <g transform={at(place)}>
      <path fill="var(--paper)" d={BODY + CREST + TOES} />
      <path fill="var(--coral)" d={BEAK + JAW} />
      <path fill="var(--ground)" d={CREST_CUT + PATCH + MOUTH + CUTS} />
      <circle cx="6" cy="-126" r="5.6" fill="var(--shade)" />
      {/* Its jaws are shut over the line of the mouth. */}
      {!free && (
        <g transform="translate(-54 -98) rotate(-15) scale(0.86)">
          <Peg hole="var(--ground)" />
        </g>
      )}
    </g>
  );
}

/**
 * The peg by itself, its jaws at the origin; cut round with a line of the ground, whatever it is on.
 * `hole` is what shows between the jaws.
 */
function Peg({ hole }: { hole: string }) {
  const prong = (
    <>
      <path fill="var(--paper)" d={PRONG} />
      <path fill="none" stroke="var(--shade)" stroke-width="3.4" stroke-linecap="round" d={LEG} />
    </>
  );
  const mirror = 'scale(1 -1)';
  return (
    <>
      <path fill="var(--ground)" stroke="var(--ground)" stroke-width="6" stroke-linejoin="round" d={PRONG} />
      <path fill="var(--ground)" stroke="var(--ground)" stroke-width="6" stroke-linejoin="round" d={PRONG} transform={mirror} />
      <circle cx="-26" cy="0" r="10" fill="var(--ground)" />
      {prong}
      <g transform={mirror}>{prong}</g>
      <circle cx="-1" cy="0" r="4.2" fill={hole} />
      <path fill="none" stroke="var(--shade)" stroke-width="4.4" stroke-linecap="round" d={TURNS} />
    </>
  );
}

export function PerchArt() {
  return (
    <svg viewBox="0 0 390 330" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <path d="M-900 244C-300 270 160 262 1300 238" stroke="var(--shade)" stroke-width="13" fill="none" />
      <Parrot x={194} y={248} s={1.2} />
    </svg>
  );
}

export function PerchTile() {
  return (
    <svg viewBox="0 0 230 160" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
      <path d="M-2400 150C-900 122 -200 128 60 126C160 125 240 122 500 118" stroke="var(--shade)" stroke-width="7.4" fill="none" />
      <Parrot x={142} y={117} s={0.54} />
    </svg>
  );
}

/** The end: the peg is off the beak and clipped to the line, where pegs live. */
export function FreeArt() {
  return (
    <svg viewBox="0 0 390 300" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
      {/* On a wide low screen the picture is small, and the line still has to reach both edges. */}
      <path d="M-6000 60L-900 232C-300 258 160 250 1300 226L6000 90" stroke="var(--shade)" stroke-width="13" fill="none" />
      <g transform="translate(96 247) rotate(84) scale(1.1)">
        <Peg hole="var(--shade)" />
      </g>
      <Parrot x={244} y={236} s={1.14} free />
    </svg>
  );
}

/** The head of the race: the bird runs along the longest bar, towards the goal at the right. */
export function Runner() {
  return (
    <svg viewBox="-122 -202 240 206" class="race__bird" aria-hidden="true">
      <Parrot x={0} y={0} flip />
    </svg>
  );
}
