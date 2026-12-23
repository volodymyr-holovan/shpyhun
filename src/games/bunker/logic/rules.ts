/**
 * «Бункер» rules as pure numbers (docs/concepts/09-bunker.md §1): places, the round plan, the
 * exclusion plan, reveals per round, features per round, replanning and the speaking order.
 * Rounds are 1-based; `plan[round]` is the number of exclusions planned in that round (plan[0] is unused).
 */

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 16;
/** Traits in a dossier; one stays hidden until exclusion or the finale. */
export const TRAITS = 6;
/** Traits revealed over a whole game: the profession in round 1, then 4 more. */
export const REVEALS_TOTAL = 5;
/** Bunker features shown over a game (one per round in the full game, 2/2/1 in the quick one). */
export const FEATURES_TOTAL = 5;
export const THREATS = 2;
export type PlanKind = 'quick' | 'full';

export const ROUNDS: Record<PlanKind, number> = { quick: 3, full: 5 };

/** Places in the bunker: ⌊N/2⌋. */
export const places = (n: number): number => Math.floor(n / 2);

/** Exclusions over the game: N − ⌊N/2⌋. */
export const exclusionsTotal = (n: number): number => n - places(n);

/** From this many players on, five rounds take too long: every speech is multiplied by the table. */
export const LONG_TABLE = 10;

/** The plan by the table size: five rounds only for 7–9 players, three for a small or a large table. */
export const defaultPlan = (n: number): PlanKind => (n <= 6 || n >= LONG_TABLE ? 'quick' : 'full');

/** A large table that chose the full game by hand is told that it will be long. */
export const isLong = (n: number, kind: PlanKind): boolean => kind === 'full' && n >= LONG_TABLE;

/**
 * Deal E exclusions round-robin over the vote rounds starting from the last: R, R−1, …, 2, R, …
 * Returns an array of length R + 1 (index = round; rounds 0 and 1 hold 0).
 */
export function exclusionPlan(n: number, rounds: number): number[] {
  const plan = new Array<number>(rounds + 1).fill(0);
  if (rounds < 2) return plan;
  const e = exclusionsTotal(n);
  for (let i = 0; i < e; i++) plan[rounds - (i % (rounds - 1))]! += 1;
  return plan;
}

/** Exclusions planned in one round. */
export const exclusionsIn = (plan: readonly number[], round: number): number => plan[round] ?? 0;

/** Rounds that have at least one exclusion planned, in order. */
export const voteRounds = (plan: readonly number[]): number[] => plan.flatMap((k, r) => (r >= 1 && k > 0 ? [r] : []));

/** Traits to reveal in a round: 1 in round 1; ⌊4/(R−1)⌋ later, plus 1 in the first 4 mod (R−1) rounds after round 1. */
export function revealsIn(round: number, rounds: number): number {
  if (round < 1 || round > rounds) return 0;
  if (round === 1) return 1;
  const later = REVEALS_TOTAL - 1;
  const span = rounds - 1;
  return Math.floor(later / span) + (round - 1 <= later % span ? 1 : 0);
}

/** New bunker features shown at the start of a round: 1/1/1/1/1 (full), 2/2/1 (quick). */
export function featuresIn(round: number, rounds: number): number {
  if (round < 1 || round > rounds) return 0;
  return Math.floor(FEATURES_TOTAL / rounds) + (round <= FEATURES_TOTAL % rounds ? 1 : 0);
}

/** Features shown once round `round` has started. */
export function featuresThrough(round: number, rounds: number): number {
  let k = 0;
  for (let r = 1; r <= Math.min(round, rounds); r++) k += featuresIn(r, rounds);
  return k;
}

/**
 * Recompute the plan after a player left (§1.3): the exclusions still to come (the rest of this
 * round, minus `doneThisRound`, plus later rounds) become `inCount − places`, trimmed from the last
 * vote backwards. Past rounds are kept as they were. Never adds exclusions.
 */
export function replan(plan: readonly number[], inCount: number, seats: number, round: number, doneThisRound: number): number[] {
  const next = plan.slice();
  let remaining = 0;
  for (let r = round; r < next.length; r++) remaining += r === round ? Math.max(0, next[r]! - doneThisRound) : next[r]!;
  let excess = remaining - Math.max(0, inCount - places(seats));
  for (let r = next.length - 1; r >= round && excess > 0; r--) {
    const floor = r === round ? doneThisRound : 0;
    const cut = Math.min(excess, next[r]! - floor);
    if (cut > 0) {
      next[r]! -= cut;
      excess -= cut;
    }
  }
  return next;
}

/**
 * Order of speakers in a round: seat order from `starter`, skipping players who are out.
 * `isIn(seat)` tells who is still in.
 */
export function speakingOrder(n: number, starter: number, isIn: (seat: number) => boolean): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const s = (starter + i) % n;
    if (isIn(s)) out.push(s);
  }
  return out;
}

/** The next speaker after `seat` in this round, or null when the circle is complete. */
export function nextSpeaker(n: number, starter: number, seat: number, isIn: (seat: number) => boolean): number | null {
  const pos = (seat - starter + n) % n;
  for (let i = pos + 1; i < n; i++) {
    const s = (starter + i) % n;
    if (isIn(s)) return s;
  }
  return null;
}

/** The first speaker of the next round: one seat on from the previous starter, skipping players who are out. */
export function nextStarter(n: number, prev: number, isIn: (seat: number) => boolean): number {
  for (let i = 1; i <= n; i++) {
    const s = (prev + i) % n;
    if (isIn(s)) return s;
  }
  return prev;
}
