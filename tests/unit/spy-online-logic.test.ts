/**
 * «Шпигун» online rules (src/games/spy/online/logic.ts), pure: the deal, secrecy of each phone's view,
 * the timer in room time, re-checks, the vote, the spy's guess, the reveal, rounds, joins and drops.
 */
import { describe, expect, it } from 'vitest';
import { EMPTY_ROOM, SPY_ONLINE_V, cannotNear, createDeal, parseSpyRoom, phaseOf, spyRules, viewFor, type SpyRoom, type SpySettings } from '../../src/games/spy/online/logic';
import { buildPool } from '../../src/games/spy/logic/pool';
import { BUILTIN_MODULES } from '../../src/games/spy/data/builtin';
import { DEFAULT_RULES, spyTitle } from '../../src/games/spy/logic/engine';
import type { GameCtx, Intent } from '../../src/core/net/types';

const P = (c: string) => c.repeat(64);
const A = P('a');
const B = P('b');
const C = P('c');
const D = P('d');
const E = P('e');
const members = [A, B, C, D];
const pool = buildPool(BUILTIN_MODULES.slice(0, 1).map((m) => ({ id: m.id, locations: m.locations })));
const settings: SpySettings = { mode: 'words', spies: 1, timer: 120, modules: ['x'], rules: DEFAULT_RULES, allowGuess: true };

let seq = 0;
function apply(r: SpyRoom, pid: string, kind: string, data: unknown = null, ctx: Partial<GameCtx> = {}): SpyRoom {
  const i: Intent = { pid, seq: ++seq, kind, data };
  return spyRules.apply(r, i, { admin: pid === A, now: 1_000_000, members, ...ctx });
}

/** A dealt room with fixed randomness: seats A, B, C, D. */
function dealt(seats = members, now = 1_000_000): SpyRoom {
  let r = apply(EMPTY_ROOM, A, 'spy:settings', { settings });
  let x = 7;
  const rng = () => (x = (x * 1103515245 + 12345) >>> 0);
  const { game, history } = createDeal({ settings, seats, room: r, members, pool, moduleName: () => 'Набір', now, rng });
  r = apply(r, A, 'spy:deal', { seats, game, history });
  return r;
}

function spyOf(r: SpyRoom): string {
  return r.seats[r.game!.spies[0]!]!;
}
function civilianOf(r: SpyRoom): string {
  return r.seats.find((p) => p !== spyOf(r))!;
}

describe('deal', () => {
  it('the admin deals as offline; the host installs it with the frozen list', () => {
    const r = dealt();
    expect(phaseOf(r)).toBe('deal');
    expect(r.round).toBe(1);
    expect(r.seats).toEqual(members);
    expect(r.game!.list!.length).toBeGreaterThan(1);
    expect(r.game!.list).toContain(r.game!.location);
  });

  it('rejects a deal from a non-admin, with non-members, a size mismatch or too few players', () => {
    const base = apply(EMPTY_ROOM, A, 'spy:settings', { settings });
    const { game, history } = createDeal({ settings, seats: members, room: base, members, pool, moduleName: () => '', now: 1_000_000 });
    expect(apply(base, B, 'spy:deal', { seats: members, game, history })).toBe(base);
    expect(apply(base, A, 'spy:deal', { seats: [A, B, C, E], game, history })).toBe(base);
    expect(apply(base, A, 'spy:deal', { seats: [A, B, C], game, history })).toBe(base);
    expect(apply(base, A, 'spy:deal', { seats: [A, B], game: { ...game, players: game.players.slice(0, 2) }, history })).toBe(base);
    expect(apply(base, A, 'spy:deal', { seats: members, game: { ...game, list: null }, history })).toBe(base);
  });
});

