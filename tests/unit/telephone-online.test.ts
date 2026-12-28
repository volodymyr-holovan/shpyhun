/** «Зіпсований телефон» in a room (docs/concepts/16-broken-telephone.md §6): the rules, the size, the simulator. */
import { describe, expect, it } from 'vitest';
import { encodeMsg, MAX_BODY_BYTES } from '../../src/core/net/protocol';
import { fingerprint } from '../../src/core/net/shelf';
import { Sim } from '../../src/core/net/sim';
import type { GameCtx, Pid, RoomState, View } from '../../src/core/net/types';
import { NAME_MAX } from '../../src/core/state/roster';
import { chainFor, MAX_PLAYERS, SAY_MAX, stepsFor, type Task } from '../../src/games/telephone/logic/chain';
import { TASK_MAX } from '../../src/games/telephone/logic/persist';
import { readSketch } from '../../src/games/telephone/logic/sketch';
import { chainsToShow, EMPTY_ROOM, hasGiven, linksOf, parseTelephoneRoom, roomKind, seatOf, telephoneRules, viewFor, type RoomGame, type TelephoneRoom } from '../../src/games/telephone/online/logic';

const P = (i: number): Pid => (i + 1).toString(16).padStart(2, '0').repeat(32);
/** A drawing of one point; another one for every n below 390. */
const DRAWING = (n: number) => `AA${String.fromCharCode(65 + (n % 15))}A${String.fromCharCode(65 + (Math.floor(n / 15) % 26))}.`;
const tasks = (n: number): Task[] => Array.from({ length: n }, (_, i) => ({ text: `Завдання ${i}`, at: [i, i] }));

/** A room on one host: every action goes through JSON, as it does on the wire. */
class Table {
  r: TelephoneRoom = EMPTY_ROOM;
  roster: Pid[];
  members: Pid[];
  online: Pid[];
  admin = P(0);
  now = 1_000_000;
  constructor(n: number) {
    this.roster = Array.from({ length: n }, (_, i) => P(i));
    this.members = this.roster.slice();
    this.online = this.roster.slice();
  }
  ctx(pid = '', file?: string): GameCtx {
    return { admin: pid === this.admin, now: this.now, members: this.members, roster: this.roster, online: this.online, ...(file ? { file } : {}) };
  }
  act(i: number, kind: string, data: Record<string, unknown> = {}, file?: string, step = this.r.step): boolean {
    const before = this.r;
    const pid = this.roster[i]!;
    this.r = telephoneRules.apply(this.r, { pid, seq: 1, kind: `telephone:${kind}`, data: JSON.parse(JSON.stringify({ step, ...data })) }, this.ctx(pid, file));
    if (this.r !== before) expect(parseTelephoneRoom(JSON.parse(JSON.stringify(this.r)))).toEqual(this.r);
    return this.r !== before;
  }
  tick(ms = 0): boolean {
    this.now += ms;
    const before = this.r;
    this.r = telephoneRules.tick!(this.r, this.ctx());
    return this.r !== before;
  }
  kick(i: number): void {
    this.members = this.members.filter((p) => p !== this.roster[i]);
    this.online = this.online.filter((p) => p !== this.roster[i]);
    this.tick();
  }
  get g(): RoomGame {
    return this.r.game!;
  }
  deal(sec = 0, players = this.members.map((p) => this.roster.indexOf(p))): this {
    expect(this.act(0, 'deal', { game: { id: `r${this.r.no}`, players, tasks: tasks(players.length), sec } })).toBe(true);
    return this;
  }
  view(i: number) {
    return viewFor(this.r, this.roster[i]!, this.members, this.roster);
  }
  /** Whoever sits there gives what the step wants. */
  give(i: number, empty = false): boolean {
    const w = this.view(i).work;
    if (!w) return false;
    if (w.kind === 'say') return this.act(i, 'give', { text: empty ? '' : `Слова ${this.g.k}.${i}` });
    return empty ? this.act(i, 'give', { none: true }) : this.act(i, 'give', {}, fingerprint(DRAWING(this.g.k * 15 + i)));
  }
  step(skip: number[] = []): this {
    const { k } = this.g;
    this.roster.forEach((_, i) => {
      if (this.g.phase === 'work' && this.g.k === k) this.give(i, skip.includes(i));
    });
    return this;
  }
  work(): this {
    while (this.g.phase === 'work') this.step();
    return this;
  }
}

