/**
 * Online «Мафія», stage M3: the vault on the simulator (concept docs/concepts/10-mafia-online.md §14.1,
 * properties 1–8). `Sim` runs the real Vault class on every device with a fast fake cipher: the
 * host seals, non-holders never see the private part, holders keep it aside for a takeover.
 *
 * Every run also checks, after every delivery and tick (the observer):
 * - no device that is not hosting has the private part in its room, and no write-ahead copy has it;
 * - a device that never was a key holder never has a game key;
 * - the host's succession is the plain admin-first order (the acting admin is unchanged, §2.4.5).
 *
 * The number of seeds per property: VAULT_SEEDS (default small, so `npm test` stays quick; the
 * release gate ran 2,000: see the concept's status notes).
 */
import { describe, expect, it } from 'vitest';
import { chainHead } from '../../src/core/net/admin';
import type { Pid } from '../../src/core/net/types';
import { isAlive } from '../../src/games/mafia/logic/engine';
import { rng } from '../../src/core/net/sim';
import { NOBODY, phaseOf, type MafiaRoom } from '../../src/games/mafia/online/logic';
import {
  SETTINGS,
  livingPhones,
  lockedFor,
  offlineDawn,
  perRelay,
  phoneTick,
  picksBySeat,
  runPhones,
  seeAll,
  sliceOf,
  vaultRoom,
  type VaultRoom,
} from './mafia-online-sim-helpers';

const SEEDS = Number(process.env.VAULT_SEEDS ?? 12);
/** No kill in the first night: the deal goes straight to Day 1. */
const SETTINGS_NO_KILL = { ...SETTINGS, rules: { ...SETTINGS.rules, firstNightKill: false } };
const seeds = (base: number, n = SEEDS) => Array.from({ length: n }, (_, i) => base + i);

/**
 * Every pid that has ever been in a header's holders or was handed the key (`vkey`) by a host that
 * held it: the only devices allowed a game key. A wrap is only ever sent by the host, and only by a
 * holder (never to a host that is not a holder: the receiver of a wrap is never the room's host).
 */
function watch(v: VaultRoom): { holders: Set<Pid>; violations: string[] } {
  const holders = new Set<Pid>();
  const violations: string[] = [];
  let seen = 0;
  v.sim.observer = () => {
    for (; seen < v.sim.sent.length; seen++) {
      const m = v.sim.sent[seen]!;
      if (m.t !== 'vkey' || !m.to) continue;
      const sender = v.sim.node(m.from);
      if (!sender.isHost || sender.room?.game.secret === undefined) violations.push(`${m.from.slice(0, 4)} wrapped the key without hosting as a holder`);
      if (sender.room?.host === m.to) violations.push('a key was wrapped to the host');
      holders.add(m.to);
    }
    for (const [pid, d] of v.sim.devices as unknown as Map<Pid, unknown>) {
      const node = (d as unknown as { node: { room: { game: MafiaRoom; vault?: { holders: Pid[] } | null; host: Pid; members: Pid[]; kicked: Pid[]; admin: { to: Pid }[] } | null; isHost: boolean; snapView: { succ: Pid[] } | null; persist(): { vault?: unknown } } }).node;
      const room = node.room;
      if (!room) continue;
      for (const p of room.vault?.holders ?? []) holders.add(p);
      const saved = (d as unknown as { saved: { room: { game: MafiaRoom } | null } | null }).saved;
      if (saved?.room && saved.room.game.secret !== undefined) violations.push(`${pid.slice(0, 4)} stored the secret`);
      const keys = (node.persist().vault as { keys: unknown[] } | undefined)?.keys ?? [];
      // In memory only on a key holder (a host, or a restarted host listening before it resumes).
      if (room.game.secret !== undefined && !node.isHost && !keys.length) violations.push(`${pid.slice(0, 4)} has the secret in its room without a key`);
      if (keys.length && !holders.has(pid)) violations.push(`${pid.slice(0, 4)} has a game key without being a holder`);
      if (node.isHost && node.snapView) {
        const head = chainHead(room.admin as never);
        const succ = node.snapView.succ;
        const plain = [...succ.filter((p) => p === head), ...room.members.filter((p) => p !== head && succ.includes(p))];
        if (succ.join() !== plain.join()) violations.push('the succession is not the plain admin-first order');
      }
    }
  };
  return { holders, violations };
}

