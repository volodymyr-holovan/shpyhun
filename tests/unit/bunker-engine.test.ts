/**
 * «Бункер» engine (src/games/bunker/logic/engine.ts) and the offline wrapper (offline.ts): every
 * transition, reveals per round, votes, ties, zero ballots, the lot, the undo window, leaving and
 * skipping, the reload table (§2.14) and the state parser (persist.ts), fuzzed.
 */
import { describe, expect, it } from 'vitest';
import { buildPool, deal } from '../../src/games/bunker/logic/deal';
import {
  afterExclusion,
  CAT,
  committed,
  countBallots,
  drawLot,
  endTurn,
  exclude,
  exclusionsLeft,
  finaleNext,
  finaleSteps,
  finishNow,
  hiddenCats,
  inCount,
  isPublic,
  leave,
  leader,
  nextRound,
  openVote,
  openWord,
  pickLot,
  recordTally,
  recount,
  reveal,
  revealsDue,
  revote,
  settle,
  skipTurn,
  startCircle,
  startDeal,
  startGame,
  undoExclude,
  zeroBallots,
  type BunkerGame,
} from '../../src/games/bunker/logic/engine';
import {
  auditCounts,
  circleStart,
  createOffline,
  dealHide,
  dealOpen,
  dealPass,
  playerLeft,
  recheck,
  resume,
  turnCommit,
  turnHide,
  turnNext,
  turnOpen,
  type OfflineState,
} from '../../src/games/bunker/logic/offline';
import { parseGame, parseOfflineState } from '../../src/games/bunker/logic/persist';
import { UNDO_MS, type PlanKind } from '../../src/games/bunker/logic/rules';
import { BASE, body, seeded } from './bunker-helpers';

const POOL = buildPool([BASE]);

function dealt(n: number, kind: PlanKind = n <= 6 ? 'quick' : 'full', seed = 1): BunkerGame {
  return deal({ n, kind, pool: POOL, body, rng: seeded(seed) }).game;
}

/** Past the deal, at round 1's start. */
const started = (n: number, kind?: PlanKind) => startGame(startDeal(dealt(n, kind)));

/** Run a whole round's circle: each speaker reveals their first hidden traits as due. */
function circle(g: BunkerGame): BunkerGame {
  g = startCircle(g);
  while (g.phase === 'turn') {
    const due = revealsDue(g, g.turn);
    if (due > 0) g = reveal(g, g.turn, hiddenCats(g, g.turn).slice(0, due));
    g = endTurn(g);
  }
  return g;
}

/** Excludes `seat` with a clean count and commits it. */
function voteOut(g: BunkerGame, seat: number, now = 0): BunkerGame {
  if (g.phase === 'discussion' && g.out.some((o) => o?.why === 'vote')) g = openWord(g);
  if (g.phase !== 'vote') g = openVote(g);
  expect(g.phase).toBe('vote');
  g = recordTally(g, g.vote!.cand.map((s) => (s === seat ? 3 : 0)));
  g = exclude(g, seat, now);
  expect(g.phase).toBe('excluded');
  return settle(g, now + UNDO_MS);
}

