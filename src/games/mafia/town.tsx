/** «Мафія»: the town that counts the living, and who is left at the end. Only its own screens need them. */
import { Sheep, Wolf } from './drawings';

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
