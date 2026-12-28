/**
 * Online rooms under people who never stop tapping (scripts/monkey.mjs does the same to one phone): thousands
 * of actions a second, doors opened and shut at once, the app put away and called back over and over.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { Sim } from '../../src/core/net/sim';
import { createNetStore, type NetStore, type NetStoreOptions } from '../../src/core/net/store';
import type { GameRules, Pid } from '../../src/core/net/types';
import { fakeRelay, until } from './fake-relay';

/** A room that remembers everything it was told. */
interface Log {
  now: Record<string, number>;
  done: string[];
}
const EMPTY: Log = { now: {}, done: [] };
const rules: GameRules<Log> = {
  lastWins: ['g:set', ['g:up', 'g:down']],
  apply(g, i) {
    const n = (i.data as { n: number }).n;
    if (i.kind === 'g:set') return { ...g, now: { ...g.now, [i.pid]: n } };
    if (i.kind === 'g:up' || i.kind === 'g:down') return { ...g, done: [...g.done.slice(-100), `${i.pid}:${i.kind}`] };
    if (i.kind === 'g:do') return { ...g, done: [...g.done.slice(-100), `${i.pid}:${n}`] };
    return g;
  },
};
const MIN = 60_000;

describe('a room under constant tapping', () => {
  const room = (n: number, seed = 1, loss = 0) => {
    const sim = new Sim<Log>(rules, { seed, loss });
    const all = Array.from({ length: n }, (_, i) => (i ? `p${i}` : 'h'));
    sim.create('h', EMPTY);
    all.slice(1).forEach((p) => sim.join(p));
    sim.run(20_000);
    expect(all.every((p) => sim.node(p).room?.members.length === n)).toBe(true);
    return { sim, all };
  };
  /** Events per minute from one device, the worst minute. */
  const worst = (sim: Sim<Log>, from: number, pid: Pid) => {
    const mine = sim.sent.filter((s) => s.from === pid && s.at >= from).map((s) => s.at);
    return Math.max(0, ...mine.map((t, i) => mine.slice(i).filter((x) => x < t + MIN).length));
  };

  it('a host that is tapped ten times a second for three minutes stays far under the relays’ limit', () => {
    const { sim, all } = room(4);
    const from = sim.time;
    for (let i = 1; i <= 1800; i++) {
      sim.act('h', 'g:do', { n: i });
      sim.run(100);
    }
    expect(worst(sim, from, 'h')).toBeLessThan(75);
    sim.run(10_000);
    for (const p of all) expect(sim.node(p).room!.game.done.at(-1)).toBe('h:1800');
  });

  it('the first taps are not slowed down at all', () => {
    const { sim, all } = room(4, 2);
    for (let i = 1; i <= 15; i++) {
      sim.act('p1', 'g:do', { n: i });
      sim.run(1500);
      for (const p of all) expect(sim.node(p).room!.game.done.at(-1), p).toBe(`p1:${i}`);
    }
  });

  it('the same thing said over and over before the host has answered is one message', () => {
    const { sim, all } = room(4, 5);
    const from = sim.time;
    for (let i = 0; i < 30; i++) {
      sim.act('p1', 'g:set', { n: 7 });
      sim.run(5);
    }
    sim.run(6_000);
    for (const p of all) expect(sim.node(p).room!.game.now.p1, p).toBe(7);
    expect(sim.sent.filter((s) => s.from === 'p1' && s.t === 'intent' && s.at >= from).length).toBeLessThan(3);
    // Answered, it may be said again: somebody else may have changed the matter meanwhile.
    sim.act('p1', 'g:set', { n: 7 });
    sim.act('p1', 'g:do', { n: 1 });
    sim.act('p1', 'g:set', { n: 7 });
    sim.run(6_000);
    expect(sim.node('p1').pending.filter((i) => i.seq > (sim.node('h').room!.acks.p1 ?? 0))).toEqual([]);
    expect(sim.node('h').room!.acks.p1).toBe(4);
  });

  it('five phones that never stop tapping stay within what a relay takes from one address', () => {
    const { sim, all } = room(5, 9);
    const from = sim.time;
    for (let i = 1; i <= 1200; i++) {
      for (const p of all) sim.act(p, i % 2 ? 'g:up' : 'g:down', {});
      sim.run(100);
    }
    // At one relay: what goes to all of them and a third of what goes to one.
    const at = sim.sent.filter((s) => s.at >= from).map((s) => ({ t: s.at, n: s.fanout === 'all' ? 1 : 1 / 3 }));
    const most = Math.max(...at.map(({ t }) => at.filter((x) => x.t >= t && x.t < t + MIN).reduce((n, x) => n + x.n, 0)));
    expect(most).toBeLessThan(105);
    // Once the first burst is over, below the line for good.
    const later = at.filter((x) => x.t >= from + MIN).reduce((n, x) => n + x.n, 0);
    expect(later).toBeLessThan(65);
    // The last word is with everybody, and on every relay.
    sim.run(8_000);
    const snaps = sim.sent.filter((s) => s.t === 'snap');
    expect(snaps.some((s) => s.fanout === 'one')).toBe(true);
    expect(snaps.at(-1)!.fanout).toBe('all');
    expect(new Set(all.map((p) => sim.node(p).room!.rev)).size).toBe(1);
  });

  it('to put somebody up and to take it back is one matter: the last word goes', () => {
    const { sim } = room(3, 6);
    const n = () => sim.node('p1').pending.length;
    const was = n();
    sim.act('p1', 'g:up', {});
    sim.act('p1', 'g:down', {});
    sim.act('p1', 'g:up', {});
    sim.act('p1', 'g:down', {});
    expect(n() - was).toBeLessThanOrEqual(2);
    sim.run(6_000);
    expect(sim.node('h').room!.game.done.at(-1)).toBe('p1:g:down');
  });

  it('a player who taps through a hundred choices sends a few; the last one holds, on a bad network too', () => {
    for (const loss of [0, 0.2]) {
      const { sim, all } = room(4, 3, loss);
      const from = sim.time;
      for (let i = 1; i <= 300; i++) {
        sim.act('p1', 'g:set', { n: i });
        sim.run(20);
      }
      sim.run(loss ? 60_000 : 6_000);
      for (const p of all) expect(sim.node(p).room!.game.now.p1, p).toBe(300);
      expect(sim.sent.filter((s) => s.from === 'p1' && s.t === 'intent' && s.at >= from).length).toBeLessThan(45);
    }
  });

  it('what has happened is never replaced, and keeps its order among the choices', () => {
    const { sim, all } = room(3, 4, 0.1);
    let n = 0;
    for (let k = 0; k < 30; k++) {
      sim.act('p1', 'g:set', { n: ++n });
      sim.act('p1', 'g:do', { n: ++n });
      sim.act('p1', 'g:set', { n: ++n });
    }
    sim.run(5 * MIN);
    for (const p of all) {
      expect(sim.node(p).room!.game.done).toHaveLength(30);
      expect(sim.node(p).room!.game.now.p1).toBe(90);
    }
  });

  it('a choice that may have been heard is not changed behind the room’s back when the host is lost', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { sim, all } = room(5, seed, 0.15);
      sim.act('p2', 'g:set', { n: 1 });
      sim.run(300);
      sim.setOnline('h', false);
      for (let i = 2; i <= 40; i++) {
        sim.act('p2', 'g:set', { n: i });
        sim.run(500);
      }
      sim.run(4 * MIN);
      sim.setOnline('h', true);
      sim.run(2 * MIN);
      for (const p of all) expect(sim.node(p).room!.game.now.p2, `seed ${seed} ${p}`).toBe(40);
    }
  });

  // Everybody at once, or one restless person: only the second has to be cheap.
  it.each(['everybody', 'one'])('phones put away and called back again and again (%s) leave one host and one story', (who) => {
    for (let seed = 1; seed <= 8; seed++) {
      const { sim, all } = room(4, seed, 0.05);
      const from = sim.time;
      for (let k = 0; k < 40; k++) {
        const p = who === 'one' ? 'h' : all[k % 4]!;
        sim.do(p, (node, now) => node.stepAside(now));
        sim.run(120);
        sim.do(p, (node, now) => node.resume(now));
        sim.act(p, 'g:do', { n: k });
        sim.run(200);
      }
      sim.run(4 * MIN);
      const hosts = all.filter((p) => sim.node(p).isHost);
      expect(hosts, `seed ${seed}`).toHaveLength(1);
      const stories = new Set(all.map((p) => JSON.stringify(sim.node(p).room!.game)));
      expect(stories.size, `seed ${seed}`).toBe(1);
      const done = sim.node('h').room!.game.done;
      expect(new Set(done).size, `seed ${seed}: twice`).toBe(done.length);
      expect(done, `seed ${seed}: lost`).toHaveLength(40);
      if (who === 'one') for (const p of all) expect(worst(sim, from, p), `seed ${seed} ${p}`).toBeLessThan(75);
    }
  });
});

