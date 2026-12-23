/**
 * Online «Мафія» (src/games/mafia/online/logic.ts), stages M0–M1: the engine's 'left' cause and
 * `vote.voters`, the host-side rules (deal, look, day, nominations, the secret vote with offline
 * voters out of the base, ties, elimination, last word, the end, removal), the slices of the plain
 * adapter, what each phone's view may contain, a whole day on the deterministic simulator, and the
 * worst-case snapshot size.
 */
import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/core/net/sim';
import { MAX_BODY_BYTES, bodySize } from '../../src/core/net/protocol';
import type { GameCtx, Intent, Pid } from '../../src/core/net/types';
import { createGame, DEFAULT_RULES, removePlayer, setCount, startVote, voteOutcome, abstentions, type MafiaGame } from '../../src/games/mafia/logic/engine';
import { isMafia, type RoleId } from '../../src/games/mafia/logic/roles';
import {
  EMPTY_ROOM,
  MAFIA_ONLINE_V,
  NOBODY,
  OFFLINE,
  NO_BALLOT,
  NOT_VOTING,
  ROLE_CODE,
  TIMES,
  mafiaRules,
  parseMafiaRoom,
  phaseOf,
  roleOfCode,
  sliceFor,
  slicesOf,
  viewFor,
  type MafiaOnlineSettings,
  type MafiaRoom,
  ONLINE_VOICE,
  mafiaSecret,
  narration,
  timerLine,
} from '../../src/games/mafia/online/logic';

const P = (i: number) => i.toString(16).padStart(2, '0').repeat(32);
const N = 6;
const members: Pid[] = Array.from({ length: N }, (_, i) => P(i + 1));
const A = members[0]!;
const settings: MafiaOnlineSettings = { mafia: 0, roles: ['doctor', 'commissar'], rules: { ...DEFAULT_RULES }, nightSec: 60, voice: 'off' };

let seq = 0;
let x = 12345;
const random = () => (x = (Math.imul(x, 1103515245) + 12345) >>> 0);
let NOW = 1_000_000;

function ctx(pid: Pid, extra: Partial<GameCtx> = {}): GameCtx {
  return { admin: pid === A, now: NOW, members, roster: members, online: members, random, ...extra };
}
function apply(r: MafiaRoom, pid: Pid, kind: string, data: unknown = null, extra: Partial<GameCtx> = {}): MafiaRoom {
  const i: Intent = { pid, seq: ++seq, kind, data };
  return mafiaRules.apply(r, i, ctx(pid, extra));
}
function tick(r: MafiaRoom, extra: Partial<GameCtx> = {}): MafiaRoom {
  const { admin: _a, ...c } = ctx(A, extra);
  return mafiaRules.tick!(r, c);
}
/** A step intent with the room's current gid and step. */
function step(r: MafiaRoom, pid: Pid, kind: string, extra: Record<string, unknown> = {}, c: Partial<GameCtx> = {}): MafiaRoom {
  return apply(r, pid, kind, { gid: r.gid, step: r.pub!.step, ...extra }, c);
}

function lobby(): MafiaRoom {
  let r: MafiaRoom = EMPTY_ROOM;
  members.forEach((p, i) => (r = apply(r, p, 'mafia:name', { name: `Гравець-${i}`, v: MAFIA_ONLINE_V })));
  return apply(r, A, 'mafia:settings', { round: 0, settings });
}

function dealt(): MafiaRoom {
  return apply(lobby(), A, 'mafia:deal', { round: 0 });
}

/** Dealt and everyone looked: Day 1 (no first-night kill, no Cupid). */
function day1(): MafiaRoom {
  let r = dealt();
  for (const p of members) r = step(r, p, 'mafia:seen');
  return r;
}

const roles = (r: MafiaRoom): RoleId[] => r.secret!.game.players.map((p) => p.role);

