/**
 * The online room protocol (src/core/net) in the deterministic simulator: the properties of
 * docs/concepts/07-online.md §11.1. NET_SEEDS=n runs more random seeds (stage-3 acceptance: 10 000).
 */
import { describe, expect, it } from 'vitest';
import { Sim, type SimOptions } from '../../src/core/net/sim';
import { chainHead, transferEntry } from '../../src/core/net/admin';
import type { GameRules, Msg, Pid } from '../../src/core/net/types';

interface G {
  log: string[];
}
/** The test game records every applied intent, so exactly-once can be checked. */
const rules: GameRules<G> = {
  apply: (g, i, ctx) => ({ log: [...g.log, `${i.pid}#${i.seq}${i.kind === 'g:admin' ? (ctx.admin ? ':A' : ':x') : ''}`] }),
};

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
// 100 seeds per property run in about 19 s in CI; the stage-3 acceptance run uses NET_SEEDS=10000 (~30 min).
const SEEDS = Number(env.NET_SEEDS ?? 100);
/** NET_SEED_FROM=n replays from seed n (to reproduce a failure). */
const FROM = Number(env.NET_SEED_FROM ?? 1);
const S = 1000;
/** Long seeded runs need more than Vitest's default 5 s. */
const T = { timeout: 10_000 + SEEDS * 3_000 };
const MIN = 60 * S;

/** A room with a creator `h` and players p1…p(n−1), everyone joined and the lobby locked. */
function room(n: number, opts: Partial<SimOptions> = {}) {
  const sim = new Sim<G>(rules, opts);
  sim.create('h', { log: [] });
  const players: Pid[] = [];
  for (let i = 1; i < n; i++) {
    const p = `p${String(i).padStart(2, '0')}`;
    players.push(p);
    sim.join(p);
  }
  sim.run(20 * S);
  for (const p of players) expect(sim.node(p).joined, `${p} joined`).toBe(true);
  sim.act('h', 'room:lock', null);
  sim.run(5 * S);
  return { sim, players, all: ['h', ...players] };
}

/** Counts what each device asked for, to check the final log. */
class Ledger {
  private ids: string[] = [];
  act(sim: Sim<G>, pid: Pid): void {
    const before = sim.node(pid).pending.length;
    sim.act(pid, 'g:vote', null);
    const mine = sim.node(pid).pending;
    // The intent just created is the last pending one (the host may already have applied it).
    const seq = mine.length > before || mine.length > 0 ? mine[mine.length - 1]!.seq : NaN;
    this.ids.push(`${pid}#${seq}`);
  }
  expected(): string[] {
    return [...this.ids].sort();
  }
}

/** Game intents only (room:* intents also take seqs, so map by pid/seq offset). */
function gameLog(sim: Sim<G>, pid: Pid): string[] {
  return [...sim.node(pid).room!.game.log].sort();
}

/** Every device agrees on (epoch, rev, host, game). */
function expectConverged(sim: Sim<G>, pids: Pid[]): void {
  const ref = sim.node(pids[0]!).room!;
  for (const p of pids) {
    const r = sim.node(p).room!;
    expect([p, r.epoch, r.rev, r.host]).toEqual([p, ref.epoch, ref.rev, ref.host]);
    expect(r.game.log).toEqual(ref.game.log);
  }
  expect(sim.hosts()).toEqual([ref.host]);
}

describe('net room: basics', () => {
  it('joins, locks and applies every intent exactly once under loss, duplication and reordering', T, () => {
    for (let seed = FROM; seed < FROM + SEEDS; seed++) {
      const { sim, players, all } = room(5, { seed, loss: 0.2, dup: 0.2, latency: [50, 2000] });
      const ledger = new Ledger();
      for (let k = 0; k < 6; k++) {
        for (const p of players) ledger.act(sim, p);
        sim.run(4 * S);
      }
      sim.run(2 * MIN);
      expectConverged(sim, all);
      expect(gameLog(sim, 'h')).toEqual(ledger.expected());
    }
  });

  it('keeps the host through drops shorter than the takeover threshold', T, () => {
    for (let seed = FROM; seed < FROM + SEEDS; seed++) {
      const { sim, all } = room(6, { seed, loss: 0.1, latency: [50, 1500] });
      // Silence seen by members = outage + the time since the last heartbeat they received (15 s, more
      // when one is lost) + the 5 s listen, so outages up to about 65 s never reach the 90 s threshold.
      for (const ms of [20 * S, 45 * S, 65 * S, 60 * S]) {
        sim.setOnline('h', false);
        sim.run(ms);
        sim.setOnline('h', true);
        sim.run(40 * S);
      }
      // An app switch (suspend) for 60 s.
      sim.suspend('h');
      sim.run(60 * S);
      sim.resume('h');
      sim.run(MIN);
      for (const p of all) expect(sim.node(p).room!.epoch, `seed ${seed} ${p}`).toBe(0);
      expectConverged(sim, all);
    }
  });

  it('a lone player in a tunnel never elects itself', () => {
    const { sim, all } = room(4, { seed: 3 });
    sim.setOnline('p01', false);
    sim.run(5 * MIN);
    sim.setOnline('p01', true);
    sim.run(MIN);
    for (const p of all) expect(sim.node(p).room!.epoch).toBe(0);
    expectConverged(sim, all);
  });
});

