/** A Nostr relay in this process, for the tests that run whole online stores. */
import { WebSocketServer, type WebSocket as WsSocket } from 'ws';
import type { AddressInfo } from 'node:net';

export async function fakeRelay(): Promise<{ url: string; close(): Promise<void> }> {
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

export async function until(cond: () => boolean, ms: number, what: string): Promise<void> {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 25));
  }
}