describe('engine changes (M0)', () => {
  const ROLES: RoleId[] = ['mafia', 'civilian', 'civilian', 'doctor', 'commissar', 'civilian'];
  // createGame shuffles: set the seats by hand.
  const g0 = (): MafiaGame => {
    const g = createGame(['a', 'b', 'c', 'd', 'e', 'f'], ROLES, 'phone', DEFAULT_RULES, 0);
    return { ...g, players: g.players.map((p, i) => ({ ...p, role: ROLES[i]! })) };
  };

  it("removePlayer: cause 'left', the lovers follow, the win check runs", () => {
    let g: MafiaGame = { ...g0(), phase: 'day', lovers: [1, 2] };
    g = removePlayer(g, 1);
    expect(g.players[1]!.out?.cause).toBe('left');
    expect(g.players[2]!.alive).toBe(false);
    expect(g.players[2]!.out?.cause).toBe('lover');
    // The only mafioso leaves: the town wins.
    expect(removePlayer(g, 0).winner).toBe('town');
  });

  it('removePlayer drops the player from a running vote', () => {
    const g = startVote({ ...g0(), phase: 'day' }, [1, 2]);
    expect(removePlayer(g, 1).vote!.nominees).toEqual([2]);
  });

  it('vote.voters sets the base; offline (unset) keeps every living player', () => {
    let g = startVote({ ...g0(), phase: 'day' }, [1, 2]);
    g = setCount(g, 1, 3);
    // 6 living: 3 of 6 is not more than the 3 «Нікого».
    expect(voteOutcome(g)).toEqual({ kind: 'none' });
    expect(abstentions(g)).toBe(3);
    // Two were offline and are left out: 3 of 4 wins.
    g = { ...g, vote: { ...g.vote!, voters: 4 } };
    expect(abstentions(g)).toBe(1);
    expect(voteOutcome(g)).toEqual({ kind: 'out', seats: [1] });
  });
});

describe('lobby and deal', () => {
  it('names are unique and versions recorded', () => {
    let r = lobby();
    r = apply(r, members[1]!, 'mafia:name', { name: 'Гравець-0', v: MAFIA_ONLINE_V });
    expect(r.names[1]).toBe('Гравець-0 2');
    expect(r.vers.every((v) => v === MAFIA_ONLINE_V)).toBe(true);
  });

  it('only the admin deals, for 5–16 players on the same rules version; the host deals', () => {
    const r = lobby();
    expect(apply(r, members[1]!, 'mafia:deal', { round: 0 })).toBe(r);
    expect(apply(r, A, 'mafia:deal', { round: 5 })).toBe(r);
    const few = members.slice(0, 4);
    expect(apply(r, A, 'mafia:deal', { round: 0 }, { members: few, roster: members, online: few })).toBe(r);
    const old = apply(r, members[2]!, 'mafia:name', { name: 'x', v: MAFIA_ONLINE_V + 1 });
    expect(apply(old, A, 'mafia:deal', { round: 0 })).toBe(old);
    const d = apply(r, A, 'mafia:deal', { round: 0 });
    expect(phaseOf(d)).toBe('deal');
    expect(d.seats).toEqual([0, 1, 2, 3, 4, 5]);
    expect(d.gid).toBeTruthy();
    expect(roles(d).filter((x) => x === 'mafia')).toHaveLength(1);
    // Names are not in the secret (seats stand for them).
    expect(d.secret!.game.players.map((p) => p.name)).toEqual(['1', '2', '3', '4', '5', '6']);
  });

  it('the deal starts when every ONLINE seated player has looked (an absent one never blocks)', () => {
    let r = dealt();
    const online = members.slice(0, 5);
    for (const p of online) r = step(r, p, 'mafia:seen', {}, { online });
    expect(phaseOf(r)).toBe('day');
    expect(r.pub!.day).toBe(1);
  });

  it('a stale step or another gid is a no-op', () => {
    const r = dealt();
    expect(apply(r, A, 'mafia:seen', { gid: r.gid, step: r.pub!.step + 1 })).toBe(r);
    expect(apply(r, A, 'mafia:seen', { gid: 'zzz', step: r.pub!.step })).toBe(r);
  });

  it('the first-night kill rule starts with the night; with no forms it resolves at its deadline and nobody dies', () => {
    let r = apply(lobby(), A, 'mafia:settings', { round: 0, settings: { ...settings, rules: { ...settings.rules, firstNightKill: true } } });
    r = apply(r, A, 'mafia:deal', { round: 0 });
    r = step(r, A, 'mafia:next');
    expect(phaseOf(r)).toBe('night');
    NOW += 61_000;
    r = tick(r);
    expect(phaseOf(r)).toBe('news');
    expect(r.pub!.dead).toEqual([]);
    NOW += TIMES.result + TIMES.news + 1;
    r = tick(r);
    expect(phaseOf(r)).toBe('day');
  });
});

