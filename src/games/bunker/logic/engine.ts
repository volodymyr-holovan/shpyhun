/**
 * «Бункер» engine (docs/concepts/09-bunker.md §1, §2, §4): the shared game state and every
 * transition, as pure functions over a serialisable value. The only random step (the lot) takes its
 * pick as an argument, so online `apply` stays pure.
 *
 * A transition that does not fit the current state returns the same object, unchanged; callers
 * (the offline store and the online rules) can compare by identity.
 *
 * Phases: briefing → deal → roundStart → turn → discussion ⇄ vote → (tie) → excluded → … → finale.
 * `excluded` has two halves: named («№ 5 вибуває», can still be taken back) and settled (the dossier is open).
 * Seats are 0-based; rounds are 1-based; `shown[seat][cat]` is the round a trait was revealed (0 = hidden).
 */
import { randInt, type U32Source, cryptoU32 } from '../../../core/logic/random';
import {
  exclusionsIn,
  featuresThrough,
  nextSpeaker,
  nextStarter,
  replan,
  revealsIn,
  speakingOrder,
  THREATS,
} from './rules';

export type Sex = 'm' | 'f';

/** Category indexes in dossier order. */
export const CAT = { profession: 0, body: 1, health: 2, hobby: 3, baggage: 4, fact: 5 } as const;

export type Phase = 'briefing' | 'deal' | 'roundStart' | 'turn' | 'discussion' | 'vote' | 'tie' | 'excluded' | 'finale';
export const PHASES: readonly Phase[] = ['briefing', 'deal', 'roundStart', 'turn', 'discussion', 'vote', 'tie', 'excluded', 'finale'];

export interface Out {
  /** The round the player went out in. */
  r: number;
  why: 'vote' | 'left';
}

export interface Vote {
  /** 0: the vote among everyone still in; 1: the re-vote among the tied. */
  k: 0 | 1;
  /** Candidates (seats still in). */
  cand: number[];
  /** Hands or ballots per candidate (aligned with `cand`), once counted. */
  tally: number[] | null;
  /** Seats sharing the top count (≥ 1), when two or more do. */
  tie: number[] | null;
  /** The lot, written before it is shown. */
  lot: number | null;
  /** The player named to go out; settled once `out[seat]` is set. */
  pending: { seat: number } | null;
}

/** Who takes a threat on: a seat, nobody (NOBODY), or not said yet (null). */
export type Took = number | null;
export const NOBODY = -1;

export interface Finale {
  step: number;
  /** One answer per threat. The app records it for the story and never judges it. */
  took: Took[];
}

export interface BunkerGame {
  v: 1;
  n: number;
  places: number;
  /** plan[round] = exclusions planned in that round; plan.length − 1 = rounds. */
  plan: number[];
  cat: { title: string; text: string; years: number };
  feat: string[];
  featShown: number;
  threat: string[];
  sex: Sex[];
  /** Per seat: the six frozen texts in category order. */
  d: string[][];
  /** Per seat: the round each trait was revealed in, 0 = hidden. */
  shown: number[][];
  /** Per seat: null while in. */
  out: (Out | null)[];
  round: number;
  starter: number;
  turn: number;
  phase: Phase;
  vote: Vote | null;
  finale: Finale | null;
}

/* ─────────────────────────── Queries ─────────────────────────── */

export const roundsOf = (g: BunkerGame): number => g.plan.length - 1;
export const isIn = (g: BunkerGame, seat: number): boolean => g.out[seat] === null;
export const inSeats = (g: BunkerGame): number[] => g.out.flatMap((o, s) => (o === null ? [s] : []));
export const inCount = (g: BunkerGame): number => g.out.filter((o) => o === null).length;
/** Players who vote: everyone except those who left. */
export const voters = (g: BunkerGame): number[] => g.out.flatMap((o, s) => (o?.why === 'left' ? [] : [s]));
export const doneThisRound = (g: BunkerGame): number => g.out.filter((o) => o?.why === 'vote' && o.r === g.round).length;
/** Exclusions still due in this round. */
export const exclusionsLeft = (g: BunkerGame): number => Math.max(0, exclusionsIn(g.plan, g.round) - doneThisRound(g));
export const hiddenCats = (g: BunkerGame, seat: number): number[] => (g.shown[seat] ?? []).flatMap((r, c) => (r === 0 ? [c] : []));
/** A trait is public when it was revealed or its owner is out. */
export const isPublic = (g: BunkerGame, seat: number, cat: number): boolean => g.out[seat] !== null || (g.shown[seat]?.[cat] ?? 0) > 0;
export const revealedThisRound = (g: BunkerGame, seat: number): boolean => (g.shown[seat] ?? []).some((r) => r === g.round);

