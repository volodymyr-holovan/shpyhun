/** Source of uniformly distributed unsigned 32-bit integers. */
export type U32Source = () => number;

const BUF_SIZE = 64;
const buf = new Uint32Array(BUF_SIZE);
let bufPos = BUF_SIZE;

/** Cryptographically strong uint32 (batched to avoid a syscall per number). */
export const cryptoU32: U32Source = () => {
  if (bufPos >= BUF_SIZE) {
    crypto.getRandomValues(buf);
    bufPos = 0;
  }
  return buf[bufPos++]!;
};

const TWO_32 = 0x1_0000_0000;

/** Unbiased integer in [0, n). Rejection sampling removes modulo bias. */
export function randInt(n: number, rng: U32Source = cryptoU32): number {
  if (!Number.isInteger(n) || n <= 0 || n > TWO_32) {
    throw new RangeError(`randInt: n must be an integer in 1..2^32, got ${n}`);
  }
  const limit = TWO_32 - (TWO_32 % n);
  let x = rng();
  while (x >= limit) x = rng();
  return x % n;
}

/** Fisher–Yates shuffle; returns a new array. */
export function shuffle<T>(items: readonly T[], rng: U32Source = cryptoU32): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(i + 1, rng);
    const t = a[i]!;
    a[i] = a[j]!;
    a[j] = t;
  }
  return a;
}

/** k distinct elements in random order. */
export function sample<T>(items: readonly T[], k: number, rng: U32Source = cryptoU32): T[] {
  if (!Number.isInteger(k) || k < 0 || k > items.length) {
    throw new RangeError(`sample: k must be 0..${items.length}, got ${k}`);
  }
  // Partial Fisher–Yates: only the first k positions are needed.
  const a = items.slice();
  for (let i = 0; i < k; i++) {
    const j = i + randInt(a.length - i, rng);
    const t = a[i]!;
    a[i] = a[j]!;
    a[j] = t;
  }
  return a.slice(0, k);
}

/** Pick an index with probability proportional to integer weights. */
export function weightedIndex(weights: readonly number[], rng: U32Source = cryptoU32): number {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return randInt(weights.length, rng);
  let r = randInt(total, rng);
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i]!;
    if (r < 0) return i;
  }
  return weights.length - 1;
}

/** k distinct indices, weighted, without replacement. */
export function weightedSample(weights: readonly number[], k: number, rng: U32Source = cryptoU32): number[] {
  const w = weights.slice();
  const out: number[] = [];
  for (let j = 0; j < k; j++) {
    const i = weightedIndex(w, rng);
    out.push(i);
    w[i] = 0;
  }
  return out;
}

/** Short random id for user-created data (not security sensitive, just unique). */
export function randomId(prefix = ''): string {
  const alphabet = '0123456789abcdefghijklmnopqrstuvwxyz';
  let s = prefix;
  for (let i = 0; i < 10; i++) s += alphabet[randInt(alphabet.length)];
  return s;
}