describe('day, vote, elimination', () => {
  it('nominations: no self-nomination, one per player (a new one replaces it), only the dead cannot', () => {
    let r = day1();
    expect(step(r, members[1]!, 'mafia:nominate', { seat: 1 })).toBe(r);
    r = step(r, members[1]!, 'mafia:nominate', { seat: 2 });
    r = step(r, members[3]!, 'mafia:nominate', { seat: 4 });
    expect(r.pub!.noms).toEqual([2, 4]);
    r = step(r, members[1]!, 'mafia:nominate', { seat: 5 });
    expect(r.pub!.noms).toEqual([4, 5]);
    // The nominator is never public; the own slice echoes it.
    expect(JSON.stringify(r.pub)).not.toContain('nomBy');
    expect(sliceFor(r, 1)!.mine).toEqual([5]);
    r = step(r, members[1]!, 'mafia:withdraw');
    expect(r.pub!.noms).toEqual([4]);
  });

  it('a secret vote: ballots stay hidden until close; the vote closes 5 s after the last online ballot', () => {
    let r = day1();
    r = step(r, members[1]!, 'mafia:nominate', { seat: 2 });
    r = step(r, A, 'mafia:next');
    expect(phaseOf(r)).toBe('vote');
    expect(r.pub!.vote!.pool).toEqual([2]);
    // Invalid targets: not in the pool.
    expect(step(r, A, 'mafia:ballot', { target: 4 })).toBe(r);
    for (const p of members) r = step(r, p, 'mafia:ballot', { target: 2 });
    expect(r.pub!.vote!.cast).toBe(N);
    expect(JSON.stringify(viewFor(r, A, members, members, NOW))).not.toContain('"ballots"');
    expect(r.pub!.ends).toBe(NOW + TIMES.voteGrace);
    NOW += TIMES.voteGrace;
    r = tick(r);
    expect(phaseOf(r)).not.toBe('vote');
    expect(r.pub!.last!.ballots.filter((b) => b === 2)).toHaveLength(N);
    expect(r.secret!.game.players[2]!.alive).toBe(false);
  });

  it('players offline at close are left out of the base and marked; online non-voters count as «Нікого»', () => {
    let r = day1();
    r = step(r, members[1]!, 'mafia:nominate', { seat: 2 });
    r = step(r, A, 'mafia:next');
    // 6 living: 2 for seat 2, one online without a ballot, three offline.
    r = step(r, A, 'mafia:ballot', { target: 2 });
    r = step(r, members[1]!, 'mafia:ballot', { target: 2 });
    const online = members.slice(0, 3);
    r = step(r, A, 'mafia:vote-close', {}, { online });
    const b = r.pub!.last!.ballots;
    expect(b[0]).toBe(2);
    expect(b[2]).toBe(NO_BALLOT);
    expect(b.filter((x) => x === OFFLINE)).toHaveLength(3);
    // Base 3: 2 of 3 beats one «Нікого».
    expect(r.secret!.game.players[2]!.alive).toBe(false);
    expect(r.pub!.report).toBe('vote');
  });

  it('a tie: defences, then a re-vote among the tied; «Нікого» is −1', () => {
    let r = day1();
    r = step(r, members[1]!, 'mafia:nominate', { seat: 2 });
    r = step(r, members[2]!, 'mafia:nominate', { seat: 3 });
    r = step(r, A, 'mafia:next');
    const picks = [2, 2, 3, 3, 2, 3];
    members.forEach((p, i) => (r = step(r, p, 'mafia:ballot', { target: picks[i] })));
    r = step(r, A, 'mafia:vote-close');
    expect(phaseOf(r)).toBe('defence');
    expect(r.pub!.speakers).toEqual([2, 3]);
    // The speaker may end their own defence; others may not.
    expect(step(r, members[3]!, 'mafia:next')).toBe(r);
    r = step(r, members[2]!, 'mafia:next');
    expect(r.pub!.speaker).toBe(1);
    NOW += TIMES.defence;
    r = tick(r);
    expect(phaseOf(r)).toBe('vote');
    expect(r.pub!.vote!.round).toBe(2);
    for (const p of members) r = step(r, p, 'mafia:ballot', { target: NOBODY });
    r = step(r, A, 'mafia:vote-close');
    expect(phaseOf(r)).toBe('news');
    expect(r.pub!.dead).toEqual([]);
  });

  it('elimination: the role per policy, last word, then the night; the closed game hides it', () => {
    for (const closed of [false, true]) {
      let r = apply(lobby(), A, 'mafia:settings', { round: 0, settings: { ...settings, rules: { ...settings.rules, closed } } });
      r = apply(r, A, 'mafia:deal', { round: 0 });
      for (const p of members) r = step(r, p, 'mafia:seen');
      // A civilian, so the game goes on.
      const victim = roles(r).findIndex((x, i) => i > 0 && !isMafia(x));
      r = step(r, members[0]!, 'mafia:nominate', { seat: victim });
      r = step(r, A, 'mafia:next');
      for (const p of members) r = step(r, p, 'mafia:ballot', { target: victim });
      r = step(r, A, 'mafia:vote-close');
      expect(phaseOf(r)).toBe('news');
      const v = viewFor(r, members[1]!, members, members, NOW);
      expect(v.seats[victim]!.role).toBe(closed ? null : roles(r)[victim]);
      // Nobody living has a public role.
      expect(v.seats.filter((s) => s.alive && s.role !== null)).toEqual([]);
      r = step(r, A, 'mafia:next');
      expect(phaseOf(r)).toBe('last');
      expect(viewFor(r, members[victim]!, members, members, NOW).speaking).toBe(true);
      r = step(r, members[victim]!, 'mafia:next');
      expect(phaseOf(r)).toBe('night');
    }
  });

  it('a closed game does not tell that the Suicide got what they wanted, until the end', () => {
    for (const closed of [false, true]) {
      let r = apply(lobby(), A, 'mafia:settings', { round: 0, settings: { ...settings, rules: { ...settings.rules, closed } } });
      r = apply(r, A, 'mafia:deal', { round: 0 });
      for (const p of members) r = step(r, p, 'mafia:seen');
      const victim = roles(r).findIndex((x, i) => i > 0 && !isMafia(x));
      const g = r.secret!.game!;
      const players = g.players.map((p, i) => (i === victim ? { ...p, role: 'suicide' as const } : p));
      r = { ...r, secret: { ...r.secret!, game: { ...g, players } } };
      r = step(r, members[0]!, 'mafia:nominate', { seat: victim });
      r = step(r, A, 'mafia:next');
      for (const p of members) r = step(r, p, 'mafia:ballot', { target: victim });
      r = step(r, A, 'mafia:vote-close');
      const v = viewFor(r, members[1]!, members, members, NOW);
      expect(r.secret!.game!.suicideWon).toBe(victim);
      expect(v.suicideWon).toBe(closed ? null : victim);
      expect(narration(v, 'vote').includes('win_suicide')).toBe(!closed);
    }
  });

  it('the end reveals every role; «Ще раз» returns to the lobby with no secret', () => {
    let r = day1();
    const m = roles(r).indexOf('mafia');
    r = step(r, members[(m + 1) % N]!, 'mafia:nominate', { seat: m });
    r = step(r, A, 'mafia:next');
    for (const p of members) r = step(r, p, 'mafia:ballot', { target: m });
    r = step(r, A, 'mafia:vote-close');
    expect(phaseOf(r)).toBe('end');
    expect(r.pub!.winner).toBe('town');
    expect(r.pub!.roles.map(roleOfCode)).toEqual(roles(r));
    r = apply(r, A, 'mafia:again', { gid: r.gid });
    expect(phaseOf(r)).toBe('lobby');
    expect(r.secret).toBeUndefined();
  });

  it('pause freezes the deadline; +1 хв extends it', () => {
    let r = apply(lobby(), A, 'mafia:settings', { round: 0, settings: { ...settings, rules: { ...settings.rules, daySeconds: 120 } } });
    r = apply(r, A, 'mafia:deal', { round: 0 });
    for (const p of members) r = step(r, p, 'mafia:seen');
    expect(r.pub!.ends).toBe(NOW + 120_000);
    r = step(r, A, 'mafia:pause');
    NOW += 500_000;
    expect(phaseOf(tick(r))).toBe('day');
    r = step(r, A, 'mafia:resume');
    r = step(r, A, 'mafia:minute');
    expect(r.pub!.ends).toBe(NOW + 180_000);
  });

  it('a kicked seated player leaves the game; the admin can remove one too', () => {
    let r = day1();
    const kicked = members.filter((p) => p !== members[3]);
    r = tick(r, { members: kicked, online: kicked });
    expect(r.secret!.game.players[3]!.out?.cause).toBe('left');
    expect(apply(r, members[1]!, 'mafia:remove', { gid: r.gid, seat: 4 })).toBe(r);
    r = apply(r, A, 'mafia:remove', { gid: r.gid, seat: 4 });
    expect(r.secret!.game.players[4]!.alive).toBe(false);
  });
});