describe('net room: takeover', () => {
  it('elects exactly one new host after a long outage; the old host returns as a player', T, () => {
    for (let seed = FROM; seed < FROM + SEEDS; seed++) {
      const { sim, players, all } = room(6, { seed, loss: 0.1, latency: [50, 1000] });
      const ledger = new Ledger();
      for (const p of players) ledger.act(sim, p);
      sim.run(10 * S);
      sim.setOnline('h', false);
      // Intents sent while there is no host are kept and re-sent.
      for (const p of players) ledger.act(sim, p);
      sim.run(3 * MIN);
      const newHosts = sim.hosts().filter((p) => p !== 'h');
      expect(newHosts.length, `seed ${seed}`).toBe(1);
      sim.setOnline('h', true);
      sim.run(MIN);
      expect(sim.node('h').isHost).toBe(false);
      expect(sim.node('h').notices.some((n) => n.kind === 'demoted')).toBe(true);
      // No automatic return.
      sim.run(5 * MIN);
      expectConverged(sim, all);
      expect(sim.node('h').room!.host).toBe(newHosts[0]);
      expect(sim.node('h').room!.epoch).toBe(1);
      expect(gameLog(sim, 'h')).toEqual(ledger.expected());
    }
  });

  it('at most one host per epoch in runs without partitions', T, () => {
    for (let seed = FROM; seed < FROM + SEEDS; seed++) {
      const { sim, all } = room(6, { seed, loss: 0.15, latency: [50, 2000] });
      const seen = new Map<number, Set<Pid>>();
      sim.observer = () => watch();
      const watch = () => {
        for (const p of all) {
          const n = sim.node(p);
          if (n.isHost) {
            const ep = n.room!.epoch;
            if (!seen.has(ep)) seen.set(ep, new Set());
            seen.get(ep)!.add(p);
          }
        }
      };
      // Hosts die one after another.
      let host: Pid = 'h';
      for (let round = 0; round < 3; round++) {
        sim.setOnline(host, false);
        sim.run(240 * S);
        host = sim.hosts().find((p) => sim.devices.get(p)!.online)!;
        expect(host, `seed ${seed} round ${round}`).toBeDefined();
      }
      for (const [ep, hosts] of seen) expect([seed, ep, hosts.size]).toEqual([seed, ep, 1]);
    }
  });

  it('does not lose intents a partitioned old host acked (C4)', T, () => {
    for (let seed = FROM; seed < FROM + SEEDS; seed++) {
      const { sim, players, all } = room(5, { seed, loss: 0.05 });
      const ledger = new Ledger();
      sim.run(30 * S);
      // h and p01 on one side; the rest elect a new host from an older state.
      sim.partition([['h', 'p01'], ['p02', 'p03', 'p04']]);
      for (let k = 0; k < 4; k++) {
        ledger.act(sim, 'p01');
        ledger.act(sim, 'h');
        sim.run(10 * S);
      }
      sim.run(3 * MIN);
      expect(sim.node('p02').room!.epoch, `seed ${seed}`).toBe(1);
      for (const p of ['p02', 'p03', 'p04']) ledger.act(sim, p);
      sim.run(30 * S);
      sim.heal();
      sim.run(3 * MIN);
      expectConverged(sim, all);
      expect(gameLog(sim, players[0]!), `seed ${seed}`).toEqual(ledger.expected());
    }
  });

  it('a planned handover moves the host at once', () => {
    const { sim, all } = room(4, { seed: 7 });
    sim.do('h', (n, now) => n.handOver(now, 'p02'));
    sim.run(10 * S);
    expect(sim.hosts()).toEqual(['p02']);
    sim.run(MIN);
    expectConverged(sim, all);
  });

  it('ignores a claim while the host is heard (PreVote stickiness)', () => {
    const { sim, all } = room(5, { seed: 9 });
    // A member claims although the host is alive (a bug or a cheat).
    const claim: Msg<G> = { t: 'claim', from: 'p03', ep: 1, rev: sim.node('p03').room!.rev, rank: 0 };
    sim.publish('p03', [{ topic: 'room', fanout: 'all', msg: claim }]);
    sim.run(2 * MIN);
    for (const p of all) expect(sim.node(p).room!.epoch).toBe(0);
    expectConverged(sim, all);
  });

  it('resumes a restarted player, and a restarted host at a new epoch, without loss', () => {
    const { sim, players, all } = room(4, { seed: 11, loss: 0.1 });
    const ledger = new Ledger();
    ledger.act(sim, 'p01');
    sim.run(2 * S);
    ledger.act(sim, 'p01');
    sim.restart('p01');
    ledger.act(sim, 'p01');
    sim.run(30 * S);
    sim.restart('h');
    sim.run(20 * S);
    for (const p of players) ledger.act(sim, p);
    sim.run(2 * MIN);
    expect(sim.node('h').isHost).toBe(true);
    // The restarted host continues at epoch + 1 so members accept its write-ahead state.
    for (const p of all) expect(sim.node(p).room!.epoch).toBe(1);
    expectConverged(sim, all);
    expect(gameLog(sim, 'h')).toEqual(ledger.expected());
  });

  it('keeps room time continuous across a host change despite skewed clocks', () => {
    const sim = new Sim<G>(rules, { seed: 5, latency: [40, 120] });
    sim.create('h', { log: [] }, 0);
    const skews: Record<Pid, number> = { p01: 90 * S, p02: -90 * S, p03: 37 * S };
    for (const [p, k] of Object.entries(skews)) sim.join(p, k);
    sim.run(MIN);
    const roomNow = (p: Pid) => sim.node(p).roomNow(sim.clock(p));
    for (const p of Object.keys(skews)) expect(Math.abs(roomNow(p) - sim.time)).toBeLessThan(1000);
    sim.setOnline('h', false);
    sim.run(4 * MIN);
    const host = sim.hosts().find((p) => p !== 'h')!;
    expect(host).toBeDefined();
    for (const p of Object.keys(skews)) expect(Math.abs(roomNow(p) - sim.time), p).toBeLessThan(1000);
  });
});

