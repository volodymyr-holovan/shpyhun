/**
 * The vault against a hostile member and a deaf host (security review of M3, December 2026), on the
 * simulator with the real Vault class:
 * - a member that holds the room key hijacks the host and publishes a forged header for the same
 *   deal (gk + 1, its own key, itself as the only holder, an empty box) and forged slices: no phone
 *   ever seals a private intent to the forged key, no forged slice is accepted, a key holder takes
 *   the game back and the game goes on;
 * - slices from anyone but the host (the standby can seal real ones: it has the key) are refused,
 *   however high their revision; the next real slices are still accepted;
 * - a host whose subscriptions die while publishing still works steps down, and a holder takes over.
 */
import { describe, expect, it } from 'vitest';
import { FakeCipher, rng } from '../../src/core/net/sim';
import type { Msg, Pid, VaultHeader } from '../../src/core/net/types';
import type { MafiaRoom } from '../../src/games/mafia/online/logic';
import { livingPhones, lockedFor, phaseOf, runPhones, seeAll, sliceOf, vaultRoom } from './mafia-online-sim-helpers';

const SEEDS = Math.max(4, Math.min(Number(process.env.VAULT_SEEDS ?? 12), 200));
const seeds = (base: number) => Array.from({ length: SEEDS }, (_, i) => base + i);

type Node = { becomeHost(ep: number, now: number, t: boolean): void; snapOut(now: number): { msg: Msg<MafiaRoom> }; room: { epoch: number; vault?: VaultHeader | null; game: MafiaRoom } };

describe('a hijacker with a forged vault header', { timeout: 1_800_000 }, () => {
  it('nothing is sealed to its key, its slices are refused, a holder takes the game back, the game goes on', () => {
    for (const seed of seeds(1000)) {
      const v = vaultRoom(6, seed, { loss: 0.05, record: true });
      seeAll(v);
      const phones = livingPhones(v, seed);
      runPhones(v.sim, phones, 8_000);
      const real = v.room().vault!;
      const holders = real.holders.slice();
      const thief = v.pids.find((p) => !holders.includes(p))!;
      // The thief makes its own key and signs a header for the same deal with it.
      const c = new FakeCipher(rng(seed * 31));
      const mine = c.newKey();
      const vaultOfThief = (v.sim.node(thief) as unknown as { vault: { headerMsg(h: unknown): string; rotMsg(g: string, k: number, p: string): string } }).vault;
      const gk = real.gk + 1;
      const unsigned = {
        ...real,
        gk,
        gpk: mine.pk,
        rot: [...real.rot, { gk, gpk: mine.pk, sig: c.sign(mine.sk, vaultOfThief.rotMsg(real.gid, gk, mine.pk)) }],
        holders: [thief],
        vrev: real.vrev + 1,
        srev: real.srev + 1,
        box: '',
      };
      const { sig: _s, ...rest } = unsigned;
      const forged: VaultHeader = { ...rest, sig: c.sign(mine.sk, vaultOfThief.headerMsg(rest)) };
      v.sim.do(thief, (n, now) => {
        const x = n as unknown as Node;
        x.becomeHost(x.room.epoch + 1, now, false);
        x.room = { ...x.room, vault: forged };
        const out = [x.snapOut(now)];
        // Forged slices for every seat, sealed to its own key: a fake role for everyone.
        const s = v.game().seats.map(() => 'x'.repeat(40));
        return [...out, { topic: 'room', fanout: 'all', msg: { t: 'slices', from: thief, gid: real.gid, gk, gpk: mine.pk, srev: forged.srev, s } }] as never;
      });
      const before = v.sim.sent.length;
      const roles = new Map(v.pids.map((p) => [p, sliceOf(v.sim, p)?.role]));
      let lockedSeen = false;
      runPhones(v.sim, phones, 90_000, () => {
        for (const p of v.pids) {
          if (p === thief) continue;
          const r = v.sim.node(p).room!;
          if (r.host === thief && lockedFor(r)) lockedSeen = true;
          // No forged slice: every phone keeps its own true role.
          const sl = sliceOf(v.sim, p);
          if (sl) expect(sl.role, `seed ${seed}: ${p.slice(0, 4)} role`).toBe(roles.get(p));
        }
      });
      // No private intent was ever sealed to the forged key generation.
      for (const m of v.sim.sent.slice(before)) {
        if (m.t !== 'intent' || !m.msg) continue;
        const i = (m.msg as Extract<Msg<MafiaRoom>, { t: 'intent' }>).intent;
        if (i.kind === 'mafia:form' || i.kind === 'mafia:ballot' || i.kind === 'mafia:kamikaze') {
          expect((i.data as { k?: number } | null)?.k, `seed ${seed}: an intent sealed to the forged key`).not.toBe(gk);
        }
      }
      // A holder took the game back; it is hosted under the real key chain; the night resolved.
      const top = v.sim.hosts().reduce((a, b) => (v.sim.node(a).room!.epoch >= v.sim.node(b).room!.epoch ? a : b));
      expect(holders, `seed ${seed}: a holder hosts`).toContain(top);
      const room = v.sim.node(top).room!;
      expect(room.vault!.gpk0).toBe(real.gpk0);
      expect(room.vault!.holders).not.toContain(thief);
      expect(phaseOf(room.game), `seed ${seed}: the game went on`).not.toBe('night');
      // The thief's own phone never got a key either.
      expect((v.sim.node(thief).persist().vault as { keys: unknown[] }).keys).toEqual([]);
      void lockedSeen;
    }
  });

  it('a header that changes the first key, or skips the chain, is never trusted', () => {
    const v = vaultRoom(5, 77, { loss: 0 });
    seeAll(v);
    const real = v.room().vault!;
    const member = v.pids.find((p) => !real.holders.includes(p))!;
    const vault = (v.sim.node(member) as unknown as { vault: { view(r: unknown): { trusted: boolean } | null } }).vault;
    const room = v.sim.node(member).room!;
    expect(vault.view(room)?.trusted).toBe(true);
    const c = new FakeCipher(rng(5));
    const k = c.newKey();
    for (const bad of [
      { ...real, gpk0: k.pk, gpk: k.pk },
      { ...real, holders: [member] },
      { ...real, gk: real.gk + 1, gpk: k.pk, rot: [...real.rot, { gk: real.gk + 1, gpk: k.pk, sig: real.sig }] },
      { ...real, vrev: real.vrev + 1 },
    ]) {
      expect(vault.view({ ...room, vault: bad })?.trusted).toBe(false);
    }
  });
});

