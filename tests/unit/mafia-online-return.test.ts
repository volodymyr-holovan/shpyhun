/**
 * A player of online «Мафія» comes back with another device (docs/concepts/07-online.md §18.2): the
 * seat's sealed card opens there, and nowhere else from then on.
 */
import { describe, expect, it } from 'vitest';
import { P, livingPhones, newPhone, runPhones, seeAll, sliceOf, vaultRoom } from './mafia-online-sim-helpers';
import { nameAt } from '../../src/games/mafia/online/logic';

const S = 1000;
const Q = P(77);

describe('a seat of a sealed game goes on with another device', { timeout: 120_000 }, () => {
  it('a player: the same role on the new phone, the night goes on', () => {
    for (const seed of [1, 2, 3, 4]) {
      const v = vaultRoom(7, seed, { latency: [50, 600], loss: 0.05 });
      seeAll(v);
      const { sim, pids } = v;
      const at = 5;
      const old = v.room().members[at]!;
      const before = sliceOf(sim, old)!;
      expect(before.role, `seed ${seed}`).toBeTruthy();
      sim.setOnline(old, false);
      sim.run(45 * S);
      sim.join(Q, 0, nameAt(v.room().game, at).toUpperCase());
      sim.run(30 * S);
      const r = v.room();
      expect(r.members.indexOf(Q), `seed ${seed}`).toBe(at);
      // Its own card, sealed anew for this device.
      expect(sliceOf(sim, Q)?.role, `seed ${seed}`).toEqual(before.role);
      // The old phone wakes up: it is told, and opens nothing more.
      sim.setOnline(old, true);
      sim.run(60 * S);
      expect(sim.node(old).takeNotices().map((n) => n.kind)).toContain('moved');
      expect(sim.node(old).joined).toBe(false);
      // Whatever phase it is, everyone who is here agrees.
      const live = pids.map((p) => (p === old ? Q : p));
      const ref = v.room();
      for (const p of live) expect([sim.node(p).room!.epoch, sim.node(p).room!.game.pub!.phase, sim.node(p).room!.members], `${seed} ${p}`).toEqual([ref.epoch, ref.game.pub!.phase, ref.members]);
    }
  });

  it('the host (and key holder) dies in the night: the other holder goes on, and the player returns to the seat', () => {
    for (const seed of [5, 6, 7]) {
      const v = vaultRoom(7, seed, { latency: [50, 600] });
      seeAll(v);
      const { sim } = v;
      const old = v.host();
      const at = v.room().members.indexOf(old);
      const role = sliceOf(sim, old)!.role;
      sim.setOnline(old, false);
      sim.run(130 * S);
      expect(sim.hosts().filter((p) => p !== old), `seed ${seed}`).toHaveLength(1);
      sim.join(Q, 0, nameAt(sim.node(sim.hosts().find((p) => p !== old)!).room!.game, at));
      sim.run(40 * S);
      const host = sim.hosts().find((p) => p !== old)!;
      const r = sim.node(host).room!;
      expect(r.members.indexOf(Q), `seed ${seed}`).toBe(at);
      expect(sliceOf(sim, Q)?.role).toEqual(role);
      expect(r.vault!.holders).toContain(host);
    }
  });

  it('a night form from the new device counts for the seat', () => {
    const v = vaultRoom(7, 9, { latency: [50, 400] });
    seeAll(v);
    const { sim } = v;
    for (let i = 0; i < 60 && v.game().pub!.phase !== 'night'; i++) sim.run(S);
    const at = 4;
    const old = v.room().members[at]!;
    sim.setOnline(old, false);
    sim.do(old, (n) => (n.goodbye(false) ? [n.goodbye(false)!] : []));
    sim.run(32 * S);
    sim.join(Q, 0, nameAt(v.room().game, at));
    sim.run(12 * S);
    expect(v.room().members[at]).toBe(Q);
    const phones = livingPhones(v, 9).filter((p) => p.pid === Q);
    if (v.game().pub!.phase === 'night' && phones.length) {
      const ph = Object.assign(newPhone(Q, 1), { picks: phones[0]!.picks });
      runPhones(sim, [ph], 60 * S);
    }
    expect(v.room().acks[Q]).toBeGreaterThan(0);
  });
});
