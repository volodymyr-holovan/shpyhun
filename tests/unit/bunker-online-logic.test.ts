/**
 * «Бункер» online: the room's transitions (every intent, stale steps, rights, removal, ties, the lot),
 * the per-phase allowlist of `viewFor`, and the parser (docs/concepts/09-bunker.md §3, §10.1).
 */
import { describe, expect, it } from 'vitest';
import type { GameCtx, Pid } from '../../src/core/net/types';
import { bunkerRules, createDeal, EMPTY_ROOM, roomKind, MODULES_MAX, nameOf, parseBunkerRoom, phaseOf, timerLeft, viewFor, type BunkerOnlineSettings, type BunkerRoom } from '../../src/games/bunker/online/logic';
import { buildPool } from '../../src/games/bunker/logic/deal';
import { finaleScene, finaleSteps, hiddenCats, inSeats, NOBODY, revealsDue, type BunkerGame } from '../../src/games/bunker/logic/engine';
import { BASE, body, seeded } from './bunker-helpers';

const POOL = buildPool([BASE]);
const P = (i: number): Pid => (i + 1).toString(16).padStart(2, '0').repeat(32);
const SETTINGS: BunkerOnlineSettings = { plan: 'auto', vote: 'secret', speech: 0, discussion: 0, modules: 'Базовий' };

/** A table driven through `apply` and `tick` only, as a host would. */
class Table {
  room: BunkerRoom = EMPTY_ROOM;
  now = 1_000_000;
  roster: Pid[];
  gone = new Set<Pid>();
  admin = P(0);
  constructor(
    readonly n: number,
    readonly settings: BunkerOnlineSettings = SETTINGS,
    readonly seed = 1,
  ) {
    this.roster = Array.from({ length: n }, (_, i) => P(i));
    this.act(this.admin, 'settings', { settings });
  }
  get g(): BunkerGame {
    return this.room.game!;
  }
  ctx(admin: boolean): GameCtx {
    return { admin, now: this.now, members: this.roster.filter((p) => !this.gone.has(p)), roster: this.roster };
  }
  act(pid: Pid, kind: string, data: Record<string, unknown> = {}): boolean {
    const before = this.room;
    this.room = bunkerRules.apply(this.room, { pid, seq: 1, kind: `bunker:${kind}`, data: { step: this.room.step, ...data } }, this.ctx(pid === this.admin));
    const changed = this.room !== before;
    this.tick();
    return changed;
  }
  tick(ms = 0): void {
    this.now += ms;
    this.room = bunkerRules.tick!(this.room, this.ctx(false));
  }
  kick(seat: number): void {
    this.gone.add(this.pid(seat));
    this.tick();
  }
  pid(seat: number): Pid {
    return this.roster[this.room.seats[seat]!]!;
  }
  next(): boolean {
    return this.act(this.admin, 'next');
  }
  data() {
    return createDeal({ settings: this.settings, seats: this.roster.filter((p) => !this.gone.has(p)).slice(0, 16), room: this.room, pool: POOL, body, rng: seeded(this.seed) });
  }
  deal(): void {
    expect(this.act(this.admin, 'deal', { ...this.data() })).toBe(true);
  }
  start(): void {
    this.deal();
    this.next();
    this.roster.filter((p) => !this.gone.has(p)).forEach((p) => this.act(p, 'ready'));
  }
  speak(): void {
    const seat = this.g.turn;
    const due = revealsDue(this.g, seat);
    if (due) expect(this.act(this.pid(seat), 'reveal', { cats: hiddenCats(this.g, seat).slice(0, due) })).toBe(true);
    expect(this.act(this.pid(seat), 'done')).toBe(true);
  }
  circle(): void {
    if (this.g.phase === 'roundStart') this.next();
    while (this.g.phase === 'turn') this.speak();
  }
  toVote(): void {
    for (let k = 0; k < 20 && this.g.phase !== 'vote'; k++) {
      if (this.g.phase === 'roundStart' || this.g.phase === 'turn') this.circle();
      else this.next();
    }
    expect(this.g.phase).toBe('vote');
  }
  voteAll(target: number): void {
    const cand = this.g.vote!.cand;
    for (let s = 0; s < this.g.n; s++) this.act(this.pid(s), 'vote', { seat: s === target ? cand.find((c) => c !== s)! : target });
  }
  out(target: number): void {
    this.voteAll(target);
    this.act(this.admin, 'vote-close');
    this.act(this.admin, 'exclude', { seat: target });
    this.act(this.admin, 'open');
  }
  /** Two candidates get one vote each. */
  tie(): [number, number] {
    const [a, b] = this.g.vote!.cand as [number, number];
    this.act(this.pid(a), 'vote', { seat: b });
    this.act(this.pid(b), 'vote', { seat: a });
    this.act(this.admin, 'vote-close');
    expect(this.g.phase).toBe('tie');
    return [a, b];
  }
}

