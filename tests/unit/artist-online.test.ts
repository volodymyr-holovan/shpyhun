/** «Зайвий художник» online (docs/concepts/15-online-all.md §3): the rules of the room, its size, the simulator. */
import { describe, expect, it } from 'vitest';
import { encodeMsg, MAX_BODY_BYTES } from '../../src/core/net/protocol';
import { Sim } from '../../src/core/net/sim';
import type { GameCtx, Pid, RoomState, View } from '../../src/core/net/types';
import { NAME_MAX } from '../../src/core/state/roster';
import { createGame, drawerNow, linesInAll } from '../../src/games/artist/logic/engine';
import { finish, SIDE } from '../../src/games/artist/logic/line';
import { allThemes } from '../../src/games/artist/logic/themes';
import {
  artistRules,
  EMPTY_ROOM,
  leaders,
  packLine,
  parseArtistRoom,
  phaseOf,
  pointsIn,
  roomKind,
  seatOf,
  unpackLine,
  viewFor,
  withLine,
  type ArtistRoom,
} from '../../src/games/artist/online/logic';

const THEMES = allThemes.value;

const P = (i: number): Pid => (i + 1).toString(16).padStart(2, '0').repeat(32);
const LINE = packLine([100, 100, 300, 300]);
/** Numbers one after another, so every draw can be repeated. */
function seeded(seed = 1): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return (x ^ (x >>> 14)) >>> 0;
  };
}
const deal = (players: number[], cfg: { odd?: number; laps?: number } = {}, seed = 1) => {
  const { game, history } = createGame({ players: players.map(String), odd: cfg.odd ?? 1, laps: cfg.laps ?? 1, themes: THEMES }, EMPTY_ROOM.history, 5, seeded(seed));
  return { game, history };
};

/** A room on one host: every action goes through JSON, as it does on the wire. */
class Table {
  r: ArtistRoom = EMPTY_ROOM;
  roster: Pid[];
  members: Pid[];
  admin = P(0);
  constructor(n: number) {
    this.roster = Array.from({ length: n }, (_, i) => P(i));
    this.members = this.roster.slice();
  }
  ctx(pid = ''): GameCtx {
    return { admin: pid === this.admin, now: 0, members: this.members, roster: this.roster, online: this.members };
  }
  act(i: number, kind: string, data: Record<string, unknown> = {}, step = this.r.step): boolean {
    const before = this.r;
    const pid = this.roster[i]!;
    this.r = artistRules.apply(this.r, { pid, seq: 1, kind: `artist:${kind}`, data: JSON.parse(JSON.stringify({ step, ...data })) }, this.ctx(pid));
    if (this.r !== before) expect(parseArtistRoom(JSON.parse(JSON.stringify(this.r)))).toEqual(this.r);
    return this.r !== before;
  }
  /** The room without somebody. */
  kick(i: number): void {
    this.members = this.members.filter((p) => p !== this.roster[i]);
    this.r = artistRules.tick!(this.r, this.ctx());
  }
  get phase() {
    return phaseOf(this.r);
  }
  get g() {
    return this.r.game!;
  }
  /** Which member draws now. */
  get drawer(): number {
    return Number(this.g.players[drawerNow(this.g)!]);
  }
  deal(cfg: { odd?: number; laps?: number } = {}, players = this.members.map((p) => this.roster.indexOf(p))): this {
    expect(this.act(0, 'deal', deal(players, cfg))).toBe(true);
    return this;
  }
  looked(): this {
    this.members.forEach((p) => this.act(this.roster.indexOf(p), 'ready'));
    return this;
  }
  drawn(): this {
    while (this.phase === 'draw') expect(this.act(this.drawer, 'line', { line: LINE })).toBe(true);
    return this;
  }
  view(i: number) {
    return viewFor(this.r, this.roster[i]!, this.members, this.roster);
  }
}

