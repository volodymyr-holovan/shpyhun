/**
 * «Бункер» engine (src/games/bunker/logic/engine.ts) and the offline wrapper (offline.ts): every
 * transition, reveals per round, votes, ties, zero ballots, the lot, naming a player and taking it
 * back, the finale's record, leaving and skipping, the clock, the reload table (§2.14) and the state
 * parser (persist.ts), fuzzed, with games saved by 1.5.0.
 */
import { describe, expect, it } from 'vitest';
import { buildPool, deal } from '../../src/games/bunker/logic/deal';
import {
  afterExclusion,
  backToTalk,
  CAT,
  committed,
  countBallots,
  drawLot,
  endTurn,
  exclude,
  exclusionsLeft,
  finaleNext,
  finaleScene,
  finaleSteps,
  finishNow,
  hiddenCats,
  inCount,
  isPublic,
  leave,
  leader,
  nextRound,
  NOBODY,
  openVote,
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
  takeThreat,
  undoExclude,
  zeroBallots,
  type BunkerGame,
} from '../../src/games/bunker/logic/engine';
import {
  auditCounts,
  circleStart,
  CLOCK_MAX,
  clockAdd,
  clockAway,
  clockBack,
  clockEnter,
  clockHold,
  clockLeft,
  clockToggle,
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
import { THREATS, type PlanKind } from '../../src/games/bunker/logic/rules';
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
function voteOut(g: BunkerGame, seat: number): BunkerGame {
  if (g.phase !== 'vote') g = openVote(g);
  expect(g.phase).toBe('vote');
  g = recordTally(g, g.vote!.cand.map((s) => (s === seat ? 3 : 0)));
  g = exclude(g, seat);
  expect(g.phase).toBe('excluded');
  return settle(g);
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
    g = openVote(g); // no step in between, whoever is out
    expect(g.phase).toBe('vote');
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
    expect(exclude(g, 2)).toBe(g); // a tie excludes only by lot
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
    expect(exclude(g, other)).toBe(g);
    expect(backToTalk(g)).toBe(g); // no way back past a lot
    g = exclude(g, pick);
    expect(g.phase).toBe('excluded');
    // Taking it back keeps the lot: it is never drawn a second time.
    g = undoExclude(g);
    expect(g).toMatchObject({ phase: 'tie', vote: { lot: pick } });
    expect(drawLot(g, other)).toBe(g);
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
    expect(exclude(g, 4).phase).toBe('excluded');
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

  it('a named player can be taken back until the dossier opens, however long that takes; then it is final', () => {
    const v = recordTally(openVote(atVote()), [0, 0, 0, 0, 3, 0, 0]);
    let g = exclude(v, 4);
    expect(g.vote!.pending).toEqual({ seat: 4 });
    expect(committed(g)).toBe(false);
    expect(g.out[4]).toBeNull();
    expect(isPublic(g, 4, CAT.fact)).toBe(false); // nothing of theirs is public yet
    expect(afterExclusion(g)).toBe(g); // and the game cannot go on past it
    const undone = undoExclude(g);
    expect(undone).toEqual(v); // back to the same counted vote
    g = settle(g);
    expect(committed(g)).toBe(true);
    expect(g.out[4]).toEqual({ r: 2, why: 'vote' });
    expect(isPublic(g, 4, CAT.fact)).toBe(true);
    expect(undoExclude(g)).toBe(g);
    expect(settle(g)).toBe(g);
    expect(exclude(g, 5)).toBe(g);
  });

  it('back to the discussion: from an open vote, its counts, or a tie; the vote stays due', () => {
    const talk = atVote();
    const open = openVote(talk);
    expect(backToTalk(open)).toEqual(talk);
    const counted = recordTally(open, open.vote!.cand.map((s) => (s === 4 ? 2 : 0)));
    expect(backToTalk(counted)).toEqual(talk);
    const tie = recordTally(open, open.vote!.cand.map((s) => (s === 2 || s === 5 ? 3 : 0)));
    expect(backToTalk(tie)).toEqual(talk);
    expect(backToTalk(revote(tie))).toEqual(talk);
    const back = backToTalk(tie);
    expect(exclusionsLeft(back)).toBe(exclusionsLeft(talk));
    expect(nextRound(back)).toBe(back); // the round cannot be left without its vote
    expect(openVote(back).vote).toMatchObject({ k: 0, tally: null, tie: null });
    // Not from a named player, nor from anywhere else.
    for (const g of [talk, exclude(counted, 4), settle(exclude(counted, 4)), started(6)]) expect(backToTalk(g)).toBe(g);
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

describe('the finale', () => {
  const at = (k: 'in' | 'last' | 'threat' | 'story') => {
    let g = finishNow(started(4));
    while (finaleScene(g).k !== k) g = finaleNext(g);
    return g;
  };

  it('goes survivors → each last card → the threats → the story, with no step of its own for those outside', () => {
    let g = settle(exclude(openVote(circle(nextRound(circle(started(4))))), 1));
    g = finishNow(g);
    const scenes = [finaleScene(g)];
    for (let next = finaleNext(g); next !== g; next = finaleNext(g)) scenes.push(finaleScene((g = next)));
    expect(scenes).toEqual([{ k: 'in' }, { k: 'last', seat: 0 }, { k: 'last', seat: 2 }, { k: 'last', seat: 3 }, { k: 'threat', i: 0 }, { k: 'threat', i: 1 }, { k: 'story' }]);
    expect(scenes).toHaveLength(finaleSteps(g));
  });

  it('records who takes each threat on, nobody, or a changed answer', () => {
    let g = at('threat');
    expect(g.finale!.took).toEqual(new Array(THREATS).fill(null));
    g = takeThreat(g, 2);
    expect(g.finale!.took).toEqual([2, null]);
    expect(takeThreat(g, 2)).toBe(g);
    g = takeThreat(g, 0);
    expect(g.finale!.took).toEqual([0, null]);
    expect(takeThreat(g, null).finale!.took).toEqual([null, null]);
    g = finaleNext(g);
    g = takeThreat(g, NOBODY);
    expect(g.finale!.took).toEqual([0, NOBODY]);
    // The story keeps what was said, and nothing can be said any more.
    const story = finaleNext(g);
    expect(finaleScene(story).k).toBe('story');
    expect(story.finale!.took).toEqual([0, NOBODY]);
    expect(takeThreat(story, 1)).toBe(story);
  });

  it('takes no answer outside a threat, from someone out, or from a seat that is not there', () => {
    for (const k of ['in', 'last', 'story'] as const) expect(takeThreat(at(k), 1)).toEqual(at(k));
    let g = started(6);
    g = finishNow(leave(g, 3));
    while (finaleScene(g).k !== 'threat') g = finaleNext(g);
    for (const bad of [3, 6, -2, 0.5, Number.NaN]) expect(takeThreat(g, bad)).toBe(g);
    expect(takeThreat(started(6), 1).finale).toBeNull();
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

  it('a player excluded but leaving before the dossier opens voids the exclusion', () => {
    let g = openVote(circle(nextRound(circle(started(10, 'full')))));
    g = exclude(g, 5);
    g = leave(g, 5);
    expect(g.out[5]).toEqual({ r: 2, why: 'left' });
    // The plan is trimmed from the end (round 5), so this round's vote is still due and restarts.
    expect(g.plan).toEqual([0, 0, 1, 1, 1, 1]);
    expect(g.phase).toBe('vote');
    expect(g.vote!.cand).not.toContain(5);
  });

  it('somebody else leaves while a player is named: «Скасувати» leads to a vote without them', () => {
    let g = exclude(openVote(circle(nextRound(circle(started(10, 'full'))))), 5);
    g = undoExclude(leave(g, 7));
    expect(g.phase).toBe('vote');
    expect(g.vote!.cand).not.toContain(7);
    expect(g.vote!.cand).toContain(5);
    // With counts taken, the counts still stand beside their players.
    let c = openVote(circle(nextRound(circle(started(10, 'full')))));
    c = recordTally(c, c.vote!.cand.map((s) => (s === 5 ? 4 : s === 8 ? 1 : 0)));
    c = undoExclude(leave(exclude(c, 5), 2));
    expect(c.vote!.tally![c.vote!.cand.indexOf(8)]).toBe(1);
    expect(c.vote!.tally).toHaveLength(c.vote!.cand.length);
    // A re-vote between two, and one of them is gone: everybody is a candidate again.
    let r = openVote(circle(nextRound(circle(started(10, 'full')))));
    r = revote(recordTally(r, r.vote!.cand.map((s) => (s === 1 || s === 2 ? 2 : 0))));
    r = undoExclude(leave(exclude(r, 1), 2));
    expect(r).toMatchObject({ phase: 'vote', vote: { k: 0, tally: null, pending: null } });
    expect(r.vote!.cand.length).toBe(inCount(r));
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
    const r = resume(roundTrip(s)!);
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
    expect(resume(roundTrip(cover)!).turnView).toBe('cover');
    const priv = turnOpen(cover);
    expect(priv.turnView).toBe('private');
    const r = resume(roundTrip(priv)!);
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
    const r = resume(roundTrip(s)!);
    expect(r.turnView).toBe('public');
    expect(turnOpen(r)).toBe(r);
    expect(turnHide(r)).toBe(r);
    // A tampered save that would reopen the picker after a commit is rejected.
    expect(parseOfflineState({ ...JSON.parse(JSON.stringify(s)), turnView: 'private' })).toBeNull();
    const next = turnNext(r);
    expect(next.game.turn).not.toBe(turn);
    expect(next.turnView).toBe('cover');
  });

  it('vote counts and a named player survive a reload; only a tap opens the dossier', () => {
    let g = openVote(circle(nextRound(circle(started(7, 'full')))));
    g = recordTally(g, g.vote!.cand.map((s) => (s === 3 ? 2 : 1)));
    const s = { ...createOffline(g, [], 0), dealIdx: 6 };
    expect(roundTrip(s)!.game.vote!.tally).toEqual(g.vote!.tally);
    const r = resume(roundTrip({ ...s, game: exclude(g, 3) })!);
    expect(committed(r.game)).toBe(false);
    expect(r.game.out[3]).toBeNull();
    expect(undoExclude(r.game)).toEqual(g);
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

describe('the clock', () => {
  const s0 = createOffline(startDeal(dealt(5)), [], 0);
  const left = (s: OfflineState, now: number) => clockLeft(s.clock!, now);

  it('keeps its remainder while a dossier, a sheet or another screen covers it', () => {
    let s = clockEnter(s0, 'talk1', 120, 1000);
    expect(left(s, 1000)).toBe(120_000);
    s = clockHold(s, 'talk1', 31_000);
    expect(left(s, 500_000)).toBe(90_000); // no time passes while nobody sees it
    s = clockEnter(s, 'talk1', 120, 500_000);
    expect(left(s, 510_000)).toBe(80_000);
    expect(clockEnter(s, 'talk1', 120, 520_000)).toBe(s); // already running
  });

  it('gives way to a new clock in another scene, and a late hold of the old one changes nothing', () => {
    const s = clockEnter(clockEnter(s0, 'talk1', 120, 0), 'speech2-3', 45, 60_000);
    expect(left(s, 60_000)).toBe(45_000);
    expect(clockHold(s, 'talk1', 61_000)).toBe(s);
  });

  it('a pause by hand stays a pause when the scene comes back', () => {
    let s = clockToggle(clockEnter(s0, 'talk1', 60, 0), 10_000);
    expect(s.clock).toMatchObject({ left: 50_000, ends: null });
    s = clockEnter(clockHold(s, 'talk1', 20_000), 'talk1', 60, 90_000);
    expect(left(s, 95_000)).toBe(50_000);
    s = clockToggle(s, 100_000);
    expect(left(s, 101_000)).toBe(49_000);
  });

  it('a glance away changes nothing; after a long absence it stands where the table last saw it', () => {
    const run = clockEnter(s0, 'talk1', 180, 0);
    const away = clockAway(run, 30_000);
    expect(clockAway(away, 40_000)).toBe(away);
    expect(clockBack(away, 45_000).clock).toEqual(run.clock);
    expect(clockBack(away, 330_000).clock).toEqual({ key: 'talk1', left: 150_000, ends: null });
    // The app was closed meanwhile.
    expect(parseOfflineState(JSON.parse(JSON.stringify(away)), 330_000)!.clock).toEqual({ key: 'talk1', left: 150_000, ends: null });
  });

  it('a phone whose time was set back never gets more than there was', () => {
    expect(left(clockEnter(s0, 'talk1', 180, 3_600_000), 0)).toBe(180_000);
  });

  it('a minute more: added while it runs or stands, and a fresh start after the end; never past the cap', () => {
    const run = clockEnter(s0, 'talk1', 60, 0);
    expect(left(clockAdd(run, 10_000), 10_000)).toBe(110_000);
    const paused = clockAdd(clockToggle(run, 10_000), 20_000);
    expect(paused.clock).toMatchObject({ left: 110_000, ends: null });
    const over = clockAdd(run, 75_000);
    expect(over.clock).toMatchObject({ left: 60_000, ends: 135_000 });
    let s = run;
    for (let i = 0; i < 100; i++) s = clockAdd(s, 0);
    expect(left(s, 0)).toBe(CLOCK_MAX);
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

  it('the clock is a convenience: a broken one is dropped and the game stays', () => {
    const s = { ...states[1]!, clock: { key: 'talk1', left: 40_000, ends: null, held: true as const } };
    expect(parseOfflineState(JSON.parse(JSON.stringify(s)))).toEqual(s);
    for (const clock of ['x', null, { key: 5, left: 1, ends: null }, { key: 'k'.repeat(21), left: 1, ends: null }, { key: 'talk1', left: CLOCK_MAX + 1, ends: null }])
      expect(parseOfflineState({ ...JSON.parse(JSON.stringify(s)), clock })).toEqual(states[1]);
  });

  it('the record of the finale is bounded: only a player still in, nobody, or not said', () => {
    let f = leave(started(6), 3);
    f = finishNow(f);
    while (finaleScene(f).k !== 'threat') f = finaleNext(f);
    f = takeThreat(f, 1);
    expect(parseGame(JSON.parse(JSON.stringify(f)))).toEqual(f);
    const took = (x: unknown) => parseGame({ ...JSON.parse(JSON.stringify(f)), finale: { step: f.finale!.step, took: x } })!.finale!.took;
    expect(took([5, NOBODY, 0, 1])).toEqual([5, NOBODY]);
    expect(took([3, 6])).toEqual([null, null]); // out, and not a seat
    for (const bad of [undefined, null, 'x', {}, [], ['1', 0.5]]) expect(took(bad)).toEqual([null, null]);
  });

  describe('games saved by 1.5.0', () => {
    const old = (game: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({ ...JSON.parse(JSON.stringify(createOffline(startDeal(dealt(7, 'full')), ['Оля'], 1))), game: JSON.parse(JSON.stringify(game)), ...extra });
    const talk = circle(nextRound(circle(started(7, 'full'))));

    it('a discussion with the old clock fields', () => {
      const s = parseOfflineState(old({ ...talk }, { until: 5000, hands: [1, 2] }))!;
      expect(s.game).toEqual(talk);
      expect(s.clock).toBeUndefined();
    });

    it('the word of the players outside is the discussion now', () => {
      expect(parseOfflineState(old({ ...talk, phase: 'word' }))!.game).toEqual(talk);
    });

    it('an exclusion with a deadline waits for a tap, even long after it', () => {
      const g = exclude(recordTally(openVote(talk), [0, 0, 0, 3, 0, 0, 0]), 3);
      const raw = { ...g, vote: { ...g.vote!, pending: { seat: 3, until: 5000 } } };
      const s = resume(parseOfflineState(old(raw))!);
      expect(s.game).toEqual(g);
      expect(committed(s.game)).toBe(false);
    });

    it('a finale without a record, at a step past the shorter end', () => {
      const f = finishNow(talk);
      const s = parseOfflineState(old({ ...f, finale: { step: finaleSteps(f) } }))!;
      expect(s.game.finale).toEqual({ step: finaleSteps(f) - 1, took: [null, null] });
    });
  });
});