describe('lobby', () => {
  it('names are cleaned, unique, stored by member index and optional', () => {
    const tb = new Table(4);
    tb.act(P(1), 'name', { name: '  Олег ' });
    tb.act(P(2), 'name', { name: 'Олег' });
    expect(tb.room.names).toEqual(['', 'Олег', 'Олег 2']);
    expect(nameOf(tb.room, P(0), tb.roster)).toBe('Гравець 1');
    tb.act(P(1), 'name', { name: '' });
    expect(nameOf(tb.room, P(1), tb.roster)).toBe('Гравець 2');
  });

  it('only the admin sets and deals; a bad deal changes nothing', () => {
    const tb = new Table(4);
    expect(tb.act(P(1), 'settings', { settings: { ...SETTINGS, vote: 'open' } })).toBe(false);
    const d = tb.data();
    expect(tb.act(P(1), 'deal', { ...d })).toBe(false);
    expect(tb.act(P(0), 'deal', { ...d, seats: d.seats.slice(0, 3) })).toBe(false);
    expect(tb.act(P(0), 'deal', { ...d, seats: [P(0), P(0), P(1), P(2)] })).toBe(false);
    expect(tb.act(P(0), 'deal', { ...d, seats: [P(0), P(1), P(2), P(9)] })).toBe(false);
    expect(tb.act(P(0), 'deal', { ...d, game: { ...d.game, phase: 'finale', round: 1, finale: { step: 0, took: [null, null] } } })).toBe(false);
    expect(tb.act(P(0), 'deal', { ...d, game: { ...d.game, shown: d.game.shown.map(() => [1, 0, 0, 0, 0, 0]) } })).toBe(false);
    expect(phaseOf(tb.room)).toBe('lobby');
    expect(tb.act(P(0), 'deal', { ...d })).toBe(true);
    expect(phaseOf(tb.room)).toBe('briefing');
    expect(tb.room.history.games).toHaveLength(1);
  });

  it('settings fall back to the secret ballot and clean values', () => {
    const tb = new Table(4);
    tb.act(P(0), 'settings', { settings: { plan: 'x', vote: 'loud', speech: 7, discussion: -1, modules: 'м'.repeat(500) } });
    expect(tb.room.settings).toMatchObject({ plan: 'auto', vote: 'secret', speech: 0, discussion: 0 });
    expect(tb.room.settings!.modules.length).toBeLessThanOrEqual(MODULES_MAX);
  });
});

