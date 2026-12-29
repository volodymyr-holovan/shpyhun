import { afterEach, describe, expect, it, vi } from 'vitest';
import { RelayPool } from '../../src/core/net/transport';

/** A fake network: sockets open (or fail) a tick after creation, depending on who is reachable. */
function network() {
  const net = { online: true, hang: false, /** Open sockets that lead nowhere: nothing comes back, nothing says so. */ dead: false, down: new Set<string>(), live: new Set<FakeSocket>() };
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
    send(data: string): void {
      const m = JSON.parse(data) as unknown[];
      if (m[0] !== 'REQ' || net.dead || this.lost) return;
      setTimeout(() => this.onmessage?.({ data: JSON.stringify(['EOSE', m[1]]) }), 20);
    }
    /** This one never comes to life again, also when the network does. */
    lost = false;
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

  it('with all of the top three relays down from the start, the next ones are tried', async () => {
    vi.useFakeTimers();
    const { net, socket } = network();
    for (const u of ['wss://a', 'wss://b', 'wss://c']) net.down.add(u);
    const pool = new RelayPool({ ranked: RANKED, onEvent: () => {}, socket });
    await vi.advanceTimersByTimeAsync(8_000);
    expect(pool.status().open).toBeGreaterThan(0);
    expect(pool.status().relays).toContain('wss://d');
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

  it('sockets that only look open (a phone that slept) are replaced within seconds of waking up', async () => {
    vi.useFakeTimers();
    const { net, socket } = network();
    const pool = new RelayPool({ ranked: RANKED, onEvent: () => {}, socket });
    pool.setTopics(['x']);
    await vi.advanceTimersByTimeAsync(2_000);
    const before = [...net.live];
    expect(before).toHaveLength(3);
    for (const s of before) s.lost = true;
    pool.resume();
    await vi.advanceTimersByTimeAsync(7_000);
    const now = [...net.live].filter((s) => !before.includes(s));
    expect(now.length).toBeGreaterThanOrEqual(3);
    // Live ones are left alone.
    pool.resume();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(now.every((s) => net.live.has(s))).toBe(true);
    pool.close();
  });

  it('a room that went silent is checked without anybody touching the phone', async () => {
    vi.useFakeTimers();
    const { net, socket } = network();
    const pool = new RelayPool({ ranked: RANKED, onEvent: () => {}, socket });
    pool.setTopics(['x']);
    await vi.advanceTimersByTimeAsync(2_000);
    const before = [...net.live];
    for (const s of before) s.lost = true;
    await vi.advanceTimersByTimeAsync(70_000);
    expect([...net.live].filter((s) => !before.includes(s)).length).toBeGreaterThanOrEqual(3);
    pool.close();
  });
});