describe('«Схоже слово»', () => {
  const pairs = [['Кава', 'Чай'], ['Річка', 'Озеро'], ['Кіт', 'Пес']] as const;
  const near: SpySettings = { ...settings, mode: 'near' };
  /** Everybody has said what their app can do; `old` have not. */
  const room = (old: string[] = []) =>
    members.reduce((r, p) => apply(r, p, 'spy:name', old.includes(p) ? { name: '' } : { name: '', v: SPY_ONLINE_V }), apply(EMPTY_ROOM, A, 'spy:settings', { settings: near }));
  const deal = (r: SpyRoom, seats = members) => apply(r, A, 'spy:deal', { seats, ...createDeal({ settings: near, seats, room: r, members, pool: [], pairs, moduleName: () => '', now: 1_000_000 }) });

  it('is dealt only when every phone in the round has said that it can play it', () => {
    expect(room().settings!.mode).toBe('near');
    expect(phaseOf(deal(room()))).toBe('deal');
    const r = room([C]);
    expect(cannotNear(r, members)).toEqual([C]);
    expect(deal(r)).toBe(r);
    // Without that phone the others may play.
    expect(phaseOf(deal(r, [A, B, D]))).toBe('deal');
    // A room that went through an old host has forgotten everybody.
    const { apps: _, ...old } = room();
    expect(deal(old)).toBe(old);
    expect(parseSpyRoom(JSON.parse(JSON.stringify(old)), 1_000_000)!.apps).toBeUndefined();
  });

  it('no phone learns that it is the spy: not from its card, not from its buttons', () => {
    let r = deal(room());
    for (const p of members) r = apply(r, p, 'spy:ready');
    expect(phaseOf(r)).toBe('round');
    const words = new Set<string>();
    for (const p of members) {
      const v = viewFor(r, p, members, 1_000_000);
      words.add(v.card!.title);
      expect(v.card!.spy).toBe(false);
      expect(v.canGuess).toBe(false);
      expect(v.locations).toEqual([]);
      expect(JSON.stringify(v)).not.toContain(p === spyOf(r) ? r.game!.location : r.game!.near!);
    }
    expect(words.size).toBe(2);
    expect(apply(r, spyOf(r), 'spy:guess', { text: r.game!.location })).toBe(r);
  });

  it('opens the names first and the word when the admin says so', () => {
    let r = deal(room());
    r = apply(r, A, 'spy:start');
    r = apply(r, A, 'spy:reveal');
    let v = viewFor(r, B, members, 1_000_000).reveal!;
    expect(v.spyPids).toEqual([spyOf(r)]);
    expect([v.location, v.near]).toEqual([null, null]);
    expect(apply(r, B, 'spy:word')).toBe(r);
    r = parseSpyRoom(JSON.parse(JSON.stringify(apply(r, A, 'spy:word'))), 1_000_000)!;
    v = viewFor(r, B, members, 1_000_000).reveal!;
    expect([v.location, v.near]).toEqual([r.game!.location, r.game!.near]);
    expect(apply(r, A, 'spy:word')).toBe(r);
  });

  it('a seat that goes on with another device waits for what that device can do', () => {
    const r = spyRules.moveSeat!(room(), B, E);
    expect(cannotNear(r, [A, E, C, D])).toEqual([E]);
    expect(cannotNear(apply(r, E, 'spy:name', { name: 'Б', v: SPY_ONLINE_V }, { members: [A, E, C, D] }), [A, E, C, D])).toEqual([]);
  });
});

describe('secrecy of each phone', () => {
  it('a view holds only its own card; the location and the spies only at the reveal', () => {
    const r = dealt();
    const spy = spyOf(r);
    for (const p of members) {
      const v = viewFor(r, p, members, 1_000_000);
      expect(v.card).not.toBeNull();
      if (p === spy) {
        expect(v.card!.spy).toBe(true);
        expect(v.card!.title).toBe(spyTitle());
      } else {
        expect(v.card!.spy).toBe(false);
        expect(v.card!.title).toBe(r.game!.location);
      }
      expect(v.reveal).toBeNull();
      // Nothing about other players' roles: player entries carry no role fields.
      for (const pl of v.players) expect(Object.keys(pl).sort()).toEqual(['checks', 'me', 'name', 'pid', 'ready', 'seated', 'voted']);
      // The spy's own view never contains the location outside the public list.
      if (p === spy) expect(JSON.stringify({ ...v, locations: [] })).not.toContain(r.game!.location);
    }
  });

  it('only the spy can guess, and only from its own view', () => {
    let r = dealt();
    for (const p of members) r = apply(r, p, 'spy:ready');
    for (const p of members) expect(viewFor(r, p, members, 1_000_000).canGuess).toBe(p === spyOf(r));
  });

  it('a player who joined after the deal waits without a card', () => {
    const r = dealt();
    const v = viewFor(r, E, [...members, E], 1_000_000);
    expect(v.seated).toBe(false);
    expect(v.card).toBeNull();
  });
});