/** Traits the speaker reveals this round: none in round 1 (the profession opens on its own); one always stays hidden. */
export function revealsDue(g: BunkerGame, seat: number): number {
  if (g.round <= 1) return 0;
  return Math.max(0, Math.min(revealsIn(g.round, roundsOf(g)), hiddenCats(g, seat).length - 1));
}

/** The exclusion is settled (its dossier is open). */
export const committed = (g: BunkerGame): boolean => g.vote?.pending != null && g.out[g.vote.pending.seat] !== null;

/** Steps of the staged finale: the survivors, each survivor's last trait, the threats, the story. */
export const finaleSteps = (g: BunkerGame): number => 1 + inCount(g) + THREATS + 1;

export type FinaleScene = { k: 'in' } | { k: 'last'; seat: number } | { k: 'threat'; i: number } | { k: 'story' };

/** What the finale shows now. */
export function finaleScene(g: BunkerGame): FinaleScene {
  const step = g.finale?.step ?? 0;
  const ins = inSeats(g);
  if (step <= 0) return { k: 'in' };
  if (step <= ins.length) return { k: 'last', seat: ins[step - 1]! };
  if (step <= ins.length + THREATS) return { k: 'threat', i: step - ins.length - 1 };
  return { k: 'story' };
}

/* ─────────────────────────── Helpers ─────────────────────────── */

const clone = (g: BunkerGame): BunkerGame => ({
  ...g,
  plan: g.plan.slice(),
  feat: g.feat.slice(),
  threat: g.threat.slice(),
  sex: g.sex.slice(),
  d: g.d.map((x) => x.slice()),
  shown: g.shown.map((x) => x.slice()),
  out: g.out.map((o) => (o ? { ...o } : null)),
  cat: { ...g.cat },
  vote: g.vote ? { ...g.vote, cand: g.vote.cand.slice(), tally: g.vote.tally?.slice() ?? null, tie: g.vote.tie?.slice() ?? null, pending: g.vote.pending ? { ...g.vote.pending } : null } : null,
  finale: g.finale ? { ...g.finale, took: g.finale.took.slice() } : null,
});

const validSeat = (g: BunkerGame, s: unknown): s is number => typeof s === 'number' && Number.isInteger(s) && s >= 0 && s < g.n;
const freshVote = (g: BunkerGame, k: 0 | 1 = 0, cand: number[] = inSeats(g)): Vote => ({ k, cand, tally: null, tie: null, lot: null, pending: null });

/** Mark the profession of a round-1 speaker public. */
function speak(g: BunkerGame, seat: number): void {
  g.turn = seat;
  if (g.round === 1 && g.shown[seat]![CAT.profession] === 0) g.shown[seat]![CAT.profession] = 1;
}

function toFinale(g: BunkerGame): BunkerGame {
  g.phase = 'finale';
  g.vote = null;
  g.finale = { step: 0, took: new Array<Took>(THREATS).fill(null) };
  return g;
}

function enterRound(g: BunkerGame, round: number): BunkerGame {
  g.starter = round === 1 ? (inSeats(g)[0] ?? 0) : nextStarter(g.n, g.starter, (s) => isIn(g, s));
  g.round = round;
  g.turn = g.starter;
  g.featShown = Math.min(g.feat.length, featuresThrough(round, roundsOf(g)));
  g.vote = null;
  g.phase = 'roundStart';
  return g;
}

/** After the last vote of a round: the next round, or the finale. */
function afterRound(g: BunkerGame): BunkerGame {
  if (inCount(g) <= g.places || g.round >= roundsOf(g)) return toFinale(g);
  return enterRound(g, g.round + 1);
}

/* ─────────────────────────── Transitions ─────────────────────────── */

/** Briefing → the deal. */
export function startDeal(g: BunkerGame): BunkerGame {
  if (g.phase !== 'briefing') return g;
  return { ...g, phase: 'deal' };
}

