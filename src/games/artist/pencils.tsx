/** «Зайвий художник»: the pencils that count the players, and the votes. Only its own screens need them. */
import { Pencil } from '../../core/ui/pen';
import { MIN_PLAYERS } from './logic/engine';
import { PENCILS } from './logic/pencils';

/** Height of the strip of pencils, in the units of a sheet 1000 wide. */
export const TRAY = 128;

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
