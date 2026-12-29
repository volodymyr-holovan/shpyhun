/**
 * The real transport (relay pool, envelopes, welcome, rekey, clock check) with two or three
 * sessions against in-process fake relays (a NIP-01 subset over `ws`), never the public relays.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocketServer, type WebSocket as WsSocket } from 'ws';
import type { AddressInfo } from 'node:net';
import { OnlineSession, type SavedSession } from '../../src/core/net/session';
import { newDeviceSecret } from '../../src/core/net/identity';
import type { GameRules } from '../../src/core/net/types';

interface G {
  log: string[];
}
const rules: GameRules<G> = { apply: (g, i) => ({ log: [...g.log, `${i.pid.slice(0, 4)}#${i.seq}`] }) };

interface Relay {
  url: string;
  close(): Promise<void>;
  received: number;
  rejected: number;
}

/** EVENT/REQ/CLOSE for our kind and `x` tag; rejects events more than `maxSkew` s off (like strfry). */
async function fakeRelay(maxSkew = 60): Promise<Relay> {
  const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise<void>((r) => wss.once('listening', () => r()));
  const subs = new Map<WsSocket, Map<string, { kinds: number[]; '#x': string[] }>>();
  const relay: Relay = {
    url: `ws://127.0.0.1:${(wss.address() as AddressInfo).port}`,
    received: 0,
    rejected: 0,
    close: () =>
      new Promise((r) => {
        for (const c of wss.clients) c.terminate();
        wss.close(() => r());
      }),
  };
  wss.on('connection', (ws) => {
    subs.set(ws, new Map());
    ws.on('close', () => subs.delete(ws));
    ws.on('message', (data) => {
      let m: unknown[];
      try {
        m = JSON.parse(String(data));
      } catch {
        return;
      }
      if (m[0] === 'REQ') subs.get(ws)!.set(m[1] as string, m[2] as { kinds: number[]; '#x': string[] });
      else if (m[0] === 'CLOSE') subs.get(ws)!.delete(m[1] as string);
      else if (m[0] === 'EVENT') {
        const e = m[1] as { id: string; kind: number; created_at: number; tags: string[][] };
        if (Math.abs(e.created_at - Date.now() / 1000) > maxSkew) {
          relay.rejected++;
          ws.send(JSON.stringify(['OK', e.id, false, 'invalid: created_at too old']));
          return;
        }
        relay.received++;
        ws.send(JSON.stringify(['OK', e.id, true, '']));
        for (const [client, s] of subs) {
          for (const [id, f] of s) {
            if (f.kinds.includes(e.kind) && f['#x'].includes(e.tags[0]![1]!)) client.send(JSON.stringify(['EVENT', id, e]));
          }
        }
      }
    });
  });
  return relay;
}

async function until(cond: () => boolean, ms = 10_000, what = 'condition'): Promise<void> {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 25));
  }
}

const sessions: OnlineSession<G>[] = [];
const relays: Relay[] = [];
afterEach(async () => {
  for (const s of sessions.splice(0)) s.stop();
  for (const r of relays.splice(0)) await r.close();
});

async function start(
  code: string,
  urls: string[],
  create: boolean,
  now?: () => number,
  extra: { maxMembers?: number; deviceSecret?: Uint8Array; restore?: SavedSession<G>; onPersist?: (s: SavedSession<G>) => void } = {},
): Promise<OnlineSession<G>> {
  const s = await OnlineSession.start<G>({
    code,
    deviceSecret: extra.deviceSecret ?? newDeviceSecret(),
    restore: extra.restore,
    onPersist: extra.onPersist,
    maxMembers: extra.maxMembers,
    rules,
    relays: urls,
    create: create ? { game: { log: [] } } : undefined,
    iterations: 1000,
    tickMs: 50,
    now,
  });
  sessions.push(s);
  return s;
}

