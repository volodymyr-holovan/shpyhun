/** «Бункер»: the burrow that counts the places. Only its own screens need it. */
import { Asleep, Hamster, hole } from './drawings';

/** The ground of the counting burrow: nearly level, so a row of figures stands on it. */
const GROUND = 48;
const ground = (x: number) => GROUND + 2.5 * Math.sin(x / 61);

/**
 * The rule of the game as a picture: a hole for every place, and everybody who is still in standing
 * over them (`up`; of those only the first `landed` have come yet, while the dossiers go round). In the
 * finale the ones who got a place are `asleep` in it, one on another when the game was ended early and
 * more of them stayed than there are places. The sand above the line is the element's own
 * background (game.css), the earth runs on under the screen.
 */
export function Burrow({ places, up, landed = up, asleep = 0 }: { places: number; up: number; landed?: number; asleep?: number }) {
  const place = Math.min(390 / places, 92);
  const w = Math.min(36, place * 0.43);
  const h = w * 1.12;
  const floor = GROUND + 16 + h;
  const hx = (i: number) => 195 + (i - (places - 1) / 2) * place;
  const step = up ? Math.min(390 / up, 62) : 0;
  const s = Math.min(0.4, (step * 0.94) / 104);
  return (
    <svg class="bk-burrow" viewBox={`0 0 390 ${Math.round(floor + 8)}`} preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <path fill="var(--earth)" d={`M-1200 ${GROUND - 3}C-800 ${GROUND + 6} -400 ${GROUND - 4} -60 ${GROUND + 1}${Array.from({ length: 11 }, (_, i) => `L${i * 39} ${Math.round(ground(i * 39) * 10) / 10}`).join('')}C700 ${GROUND + 6} 1200 ${GROUND - 4} 1600 ${GROUND + 2}V9000H-1200Z`} />
      {Array.from({ length: places }, (_, i) => (
        <path key={i} fill="var(--hole)" d={`${hole(hx(i), floor - (i % 2) * 3, w, h)}M${hx(i) + 6} ${GROUND - 1}l-2 ${h}h-11l1 ${-h}Z`} />
      ))}
      {Array.from({ length: Math.min(asleep, places * 2) }, (_, i) => {
        const on = asleep - places; // this many holes have two in them
        const at = i < on * 2 ? i >> 1 : i - on;
        const top = i < on * 2 && i % 2 === 1;
        const s = (w * (at < on ? 1.35 : 1.66)) / 104;
        return (
          <g key={i} class="bk-burrow__in">
            <Asleep x={hx(at)} y={floor - (at % 2) * 3 - (top ? 40 * s : 0)} s={s} flip={(at % 2 === 1) !== top} over={top} />
          </g>
        );
      })}
      {Array.from({ length: Math.min(up, landed) }, (_, i) => {
        const x = 195 + (i - (up - 1) / 2) * step;
        return (
          <g key={i} class="bk-burrow__up">
            <Hamster x={x} y={ground(x) + 1} s={s} flip={i % 3 === 1} />
          </g>
        );
      })}
    </svg>
  );
}