describe('secrecy of views and slices', () => {
  it('a slice holds only its own role; the family sees the family with the Don marked', () => {
    for (let k = 0; k < 50; k++) {
      let r = apply(lobby(), A, 'mafia:settings', { round: 0, settings: { ...settings, roles: ['don', 'doctor', 'commissar', 'sergeant'] } });
      const many = Array.from({ length: 12 }, (_, i) => P(i + 1));
      for (const [i, p] of many.entries()) r = apply(r, p, 'mafia:name', { name: `n${i}`, v: MAFIA_ONLINE_V }, { members: many, roster: many, online: many });
      r = apply(r, A, 'mafia:deal', { round: 0 }, { members: many, roster: many, online: many });
      const rs = roles(r);
      for (const s of slicesOf(r)) {
        expect(roleOfCode(s.role)).toBe(rs[s.seat]);
        if (isMafia(rs[s.seat]!)) {
          const fam = s.fam!.map((x) => (x < 0 ? -x - 1 : x));
          expect(fam.every((x) => isMafia(rs[x]!))).toBe(true);
          for (const x of s.fam!) if (x < 0) expect(rs[-x - 1]).toBe('don');
        } else expect(s.fam).toBeUndefined();
      }
      // The view never carries a living player's role.
      const v = viewFor(r, many[3]!, many, many, NOW);
      expect(v.seats.every((s) => s.role === null)).toBe(true);
      expect(JSON.stringify(v)).not.toMatch(/"(secret|game)"/);
    }
  });

  it('round-trips through the parser; a room without the game tag is refused', () => {
    const r = day1();
    expect(parseMafiaRoom(JSON.parse(JSON.stringify(r)))).toEqual(r);
    expect(parseMafiaRoom({ ...r, g: undefined })).toBeNull();
    expect(parseMafiaRoom({ v: 1, names: {}, seats: [] })).toBeNull();
    expect(Object.values(ROLE_CODE).length).toBe(new Set(Object.values(ROLE_CODE)).size);
    expect(NOT_VOTING).toBeLessThan(OFFLINE);
  });
});