describe('net transport over local relays', () => {
  it('creates a room, admits two players by code, delivers intents and rekeys on kick', { timeout: 70_000, retry: 2 }, async () => {
    const r1 = await fakeRelay();
    const r2 = await fakeRelay();
    relays.push(r1, r2);
    const urls = [r1.url, r2.url];
    const code = '482109375512';
    const host = await start(code, urls, true);
    const b = await start(code, urls, false);
    const c = await start(code, urls, false);
    await until(() => b.node.joined && c.node.joined, 20_000, 'joins');
    expect(host.status().isHost).toBe(true);
    // Join order is arrival order; the creator is always first.
    expect(b.node.room!.members[0]).toBe(host.pid);
    expect([...b.node.room!.members].sort()).toEqual([host.pid, b.pid, c.pid].sort());

    b.act('g:vote', null);
    await until(() => (c.node.room?.game.log.length ?? 0) === 1, 15_000, 'intent');
    expect(c.node.room!.game.log[0]).toBe(`${b.pid.slice(0, 4)}#1`);

    // Kick C: everyone else gets a new key; C can no longer follow the room.
    host.act('room:kick', { pid: c.pid });
    await until(() => b.node.room?.kg === 1 && !b.status().waitingForKey, 15_000, 'rekey');
    b.act('g:vote', null);
    await until(() => host.node.room!.game.log.length === 2 && b.node.room!.game.log.length === 2, 15_000, 'intent after rekey');
    await new Promise((r) => setTimeout(r, 500));
    expect(c.node.room!.game.log.length).toBe(1);
    // Both relays carried traffic; the pool deduplicated it.
    expect(r1.received).toBeGreaterThan(0);
    expect(r2.received).toBeGreaterThan(0);
  });

  it('a player with a wrong code never sees the room', async () => {
    const r = await fakeRelay();
    relays.push(r);
    await start('111111111111', [r.url], true);
    const stranger = await start('111111111112', [r.url], false);
    await new Promise((res) => setTimeout(res, 1500));
    expect(stranger.node.room).toBeNull();
    expect(stranger.status().waitingForKey).toBe(true);
  }, 15_000);

  it('a room without a free place says so at once, and still knows its own players', async () => {
    const relay = await fakeRelay();
    relays.push(relay);
    const host = await start('66666', [relay.url], true, undefined, { maxMembers: 2 });
    const in1 = await start('66666', [relay.url], false);
    await until(() => !!in1.node.room, 10_000, 'the second player');
    const late = await start('66666', [relay.url], false);
    const said: string[] = [];
    await until(() => (said.push(...late.node.takeNotices().map((n) => n.kind)), said.includes('full')), 5_000, '«full»');
    expect(late.node.room).toBeNull();
    expect(host.node.room!.members).toHaveLength(2);
    expect(host.node.hasNoPlace(in1.pid)).toBe(false);
  });

  it('reports a wrong clock when the relay rejects our timestamps', async () => {
    const r = await fakeRelay(60);
    relays.push(r);
    const skewed = await start('222222222222', [r.url], true, () => Date.now() + 5 * 60_000);
    await until(() => skewed.status().clockIssue, 5_000, 'clock issue');
    expect(r.rejected).toBeGreaterThan(0);
  }, 15_000);

  it('survives a relay going away (silent reconnect to the other relay)', async () => {
    const r1 = await fakeRelay();
    const r2 = await fakeRelay();
    relays.push(r2);
    const urls = [r1.url, r2.url];
    const host = await start('333333333333', urls, true);
    const b = await start('333333333333', urls, false);
    await until(() => b.node.joined, 10_000, 'join');
    await r1.close();
    b.act('g:vote', null);
    await until(() => host.node.room!.game.log.length === 1, 5_000, 'intent via the remaining relay');
  }, 20_000);

  it('a host app killed and restarted from its write-ahead copy keeps the room', async () => {
    const r = await fakeRelay();
    relays.push(r);
    const secret = newDeviceSecret();
    let saved: SavedSession<G> | null = null;
    const host = await start('444444444444', [r.url], true, undefined, { deviceSecret: secret, onPersist: (x) => (saved = structuredClone(x)) });
    const b = await start('444444444444', [r.url], false);
    await until(() => b.node.joined, 10_000, 'join');
    b.act('g:vote', null);
    await until(() => host.node.room!.game.log.length === 1, 5_000, 'first intent');
    host.stop();
    sessions.splice(sessions.indexOf(host), 1);
    const again = await start('444444444444', [r.url], false, undefined, { deviceSecret: secret, restore: saved! });
    expect(again.pid).toBe(host.pid);
    await until(() => again.node.isHost && b.node.room?.epoch === 1, 10_000, 'restarted host at epoch 1');
    b.act('g:vote', null);
    await until(() => again.node.room!.game.log.length === 2 && b.node.room!.game.log.length === 2, 5_000, 'intent after restart');
  }, 25_000);
});
