/** «Біла ворона»: the drawings of «Шпигун». A crow holds the wire at (x, y); its outline is in crow.ts. */
import { at, slit, type Place } from '../../core/ui/papercut';
import { BODY, FEET, HEADS, WING, eye, type Pose, type Stroke } from './crow';

const cut = (strokes: readonly Stroke[]) => strokes.map((s) => slit(...s)).join('');
const CUTS = Object.fromEntries(Object.entries(HEADS).map(([pose, h]) => [pose, cut(WING) + cut(h.cuts) + eye(h.eye)])) as Record<Pose, string>;

/** `ink`: the bird; `ground`: what shows through the slits. */
export function Crow({ ink, ground = 'var(--ground)', pose = 'ahead', ...place }: Place & { ink: string; ground?: string; pose?: Pose }) {
  return (
    <g transform={at(place)}>
      <path fill={ink} d={BODY + FEET} />
      <path fill={ink} d={HEADS[pose].d} />
      <path fill={ground} d={CUTS[pose]} />
    </g>
  );
}

/** A wire that hangs `sag` below its ends around `x0`: the curve, and its top edge at any x. */
function wire(x0: number, low: number, sag: number, w: number, half = 1100) {
  return {
    d: `M${x0 - half} ${low - sag}Q${x0} ${low + sag} ${x0 + half} ${low - sag}`,
    top: (x: number) => low - sag * ((x - x0) / half) ** 2 - w / 2,
    w,
  };
}
type Wire = ReturnType<typeof wire>;
const Line = ({ of }: { of: Wire }) => <path d={of.d} stroke="var(--shade)" stroke-width={of.w} fill="none" />;

const LONG = wire(195, 226, 60, 4);
const FLOCK: ReadonlyArray<readonly [x: number, pose: Pose]> = [[-516, 'low'], [-332, 'caw'], [-150, 'ahead'], [36, 'low'], [528, 'back'], [700, 'ahead'], [880, 'low'], [1050, 'ahead']];

/** The wire with its crows. It runs on past the frame, so a wide screen shows more birds, not a bigger one. */
export function WireArt() {
  return (
    <svg viewBox="0 0 390 250" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <Line of={LONG} />
      {FLOCK.map(([x, pose]) => (
        <Crow key={x} x={x} y={LONG.top(x)} s={0.86} pose={pose} ink="var(--shade)" />
      ))}
      <Crow x={222} y={LONG.top(222)} s={1.34} ink="var(--paper)" flip />
    </svg>
  );
}

// The field may take a whole row of a wide screen: long enough to cross it, and nearly level, to pass under the words.
const SHORT = wire(120, 143, 30, 3.4, 2600);

/** The menu's field: the odd one, and one of the others. */
export function WireTile() {
  return (
    <svg viewBox="0 0 230 160" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
      <Line of={SHORT} />
      <Crow x={177} y={SHORT.top(177)} s={0.44} ink="var(--shade)" pose="low" flip />
      <Crow x={75} y={SHORT.top(75)} s={0.62} ink="var(--paper)" />
    </svg>
  );
}

/** More crows than this would be specks: the number alone is shown then. */
export const WIRE_MAX = 12;
const COUNT = wire(195, 80, 30, 2.6);
const POSES: readonly Pose[] = ['ahead', 'low', 'back', 'ahead', 'caw', 'low', 'ahead'];

/**
 * The wire that counts: a seat for each of `n` players, pale until that player has seen their card
 * (`landed`). When the spies are named, the ones in `white` turn out white.
 */
export function CountingWire({ n, landed, white = [] }: { n: number; landed: readonly boolean[]; white?: readonly number[] }) {
  if (n > WIRE_MAX) return null;
  const slot = 390 / n;
  const s = Math.min(0.42, (slot * 0.96) / 203);
  return (
    <svg class="wire" viewBox="0 0 390 86" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <Line of={COUNT} />
      {Array.from({ length: n }, (_, i) => {
        const odd = white.includes(i);
        const pose = POSES[i % POSES.length]!;
        // The body hangs behind the legs, so a crow is centred by its silhouette and not by its feet.
        const x = slot * (i + 0.5) + (odd ? -15 : 15) * s;
        const bird = { x, y: COUNT.top(x), s };
        return (
          <g key={i}>
            {!odd && <Crow {...bird} pose={pose} ink="var(--seat)" />}
            {landed[i] && (
              <g key={odd ? 'w' : 'b'} class={odd ? 'wire__crow wire__crow--odd' : 'wire__crow'}>
                <Crow {...bird} pose={odd ? 'ahead' : pose} ink={odd ? 'var(--paper)' : 'var(--flock)'} flip={odd} />
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}