describe('net room: admin', () => {
  it('rejects a transfer by a non-admin and a snapshot with a forged chain', () => {
    const { sim, all } = room(4, { seed: 2 });
    // p01 signs a transfer to itself with its own key: not the chain head.
    const p01 = sim.node('p01');
    const entry = transferEntry(p01.room!.roomId, p01.room!.admin, 'p01', sim.keys.signer('p01-fake'));
    sim.act('p01', 'room:transfer', { entry });
    sim.run(30 * S);
    for (const p of all) expect(chainHead(sim.node(p).room!.admin)).toBe('h');

    // A host that rewrites the chain: every device rejects the snapshot.
    const r = sim.node('h').room!;
    const forged: Msg<G> = {
      t: 'snap', from: 'h', ep: r.epoch, rev: r.rev + 1, hostNow: sim.time,
      state: { ...r, rev: r.rev + 1, admin: [...r.admin, { n: 1, to: 'p02', sig: 'forged' }] },
      view: sim.node('h').view!,
    };
    for (const p of ['p01', 'p02', 'p03']) sim.node(p).receive(forged, sim.clock(p));
    for (const p of ['p01', 'p02', 'p03']) expect(sim.node(p).room!.admin).toHaveLength(1);
  });

  it('transfers admin rights with a signed entry; only the new admin can kick', () => {
    const { sim, all } = room(4, { seed: 4 });
    sim.do('h', (n, now) => n.transferAdmin('p01', now));
    sim.run(30 * S);
    for (const p of all) expect(chainHead(sim.node(p).room!.admin)).toBe('p01');
    sim.act('h', 'room:kick', { pid: 'p03' });
    sim.run(20 * S);
    expect(sim.node('p02').room!.kicked).toEqual([]);
    sim.act('p01', 'room:kick', { pid: 'p03' });
    sim.run(20 * S);
    expect(sim.node('p02').room!.kicked).toEqual(['p03']);
    expect(sim.node('p02').room!.kg).toBe(1);
    expect(sim.node('p03').notices.some((n) => n.kind === 'kicked')).toBe(true);
  });

  it('names an acting admin while the admin is away; the admin gets the rights back', () => {
    const { sim, all } = room(5, { seed: 6 });
    sim.do('h', (n, now) => n.transferAdmin('p02', now));
    sim.run(30 * S);
    sim.setOnline('p02', false);
    sim.run(3 * MIN);
    // §5.3: the first member of the host's succession (online, join order; not the host).
    const first = sim.node('h').view!.succ[0]!;
    const acting = all.filter((p) => p !== 'p02').map((p) => sim.node(p).actingAdmin());
    expect(new Set(acting)).toEqual(new Set([first]));
    // The acting admin's admin-only game action counts as admin; the host's does not.
    sim.act(first, 'g:admin', null);
    sim.act('h', 'g:admin', null);
    sim.run(20 * S);
    const log = sim.node('p01').room!.game.log;
    expect(log.filter((x) => x.startsWith(`${first}#`) && x.endsWith(':A'))).toHaveLength(1);
    expect(log).toContain('h#3:x');
    sim.setOnline('p02', true);
    sim.run(MIN);
    for (const p of all) expect(sim.node(p).actingAdmin()).toBeNull();
    expect(chainHead(sim.node('h').room!.admin)).toBe('p02');
  });

  it('the creator (host and admin) loses the phone: the new host and an acting admin at once; admin again on return', T, () => {
    for (let seed = FROM; seed < FROM + SEEDS; seed++) {
      const { sim, all } = room(5, { seed, loss: 0.05 });
      sim.setOnline('h', false);
      sim.run(3 * MIN);
      const host = sim.hosts().find((p) => p !== 'h')!;
      const others = all.filter((p) => p !== 'h');
      const acting = others.map((p) => sim.node(p).actingAdmin());
      expect(new Set(acting).size, `seed ${seed}`).toBe(1);
      expect(acting[0]).not.toBeNull();
      sim.setOnline('h', true);
      sim.run(MIN);
      expect(sim.node('h').isHost).toBe(false);
      for (const p of all) {
        expect(chainHead(sim.node(p).room!.admin)).toBe('h');
        expect(sim.node(p).actingAdmin(), `seed ${seed} ${p}`).toBeNull();
        expect(sim.node(p).room!.host).toBe(host);
      }
    }
  });
});

