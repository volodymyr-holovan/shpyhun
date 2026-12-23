/** «Вовк в овечій шкурі»: the drawings of «Мафія». The figures stand with their feet on (x, y), about 130 × 98 units. */
import { at, slit, type Place } from '../../core/ui/papercut';

const FLEECE = 'M-56 -50C-60 -62 -50 -72 -40 -70C-36 -80 -22 -83 -14 -77C-6 -85 9 -84 15 -77C25 -82 38 -76 40 -67C50 -64 55 -52 49 -44C52 -34 45 -24 34 -25C28 -17 14 -16 8 -21C0 -14 -14 -14 -20 -21C-29 -15 -43 -18 -46 -27C-57 -29 -62 -41 -56 -50Z';
/**
 * Snips in the wool: x, y, length, angle, bend. They follow the round of the body, and every coat has its own:
 * one stamp repeated over a flock looks like a row of closed eyes.
 */
const wool = (snips: readonly (readonly [number, number, number, number, number])[]) =>
  snips
    .map(([x, y, len, deg, bend]) => {
      const dx = (Math.cos((deg * Math.PI) / 180) * len) / 2;
      const dy = (Math.sin((deg * Math.PI) / 180) * len) / 2;
      return slit(x - dx, y - dy, x + dx, y + dy, len * 0.2, bend);
    })
    .join('');
const COATS = [
  wool([[-43, -52, 15, -58, -0.36], [-21, -67, 19, -10, -0.34], [9, -70, 11, 14, -0.4], [-25, -43, 10, 24, 0.4], [1, -50, 20, 6, -0.3], [28, -47, 12, 62, -0.42], [-31, -26, 13, 12, 0.38], [11, -30, 17, -14, 0.34]]),
  wool([[-36, -62, 12, -34, -0.4], [-6, -71, 21, 4, -0.3], [21, -60, 13, 40, -0.4], [-44, -38, 17, -76, -0.34], [-17, -48, 13, -16, 0.42], [12, -43, 10, 30, -0.4], [-9, -27, 20, 5, 0.32], [33, -34, 14, -52, 0.38]]),
] as const;
const SHEEP_LEGS =
  'M-39 -28H-27C-28 -20 -29 -11 -29 -3L-28 0H-38L-37 -4C-37 -12 -38 -20 -39 -28ZM-22 -24H-11C-12 -17 -13 -10 -13 -3L-12 0H-22L-21 -4C-21 -10 -21 -17 -22 -24Z' +
  'M15 -24H26C25 -17 25 -10 25 -3L26 0H16L17 -4C17 -10 16 -17 15 -24ZM31 -28H42C41 -20 41 -11 41 -3L42 0H32L33 -4C33 -12 32 -20 31 -28Z';
const SHEEP_HEAD = 'M36 -74C41 -81 49 -82 55 -78C61 -74 67 -70 72 -65C76 -60 74 -54 69 -53C62 -52 54 -53 48 -57C41 -61 36 -67 36 -74Z';
const SHEEP_EAR = 'M40 -76C32 -79 25 -75 23 -68C31 -66 39 -68 43 -72Z';
const FORELOCK = 'M33 -72C31 -82 40 -89 47 -85C54 -87 60 -80 56 -75C52 -71 47 -74 44 -71C41 -68 35 -68 33 -72Z';
const SHEEP_TAIL = 'M-52 -54C-64 -54 -70 -42 -65 -31C-57 -30 -51 -38 -50 -46Z';
const SHEEP_EYE = 'M55 -70C57 -72 61 -71 62 -68C59 -67 56 -67 55 -70Z';

/** `dark`: head, legs and the snips. `coat`: which of the two fleeces. */
export function Sheep({ dark = 'var(--shade)', coat = 0, ...place }: Place & { dark?: string; coat?: 0 | 1 }) {
  return (
    <g transform={at(place)}>
      <path fill={dark} d={SHEEP_LEGS} />
      <path fill="var(--paper)" d={SHEEP_TAIL} />
      <path fill="var(--paper)" d={FLEECE} />
      <path fill={dark} d={COATS[coat] + SHEEP_HEAD + SHEEP_EAR} />
      <path fill="var(--paper)" d={FORELOCK + SHEEP_EYE} />
    </g>
  );
}