describe('the round', () => {
  it('goes from the cards to the answers', () => {
    const t = new Table(4).deal();
    expect(t.phase).toBe('deal');
    [0, 1, 2].forEach((i) => t.act(i, 'ready'));
    expect(t.phase).toBe('deal');
    t.act(3, 'ready');
    expect(t.phase).toBe('draw');
    t.drawn();
    expect(t.phase).toBe('talk');
    expect(t.act(1, 'ballot')).toBe(false); // only the admin
    t.act(0, 'ballot');
    expect(t.phase).toBe('ballot');
    [0, 1, 2, 3].forEach((i) => t.act(i, 'vote', { seat: i === 2 ? 0 : 2 }));
    // The last ballot closes it.
    expect(t.phase).toBe('tally');
    expect(t.r.vote).toEqual({ k: 0, cand: [0, 1, 2, 3], b: null, n: [1, 0, 3, 0] });
    t.act(0, 'odd');
    expect(t.phase).toBe('answers');
    t.act(0, 'word');
    expect(t.phase).toBe('end');
    // Another round begins from here, and the starter's history goes with it.
    t.deal();
    expect([t.phase, t.r.no]).toEqual(['deal', 2]);
  });

  it('a line is taken from the one whose turn it is, once', () => {
    const t = new Table(4).deal({ laps: 2 }).looked();
    const [now, step] = [t.drawer, t.r.step];
    expect(t.act((now + 1) % 4, 'line', { line: LINE })).toBe(false);
    for (const bad of ['', 'AB', 'A*BC', '____', 7, null, 'A'.repeat((pointsIn(t.g) + 1) * 4)]) expect(t.act(now, 'line', { line: bad })).toBe(false);
    expect(t.act(now, 'line', { line: LINE })).toBe(true);
    // The same message once more, and a double tap.
    expect(t.act(now, 'line', { line: LINE }, step)).toBe(false);
    expect(t.act(now, 'line', { line: LINE })).toBe(false);
    expect(t.g.lines).toHaveLength(1);
  });

  it('the admin skips a turn, takes a line back and starts without somebody', () => {
    const t = new Table(3).deal({ laps: 2 });
    t.act(0, 'ready');
    expect(t.act(1, 'start')).toBe(false);
    t.act(0, 'start');
    const first = t.drawer;
    t.act(0, 'skip');
    expect(t.g.lines).toEqual(['']);
    t.act(0, 'back');
    expect([t.g.lines.length, t.drawer]).toEqual([0, first]);
    t.drawn();
    t.act(0, 'back');
    expect(t.phase).toBe('draw');
    expect(t.g.lines).toHaveLength(linesInAll(t.g) - 1);
  });

  it('counts every look at the own card after the first', () => {
    const t = new Table(3).deal();
    expect(t.act(1, 'check')).toBe(false);
    t.act(1, 'ready');
    t.act(1, 'check');
    t.act(0, 'start');
    t.act(1, 'check', {}, 0); // at an old scene too
    expect([t.g.opens, t.g.checks]).toEqual([[0, 2, 0], [0, 1, 0]]);
  });

  it('nobody deals over a round, from outside the room, or a finished one', () => {
    const t = new Table(4).deal();
    expect(t.act(0, 'deal', deal([0, 1, 2]))).toBe(false);
    t.act(0, 'lobby');
    expect(t.act(1, 'deal', deal([0, 1, 2]))).toBe(false);
    expect(t.act(0, 'deal', deal([0, 1, 9]))).toBe(false);
    const d = deal([0, 1, 2]);
    expect(t.act(0, 'deal', { ...d, game: { ...d.game, lines: [LINE] } })).toBe(false);
    expect(t.act(0, 'deal', { ...d, game: { ...d.game, phase: 'end' } })).toBe(false);
    expect(t.act(0, 'deal', d)).toBe(true);
  });
});