describe('the deal and the turns', () => {
  it('round 1 starts when everyone has looked, or when the admin says so', () => {
    const tb = new Table(4);
    tb.deal();
    tb.next();
    expect(tb.room.ready).toEqual([]);
    [1, 2, 3].forEach((i) => tb.act(P(i), 'ready'));
    expect(phaseOf(tb.room)).toBe('deal');
    tb.act(P(0), 'ready');
    expect(phaseOf(tb.room)).toBe('roundStart');
    const b = new Table(4);
    b.deal();
    b.next();
    expect(b.act(P(1), 'next')).toBe(false);
    b.next();
    expect(phaseOf(b.room)).toBe('roundStart');
  });

  it('a removed player does not hold up the deal and is out when round 1 starts', () => {
    const tb = new Table(5);
    tb.deal();
    tb.next();
    [0, 1, 2, 3].forEach((i) => tb.act(P(i), 'ready'));
    tb.kick(4);
    tb.tick();
    expect(phaseOf(tb.room)).toBe('roundStart');
    expect(tb.g.out[4]).toEqual({ r: 1, why: 'left' });
  });

  it('only the speaker reveals, exactly as many as due, then ends the turn', () => {
    const tb = new Table(6);
    tb.start();
    tb.circle();
    tb.next();
    tb.next();
    expect(tb.g).toMatchObject({ phase: 'turn', round: 2 });
    const s = tb.g.turn;
    const other = (s + 1) % 6;
    expect(tb.act(tb.pid(other), 'reveal', { cats: [1, 2] })).toBe(false);
    expect(tb.act(tb.pid(s), 'reveal', { cats: [1] })).toBe(false);
    expect(tb.act(tb.pid(s), 'reveal', { cats: [0, 1] })).toBe(false);
    expect(tb.act(tb.pid(s), 'done')).toBe(false); // nothing revealed yet
    expect(tb.next()).toBe(false); // only a confirmed skip passes an unopened turn
    expect(tb.act(tb.pid(s), 'reveal', { cats: [1, 2] })).toBe(true);
    expect(tb.act(tb.pid(s), 'reveal', { cats: [3, 4] })).toBe(false);
    expect(tb.act(tb.pid(other), 'done')).toBe(false);
    expect(tb.act(tb.pid(s), 'done')).toBe(true);
    expect(tb.act(P(5), 'skip')).toBe(false);
    const t2 = tb.g.turn;
    expect(tb.act(P(0), 'skip')).toBe(true);
    expect(tb.g.turn).not.toBe(t2);
    expect(tb.g.shown[t2]!.filter((x) => x === 2)).toEqual([]);
  });

  it('an action made at an earlier step is dropped (double taps, late resends)', () => {
    const tb = new Table(6);
    tb.start();
    const step = tb.room.step;
    expect(tb.next()).toBe(true);
    expect(tb.act(P(0), 'next', { step })).toBe(false);
    expect(tb.act(tb.pid(tb.g.turn), 'done', { step })).toBe(false);
    expect(tb.act(P(0), 'next', { step: undefined })).toBe(false);
  });

  it('timers: the speech starts with the card, the discussion can pause and grow', () => {
    const tb = new Table(6, { ...SETTINGS, speech: 30, discussion: 60 });
    tb.start();
    expect(tb.room.timer).toBeNull();
    tb.next();
    expect(tb.room.timer).toMatchObject({ total: 30_000 });
    tb.circle();
    expect(tb.g.phase).toBe('discussion');
    tb.tick(20_000);
    expect(timerLeft(tb.room.timer!, tb.now)).toBe(40_000);
    expect(tb.act(P(1), 'pause')).toBe(false);
    tb.act(P(0), 'pause');
    tb.tick(50_000);
    expect(timerLeft(tb.room.timer!, tb.now)).toBe(40_000);
    tb.act(P(0), 'minute');
    tb.act(P(0), 'resume');
    tb.tick(1000);
    expect(timerLeft(tb.room.timer!, tb.now)).toBe(99_000);
    tb.next();
    expect(tb.room.timer).toBeNull();
    tb.next();
    expect(tb.g).toMatchObject({ phase: 'turn', round: 2 });
    expect(tb.room.timer).toBeNull(); // still picking in private
    tb.act(tb.pid(tb.g.turn), 'reveal', { cats: [1, 2] });
    expect(tb.room.timer).toMatchObject({ total: 30_000 });
  });
});