/** The brush is longer than any sheep's tail, and it reaches the ground. */
const WOLF_TAIL = 'M-50 -54C-64 -58 -76 -49 -81 -36C-86 -23 -88 -11 -98 -3C-89 1 -77 -2 -69 -11C-60 -21 -57 -32 -47 -38Z';
/** What the borrowed fleece leaves open: a long muzzle and one eye. */
const MUZZLE = 'M46 -80C56 -82 64 -79 69 -74C75 -72 81 -71.4 87 -68.4C91 -66.6 95 -66 98.6 -63.4C102 -60.6 100.6 -56.4 96.4 -56C93.4 -55.6 91.4 -54.6 89 -52.4C85 -49 79 -49.4 73 -50.6C65 -52.2 56 -48 46 -48Z';
const MUZZLE_CUTS = slit(70, -60, 94, -58.6, 1.7, 0.08) + 'M82.4 -59L85.6 -52.4L88 -58.6Z' + slit(-63, -45, -89, -7, 2.3, 0.1) + slit(-61, -33, -73, -15, 1.6, 0.06);
const WOLF_EYE = 'M58 -73C62 -74.4 68 -72 70 -67.6C66 -66 60 -67.6 58 -73Z';
/** Pulled up over the neck and the brow, down to the eye. */
const CAPE =
  'M-56 -50C-60 -62 -50 -72 -40 -70C-36 -80 -22 -83 -14 -77C-7 -85 7 -86 14 -80C17 -90 29 -94 36 -88C41 -97 55 -96 58 -88C66 -88 71 -80 67 -74C64 -70.4 59 -70.6 56.4 -72.6C59 -66 57 -60 52 -57C57 -52 55 -43 48 -40C48 -30 41 -24 32 -25C27 -17 14 -16 8 -21C0 -14 -14 -14 -20 -21C-29 -15 -43 -18 -46 -27C-57 -29 -62 -41 -56 -50Z';
/** The sheep's own ear still hangs from it. */
const CAPE_EAR = 'M49 -85C39 -88 29 -80 27 -66C38 -65 47 -73 49 -85Z';
const CAPE_WOOL = wool([[-44, -56, 13, -50, -0.4], [-24, -69, 16, -6, -0.36], [4, -72, 20, 10, -0.3], [-40, -36, 12, 70, 0.4], [-16, -50, 19, 12, -0.32], [14, -53, 11, -30, 0.42], [36, -52, 17, 74, -0.34], [-12, -29, 13, -8, 0.4], [17, -31, 18, -4, 0.3], [53, -86.4, 8, 24, -0.4]]);

/** The same fleece on somebody else. */
export function Wolf({ dark = 'var(--shade)', ...place }: Place & { dark?: string }) {
  return (
    <g transform={at(place)}>
      <path fill={dark} d={SHEEP_LEGS + WOLF_TAIL + MUZZLE} />
      <path fill="var(--coral)" d={WOLF_EYE} />
      <path fill="var(--paper)" d={CAPE + MUZZLE_CUTS} />
      <path fill={dark} d={CAPE_WOOL + CAPE_EAR} />
    </g>
  );
}

const RIDGE = 'M-900 250C-500 190 -260 236 -40 224C60 218 150 226 210 226C320 226 420 216 520 222C760 236 900 180 1300 226V900H-900Z';

/** The flock on its ridge. The hill goes on below the frame: the screen under the picture has its colour. */
export function FlockArt() {
  return (
    <svg viewBox="0 0 390 232" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <path fill="var(--shade)" d={RIDGE} />
      <Sheep x={-330} y={222} s={1} coat={1} />
      <Sheep x={-150} y={230} s={1.04} />
      <Sheep x={22} y={226} s={1} coat={1} />
      <Sheep x={414} y={226} s={1.04} flip />
      <Sheep x={590} y={226} s={1} coat={1} />
      <Sheep x={770} y={222} s={1.04} />
      <Wolf x={205} y={229} s={1.16} />
    </svg>
  );
}

/** The menu's field: one of the flock, and the other one. */
export function FlockTile() {
  return (
    <svg viewBox="0 0 230 160" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
      <path fill="var(--shade)" d="M-900 150C-300 128 -60 142 90 138C200 136 260 138 700 128V400H-900Z" />
      <Sheep x={231} y={140} s={0.72} flip />
      <Wolf x={84} y={142} s={0.84} />
    </svg>
  );
}

/* ───────────── The town ───────────── */

