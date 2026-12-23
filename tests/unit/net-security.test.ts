/**
 * Regression tests for the security review of the transport: forged welcomes (C1), hostile relays
 * (I2), hello floods (I3), old or future timestamps (M1).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocketServer, WebSocket as WsClient, type WebSocket as WsSocket } from 'ws';
import type { AddressInfo } from 'node:net';
import { OnlineSession } from '../../src/core/net/session';
import { newDeviceSecret, roomIdentity } from '../../src/core/net/identity';
import { dayKeys, randomBytes, roomIdOf, seal, toB64, utcDay, utf8, wrapKey } from '../../src/core/net/crypto';
import { KIND, signEvent, verifyEvent } from '../../src/core/net/event';
import { encodeMsg } from '../../src/core/net/protocol';
import { RelayPool } from '../../src/core/net/transport';
import { RelayConn } from '../../src/core/net/nostr';
import { Sim } from '../../src/core/net/sim';
import type { GameRules } from '../../src/core/net/types';

interface G {
  log: string[];
}
const rules: GameRules<G> = { apply: (g, i) => ({ log: [...g.log, i.kind] }) };

interface Relay {
  url: string;
  wss: WebSocketServer;
  close(): Promise<void>;
}

async function fakeRelay(onReq?: (ws: WsSocket, id: string) => void): Promise<Relay> {
  const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise<void>((r) => wss.once('listening', () => r()));
  const subs = new Map<WsSocket, Map<string, { '#x': string[] }>>();
  wss.on('connection', (ws) => {
    subs.set(ws, new Map());
    ws.on('close', () => subs.delete(ws));
    ws.on('message', (data) => {
      const m = JSON.parse(String(data)) as unknown[];
      if (m[0] === 'REQ') {
        subs.get(ws)!.set(m[1] as string, m[2] as { '#x': string[] });
        onReq?.(ws, m[1] as string);
      } else if (m[0] === 'EVENT') {
        const e = m[1] as { id: string; tags: string[][] };
        ws.send(JSON.stringify(['OK', e.id, true, '']));
        for (const [c, s] of subs) for (const [id, f] of s) if (f['#x'].includes(e.tags[0]![1]!)) c.send(JSON.stringify(['EVENT', id, e]));
      }
    });
  });
  return {
    url: `ws://127.0.0.1:${(wss.address() as AddressInfo).port}`,
    wss,
    close: () =>
      new Promise((r) => {
        for (const c of wss.clients) c.terminate();
        wss.close(() => r());
      }),
  };
}

async function until(cond: () => boolean, ms = 10_000, what = 'condition'): Promise<void> {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 25));
  }
}

const cleanup: (() => unknown)[] = [];
afterEach(async () => {
  for (const f of cleanup.splice(0).reverse()) await f();
});

async function session(code: string, url: string, create: boolean, secret = newDeviceSecret()): Promise<OnlineSession<G>> {
  const s = await OnlineSession.start<G>({ code, deviceSecret: secret, rules, relays: [url], create: create ? { game: { log: [] } } : undefined, iterations: 1000, tickMs: 50 });
  cleanup.push(() => s.stop());
  return s;
}

/** Someone who knows the code (and maybe was a member) sends a welcome with their own key. */
async function forgeWelcome(url: string, code: string, attackerSecret: Uint8Array, targets: string[], kg: number): Promise<void> {
  const roomId = roomIdOf(code);
  const day = await dayKeys(code, utcDay(Date.now()), 1000);
  const att = roomIdentity(attackerSecret, roomId);
  const ws = new WsClient(url);
  await new Promise((r) => ws.once('open', r));
  for (const to of targets) {
    const wk = wrapKey(att.secret, to, roomId, att.pid, to);
    const key = toB64(await seal(wk, randomBytes(32), utf8(`${roomId}|${to}|${kg}`)));
    const body = encodeMsg({ t: 'welcome', from: att.pid, to, kg, key })!;
    const ev = signEvent(att, day.topicJoin, toB64(await seal(day.kJoin, body, utf8(day.topicJoin + att.pid))), Math.floor(Date.now() / 1000));
    ws.send(JSON.stringify(['EVENT', ev]));
  }
  await new Promise((r) => setTimeout(r, 500));
  ws.close();
}

const kgOf = (s: OnlineSession<G>) => (s as unknown as { keys: { kg: number } | null }).keys?.kg ?? null;