/** Whether `pid` ever held seat `seat`'s form tonight (as host, or kept aside as a holder). */
function heldForm(v: VaultRoom, pid: Pid, seat: number): boolean {
  const node = v.sim.node(pid) as unknown as { room: { game: MafiaRoom } | null; vault: { held: { game: MafiaRoom } | null } };
  const night = (r: MafiaRoom | undefined) => r?.pub?.phase === 'night' && !!r.secret?.forms[seat];
  return night(node.room?.game) || night(node.vault.held?.game);
}

/** The (dealt, durable) role each phone showed per round: a phone must never show two (§2.4.7). */
function rolesShown(v: VaultRoom, shown: Map<string, string>, bad: string[]): void {
  for (const p of v.pids) {
    const node = v.sim.node(p);
    const r = node.room?.game;
    const sl = sliceOf(v.sim, p);
    if (!r?.pub?.ready || !sl) continue;
    const key = `${p}:${r.round}`;
    const prev = shown.get(key);
    if (prev && prev !== sl.role) bad.push(`${p.slice(0, 4)} showed ${prev} then ${sl.role} in round ${r.round}`);
    shown.set(key, sl.role);
  }
}

describe('the vault on the simulator (concept §14.1)', { timeout: 1_800_000 }, () => {
  it('1. equal intent counts per night for every online living phone (no loss)', () => {
    for (const seed of seeds(100)) {
      const v = vaultRoom(8, seed, { loss: 0 });
      const w = watch(v);
      seeAll(v);
      expect(phaseOf(v.game()), `seed ${seed}`).toBe('night');
      const phones = livingPhones(v, seed);
      const acks0 = { ...v.room().acks };
      runPhones(v.sim, phones, 70_000);
      const acks1 = v.room().acks;
      const deltas = new Set(phones.map((ph) => (acks1[ph.pid] ?? 0) - (acks0[ph.pid] ?? 0)));
      expect([...deltas], `seed ${seed}`).toEqual([3]);
      expect(w.violations, `seed ${seed}`).toEqual([]);
    }
  });

  it('2 and 7. the host is lost mid-night: a holder takes over and the dawn equals the fault-free one', () => {
    for (const seed of seeds(200)) {
      const v = vaultRoom(7, seed, { loss: 0.1, latency: [30, 600] });
      const w = watch(v);
      seeAll(v);
      const phones = livingPhones(v, seed);
      const g0 = v.game().secret!.game;
      const picks = picksBySeat(v, phones);
      const old = v.host();
      const oldSeat = v.game().seats.indexOf(v.room().members.indexOf(old));
      const holders = v.room().vault!.holders.slice();
      const lossAt = 12_000 + (seed % 5) * 9_000;
      // The lost host's own phone cannot resend: its form counts if the new host ever held it.
      const had = new Set<Pid>();
      runPhones(v.sim, phones, 200_000, (at) => {
        if (at >= lossAt && at < lossAt + 250) v.sim.setOnline(old, false);
        for (const p of holders) if (p !== old && heldForm(v, p, oldSeat)) had.add(p);
      });
      const next = v.sim.hosts().filter((h) => h !== old);
      if (!had.has(next[0]!)) picks[oldSeat] = [-1, -1];
      const expected = offlineDawn(g0, picks);
      expect(next, `seed ${seed}`).toHaveLength(1);
      // 7: the new host is a key holder (holders rank first).
      expect(holders, `seed ${seed}`).toContain(next[0]);
      const g = v.sim.node(next[0]!).room!.game;
      expect(g.pub!.phase === 'night', `seed ${seed}`).toBe(false);
      expect(g.secret!.game.players, `seed ${seed}`).toEqual(expected.players);
      expect(w.violations, `seed ${seed}`).toEqual([]);
    }
  });

  it('3. host and standby lost: locked (game intents are no-ops), then a holder returns and the game resumes', () => {
    for (const seed of seeds(300)) {
      const v = vaultRoom(7, seed, { loss: 0.05 });
      const w = watch(v);
      seeAll(v);
      const phones = livingPhones(v, seed);
      const g0 = v.game().secret!.game;
      const picks = picksBySeat(v, phones);
      const [h0, h1] = v.room().vault!.holders;
      // Both holders go silent 12 s into the night; a non-holder takes over and the game locks.
      const back = seed % 2 ? h0! : h1!;
      const away = back === h0 ? h1! : h0!;
      const awaySeat = v.game().seats.indexOf(v.room().members.indexOf(away));
      let had = false;
      const track = () => {
        if (heldForm(v, back, awaySeat)) had = true;
      };
      runPhones(v.sim, phones, 12_000, track);
      v.sim.setOnline(h0!, false);
      v.sim.setOnline(h1!, false);
      runPhones(v.sim, phones, 130_000, track);
      const lockHost = v.sim.hosts().find((p) => p !== h0 && p !== h1);
      expect(lockHost, `seed ${seed}: a non-holder hosts`).toBeTruthy();
      const locked = v.sim.node(lockHost!).room!;
      expect(lockedFor(locked), `seed ${seed}`).toBe(true);
      // Locked: game intents are acked, nothing in the game changes.
      const before = JSON.stringify(locked.game);
      const actor = v.pids.find((p) => p !== h0 && p !== h1 && p !== lockHost)!;
      const ack0 = locked.acks[actor] ?? 0;
      const g = locked.game;
      v.sim.act(actor, 'mafia:next', { gid: g.gid, step: g.pub!.step });
      runPhones(v.sim, phones, 30_000, track);
      const still = v.sim.node(lockHost!).room!;
      expect(JSON.stringify(still.game), `seed ${seed}: no change while locked`).toBe(before);
      expect(still.acks[actor] ?? 0, `seed ${seed}: acked as a no-op`).toBeGreaterThan(ack0);
      // One holder comes back: it hears a non-holder host and takes the game back.
      v.sim.setOnline(back, true);
      // The holder that stays away cannot resend: its form counts only if the returning holder ever held it.
      runPhones(v.sim, phones, 90_000, () => {
        if (heldForm(v, back, awaySeat)) had = true;
      });
      if (!had) picks[awaySeat] = [-1, -1];
      const expected = offlineDawn(g0, picks);
      const host = v.sim.hosts().filter((p) => v.sim.node(p).room!.epoch === Math.max(...v.pids.map((q) => v.sim.node(q).room!.epoch)));
      expect(host, `seed ${seed}`).toEqual([back]);
      const after = v.sim.node(back).room!.game;
      expect(after.pub!.phase === 'night', `seed ${seed}: the night resolved`).toBe(false);
      expect(after.secret!.game.players, `seed ${seed}: every form counted after the unlock`).toEqual(expected.players);
      expect(w.violations, `seed ${seed}`).toEqual([]);
    }
  });

  it('4. a hijack: a member forces a higher epoch, never gets the key, and a holder takes the game back', () => {
    for (const seed of seeds(400)) {
      const v = vaultRoom(6, seed, { loss: 0.05 });
      const w = watch(v);
      seeAll(v);
      const phones = livingPhones(v, seed);
      const holders = v.room().vault!.holders;
      const thief = v.pids.find((p) => !holders.includes(p))!;
      runPhones(v.sim, phones, 5_000);
      v.sim.do(thief, (n, now) => {
        const x = n as unknown as { becomeHost(ep: number, now: number, t: boolean): void; snapOut(now: number): never; room: { epoch: number } };
        x.becomeHost(x.room.epoch + 1, now, false);
        return [x.snapOut(now)];
      });
      runPhones(v.sim, phones, 60_000);
      const thiefVault = (v.sim.node(thief).persist().vault as { keys: unknown[] }).keys;
      expect(thiefVault, `seed ${seed}: the hijacker has no game key`).toEqual([]);
      const host = v.sim.hosts().filter((p) => !v.sim.node(p).room || v.sim.node(p).isHost);
      const top = host.reduce((a, b) => (v.sim.node(a).room!.epoch >= v.sim.node(b).room!.epoch ? a : b));
      expect(holders, `seed ${seed}: a holder hosts again`).toContain(top);
      expect(w.violations, `seed ${seed}`).toEqual([]);
    }
  });

  it('5. exactly once across a takeover: every slot and every ballot counts once', () => {
    for (const seed of seeds(500)) {
      const v = vaultRoom(7, seed, { loss: 0.1 });
      const w = watch(v);
      seeAll(v);
      const phones = livingPhones(v, seed);
      const old = v.host();
      runPhones(v.sim, phones, 200_000, (at) => {
        if (at >= 20_000 && at < 20_250) v.sim.setOnline(old, false);
      });
      const host = v.sim.hosts().find((p) => p !== old)!;
      const r = () => v.sim.node(host).room!.game;
      // To the vote: the paper, the day, one nomination, the admin's «До голосування» (acting admin
      // or the admin's own phone: the old host may have been the admin, so the acting admin acts).
      for (let i = 0; i < 40 && r().pub!.phase !== 'day' && r().pub!.phase !== 'end'; i++) v.sim.run(1_000);
      if (r().pub!.phase === 'end') continue;
      const living = r().pub!.alive;
      const roster = v.sim.node(host).room!.members;
      const pidOf = (seat: number) => roster[r().seats[seat]!]!;
      const nominee = living[0]!;
      const nominator = living.find((s) => s !== nominee && v.sim.devices.get(pidOf(s))!.online)!;
      v.sim.act(pidOf(nominator), 'mafia:nominate', { gid: r().gid, step: r().pub!.step, seat: nominee });
      v.sim.run(5_000);
      const admin = v.sim.node(host).actingAdmin() ?? chainHead(v.sim.node(host).room!.admin);
      v.sim.act(admin === old ? host : admin, 'mafia:next', { gid: r().gid, step: r().pub!.step });
      v.sim.run(5_000);
      if (r().pub!.phase !== 'vote') continue;
      const voters = living.filter((s) => v.sim.devices.get(pidOf(s))!.online && isAlive(r().secret!.game, s));
      const choice = new Map<number, number>();
      for (const s of voters) {
        const pool = r().pub!.vote!.pool.filter((x) => x !== r().pub!.vote!.alibi);
        const to = s % 2 && pool.length ? pool[0]! : NOBODY;
        choice.set(s, to);
        v.sim.act(pidOf(s), 'mafia:ballot', { gid: r().gid, step: r().pub!.step, target: to });
      }
      v.sim.run(15_000);
      const pub = r().pub!;
      const ballots = pub.phase === 'vote' ? r().secret!.ballots : null;
      const last = pub.last;
      for (const [s, to] of choice) {
        const got = ballots ? ballots[s] : last?.ballots[s];
        expect(got, `seed ${seed}: seat ${s}'s ballot`).toBe(to);
      }
      if (ballots) expect(pub.vote!.cast).toBe(Object.keys(ballots).length);
      expect(w.violations, `seed ${seed}`).toEqual([]);
    }
  });

  it('6. a host change between the deal and durable: no phone ever shows two roles in one round', () => {
    let lost = 0;
    for (const seed of seeds(600)) {
      const v = vaultRoom(6, seed, { loss: 0.1 });
      const w = watch(v);
      const shown = new Map<string, string>();
      const bad: string[] = [];
      const old = v.host();
      const lossAt = 100 + (seed % 8) * 400;
      const start = v.sim.time;
      while (v.sim.time - start < 240_000) {
        v.sim.run(250);
        if (v.sim.time - start >= lossAt && v.sim.time - start < lossAt + 250) {
          v.sim.setOnline(old, false);
          lost++;
        }
        rolesShown(v, shown, bad);
      }
      expect(bad, `seed ${seed}`).toEqual([]);
      expect(w.violations, `seed ${seed}`).toEqual([]);
    }
    expect(lost).toBe(SEEDS);
  });
});