describe('round', () => {
  it('starts when every seated player has looked, or when the admin starts it', () => {
    let r = dealt();
    for (const p of [A, B, C]) r = apply(r, p, 'spy:ready');
    expect(phaseOf(r)).toBe('deal');
    r = apply(r, D, 'spy:ready');
    expect(phaseOf(r)).toBe('round');
    let s = dealt();
    s = apply(s, B, 'spy:start');
    expect(phaseOf(s)).toBe('deal');
    s = apply(s, A, 'spy:start');
    expect(phaseOf(s)).toBe('round');
  });

  it('runs the timer in room time and opens the vote when it runs out', () => {
    let r = dealt();
    r = apply(r, A, 'spy:start', null, { now: 1_000_000 });
    const v = viewFor(r, B, members, 1_060_000);
    expect(v.timer!.left).toBe(60_000);
    expect(spyRules.tick!(r, { now: 1_100_000, members })).toBe(r);
    const t = spyRules.tick!(r, { now: 1_121_000, members });
    expect(phaseOf(t)).toBe('vote');
  });

  it('an admin who was not dealt in still leads the round, without a card of their own', () => {
    let r = dealt([B, C, D]);
    expect(viewFor(r, A, members, 1_000_000).seated).toBe(false);
    r = apply(r, A, 'spy:ready');
    r = apply(r, A, 'spy:check');
    expect(viewFor(r, A, members, 1_000_000).card).toBeNull();
    r = apply(r, A, 'spy:start');
    expect(phaseOf(r)).toBe('round');
    r = apply(r, A, 'spy:reveal');
    expect(phaseOf(r)).toBe('reveal');
    // The white crows stand where the spies sit, whatever they are called.
    expect(viewFor(r, A, members, 1_000_000).reveal!.spyPids).toEqual(r.game!.spies.map((s) => r.seats[s]));
  });

  it('a second look while the others still look at their cards counts too', () => {
    let r = dealt();
    r = apply(r, C, 'spy:check'); // the first look is no second look
    expect(r.game!.checks).toEqual([0, 0, 0, 0]);
    r = apply(r, C, 'spy:ready');
    r = apply(r, C, 'spy:check');
    expect(phaseOf(r)).toBe('deal');
    expect(viewFor(r, A, members, 1_000_000).players.find((p) => p.pid === C)!.checks).toBe(1);
  });

  it('counts re-checks publicly', () => {
    let r = dealt();
    r = apply(r, A, 'spy:start');
    r = apply(r, C, 'spy:check');
    r = apply(r, C, 'spy:check');
    const v = viewFor(r, A, members, 1_000_000);
    expect(v.players.find((p) => p.pid === C)!.checks).toBe(2);
  });
});