/** Roofs, chimneys and one clock tower, cut from one sheet; the street goes on past both edges. */
const TOWN =
  'M-700 190V148L-640 131L-598 149V120H-540V141L-486 126L-431 144V108L-404 84L-378 109V139H-318V118L-262 118.6V146L-208 129L-157 147V113H-108V134L-66 119L-22 136V126L6 126.6' +
  'V122L-2 119.6L12.6 109V93.4H21V103L33.6 93.6L69.4 119L67 122V101.6H72.4L73 90H82.4L83 101.4H103.4V62L99.6 59.6L117 14L118 5H119L119.8 14L135.6 58.6L131.6 61.4V126L128.6 124L143 100.6L187.4 99L202.6 125L198 127V82L239 73.4V64H247V120' +
  'L243.6 117.4L266 86.6L275.4 99.4V87H283.6V110.6L291 121V72.6L287 70V60.6L292.6 60V55H297V59.6L304 59.2V54.4H308.6V59L314.6 58.6V53.8H319V58.4L324 58V68.4L318.4 71.6V131L314.6 128.6L329 105L374 107L388.6 131.4L384 133V116L430 114.4V143L474 125L520 142V111H566V136L610 121L661 139V118H712V148L1100 146V900H-700Z';
/** Where a window can be lit: x, y of its middle. The order spreads the first few over the whole town. */
const PANES: readonly (readonly [number, number])[] = [
  [83, 124], [208, 98], [34, 118], [305, 86], [160, 122], [260, 122], [352, 126], [118, 82], [227, 122], [66.4, 148],
  [22, 146], [336, 152], [178, 148], [305, 134], [208, 146], [274, 148], [94, 148], [146, 148], [368, 152], [45, 146],
  [227, 96], [118, 110], [305, 110], [180, 122], [83, 170], [248, 148], [352, 176], [208, 122], [146, 172], [227, 146],
];
/** No two alike: width, height and tilt of the cut. */
const SIZES = [[9.4, 13.4, 0.3], [10.2, 12.6, -0.4], [9, 13, 0.5], [9.8, 13.8, -0.2], [9.2, 12.4, 0.2]] as const;
export const TOWN_MAX = PANES.length;

/** A clock, five to midnight. */
const DIAL = 'M117.4 40.2C121.6 40 124.6 43 124.5 46.9C124.4 50.8 121.4 53.6 117.3 53.5C113.4 53.4 110.6 50.6 110.7 46.6C110.8 42.8 113.6 40.3 117.4 40.2Z';
const HANDS = 'M116.7 47.6L116.9 41.6H118.1L118.3 47.4ZM117.9 47.9L113.2 43.2L114 42.5L118.4 46.8Z';

/**
 * One window for every player, in seating order from left to right: lit while they live. At night the
 * whole town is dark. The picture keeps to the bottom edge, and its colour is the ground below it.
 */
export function Town({ lit, night, label, class: cls }: { lit: readonly boolean[]; night?: boolean; label?: string; class?: string }) {
  const panes = PANES.slice(0, lit.length)
    .map(([x, y], i) => [x, y, i] as const)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return (
    <svg class={['town', cls].filter(Boolean).join(' ')} viewBox={`0 0 390 ${lit.length > 24 ? 190 : 162}`} preserveAspectRatio="xMidYMax meet" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'}>
      <path fill="var(--town, var(--shade))" d={TOWN} />
      <path fill="var(--town-dark, var(--ground))" d={DIAL} />
      <path fill="var(--town, var(--shade))" d={HANDS} />
      {lit.length <= TOWN_MAX &&
        panes.map(([x, y, k], seat) => {
          const [w, h, tilt] = SIZES[k % SIZES.length]!;
          const on = lit[seat] && !night;
          const d = `M${x - w / 2} ${y - h / 2 + tilt}L${x + w / 2} ${y - h / 2 - tilt}L${x + w / 2 - tilt} ${y + h / 2}L${x - w / 2 + tilt} ${y + h / 2 + tilt}Z`;
          return <path key={seat} class={on ? 'town__pane is-lit' : 'town__pane'} d={d} />;
        })}
    </svg>
  );
}

const HILL = 'M-900 118C-420 96 -200 124 10 116C120 111 240 106 330 114C520 128 800 104 1300 112V900H-900Z';

/** Who is left on the ridge: the flock without its wolf, or the wolf without a flock. One light in the town, or none. */
export function Winners({ who }: { who: 'town' | 'mafia' | 'maniac' | 'draw' }) {
  if (who === 'maniac' || who === 'draw') return <Town class="mg-winners" lit={[false, who === 'maniac', false, false, false, false, false, false]} />;
  return (
    <svg class="mg-winners" viewBox="0 0 390 132" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <path fill="var(--shade)" d={HILL} />
      {who === 'mafia' ? (
        <Wolf x={196} y={117} s={1.14} />
      ) : (
        <>
          <Sheep x={-90} y={118} s={0.94} coat={1} />
          <Sheep x={62} y={117} s={1.02} />
          <Sheep x={220} y={114} s={0.94} coat={1} flip />
          <Sheep x={368} y={117} s={1.04} />
          <Sheep x={522} y={118} s={0.96} coat={1} />
        </>
      )}
    </svg>
  );
}