describe('doors opened and shut in a hurry', () => {
  const cleanup: (() => unknown)[] = [];
  beforeAll(() => {
    (globalThis as { document?: unknown }).document ??= { visibilityState: 'visible' };
  });
  afterEach(async () => {
    for (const f of cleanup.splice(0).reverse()) await f();
  });
  const parse = (g: unknown) => g as Log;
  async function phones(n: number, iterations = 1000): Promise<{ stores: NetStore<Log>[]; url: string }> {
    const relay = await fakeRelay();
    cleanup.push(() => relay.close());
    const o: NetStoreOptions<Log> = { gameId: 'g', rules, parseGame: parse, maxMembers: 8, memory: true, session: { relays: [relay.url], iterations, tickMs: 40 }, search: { noRelay: 2000, giveUp: 6000 } };
    const stores = await Promise.all(Array.from({ length: n }, () => createNetStore<Log>(o)));
    for (const s of stores) cleanup.push(() => s.leave());
    return { stores, url: relay.url };
  }
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  it('«Скасувати» while the keys are being made: nobody comes into the room', async () => {
    const { stores } = await phones(2, 400_000);
    const [a, b] = stores as [NetStore<Log>, NetStore<Log>];
    await a.create('A7K3M', EMPTY);
    await until(() => a.status.value.open === 1, 5000, 'the relay');
    const joining = b.join('A7K3M');
    await sleep(5);
    await b.leave();
    await joining;
    await sleep(1500);
    expect(b.phase.value).toBe('idle');
    expect(b.room.value).toBeNull();
    expect(a.members.value).toHaveLength(1);
    // And the next try works as ever.
    await b.join('A7K3M');
    await until(() => b.phase.value === 'joined', 8000, 'the second try');
  });

  it('out and straight into another room: the new one is not shut by the old one', async () => {
    const { stores } = await phones(3);
    const [a, b, c] = stores as [NetStore<Log>, NetStore<Log>, NetStore<Log>];
    await a.create('A7K3M', EMPTY);
    await c.create('B7K3M', EMPTY);
    await b.join('A7K3M');
    await until(() => b.phase.value === 'joined', 8000, 'the first room');
    void b.leave();
    void b.leave();
    await b.join('B7K3M');
    await until(() => b.phase.value === 'joined' && c.members.value.length === 2, 8000, 'the second room');
    await sleep(2500);
    expect([b.phase.value, b.code.value]).toEqual(['joined', 'B7K3M']);
  });

  it('two taps on «Створити»: one room', async () => {
    const { stores } = await phones(2, 100_000);
    const [a, b] = stores as [NetStore<Log>, NetStore<Log>];
    await Promise.all([a.create('A7K3M', EMPTY), a.create('B7K3M', EMPTY)]);
    expect(a.code.value).toBe('B7K3M');
    await b.join('A7K3M');
    await until(() => b.phase.value === 'failed', 9000, 'no such room');
    expect(b.error.value).toBe('not-found');
  });

  it('thousands of actions in one go are all there, and the screen is told now and then', async () => {
    const { stores } = await phones(2);
    const [a, b] = stores as [NetStore<Log>, NetStore<Log>];
    await a.create('A7K3M', EMPTY);
    await b.join('A7K3M');
    await until(() => b.phase.value === 'joined', 8000, 'the guest');
    let shown = 0;
    const stop = a.room.subscribe(() => shown++);
    for (let i = 1; i <= 3000; i++) a.act('g:do', { n: i });
    await until(() => b.room.value!.game.done.at(-1)?.endsWith(':3000') ?? false, 8000, 'the last one');
    stop();
    expect(shown).toBeLessThan(100);
    // The guest's own, while the room is busy.
    for (let i = 1; i <= 400; i++) b.act('g:set', { n: i });
    await until(() => Object.values(a.room.value!.game.now).includes(400), 8000, 'the guest’s last choice');
  });
});
