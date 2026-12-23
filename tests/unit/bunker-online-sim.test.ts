/**
 * «Бункер» online on the deterministic network simulator: a whole game over a lossy network, a kick
 * during a vote, a host lost between the tie and the lot, a restart, and the relays' write budget
 * with 16 players (docs/concepts/09-bunker.md §3.4, §3.7, §10.1).
 */
import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/core/net/sim';
import type { Pid } from '../../src/core/net/types';
import { bunkerRules, createDeal, EMPTY_ROOM, phaseOf, viewFor, type BunkerOnlineSettings, type BunkerRoom } from '../../src/games/bunker/online/logic';
import { buildPool } from '../../src/games/bunker/logic/deal';
import { finaleScene, finaleSteps, hiddenCats, inSeats, NOBODY, revealsDue } from '../../src/games/bunker/logic/engine';
import { BASE, body, seeded } from './bunker-helpers';

const POOL = buildPool([BASE]);
const P = (i: number): Pid => (i + 1).toString(16).padStart(2, '0').repeat(32);
const SETTINGS: BunkerOnlineSettings = { plan: 'quick', vote: 'secret', speech: 0, discussion: 0, modules: 'Базовий' };

class Play {
  readonly sim: Sim<BunkerRoom>;
  readonly pids: Pid[];
  admin = P(0);
  constructor(n: number, opts: { seed: number; loss?: number; dup?: number }) {
    this.sim = new Sim<BunkerRoom>(bunkerRules, opts);
    this.pids = Array.from({ length: n }, (_, i) => P(i));
    this.sim.create(P(0), EMPTY_ROOM);
    this.pids.slice(1).forEach((p) => this.sim.join(p));
    this.until(() => this.sim.node(P(0)).room!.members.length === n && this.pids.every((p) => this.sim.node(p).joined), 'join');
    this.sim.act(P(0), 'bunker:settings', { settings: SETTINGS });
    this.synced();
  }
  room(p: Pid = this.admin): BunkerRoom {
    return this.sim.node(p).room!.game;
  }
  get g() {
    return this.room().game!;
  }
  /** Seat order is join order, which the network decides. */
  pid(seat: number): Pid {
    return this.sim.node(this.admin).room!.members[this.room().seats[seat]!]!;
  }
  /** As the store does: the action carries the step this phone sees. */
  act(p: Pid, kind: string, data: Record<string, unknown> = {}): void {
    this.sim.act(p, `bunker:${kind}`, { step: this.room(p).step, ...data });
  }
  until(cond: () => boolean, what: string, ms = 90_000): void {
    for (let t = 0; t < ms; t += 250) {
      if (cond()) return;
      this.sim.run(250);
    }
    throw new Error(`timed out: ${what}`);
  }
  /** Everyone (except `but`) sees the same room as the admin. */
  synced(but: Pid[] = []): void {
    this.until(() => this.pids.every((p) => but.includes(p) || JSON.stringify(this.room(p)) === JSON.stringify(this.room())), 'sync');
  }
  step(kind: string, data: Record<string, unknown> = {}, by: Pid = this.admin): void {
    const s = this.room(by).step;
    this.act(by, kind, data);
    this.until(() => this.room(by).step !== s, kind);
    this.synced();
  }
  deal(): void {
    const seats = this.sim.node(this.admin).room!.members.slice();
    this.step('deal', { ...createDeal({ settings: SETTINGS, seats, room: this.room(), pool: POOL, body, rng: seeded(4) }) });
    this.step('next');
  }
  spoken(p: Pid): boolean {
    return viewFor(this.room(p), p, this.sim.node(p).room!.members, 0).spoken;
  }
  toVote(): void {
    while (this.g.phase !== 'vote') {
      if (this.g.phase !== 'turn') {
        this.step('next');
        continue;
      }
      const seat = this.g.turn;
      const me = this.pid(seat);
      const due = revealsDue(this.g, seat);
      if (due) {
        this.act(me, 'reveal', { cats: hiddenCats(this.g, seat).slice(0, due) });
        this.until(() => this.spoken(me), 'reveal');
      }
      this.step('done', {}, me);
    }
  }
  /** Seats `a` and `b` vote for each other; the admin closes. */
  tie(a: number, b: number): void {
    this.act(this.pid(a), 'vote', { seat: b });
    this.act(this.pid(b), 'vote', { seat: a });
    this.until(() => this.room().ballots!.filter((x) => x >= 0).length === 2, 'ballots');
    this.step('vote-close');
    expect(this.g.phase).toBe('tie');
  }
}