describe('vote «Хто шпигун?»', () => {
  const inRound = () => apply(dealt(), A, 'spy:start');

  it('allows changing a vote, never for oneself, and hides the tally until it closes', () => {
    let r = apply(inRound(), A, 'spy:vote-open');
    expect(phaseOf(r)).toBe('vote');
    r = apply(r, B, 'spy:vote', { target: C });
    r = apply(r, B, 'spy:vote', { target: D });
    expect(apply(r, C, 'spy:vote', { target: C })).toBe(r);
    const v = viewFor(r, A, members, 1_000_000);
    expect(v.vote!.voted).toBe(1);
    expect(v.vote!.tally).toBeNull();
    expect(viewFor(r, B, members, 1_000_000).vote!.mine).toBe(D);
  });

  it('closes when everyone voted; shows the tally without a verdict', () => {
    let r = apply(inRound(), A, 'spy:vote-open');
    r = apply(r, A, 'spy:vote', { target: B });
    r = apply(r, B, 'spy:vote', { target: C });
    r = apply(r, C, 'spy:vote', { target: B });
    expect(phaseOf(r)).toBe('vote');
    r = apply(r, D, 'spy:vote', { target: B });
    expect(phaseOf(r)).toBe('results');
    const tally = viewFor(r, D, members, 1_000_000).vote!.tally!;
    expect(tally[0]).toMatchObject({ pid: B, votes: 3 });
    expect(tally[1]).toMatchObject({ pid: C, votes: 1 });
    expect(viewFor(r, D, members, 1_000_000).reveal).toBeNull();
    // The table plays on, or the admin reveals.
    expect(phaseOf(apply(r, A, 'spy:continue'))).toBe('round');
    expect(phaseOf(apply(r, A, 'spy:reveal'))).toBe('reveal');
  });

  it('after a tie the admin opens a new vote with no ballots in it; nobody else can', () => {
    let r = apply(inRound(), A, 'spy:vote-open');
    r = apply(r, A, 'spy:vote', { target: B });
    r = apply(r, B, 'spy:vote', { target: A });
    r = apply(r, A, 'spy:vote-close');
    expect(phaseOf(r)).toBe('results');
    expect(apply(r, B, 'spy:vote-open')).toBe(r);
    r = apply(r, A, 'spy:vote-open');
    expect(phaseOf(r)).toBe('vote');
    expect(viewFor(r, A, members, 1_000_000).vote).toMatchObject({ mine: null, voted: 0, tally: null });
  });

  it('«До кімнати» puts the finished round away and keeps the history; only the admin, only after the reveal', () => {
    let r = inRound();
    expect(apply(r, A, 'spy:lobby')).toBe(r);
    r = apply(r, A, 'spy:reveal');
    expect(apply(r, B, 'spy:lobby')).toBe(r);
    const { history, round } = r;
    r = apply(r, A, 'spy:lobby');
    expect(phaseOf(r)).toBe('lobby');
    expect(r).toMatchObject({ game: null, seats: [], vote: null, guess: null, round, history });
    expect(parseSpyRoom(JSON.parse(JSON.stringify(r)), 1_000_000)).toEqual(r);
  });

  it('the admin closes a vote with missing ballots, which the view counts', () => {
    let r = apply(inRound(), A, 'spy:vote-open');
    r = apply(r, A, 'spy:vote', { target: B });
    expect(apply(r, B, 'spy:vote-close')).toBe(r);
    r = apply(r, A, 'spy:vote-close');
    const v = viewFor(r, A, members, 1_000_000);
    expect(v.vote!.open).toBe(false);
    expect(v.vote!.missing).toBe(3);
  });

  it('a player who left no longer holds the vote open', () => {
    let r = apply(inRound(), A, 'spy:vote-open');
    for (const p of [A, B, C]) r = apply(r, p, 'spy:vote', { target: p === A ? B : A });
    expect(phaseOf(r)).toBe('vote');
    const t = spyRules.tick!(r, { now: 1_000_000, members: [A, B, C] });
    expect(phaseOf(t)).toBe('results');
  });
});