/** Everyone has their dossier → round 1. */
export function startGame(g: BunkerGame): BunkerGame {
  if (g.phase !== 'deal') return g;
  return enterRound(clone(g), 1);
}

/** Round start → the reveal circle, from the starter. */
export function startCircle(g: BunkerGame): BunkerGame {
  if (g.phase !== 'roundStart') return g;
  const n = clone(g);
  const order = speakingOrder(n.n, n.starter, (s) => isIn(n, s));
  if (order.length === 0) return toFinale(n);
  n.phase = 'turn';
  speak(n, order[0]!);
  return n;
}

/** The speaker reveals exactly `revealsDue` hidden traits (round 2 on). */
export function reveal(g: BunkerGame, seat: number, cats: readonly number[]): BunkerGame {
  if (g.phase !== 'turn' || seat !== g.turn || !isIn(g, seat) || revealedThisRound(g, seat)) return g;
  const due = revealsDue(g, seat);
  if (due === 0 || !Array.isArray(cats) || cats.length !== due) return g;
  const hidden = hiddenCats(g, seat);
  if (new Set(cats).size !== cats.length || !cats.every((c) => Number.isInteger(c) && hidden.includes(c))) return g;
  const n = clone(g);
  for (const c of cats) n.shown[seat]![c] = n.round;
  return n;
}

/** The speaker is done (or the turn is skipped): the next speaker, or the discussion. */
export function endTurn(g: BunkerGame): BunkerGame {
  if (g.phase !== 'turn') return g;
  const n = clone(g);
  const next = nextSpeaker(n.n, n.starter, n.turn, (s) => isIn(n, s));
  if (next === null) n.phase = 'discussion';
  else speak(n, next);
  return n;
}

/** «Пропустити хід»: nothing is revealed this round for that player. */
export const skipTurn = endTurn;

/** Open a vote: from the discussion, or after a settled exclusion with another due. */
export function openVote(g: BunkerGame): BunkerGame {
  if (exclusionsLeft(g) === 0) return g;
  if (g.phase !== 'discussion' && !(g.phase === 'excluded' && committed(g))) return g;
  return { ...g, phase: 'vote', vote: freshVote(g) };
}

/**
 * «Назад до обговорення»: the vote was opened too early, or the counts started a new argument. The
 * vote is dropped and stays due. Once the lot is drawn there is no way back: it would undo the lot.
 */
export function backToTalk(g: BunkerGame): BunkerGame {
  if (g.phase !== 'vote' && !(g.phase === 'tie' && g.vote?.lot === null)) return g;
  return { ...g, phase: 'discussion', vote: null };
}

/** Is this a tie: two or more candidates share the top count, and it is at least 1. */
export function tiedSeats(cand: readonly number[], tally: readonly number[]): number[] | null {
  const top = Math.max(0, ...tally);
  if (top < 1) return null;
  const tied = cand.filter((_, i) => tally[i] === top);
  return tied.length >= 2 ? tied : null;
}

/** Zero ballots: everyone abstained or nobody was there. */
export const zeroBallots = (v: Vote | null): boolean => !!v?.tally && v.tally.every((x) => x === 0);

/** The single top candidate of a counted vote, or null. */
export function leader(v: Vote | null): number | null {
  if (!v?.tally) return null;
  const top = Math.max(0, ...v.tally);
  if (top < 1) return null;
  const at = v.cand.filter((_, i) => v.tally![i] === top);
  return at.length === 1 ? at[0]! : null;
}

/** Record the counts (hands offline, ballots online). A tie moves to the tie phase. */
export function recordTally(g: BunkerGame, tally: readonly number[]): BunkerGame {
  if (g.phase !== 'vote' || !g.vote || g.vote.pending) return g;
  if (!Array.isArray(tally) || tally.length !== g.vote.cand.length) return g;
  if (!tally.every((x) => Number.isInteger(x) && x >= 0 && x <= 99)) return g;
  const n = clone(g);
  const v = n.vote!;
  v.tally = tally.slice();
  v.tie = tiedSeats(v.cand, v.tally);
  v.lot = null;
  if (v.tie) n.phase = 'tie';
  return n;
}

/**
 * Reduce ballots to counts: `ballots` maps a voter seat to a target seat. Voters who left, self-votes
 * and targets that are not candidates count for nobody; a missing ballot counts for nobody.
 */
