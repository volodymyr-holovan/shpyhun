/** The shelf (src/core/net/shelf.ts, docs/concepts/16-broken-telephone.md §6.1): files beside the state of a room. */
import { describe, expect, it } from 'vitest';
import { encodeMsg, isFile, MAX_BODY_BYTES, MAX_FILE_CHARS, parseMsg } from '../../src/core/net/protocol';
import { fingerprint, isFingerprint, Shelf } from '../../src/core/net/shelf';
import { Sim, type SimOptions } from '../../src/core/net/sim';
import { parseFiles } from '../../src/core/net/store';
import { NET_TIMING } from '../../src/core/net/timing';
import type { GameRules, Pid } from '../../src/core/net/types';

const P = (i: number): Pid => (i + 1).toString(16).padStart(2, '0').repeat(32);

/** A wall where everybody pins pictures; the newest one is looked at. */
interface Wall {
  pins: string[];
}
const rules: GameRules<Wall> = {
  apply: (g, i, c) => (i.kind === 'pin' && c.file ? { pins: [...g.pins, c.file].slice(-6) } : i.kind === 'clear' ? { pins: [] } : g),
  files: { accept: (x) => x.startsWith('pic:'), named: (g) => g.pins, due: (g) => g.pins.slice(-1) },
};
const pic = (n: number, size = 3000) => `pic:${n}:`.padEnd(size, String(n % 10));

function wall(n: number, o: Partial<SimOptions> = {}) {
  const sim = new Sim<Wall>(rules, { seed: 3, ...o });
  const pids = Array.from({ length: n }, (_, i) => P(i));
  sim.create(P(0), { pins: [] });
  pids.slice(1).forEach((p) => sim.join(p));
  const until = (cond: () => boolean, what: string, ms = 60_000) => {
    const from = sim.time;
    while (!cond()) {
      if (sim.time - from > ms) throw new Error(`timed out: ${what}`);
      sim.run(100);
    }
    return sim.time - from;
  };
  until(() => pids.every((p) => sim.node(p).joined && sim.node(p).room!.members.length === n), 'join');
  const has = (p: Pid, text: string) => sim.node(p).files().get(fingerprint(text)) === text;
  const names = (p: Pid, text: string) => sim.node(p).room!.game.pins.includes(fingerprint(text));
  return { sim, pids, until, has, names };
}

describe('a fingerprint', () => {
  it('is short, always the same, and of one text only', () => {
    const a = fingerprint(pic(1));
    expect(isFingerprint(a)).toBe(true);
    expect(fingerprint(pic(1))).toBe(a);
    expect(new Set(Array.from({ length: 500 }, (_, i) => fingerprint(pic(i)))).size).toBe(500);
    for (const bad of [null, '', a + 'A', a.slice(1), `${a.slice(1)}=`]) expect(isFingerprint(bad)).toBe(false);
  });
});