describe('the vote', () => {
  const atBallot = (n: number) => {
    const t = new Table(n).deal().looked().drawn();
    t.act(0, 'ballot');
    return t;
  };

  it('is secret, can be changed, and never goes to oneself', () => {
    const t = atBallot(4);
    expect(t.act(1, 'vote', { seat: 1 })).toBe(false);
    expect(t.act(1, 'vote', { seat: 9 })).toBe(false);
    t.act(1, 'vote', { seat: 0 });
    t.act(1, 'vote', { seat: 2 });
    expect(t.view(1).ballot).toMatchObject({ mine: 2, voted: [false, true, false, false] });
    expect(JSON.stringify(t.view(3).ballot)).toBe(JSON.stringify({ k: 0, cand: [0, 1, 2, 3], voted: [false, true, false, false], mine: -1 }));
    t.act(0, 'count');
    expect(t.view(3).tally).toEqual({ k: 0, cand: [0, 1, 2, 3], n: [0, 0, 1, 0], leaders: [2] });
  });

  it('a tie is voted on once more, among those who tied', () => {
    const t = atBallot(4);
    [1, 0, 1, 0].forEach((seat, i) => t.act(i, 'vote', { seat }));
    expect(leaders(t.r.vote!)).toEqual([0, 1]);
    t.act(0, 'ballot');
    expect(t.r.vote).toMatchObject({ k: 1, cand: [0, 1] });
    expect(t.act(2, 'vote', { seat: 3 })).toBe(false);
    [1, 0, 1, 0].forEach((seat, i) => t.act(i, 'vote', { seat }));
    // Again the same: that is the answer.
    expect(t.act(0, 'ballot')).toBe(false);
    expect(t.act(0, 'odd')).toBe(true);
  });

  it('nobody has voted: the same ballot again; and back to the talk', () => {
    const t = atBallot(3);
    t.act(0, 'count');
    expect(leaders(t.r.vote!)).toEqual([]);
    t.act(0, 'ballot');
    expect(t.r.vote).toMatchObject({ k: 0, cand: [0, 1, 2] });
    t.act(0, 'talk');
    expect([t.phase, t.r.vote]).toEqual(['talk', null]);
    // Once an answer is open there is no way back.
    t.act(0, 'ballot');
    t.act(0, 'count');
    t.act(0, 'odd');
    expect(t.act(0, 'talk')).toBe(false);
  });
});

describe('people come and go', () => {
  /** A member who is not the odd one, not the admin and not drawing now. */
  const plain = (t: Table) => t.g.players.map(Number).find((i) => i !== 0 && i !== t.drawer && !t.g.odd.includes(t.g.players.indexOf(String(i))))!;

  it('a removed player holds nothing up: not the deal, not their turn, not the vote', () => {
    const t = new Table(5).deal();
    const gone = plain({ ...t, g: t.g, drawer: -1 } as Table);
    t.members.forEach((p) => t.roster.indexOf(p) !== gone && t.act(t.roster.indexOf(p), 'ready'));
    expect(t.phase).toBe('deal');
    t.kick(gone);
    expect(t.phase).toBe('draw');
    t.drawn();
    expect(t.g.lines[t.g.players.length - 1 - ((t.g.first + t.g.players.length - 1 - gone) % t.g.players.length)]).toBe('');
    t.act(0, 'ballot');
    expect(t.r.vote!.cand).not.toContain(gone);
    const here = [0, 1, 2, 3, 4].filter((i) => i !== gone);
    here.forEach((i) => t.act(i, 'vote', { seat: here.find((x) => x !== i)! }));
    expect(t.phase).toBe('tally');
  });

  it('the turn of the one who is removed right then goes on', () => {
    const t = new Table(5).deal({ laps: 2 }).looked();
    if (t.drawer === 0 || t.g.odd.includes(t.drawer)) t.act(0, 'skip');
    if (t.drawer === 0 || t.g.odd.includes(t.drawer)) t.act(0, 'skip');
    const [k, now] = [t.g.lines.length, t.drawer];
    t.kick(now);
    expect(t.g.lines).toHaveLength(k + 1);
    expect(t.drawer).not.toBe(now);
  });

  it('without the odd one there is nobody to find', () => {
    const cards = new Table(4).deal();
    cards.kick(cards.g.odd[0]!);
    expect(cards.phase).toBe('lobby');
    const t = new Table(4).deal().looked();
    t.act(t.drawer, 'line', { line: LINE });
    t.kick(t.g.odd[0]!);
    expect(t.phase).toBe('end');
    expect(parseArtistRoom(JSON.parse(JSON.stringify(t.r)))).toEqual(t.r);
  });

  it('a guest sees the drawing and no secret, and plays in the next round', () => {
    const t = new Table(4).deal().looked();
    t.roster.push(P(9));
    t.members.push(P(9));
    const v = t.view(4);
    expect([v.mySeat, v.card]).toEqual([-1, null]);
    expect(t.act(4, 'line', { line: LINE })).toBe(false);
    expect(t.act(4, 'check')).toBe(false);
    t.drawn();
    t.act(0, 'ballot');
    expect(t.act(4, 'vote', { seat: 1 })).toBe(false);
    t.act(0, 'lobby');
    t.deal();
    expect(seatOf(t.r, P(9), t.roster)).toBe(4);
  });

  it('names are unique, and those of the people who left are forgotten at the next deal', () => {
    const t = new Table(4);
    t.act(1, 'name', { name: 'Оля' });
    t.act(2, 'name', { name: 'оля' });
    expect(t.r.names).toEqual(['', 'Оля', 'оля 2']);
    t.kick(1);
    t.deal();
    expect(t.r.names).toEqual(['', '', 'оля 2']);
    expect(t.view(3).table!.players).toEqual([expect.stringContaining('1'), 'оля 2', expect.stringContaining('4')]);
  });
});