describe('slices only from the host', { timeout: 1_800_000 }, () => {
  it('a standby sending slices with a high revision is refused; the host’s next slices still land', () => {
    for (const seed of seeds(1200)) {
      const v = vaultRoom(6, seed, { loss: 0, record: true });
      seeAll(v);
      const real = v.room().vault!;
      const standby = real.holders.find((p) => p !== v.host())!;
      const last = [...v.sim.sent].reverse().find((m) => m.t === 'slices' && m.msg)!.msg as Extract<Msg<MafiaRoom>, { t: 'slices' }>;
      const member = v.pids.find((p) => !real.holders.includes(p))!;
      const srev0 = v.sim.node(member).vaultSlice()!.srev;
      v.sim.publish(standby, [{ topic: 'room', fanout: 'all', msg: { ...last, from: standby, srev: last.srev + 1_000 } }]);
      v.sim.run(2_000);
      expect(v.sim.node(member).vaultSlice()!.srev, `seed ${seed}`).toBe(srev0);
      // The game goes on: the host's next slices are accepted.
      const phones = livingPhones(v, seed);
      runPhones(v.sim, phones, 40_000);
      expect(v.sim.node(member).vaultSlice()!.srev, `seed ${seed}`).toBeGreaterThan(srev0);
    }
  });
});

describe('a deaf host (subscriptions dead, publishing alive)', { timeout: 1_800_000 }, () => {
  it('steps down; a holder takes over and the night resolves; the old host follows again', () => {
    for (const seed of seeds(1400)) {
      const v = vaultRoom(6, seed, { loss: 0.05 });
      seeAll(v);
      const phones = livingPhones(v, seed);
      const old = v.host();
      const holders = v.room().vault!.holders.slice();
      runPhones(v.sim, phones, 5_000);
      v.sim.setDeaf(old, true);
      runPhones(v.sim, phones, 240_000);
      const others = v.sim.hosts().filter((p) => p !== old);
      expect(others, `seed ${seed}: a new host`).toHaveLength(1);
      expect(holders, `seed ${seed}: a holder`).toContain(others[0]);
      expect(phaseOf(v.sim.node(others[0]!).room!.game), `seed ${seed}`).not.toBe('night');
      v.sim.setDeaf(old, false);
      runPhones(v.sim, phones, 30_000);
      expect(v.sim.hosts(), `seed ${seed}: one host`).toEqual(others);
    }
  });
});

void ({} as Pid);