describe('transitions and rounds', () => {
  it('runs briefing → deal → round 1 and rejects out-of-phase steps with the same object', () => {
    const g = dealt(6);
    expect(g.phase).toBe('briefing');
    expect(startGame(g)).toBe(g);
    expect(startCircle(g)).toBe(g);
    const d = startDeal(g);
    expect(d.phase).toBe('deal');
    const r1 = startGame(d);
    expect(r1).toMatchObject({ phase: 'roundStart', round: 1, starter: 0, featShown: 2 });
  });

  it('round 1 opens each profession on its own, with no picker', () => {
    let g = startCircle(started(5));
    expect(g.phase).toBe('turn');
    expect(revealsDue(g, g.turn)).toBe(0);
    expect(isPublic(g, 0, CAT.profession)).toBe(true);
    expect(isPublic(g, 1, CAT.profession)).toBe(false);
    expect(reveal(g, 0, [1])).toBe(g);
    while (g.phase === 'turn') g = endTurn(g);
    expect(g.phase).toBe('discussion');
    expect(g.shown.every((row) => row[CAT.profession] === 1 && row.slice(1).every((r) => r === 0))).toBe(true);
  });

  it('reveals the right number per round and keeps one trait hidden (quick: 1/2/2, full: 1/1/1/1/1)', () => {
    for (const [n, kind] of [[6, 'quick'], [8, 'full']] as const) {
      let g = started(n, kind);
      for (;;) {
        const round = g.round;
        g = circle(g);
        // Counts per round (the precise schedule).
        const expected = kind === 'quick' ? [1, 3, 5][round - 1] : round;
        for (let s = 0; s < n; s++) if (g.out[s] === null) expect(g.shown[s]!.filter((r) => r > 0).length).toBe(expected);
        while (exclusionsLeft(g) > 0 && (g.phase === 'discussion' || g.phase === 'vote')) {
          const victim = g.out.findIndex((o) => o === null);
          g = voteOut(g, victim);
          if (g.phase === 'excluded') g = afterExclusion(g);
        }
        if (g.phase === 'discussion') g = nextRound(g);
        if (g.phase === 'finale') break;
        expect(g.phase).toBe('roundStart');
      }
      expect(inCount(g)).toBe(Math.floor(n / 2));
      for (let s = 0; s < n; s++) if (g.out[s] === null) expect(hiddenCats(g, s)).toHaveLength(1);
    }
  });

  it('rejects a wrong count, a revealed or unknown trait, a repeat, and a non-speaker', () => {
    let g = circle(started(5));
    g = nextRound(g);
    g = startCircle(g);
    const s = g.turn;
    expect(revealsDue(g, s)).toBe(2);
    expect(reveal(g, s, [1])).toBe(g);
    expect(reveal(g, s, [0, 1])).toBe(g); // the profession is already public
    expect(reveal(g, s, [1, 1])).toBe(g);
    expect(reveal(g, s, [1, 9])).toBe(g);
    expect(reveal(g, (s + 1) % 5, [1, 2])).toBe(g);
    const r = reveal(g, s, [1, 2]);
    expect(r.shown[s]!.slice(1, 3)).toEqual([2, 2]);
    expect(reveal(r, s, [3, 4])).toBe(r);
  });

  it('a skipped turn reveals nothing', () => {
    let g = nextRound(circle(started(5)));
    g = startCircle(g);
    const s = g.turn;
    g = skipTurn(g);
    expect(g.shown[s]!.filter((r) => r > 0)).toHaveLength(1);
    expect(g.turn).not.toBe(s);
  });

  it('never votes in round 1', () => {
    const g = circle(started(8, 'full'));
    expect(exclusionsLeft(g)).toBe(0);
    expect(openVote(g)).toBe(g);
    expect(openWord(g)).toBe(g);
  });
});

