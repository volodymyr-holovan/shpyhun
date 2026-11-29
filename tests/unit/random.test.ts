import { describe, expect, it } from 'vitest';
import { cryptoU32, randInt, randomId, sample, shuffle, type U32Source } from '../../src/core/logic/random';

const TWO_32 = 2 ** 32;

/** Replays a fixed sequence, then throws — a runaway rejection loop fails loudly instead of hanging. */
function seq(values: readonly number[]): U32Source & { calls: () => number } {
  let i = 0;
  const f = (() => {
    if (i >= values.length) throw new Error('fake U32Source exhausted');
    return values[i++]!;
  }) as U32Source & { calls: () => number };
  f.calls = () => i;
  return f;
}

/** Deterministic xorshift32 so property tests are reproducible. */
function xorshift(seed = 0x2545f491): U32Source {
  let x = seed | 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return x >>> 0;
  };
}

/** Pearson chi-square statistic against a uniform expectation. */
function chiSquare(counts: readonly number[]): number {
  const total = counts.reduce((a, b) => a + b, 0);
  const expected = total / counts.length;
  return counts.reduce((acc, c) => acc + (c - expected) ** 2 / expected, 0);
}

// Upper critical values at p ≈ 1e-6 (Wilson–Hilferty), so a correct generator
// fails roughly once in a million runs while real bias is still caught.
const CHI2_CRIT = { 5: 37.5, 19: 64.4 } as const;

describe('randInt', () => {
  it('returns x mod n when x is below the rejection limit', () => {
    expect(randInt(10, seq([123]))).toBe(3);
    expect(randInt(7, seq([0]))).toBe(0);
    expect(randInt(1, seq([TWO_32 - 1]))).toBe(0);
  });

  it('rejects values >= limit and retries (n = 3, limit = 2^32 - 1)', () => {
    const rng = seq([TWO_32 - 1, 7]);
    expect(randInt(3, rng)).toBe(1);
    expect(rng.calls()).toBe(2);
  });

  it('rejects exactly the top (2^32 mod n) values (n = 6 → 4 rejected values)', () => {
    // 2^32 mod 6 = 4, so 2^32-4 … 2^32-1 are rejected and 2^32-5 is the largest accepted.
    const rng = seq([TWO_32 - 1, TWO_32 - 2, TWO_32 - 3, TWO_32 - 4, TWO_32 - 5]);
    expect(randInt(6, rng)).toBe((TWO_32 - 5) % 6);
    expect(rng.calls()).toBe(5);
  });

  it('accepts the value just below the limit on the first draw', () => {
    const rng = seq([TWO_32 - 5]);
    expect(randInt(6, rng)).toBe(5);
    expect(rng.calls()).toBe(1);
  });

  it('never rejects for powers of two, including n = 2^32', () => {
    const r1 = seq([TWO_32 - 1]);
    expect(randInt(TWO_32, r1)).toBe(TWO_32 - 1);
    expect(r1.calls()).toBe(1);
    const r2 = seq([TWO_32 - 1]);
    expect(randInt(16, r2)).toBe(15);
    expect(r2.calls()).toBe(1);
  });

  it('handles n just above 2^31 where almost half the range is rejected', () => {
    const n = 2 ** 31 + 1; // limit = 2^32 - (2^31 - 1) = 2^31 + 1
    const rng = seq([2 ** 31 + 1, TWO_32 - 1, 2 ** 31]);
    expect(randInt(n, rng)).toBe(2 ** 31);
    expect(rng.calls()).toBe(3);
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, -Infinity, TWO_32 + 1, 2 ** 53])(
    'throws RangeError for n = %s',
    (n) => {
      expect(() => randInt(n, seq([0]))).toThrow(RangeError);
    },
  );

  it('throws RangeError for non-number input', () => {
    expect(() => randInt('3' as unknown as number)).toThrow(RangeError);
  });

  it('always returns an integer in [0, n) across many n (deterministic source)', () => {
    const rng = xorshift();
    for (const n of [1, 2, 3, 5, 6, 7, 10, 36, 60, 1000, 2 ** 31 + 1, TWO_32 - 1, TWO_32]) {
      for (let i = 0; i < 500; i++) {
        const v = randInt(n, rng);
        expect(Number.isInteger(v)).toBe(true);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThan(n);
      }
    }
  });

  it('is statistically uniform: chi-square over 60 000 crypto draws of randInt(6)', () => {
    const counts = new Array<number>(6).fill(0);
    for (let i = 0; i < 60_000; i++) counts[randInt(6)]!++;
    expect(chiSquare(counts)).toBeLessThan(CHI2_CRIT[5]);
  });
});

describe('cryptoU32', () => {
  it('yields uint32 values and keeps producing fresh values across buffer refills', () => {
    const values = Array.from({ length: 300 }, () => cryptoU32());
    for (const v of values) {
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(TWO_32);
    }
    // 300 draws span several 64-value batches; collisions among them would be astronomically unlikely.
    expect(new Set(values).size).toBeGreaterThan(295);
    expect(new Set(values.slice(0, 64)).size).toBeGreaterThan(60);
    expect(values.slice(64, 128)).not.toEqual(values.slice(0, 64));
  });
});