describe('the vote', () => {
  const atVote = (n = 6, settings = SETTINGS) => {
    const tb = new Table(n, settings);
    tb.start();
    tb.toVote();
    return tb;
  };

  it('a ballot can change until the close; self-votes, strangers and non-candidates are refused', () => {
    const tb = atVote();
    expect(tb.act(tb.pid(1), 'vote', { seat: 1 })).toBe(false);
    expect(tb.act(P(40), 'vote', { seat: 1 })).toBe(false);
    expect(tb.act(tb.pid(1), 'vote', { seat: 77 })).toBe(false);
    expect(tb.act(tb.pid(1), 'vote', { seat: 2 })).toBe(true);
    expect(tb.act(tb.pid(1), 'vote', { seat: 3 })).toBe(true);
    expect(tb.room.ballots).toEqual([-1, 3, -1, -1, -1, -1]);
    expect(tb.act(P(1), 'vote-close')).toBe(false);
    expect(tb.act(P(0), 'vote-close')).toBe(true);
    // Reduced to counts on close, in the room itself.
    expect(tb.room.ballots).toBeNull();
    expect(tb.g.vote!.tally).toEqual([0, 0, 0, 1, 0, 0]);
    expect(tb.act(tb.pid(2), 'vote', { seat: 3 })).toBe(false);
  });

  it('only the leader can go out; the admin opens the dossier or takes it back, in their own time; the excluded still vote', () => {
    const tb = atVote();
    tb.voteAll(2);
    tb.act(P(0), 'vote-close');
    expect(tb.act(P(0), 'exclude', { seat: 3 })).toBe(false);
    expect(tb.act(P(0), 'exclude', { seat: 2 })).toBe(true);
    expect(tb.g.out[2]).toBeNull();
    expect(viewFor(tb.room, P(1), tb.roster, tb.now).excluded).toEqual({ seat: 2, open: false });
    expect(tb.act(P(0), 'next')).toBe(false);
    tb.tick(600_000);
    expect(tb.g.out[2]).toBeNull(); // time alone settles nothing
    checkView(tb, P(1));
    expect(tb.act(P(1), 'undo')).toBe(false);
    expect(tb.act(P(1), 'open')).toBe(false);
    expect(tb.act(P(0), 'undo')).toBe(true);
    expect(tb.g).toMatchObject({ phase: 'vote', vote: { pending: null } });
    tb.act(P(0), 'exclude', { seat: 2 });
    const named = tb.room.step;
    expect(tb.act(P(0), 'open')).toBe(true);
    expect(tb.g.out[2]).toEqual({ r: 2, why: 'vote' });
    expect(viewFor(tb.room, P(1), tb.roster, tb.now).excluded).toEqual({ seat: 2, open: true });
    expect(tb.act(P(0), 'open', { step: named })).toBe(false); // a double tap does not skip the dossier
    expect(tb.act(P(0), 'undo')).toBe(false);
    tb.next();
    tb.toVote();
    expect(tb.g.vote!.cand).not.toContain(2);
    expect(tb.act(tb.pid(2), 'vote', { seat: 0 })).toBe(true);
  });

  it('a tie: the defence in turn, the re-vote among the tied, then the lot from the intent', () => {
    const tb = atVote(6, { ...SETTINGS, speech: 45 });
    const [a, b] = tb.tie();
    expect(tb.act(P(0), 'lot', { seat: a })).toBe(false); // a re-vote first
    expect(tb.act(P(0), 'exclude', { seat: a })).toBe(false);
    tb.next();
    expect(tb.room).toMatchObject({ def: 0, timer: { total: 45_000 } });
    tb.next();
    expect(tb.room.def).toBe(1);
    tb.next();
    expect(tb.room).toMatchObject({ def: -1, timer: null, ballots: [-1, -1, -1, -1, -1, -1] });
    expect(tb.g).toMatchObject({ phase: 'vote', vote: { k: 1, cand: [a, b] } });
    tb.tie();
    expect(tb.act(P(0), 'lot', { seat: 5 })).toBe(false);
    expect(tb.act(P(1), 'lot', { seat: b })).toBe(false);
    const before = tb.room;
    expect(tb.act(P(0), 'lot', { seat: b })).toBe(true);
    expect(tb.act(P(0), 'lot', { seat: a })).toBe(false); // written once
    // Re-applied after a takeover on the older state: the same result.
    const again = bunkerRules.apply(before, { pid: P(0), seq: 9, kind: 'bunker:lot', data: { step: before.step, seat: b } }, tb.ctx(true));
    expect(again).toEqual(tb.room);
    // The lot has decided: that player is named at once.
    expect(tb.g).toMatchObject({ phase: 'excluded', vote: { lot: b, pending: { seat: b } } });
    expect(tb.act(P(0), 'exclude', { seat: a })).toBe(false);
  });

  it('nobody voted: the admin votes again or picks', () => {
    const tb = atVote();
    expect(tb.act(P(0), 'recount')).toBe(false);
    tb.act(P(0), 'vote-close');
    expect(tb.g).toMatchObject({ phase: 'vote', vote: { tally: [0, 0, 0, 0, 0, 0], tie: null } });
    tb.act(P(0), 'recount');
    expect(tb.room.ballots).toEqual([-1, -1, -1, -1, -1, -1]);
    tb.act(P(0), 'vote-close');
    expect(tb.act(P(0), 'exclude', { seat: 4 })).toBe(true);
  });
});

