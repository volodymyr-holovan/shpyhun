import { afterEach, describe, expect, it, vi } from 'vitest';
import { RelayPool } from '../../src/core/net/transport';

/** A fake network: sockets open (or fail) a tick after creation, depending on who is reachable. */
function network() {
  const net = { online: true, hang: false, down: new Set<string>(), live: new Set<FakeSocket>() };
  class FakeSocket {
    readyState = 0;
    onopen: (() => void) | null = null;
    onclose: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onmessage: ((m: { data: string }) => void) | null = null;
    constructor(readonly url: string) {
      setTimeout(() => {
        if (this.readyState !== 0) return;
        if (!net.online && net.hang) return; // a black hole: never opens, never closes
        if (net.online && !net.down.has(url)) {
          this.readyState = 1;
          net.live.add(this);
          this.onopen?.();
        } else this.fail();
      }, 10);
    }
    send(): void {}
    close(): void {
      this.fail();
    }
    fail(): void {
      if (this.readyState > 1) return;
      this.readyState = 3;
      net.live.delete(this);
      this.onclose?.();
    }
  }
  const cut = () => {
    net.online = false;
    for (const s of [...net.live]) s.fail();
  };
  const socket = (url: string) => new FakeSocket(url) as unknown as WebSocket;
  return { net, cut, socket };
}

const RANKED = ['wss://a', 'wss://b', 'wss://c', 'wss://d', 'wss://e', 'wss://f'];

afterEach(() => {
  vi.useRealTimers();
});

describe('relay pool after outages', () => {
  it('a device that is fully offline keeps the room relays instead of swapping them all', async () => {
    vi.useFakeTimers();
    const { net, cut, socket } = network();
    const pool = new RelayPool({ ranked: RANKED, onEvent: () => {}, socket });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(pool.status().open).toBe(3);
    cut();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(pool.status().relays.sort()).toEqual(['wss://a', 'wss://b', 'wss://c']);
    net.online = true;
    pool.resume();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(pool.status().open).toBe(3);
    pool.close();
  });

  it('still swaps a relay that alone is down', async () => {
    vi.useFakeTimers();
    const { net, socket } = network();
    net.down.add('wss://b');
    const pool = new RelayPool({ ranked: RANKED, onEvent: () => {}, socket });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(pool.status().relays).not.toContain('wss://b');
    expect(pool.status().open).toBe(3);
    pool.close();
  });

  it('comes back to a better-ranked relay once it works again', async () => {
    vi.useFakeTimers();
    const { net, socket } = network();
    net.down.add('wss://b');
    const pool = new RelayPool({ ranked: RANKED, onEvent: () => {}, socket });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(pool.status().relays).toContain('wss://d');
    net.down.delete('wss://b');
    await vi.advanceTimersByTimeAsync(120_000);
    expect(pool.status().relays.sort()).toEqual(['wss://a', 'wss://b', 'wss://c']);
    expect(pool.status().open).toBe(3);
    pool.close();
  });

  it('gives up on sockets that hang while connecting and reconnects once the network is back', async () => {
    vi.useFakeTimers();
    const { net, cut, socket } = network();
    const pool = new RelayPool({ ranked: RANKED, onEvent: () => {}, socket });
    await vi.advanceTimersByTimeAsync(1_000);
    net.hang = true;
    cut();
    await vi.advanceTimersByTimeAsync(5_000);
    net.online = true;
    await vi.advanceTimersByTimeAsync(40_000);
    expect(pool.status().open).toBe(3);
    expect(pool.status().relays.sort()).toEqual(['wss://a', 'wss://b', 'wss://c']);
    pool.close();
  });

  it('with two of the top three relays down, three relays are open within seconds', async () => {
    vi.useFakeTimers();
    const { net, socket } = network();
    net.down.add('wss://b');
    net.down.add('wss://c');
    const pool = new RelayPool({ ranked: RANKED, onEvent: () => {}, socket });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(pool.status().open).toBe(3);
    expect(pool.status().relays.sort()).toEqual(['wss://a', 'wss://d', 'wss://e']);
    pool.close();
  });

  it('two devices that see different relays fail still share one quickly', async () => {
    vi.useFakeTimers();
    const one = network();
    one.net.down.add('wss://a');
    one.net.down.add('wss://b');
    const two = network();
    two.net.down.add('wss://c');
    two.net.down.add('wss://d');
    const p1 = new RelayPool({ ranked: RANKED, onEvent: () => {}, socket: one.socket });
    const p2 = new RelayPool({ ranked: RANKED, onEvent: () => {}, socket: two.socket });
    await vi.advanceTimersByTimeAsync(15_000);
    const shared = p1.status().relays.filter((u) => p2.status().relays.includes(u));
    expect(shared.length).toBeGreaterThan(0);
    p1.close();
    p2.close();
  });
});
