/**
 * Coming back to a room (docs/concepts/07-online.md §18) in the deterministic simulator: the seat of a
 * player who is away goes on with another device of the same name, never the seat of one who is here;
 * goodbyes, a host that steps aside, and how fast a returning device is up to date.
 */
import { describe, expect, it } from 'vitest';
import { Sim, type SimOptions } from '../../src/core/net/sim';
import { actingAdmin, adminSeat, chainHead } from '../../src/core/net/admin';
import type { GameRules, Pid } from '../../src/core/net/types';
import { spyRules, EMPTY_ROOM, type SpyRoom } from '../../src/games/spy/online/logic';

interface G {
  log: string[];
  names: Record<number, string>;
  /** Who plays in the running game, by the place in the list. */
  table?: number[];
}
const rules: GameRules<G> = {
  apply: (g, i, ctx) => {
    if (i.kind === 'g:deal') return { ...g, table: ctx.members.map((p) => ctx.roster!.indexOf(p)) };
    if (i.kind === 'g:name') return { ...g, names: { ...g.names, [ctx.roster!.indexOf(i.pid)]: String(i.data) } };
    return { ...g, log: [...g.log, `${ctx.roster!.indexOf(i.pid)}${i.kind === 'g:admin' ? (ctx.admin ? ':A' : ':x') : ''}`] };
  },
  nameOf: (g, pid, roster) => g.names[roster.indexOf(pid)] ?? `Гравець ${roster.indexOf(pid) + 1}`,
  plays: (g, pid, roster) => !!g.table?.includes(roster.indexOf(pid)),
};

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const SEEDS = Number(env.NET_SEEDS ?? 60);
const S = 1000;
const MIN = 60 * S;
const T = { timeout: 10_000 + SEEDS * 3_000 };
const NAMES = ['Гостя', 'Олег', 'Марія', 'Іван', 'Ярина'];

/** `h` and p01…, everyone named; closed as in a running game unless `open`. */
function room(n: number, opts: Partial<SimOptions> = {}, open = false) {
  const sim = new Sim<G>(rules, opts);
  sim.create('h', { log: [], names: {} });
  const players: Pid[] = [];
  for (let i = 1; i < n; i++) {
    const p = `p${String(i).padStart(2, '0')}`;
    players.push(p);
    sim.join(p);
    sim.run(6 * S);
  }
  const all = ['h', ...players];
  sim.run(10 * S);
  all.forEach((p, i) => sim.act(p, 'g:name', NAMES[i]));
  if (!open) sim.act('h', 'room:lock', null);
  sim.run(10 * S);
  return { sim, players, all };
}
const notices = (sim: Sim<G>, p: Pid) => sim.node(p).takeNotices().map((n) => n.kind);