describe('back to the discussion', () => {
  const talk = () => {
    const tb = new Table(6, { ...SETTINGS, plan: 'quick', discussion: 120 });
    tb.start();
    while (tb.g.phase !== 'discussion' || tb.g.round < 2) (tb.g.phase === 'turn' ? tb.speak() : tb.next());
    return tb;
  };

  it('from an open vote or its counts, by the admin only; the clock goes on from where it stood', () => {
    const tb = talk();
    tb.tick(50_000);
    tb.next();
    expect(tb.g.phase).toBe('vote');
    expect(tb.room).toMatchObject({ timer: null, talk: 70_000 });
    tb.act(tb.pid(1), 'vote', { seat: 2 });
    tb.tick(30_000);
    expect(tb.act(P(1), 'back')).toBe(false);
    expect(tb.act(P(0), 'back')).toBe(true);
    expect(tb.g).toMatchObject({ phase: 'discussion', vote: null });
    expect(tb.room).toMatchObject({ ballots: null, talk: -1 });
    expect(timerLeft(tb.room.timer!, tb.now)).toBe(70_000);
    // The next vote starts clean, and its counts are left the same way.
    tb.tick(10_000);
    tb.next();
    expect(tb.room.ballots).toEqual(new Array(6).fill(-1));
    tb.voteAll(2);
    tb.act(P(0), 'vote-close');
    expect(tb.act(P(0), 'back')).toBe(true);
    expect(timerLeft(tb.room.timer!, tb.now)).toBe(60_000);
    expect(tb.next()).toBe(true);
    expect(tb.g.phase).toBe('vote'); // still due
  });

  it('from a tie and its defence, but not once the lot is drawn', () => {
    const tb = talk();
    tb.next();
    tb.tie();
    tb.next();
    expect(tb.room.def).toBe(0);
    expect(tb.act(P(0), 'back')).toBe(true);
    expect(tb.room).toMatchObject({ def: -1, talk: -1 });
    expect(tb.g.phase).toBe('discussion');
    tb.next();
    const [, b] = tb.tie();
    tb.next();
    tb.next();
    tb.next();
    tb.tie();
    tb.act(P(0), 'lot', { seat: b });
    expect(tb.act(P(0), 'back')).toBe(false);
  });

  it('a settled exclusion leads to a vote without a way to an earlier clock', () => {
    const tb = new Table(8, { ...SETTINGS, plan: 'quick', discussion: 60 });
    tb.start();
    tb.toVote();
    tb.out(1);
    expect(tb.room.talk).toBe(-1);
    tb.next();
    expect(tb.g.phase).toBe('vote');
    tb.act(P(0), 'back');
    expect(timerLeft(tb.room.timer!, tb.now)).toBe(60_000);
  });
});

describe('removal by the core kick (ctx.members)', () => {
  it('the speaker: the turn passes on', () => {
    const tb = new Table(6);
    tb.start();
    tb.next();
    tb.speak();
    const s = tb.g.turn;
    tb.kick(s);
    expect(tb.g.out[s]).toEqual({ r: 1, why: 'left' });
    expect(tb.g).toMatchObject({ phase: 'turn', turn: s + 1 });
    expect(tb.g.plan.reduce((x, y) => x + y, 0)).toBe(2);
  });

  it('during an open vote: fresh ballots; someone already out only loses their own', () => {
    const tb = new Table(8, { ...SETTINGS, plan: 'quick' });
    tb.start();
    tb.toVote();
    tb.out(1);
    tb.toVote();
    [0, 1, 2, 3].forEach((s) => tb.act(tb.pid(s), 'vote', { seat: 4 }));
    tb.kick(1);
    expect(tb.g.out[1]!.why).toBe('left');
    expect(tb.room.ballots).toEqual([4, -1, 4, 4, -1, -1, -1, -1]);
    const step = tb.room.step;
    tb.kick(5);
    expect(tb.room.ballots).toEqual(new Array(8).fill(-1));
    expect(tb.g.vote!.cand).not.toContain(5);
    expect(tb.room.step).toBeGreaterThan(step);
  });

  it('in a tie: one tied player left means a fresh vote, never a default exclusion', () => {
    const tb = new Table(6);
    tb.start();
    tb.toVote();
    const [, b] = tb.tie();
    tb.kick(b);
    expect(tb.g).toMatchObject({ phase: 'vote', vote: { k: 0, tally: null } });
    expect(tb.room.ballots).toEqual(new Array(6).fill(-1));
  });

  it('down to the places: straight to the finale', () => {
    const tb = new Table(4);
    tb.start();
    tb.next();
    tb.kick(2);
    tb.kick(3);
    expect(phaseOf(tb.room)).toBe('finale');
  });
});