describe('shuffle', () => {
  it('returns a permutation of the input and does not mutate it', () => {
    const input = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const rng = xorshift();
    for (let i = 0; i < 200; i++) {
      const out = shuffle(input, rng);
      expect(out).not.toBe(input);
      expect([...out].sort((a, b) => a - b)).toEqual([...input]);
    }
    expect(input).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('handles empty and single-element arrays, always returning a new array', () => {
    const empty: number[] = [];
    const one = ['x'];
    expect(shuffle(empty, seq([]))).toEqual([]);
    expect(shuffle(empty, seq([]))).not.toBe(empty);
    expect(shuffle(one, seq([]))).toEqual(['x']);
    expect(shuffle(one, seq([]))).not.toBe(one);
  });

  it('consumes exactly n - 1 draws when nothing is rejected (classic Fisher–Yates)', () => {
    const rng = seq(new Array(9).fill(0));
    shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], rng);
    expect(rng.calls()).toBe(9);
  });

  it('with an all-zero source performs the expected swaps', () => {
    // i=3 swaps a[3]<->a[0], i=2 swaps a[2]<->a[0], i=1 swaps a[1]<->a[0].
    expect(shuffle(['a', 'b', 'c', 'd'], seq([0, 0, 0]))).toEqual(['b', 'c', 'd', 'a']);
  });

  it('produces all 6 permutations of 3 items uniformly (chi-square, 60 000 crypto shuffles)', () => {
    const counts = new Map<string, number>();
    for (let i = 0; i < 60_000; i++) {
      const k = shuffle([0, 1, 2]).join('');
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    expect(counts.size).toBe(6);
    expect(chiSquare([...counts.values()])).toBeLessThan(CHI2_CRIT[5]);
  });
});

describe('sample', () => {
  it('k = 0 returns [] without consuming randomness', () => {
    const rng = seq([]);
    expect(sample([1, 2, 3], 0, rng)).toEqual([]);
    expect(sample([], 0, rng)).toEqual([]);
    expect(rng.calls()).toBe(0);
  });

  it('k = length returns a permutation of all items', () => {
    const input = Object.freeze(['a', 'b', 'c', 'd', 'e']);
    const out = sample(input, input.length, xorshift());
    expect(out).toHaveLength(5);
    expect([...out].sort()).toEqual([...input]);
  });

  it('returns k distinct items from the input and never mutates it', () => {
    const input = Object.freeze(Array.from({ length: 20 }, (_, i) => i));
    const rng = xorshift(7);
    for (let k = 0; k <= 20; k++) {
      for (let rep = 0; rep < 20; rep++) {
        const out = sample(input, k, rng);
        expect(out).toHaveLength(k);
        expect(new Set(out).size).toBe(k);
        for (const v of out) expect(input).toContain(v);
      }
    }
    expect(input).toEqual(Array.from({ length: 20 }, (_, i) => i));
  });

  it('distinct even when the input has equal values at different positions (picks positions)', () => {
    const out = sample(['x', 'x', 'y'], 3, xorshift());
    expect([...out].sort()).toEqual(['x', 'x', 'y']);
  });

  it.each([-1, 4, 1.5, Number.NaN, Number.POSITIVE_INFINITY])('throws RangeError for k = %s on a 3-item array', (k) => {
    expect(() => sample([1, 2, 3], k, seq([0, 0, 0, 0]))).toThrow(RangeError);
  });

  it('throws RangeError for k = 1 on an empty array', () => {
    expect(() => sample([], 1)).toThrow(RangeError);
  });

  it('is uniform over ordered pairs: sample(5 items, 2) over 60 000 crypto draws', () => {
    const counts = new Map<string, number>();
    for (let i = 0; i < 60_000; i++) {
      const k = sample([0, 1, 2, 3, 4], 2).join(',');
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    expect(counts.size).toBe(20);
    expect(chiSquare([...counts.values()])).toBeLessThan(CHI2_CRIT[19]);
  });
});

describe('randomId', () => {
  it('is 10 lowercase base-36 characters by default', () => {
    for (let i = 0; i < 100; i++) expect(randomId()).toMatch(/^[0-9a-z]{10}$/);
  });

  it('keeps the prefix', () => {
    expect(randomId('u-')).toMatch(/^u-[0-9a-z]{10}$/);
    expect(randomId('g')).toMatch(/^g[0-9a-z]{10}$/);
  });

  it('ids with the "u-" prefix satisfy the id pattern the store accepts on reload', () => {
    // store.ts parseStoredModule only restores ids matching /^[a-z0-9-]{1,64}$/.
    for (let i = 0; i < 100; i++) expect(randomId('u-')).toMatch(/^[a-z0-9-]{1,64}$/);
  });

  it('does not collide across 5 000 ids', () => {
    const ids = new Set(Array.from({ length: 5000 }, () => randomId()));
    expect(ids.size).toBe(5000);
  });

  it('uses the whole alphabet (no stuck characters)', () => {
    const chars = new Set(Array.from({ length: 300 }, () => randomId()).join(''));
    expect(chars.size).toBe(36);
  });
});