describe('coming back with another device', () => {
  it('takes the seat of the player of that name once they are away, at the same place', T, () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const { sim, all } = room(4, { seed, loss: 0.1, latency: [50, 800] });
      sim.act('p01', 'g:x', null);
      sim.run(5 * S);
      sim.setOnline('p01', false);
      sim.run(5 * S);
      all.forEach((p) => p !== 'p01' && notices(sim, p));
      sim.join('q', 0, 'олег ');
      sim.run(50 * S);
      const r = sim.node('h').room!;
      expect(r.members, `seed ${seed}`).toEqual(['h', 'q', 'p02', 'p03']);
      expect(r.asks ?? []).toEqual([]);
      expect(sim.node('q').joined).toBe(true);
      expect(rules.nameOf!(r.game, 'q', r.members, r.members)).toBe('Олег');
      // Everyone is told that the seat went on with another device.
      for (const p of ['h', 'p02', 'p03']) expect(notices(sim, p), `seed ${seed} ${p}`).toContain('returned');
      // What the new device does counts for the seat, from the first action on.
      sim.act('q', 'g:x', null);
      sim.run(15 * S);
      expect(sim.node('p03').room!.game.log).toEqual(['1', '1']);
      // The old device wakes up: it learns that its seat is elsewhere, and does not come in by itself.
      sim.setOnline('p01', true);
      sim.run(80 * S);
      expect(notices(sim, 'p01'), `seed ${seed}`).toContain('moved');
      expect(sim.node('h').room!.members).toEqual(['h', 'q', 'p02', 'p03']);
    }
  });

  it('never takes the seat of somebody who is here', T, () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const { sim } = room(4, { seed, loss: 0.2, latency: [50, 1500] });
      sim.join('q', 0, 'Олег');
      for (let k = 0; k < 30; k++) {
        sim.run(5 * S);
        expect(sim.node('h').room!.members, `seed ${seed}`).toEqual(['h', 'p01', 'p02', 'p03']);
      }
      // The admin is asked, as about any newcomer; and once the player is gone, the seat is given after all.
      expect(sim.node('h').room!.asks).toEqual([{ pid: 'q', name: 'Олег' }]);
      sim.setOnline('p01', false);
      sim.run(80 * S);
      expect(sim.node('h').room!.members).toEqual(['h', 'q', 'p02', 'p03']);
      expect(sim.node('h').room!.asks).toEqual([]);
    }
  });

  it('two people of one name in an open lobby: the second is in at once', () => {
    const { sim } = room(3, { seed: 5 }, true);
    sim.join('q', 0, 'Олег');
    sim.run(6 * S);
    expect(sim.node('h').room!.members).toEqual(['h', 'p01', 'p02', 'q']);
  });

  it('waits for the player\'s own seat, not for the one that an earlier try has left behind', T, () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const { sim } = room(3, { seed, loss: 0.1, latency: [50, 800] }, true);
      // The first try, while the old phone still counted as here: a newcomer without a card, who has gone again.
      sim.join('q', 0, 'Олег');
      sim.run(12 * S);
      sim.act('q', 'g:name', 'Олег 2');
      sim.run(12 * S);
      expect(sim.node('h').room!.members, `seed ${seed}`).toEqual(['h', 'p01', 'p02', 'q']);
      sim.setOnline('q', false);
      sim.run(70 * S);
      sim.setOnline('p01', false);
      sim.run(3 * S);
      sim.join('r', 0, 'Олег');
      sim.run(60 * S);
      expect(sim.node('h').room!.members, `seed ${seed}`).toEqual(['h', 'r', 'p02', 'q']);
    }
  });

  it('asks anew for everybody who comes: an answer from before the phone died says nothing', T, () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const { sim } = room(3, { seed, loss: 0.1, latency: [50, 800] }, true);
      // Somebody of the same name: the player is asked for, answers, and the newcomer gets a place of their own.
      sim.join('q', 0, 'Олег');
      sim.run(12 * S);
      expect(sim.node('h').room!.members, `seed ${seed}`).toEqual(['h', 'p01', 'p02', 'q']);
      // The battery is empty: no goodbye. The player takes another phone at once.
      sim.setOnline('p01', false);
      sim.run(2 * S);
      sim.join('r', 0, 'Олег');
      sim.run(60 * S);
      expect(sim.node('h').room!.members, `seed ${seed}`).toEqual(['h', 'r', 'p02', 'q']);
    }
  });

  it('a guest who came while the old phone still answered gets the seat at the next try', T, () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const { sim } = room(4, { seed, loss: 0.1, latency: [50, 800] }, true);
      sim.act('h', 'g:deal', null);
      sim.run(5 * S);
      sim.act('p01', 'g:x', null);
      // The browser tab with the card is still open behind the app: the room hears it.
      sim.join('q', 0, 'Олег');
      sim.run(12 * S);
      sim.act('q', 'g:name', 'Олег 2');
      sim.run(5 * S);
      expect(sim.node('h').room!.members, `seed ${seed}`).toEqual(['h', 'p01', 'p02', 'p03', 'q']);
      // In once more, with the tab still there: nothing changes, however often.
      for (let k = 0; k < 3; k++) {
        sim.join('q', 0, 'Олег');
        sim.run(20 * S);
        expect(sim.node('h').room!.members, `seed ${seed}`).toEqual(['h', 'p01', 'p02', 'p03', 'q']);
      }
      sim.setOnline('p01', false);
      sim.run(S);
      ['h', 'p02', 'p03', 'q'].forEach((p) => notices(sim, p));
      sim.join('q', 0, 'Олег');
      sim.run(60 * S);
      const r = sim.node('p03').room!;
      expect(r.members, `seed ${seed}`).toEqual(['h', 'q', 'p02', 'p03', 'p01']);
      expect(rules.nameOf!(r.game, 'q', r.members, r.members)).toBe('Олег');
      for (const p of ['h', 'p02', 'p03']) expect(notices(sim, p), `seed ${seed} ${p}`).toContain('returned');
      sim.act('q', 'g:x', null);
      sim.run(15 * S);
      expect(sim.node('p03').room!.game.log).toEqual(['1', '1']);
      // The old phone wakes up and learns where its seat is.
      notices(sim, 'p01');
      sim.setOnline('p01', true);
      sim.run(80 * S);
      expect(notices(sim, 'p01'), `seed ${seed}`).toContain('moved');
      // By the same way back, once the other device is gone.
      sim.setOnline('q', false);
      sim.run(S);
      sim.join('p01', 0, 'Олег');
      sim.run(70 * S);
      expect(sim.node('h').room!.members, `seed ${seed}`).toEqual(['h', 'p01', 'p02', 'p03', 'q']);
      expect(sim.node('p01').joined).toBe(true);
    }
  });

  it('…also by «Повернутися», which does not ask for the name', T, () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const { sim } = room(3, { seed, latency: [50, 800] }, true);
      sim.act('h', 'g:deal', null);
      sim.run(5 * S);
      sim.join('q', 0, 'Олег');
      sim.run(12 * S);
      expect(sim.node('h').room!.members, `seed ${seed}`).toEqual(['h', 'p01', 'p02', 'q']);
      sim.setOnline('p01', false);
      sim.restart('q');
      sim.run(60 * S);
      expect(sim.node('h').room!.members, `seed ${seed}`).toEqual(['h', 'q', 'p02', 'p01']);
      // Whoever plays says no name: only a question, as always.
      const from = sim.sent.length;
      sim.restart('p02');
      sim.run(10 * S);
      expect(sim.sent.slice(from).some((m) => m.t === 'hello')).toBe(false);
    }
  });

  it('…also when the old tab was the host: the question waits for whoever hosts the room next', T, () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const { sim } = room(3, { seed, latency: [50, 800] }, true);
      sim.act('h', 'g:deal', null);
      sim.run(5 * S);
      sim.join('q', 0, 'Гостя');
      sim.run(12 * S);
      expect(sim.node('h').room!.members, `seed ${seed}`).toEqual(['h', 'p01', 'p02', 'q']);
      if (seed % 2) sim.do('h', (n) => [n.goodbye(false)!]);
      sim.setOnline('h', false);
      // In turns: the others are gone for a while, so the guest itself is the next host.
      if (seed % 3 === 0) for (const p of ['p01', 'p02']) sim.setOnline(p, false);
      sim.restart('q');
      sim.run(170 * S);
      for (const p of ['p01', 'p02']) sim.setOnline(p, true);
      sim.run(40 * S);
      expect(sim.node('q').room!.members, `seed ${seed}`).toEqual(['q', 'p01', 'p02', 'h']);
      expect(sim.node('p02').room!.members, `seed ${seed}`).toEqual(['q', 'p01', 'p02', 'h']);
    }
  });

  it('a player keeps the own seat, whatever name is typed at the door', () => {
    const { sim } = room(4, { seed: 21 }, true);
    sim.act('p03', 'g:name', 'Олег 2');
    sim.act('h', 'g:deal', null);
    sim.run(5 * S);
    sim.setOnline('p01', false);
    sim.run(90 * S);
    sim.join('p03', 0, 'Олег');
    sim.run(60 * S);
    expect(sim.node('h').room!.members).toEqual(['h', 'p01', 'p02', 'p03']);
  });

  it('the name everybody sees counts, also «Гравець 3» that nobody typed', () => {
    const { sim } = room(4, { seed: 6 });
    sim.act('p02', 'g:name', undefined);
    sim.run(5 * S);
    const r = sim.node('h').room!;
    sim.node('h').room = { ...r, game: { ...r.game, names: { 0: 'Гостя', 1: 'Олег' } } };
    sim.setOnline('p02', false);
    sim.join('q', 0, 'гравець 3');
    sim.run(50 * S);
    expect(sim.node('h').room!.members).toEqual(['h', 'p01', 'q', 'p03']);
  });

  it('the second Тарас of a room, who is «Тарас 2» there, comes back as Тарас; nobody comes as «Гравець»', () => {
    const { sim } = room(5, { seed: 14 });
    sim.act('p03', 'g:name', 'Олег 2');
    sim.act('p04', 'g:name', 'Олег Іванович');
    sim.run(5 * S);
    for (const p of ['p03', 'p04']) sim.setOnline(p, false);
    sim.run(90 * S);
    sim.join('q', 0, 'Олег');
    sim.run(10 * S);
    expect(sim.node('h').room!.members).toEqual(['h', 'p01', 'p02', 'q', 'p04']);
    sim.act('p02', 'g:name', 'Гравець 7');
    sim.run(5 * S);
    sim.setOnline('p02', false);
    sim.run(90 * S);
    sim.join('r', 0, 'Гравець');
    sim.run(10 * S);
    expect(sim.node('h').room!.members[2]).toBe('p02');
  });

  it('without a name, or with an unknown one, it is a newcomer', () => {
    const { sim } = room(3, { seed: 7 });
    sim.setOnline('p01', false);
    sim.run(90 * S);
    sim.join('q');
    sim.join('r', 0, 'Богдан');
    sim.run(10 * S);
    expect(sim.node('h').room!.members).toEqual(['h', 'p01', 'p02']);
    expect(sim.node('h').room!.asks!.map((a) => a.pid).sort()).toEqual(['q', 'r']);
  });

  it('the first device takes the seat back once the second is gone, and its actions count again', () => {
    const { sim } = room(3, { seed: 8 });
    for (let i = 0; i < 5; i++) sim.act('p01', 'g:x', null);
    sim.run(10 * S);
    sim.setOnline('p01', false);
    sim.run(70 * S);
    sim.join('q', 0, 'Олег');
    sim.run(10 * S);
    expect(sim.node('h').room!.members).toEqual(['h', 'q', 'p02']);
    sim.setOnline('q', false);
    sim.run(70 * S);
    // The app forgot the room («Твоє місце тепер на іншому пристрої») and joins afresh: name and code.
    sim.join('p01', 0, 'Олег');
    sim.run(10 * S);
    expect(sim.node('h').room!.members).toEqual(['h', 'p01', 'p02']);
    const before = sim.node('h').room!.game.log.length;
    sim.act('p01', 'g:x', null);
    sim.run(10 * S);
    expect(sim.node('p02').room!.game.log.length).toBe(before + 1);
    // Moved there and back: no circle is left behind.
    expect(sim.node('h').room!.moved).toEqual({ q: 'p01' });
  });

  it('the admin on another device of theirs acts as the admin, also after the host was lost', () => {
    const { sim } = room(4, { seed: 9 });
    // The creator (admin and host) is gone: somebody takes the room over, then the creator returns elsewhere.
    sim.setOnline('h', false);
    sim.run(2.5 * MIN);
    sim.join('q', 0, 'Гостя');
    sim.run(20 * S);
    const host = sim.hosts().find((p) => p !== 'h')!;
    const r = sim.node(host).room!;
    expect(r.members[0]).toBe('q');
    expect(chainHead(r.admin)).toBe('h');
    expect(adminSeat(r)).toBe('q');
    expect(actingAdmin(r, sim.node('p03').snapView, sim.node('p03').t)).toBe('q');
    sim.act('q', 'g:admin', null);
    sim.act('p03', 'g:admin', null);
    sim.run(15 * S);
    expect([...sim.node('q').room!.game.log].sort()).toEqual(['0:A', '3:x']);
  });

  it('while the host is silent, one member answers for it', () => {
    const { sim } = room(4, { seed: 10 });
    sim.setOnline('h', false);
    sim.run(30 * S);
    const answers = ['p01', 'p02', 'p03'].filter((p) => sim.node(p).answersForHost(sim.clock(p)));
    expect(answers).toHaveLength(1);
  });
});