it('the drawings of these tests are drawings', () => {
  const all = Array.from({ length: 390 }, (_, n) => DRAWING(n));
  expect(new Set(all.filter((d) => readSketch(d))).size).toBe(390);
});

describe('the round', () => {
  it.each([3, 4, 5, 6, 7, 8, 11, 12])('%i players: every chain passes other hands at every step', (n) => {
    const t = new Table(n).deal();
    const seen = Array.from({ length: n }, () => new Set<number>());
    for (let k = 0; k < stepsFor(n); k++) {
      expect(t.g.k).toBe(k);
      t.roster.forEach((_, s) => {
        const c = chainFor(s, k, n);
        expect(seen[s]!.has(c)).toBe(false);
        seen[s]!.add(c);
        const w = t.view(s).work!;
        expect(w.kind).toBe(k % 2 ? 'say' : 'draw');
        expect(w.seen).toBe(k ? linksOf(t.g, c).at(-1)!.text : t.g.tasks[s]!.text);
      });
      t.step();
    }
    expect(t.g.phase).toBe('show');
    for (let c = 0; c < n; c++) {
      const links = linksOf(t.g, c);
      expect(links.map((l) => l.by)).toEqual(links.map((_, j) => (c + j) % n));
      expect(links.map((l) => l.kind)).toEqual(links.map((_, j) => (j % 2 ? 'say' : 'draw')));
    }
  });

  it('is shown link by link, chain by chain, and then everybody leafs', () => {
    const t = new Table(3).deal().work();
    const said: [number, number][] = [];
    while (t.g.phase === 'show') {
      said.push([t.g.c, t.g.shown]);
      expect(t.act(1, 'next')).toBe(false); // only the admin
      expect(t.act(0, 'next')).toBe(true);
    }
    expect(said).toEqual([[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [1, 1], [1, 2], [1, 3], [1, 4], [2, 1], [2, 2], [2, 3], [2, 4]]);
    expect(t.g.phase).toBe('free');
    t.deal();
    expect([t.r.no, t.g.k, t.g.phase]).toEqual([2, 0, 'work']);
  });

  it('a second tap and a late one do nothing', () => {
    const t = new Table(4).deal();
    const { step } = t.r;
    expect(t.give(1)).toBe(true);
    expect(t.act(1, 'give', {}, fingerprint(DRAWING(90)))).toBe(false);
    [0, 2, 3].forEach((i) => t.give(i));
    expect(t.g.k).toBe(1);
    expect(t.act(1, 'give', { text: 'пізно' }, undefined, step)).toBe(false);
    t.work();
    const at = t.r.step;
    t.act(0, 'next');
    expect(t.act(0, 'next', {}, undefined, at)).toBe(false);
  });

  it('a drawing without its file is no turn; an empty one is skipped and the next one draws from the task', () => {
    const t = new Table(4).deal();
    expect(t.act(2, 'give', {})).toBe(false);
    t.step([2]);
    expect(t.g.chains[2]).toEqual([null]);
    // Seat 3 works on chain 2: the task itself is before them.
    expect(t.view(3).work).toEqual({ kind: 'draw', seen: t.g.tasks[2]!.text });
    expect(t.view(0).work!.kind).toBe('say');
    t.step();
    expect(linksOf(t.g, 2)).toHaveLength(1);
  });

  it('words are cleaned and cut', () => {
    const t = new Table(3).deal().step();
    t.act(0, 'give', { text: `  кіт\n${'я'.repeat(200)}` });
    const said = linksOf(t.g, chainFor(0, 1, 3)).at(-1)!.text;
    expect(said.startsWith('кіт я')).toBe(true);
    expect(said.length).toBeLessThanOrEqual(SAY_MAX);
  });

  it('an own task can be changed before the first drawing is given, and only then', () => {
    const t = new Table(3).deal();
    const other: Task = { text: 'Інше', at: [7, 7] };
    expect(t.act(1, 'task', { task: t.g.tasks[0] })).toBe(false); // somebody has it
    expect(t.act(1, 'task', { task: other })).toBe(true);
    expect(t.view(1).work!.seen).toBe('Інше');
    t.give(1);
    expect(t.act(1, 'task', { task: { ...other, text: 'Ще інше' } })).toBe(false);
    t.step();
    expect(t.act(0, 'task', { task: { ...other, text: 'Ще інше' } })).toBe(false);
  });
});

describe('the clock', () => {
  it('moves on by itself a little after the time is up', () => {
    const t = new Table(4).deal(60);
    expect(t.g.until - t.now).toBeGreaterThan(60_000);
    t.give(0);
    expect(t.tick(63_000)).toBe(false); // what they had is on its way
    t.give(1);
    expect(t.tick(6000)).toBe(true);
    expect([t.g.k, t.g.chains.map((c) => c[0] === null)]).toEqual([1, [false, false, true, true]]);
    expect(t.g.until).toBeGreaterThan(t.now + 60_000);
  });
  it('a new host waits for what went to the old one', () => {
    const t = new Table(3).deal(60);
    const late = { ...t.ctx(), now: t.g.until + 10_000, hostSince: t.g.until + 9000 };
    expect(telephoneRules.tick!(t.r, late)).toBe(t.r);
    expect(telephoneRules.tick!(t.r, { ...late, now: late.now + 6000 })).not.toBe(t.r);
  });
});

describe('people come and go', () => {
  it('nobody waits for whoever was removed, or whose phone is silent once half have given', () => {
    const t = new Table(5).deal();
    t.online = t.online.filter((p) => p !== P(4));
    [0, 1].forEach((i) => t.give(i));
    expect(t.g.k).toBe(0);
    t.kick(3);
    expect(t.g.k).toBe(0); // seat 2 still draws
    t.give(2);
    expect(t.g.k).toBe(1);
    expect(t.g.chains[3]).toEqual([null]);
  });
  it('a silent phone that is back gives its work', () => {
    const t = new Table(4).deal();
    t.online = [P(0), P(1), P(2)];
    t.give(0);
    t.online = t.roster.slice();
    [1, 2].forEach((i) => t.give(i));
    expect(t.g.k).toBe(0);
    t.give(3);
    expect(t.g.k).toBe(1);
  });
  it('the admin goes on without the rest only when most have given', () => {
    const t = new Table(4).deal();
    [0, 1].forEach((i) => t.give(i));
    expect(t.act(0, 'go')).toBe(false);
    t.give(2);
    expect(t.act(1, 'go')).toBe(false);
    expect(t.act(0, 'go')).toBe(true);
    expect(t.g.k).toBe(1);
  });
  it('the admin stops early: what is there is shown; nothing at all goes to the end', () => {
    const t = new Table(4).deal();
    expect(t.act(0, 'stop')).toBe(false);
    t.give(2);
    expect(t.act(0, 'stop')).toBe(true);
    expect([t.g.phase, chainsToShow(t.g), t.g.c]).toEqual(['show', [2], 2]);
    const u = new Table(3).deal(60);
    for (let k = 0; k < 3; k++) u.tick(70_000);
    expect([u.g.phase, chainsToShow(u.g)]).toEqual(['free', []]);
    expect(u.view(1).chains).toEqual([]);
  });
  it('whoever comes in the middle watches the counter, sees no secret and plays in the next round', () => {
    const t = new Table(4).deal(0, [0, 1, 2]);
    expect(t.view(3)).toMatchObject({ mySeat: -1, work: null, chains: [] });
    expect(t.act(3, 'give', {}, fingerprint(DRAWING(1)))).toBe(false);
    t.work();
    expect(t.view(3).chains).toHaveLength(3);
    while (t.g.phase === 'show') t.act(0, 'next');
    t.deal();
    expect(t.view(3).mySeat).toBe(3);
  });
  it('nobody deals over a round, from outside the room, or with a wrong number of people', () => {
    const t = new Table(4);
    const game = (players: number[]) => ({ game: { id: 'x', players, tasks: tasks(players.length), sec: 0 } });
    expect(t.act(1, 'deal', game([0, 1, 2]))).toBe(false);
    for (const bad of [[0, 1], [0, 1, 1], [0, 1, 9]]) expect(t.act(0, 'deal', game(bad))).toBe(false);
    t.deal();
    expect(t.act(0, 'deal', game([0, 1, 2]))).toBe(false);
    expect(t.act(0, 'lobby')).toBe(true);
    expect(t.r.game).toBeNull();
  });
});

describe('what a phone may know', () => {
  it('only what lies before it, until the show', () => {
    const t = new Table(5).deal().step();
    for (let i = 0; i < 5; i++) {
      const v = t.view(i);
      expect(v.chains).toEqual([]);
      const said = JSON.stringify(v);
      t.g.tasks.forEach((x) => expect(said).not.toContain(x.text));
      expect(v.work!.seen).toBe(t.g.chains[chainFor(i, 1, 5)]![0]);
    }
  });
  it('the shelf brings first what the step needs', () => {
    const { named, due } = telephoneRules.files!;
    const t = new Table(4).deal();
    expect([named(t.r), due(t.r)]).toEqual([[], []]);
    t.give(0);
    expect([named(t.r).length, due(t.r).length]).toEqual([1, 0]); // nobody looks at it yet
    [1, 2, 3].forEach((i) => t.give(i));
    expect([...due(t.r)].sort()).toEqual([...named(t.r)].sort());
    t.step();
    expect([named(t.r).length, due(t.r).length]).toEqual([4, 0]); // now everybody draws from words
    t.work();
    expect(due(t.r)).toEqual(linksOf(t.g, 0).filter((l) => l.kind === 'draw').map((l) => l.text));
  });
});

describe('on the wire', () => {
  it('the largest table with the longest words fits one message', () => {
    const t = new Table(MAX_PLAYERS);
    const wide = (n: number, i: number) => `${String.fromCharCode(1040 + i)}${'Ж'.repeat(n)}`.slice(0, n);
    t.roster.forEach((_, i) => t.act(i, 'name', { name: wide(NAME_MAX, i) }));
    t.act(0, 'settings', { settings: { sec: 120 } });
    t.act(0, 'deal', { game: { id: 'r'.repeat(40), players: t.roster.map((_, i) => i), tasks: t.roster.map((_, i) => ({ text: wide(TASK_MAX, i), at: [4999, 4999] })), sec: 120 } });
    while (t.g.phase === 'work') {
      const { k } = t.g;
      t.roster.forEach((_, i) => {
        if (t.g.k !== k || t.g.phase !== 'work') return;
        if (t.view(i).work!.kind === 'say') t.act(i, 'give', { text: wide(SAY_MAX, i) });
        else t.give(i);
      });
    }
    expect(t.g.chains.every((c) => c.length === 8 && !c.includes(null))).toBe(true);
    const state: RoomState<TelephoneRoom> = {
      roomId: 'f'.repeat(32),
      creator: P(0),
      epoch: 99,
      rev: 99_999,
      host: P(0),
      members: t.roster,
      kicked: [],
      open: true,
      asks: [],
      kg: 3,
      admin: Array.from({ length: 5 }, (_, n) => ({ n, to: P(n), sig: 'f'.repeat(128) })),
      acks: Object.fromEntries(t.roster.map((p) => [p, 9999])),
      lostHost: P(1),
      game: t.r,
    };
    const view: View = { succ: t.roster.slice(1), ages: Object.fromEntries(t.roster.map((p) => [p, 99_999])), stable: 99_999 };
    const size = encodeMsg({ t: 'snap', from: P(0), ep: 99, rev: 99_999, hostNow: 1_800_000_000_000, state, view })!.length;
    expect(size).toBeLessThan(MAX_BODY_BYTES - 1800);
  });

  it('refuses damaged and foreign rooms', () => {
    const t = new Table(4).deal().step().step([1]);
    const ok = JSON.parse(JSON.stringify(t.r));
    expect(parseTelephoneRoom(ok)).toEqual(t.r);
    const game = (patch: object) => ({ ...ok, game: { ...ok.game, ...patch } });
    const bads = [null, [], {}, { ...ok, g: 'artist-1' }, { ...ok, v: 2 }, game({ players: [0, 1, 2] }), game({ players: [0, 1, 2, 9999] }), game({ k: 9 }), game({ k: 0 }), game({ phase: 'x' }), game({ until: 'x' }), game({ shown: 99 }), game({ tasks: [] }), game({ chains: [] }), game({ chains: ok.game.chains.map(() => ['кіт', 'кіт']) })];
    for (const bad of bads) expect(parseTelephoneRoom(bad)).toBeNull();
    expect(roomKind(ok)).toBe('ours');
    expect(roomKind({ g: 'telephone-9' })).toBe('other-version');
    expect(roomKind({ g: 'artist-1' })).toBe('other-game');
  });

  it('any noise leaves the room whole', () => {
    let s = 7;
    const rnd = (n: number) => (s = (Math.imul(s, 1103515245) + 12345) >>> 1) % n;
    const pick = <T,>(xs: readonly T[]): T => xs[rnd(xs.length)]!;
    for (let round = 0; round < 60; round++) {
      const t = new Table(3 + rnd(6)).deal(pick([0, 60]));
      for (let i = 0; i < 150; i++) {
        const who = rnd(t.roster.length);
        if (rnd(60) === 0 && t.members.length > 3 && who > 0) t.kick(who);
        if (rnd(20) === 0) t.tick(rnd(90_000));
        if (!t.members.includes(t.roster[who]!)) continue;
        const data = { text: pick(['', 'Кіт', 7, null]), none: pick([true, false, 1]), task: pick([null, {}, { text: 'Дім', at: [1, 2] }]), settings: pick([null, {}, { sec: 60 }]), name: pick(['', 'Оля', 7]), ...(rnd(4) ? {} : { step: pick([-1, 0, 5]) }) };
        t.act(who, pick(['name', 'settings', 'deal', 'give', 'give', 'give', 'give', 'task', 'go', 'stop', 'next', 'next', 'all', 'lobby', 'x']), data, rnd(3) ? fingerprint(DRAWING(rnd(390))) : undefined);
        t.view(who);
        telephoneRules.files!.named(t.r);
        telephoneRules.files!.due(t.r);
      }
    }
  });
});

describe('on the simulator', () => {
  it('a whole round over a bad network, with the host lost in the middle: every drawing is on every phone', () => {
    const sim = new Sim<TelephoneRoom>(telephoneRules, { seed: 11, loss: 0.15, dup: 0.1 });
    const pids = [0, 1, 2, 3, 4].map(P);
    const until = (cond: () => boolean, what: string, ms = 120_000) => {
      for (let i = 0; i < ms; i += 250) {
        if (cond()) return;
        sim.run(250);
      }
      throw new Error(`timed out: ${what}`);
    };
    sim.create(P(0), EMPTY_ROOM);
    pids.slice(1).forEach((p) => sim.join(p));
    until(() => pids.every((p) => sim.node(p).joined && sim.node(p).room!.members.length === 5), 'join');
    const admin = P(1);
    sim.do(P(0), (node, now) => node.transferAdmin(admin, now));
    until(() => pids.every((p) => sim.node(p).room!.admin.length === 2), 'the rights');
    let live = pids;
    const room = (p = admin) => sim.node(p).room!.game;
    const roster = () => sim.node(admin).room!.members;
    const act = (p: Pid, kind: string, data: Record<string, unknown> = {}, file?: string) => sim.act(p, `telephone:${kind}`, { step: room(p).step, ...data }, file);
    act(admin, 'deal', { game: { id: 'r1', players: [0, 1, 2, 3, 4], tasks: tasks(5), sec: 0 } });
    let n = 0;
    const step = (k: number) => {
      until(() => live.every((p) => room(p).game?.k === k), `step ${k}`);
      live.forEach((p) => {
        const w = viewFor(room(p), p, live, roster()).work!;
        // Whoever describes has the drawing by then, or gets it in a moment.
        if (w.kind === 'say') until(() => sim.node(p).files().has(w.seen), 'the drawing');
        if (w.kind === 'draw') act(p, 'give', {}, DRAWING(n++));
        else act(p, 'give', { text: `Слова ${n++}` });
      });
    };
    step(0);
    step(1);
    until(() => live.every((p) => room(p).game!.k === 2), 'step 2');
    const before = room().game!.chains.map((c) => c.slice(0, 2));
    sim.setOnline(P(0), false);
    live = pids.slice(1);
    until(() => live.every((p) => sim.node(p).room!.host !== P(0)), 'takeover', 400_000);
    expect(room().game!.chains.map((c) => c.slice(0, 2))).toEqual(before);
    step(2);
    step(3);
    until(() => live.every((p) => room(p).game!.phase === 'show'), 'the show');
    until(() => live.every((p) => telephoneRules.files!.named(room(p)).every((fp) => sim.node(p).files().has(fp))), 'all drawings');
    expect(room().game!.chains.filter((c) => c.includes(null)).length).toBeGreaterThan(0); // the lost phone's turns
    // Everybody keeps the seat they had, whatever the order they came in.
    expect(live.map((p) => seatOf(room(), p, roster())).sort()).toEqual([1, 2, 3, 4]);
    live.forEach((p) => expect(hasGiven(room().game!, seatOf(room(), p, roster()))).toBe(true));
  });
});