export function countBallots(g: BunkerGame, ballots: ReadonlyArray<readonly [voter: number, target: number]>): number[] {
  const cand = g.vote?.cand ?? [];
  const tally = cand.map(() => 0);
  const can = new Set(voters(g));
  const seen = new Set<number>();
  for (const [voter, target] of ballots) {
    if (!can.has(voter) || seen.has(voter) || voter === target) continue;
    const i = cand.indexOf(target);
    if (i < 0) continue;
    seen.add(voter);
    tally[i]!++;
  }
  return tally;
}

/** «Рахую ще раз»: the same vote with fresh counts (after zero ballots, or a miscount). */
export function recount(g: BunkerGame): BunkerGame {
  if (g.phase !== 'vote' || !g.vote || g.vote.pending || !g.vote.tally) return g;
  const n = clone(g);
  n.vote!.tally = null;
  n.vote!.tie = null;
  return n;
}

/** «Ще раз»: re-vote among the tied players only. */
export function revote(g: BunkerGame): BunkerGame {
  if (g.phase !== 'tie' || !g.vote?.tie || g.vote.k !== 0) return g;
  return { ...g, phase: 'vote', vote: freshVote(g, 1, g.vote.tie.slice()) };
}

/** Draw the lot uniformly among the tied (offline; online the admin's device picks and sends the seat). */
export function pickLot(g: BunkerGame, rng: U32Source = cryptoU32): number | null {
  const tie = g.vote?.tie;
  return tie && tie.length > 0 ? tie[randInt(tie.length, rng)]! : null;
}

/** «Тягнути жереб»: record the lot after a re-vote stayed tied. Written before it is shown. */
export function drawLot(g: BunkerGame, seat: number): BunkerGame {
  if (g.phase !== 'tie' || !g.vote?.tie || g.vote.k !== 1 || g.vote.lot !== null || !g.vote.tie.includes(seat)) return g;
  const n = clone(g);
  n.vote!.lot = seat;
  return n;
}

/**
 * Name the player who goes out: «№ 5 вибуває». Nothing is final until `settle`. In a vote, any
 * candidate the holder picks; in a tie, only the lot.
 */
export function exclude(g: BunkerGame, seat: number): BunkerGame {
  if (!g.vote || g.vote.pending || !validSeat(g, seat) || !isIn(g, seat) || !g.vote.cand.includes(seat)) return g;
  if (g.phase === 'tie' ? g.vote.lot !== seat : g.phase !== 'vote') return g;
  const n = clone(g);
  n.vote!.pending = { seat };
  n.phase = 'excluded';
  return n;
}

/** «Скасувати», for as long as the dossier is closed: back to the vote (or the tie, with its lot). */
export function undoExclude(g: BunkerGame): BunkerGame {
  if (g.phase !== 'excluded' || !g.vote?.pending || committed(g)) return g;
  const n = clone(g);
  n.vote!.pending = null;
  n.phase = n.vote!.tie && n.vote!.lot !== null ? 'tie' : 'vote';
  return n;
}

/** «Відкрити досьє»: the exclusion is settled and everything of theirs is public. */
export function settle(g: BunkerGame): BunkerGame {
  if (g.phase !== 'excluded' || !g.vote?.pending || committed(g)) return g;
  const n = clone(g);
  n.out[n.vote!.pending!.seat] = { r: n.round, why: 'vote' };
  return n;
}

/** After a settled exclusion: the next vote of this round, the next round, or the finale. */
export function afterExclusion(g: BunkerGame): BunkerGame {
  if (g.phase !== 'excluded' || !committed(g)) return g;
  if (exclusionsLeft(g) > 0 && inCount(g) > g.places) return openVote(g);
  return afterRound(clone(g));
}

/** «Наступний раунд» from a discussion without a vote due. */
export function nextRound(g: BunkerGame): BunkerGame {
  if (g.phase !== 'discussion' || exclusionsLeft(g) > 0) return g;
  return afterRound(clone(g));
}

/** «Завершити зараз» (after a confirmation): straight to the finale. An exclusion that is not settled is dropped. */
export function finishNow(g: BunkerGame): BunkerGame {
  if (g.phase === 'briefing' || g.phase === 'deal' || g.phase === 'finale') return g;
  return toFinale(clone(g));
}