describe('chaos on the simulator: partitions, restarts, suspends', { timeout: 1_800_000 }, () => {
  it('invariants hold throughout; after healing there is one host, everyone converges, the game is not locked', () => {
    for (const seed of seeds(700)) {
      const v = vaultRoom(7, seed, { loss: 0.05, latency: [30, 500] });
      const w = watch(v);
      seeAll(v);
      const phones = livingPhones(v, seed);
      const rand = rng(seed * 7919);
      const holdersAtStart = v.room().vault!.holders.slice();
      // Four minutes of faults: partitions that heal, restarts from the write-ahead copy, suspends.
      runPhones(v.sim, phones, 240_000, (at) => {
        if (at % 5_000 !== 0) return;
        const x = rand();
        const p = v.pids[Math.floor(rand() * v.pids.length)]!;
        if (x < 0.25) v.sim.partition([v.pids.filter(() => rand() < 0.4)]);
        else if (x < 0.5) v.sim.heal();
        else if (x < 0.6) v.sim.restart(p);
        else if (x < 0.7) v.sim.suspend(p);
        else if (x < 0.85) for (const q of v.pids) if (v.sim.devices.get(q)!.suspended) v.sim.resume(q);
      });
      v.sim.heal();
      for (const q of v.pids) if (v.sim.devices.get(q)!.suspended) v.sim.resume(q);
      runPhones(v.sim, phones, 240_000);
      const top = Math.max(...v.pids.map((q) => v.sim.node(q).room!.epoch));
      const hosts = v.sim.hosts().filter((q) => v.sim.node(q).room!.epoch === top);
      expect(hosts, `seed ${seed}: one host`).toHaveLength(1);
      const host = v.sim.node(hosts[0]!);
      for (const q of v.pids) {
        const n = v.sim.node(q);
        if (!n.joined) continue;
        expect(n.room!.epoch, `seed ${seed}: ${q.slice(0, 4)} on the host's epoch`).toBe(top);
        expect(n.room!.rev, `seed ${seed}: ${q.slice(0, 4)} converged`).toBe(host.room!.rev);
      }
      // A holder is back and hosting: the game can go on (a lock would need both holders gone).
      if (host.room!.game.pub && host.room!.game.pub.phase !== 'end' && host.room!.vault) {
        expect(lockedFor(host.room!), `seed ${seed}: not locked`).toBe(false);
        expect(holdersAtStart.some((p) => host.room!.vault!.holders.includes(p))).toBe(true);
      }
      expect(w.violations, `seed ${seed}`).toEqual([]);
    }
  });
});