describe('votes, ties, lot and undo', () => {
  /** N = 7, full: one exclusion per round from round 2. Round 2's discussion. */
  const atVote = () => {
    let g = nextRound(circle(started(7, 'full')));
    g = circle(g);
    expect(g.round).toBe(2);
    return g;
  };

  it('starts round 2 one seat on, with one new feature', () => {
    const g = nextRound(circle(started(7, 'full')));
    expect(g).toMatchObject({ round: 2, starter: 1, featShown: 2, phase: 'roundStart' });
  });

  it('everyone still in is a candidate; the excluded keep voting; self-votes count for nobody', () => {
    let g = voteOut(atVote(), 3);
    g = afterExclusion(g);
    expect(g.phase).toBe('roundStart');
    g = circle(g);
    expect(openVote(g)).toBe(g); // someone is out: the word comes first
    g = openWord(g);
    expect(g.phase).toBe('word');
    g = openVote(g);
    expect(g.vote!.cand).not.toContain(3);
    const tally = countBallots(g, [[3, 0], [0, 0], [1, 0], [2, 1], [99, 0]]);
    expect(tally[g.vote!.cand.indexOf(0)]).toBe(2); // seat 3 (out) votes; seat 0's self-vote and an unknown seat do not
    expect(tally[g.vote!.cand.indexOf(1)]).toBe(1);
  });

  it('a tie: defence → re-vote among the tied → still tied → the lot, written before the exclusion', () => {
    let g = openVote(atVote());
    const cand = g.vote!.cand;
    g = recordTally(g, cand.map((s) => (s === 2 || s === 5 ? 3 : 0)));
    expect(g.phase).toBe('tie');
    expect(g.vote!.tie).toEqual([2, 5]);
    expect(drawLot(g, 2)).toBe(g); // no lot before the re-vote
    expect(exclude(g, 2, 0)).toBe(g); // a tie excludes only by lot
    g = revote(g);
    expect(g).toMatchObject({ phase: 'vote', vote: { k: 1, cand: [2, 5] } });
    g = recordTally(g, [2, 2]);
    expect(g.phase).toBe('tie');
    const pick = pickLot(g, seeded(7))!;
    expect([2, 5]).toContain(pick);
    expect(drawLot(g, 4)).toBe(g);
    g = drawLot(g, pick);
    expect(g.vote!.lot).toBe(pick);
    expect(drawLot(g, pick)).toBe(g); // drawn once
    // The lot survives a save and reload before it is acted on.
    expect(parseGame(JSON.parse(JSON.stringify(g)))!.vote!.lot).toBe(pick);
    const other = pick === 2 ? 5 : 2;
    expect(exclude(g, other, 0)).toBe(g);
    g = exclude(g, pick, 0);
    expect(g.phase).toBe('excluded');
  });

  it('ties count only a top of at least 1; missing ballots count for nobody', () => {
    let g = openVote(atVote());
    g = recordTally(g, g.vote!.cand.map(() => 0));
    expect(g.phase).toBe('vote');
    expect(zeroBallots(g.vote)).toBe(true);
    expect(leader(g.vote)).toBeNull();
    // Zero ballots: count again, or pick a player directly.
    const again = recount(g);
    expect(again.vote!.tally).toBeNull();
    expect(exclude(g, 4, 0).phase).toBe('excluded');
    const one = recordTally(again, again.vote!.cand.map((s) => (s === 4 ? 1 : 0)));
    expect(leader(one.vote)).toBe(4);
    expect(one.phase).toBe('vote');
  });

  it('rejects bad counts', () => {
    const g = openVote(atVote());
    expect(recordTally(g, [1, 2])).toBe(g);
    expect(recordTally(g, g.vote!.cand.map(() => -1))).toBe(g);
    expect(recordTally(g, g.vote!.cand.map(() => 0.5))).toBe(g);
  });

  it('undo works inside the window only; settle commits after it', () => {
    let g = openVote(atVote());
    g = exclude(g, 4, 1000);
    expect(g.vote!.pending).toEqual({ seat: 4, until: 1000 + UNDO_MS });
    expect(settle(g, 1000 + UNDO_MS - 1)).toBe(g);
    const undone = undoExclude(g, 1000 + UNDO_MS - 1);
    expect(undone.phase).toBe('vote');
    expect(undone.vote!.pending).toBeNull();
    expect(undoExclude(g, 1000 + UNDO_MS)).toBe(g);
    g = settle(g, 1000 + UNDO_MS);
    expect(committed(g)).toBe(true);
    expect(g.out[4]).toEqual({ r: 2, why: 'vote' });
    expect(undoExclude(g, 0)).toBe(g);
    expect(isPublic(g, 4, CAT.fact)).toBe(true);
  });

  it('two exclusions in a round go vote → excluded → vote', () => {
    // N = 16 quick: 4 and 4.
    let g = nextRound(circle(started(16, 'quick')));
    g = circle(g);
    expect(exclusionsLeft(g)).toBe(4);
    for (let i = 0; i < 4; i++) {
      g = voteOut(g, i * 2);
      g = afterExclusion(g);
      if (i < 3) expect(g.phase).toBe('vote');
    }
    expect(g.phase).toBe('roundStart');
    expect(g.round).toBe(3);
  });

  it('ends in the finale once inCount ≤ places; the finale steps are bounded', () => {
    let g = finishNow(started(6));
    expect(g.phase).toBe('finale');
    for (let i = 0; i < 50; i++) g = finaleNext(g);
    expect(g.finale!.step).toBe(finaleSteps(g) - 1);
    expect(finishNow(dealt(6))).toEqual(dealt(6));
  });
});