/** One step on in the staged finale. */
export function finaleNext(g: BunkerGame): BunkerGame {
  if (g.phase !== 'finale' || !g.finale || g.finale.step >= finaleSteps(g) - 1) return g;
  return { ...g, finale: { ...g.finale, step: g.finale.step + 1 } };
}

/** «Хто береться?»: record who takes the threat on screen on, that nobody does, or (null) take the answer back. */
export function takeThreat(g: BunkerGame, who: Took): BunkerGame {
  const at = finaleScene(g);
  if (g.phase !== 'finale' || !g.finale || at.k !== 'threat' || g.finale.took[at.i] === who) return g;
  if (who !== null && who !== NOBODY && !(validSeat(g, who) && isIn(g, who))) return g;
  return { ...g, finale: { ...g.finale, took: g.finale.took.map((x, i) => (i === at.i ? who : x)) } };
}

/**
 * «Гравець пішов» (offline) or a kicked member (online): the dossier opens as `left`, the player
 * stops voting, the plan is recomputed, and the game in progress adjusts (§2.13).
 */
export function leave(g: BunkerGame, seat: number): BunkerGame {
  if (g.phase === 'briefing' || g.phase === 'deal' || g.phase === 'finale' || !validSeat(g, seat)) return g;
  const was = g.out[seat]!;
  if (was?.why === 'left') return g;
  const n = clone(g);
  if (was) {
    // Already out by a vote: they only stop voting. Counts already taken stay as they are.
    n.out[seat] = { r: was.r, why: 'left' };
    return n;
  }
  const pendingSeat = n.phase === 'excluded' && n.vote?.pending && !committed(n) ? n.vote.pending.seat : null;
  n.out[seat] = { r: n.round, why: 'left' };
  n.plan = replan(n.plan, inCount(n), n.n, n.round, doneThisRound(n));
  if (inCount(n) <= n.places) return toFinale(n);

  switch (n.phase) {
    case 'turn':
      if (n.turn === seat) {
        const next = nextSpeaker(n.n, n.starter, seat, (s) => isIn(n, s));
        if (next === null) n.phase = 'discussion';
        else speak(n, next);
      }
      break;
    case 'vote':
    case 'tie': {
      if (exclusionsLeft(n) === 0) {
        n.vote = null;
        n.phase = 'discussion';
        break;
      }
      const v = n.vote!;
      const tied = v.k === 1 ? v.cand : v.tie;
      if (tied && tied.includes(seat)) {
        // A tie is re-evaluated without them; one tied player left means a fresh vote, never a default exclusion.
        const rest = tied.filter((s) => s !== seat);
        if (rest.length >= 2 && v.k === 1) n.vote = freshVote(n, 1, rest);
        else if (rest.length >= 2) {
          v.cand = v.cand.filter((s) => s !== seat);
          v.tally = v.tally ? v.tally.filter((_, i) => g.vote!.cand[i] !== seat) : null;
          v.tie = rest;
          if (v.lot === seat) v.lot = null;
        } else {
          n.vote = freshVote(n);
          n.phase = 'vote';
        }
      } else if (n.phase === 'vote') {
        // An open vote restarts with fresh counts (k stays: a re-vote stays among the tied).
        n.vote = v.k === 1 ? freshVote(n, 1, v.cand) : freshVote(n);
      } else {
        // A tie the player was not part of stands; they are no longer a candidate.
        const i = v.cand.indexOf(seat);
        if (i >= 0) {
          v.cand.splice(i, 1);
          v.tally?.splice(i, 1);
        }
      }
      break;
    }
    case 'excluded':
      if (pendingSeat === seat) {
        // They left before the dossier was opened: the exclusion is void, the plan already counts them.
        n.vote = null;
        if (exclusionsLeft(n) > 0) {
          n.vote = freshVote(n);
          n.phase = 'vote';
        } else n.phase = 'discussion';
      } else if (pendingSeat !== null) {
        // «Скасувати» leads back to this vote: whoever left is nobody's candidate in it any more.
        const v = n.vote!;
        const i = v.cand.indexOf(seat);
        if (i >= 0) {
          v.cand.splice(i, 1);
          v.tally?.splice(i, 1);
        }
        if (v.tie) v.tie = v.tie.filter((s) => s !== seat);
        if (v.lot === null && v.cand.length < 2) n.vote = { ...freshVote(n), pending: { seat: pendingSeat } };
      }
      break;
    default:
      break;
  }
  return n;
}
