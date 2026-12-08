/**
 * Regression tests for the review of the room logic (each failed before the fix), plus the stronger
 * properties the review asked for: claims from outside the succession, convergence within 20 s of a
 * heal, one-way links, forged senders and clock jumps.
 */
import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/core/net/sim';
import { chainHead } from '../../src/core/net/admin';
import type { GameRules, Msg, Pid } from '../../src/core/net/types';

interface G {
  log: string[];
}
const rules: GameRules<G> = { apply: (g, i) => ({ log: [...g.log, `${i.pid}#${i.seq}`] }) };
const S = 1000;
const MIN = 60 * S;

function room(n: number, seed = 1, loss = 0) {
  const sim = new Sim<G>(rules, { seed, loss });
  sim.create('h', { log: [] });
  const players: Pid[] = [];
  for (let i = 1; i < n; i++) {
    const p = `p0${i}`;
    players.push(p);
    sim.join(p);
  }
  sim.run(20 * S);
  sim.act('h', 'room:lock', null);
  sim.run(5 * S);
  return { sim, players, all: ['h', ...players] };
}

function agree(sim: Sim<G>, all: Pid[]): void {
  const ref = sim.node(all[0]!).room!;
  for (const p of all) {
    const r = sim.node(p).room!;
    expect([p, r.epoch, r.host, r.rev, JSON.stringify(r.admin)]).toEqual([p, ref.epoch, ref.host, ref.rev, JSON.stringify(ref.admin)]);
  }
  expect(sim.hosts()).toEqual([ref.host]);
}

describe('review regressions', () => {
  it('A: an admin transfer on the losing side of a partition is re-applied after the heal (no split)', () => {
    for (const variant of ['h-transfers', 'p01-transfers-back']) {
      const { sim, all } = room(5, 1);
      if (variant === 'p01-transfers-back') {
        sim.do('h', (n, now) => n.transferAdmin('p01', now));
        sim.run(MIN);
      }
      sim.partition([['h', 'p01'], ['p02', 'p03', 'p04']]);
      if (variant === 'h-transfers') sim.do('h', (n, now) => n.transferAdmin('p01', now));
      else sim.do('p01', (n, now) => n.transferAdmin('h', now));
      sim.run(3 * MIN);
      expect(sim.node('p02').room!.epoch).toBe(1);
      sim.heal();
      sim.run(5 * MIN);
      agree(sim, all);
      expect(chainHead(sim.node('p03').room!.admin), variant).toBe(variant === 'h-transfers' ? 'p01' : 'h');
    }
  });

  it('B: a host restarted from its write-ahead copy continues at a new epoch and loses nothing', () => {
    const { sim, all } = room(4, 2);
    sim.act('p01', 'g:x', null);
    sim.run(2 * MIN);
    sim.act('p01', 'g:y', null);
    sim.run(200);
    sim.restart('h');
    sim.run(MIN);
    sim.act('p01', 'g:z', null);
    sim.run(2 * MIN);
    expect(sim.node('h').room!.game.log.filter((x) => x.startsWith('p01'))).toEqual(['p01#1', 'p01#2', 'p01#3']);
    expect(sim.node('p01').pending.filter((i) => i.seq > sim.node('p01').room!.acks['p01']!)).toEqual([]);
    agree(sim, all);
  });

  it('C: everybody restarts while the host is gone: one of them still takes over', () => {
    const { sim, players, all } = room(5, 3);
    sim.setOnline('h', false);
    sim.run(10 * S);
    for (const p of players) sim.restart(p);
    sim.run(5 * MIN);
    expect(sim.hosts().filter((p) => p !== 'h')).toHaveLength(1);
    sim.setOnline('h', true);
    sim.run(MIN);
    agree(sim, all);
  });

  it('D: after a planned handover the new host knows the members and names no acting admin', () => {
    const { sim, all } = room(5, 4);
    sim.do('h', (n, now) => n.handOver(now, 'p02'));
    sim.run(3 * S);
    expect(sim.hosts()).toEqual(['p02']);
    expect(sim.node('p02').view!.succ.length).toBeGreaterThanOrEqual(3);
    for (const p of all) expect(sim.node(p).actingAdmin()).toBeNull();
  });

  it('E: a restarted non-creator host keeps room time (offset persisted)', () => {
    const sim = new Sim<G>(rules, { seed: 5, latency: [40, 120] });
    sim.create('h', { log: [] });
    for (const [p, k] of [['p01', 80 * S], ['p02', 0], ['p03', 0]] as const) sim.join(p, k);
    sim.run(MIN);
    sim.do('h', (n, now) => n.handOver(now, 'p01'));
    sim.run(20 * S);
    expect(sim.hosts()).toEqual(['p01']);
    sim.restart('p01');
    sim.run(30 * S);
    for (const p of ['h', 'p01', 'p02', 'p03']) expect(Math.abs(sim.node(p).roomNow(sim.clock(p)) - sim.time), p).toBeLessThan(1000);
  });

  it('F: host outages at the documented bound (62 s) never move the host', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { sim } = room(5, seed);
      sim.run(seed * 500);
      sim.setOnline('h', false);
      sim.run(62 * S);
      sim.setOnline('h', true);
      sim.run(MIN);
      expect(sim.node('p01').room!.epoch, `seed ${seed}`).toBe(0);
    }
  });

  it('G: a restarted host does not name an acting admin before it hears the admin', () => {
    const { sim } = room(5, 6);
    sim.do('h', (n, now) => n.transferAdmin('p03', now));
    sim.run(MIN);
    sim.restart('h');
    sim.run(6 * S);
    expect(sim.node('h').actingAdmin()).toBeNull();
  });

  it('re-admits a member that an older state lost, but no stranger, once the room is closed', () => {
    const sim = new Sim<G>(rules, { seed: 12 });
    sim.create('h', { log: [] });
    sim.join('p01');
    sim.join('p02');
    sim.run(20 * S);
    // A copy of the host's state from before p03 joined, as if the room were already closed.
    const before = structuredClone(sim.node('h').persist());
    before.room!.open = false;
    sim.join('p03');
    sim.run(20 * S);
    expect(sim.node('p03').joined).toBe(true);
    sim.act('p03', 'g:v', null);
    sim.run(5 * S);
    // The host comes back from the older copy: p03 is not a member there.
    sim.restart('h', before);
    sim.run(30 * S);
    expect(sim.node('h').room!.members).toContain('p03');
    sim.join('p09');
    sim.run(30 * S);
    expect(sim.node('h').room!.members).not.toContain('p09');
    sim.act('p03', 'g:v', null);
    sim.run(30 * S);
    // p03's first vote was in the lost state: it is applied again, then the second.
    expect(sim.node('p01').room!.game.log).toEqual(['p03#1', 'p03#2']);
  });

  it('rejects an admin transfer to a kicked member', () => {
    const { sim } = room(4, 7);
    sim.act('h', 'room:kick', { pid: 'p03' });
    sim.run(20 * S);
    sim.do('h', (n, now) => n.transferAdmin('p03', now));
    sim.run(20 * S);
    expect(chainHead(sim.node('p01').room!.admin)).toBe('h');
  });
});

