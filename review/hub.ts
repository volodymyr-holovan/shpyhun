/**
 * The network inside the page: a relay that speaks the protocol of the public ones (tests/e2e/relay.ts does
 * the same for the tests). Every phone of the page, the friend's and the bots', is connected to it. When the
 * room is open for people, each phone talks to the real relay as well; the app drops what comes twice.
 */
type Filters = Map<string, readonly string[]>;
const phones = new Set<LocalSocket>();

export const net = { outside: true };

class LocalSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  readyState = 0;
  onopen: ((e: unknown) => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  onclose: ((e: unknown) => void) | null = null;
  private filters: Filters = new Map();
  private real: WebSocket | null = null;
  private waiting: string[] = [];

  constructor(readonly url: string) {
    setTimeout(() => {
      if (this.readyState !== 0) return;
      this.readyState = 1;
      phones.add(this);
      this.onopen?.({});
    }, 15);
    if (net.outside && navigator.onLine) this.reachOut();
  }

  private reachOut(): void {
    try {
      const ws = new WebSocket(this.url);
      this.real = ws;
      ws.onopen = () => {
        for (const m of this.waiting.splice(0)) ws.send(m);
      };
      // Only news: what this relay says about itself is its own affair, the one in the page always works.
      ws.onmessage = (m) => typeof m.data === 'string' && m.data.startsWith('["EVENT"') && this.say(m.data);
      ws.onclose = ws.onerror = () => (this.real = null);
    } catch {
      this.real = null;
    }
  }

  private say(data: string): void {
    setTimeout(() => this.readyState === 1 && this.onmessage?.({ data }), 5);
  }

  send(data: string): void {
    if (this.real?.readyState === 1) this.real.send(data);
    else if (this.real) this.waiting.push(data);
    const m = JSON.parse(data) as [string, ...unknown[]];
    if (m[0] === 'REQ') {
      this.filters.set(m[1] as string, (m[2] as { '#x'?: string[] })['#x'] ?? []);
      this.say(JSON.stringify(['EOSE', m[1]]));
    } else if (m[0] === 'CLOSE') this.filters.delete(m[1] as string);
    else if (m[0] === 'EVENT') {
      const e = m[1] as { id: string; tags: string[][] };
      this.say(JSON.stringify(['OK', e.id, true, '']));
      const topic = e.tags[0]?.[1];
      // Every phone has several relays; one copy is enough here.
      const told = new Set<unknown>();
      for (const p of phones) for (const [id, topics] of p.filters) if (p.url === this.url && topic && topics.includes(topic) && !told.has(p)) told.add(p) && p.say(JSON.stringify(['EVENT', id, e]));
    }
  }

  close(): void {
    if (this.readyState > 1) return;
    this.readyState = 3;
    phones.delete(this);
    if (this.real) {
      this.real.onopen = this.real.onmessage = this.real.onclose = this.real.onerror = null;
      this.real.close();
    }
    setTimeout(() => this.onclose?.({}), 0);
  }
}

export const SocketHere = LocalSocket as unknown as typeof WebSocket;
