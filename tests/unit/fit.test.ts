import { describe, expect, it } from 'vitest';
import { largestSize } from '../../src/core/ui/fit';

/** Where the size ends, and how many measures it took, when everything up to `limit` fits. */
function run(min: number, max: number, step: number, limit: number) {
  const tried: number[] = [];
  const ok = largestSize(min, max, step, (s) => (tried.push(s), s <= limit));
  return { ok, size: tried[tried.length - 1]!, tries: tried.length };
}

describe('largestSize', () => {
  it('ends on the same size as walking down step by step', () => {
    for (const [min, max, step] of [[28, 96, 2], [17, 39, 1], [26, 27, 2], [20, 55, 2]] as const) {
      for (let limit = min - 2; limit <= max + 2; limit++) {
        let walk: number = max;
        while (walk > limit && walk > min) walk = Math.max(min, walk - step);
        const r = run(min, max, step, limit);
        expect([r.size, r.ok], `${min}…${max} by ${step}, limit ${limit}`).toEqual([walk, walk <= limit]);
      }
    }
  });

  it('measures once when the largest fits, and a handful of times otherwise', () => {
    expect(run(28, 96, 2, 200).tries).toBe(1);
    for (let limit = 28; limit < 96; limit++) expect(run(28, 96, 2, limit).tries).toBeLessThanOrEqual(8);
  });

  it('leaves the smallest when nothing fits', () => {
    expect(run(28, 96, 2, 10)).toMatchObject({ ok: false, size: 28 });
    expect(run(40, 40, 2, 10)).toEqual({ ok: false, size: 40, tries: 1 });
  });
});