describe('net room: chaos', () => {
  it('converges after random partitions, outages, suspends and loss; every intent applied once', T, () => {
    for (let seed = FROM; seed < FROM + SEEDS; seed++) {
      const sim0 = room(6, { seed, loss: 0.2, dup: 0.1, latency: [50, 2000] });
      const { sim, all } = sim0;
      const ledger = new Ledger();
      let r = seed * 7919;
      const rand = () => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648);
      for (let step = 0; step < 40; step++) {
        const p = all[Math.floor(rand() * all.length)]!;
        const x = rand();
        if (x < 0.5) ledger.act(sim, p);
        else if (x < 0.6) sim.setOnline(p, false);
        else if (x < 0.75) sim.setOnline(p, true);
        else if (x < 0.8) sim.suspend(p);
        else if (x < 0.85) sim.resume(p);
        else if (x < 0.9) sim.partition([all.filter(() => rand() < 0.5)]);
        else if (x < 0.95) sim.heal();
        else if (x < 0.97) sim.restart(p);
        else {
          // The current admin hands the rights to someone (a room intent inside the chaos).
          const head = chainHead(sim.node('h').room!.admin);
          sim.do(head, (n, now) => n.transferAdmin(p === head ? 'h' : p, now));
        }
        sim.run(Math.floor(rand() * 60 * S));
      }
      // Heal everything and let it settle.
      sim.heal();
      for (const p of all) {
        sim.setOnline(p, true);
        if (sim.devices.get(p)!.suspended) sim.resume(p);
      }
      sim.run(6 * MIN);
      expectConverged(sim, all);
      expect(gameLog(sim, all[0]!), `seed ${seed}`).toEqual(ledger.expected());
      const chains = all.map((p) => JSON.stringify(sim.node(p).room!.admin));
      expect(new Set(chains).size).toBe(1);
    }
  });
});

describe('net room: write budget', () => {
  it('16 players on one IP stay under 80 events per minute per relay, watch mode included', () => {
    const { sim } = room(16, { seed: 1 });
    const from = sim.time;
    sim.run(10 * MIN);
    sim.setOnline('h', false);
    sim.run(80 * S);
    const end = sim.time;
    const minutes = (end - from) / MIN;
    let perRelay = 0;
    let watchPerRelay = 0;
    for (const s of sim.sent) {
      if (s.at < from) continue;
      const w = s.fanout === 'all' ? 1 : 1 / 3;
      perRelay += w;
      if (s.at >= end - 40 * S) watchPerRelay += w;
    }
    expect(perRelay / minutes).toBeLessThan(80);
    expect(watchPerRelay / (40 / 60)).toBeLessThan(80);
  });
});
