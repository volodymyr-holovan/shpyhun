/** «Зіпсований телефон»: the chain as a row of slips. Only its own screens need it. */
import type { Kind } from './logic/chain';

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