describe('the finale and the next game', () => {
  it('the exclusion that ends the game is shown first; then the steps; then a new deal or the room', () => {
    const tb = new Table(4);
    tb.start();
    while (inSeats(tb.g).length > tb.g.places) {
      tb.toVote();
      tb.out(inSeats(tb.g).at(-1)!);
    }
    const last = tb.g.vote!.pending!.seat;
    expect(phaseOf(tb.room)).toBe('excluded');
    expect(viewFor(tb.room, P(0), tb.roster, tb.now).excluded).toEqual({ seat: last, open: true });
    tb.next();
    expect(phaseOf(tb.room)).toBe('finale');
    for (let k = 1; k < finaleSteps(tb.g); k++) {
      expect(tb.next()).toBe(true);
      expect(tb.g.finale!.step).toBe(k);
    }
    expect(tb.next()).toBe(false);
    // A late joiner is dealt into the next game.
    tb.roster.push(P(30));
    expect(viewFor(tb.room, P(30), tb.roster, tb.now)).toMatchObject({ mySeat: -1, mine: null });
    tb.deal();
    expect(tb.g.n).toBe(5);
    expect(tb.room).toMatchObject({ no: 2, ready: [], talk: -1 });
    expect(tb.act(P(1), 'lobby')).toBe(false);
    expect(tb.act(P(0), 'lobby')).toBe(true);
    expect(phaseOf(tb.room)).toBe('lobby');
  });

  it('who takes a threat on: the admin writes down any answer, a survivor speaks only for themselves', () => {
    const tb = new Table(6);
    tb.start();
    tb.toVote();
    tb.out(5);
    tb.act(P(0), 'finale');
    expect(tb.act(P(0), 'took', { seat: 1 })).toBe(false); // no threat on screen yet
    while (finaleScene(tb.g).k !== 'threat') tb.next();
    const took = () => tb.g.finale!.took;
    const step = tb.room.step;
    expect(tb.act(tb.pid(2), 'took', { seat: 3 })).toBe(false); // not for another
    expect(tb.act(tb.pid(2), 'took', { seat: NOBODY })).toBe(false);
    expect(tb.act(tb.pid(5), 'took', { seat: 5 })).toBe(false); // outside
    expect(tb.act(P(40), 'took', { seat: 1 })).toBe(false);
    expect(tb.act(tb.pid(2), 'took', { seat: 2 })).toBe(true);
    expect(tb.act(tb.pid(3), 'took', { seat: 3 })).toBe(false); // already taken
    expect(tb.act(tb.pid(3), 'took', { seat: null })).toBe(false); // and not theirs to give back
    expect(took()).toEqual([2, null]);
    expect(tb.act(tb.pid(2), 'took', { seat: null })).toBe(true);
    expect(tb.act(P(0), 'took', { seat: NOBODY })).toBe(true);
    expect(tb.act(tb.pid(3), 'took', { seat: 3 })).toBe(true); // «nobody» is not a lock
    expect(tb.act(P(0), 'took', { seat: 1 })).toBe(true);
    for (const bad of [undefined, '1', 5, 6, 0.5, -2, [1]]) expect(tb.act(P(0), 'took', { seat: bad })).toBe(false);
    expect(took()).toEqual([1, null]);
    expect(tb.room.step).toBe(step); // the same scene for everybody
    tb.next();
    expect(tb.act(P(0), 'took', { seat: 1, step })).toBe(false); // a late tap does not answer the next threat
    expect(took()).toEqual([1, null]);
    expect(viewFor(tb.room, P(4), tb.roster, tb.now).game!.finale!.took).toEqual([1, null]);
  });

  it('«Завершити зараз» goes to the finale; the room is only offered before round 1 or after the end', () => {
    const tb = new Table(6);
    tb.start();
    expect(tb.act(P(0), 'lobby')).toBe(false);
    expect(tb.act(P(1), 'finale')).toBe(false);
    expect(tb.act(P(0), 'finale')).toBe(true);
    expect(phaseOf(tb.room)).toBe('finale');
  });
});