describe('in a room', () => {
  it('a picture is on every phone together with the state that names it', () => {
    const { sim, pids, until, has, names } = wall(5);
    sim.act(P(3), 'pin', {}, pic(1));
    // Its own phone need not wait for the room.
    expect(has(P(3), pic(1))).toBe(true);
    for (const p of pids) {
      until(() => names(p, pic(1)), 'the state');
      sim.run(400);
      expect(has(p, pic(1))).toBe(true);
    }
    // It went out once, and nobody had to ask.
    expect(sim.sent.filter((m) => m.t === 'files')).toHaveLength(1);
    expect(sim.sent.some((m) => m.t === 'want')).toBe(false);
  });

  it('several at once share messages, and none is too long', () => {
    const { sim, pids, until } = wall(12, { record: true });
    pids.forEach((p, i) => sim.act(p, 'pin', {}, pic(i, 5900)));
    // Which six of the twelve stay is a matter of whose came last.
    sim.run(5000);
    until(() => pids.every((p) => sim.node(p).room!.game.pins.length === 6 && sim.node(p).room!.game.pins.every((fp) => sim.node(p).files().has(fp))), 'the ones that are named');
    const files = sim.sent.filter((m) => m.t === 'files');
    expect(files.length).toBeLessThanOrEqual(12);
    for (const m of files) expect(encodeMsg(m.msg as never)!.length).toBeLessThan(MAX_BODY_BYTES);
  });

  it('a phone that missed it asks the host, and one that was away gets everything', () => {
    const { sim, until, has } = wall(4);
    sim.setOnline(P(2), false);
    for (let i = 0; i < 5; i++) {
      sim.act(P(1), 'pin', {}, pic(i));
      sim.run(3000);
    }
    sim.setOnline(P(2), true);
    until(() => [0, 1, 2, 3, 4].every((i) => has(P(2), pic(i))), 'the missing ones');
    expect(sim.sent.filter((m) => m.t === 'want').length).toBeLessThan(6);
  });

  it('a refused text never gets on the shelf, and the state never hears of it', () => {
    const { sim, pids } = wall(3);
    sim.act(P(1), 'pin', {}, 'evil');
    sim.act(P(1), 'pin', {});
    sim.run(5000);
    for (const p of pids) expect([sim.node(p).room!.game.pins, sim.node(p).files().size]).toEqual([[], 0]);
  });

  it('what the state no longer names is forgotten', () => {
    const { sim, pids } = wall(3);
    for (let i = 0; i < 9; i++) {
      sim.act(P(i % 3), 'pin', {}, pic(i));
      sim.run(2000);
    }
    sim.run(NET_TIMING.fileLoose);
    for (const p of pids) expect(sim.node(p).files().size).toBe(6);
    sim.act(P(0), 'clear', {});
    sim.run(NET_TIMING.fileLoose + 5000);
    for (const p of pids) expect(sim.node(p).files().size).toBe(0);
  });

  it('outlives its host: the picture that only its author had is asked for', () => {
    const { sim, until, has } = wall(4);
    // The host takes the picture, the state goes round, the picture itself gets lost, and the host dies.
    const real = sim.publish.bind(sim);
    sim.publish = (from, outs) => real(from, from === P(0) ? outs.filter((o) => o.msg.t !== 'files') : outs);
    sim.act(P(3), 'pin', {}, pic(7));
    until(() => sim.node(P(1)).room!.game.pins.length === 1, 'the state');
    sim.setOnline(P(0), false);
    sim.publish = real;
    until(() => has(P(1), pic(7)) && has(P(2), pic(7)), 'the picture', 30_000);
    until(() => sim.node(P(1)).room!.host !== P(0), 'the takeover', 400_000);
    expect(has(P(1), pic(7)) && has(P(2), pic(7))).toBe(true);
  });

  it('a phone that restarts has its shelf, and says nothing of it again', () => {
    const { sim, until, has } = wall(3);
    sim.act(P(1), 'pin', {}, pic(1));
    until(() => has(P(0), pic(1)) && has(P(2), pic(1)), 'the picture');
    sim.run(1000);
    const before = sim.sent.filter((m) => m.t === 'files').length;
    sim.restart(P(0));
    sim.restart(P(2));
    expect(has(P(0), pic(1)) && has(P(2), pic(1))).toBe(true);
    sim.run(30_000);
    expect(sim.sent.filter((m) => m.t === 'files').length).toBe(before);
  });

  it('gets through a bad network, whoever pins and whoever falls asleep', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { sim, pids, until, has } = wall(6, { seed, loss: 0.3, dup: 0.2, relays: 2 });
      const live = () => sim.node(P(0)).room!.game.pins;
      for (let i = 0; i < 12; i++) {
        sim.act(P(i % 6), 'pin', {}, pic(seed * 100 + i));
        if (i % 4 === 1) sim.suspend(P(2));
        sim.run(1500);
        if (i % 4 === 2) sim.resume(P(2));
      }
      sim.resume(P(2));
      until(() => pids.every((p) => sim.node(p).room!.rev === sim.node(P(0)).room!.rev && live().length === 6), `state ${seed}`, 90_000);
      until(() => pids.every((p) => live().every((fp) => sim.node(p).files().has(fp))), `files ${seed}`, 90_000);
      expect(has(P(5), pic(seed * 100 + 11))).toBe(true);
    }
  });

  it('is not flooded: a table of twelve writes less than a relay takes from one address', () => {
    const { sim, pids } = wall(12);
    const from = sim.sent.length;
    // Everybody hands something in once a minute, at any moment of it.
    for (let minute = 0; minute < 5; minute++) for (const [i, p] of pids.entries()) {
      sim.act(p, 'pin', {}, pic(minute * 100 + i));
      sim.run(5000);
    }
    expect((sim.sent.length - from) / 5).toBeLessThan(80);
  });
});

describe('what is let in', () => {
  it('messages of the shelf are checked for shape and size', () => {
    const m = (x: object) => parseMsg({ p: 1, from: P(0), ...x });
    expect(m({ t: 'files', f: [pic(1)] })).toEqual({ t: 'files', from: P(0), f: [pic(1)] });
    expect(m({ t: 'want', w: ['x'], any: true })).not.toBeNull();
    for (const bad of [{ t: 'files' }, { t: 'files', f: ['x'.repeat(MAX_FILE_CHARS + 1)] }, { t: 'files', f: ['кіт'] }, { t: 'files', f: new Array(65).fill('a') }, { t: 'want', w: [3] }, { t: 'want', w: 'x' }, { t: 'want', w: ['x'], any: 1 }]) expect(m(bad)).toBeNull();
    const intent = (file: unknown) => m({ t: 'intent', intent: { pid: P(0), seq: 1, kind: 'pin', data: {}, file } });
    expect(intent('pic:1')).not.toBeNull();
    for (const bad of [3, '', 'a b', 'x'.repeat(MAX_FILE_CHARS + 1)]) expect(intent(bad)).toBeNull();
    expect(isFile('a\nb')).toBe(false);
  });
  it('a stored shelf too', () => {
    const f = [pic(1)];
    expect(parseFiles({ code: 'a7k3m', f })).toEqual({ code: 'A7K3M', f });
    for (const bad of [null, { f }, { code: 'A7K3M' }, { code: 'A7K3M', f: ['é'] }, { code: 'A7K3M', f: new Array(201).fill('a') }]) expect(parseFiles(bad)).toBeNull();
  });
  it('files that nobody names do not pile up', () => {
    const s = new Shelf(NET_TIMING, () => true);
    for (let i = 0; i < 300; i++) s.receive([pic(i, 50)], i);
    s.tidy(new Set(), 300);
    expect(s.list().size).toBeLessThanOrEqual(40);
  });
});