describe('forged welcomes (C1)', () => {
  it('an outsider with the code cannot move the host or the members to its key', async () => {
    const r = await fakeRelay();
    cleanup.push(() => r.close());
    const code = '482109375512';
    const host = await session(code, r.url, true);
    const b = await session(code, r.url, false);
    await until(() => b.node.joined, 10_000, 'join');
    await forgeWelcome(r.url, code, newDeviceSecret(), [host.pid, b.pid], 7);
    expect(kgOf(host)).toBe(0);
    expect(kgOf(b)).toBe(0);
    b.act('g:after', null);
    await until(() => host.node.room!.game.log.includes('g:after'), 5_000, 'room still works');
  }, 20_000);

  it('a member that is not the host, and a kicked player, cannot either', async () => {
    const r = await fakeRelay();
    cleanup.push(() => r.close());
    const code = '111122223333';
    const host = await session(code, r.url, true);
    const bSecret = newDeviceSecret();
    const b = await session(code, r.url, false, bSecret);
    const cSecret = newDeviceSecret();
    const c = await session(code, r.url, false, cSecret);
    await until(() => b.node.joined && c.node.joined, 10_000, 'joins');
    // A member (not the host) pushes a "newer" key to the others.
    await forgeWelcome(r.url, code, bSecret, [host.pid, c.pid], 1);
    expect(kgOf(host)).toBe(0);
    expect(kgOf(c)).toBe(0);
    // C is kicked; with its old identity it tries to hand B a key of the next generation.
    host.act('room:kick', { pid: c.pid });
    await until(() => kgOf(b) === 1, 5_000, 'rekey');
    await forgeWelcome(r.url, code, cSecret, [b.pid, host.pid], 2);
    expect(kgOf(b)).toBe(1);
    expect(kgOf(host)).toBe(1);
  }, 25_000);
});

describe('timestamps (M1)', () => {
  it('drops events stamped more than 10 minutes away from our clock', async () => {
    const r = await fakeRelay();
    cleanup.push(() => r.close());
    const code = '555566667777';
    await session(code, r.url, true);
    const late = await OnlineSession.start<G>({ code, deviceSecret: newDeviceSecret(), rules, relays: [r.url], iterations: 1000, tickMs: 50, now: () => Date.now() - 20 * 60_000 });
    cleanup.push(() => late.stop());
    await new Promise((res) => setTimeout(res, 2000));
    expect(late.node.joined).toBe(false);
  }, 10_000);
});

describe('hostile relays (I2)', () => {
  it('checks the topic before the signature: foreign events cost almost nothing', () => {
    const pool = new RelayPool({ ranked: [], onEvent: () => {}, count: 0 });
    cleanup.push(() => pool.close());
    pool.setTopics(['00'.repeat(16)]);
    const id = roomIdentity(newDeviceSecret(), 'r');
    const evs = Array.from({ length: 60 }, (_, i) => signEvent(id, 'ab'.repeat(16), `x${i}`, 1));
    const time = (f: (e: unknown) => void) => {
      const t0 = performance.now();
      for (const e of evs) f(e);
      return performance.now() - t0;
    };
    // Measured against real verifications on the same machine, not against a clock: a busy one is slower at both.
    const verifying = time((e) => expect(verifyEvent(e)).toBe(true));
    const receiving = time((e) => (pool as unknown as { receive(e: unknown): void }).receive(e));
    expect(receiving).toBeLessThan(verifying / 5);
  }, 20_000);

  it('drops a relay that floods events', async () => {
    const topic = 'cd'.repeat(16);
    const id = roomIdentity(newDeviceSecret(), 'r');
    const flood = Array.from({ length: 400 }, (_, i) => signEvent(id, topic, `f${i}`, Math.floor(Date.now() / 1000)));
    const r = await fakeRelay((ws, sub) => {
      for (const e of flood) ws.send(JSON.stringify(['EVENT', sub, e]));
    });
    cleanup.push(() => r.close());
    let got = 0;
    const conn = new RelayConn(r.url, { onEvent: () => got++ });
    cleanup.push(() => conn.close());
    conn.subscribe('s', { kinds: [KIND], '#x': [topic] });
    conn.connect();
    await until(() => conn.flooding, 5_000, 'flood detected');
    expect(got).toBeLessThan(150);
  }, 10_000);
});

describe('hello floods (I3)', () => {
  it('a host admits no more than the online player limit', () => {
    const sim = new Sim<G>(rules, { seed: 1 });
    sim.create('h', { log: [] });
    for (let i = 0; i < 25; i++) sim.join(`j${String(i).padStart(2, '0')}`);
    sim.run(30_000);
    expect(sim.node('h').room!.members.length).toBe(16);
  });
});