describe('goodbye', () => {
  it('a closed page is away after 10 s; its seat can be taken at once then', () => {
    const { sim } = room(3, { seed: 11 });
    sim.do('p01', (n) => [n.goodbye(false)!]);
    sim.run(1 * S);
    sim.setOnline('p01', false);
    sim.join('q', 0, 'Олег');
    sim.run(16 * S);
    expect(sim.node('h').room!.members).toEqual(['h', 'q', 'p02']);
  });

  it('a reload keeps the seat', T, () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const { sim } = room(4, { seed, latency: [50, 600] });
      sim.do('p01', (n) => [n.goodbye(false)!]);
      sim.join('q', 0, 'Олег');
      sim.run(1.5 * S);
      sim.restart('p01');
      sim.run(60 * S);
      expect(sim.node('h').room!.members, `seed ${seed}`).toEqual(['h', 'p01', 'p02', 'p03']);
      expect(sim.node('p01').joined).toBe(true);
    }
  });

  it('after the host said goodbye the room has a new host within half a minute; a reloading host stays', T, () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      // Somebody who missed the goodbye (a lossy network) holds the others back for the usual while (§7.3).
      const loss = seed % 2 ? 0.1 : 0;
      const { sim } = room(5, { seed, loss, latency: [50, 800] });
      sim.do('h', (n) => [n.goodbye(false)!]);
      sim.run(300);
      sim.setOnline('h', false);
      sim.run((loss ? 140 : 30) * S);
      const hosts = sim.hosts().filter((p) => p !== 'h');
      expect(hosts, `seed ${seed}`).toHaveLength(1);
      // The other story: a reload.
      const b = room(5, { seed, latency: [50, 800] });
      b.sim.do('h', (n) => [n.goodbye(false)!]);
      b.sim.run(1 * S);
      b.sim.restart('h');
      b.sim.run(60 * S);
      expect(b.sim.hosts(), `reload ${seed}`).toHaveLength(1);
      for (const p of b.all) expect(b.sim.node(p).room!.members).toEqual(['h', 'p01', 'p02', 'p03', 'p04']);
    }
  });

  it('somebody who left with the button is seen to be gone at once', () => {
    const { sim } = room(3, { seed: 12 });
    sim.do('p01', (n) => [n.goodbye(true)!]);
    sim.setOnline('p01', false);
    sim.run(3 * S);
    expect(sim.node('p02').view!.ages.p01).toBeGreaterThan(80 * S);
  });
});

