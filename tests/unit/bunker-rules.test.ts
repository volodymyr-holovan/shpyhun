/** «Бункер» rules (src/games/bunker/logic/rules.ts): places, plans for every N in both modes, reveals, features, replanning, speaking order. */
import { describe, expect, it } from 'vitest';
import {
  defaultPlan,
  exclusionPlan,
  exclusionsTotal,
  featuresIn,
  featuresThrough,
  FEATURES_TOTAL,
  nextSpeaker,
  isLong,
  nextStarter,
  places,
  replan,
  revealsIn,
  ROUNDS,
  speakingOrder,
  voteRounds,
} from '../../src/games/bunker/logic/rules';

/** The boxed table for rounds 2/3/4/5 (research §1.5). */
const BOXED: Record<number, number[]> = {
  4: [0, 0, 1, 1], 5: [0, 1, 1, 1], 6: [0, 1, 1, 1], 7: [1, 1, 1, 1], 8: [1, 1, 1, 1], 9: [1, 1, 1, 2], 10: [1, 1, 1, 2],
  11: [1, 1, 2, 2], 12: [1, 1, 2, 2], 13: [1, 2, 2, 2], 14: [1, 2, 2, 2], 15: [2, 2, 2, 2], 16: [2, 2, 2, 2],
};

describe('places and plans', () => {
  it('gives ⌊N/2⌋ places and ⌈N/2⌉ exclusions', () => {
    for (let n = 4; n <= 16; n++) {
      expect(places(n)).toBe(Math.floor(n / 2));
      expect(exclusionsTotal(n)).toBe(Math.ceil(n / 2));
    }
  });

  it('reproduces the boxed table with the full plan for N = 4…16', () => {
    for (let n = 4; n <= 16; n++) expect(exclusionPlan(n, 5).slice(2)).toEqual(BOXED[n]);
  });

  it('builds the quick plan from the last round back: 3, 2, 3, 2…', () => {
    expect(exclusionPlan(4, 3)).toEqual([0, 0, 1, 1]);
    expect(exclusionPlan(5, 3)).toEqual([0, 0, 1, 2]);
    expect(exclusionPlan(6, 3)).toEqual([0, 0, 1, 2]);
    expect(exclusionPlan(16, 3)).toEqual([0, 0, 4, 4]);
  });

  it('for every N and both plans: no vote in round 1, the total is ⌈N/2⌉, later rounds never have fewer', () => {
    for (const kind of ['quick', 'full'] as const) {
      for (let n = 4; n <= 16; n++) {
        const p = exclusionPlan(n, ROUNDS[kind]);
        expect(p).toHaveLength(ROUNDS[kind] + 1);
        expect(p[0]).toBe(0);
        expect(p[1]).toBe(0);
        expect(p.reduce((a, b) => a + b, 0)).toBe(exclusionsTotal(n));
        for (let r = 3; r < p.length; r++) expect(p[r]).toBeGreaterThanOrEqual(p[r - 1]!);
        expect(voteRounds(p).every((r) => r >= 2)).toBe(true);
      }
    }
  });

  it('defaults to five rounds for 7–9 players only: a small and a large table get three', () => {
    for (let n = 4; n <= 16; n++) expect(defaultPlan(n)).toBe(n >= 7 && n <= 9 ? 'full' : 'quick');
  });

  it('warns that five rounds are long from the same size on', () => {
    expect(isLong(9, 'full')).toBe(false);
    expect(isLong(10, 'full')).toBe(true);
    expect(isLong(16, 'quick')).toBe(false);
  });
});

describe('reveals and features per round', () => {
  it('reveals 1/1/1/1/1 (full) and 1/2/2 (quick), 5 in all', () => {
    expect([1, 2, 3, 4, 5].map((r) => revealsIn(r, 5))).toEqual([1, 1, 1, 1, 1]);
    expect([1, 2, 3].map((r) => revealsIn(r, 3))).toEqual([1, 2, 2]);
    for (const R of [3, 5]) expect(Array.from({ length: R }, (_, i) => revealsIn(i + 1, R)).reduce((a, b) => a + b, 0)).toBe(5);
    expect(revealsIn(0, 5)).toBe(0);
    expect(revealsIn(6, 5)).toBe(0);
  });

  it('shows features 1/1/1/1/1 and 2/2/1', () => {
    expect([1, 2, 3, 4, 5].map((r) => featuresIn(r, 5))).toEqual([1, 1, 1, 1, 1]);
    expect([1, 2, 3].map((r) => featuresIn(r, 3))).toEqual([2, 2, 1]);
    expect(featuresThrough(3, 3)).toBe(FEATURES_TOTAL);
    expect(featuresThrough(5, 5)).toBe(FEATURES_TOTAL);
  });
});

describe('replan', () => {
  it('trims the exclusions still to come from the last vote backwards', () => {
    // N = 10, full: 1/1/1/2; one leaves in round 2 before its vote → 9 in, 5 places → 4 to go.
    expect(replan([0, 0, 1, 1, 1, 2], 9, 10, 2, 0)).toEqual([0, 0, 1, 1, 1, 1]);
    // Two leave: 8 in → 3 to go.
    expect(replan([0, 0, 1, 1, 1, 2], 8, 10, 2, 0)).toEqual([0, 0, 1, 1, 1, 0]);
  });

  it('keeps past rounds and exclusions already made this round', () => {
    // N = 16 quick: 4/4. Round 3, two excluded already this round, 10 in → 2 to go (places 8).
    expect(replan([0, 0, 4, 4], 10, 16, 3, 2)).toEqual([0, 0, 4, 4]);
    expect(replan([0, 0, 4, 4], 9, 16, 3, 2)).toEqual([0, 0, 4, 3]);
    expect(replan([0, 0, 4, 4], 8, 16, 3, 2)).toEqual([0, 0, 4, 2]);
  });

  it('goes to zero when inCount ≤ places and never adds exclusions', () => {
    expect(replan([0, 0, 1, 1], 2, 4, 2, 0)).toEqual([0, 0, 0, 0]);
    expect(replan([0, 0, 0, 1, 1, 1], 6, 6, 2, 0)).toEqual([0, 0, 0, 1, 1, 1]);
  });
});

describe('speaking order', () => {
  const isIn = (out: number[]) => (s: number) => !out.includes(s);

  it('goes in seat order from the starter, skipping players who are out', () => {
    expect(speakingOrder(6, 2, isIn([4]))).toEqual([2, 3, 5, 0, 1]);
    expect(nextSpeaker(6, 2, 3, isIn([4]))).toBe(5);
    expect(nextSpeaker(6, 2, 1, isIn([4]))).toBeNull();
  });

  it('still ends the circle when the starter has left', () => {
    expect(nextSpeaker(5, 2, 1, isIn([2]))).toBeNull();
    expect(nextSpeaker(5, 2, 4, isIn([2]))).toBe(0);
  });

  it('moves the starter one seat each round, skipping players who are out', () => {
    expect(nextStarter(5, 0, isIn([]))).toBe(1);
    expect(nextStarter(5, 0, isIn([1, 2]))).toBe(3);
    expect(nextStarter(5, 4, isIn([]))).toBe(0);
  });
});
