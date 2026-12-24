/**
 * Core changes for online Mafia, stage M0 (docs/concepts/10-mafia-online.md §15): late-join
 * approval in a closed room, the game context's `online`/`random`/`roster`, the loud encode failure
 * (a notice, never a silent drop, and the snapshot is retried), and the offline bundle: nothing on
 * the offline path imports the online code.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocketServer, type WebSocket as WsSocket } from 'ws';
import type { AddressInfo } from 'node:net';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { Sim } from '../../src/core/net/sim';
import { OnlineSession } from '../../src/core/net/session';
import { newDeviceSecret } from '../../src/core/net/identity';
import type { GameCtx, GameRules } from '../../src/core/net/types';
import type { Timing } from '../../src/core/net/timing';

interface G {
  log: string[];
  ctx?: { online: number; roster: number; random: boolean };
}
let lastCtx: GameCtx | null = null;
const rules: GameRules<G> = {
  apply: (g, i, c) => {
    lastCtx = c;
    return { log: [...g.log, `${i.pid}:${i.kind}`] };
  },
};

describe('late-join approval', () => {
  const setup = () => {
    const sim = new Sim<G>(rules, { seed: 7 });
    sim.create('h', { log: [] });
    sim.join('p1');
    sim.run(10_000);
    sim.act('h', 'room:lock', null);
    sim.run(5_000);
    sim.join('late', 0);
    sim.run(10_000);
    return sim;
  };

  it('a new device at a closed room waits for the admin; «Пустити» admits it', () => {
    const sim = setup();
    const host = sim.node('h');
    expect(host.room!.members).not.toContain('late');
    expect(host.room!.asks?.map((a) => a.pid)).toEqual(['late']);
    expect(host.isAsking('late')).toBe(true);
    // Only the admin decides.
    sim.act('p1', 'room:admit', { pid: 'late' });
    sim.run(5_000);
    expect(host.room!.members).not.toContain('late');
    sim.act('h', 'room:admit', { pid: 'late' });
    sim.run(10_000);
    expect(host.room!.members).toContain('late');
    expect(host.room!.asks).toEqual([]);
    expect(sim.node('late').joined).toBe(true);
  });

  it('«Ні» turns it away for the room\'s life; reopening the room admits whoever waits', () => {
    const sim = setup();
    sim.act('h', 'room:deny', { pid: 'late' });
    sim.run(10_000);
    expect(sim.node('h').room!.kicked).toContain('late');
    expect(sim.node('late').joined).toBe(false);
    sim.join('later');
    sim.run(10_000);
    sim.act('h', 'room:open', null);
    sim.run(10_000);
    expect(sim.node('later').joined).toBe(true);
  });

  it('the game context carries the roster, who is online and seeded randomness', () => {
    const sim = setup();
    sim.act('p1', 'g:x', null);
    sim.run(5_000);
    expect(lastCtx!.roster).toEqual(sim.node('h').room!.members);
    expect(lastCtx!.online).toEqual(expect.arrayContaining(['h', 'p1']));
    const r = lastCtx!.random!();
    expect(Number.isInteger(r) && r >= 0 && r < 2 ** 32).toBe(true);
  });
});

/* ───────── The loud encode failure, over a local fake relay ───────── */

async function fakeRelay(): Promise<{ url: string; close(): Promise<void> }> {
  const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise<void>((r) => wss.once('listening', () => r()));
  const subs = new Map<WsSocket, Map<string, { '#x': string[] }>>();
  wss.on('connection', (ws) => {
    subs.set(ws, new Map());
    ws.on('close', () => subs.delete(ws));
    ws.on('message', (data) => {
      const m = JSON.parse(String(data)) as unknown[];
      if (m[0] === 'REQ') subs.get(ws)!.set(m[1] as string, m[2] as { '#x': string[] });
      else if (m[0] === 'EVENT') {
        const e = m[1] as { id: string; tags: string[][] };
        ws.send(JSON.stringify(['OK', e.id, true, '']));
        for (const [c, s] of subs) for (const [id, f] of s) if (f['#x'].includes(e.tags[0]![1]!)) c.send(JSON.stringify(['EVENT', id, e]));
      }
    });
  });
  return {
    url: `ws://127.0.0.1:${(wss.address() as AddressInfo).port}`,
    close: () =>
      new Promise((r) => {
        for (const c of wss.clients) c.terminate();
        wss.close(() => r());
      }),
  };
}