describe('a whole day on the simulator', () => {
  it('six phones: deal, look, nominate, vote, elimination, the same state everywhere', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const sim = new Sim<MafiaRoom>(mafiaRules, { seed, loss: 0.1, dup: 0.05 });
      const pids = members;
      sim.create(pids[0]!, EMPTY_ROOM);
      for (const p of pids.slice(1)) sim.join(p);
      sim.run(20_000);
      for (const p of pids) expect(sim.node(p).joined).toBe(true);
      const room = () => sim.node(pids[0]!).room!.game;
      for (const [i, p] of pids.entries()) sim.act(p, 'mafia:name', { name: `Гравець ${i}`, v: MAFIA_ONLINE_V });
      sim.act(pids[0]!, 'mafia:settings', { round: 0, settings });
      sim.run(15_000);
      sim.act(pids[0]!, 'mafia:deal', { round: 0 });
      sim.act(pids[0]!, 'room:lock', null);
      sim.run(15_000);
      expect(phaseOf(room())).toBe('deal');
      const st = () => ({ gid: room().gid, step: room().pub!.step });
      for (const p of pids) sim.act(p, 'mafia:seen', st());
      sim.run(20_000);
      expect(phaseOf(room())).toBe('day');
      const target = 1;
      sim.act(pids[2]!, 'mafia:nominate', { ...st(), seat: target });
      sim.run(10_000);
      expect(room().pub!.noms).toEqual([target]);
      sim.act(pids[0]!, 'mafia:next', st());
      sim.run(10_000);
      expect(phaseOf(room())).toBe('vote');
      for (const p of pids) sim.act(p, 'mafia:ballot', { ...st(), target });
      sim.run(30_000);
      expect(room().secret!.game.players[target]!.alive).toBe(false);
      // Every phone converges on the host's state.
      sim.run(70_000);
      const json = JSON.stringify(room());
      for (const p of pids) expect(JSON.stringify(sim.node(p).room!.game)).toBe(json);
    }
  });
});

