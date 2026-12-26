/**
 * A local fake Nostr relay for the online e2e (never a public relay). One server stands in for
 * every relay the app would use: the page's WebSocket is redirected from wss://<host>/… to
 * ws://127.0.0.1:<port>/<host> (see `redirectRelays`), and each <host> is a separate relay.
 * It only does what the room protocol needs: REQ with a '#x' filter, EVENT with OK, CLOSE.
 */
import { WebSocketServer, type WebSocket as WsSocket } from 'ws';
import type { AddressInfo } from 'node:net';
import type { BrowserContext } from '@playwright/test';

export interface FakeRelay {
  port: number;
  /** Silently drop everything to and from one page (its `window.__clientId`): a dead network the sockets don't notice. */
  mute(client: string, on: boolean): void;
  close(): Promise<void>;
}

export async function startRelay(): Promise<FakeRelay> {
  const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise<void>((r) => wss.once('listening', () => r()));
  const subs = new Map<WsSocket, { relay: string; client: string; filters: Map<string, string[]> }>();
  const muted = new Set<string>();
  wss.on('connection', (ws, req) => {
    const u = new URL(req.url ?? '/', 'ws://x');
    const relay = u.pathname.slice(1);
    subs.set(ws, { relay, client: u.searchParams.get('c') ?? '', filters: new Map() });
    ws.on('close', () => subs.delete(ws));
    ws.on('message', (data) => {
      let m: unknown[];
      try {
        m = JSON.parse(String(data)) as unknown[];
      } catch {
        return;
      }
      const me = subs.get(ws);
      if (!me || muted.has(me.client)) return;
      if (m[0] === 'REQ') {
        const f = m[2] as { '#x'?: string[] } | undefined;
        me.filters.set(m[1] as string, f?.['#x'] ?? []);
        // As every relay does (NIP-01): nothing is stored, so the live part starts at once.
        ws.send(JSON.stringify(['EOSE', m[1]]));
      } else if (m[0] === 'CLOSE') {
        me.filters.delete(m[1] as string);
      } else if (m[0] === 'EVENT') {
        const e = m[1] as { id: string; tags: string[][] };
        ws.send(JSON.stringify(['OK', e.id, true, '']));
        const topic = e.tags?.[0]?.[1];
        for (const [c, s] of subs) {
          if (s.relay !== me.relay || muted.has(s.client)) continue;
          for (const [id, topics] of s.filters) if (topic && topics.includes(topic)) c.send(JSON.stringify(['EVENT', id, e]));
        }
      }
    });
  });
  return {
    port: (wss.address() as AddressInfo).port,
    mute: (client, on) => void (on ? muted.add(client) : muted.delete(client)),
    close: () =>
      new Promise((r) => {
        for (const c of wss.clients) c.terminate();
        wss.close(() => r());
      }),
  };
}

/**
 * Test-only: every wss:// socket the page opens goes to the fake relay instead. Also installs
 * `window.__netOffline(on)`, which closes this page's sockets and makes new ones fail (the phone
 * goes offline) or lets it back, and `window.__hosts`, the relays the page has opened.
 */
export async function redirectRelays(context: BrowserContext, port: number): Promise<void> {
  await context.addInitScript((p: number) => {
    const Native = window.WebSocket;
    const open = new Set<WebSocket>();
    const id = Math.random().toString(36).slice(2);
    (window as unknown as { __clientId: string }).__clientId = id;
    let off = false;
    class Redirected extends Native {
      constructor(url: string | URL, protocols?: string | string[]) {
        const m = /^wss:\/\/([^/]+)/.exec(String(url));
        super(off ? 'ws://127.0.0.1:9/' : m ? `ws://127.0.0.1:${p}/${m[1]}?c=${id}` : url, protocols);
        ((window as unknown as { __hosts: string[] }).__hosts ??= []).push(`${off ? 'off ' : ''}${m?.[1] ?? ''}`);
        open.add(this);
        this.addEventListener('close', () => open.delete(this));
      }
    }
    (window as unknown as { WebSocket: typeof WebSocket }).WebSocket = Redirected;
    (window as unknown as { __netOffline: (on: boolean) => void }).__netOffline = (on: boolean) => {
      off = on;
      if (on) for (const s of open) s.close();
    };
  }, port);
}