describe('leaving and skipping', () => {
  it('a player who leaves on their turn passes it on, and the plan shrinks', () => {
    let g = startCircle(nextRound(circle(started(8, 'full'))));
    const s = g.turn;
    const before = g.plan.slice();
    g = leave(g, s);
    expect(g.out[s]).toEqual({ r: 2, why: 'left' });
    expect(g.turn).not.toBe(s);
    expect(g.plan.reduce((a, b) => a + b, 0)).toBe(before.reduce((a, b) => a + b, 0) - 1);
    expect(isPublic(g, s, CAT.fact)).toBe(true);
    expect(leave(g, s)).toBe(g);
  });

  it('an open vote restarts with fresh counts', () => {
    let g = openVote(circle(nextRound(circle(started(10, 'full')))));
    g = recordTally(g, g.vote!.cand.map((s) => (s === 1 ? 4 : 0)));
    g = leave(g, 7);
    expect(g.phase).toBe('vote');
    expect(g.vote!.tally).toBeNull();
    expect(g.vote!.cand).not.toContain(7);
  });

  it('a tie is re-evaluated without the player who left; one tied player left means a fresh vote', () => {
    let g = openVote(circle(nextRound(circle(started(10, 'full')))));
    g = recordTally(g, g.vote!.cand.map((s) => (s === 1 || s === 2 || s === 3 ? 2 : 0)));
    expect(g.vote!.tie).toEqual([1, 2, 3]);
    g = leave(g, 3);
    expect(g.phase).toBe('tie');
    expect(g.vote!.tie).toEqual([1, 2]);
    g = leave(g, 2);
    expect(g.phase).toBe('vote');
    expect(g.vote!.tally).toBeNull();
    expect(g.vote!.k).toBe(0);
    expect(g.out.every((o) => o === null || o.why === 'left')).toBe(true); // never excluded by default
  });

  it('leaving during a re-vote keeps the re-vote among the rest of the tied', () => {
    let g = openVote(circle(nextRound(circle(started(10, 'full')))));
    g = recordTally(g, g.vote!.cand.map((s) => (s <= 2 ? 2 : 0)));
    g = revote(g);
    g = leave(g, 0);
    expect(g.vote).toMatchObject({ k: 1, cand: [1, 2], tally: null });
  });

  it('a player excluded but leaving inside the undo window voids the exclusion', () => {
    let g = openVote(circle(nextRound(circle(started(10, 'full')))));
    g = exclude(g, 5, 0);
    g = leave(g, 5);
    expect(g.out[5]).toEqual({ r: 2, why: 'left' });
    // The plan is trimmed from the end (round 5), so this round's vote is still due and restarts.
    expect(g.plan).toEqual([0, 0, 1, 1, 1, 1]);
    expect(g.phase).toBe('vote');
    expect(g.vote!.cand).not.toContain(5);
  });

  it('a player out by a vote who leaves stops voting', () => {
    let g = voteOut(circle(nextRound(circle(started(8, 'full')))), 2);
    g = leave(g, 2);
    expect(g.out[2]).toEqual({ r: 2, why: 'left' });
  });

  it('goes to the finale when inCount ≤ places', () => {
    let g = started(4, 'quick');
    g = leave(g, 0);
    expect(g.phase).toBe('roundStart');
    g = leave(g, 1);
    expect(g.phase).toBe('finale');
  });
});