describe('quick returns', () => {
  it('a hidden host hands the room on; nobody waits for it, and it comes back as a player', T, () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const { sim, all } = room(5, { seed, latency: [50, 600] });
      sim.do('h', (n, now) => n.stepAside(now));
      sim.run(100);
      sim.suspend('h');
      sim.run(5 * S);
      expect(sim.hosts().filter((p) => p !== 'h'), `seed ${seed}`).toHaveLength(1);
      sim.act('p02', 'g:x', null);
      sim.run(10 * S);
      sim.resume('h');
      sim.run(20 * S);
      expect(sim.hosts(), `seed ${seed}`).toHaveLength(1);
      expect(sim.node('h').isHost).toBe(false);
      for (const p of all) expect(sim.node(p).room!.game.log, `${seed} ${p}`).toEqual(['2']);
    }
  });

  it('nobody awake: the host keeps the room', () => {
    const { sim } = room(3, { seed: 13 });
    sim.setOnline('p01', false);
    sim.setOnline('p02', false);
    sim.run(40 * S);
    expect(sim.node('h').stepAside(sim.clock('h'))).toEqual([]);
  });

  it('a phone that slept knows the state one round trip after it wakes, and may act', T, () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const { sim } = room(4, { seed, latency: [50, 400] });
      sim.suspend('p01');
      sim.run(30 * S);
      sim.act('p02', 'g:x', null);
      sim.run(5 * S);
      sim.resume('p01');
      sim.run(1.2 * S);
      expect(sim.node('p01').room!.game.log, `seed ${seed}`).toEqual(['2']);
      sim.act('p01', 'g:x', null);
      sim.run(1.5 * S);
      expect(sim.node('h').room!.game.log, `seed ${seed}`).toEqual(['2', '1']);
    }
  });
});