describe('what a phone shows', () => {
  it('never the word to the odd one, and who that is to nobody', () => {
    const t = new Table(6).deal().looked();
    const { word } = t.g;
    const odd = t.g.odd[0]!;
    const secret = (i: number) => JSON.stringify({ ...t.view(i), card: null, table: { ...t.view(i).table, texts: [] } });
    for (const upTo of ['draw', 'talk', 'ballot', 'tally'] as const) {
      expect(t.phase).toBe(upTo);
      for (let i = 0; i < 6; i++) {
        const v = t.view(i);
        expect(v.card).toEqual(i === odd ? { odd: true, word: '' } : { odd: false, word });
        expect([v.table!.odd, v.table!.word, v.table!.at]).toEqual([[], '', 0]);
        expect(secret(i)).not.toContain(word);
      }
      if (upTo === 'draw') t.drawn();
      else if (upTo === 'talk') t.act(0, 'ballot');
      else if (upTo === 'ballot') t.act(0, 'count');
    }
    t.act(0, 'odd');
    expect(t.view(odd).table).toMatchObject({ odd: [odd], word: '' });
    t.act(0, 'word');
    expect(t.view(odd).table).toMatchObject({ odd: [odd], word });
  });

  it('puts the own line on the sheet before the room has it', () => {
    const t = new Table(3).deal().looked();
    const v = t.view(t.drawer);
    const w = withLine(v, [1, 2, 3, 4]);
    expect(w.table!.lines).toEqual([[1, 2, 3, 4]]);
    expect(w.drawer).toBe((v.drawer! + 1) % 3);
    t.act(t.drawer, 'line', { line: LINE });
    t.act(t.drawer, 'line', { line: LINE });
    expect(withLine(t.view(t.drawer), [1, 2]).phase).toBe('talk');
  });
});

