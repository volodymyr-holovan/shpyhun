/**
 * «Собака бреше — вітер носить»: the drawings of «Брехалище», for in Ukrainian a dog that barks and a man
 * who lies do the same thing. A yard full of barking dogs, and among them one with tied-on ears that keeps
 * quiet: the cat is the truth. Figures stand on y = 0; a hound is about 200 × 168 units, the cat 150 × 156.
 */
import { at, slit, type Place } from '../../core/ui/papercut';

const HOUND =
  'M44 0L20 0C18 -5 22 -9 29 -10C31 -26 30 -42 24 -56C16 -44 8 -34 6 -22C5 -14 8 -8 12 -5C14 -2 13 0 9 0L-40 0C-58 -1 -66 -14 -62 -32C-58 -54 -42 -72 -22 -86C-10 -95 -2 -104 0 -116C2 -132 14 -145 32 -146C44 -147 53 -145 60 -149C72 -155 84 -163 96 -167C103 -168 107 -161 103 -155C94 -146 84 -139 74 -134C71 -131 70 -128 72 -126C81 -125 91 -126 99 -124C103 -121 102 -116 96 -114C86 -110 74 -108 64 -108C56 -105 52 -98 51 -88C52 -70 50 -40 46 -10C48 -7 48 -3 44 0Z';
const HOUND_TAIL = 'M-52 -8C-70 -8 -84 -18 -90 -36C-93 -46 -90 -58 -83 -62C-80 -56 -80 -48 -77 -40C-72 -28 -62 -22 -48 -22Z';
const HOUND_EAR = 'M22 -138C8 -140 -8 -128 -14 -112C-19 -99 -17 -87 -9 -84C0 -84 10 -96 18 -108C24 -117 28 -130 22 -138Z';
/** It lies over the lower jaw. */
const TONGUE = 'M62 -121C70 -117 82 -117 92 -120C95 -116 94 -108 93 -101C91 -92 79 -92 78 -102C78 -106 78 -109 77 -111C70 -112 65 -115 62 -121Z';
const HAUNCH = slit(-34, -10, -20, -46, 3.4, -0.3) + slit(-24, -6, -6, -40, 3, -0.3);

const DACHS =
  'M58 0L40 0C38 -4 41 -8 46 -9L45 -22C26 -20 0 -20 -26 -22L-30 -9C-28 -6 -28 -2 -31 0L-50 0C-52 -4 -49 -8 -44 -9C-46 -16 -52 -20 -56 -28C-60 -42 -50 -54 -34 -56C-10 -58 20 -56 40 -60C50 -64 54 -74 58 -84C62 -98 74 -106 88 -104C98 -106 110 -112 122 -114C129 -114 131 -107 127 -103C118 -97 108 -93 99 -91C96 -89 96 -86 98 -85C106 -84 114 -84 121 -82C125 -79 123 -74 117 -73C107 -71 97 -72 89 -73C82 -66 78 -54 75 -44C71 -32 66 -26 62 -20L61 -9C63 -6 62 -2 58 0Z';
const DACHS_TAIL = 'M-40 -56C-60 -56 -78 -68 -90 -88C-92 -93 -87 -95 -84 -91C-72 -76 -58 -70 -34 -66Z';
const DACHS_EAR = 'M74 -100C62 -100 52 -90 50 -76C49 -66 53 -58 59 -58C66 -60 72 -70 76 -80C79 -88 80 -96 74 -100Z';

const CAT = 'M34 0L-30 0C-50 -2 -58 -18 -54 -38C-50 -60 -38 -76 -26 -88C-30 -100 -30 -114 -24 -124C-18 -132 -8 -136 4 -136C16 -136 26 -132 32 -124C38 -114 38 -100 32 -88C42 -74 48 -52 46 -28C46 -16 44 -4 34 0Z';
const CAT_TAIL = 'M-30 0C-54 2 -80 -4 -86 -22C-89 -34 -82 -44 -74 -42C-69 -40 -70 -34 -72 -29C-74 -20 -58 -13 -36 -14Z';
const CAT_EAR = 'M-25 -121C-31 -134 -32 -146 -29 -156C-18 -152 -9 -144 -3 -134Z';
const MIRROR = 'translate(8 0) scale(-1 1)';
/** A dog's ear on a band, tied over the cat's own. */
const TIED = 'M-20 -128C-36 -132 -50 -120 -52 -100C-53 -88 -48 -80 -42 -82C-33 -88 -26 -104 -18 -114Z';
const BAND = 'M-22 -130C-8 -139 16 -139 30 -130L29 -124C14 -132 -6 -132 -21 -124Z';
/** The same thing taken off and lying beside. */
const TAKEN_OFF = 'M-30 -3C-38 -18 -22 -34 -4 -34C16 -34 32 -18 26 -3C22 4 10 4 8 -4C6 -14 2 -24 -5 -28C-12 -24 -14 -14 -14 -4C-16 4 -26 4 -30 -3Z';
const eye = (x: number) => `M${x - 7} -108Q${x} -116 ${x + 7} -108Q${x} -103 ${x - 7} -108Z`;
const FACE = eye(-8) + eye(16) + 'M0 -99L8 -99L4 -94Z' + slit(-10, -94, -34, -98, 1.6) + slit(-10, -91, -34, -89, 1.6) + slit(18, -94, 42, -98, 1.6) + slit(18, -91, 42, -89, 1.6);
const LEGS = slit(-10, -4, -6, -50, 3, 0.1) + slit(18, -4, 16, -50, 3, -0.1);