describe('offline wrapper and the reload table (§2.14)', () => {
  const fresh = (n = 5): OfflineState => createOffline(startDeal(dealt(n)), [], 0);
  const roundTrip = (s: OfflineState) => parseOfflineState(JSON.parse(JSON.stringify(s)));

  it('deal: open, hide, re-open is counted, pass moves on; the last pass starts round 1', () => {
    let s = fresh(4);
    expect(dealPass(s)).toBe(s); // the cover cannot pass
    s = dealOpen(s);
    s = dealHide(s);
    s = dealOpen(s);
    expect(s.opens[0]).toBe(1);
    for (let i = 0; i < 4; i++) {
      if (s.dealView === 'cover') s = dealOpen(s);
      s = dealPass(s);
    }
    expect(s.game.phase).toBe('roundStart');
    expect(auditCounts(s)[0]).toBe(1);
  });

  it('resumes an open deal card as A′', () => {
    const s = dealOpen(fresh());
    const r = resume(roundTrip(s)!, 0);
    expect(r.dealView).toBe('hidden');
    expect(r.dealIdx).toBe(0);
  });

  function atTurn(): OfflineState {
    let s = fresh();
    for (let i = 0; i < 5; i++) s = dealPass(dealOpen(s));
    s = circleStart(s);
    expect(s.turnView).toBe('public'); // round 1: public cards only
    while (s.game.phase === 'turn') s = turnNext(s);
    s = { ...s, game: nextRound(s.game) };
    return circleStart(s);
  }

  it('turn cover resumes on the same cover; private resumes as A′ with nothing committed', () => {
    const cover = atTurn();
    expect(cover.turnView).toBe('cover');
    expect(resume(roundTrip(cover)!, 0).turnView).toBe('cover');
    const priv = turnOpen(cover);
    expect(priv.turnView).toBe('private');
    const r = resume(roundTrip(priv)!, 0);
    expect(r.turnView).toBe('hidden');
    expect(r.game.shown[r.game.turn]!.filter((x) => x > 0)).toHaveLength(1);
    const again = turnOpen(r);
    expect(again.turnView).toBe('private');
    expect(again.checks[r.game.turn]).toBe(1);
  });

  it('a committed turn resumes only on its public card, never in the picker', () => {
    let s = turnOpen(atTurn());
    const turn = s.game.turn;
    expect(turnNext(s)).toBe(s); // a turn cannot be left from the picker
    s = turnCommit(s, hiddenCats(s.game, turn).slice(0, revealsDue(s.game, turn)));
    expect(s.turnView).toBe('public');
    const r = resume(roundTrip(s)!, 0);
    expect(r.turnView).toBe('public');
    expect(turnOpen(r)).toBe(r);
    expect(turnHide(r)).toBe(r);
    // A tampered save that would reopen the picker after a commit is rejected.
    expect(parseOfflineState({ ...JSON.parse(JSON.stringify(s)), turnView: 'private' })).toBeNull();
    const next = turnNext(r);
    expect(next.game.turn).not.toBe(turn);
    expect(next.turnView).toBe('cover');
  });

  it('vote counts and the undo window survive a reload; an expired window commits', () => {
    let g = openVote(circle(nextRound(circle(started(7, 'full')))));
    g = recordTally(g, g.vote!.cand.map((s) => (s === 3 ? 2 : 1)));
    const s = { ...createOffline(g, [], 0), dealIdx: 6 };
    expect(roundTrip(s)!.game.vote!.tally).toEqual(g.vote!.tally);
    const pending = { ...s, game: exclude(g, 3, 10_000) };
    const early = resume(roundTrip(pending)!, 12_000);
    expect(committed(early.game)).toBe(false);
    expect(early.game.vote!.pending!.until - 12_000).toBe(3000);
    const late = resume(roundTrip(pending)!, 10_000 + UNDO_MS);
    expect(committed(late.game)).toBe(true);
  });

  it('«Гравець пішов» on the speaker starts the next speaker on their cover; re-checks are counted', () => {
    let s = turnOpen(atTurn());
    s = turnHide(s);
    const turn = s.game.turn;
    s = playerLeft(s, turn);
    expect(s.game.turn).not.toBe(turn);
    expect(s.turnView).toBe('cover');
    s = recheck(recheck(s, 2), 2);
    expect(s.checks[2]).toBe(2);
    expect(recheck(s, 99)).toBe(s);
  });
});

describe('the state parser', () => {
  const states: OfflineState[] = [];
  let g = startDeal(dealt(9, 'full', 3));
  states.push(createOffline(g, ['Оля'], 1));
  g = circle(startGame(g));
  states.push(createOffline(g, [], 1));
  g = openVote(circle(nextRound(g)));
  states.push(createOffline(g, [], 1));

  it('accepts its own output and returns a copy', () => {
    for (const s of states) {
      const p = parseOfflineState(JSON.parse(JSON.stringify(s)));
      expect(p).toEqual(s);
    }
  });

  it('rejects corrupt or partial state (fuzzed), never half-loading it', () => {
    const rng = seeded(42);
    const mutate = (v: unknown, depth: number): unknown => {
      if (Array.isArray(v)) {
        const a = v.slice();
        if (a.length && rng() % 3 === 0) a.splice(rng() % a.length, 1);
        else if (a.length) a[rng() % a.length] = mutate(a[rng() % a.length], depth + 1);
        else a.push(1);
        return a;
      }
      if (v && typeof v === 'object') {
        const o = { ...(v as Record<string, unknown>) };
        const keys = Object.keys(o);
        const k = keys[rng() % keys.length]!;
        if (rng() % 4 === 0) delete o[k];
        else o[k] = mutate(o[k], depth + 1);
        return o;
      }
      const junk = [null, -1, 1e9, 'x', '', true, {}, [], 0.5, 17];
      return junk[rng() % junk.length];
    };
    let rejected = 0;
    for (let i = 0; i < 3000; i++) {
      const base = JSON.parse(JSON.stringify(states[i % states.length]));
      const bad = mutate(base, 0);
      let p: OfflineState | null = null;
      expect(() => (p = parseOfflineState(bad))).not.toThrow();
      if (p === null) rejected++;
      else expect(parseOfflineState(JSON.parse(JSON.stringify(p)))).toEqual(p); // whatever is accepted is self-consistent
    }
    expect(rejected).toBeGreaterThan(2000);
    for (const junk of [null, 1, 'x', [], {}, { game: null }]) expect(parseOfflineState(junk)).toBeNull();
  });
});