describe('size budget (concept §2.6)', () => {
  it('worst case: 16 players, 24-character Cyrillic names, a 15-entry admin chain fit in MAX_BODY_BYTES (UTF-8)', () => {
    const many = Array.from({ length: 16 }, (_, i) => P(i + 1));
    const name = (i: number) => `Олександра-Анастасія${String(i).padStart(4, 'Ж')}`.slice(0, 24);
    let r: MafiaRoom = EMPTY_ROOM;
    const c = { members: many, roster: many, online: many };
    many.forEach((p, i) => (r = apply(r, p, 'mafia:name', { name: name(i), v: MAFIA_ONLINE_V }, c)));
    expect(r.names.every((n) => n.length === 24)).toBe(true);
    r = apply(r, A, 'mafia:settings', { round: 0, settings: { ...settings, roles: ['don', 'doctor', 'commissar', 'courtesan', 'maniac', 'suicide', 'cupid', 'bodyguard', 'kamikaze', 'sergeant', 'journalist'] } }, c);
    r = apply(r, A, 'mafia:deal', { round: 0 }, c);
    for (const p of many) r = step(r, p, 'mafia:seen', {}, c);
    for (let i = 0; i < 16; i++) r = step(r, many[i]!, 'mafia:nominate', { seat: (i + 1) % 16 }, c);
    r = step(r, A, 'mafia:next', {}, c);
    for (const p of many) r = step(r, p, 'mafia:ballot', { target: NOBODY }, c);
    const sig = 'f'.repeat(128);
    const room = {
      roomId: 'r'.repeat(64),
      creator: many[0]!,
      epoch: 99,
      rev: 99999,
      host: many[0]!,
      members: many,
      kicked: [],
      open: false,
      kg: 9,
      admin: Array.from({ length: 15 }, (_, n) => ({ n, to: many[n % 16]!, sig })),
      acks: Object.fromEntries(many.map((p) => [p, 99999])),
      lostHost: null,
      asks: Array.from({ length: 8 }, (_, i) => ({ pid: P(100 + i), name: name(i) })),
      game: r,
    };
    const view = { succ: many.slice(1), ages: Object.fromEntries(many.map((p) => [p, 999999])), stable: 99999 };
    const size = bodySize({ t: 'snap', from: many[0]!, ep: 99, rev: 99999, hostNow: 1.7e12, state: room, view });
    expect(size).toBeLessThanOrEqual(MAX_BODY_BYTES);
    // Headroom for the vault's header and box (M3): the plain snapshot stays well under the cap.
    expect(size).toBeLessThan(19_000);
  });
});