describe('everything at once', () => {
  it('devices come, go, reload, hide and swap seats: one host, one state, nobody twice', T, () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const { sim, all } = room(5, { seed, loss: 0.1, dup: 0.1, latency: [50, 900] });
      let r = seed * 7919;
      const rnd = (n: number) => (r = (r * 48271) % 2147483647) % n;
      const live = new Set(all);
      let fresh = 0;
      for (let k = 0; k < 14; k++) {
        const p = [...live][rnd(live.size)]!;
        const x = rnd(6);
        if (x === 0) sim.do(p, (n) => (n.goodbye(false) ? [n.goodbye(false)!] : [])), sim.run(500), sim.restart(p);
        else if (x === 1) sim.do(p, (n, now) => n.stepAside(now));
        else if (x === 2 && live.size > 3) {
          // The phone dies; its player comes with another one.
          expect(sim.node(p).room, `seed ${seed} ${p}`).toBeTruthy();
          const at = sim.node(p).room!.members.indexOf(p);
          sim.do(p, (n) => (n.goodbye(false) ? [n.goodbye(false)!] : []));
          sim.run(200);
          sim.setOnline(p, false);
          live.delete(p);
          const q = `q${fresh++}`;
          if (at >= 0) {
            sim.join(q, 0, NAMES[at]);
            // Up to a whole takeover first, when the host was the one that vanished without a word.
            for (let w = 0; w < 24 && !sim.node(q).joined; w++) sim.run(10 * S);
            live.add(q);
          }
        } else if (x === 3) sim.suspend(p), sim.run((5 + rnd(20)) * S), sim.resume(p);
        else sim.act(p, 'g:x', null);
        sim.run((1 + rnd(12)) * S);
      }
      sim.run(4 * MIN);
      const pids = [...live];
      const ref = sim.node(pids[0]!).room!;
      expect(ref.members, `seed ${seed}`).toHaveLength(5);
      expect(new Set(ref.members).size).toBe(5);
      for (const p of pids) {
        const n = sim.node(p).room!;
        expect([p, n.epoch, n.rev, n.host], `seed ${seed}`).toEqual([p, ref.epoch, ref.rev, ref.host]);
        expect(ref.members, `seed ${seed}`).toContain(p);
      }
      expect(sim.hosts().filter((p) => live.has(p))).toEqual([ref.host]);
    }
  });
});

describe('«Шпигун» keeps keys, so a moved seat is rewritten', () => {
  it('names, seats, looks, ballots and the guess follow the player', () => {
    const r: SpyRoom = {
      ...EMPTY_ROOM,
      names: { a: 'Ада', b: 'Богдан', x: 'Богдан 2' },
      seats: ['a', 'b', 'c'],
      ready: ['b'],
      vote: { open: true, ballots: { b: 'a', a: 'b' } },
      guess: { by: 'b', text: 'Море', ok: false },
    } as SpyRoom;
    const m = spyRules.moveSeat!(r, 'b', 'x');
    expect(m.names).toEqual({ a: 'Ада', x: 'Богдан' });
    expect(m.seats).toEqual(['a', 'x', 'c']);
    expect(m.ready).toEqual(['x']);
    expect(m.vote!.ballots).toEqual({ x: 'a', a: 'x' });
    expect(m.guess!.by).toBe('x');
  });
});