async function until(cond: () => boolean, ms: number, what: string): Promise<void> {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 25));
  }
}

const timing: Partial<Timing> = { hostHb: 300, snapEvery: 1500, phb: 400, listen: 150, resend: [300, 500, 800], needMinGap: 150, needRetry: 300, helloEvery: 300, gap: 1500 };

interface Big {
  pad: string;
}
const bigRules: GameRules<Big> = { apply: (g, i) => (i.kind === 'big' ? { pad: 'x'.repeat(30_000) } : i.kind === 'small' ? { pad: 'ok' } : g) };

const cleanup: (() => unknown)[] = [];
afterEach(async () => {
  for (const f of cleanup.splice(0).reverse()) await f();
});

describe('loud encode failure', () => {
  it('a snapshot over MAX_BODY_BYTES raises a notice with its type and size, and is retried, never lost', async () => {
    const relay = await fakeRelay();
    cleanup.push(() => relay.close());
    const tooBig: { t: string; size: number }[] = [];
    const start = (create: boolean) =>
      OnlineSession.start<Big>({
        code: '111222333444',
        deviceSecret: newDeviceSecret(),
        rules: bigRules,
        relays: [relay.url],
        create: create ? { game: { pad: '' } } : undefined,
        iterations: 1000,
        tickMs: 40,
        timing,
        onTooBig: (x) => tooBig.push(x),
      });
    const host = await start(true);
    cleanup.push(() => host.stop());
    const p = await start(false);
    cleanup.push(() => p.stop());
    await until(() => p.node.joined, 10_000, 'join');
    host.act('big');
    await until(() => tooBig.length > 0, 5_000, 'the notice');
    expect(tooBig[0]!.t).toBe('snap');
    expect(tooBig[0]!.size).toBeGreaterThan(21_000);
    expect(p.node.room!.game.pad).toBe('');
    // The state shrinks: the next snapshot goes out (the change was kept, not dropped).
    host.act('small');
    await until(() => p.node.room!.game.pad === 'ok', 10_000, 'the retried snapshot');
  }, 30_000);
});

/* ───────── The offline path never imports the online code ───────── */

describe('offline bundle', () => {
  const SRC = resolve(__dirname, '../../src');
  const resolveImport = (from: string, spec: string): string | null => {
    if (!spec.startsWith('.')) return null;
    const base = resolve(dirname(from), spec);
    for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) if (existsSync(c) && /\.(ts|tsx)$/.test(c)) return c;
    return null;
  };
  /** Every module reachable from the entry by static imports (dynamic `import()` is a separate chunk). */
  const graph = (entry: string): Set<string> => {
    const seen = new Set<string>();
    const todo = [entry];
    while (todo.length) {
      const f = todo.pop()!;
      if (seen.has(f)) continue;
      seen.add(f);
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/^\s*(?:import|export)\s+(?:type\s+)?(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/gm)) {
        if (/^\s*(import|export)\s+type\s/.test(m[0])) continue;
        const r = resolveImport(f, m[1]!);
        if (r) todo.push(r);
      }
    }
    return seen;
  };

  // What a cold start loads, and what each game's own chunk (core/ui/lazy-game.tsx) adds to it.
  it.each(['main.tsx', 'games/spy/screens/index.tsx', 'games/mafia/screens/index.tsx', 'games/bunker/screens/index.tsx', 'games/tlumach/screens/index.tsx', 'games/artist/screens/index.tsx'])('src/%s reaches neither src/core/net, the shared online screens nor any game\'s online folder', (entry) => {
    const files = [...graph(join(SRC, entry))].map((f) => f.slice(SRC.length + 1).replace(/\\/g, '/'));
    expect(files.length).toBeGreaterThan(30);
    if (entry !== 'main.tsx' && !/tlumach|artist/.test(entry)) expect(files).toContain(entry.replace('index', 'OnlineLazy'));
    const online = files.filter((f) => f.startsWith('core/net/') || f.startsWith('core/screens/online/') || /^games\/[^/]+\/online\//.test(f));
    expect(online).toEqual([]);
  });
});
