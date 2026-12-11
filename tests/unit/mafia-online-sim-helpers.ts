/**
 * Shared helpers for the vault simulator tests (concept docs/concepts/10-mafia-online.md §14.1): a room of
 * simulated phones on `Sim` with `vault: true`, and the store's state-based night logic per phone.
 */
import { expect } from 'vitest';
import { Sim, rng, type SimOptions } from '../../src/core/net/sim';
import type { Pid, RoomState } from '../../src/core/net/types';
import { alive, applyDawn, choose, script, type MafiaGame } from '../../src/games/mafia/logic/engine';
import { planStep } from '../../src/games/mafia/logic/night';
import {
  EMPTY_ROOM,
  MAFIA_ONLINE_V,
  TIMES,
  asksFor,
  dueSlot,
  inMask,
  mafiaRules,
  parseSlice,
  phaseOf,
  validSeats,
  viewFor,
  type MafiaOnlineSettings,
  type MafiaRoom,
  type MafiaSlice,
} from '../../src/games/mafia/online/logic';

export const P = (i: number) => i.toString(16).padStart(2, '0').repeat(32);

export const SETTINGS: MafiaOnlineSettings = {
  mafia: 0,
  roles: ['doctor', 'commissar', 'don'],
  rules: { firstNightKill: true, closed: false, lastWord: false, raiseAll: false, suicideEnds: false, daySeconds: 0 },
  nightSec: 60,
  voice: 'off',
};

/** This phone's own slice, opened by its vault (never computed from a secret it does not have). */
export function sliceOf(sim: Sim<MafiaRoom>, pid: Pid): MafiaSlice | null {
  const node = sim.node(pid);
  const room = node.room;
  const s = node.vaultSlice();
  if (!room || !s || s.gid !== room.game.gid) return null;
  const sl = parseSlice(s.data, room.game.seats.length);
  // The revision that counts is the vault's (the header's `srev`), not a field of the game's data.
  return sl && { ...sl, srev: s.srev };
}

/** The game is locked as every phone sees it: the host is not one of the key holders. */
export function lockedFor(room: RoomState<MafiaRoom>): boolean {
  const h = room.vault;
  return !!h && !!room.game.pub && h.gid === room.game.gid && !h.holders.includes(room.host);
}

export interface Phone {
  pid: Pid;
  /** What this phone wants to answer tonight (seats; −1 = none), fixed per night by the test. */
  picks: [number, number];
  key: string;
  slot: number;
  jitter: number[];
  ackedAt: number;
  wasInFlight: boolean;
  resends: number;
  rand: () => number;
}

export function newPhone(pid: Pid, seed: number): Phone {
  return { pid, picks: [-1, -1], key: '', slot: -1, jitter: [], ackedAt: 0, wasInFlight: false, resends: 0, rand: rng(seed) };
}

/** The wait before a phone trusts that its acked form is missing on the host (store.ts RESYNC_MS). */
export const RESYNC_MS = 6_000;

/**
 * One step of the store's slot logic (online/store.ts nightTick): one form per slot, updated in
 * place while unacked; after an unlock or a host change, the current state again when the echo in
 * the slice differs (state-based, concept §2.4.6, §5.4).
 */
export function phoneTick(sim: Sim<MafiaRoom>, ph: Phone): void {
  const node = sim.node(ph.pid);
  const room = node.room;
  if (!room || !node.joined || node.isHost === undefined) return;
  const r = room.game;
  const local = sim.clock(ph.pid);
  const now = node.roomNow(local);
  const v = viewFor(r, ph.pid, room.members.filter((p) => !room.kicked.includes(p)), room.members, now);
  if (v.phase !== 'night' || !v.meAlive || !v.sched || !v.gid || !v.sched.running) return;
  const sl = sliceOf(sim, ph.pid);
  const key = `${v.gid}:${v.night}`;
  if (ph.key !== key) {
    ph.key = key;
    ph.slot = -1;
    ph.jitter = v.sched.slots.map(() => Math.floor(ph.rand() * TIMES.slotJitter));
  }
  const inFlight = node.unacked('mafia:form');
  if (ph.wasInFlight && !inFlight) ph.ackedAt = local;
  ph.wasInFlight = inFlight;
  const due = dueSlot(v.sched.slots, now, ph.jitter);
  const data = { gid: v.gid, night: v.night, a: ph.picks[0], b: ph.picks[1] };
  if (due > ph.slot) {
    ph.slot = due;
    const pending = node.pending.find((i) => i.kind === 'mafia:form' && i.seq > (room.acks[ph.pid] ?? 0));
    // (After a restart a pending form is an empty marker: nothing to bring up to date, send anew.)
    if (pending?.data) Object.assign(pending.data as object, { ...data, slot: due });
    else sim.act(ph.pid, 'mafia:form', { ...data, slot: due });
    ph.wasInFlight = true;
    return;
  }
  if (inFlight || ph.slot < 0 || !sl || lockedFor(room) || local - ph.ackedAt < RESYNC_MS) return;
  // Only a slice of the very state this phone sees (the header's revision), and a night slice.
  const fresh = !!room.vault && sl.srev === room.vault.srev && !!sl.asks;
  const echo = sl.mine ?? [];
  const n = sl.asks?.length ?? 0;
  const differs = (sl.fs ?? -1) < ph.slot || ph.picks.slice(0, n).some((x, i) => (echo[i] ?? -1) !== x);
  if (fresh && differs) {
    ph.resends++;
    sim.act(ph.pid, 'mafia:form', { ...data, slot: ph.slot });
    ph.wasInFlight = true;
  }
}