describe("the spy's guess", () => {
  it('only the spy, only once, only a listed location; it ends the round', () => {
    let r = apply(dealt(), A, 'spy:start');
    const spy = spyOf(r);
    const loc = r.game!.location;
    expect(apply(r, civilianOf(r), 'spy:guess', { text: loc })).toBe(r);
    expect(apply(r, spy, 'spy:guess', { text: 'Не з цього списку' })).toBe(r);
    const right = apply(r, spy, 'spy:guess', { text: loc.toUpperCase() });
    expect(phaseOf(right)).toBe('reveal');
    expect(right.guess).toMatchObject({ by: spy, ok: true, text: loc });
    expect(apply(right, spy, 'spy:guess', { text: loc })).toBe(right);
    const wrongText = r.game!.list!.find((x) => x !== loc)!;
    const wrong = apply(r, spy, 'spy:guess', { text: wrongText });
    expect(wrong.guess!.ok).toBe(false);
    const v = viewFor(wrong, B, members, 1_000_000);
    expect(v.reveal!.location).toBe(loc);
    expect(v.reveal!.spies).toEqual([r.game!.players[r.game!.spies[0]!]]);
    expect(v.guess!.text).toBe(wrongText);
  });

  it('is off when the admin switched it off', () => {
    let r = apply(EMPTY_ROOM, A, 'spy:settings', { settings: { ...settings, allowGuess: false } });
    const { game, history } = createDeal({ settings, seats: members, room: r, members, pool, moduleName: () => '', now: 1_000_000 });
    r = apply(apply(r, A, 'spy:deal', { seats: members, game, history }), A, 'spy:start');
    const spy = spyOf(r);
    expect(apply(r, spy, 'spy:guess', { text: r.game!.location })).toBe(r);
    expect(viewFor(r, spy, members, 1_000_000).canGuess).toBe(false);
  });
});

describe('rounds, joins and drops', () => {
  it('the next round seats a player who joined in between; history carries over', () => {
    let r = apply(apply(dealt(), A, 'spy:start'), A, 'spy:reveal');
    const all = [...members, E];
    const { game, history } = createDeal({ settings, seats: all, room: r, members: all, pool, moduleName: () => '', now: 1_000_000 });
    r = spyRules.apply(r, { pid: A, seq: ++seq, kind: 'spy:deal', data: { seats: all, game, history } }, { admin: true, now: 1_000_000, members: all });
    expect(r.round).toBe(2);
    expect(r.seats).toContain(E);
    expect(r.history.recent.length).toBe(2);
    expect(viewFor(r, E, all, 1_000_000).card).not.toBeNull();
  });

  it('a kicked player does not hold up the deal', () => {
    let r = dealt();
    for (const p of [A, B, C]) r = apply(r, p, 'spy:ready');
    expect(phaseOf(spyRules.tick!(r, { now: 1_000_000, members: [A, B, C] }))).toBe('round');
  });

  it('names are cleaned and unique', () => {
    let r = apply(EMPTY_ROOM, A, 'spy:name', { name: '  Олег  ' });
    r = apply(r, B, 'spy:name', { name: 'олег' });
    expect(r.names[A]).toBe('Олег');
    expect(r.names[B]).toBe('олег 2');
    r = apply(r, B, 'spy:name', { name: '' });
    expect(r.names[B]).toBeUndefined();
  });
});

describe('a look at the card', () => {
  it('counts for the round it was said in: a phone that was cut off says it late', () => {
    const r = dealt();
    expect(apply(r, B, 'spy:ready', { round: r.round - 1 }).ready).toEqual([]);
    expect(apply(r, B, 'spy:ready', { round: r.round }).ready).toEqual([B]);
    // An older version of the app does not say which.
    expect(apply(r, B, 'spy:ready').ready).toEqual([B]);
  });
});

describe('validation', () => {
  it('round-trips a room through JSON and rejects broken ones', () => {
    let r = apply(dealt(), A, 'spy:start');
    r = apply(r, A, 'spy:vote-open');
    r = apply(r, B, 'spy:vote', { target: C });
    const back = parseSpyRoom(JSON.parse(JSON.stringify(r)), 1_000_000);
    expect(back).toEqual(r);
    expect(parseSpyRoom({ v: 2 }, 0)).toBeNull();
    expect(parseSpyRoom({ ...r, seats: [A] }, 1_000_000)).toBeNull();
    expect(parseSpyRoom({ ...r, game: { v: 1 } }, 1_000_000)).toBeNull();
    expect(parseSpyRoom(JSON.parse(JSON.stringify(EMPTY_ROOM)), 0)).toEqual(EMPTY_ROOM);
  });
});