/* ─────────────── What a phone may show ─────────────── */

/** The view holds exactly the allowlisted fields, and nothing hidden from `me` at this moment. */
function checkView(tb: Table, me: Pid): void {
  const r = tb.room;
  const v = viewFor(r, me, tb.roster, tb.now);
  expect(Object.keys(v).sort()).toEqual(['def', 'excluded', 'game', 'mine', 'mySeat', 'names', 'no', 'phase', 'seats', 'settings', 'spoken', 'step', 'timer', 'vote']);
  const g = r.game;
  if (!g) return;
  const m = v.game!;
  const ph = phaseOf(r);
  expect(Object.keys(m).sort()).toEqual(['cat', 'd', 'feat', 'featShown', 'finale', 'n', 'out', 'phase', 'places', 'plan', 'round', 'sex', 'shown', 'starter', 'threat', 'turn', 'v', 'vote']);
  expect(m.sex).toEqual([]);
  const step = g.finale?.step ?? -1;
  const ins = inSeats(g);
  const end = step >= 0 && step >= finaleSteps(g) - 1;
  g.d.forEach((row, seat) =>
    row.forEach((x, c) => {
      const open = g.out[seat] !== null || g.shown[seat]![c]! > 0 || end || (step > 0 && ins.indexOf(seat) < step);
      expect(m.d[seat]![c]).toBe(open ? x : '');
    }),
  );
  g.feat.forEach((x, i) => expect(m.feat[i]).toBe(i < g.featShown ? x : ''));
  g.threat.forEach((x, j) => expect(m.threat[j]).toBe(step > ins.length + j ? x : ''));
  const text = JSON.stringify(v);
  if (ph !== 'finale') for (const x of g.threat) expect(text).not.toContain(x);
  // My own dossier only, and only from the deal on.
  expect(v.mine).toEqual(v.mySeat >= 0 && ph !== 'briefing' ? g.d[v.mySeat] : null);
  // Another player's hidden «Вік і тіло» line is nowhere in the view.
  g.d.forEach((row, seat) => {
    const shared = g.d.some((o, s) => s !== seat && o[1] === row[1]);
    if (seat !== v.mySeat && m.d[seat]![1] === '' && !shared) expect(text).not.toContain(row[1]);
  });
  if (r.ballots) {
    expect(v.vote!.mine).toBe(v.mySeat >= 0 && r.ballots[v.mySeat]! >= 0 ? r.ballots[v.mySeat] : null);
    if (r.settings!.vote === 'secret') expect(v.vote!.by).toBeNull();
    expect(m.vote!.tally).toBeNull();
  } else if (v.vote) expect(v.vote).toMatchObject({ mine: null, by: null });
}