describe('stronger properties', () => {
  it('ignores a claim from outside the succession while others are about to take over', () => {
    const { sim, all } = room(5, 8);
    // p04 is cut off from the host, so it drops out of the succession.
    sim.cut('p04', 'h');
    sim.run(2 * MIN);
    expect(sim.node('p01').view!.succ).not.toContain('p04');
    sim.setOnline('h', false);
    sim.run(95 * S);
    const claim: Msg<G> = { t: 'claim', from: 'p04', ep: 1, rev: 999, rank: 0 };
    sim.publish('p04', [{ topic: 'room', fanout: 'all', msg: claim }]);
    sim.run(2 * MIN);
    const host = sim.hosts().find((p) => p !== 'h');
    expect(host).toBeDefined();
    expect(host).not.toBe('p04');
    sim.uncut();
    sim.setOnline('h', true);
    sim.run(MIN);
    agree(sim, all);
  });

  it('agrees on one host within 20 s after a partition heals', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { sim, all } = room(6, seed, 0.05);
      sim.partition([['h', 'p01'], ['p02', 'p03', 'p04', 'p05']]);
      sim.run(3 * MIN);
      sim.heal();
      sim.run(20 * S);
      const hosts = new Set(all.map((p) => `${sim.node(p).room!.epoch}/${sim.node(p).room!.host}`));
      expect(hosts.size, `seed ${seed}`).toBe(1);
      expect(sim.hosts()).toHaveLength(1);
    }
  });

  it('survives one-way links without a host change', () => {
    const { sim, all } = room(5, 9);
    // The host hears p01 but p01 hears nobody from the host (and the reverse for p02).
    sim.cut('h', 'p01');
    sim.cut('p02', 'h');
    sim.act('p02', 'g:v', null);
    sim.act('p01', 'g:v', null);
    sim.run(4 * MIN);
    for (const p of all) expect(sim.node(p).room!.epoch, p).toBe(0);
    sim.uncut();
    sim.run(MIN);
    agree(sim, all);
    expect(sim.node('h').room!.game.log.sort()).toEqual(['p01#1', 'p02#1']);
  });

  it('drops a body that claims another sender (the transport authenticates `from`)', () => {
    const { sim, all } = room(4, 10);
    const r = sim.node('h').room!;
    const forged: Msg<G> = {
      t: 'snap', from: 'h', ep: r.epoch + 1, rev: r.rev + 1, hostNow: sim.time,
      state: { ...r, epoch: r.epoch + 1, rev: r.rev + 1, game: { log: ['forged'] } },
      view: sim.node('h').view!,
    };
    sim.publish('p03', [{ topic: 'room', fanout: 'all', msg: forged }]);
    sim.run(30 * S);
    for (const p of all) expect(sim.node(p).room!.game.log).not.toContain('forged');
  });

  it('a device whose clock jumps 10 minutes ahead causes no host change', () => {
    const { sim, all } = room(5, 11);
    sim.setSkew('p01', 10 * MIN);
    sim.run(3 * MIN);
    for (const p of all) expect(sim.node(p).room!.epoch, p).toBe(0);
    agree(sim, all);
  });
});

describe('presence of a newcomer', () => {
  it('the host counts a hello as hearing the newcomer (it was shown offline until its first heartbeat)', () => {
    const sim = new Sim<{ log: string[] }>({ apply: (g, i) => ({ log: [...g.log, i.kind] }) }, { seed: 7 });
    const h = sim.create('h', { log: [] });
    sim.run(2_000);
    const now = sim.clock('h');
    h.receive({ t: 'hello', from: 'p1', ep: -1, rev: -1, known: false } as never, now);
    h.tick(now + 1_000);
    expect(h.room!.members).toContain('p1');
    expect(h.view!.ages['p1']!).toBeLessThan(5_000);
  });
});