describe('write budget per relay with the vault (concept §12, property 8): ≤ 80 events per minute', { timeout: 1_800_000 }, () => {
  it('16 players: a normal night, a night with a host loss, and the vote', () => {
    let night = 0;
    let loss = 0;
    for (const seed of seeds(800, Math.max(3, Math.min(SEEDS, 8)))) {
      const v = vaultRoom(16, seed, { loss: 0.1 });
      seeAll(v);
      const phones = livingPhones(v, seed);
      const from = v.sim.time;
      runPhones(v.sim, phones, 60_000);
      night = Math.max(night, perRelay(v.sim, from, v.sim.time));
    }
    for (const seed of seeds(850, Math.max(3, Math.min(SEEDS, 8)))) {
      const v = vaultRoom(16, seed, { loss: 0.1 });
      seeAll(v);
      const phones = livingPhones(v, seed);
      const old = v.host();
      const from = v.sim.time;
      const lossAt = [5_000, 15_000, 25_000, 40_000][seed % 4]!;
      runPhones(v.sim, phones, 200_000, (at) => {
        if (at >= lossAt && at < lossAt + 250) v.sim.setOnline(old, false);
      });
      // Every minute of the night, including the ones that straddle the loss.
      for (let t0 = from; t0 + 60_000 <= v.sim.time; t0 += 5_000) loss = Math.max(loss, perRelay(v.sim, t0, t0 + 60_000));
      expect(v.sim.hosts().filter((h) => h !== old), `seed ${seed}`).toHaveLength(1);
    }
    // The vote: 16 ballots, a third of them changed once, sealed and resent from 6 s.
    let vote = 0;
    for (const seed of seeds(870, Math.max(2, Math.min(SEEDS, 4)))) {
      const v = vaultRoom(16, seed, { loss: 0.1 }, { ...SETTINGS_NO_KILL });
      seeAll(v);
      const g = () => v.game();
      for (let i = 0; i < 30 && g().pub!.phase !== 'day'; i++) v.sim.run(1_000);
      expect(g().pub!.phase, `seed ${seed}`).toBe('day');
      const roster = v.room().members;
      const pidOf = (seat: number) => roster[g().seats[seat]!]!;
      const living = g().pub!.alive;
      for (const [i, s] of living.slice(0, 3).entries()) v.sim.act(pidOf(living[i + 3]!), 'mafia:nominate', { gid: g().gid, step: g().pub!.step, seat: s });
      v.sim.run(5_000);
      v.sim.act(v.pids[0]!, 'mafia:next', { gid: g().gid, step: g().pub!.step });
      v.sim.run(3_000);
      expect(g().pub!.phase, `seed ${seed}`).toBe('vote');
      const from = v.sim.time;
      const pool = g().pub!.vote!.pool;
      living.forEach((s, i) => v.sim.act(pidOf(s), 'mafia:ballot', { gid: g().gid, step: g().pub!.step, target: pool[i % pool.length]! }));
      v.sim.run(20_000);
      living.filter((_, i) => i % 3 === 0).forEach((s) => v.sim.act(pidOf(s), 'mafia:ballot', { gid: g().gid, step: g().pub!.step, target: NOBODY }));
      v.sim.run(40_000);
      vote = Math.max(vote, perRelay(v.sim, from, from + 60_000));
    }
    console.log(`write budget per relay: normal night ${night.toFixed(1)}/min, host loss ${loss.toFixed(1)}/min, vote ${vote.toFixed(1)}/min`);
    expect(night).toBeLessThan(80);
    expect(loss).toBeLessThan(80);
    expect(vote).toBeLessThan(80);
  });
});

export { phoneTick };