describe('viewFor: the allowlist in every phase', () => {
  for (const [n, plan, vote, seed] of [
    [4, 'auto', 'secret', 3],
    [6, 'quick', 'open', 5],
    [9, 'full', 'secret', 7],
    [16, 'quick', 'secret', 11],
  ] as const)
    it(`${n} players, ${plan}, ${vote}`, () => {
      const tb = new Table(n, { ...SETTINGS, plan, vote }, seed);
      const rnd = seeded(seed * 31);
      const phases = new Set<string>();
      const look = () => {
        phases.add(phaseOf(tb.room));
        for (const p of [...tb.roster, P(60)]) checkView(tb, p);
        // The room survives the parser unchanged at every step.
        expect(parseBunkerRoom(JSON.parse(JSON.stringify(tb.room)))).toEqual(tb.room);
      };
      look();
      tb.deal();
      for (let k = 0; k < 2000; k++) {
        look();
        const g = tb.g;
        const ph = phaseOf(tb.room);
        if (ph === 'finale' && g.finale!.step >= finaleSteps(g) - 1) break;
        if (ph === 'deal') tb.act(P(tb.room.ready.length), 'ready');
        else if (ph === 'turn') {
          if (viewFor(tb.room, P(0), tb.roster, tb.now).spoken) tb.act(tb.pid(g.turn), 'done');
          else tb.act(tb.pid(g.turn), 'reveal', { cats: hiddenCats(g, g.turn).slice(0, revealsDue(g, g.turn)) });
        } else if (ph === 'vote' && tb.room.ballots) {
          const c = g.vote!.cand;
          for (let s = 0; s < n; s++) if (rnd() % 4) tb.act(tb.pid(s), 'vote', { seat: c[rnd() % c.length] });
          look();
          tb.act(P(0), 'vote-close');
        } else if (ph === 'vote') {
          tb.act(P(0), 'exclude', { seat: g.vote!.cand[g.vote!.tally!.indexOf(Math.max(...g.vote!.tally!))]! });
        } else if (ph === 'tie' && g.vote!.k === 1) {
          if (g.vote!.lot === null) tb.act(P(0), 'lot', { seat: g.vote!.tie![rnd() % g.vote!.tie!.length] });
          else tb.act(P(0), 'exclude', { seat: g.vote!.lot });
        } else if (ph === 'excluded') {
          if (!tb.next()) tb.act(P(0), 'open');
        } else {
          // Every other threat gets an answer, so the record passes the parser and the views too.
          if (ph === 'finale' && rnd() % 2) tb.act(P(0), 'took', { seat: rnd() % 3 ? inSeats(g)[rnd() % inSeats(g).length] : NOBODY });
          tb.next();
        }
      }
      expect(phaseOf(tb.room)).toBe('finale');
      expect([...phases]).toEqual(expect.arrayContaining(['lobby', 'briefing', 'deal', 'roundStart', 'turn', 'discussion', 'vote', 'excluded', 'finale']));
    }, 60_000);
});

describe('the parser', () => {
  it('refuses rooms of other games and inconsistent ones', () => {
    const tb = new Table(6);
    tb.start();
    tb.toVote();
    const ok = JSON.parse(JSON.stringify(tb.room)) as Record<string, unknown>;
    expect(parseBunkerRoom(ok)).toEqual(tb.room);
    const bad = [
      null,
      [],
      { ...ok, g: 'mafia' },
      { ...ok, g: undefined },
      { ...ok, v: 2 },
      { ...ok, seats: [0, 1] },
      { ...ok, seats: [0, 0, 1, 2, 3, 4] },
      { ...ok, ballots: null },
      { ...ok, ballots: [9, 9, 9, 9, 9, 9] },
      { ...ok, game: { v: 1 } },
    ];
    for (const x of bad) expect(parseBunkerRoom(x)).toBeNull();
    // The rest of the discussion is a bounded number, and only while a vote needs it.
    for (const talk of [undefined, 'x', Number.NaN]) expect(parseBunkerRoom({ ...ok, talk })!.talk).toBe(-1);
    expect(parseBunkerRoom({ ...ok, talk: -5 })!.talk).toBe(-1);
    expect(parseBunkerRoom({ ...ok, talk: 1e12 })!.talk).toBe(3_600_000);
    expect(parseBunkerRoom({ ...ok, talk: 5000 })!.talk).toBe(5000);
    expect(parseBunkerRoom({ ...ok, talk: 5000, game: { ...tb.g, phase: 'discussion', vote: null } })!.talk).toBe(-1);
  });

  it('a room of version 1.5.0 is told from ours and from another game', () => {
    expect(roomKind(EMPTY_ROOM)).toBe('ours');
    expect(roomKind({ ...EMPTY_ROOM, g: 'bunker' })).toBe('other-version'); // what 1.5.0 writes and expects
    expect(roomKind({ ...EMPTY_ROOM, g: 'bunker-3' })).toBe('other-version');
    for (const x of [{ g: 'mafia' }, { round: 0 }, null, 'bunker', { g: 'bunkers' }]) expect(roomKind(x)).toBe('other-game');
    expect(parseBunkerRoom({ ...EMPTY_ROOM, g: 'bunker' })).toBeNull();
  });
});