/** Paper with an edge of the ground around it, so that figures may stand one before another. */
const Cut = ({ d }: { d: string }) => <path fill="var(--paper)" stroke="var(--ground)" stroke-width="9" paint-order="stroke" d={d} />;

export function Hound(place: Place) {
  return (
    <g transform={at(place)}>
      <Cut d={HOUND_TAIL} />
      <Cut d={HOUND} />
      <path fill="var(--coral)" d={TONGUE} />
      <path fill="var(--shade)" d={HOUND_EAR} />
      <circle cx="46" cy="-134" r="4" fill="var(--shade)" />
      <path fill="var(--ground)" d={HAUNCH} />
    </g>
  );
}
export function Dachshund(place: Place) {
  return (
    <g transform={at(place)}>
      <Cut d={DACHS_TAIL} />
      <Cut d={DACHS} />
      <path fill="var(--shade)" d={DACHS_EAR} />
      <circle cx="92" cy="-95" r="3.6" fill="var(--shade)" />
    </g>
  );
}
/** `own`: found out, with its own ears up and the others beside it. */
export function Cat({ own, ...place }: Place & { own?: boolean }) {
  return (
    <g transform={at(place)}>
      <g stroke="var(--ground)" stroke-width="9" paint-order="stroke" fill="var(--paper)">
        <path d={CAT_TAIL + CAT_EAR} />
        <path d={CAT_EAR} transform={MIRROR} />
        <path d={CAT} />
      </g>
      <path fill="var(--paper)" d={CAT_TAIL + CAT_EAR} />
      <path fill="var(--paper)" d={CAT_EAR} transform={MIRROR} />
      <path fill="var(--shade)" d={own ? FACE : FACE + BAND + TIED} />
      {own ? <path fill="var(--shade)" d={TAKEN_OFF} transform="translate(72 0)" /> : <path fill="var(--shade)" d={TIED} transform={MIRROR} />}
      <path fill="var(--ground)" d={LEGS} />
    </g>
  );
}

export function PackArt() {
  return (
    <svg viewBox="0 0 390 300" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <Hound x={104} y={232} />
      <Cat x={244} y={258} s={0.9} />
      <Dachshund x={308} y={288} s={0.7} flip />
    </svg>
  );
}
export function PackTile() {
  return (
    <svg viewBox="0 0 230 160" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
      <Hound x={64} y={136} s={0.62} />
      <Cat x={148} y={148} s={0.56} />
      <Dachshund x={184} y={158} s={0.4} flip />
    </svg>
  );
}

/** Over a line that is opened: a dog that has barked, or the one that kept quiet. */
export const OneBeast = ({ truth }: { truth?: boolean }) => (
  <svg class="bl-one" viewBox="0 0 230 150" preserveAspectRatio="xMinYMax meet" aria-hidden="true">
    {truth ? <Cat own x={80} y={148} s={0.92} /> : <Hound x={84} y={148} s={0.84} />}
  </svg>
);

/* Heads for small things: about 100 × 80, the neck on y = 0. */
const BARKS = 'M-30 0C-34 -26 -26 -50 -4 -58C10 -62 20 -60 28 -63C40 -68 52 -76 64 -80C71 -81 75 -74 71 -68C62 -59 52 -52 42 -47C39 -44 38 -41 40 -39C49 -38 59 -39 67 -37C71 -34 70 -29 64 -27C54 -23 42 -21 32 -21C26 -18 22 -10 22 0Z';
const QUIET = 'M-30 0C-34 -26 -28 -48 -6 -55C8 -59 18 -56 26 -52C38 -47 52 -45 62 -42C70 -39 70 -30 63 -26C52 -21 42 -18 32 -17C26 -14 22 -8 22 0Z';
const HEAD_EAR = 'M-6 -52C-18 -54 -30 -44 -35 -30C-39 -20 -37 -10 -31 -8C-24 -8 -16 -18 -10 -28C-5 -35 -1 -46 -6 -52Z';

/** The back of a card: a dog that has not said anything yet. */
export const HeadCut = () => (
  <svg class="bl-cut" viewBox="-42 -84 120 84" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
    <path fill="var(--ground)" d={BARKS} />
    <path fill="var(--card-back)" d={HEAD_EAR} />
  </svg>
);

/** Everybody who plays: a dog that barks for each who has written, a quiet one for the rest. */
export function Pack({ n, given, label }: { n: number; given: number; label: string }) {
  return (
    <svg class="bl-raft" viewBox={`0 0 ${n * 42 + 2} 32`} preserveAspectRatio="xMinYMid meet" role="img" aria-label={label}>
      {Array.from({ length: n }, (_, i) => (
        <g key={i} class={i < given ? 'bl-mark is-in' : 'bl-mark'} transform={`translate(${15 + i * 42} 31) scale(0.35)`}>
          <path d={i < given ? BARKS : QUIET} />
          <path class="fi-ear" d={HEAD_EAR} />
        </g>
      ))}
    </svg>
  );
}