describe('a game over the network', () => {
  it('reaches the same finale on every phone despite loss and duplicates', () => {
    const p = new Play(5, { seed: 21, loss: 0.1, dup: 0.1 });
    p.deal();
    p.pids.forEach((x) => p.act(x, 'ready'));
    p.until(() => phaseOf(p.room()) === 'roundStart', 'ready');
    p.synced();
    while (p.g.phase !== 'finale') {
      p.toVote();
      const cand = p.g.vote!.cand;
      const target = cand.at(-1)!;
      for (let s = 0; s < 5; s++) p.act(p.pid(s), 'vote', { seat: s === target ? cand[0] : target });
      p.until(() => p.room().ballots!.every((b) => b >= 0), 'ballots');
      p.step('vote-close');
      p.step('exclude', { seat: target });
      expect(p.g.out[target]).toBeNull();
      p.step('open');
      expect(p.g.out[target]).not.toBeNull();
      p.step('next');
    }
    while (p.g.finale!.step < finaleSteps(p.g) - 1) {
      const at = finaleScene(p.g);
      if (at.k === 'threat') {
        // A survivor takes the first threat on from their own phone; the admin writes down that nobody takes the second.
        const who = at.i === 0 ? inSeats(p.g)[0]! : NOBODY;
        p.act(at.i === 0 ? p.pid(who) : p.admin, 'took', { seat: who });
        p.until(() => p.g.finale!.took[at.i] === who, 'the answer');
        p.synced();
      }
      p.step('next');
    }
    for (const x of p.pids) expect(p.room(x).game!.finale!.took).toEqual([inSeats(p.g)[0], NOBODY]);
    for (const x of p.pids) expect(viewFor(p.room(x), x, p.sim.node(x).room!.members, 0).game!.d.flat().every((v) => v !== '')).toBe(true);
  });

  it('a kick during a vote opens the dossier as «left» and restarts the ballot', () => {
    const p = new Play(6, { seed: 8 });
    p.deal();
    p.step('next');
    p.toVote();
    const voter = [0, 1, 2, 3, 4, 5].find((s) => p.pid(s) !== p.admin)!;
    const gone = [5, 4, 3].find((s) => p.pid(s) !== p.admin && s !== voter)!;
    p.act(p.pid(voter), 'vote', { seat: gone });
    p.until(() => p.room().ballots![voter] === gone, 'ballot');
    const out = p.pid(gone);
    p.sim.setOnline(out, false);
    p.sim.act(p.admin, 'room:kick', { pid: out });
    p.until(() => p.g.out[gone]?.why === 'left', 'the removal');
    expect(p.room().ballots).toEqual(new Array(6).fill(-1));
    expect(p.g.vote!.cand).not.toContain(gone);
    p.synced([out]);
  });

  it('a host lost in a tie: the admin\'s lot is the same everywhere after the takeover', () => {
    const p = new Play(6, { seed: 13 });
    // The rights move to another phone, so the admin outlives the host.
    p.sim.do(P(0), (node, now) => node.transferAdmin(P(1), now));
    p.until(() => p.pids.every((x) => p.sim.node(x).room!.admin.length === 2), 'the rights');
    p.admin = P(1);
    p.deal();
    p.step('next');
    p.toVote();
    const [a, b] = [0, 1, 2, 3, 4, 5].filter((s) => p.pid(s) !== P(0)).slice(0, 2) as [number, number];
    p.tie(a, b);
    p.step('next');
    p.step('next');
    p.step('next'); // both defences, then the re-vote
    p.tie(a, b);
    expect(p.g.vote).toMatchObject({ k: 1, tie: [a, b], lot: null });
    // The host is gone; the admin draws while nobody hosts.
    p.sim.setOnline(P(0), false);
    p.act(p.admin, 'lot', { seat: b });
    p.until(() => p.sim.node(p.admin).room!.host !== P(0) && p.g.vote!.lot === b, 'the takeover', 400_000);
    p.synced([P(0)]);
    for (const x of p.pids.slice(1)) expect(p.room(x).game!.vote!.lot).toBe(b);
  });

  it('a phone restarted mid-game sees the same table and its own seat', () => {
    const p = new Play(5, { seed: 30 });
    p.deal();
    p.step('next');
    p.step('next');
    const x = P(3);
    const seat = viewFor(p.room(x), x, p.sim.node(x).room!.members, 0).mySeat;
    p.sim.restart(x);
    p.synced();
    expect(viewFor(p.room(x), x, p.sim.node(x).room!.members, 0)).toMatchObject({ mySeat: seat, phase: 'turn' });
  });
});

describe('the write budget', () => {
  it('16 players stay within 80 events a minute per relay, the vote burst included', () => {
    const p = new Play(16, { seed: 17 });
    p.deal();
    p.step('next');
    const from = p.sim.time;
    while (p.g.phase !== 'vote') {
      const seat = p.g.turn;
      if (p.g.phase === 'turn') {
        const me = p.pid(seat);
        const due = revealsDue(p.g, seat);
        if (due) p.act(me, 'reveal', { cats: hiddenCats(p.g, seat).slice(0, due) });
        p.until(() => p.spoken(me), 'reveal');
        p.sim.run(10_000); // much faster than people speak
        p.act(me, 'done');
      } else p.act(p.admin, 'next');
      p.sim.run(3_000);
    }
    const start = p.sim.time;
    for (let s = 0; s < 16; s++) {
      p.act(p.pid(s), 'vote', { seat: (s + 1) % 16 });
      p.sim.run(700);
    }
    p.until(() => p.room().ballots!.every((b) => b >= 0), 'ballots');
    p.sim.run(60_000 - (p.sim.time - start));
    let worst = 0;
    for (let t = from; t < p.sim.time; t += 5_000) {
      // Every room relay gets each «all» message and, in rotation, its share of the others.
      const win = p.sim.sent.filter((m) => m.at >= t && m.at < t + 60_000);
      const all = win.filter((m) => m.fanout === 'all').length;
      worst = Math.max(worst, all + Math.ceil((win.length - all) / p.sim.o.relays));
    }
    expect(worst).toBeLessThanOrEqual(80);
  });
});