/** Picks a phone would make: valid seats for its own questions (from the slice it opened). */
export function picksFromSlice(sl: MafiaSlice, rand: () => number): [number, number] {
  const out: [number, number] = [-1, -1];
  (sl.asks ?? []).forEach(([, mask], i) => {
    const ok: number[] = [];
    for (let s = 0; s < 16; s++) if (inMask(mask, s) && s !== out[0]) ok.push(s);
    out[i] = ok.length && rand() < 0.9 ? ok[Math.floor(rand() * ok.length)]! : -1;
  });
  return out;
}

/** Picks for a seat from the full game (the test's oracle on a holder). */
export function picksFor(g: MafiaGame, seat: number, rand: () => number): [number, number] {
  const out: [number, number] = [-1, -1];
  asksFor(g, seat).forEach((k, i) => {
    const ok = validSeats(g, k, seat).filter((s) => s !== out[0]);
    out[i] = ok.length && rand() < 0.9 ? ok[Math.floor(rand() * ok.length)]! : -1;
  });
  return out;
}

export interface VaultRoom {
  sim: Sim<MafiaRoom>;
  pids: Pid[];
  host: () => Pid;
  room: () => RoomState<MafiaRoom>;
  /** The host's full game (it is a holder: the private part is in its memory only). */
  game: () => MafiaRoom;
}

/** A room of `n` phones with a vault, dealt, every card seen, the first night started. */
export function vaultRoom(n: number, seed: number, opts: Partial<SimOptions> = {}, settings = SETTINGS): VaultRoom {
  const sim = new Sim<MafiaRoom>(mafiaRules, { seed, dup: 0.02, ...opts, vault: true });
  const pids = Array.from({ length: n }, (_, i) => P(i + 1));
  sim.create(pids[0]!, EMPTY_ROOM);
  for (const p of pids.slice(1)) sim.join(p);
  sim.run(25_000);
  for (const p of pids) expect(sim.node(p).joined).toBe(true);
  pids.forEach((p, i) => sim.act(p, 'mafia:name', { name: `Гравець ${i}`, v: MAFIA_ONLINE_V }));
  sim.act(pids[0]!, 'mafia:settings', { round: 0, settings });
  sim.run(10_000);
  // Every name (with its rules version) has reached the host before the admin deals.
  for (let i = 0; i < 60 && sim.node(sim.hosts()[0]!).room!.game.vers.filter((x) => x === MAFIA_ONLINE_V).length < n; i++) sim.run(1_000);
  sim.act(pids[0]!, 'mafia:deal', { round: 0 });
  sim.act(pids[0]!, 'room:lock', null);
  const host = () => sim.hosts()[0] ?? pids[0]!;
  const room = () => sim.node(host()).room!;
  const game = () => room().game;
  return { sim, pids, host, room, game };
}

/** Wait until the deal is durable, then every phone looks at its card. */
export function seeAll(v: VaultRoom, maxMs = 60_000): void {
  const { sim, pids, game } = v;
  const start = sim.time;
  while (!game().pub?.ready && sim.time - start < maxMs) sim.run(250);
  expect(game().pub?.ready, 'the deal became durable').toBe(true);
  for (const p of pids) {
    const r = sim.node(p).room!.game;
    sim.act(p, 'mafia:seen', { gid: r.gid, step: r.pub!.step });
  }
  sim.run(15_000);
}

export function livingPhones(v: VaultRoom, seed: number): Phone[] {
  const g = v.game().secret!.game;
  const roster = v.room().members;
  const rand = rng(seed);
  return alive(g).map((seat) => {
    const ph = newPhone(roster[v.game().seats[seat]!]!, seed * 100 + seat);
    ph.picks = picksFor(g, seat, rand);
    return ph;
  });
}

export function runPhones(sim: Sim<MafiaRoom>, phones: Phone[], ms: number, during?: (at: number) => void): void {
  const start = sim.time;
  while (sim.time - start < ms) {
    sim.run(250);
    for (const ph of phones) phoneTick(sim, ph);
    during?.(sim.time - start);
  }
}

export { phaseOf };

/** The offline «Телефон» night for the same picks (the oracle; as in mafia-online-night.test.ts). */
export function offlineDawn(g0: MafiaGame, picks: Record<number, [number, number]>): MafiaGame {
  let g = g0;
  for (const st of script(g0)) {
    const plan = planStep(g, st);
    if (!plan.ask || plan.actor === -1) continue;
    const [a, b] = picks[plan.actor] ?? [-1, -1];
    const ask = plan.ask;
    if (ask.kind === 'link' || ask.kind === 'compare') {
      if (a >= 0 && b >= 0) g = choose(g, ask, plan.actor, [a, b]);
    } else if (ask.kind === 'check' && ask.role === 'don') {
      if (b >= 0) g = choose(g, ask, plan.actor, b);
    } else if (a >= 0) g = choose(g, ask, plan.actor, a);
  }
  return applyDawn(g);
}

/** Seat ↔ phone picks of a room's living phones. */
export function picksBySeat(v: VaultRoom, phones: Phone[]): Record<number, [number, number]> {
  const out: Record<number, [number, number]> = {};
  const roster = v.room().members;
  for (const ph of phones) out[v.game().seats.indexOf(roster.indexOf(ph.pid))] = ph.picks;
  return out;
}

/** Messages per minute per relay in [from, to): fan-out 'all' is one event on every relay, 'one' on one of three. */
export function perRelay(sim: Sim<MafiaRoom>, from: number, to: number): number {
  let n = 0;
  for (const s of sim.sent) if (s.at >= from && s.at < to) n += s.fanout === 'all' ? 1 : 1 / 3;
  return (n / (to - from)) * 60_000;
}
