/** The deck behind the words of «Alias» and the subjects of «Зайвий художник» (src/core/logic/deck.ts). */
import { describe, expect, it } from 'vitest';
import { drawIndex, freshLeft, isUsed, markUsed, newDeck, packDeck, unpackDeck, type Deck } from '../../src/core/logic/deck';

function seeded(seed = 1): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return (x ^ (x >>> 14)) >>> 0;
  };
}
/** Play `n` lines one after another. */
const deal = (d: Deck, n: number, rng: () => number): number[] =>
  Array.from({ length: n }, () => {
    const i = drawIndex(d, undefined, rng);
    markUsed(d, i);
    return i;
  });

describe('a deck', () => {
  it('goes through a long list once before it starts again', () => {
    const d = newDeck(8000);
    const rng = seeded(3);
    // A month of games: nothing twice.
    expect(new Set(deal(d, 1100, rng)).size).toBe(1100);
    const times = new Uint8Array(8000);
    const e = newDeck(8000);
    const first: number[] = [];
    while (freshLeft(e) > 801) first.push(...deal(e, 1, rng));
    for (const i of first) times[i]!++;
    // Nine tenths have been played by now, and the early returns are few.
    expect(times.filter((n) => n > 0).length).toBeGreaterThan(7190);
    const again = first.length - new Set(first).size;
    expect(again).toBeGreaterThan(100);
    expect(again / first.length).toBeLessThan(0.05);
  });

  it('never brings back what was played last, not even when a new circle begins', () => {
    const d = newDeck(1000);
    const all = deal(d, 6000, seeded(7));
    let closest = Infinity;
    const last = new Map<number, number>();
    all.forEach((i, k) => {
      if (last.has(i)) closest = Math.min(closest, k - last.get(i)!);
      last.set(i, k);
    });
    expect(closest).toBeGreaterThan(250);
    expect(last.size).toBe(1000);
    // Fair in the long run: about six times each, and one in ten is left over from a circle.
    const times = new Uint8Array(1000);
    for (const i of all) times[i]!++;
    expect(Math.min(...times)).toBeGreaterThanOrEqual(3);
    expect(Math.max(...times)).toBeLessThanOrEqual(9);
  });

  it('looking uses nothing up', () => {
    const d = newDeck(50);
    for (let k = 0; k < 200; k++) drawIndex(d, undefined, seeded(k));
    expect(freshLeft(d)).toBe(50);
  });

  it('refused lines do not come, unless there is nothing else', () => {
    const d = newDeck(6);
    const rng = seeded(5);
    for (let k = 0; k < 100; k++) expect(drawIndex(d, (i) => i === 4, rng)).toBe(4);
    for (const i of [0, 1, 2, 3]) markUsed(d, i);
    for (let k = 0; k < 100; k++) expect(drawIndex(d, (i) => i !== 4, rng)).not.toBe(4);
    expect(drawIndex(d, () => false, rng)).toBeLessThan(6);
    expect(() => drawIndex(newDeck(0))).toThrow(RangeError);
    const one = newDeck(1);
    markUsed(one, 0);
    expect(drawIndex(one)).toBe(0);
  });

  it('is stored small and comes back the same, also when the list has grown', () => {
    const d = newDeck(9000);
    deal(d, 3000, seeded(9));
    const text = JSON.stringify(packDeck(d));
    expect(text.length).toBeLessThan(4000);
    const back = unpackDeck(JSON.parse(text), 9000);
    expect(back).toEqual(d);
    const grown = unpackDeck(JSON.parse(text), 9500);
    expect(grown.used).toBe(d.used);
    expect(freshLeft(grown)).toBe(freshLeft(d) + 500);
    for (let i = 0; i < 9000; i += 7) expect(isUsed(grown, i)).toBe(isUsed(d, i));
    expect(isUsed(grown, 9200)).toBe(false);
  });

  it('a damaged one is a new one, or keeps what makes sense', () => {
    for (const junk of [null, 5, 'x', [], {}, { b: '%%%', r: 'x' }, { b: 7, r: [101] }, { b: 'A'.repeat(200_000), r: [] }]) expect(unpackDeck(junk, 100)).toEqual(newDeck(100));
    const d = unpackDeck({ b: btoa('\xff\xff'), r: [3, 3, -1, 1.5, '4', 99, 5] }, 12);
    expect(d.used).toBe(12);
    expect(d.recent).toEqual([5]);
    markUsed(d, 999);
    markUsed(d, -1);
    expect(d.recent).toEqual([5]);
  });

  it('a draw takes the same few steps in a list of any length', () => {
    let asked = 0;
    const count = seeded(11);
    const rng = () => (asked++, count());
    const d = newDeck(20_000);
    deal(d, 17_500, rng);
    expect(asked / 17_500).toBeLessThan(8);
  });
});