describe('stage M3/M4: the durable deal, abandon, reseat, the narrator', () => {
  it('the cards open only once the deal is durable (concept §2.4.7)', () => {
    let r = apply(lobby(), A, 'mafia:deal', { round: 0 }, { vault: { durable: false } });
    expect(r.pub!.ready).toBe(false);
    // A «seen» before that is a no-op; the game waits.
    const before = r;
    r = step(r, members[1]!, 'mafia:seen', {}, { vault: { durable: false } });
    expect(r.pub!.seen).toEqual(before.pub!.seen);
    r = tick(r, { vault: { durable: false } });
    expect(r.pub!.ready).toBe(false);
    r = tick(r, { vault: { durable: true } });
    expect(r.pub!.ready).toBe(true);
    // Durable stays durable (a takeover does not close the cards again).
    r = tick(r, { vault: { durable: false } });
    expect(r.pub!.ready).toBe(true);
    // Without a vault (the plain adapter) the deal is durable at once.
    expect(dealt().pub!.ready).toBe(true);
  });

  it('«Завершити гру без розкриття ролей»: back to the lobby, no roles, admin only', () => {
    const r = day1();
    expect(apply(r, members[1]!, 'mafia:abandon', { gid: r.gid })).toBe(r);
    expect(apply(r, A, 'mafia:abandon', { gid: 'other' })).toBe(r);
    const out = apply(r, A, 'mafia:abandon', { gid: r.gid });
    expect(out.pub).toBeNull();
    expect(out.gid).toBeNull();
    expect(out.secret).toBeUndefined();
    expect(JSON.stringify(out)).not.toMatch(/"role"/);
  });

  it('«Віддати місце»: an offline seat goes to a spectator; the old phone watches', () => {
    const spectator = P(9);
    const all = [...members, spectator];
    let r = day1();
    r = mafiaRules.apply(r, { pid: spectator, seq: ++seq, kind: 'mafia:name', data: { name: 'Новий', v: MAFIA_ONLINE_V } }, { admin: false, now: NOW, members: all, roster: all, online: all, random });
    const seat = 2;
    const from = members[r.seats[seat]!]!;
    const extra = { members: all, roster: all };
    // The seat's phone is online: refused.
    expect(apply(r, A, 'mafia:reseat', { gid: r.gid, seat, to: spectator }, { ...extra, online: all })).toBe(r);
    const online = all.filter((p) => p !== from);
    // Not the admin, a seated target, another deal: refused.
    expect(apply(r, members[1]!, 'mafia:reseat', { gid: r.gid, seat, to: spectator }, { ...extra, online })).toBe(r);
    expect(apply(r, A, 'mafia:reseat', { gid: r.gid, seat, to: members[3]! }, { ...extra, online })).toBe(r);
    expect(apply(r, A, 'mafia:reseat', { gid: 'x', seat, to: spectator }, { ...extra, online })).toBe(r);
    const out = apply(r, A, 'mafia:reseat', { gid: r.gid, seat, to: spectator }, { ...extra, online });
    expect(all[out.seats[seat]!]).toBe(spectator);
    // The role stays with the seat; the slice goes to the new phone's seat.
    expect(out.secret!.game.players[seat]).toEqual(r.secret!.game.players[seat]);
    expect(mafiaSecret.seatOf(out, all, spectator)).toBe(seat);
    expect(mafiaSecret.seatOf(out, all, from)).toBe(-1);
  });

  it('the narrator: phase lines from the allow-list only, never a raised-hands line or a role call', () => {
    const banned = /^(vote_start|vote_candidate|vote_allOut|night_closeEyes|night_pass_|cupid_|lovers_|mafia_|don_|commissar|doctor_|courtesan_|maniac_|bodyguard_|journalist_|sergeant_)/;
    for (const id of ONLINE_VOICE) expect(id).not.toMatch(banned);
    // Every phase of many random games: only allow-listed lines.
    let r = day1();
    const said = new Set<string>();
    let prev: string | null = null;
    for (let i = 0; i < 40 && r.pub!.phase !== 'end'; i++) {
      const v = viewFor(r, A, members, members, NOW);
      for (const id of narration(v, prev as never)) {
        expect(ONLINE_VOICE as readonly string[]).toContain(id);
        said.add(id);
      }
      prev = v.phase;
      r = step(r, A, 'mafia:next');
      NOW += 1_000;
    }
    expect(said.size).toBeGreaterThan(2);
  });

  it('the Kamikaze line plays only in an open game (concept §5.7)', () => {
    const r = day1();
    const v = viewFor(r, A, members, members, NOW);
    const kam = { ...v, phase: 'kamikaze' as const, kamikaze: 1 };
    expect(narration(kam, 'news')).toEqual(['kamikaze_trigger']);
    expect(narration({ ...kam, settings: { ...kam.settings!, rules: { ...kam.settings!.rules, closed: true } } }, 'news')).toEqual([]);
    // The day timer: one minute, ten seconds, the end; nothing in between.
    expect(timerLine(61_000, 60_000)).toBe('timer_oneMinute');
    expect(timerLine(11_000, 9_000)).toBe('timer_tenSeconds');
    expect(timerLine(500, 0)).toBe('timer_end');
    expect(timerLine(40_000, 39_000)).toBeNull();
  });
});