describe('on the wire', () => {
  it('a line keeps its points', () => {
    const p = [0, 1, 63, 64, 999, SIDE];
    expect(packLine(p)).toHaveLength(p.length * 2);
    expect(unpackLine(packLine(p))).toEqual(p);
    expect(unpackLine('')).toEqual([]);
    for (const bad of ['A', 'AAA', 'AAAA!', '____', 'A'.repeat(4000)]) expect(unpackLine(bad)).toBeNull();
  });

  it('the largest drawing with the longest names fits one message', () => {
    const t = new Table(12);
    t.roster.forEach((_, i) => t.act(i, 'name', { name: `${String.fromCharCode(1040 + i)}${'Ж'.repeat(NAME_MAX)}` }));
    t.act(0, 'settings', { settings: { odd: 3, laps: 3, themes: ['Ж'.repeat(40), 'Щ'.repeat(40)], more: 40 } });
    t.deal({ odd: 3, laps: 3 }).looked();
    const most = pointsIn(t.g);
    expect(most).toBeGreaterThanOrEqual(80);
    // A scribble that no thinning can shorten below the limit.
    const wild = Array.from({ length: 5000 }, (_, i) => (i % 2 ? (i * 7919) % 1001 : (i * 104729) % 1001));
    const line = finish(wild, most)!;
    expect(line.length / 2).toBeLessThanOrEqual(most);
    const full = packLine(Array.from({ length: most * 2 }, () => SIDE));
    while (t.phase === 'draw') t.act(t.drawer, 'line', { line: full });
    t.act(0, 'ballot');
    const state: RoomState<ArtistRoom> = {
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
    // Room for rights that change hands many times (about 210 bytes each).
    expect(size).toBeLessThan(MAX_BODY_BYTES - 1800);
  });

  it('refuses damaged and foreign rooms', () => {
    const t = new Table(4).deal().looked().drawn();
    t.act(0, 'ballot');
    const ok = JSON.parse(JSON.stringify(t.r));
    expect(parseArtistRoom(ok)).toEqual(t.r);
    for (const bad of [null, [], {}, { ...ok, g: 'bunker-2' }, { ...ok, v: 2 }, { ...ok, game: { ...ok.game, players: ['a', 'b', 'c', 'd'] } }, { ...ok, game: { ...ok.game, lines: ['?'] } }, { ...ok, vote: { ...ok.vote, cand: [7] } }, { ...ok, vote: { ...ok.vote, b: [0] } }])
      expect(parseArtistRoom(bad)).toBeNull();
    expect(roomKind(ok)).toBe('ours');
    expect(roomKind({ g: 'artist-9' })).toBe('other-version');
    expect(roomKind({ g: 'mafia' })).toBe('other-game');
  });

  it('any noise leaves the room whole', () => {
    const rnd = seeded(7);
    const pick = <T,>(xs: readonly T[]): T => xs[rnd() % xs.length]!;
    const kinds = ['name', 'settings', 'deal', 'ready', 'line', 'vote', 'start', 'skip', 'back', 'ballot', 'count', 'talk', 'odd', 'word', 'check'];
    for (let round = 0; round < 60; round++) {
      const t = new Table(3 + (rnd() % 5)).deal({ laps: 1 + (rnd() % 2) }, undefined);
      for (let i = 0; i < 120; i++) {
        const who = rnd() % t.roster.length;
        if (rnd() % 60 === 0 && t.members.length > 3 && who > 0) t.kick(who);
        if (!t.members.includes(t.roster[who]!)) continue;
        t.act(who, pick(kinds), { line: LINE, seat: pick([-1, 0, 1, 2, 3, 9, 'x']), name: pick(['', 'Оля', 7]), settings: pick([null, {}, { odd: 2 }]), ...(rnd() % 3 ? {} : { step: pick([-1, 0, 5]) }) });
        t.view(who);
      }
    }
  });
});

describe('on the simulator', () => {
  it('a whole round over a bad network, with the host lost in the middle of the drawing', () => {
    const sim = new Sim<ArtistRoom>(artistRules, { seed: 11, loss: 0.15, dup: 0.1 });
    const pids = [0, 1, 2, 3].map(P);
    const until = (cond: () => boolean, what: string, ms = 120_000) => {
      for (let i = 0; i < ms; i += 250) {
        if (cond()) return;
        sim.run(250);
      }
      throw new Error(`timed out: ${what}`);
    };
    sim.create(P(0), EMPTY_ROOM);
    pids.slice(1).forEach((p) => sim.join(p));
    until(() => pids.every((p) => sim.node(p).joined && sim.node(p).room!.members.length === 4), 'join');
    let live = pids;
    // The rights move to another phone first, so the admin outlives the host.
    const admin = P(1);
    sim.do(P(0), (node, now) => node.transferAdmin(admin, now));
    until(() => pids.every((p) => sim.node(p).room!.admin.length === 2), 'the rights');
    const room = (p = live[1]!) => sim.node(p).room!.game;
    const roster = () => sim.node(live[1]!).room!.members;
    const act = (p: Pid, kind: string, data: Record<string, unknown> = {}) => sim.act(p, `artist:${kind}`, { step: room(p).step, ...data });
    const at = (phase: string) => until(() => live.every((p) => phaseOf(room(p)) === phase), phase);
    act(admin, 'deal', deal([0, 1, 2, 3], { laps: 2 }));
    at('deal');
    pids.forEach((p) => act(p, 'ready'));
    at('draw');
    const drawOne = () => {
      const g = room().game!;
      const k = g.lines.length;
      const p = roster()[Number(g.players[drawerNow(g)!])]!;
      act(live.includes(p) ? p : admin, live.includes(p) ? 'line' : 'skip', { line: LINE });
      until(() => live.every((x) => room(x).game!.lines.length > k), `line ${k}`);
    };
    for (let i = 0; i < 3; i++) drawOne();
    // The phone that holds the game dies; another one takes it over, the drawing with it.
    const lines = room().game!.lines;
    sim.setOnline(P(0), false);
    live = pids.slice(1);
    until(() => live.every((p) => sim.node(p).room!.host !== P(0)), 'takeover', 400_000);
    expect(room().game!.lines).toEqual(lines);
    while (phaseOf(room()) === 'draw') drawOne();
    at('talk');
    act(admin, 'ballot');
    at('ballot');
    live.forEach((p) => {
      const g = room(p).game!;
      const me = seatOf(room(p), p, roster());
      act(p, 'vote', { seat: g.players.findIndex((_, s) => s !== me) });
    });
    until(() => live.every((p) => room(p).vote!.b?.filter((x) => x >= 0).length === 3), 'ballots');
    act(admin, 'count');
    at('tally');
  });
});
