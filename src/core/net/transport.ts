/**
 * The transport (docs/concepts/07-online.md §2, §9): the room's relays as one bus. Publishes to all
 * relays or to one in rotation, subscribes on all, drops duplicates and events with a bad shape or
 * signature, swaps a relay that keeps failing for the next one in the room's ranking.
 */
import { KIND, verifyEvent, topicOf, type NostrEvent } from './event';
import { RelayConn, type SocketFactory } from './nostr';
import { ROOM_RELAYS } from './relays';

export interface Transport {
  /** Subscribe to exactly these topics (replaces the previous set). */
  setTopics(topics: readonly string[]): void;
  publish(e: NostrEvent, fanout: 'all' | 'one'): void;
  /** App resumed or network back: reconnect at once. */
  resume(): void;
  close(): void;
  status(): TransportStatus;
}

export interface TransportStatus {
  open: number;
  relays: string[];
  /** Last time any relay sent anything (ms, local clock). */
  lastMessageAt: number;
}

export interface PoolOptions {
  /** Ranked relays for this room (relays.ts rankRelays). */
  ranked: readonly string[];
  onEvent(e: NostrEvent, topic: string): void;
  onClockError?(): void;
  socket?: SocketFactory;
  now?: () => number;
  count?: number;
}

const DEDUPE = 2000;
/** Failed connection attempts in a row before a relay is swapped for the next in the ranking. */
const SWAP_AFTER = 3;
/** How often a pool on a substitute relay tries a better-ranked one again (ms). */
const PROBE_EVERY = 30_000;

export class RelayPool implements Transport {
  private conns: RelayConn[] = [];
  private spare: string[];
  private topics: string[] = [];
  private seen = new Set<string>();
  private seenOrder: string[] = [];
  /** Ids that failed verification (a relay replaying junk costs one lookup, not a signature check). */
  private rejected = new Set<string>();
  private rot = 0;
  private swapTimer: ReturnType<typeof setInterval>;
  /** A better-ranked relay being tried while the pool sits on a substitute. */
  private probe: RelayConn | null = null;
  private lastProbe = 0;

  constructor(private readonly o: PoolOptions) {
    const n = o.count ?? ROOM_RELAYS;
    this.spare = o.ranked.slice(n);
    for (const url of o.ranked.slice(0, n)) this.add(url);
    this.swapTimer = setInterval(() => this.swapFailing(), 5_000);
  }

  private add(url: string): RelayConn {
    const c = new RelayConn(
      url,
      {
        onEvent: (e) => this.receive(e),
        onClockError: () => this.o.onClockError?.(),
      },
      this.o.socket,
      this.o.now,
    );
    if (this.topics.length) c.subscribe('s', { kinds: [KIND], '#x': this.topics });
    this.conns.push(c);
    c.connect();
    return c;
  }

  /** The ranking position of a relay (lower is better). */
  private rank(url: string): number {
    const i = this.o.ranked.indexOf(url);
    return i < 0 ? Infinity : i;
  }

  private swapFailing(): void {
    const n = this.o.count ?? ROOM_RELAYS;
    // A relay is swapped only when another one works: when every relay fails at once, the device is
    // offline and swapping would leave it on relays the rest of the room does not use (it would
    // never hear the room again).
    const anyOpen = this.conns.some((c) => c.open);
    for (const c of [...this.conns]) {
      const bad = c.flooding || (c.failures >= SWAP_AFTER && anyOpen);
      if (!bad) continue;
      if (c === this.probe) {
        this.drop(c);
        this.probe = null;
        continue;
      }
      if (this.spare.length > 0) {
        // Pick the replacement before the failing relay goes back to the spares.
        const next = this.takeBestSpare();
        this.drop(c);
        this.add(next);
      }
    }
    // Back home: while a better-ranked relay is idle in the spares, try it alongside the current
    // ones, and once it connects drop the worst-ranked current relay. So devices that moved away
    // after an outage converge on the room's top relays again.
    if (this.probe) {
      if (this.probe.open && this.conns.length > n) {
        const worst = this.conns.filter((c) => c !== this.probe).sort((a, b) => this.rank(b.url) - this.rank(a.url))[0];
        if (worst) this.drop(worst);
        this.probe = null;
      }
      return;
    }
    const now = (this.o.now ?? Date.now)();
    if (now - this.lastProbe < PROBE_EVERY || !anyOpen) return;
    const worstRank = Math.max(...this.conns.map((c) => this.rank(c.url)));
    const better = this.spare.filter((u) => this.rank(u) < worstRank).sort((a, b) => this.rank(a) - this.rank(b))[0];
    if (!better) return;
    this.lastProbe = now;
    this.spare = this.spare.filter((u) => u !== better);
    this.probe = this.add(better);
  }

  private drop(c: RelayConn): void {
    c.close();
    this.conns = this.conns.filter((x) => x !== c);
    if (!c.flooding) this.spare.push(c.url);
  }

  private takeBestSpare(): string {
    this.spare.sort((a, b) => this.rank(a) - this.rank(b));
    return this.spare.shift()!;
  }

  private receive(e: unknown): void {
    if (!e || typeof e !== 'object') return;
    const id = (e as { id?: unknown }).id;
    if (typeof id !== 'string' || this.seen.has(id) || this.rejected.has(id)) return;
    // Cheap checks first: a hostile relay must not make us verify signatures of foreign events.
    const topic = topicOf(e);
    if (!topic || !this.topics.includes(topic)) return;
    if (!verifyEvent(e)) {
      this.rejected.add(id);
      if (this.rejected.size > DEDUPE) this.rejected.delete(this.rejected.values().next().value!);
      return;
    }
    this.seen.add(id);
    this.seenOrder.push(id);
    if (this.seenOrder.length > DEDUPE) this.seen.delete(this.seenOrder.shift()!);
    this.o.onEvent(e, topic);
  }

  setTopics(topics: readonly string[]): void {
    this.topics = [...topics];
    for (const c of this.conns) c.subscribe('s', { kinds: [KIND], '#x': this.topics });
  }

  publish(e: NostrEvent, fanout: 'all' | 'one'): void {
    // Our own events come back from the relays; they count as proof of connectivity, not as news.
    if (fanout === 'all') {
      for (const c of this.conns) c.publish(e);
      return;
    }
    const usable = this.conns.filter((c) => c.open && !c.rateLimited);
    const pool = usable.length ? usable : this.conns;
    for (let i = 0; i < pool.length; i++) {
      const c = pool[this.rot++ % pool.length]!;
      if (c.publish(e)) return;
    }
  }

  resume(): void {
    for (const c of this.conns) c.resume();
  }

  close(): void {
    clearInterval(this.swapTimer);
    for (const c of this.conns) c.close();
  }

  status(): TransportStatus {
    // A relay still on trial (the probe) is not part of the room's set yet.
    const set = this.conns.filter((c) => c !== this.probe);
    return {
      open: set.filter((c) => c.open).length,
      relays: set.map((c) => c.url),
      lastMessageAt: Math.max(0, ...this.conns.map((c) => c.lastMessageAt)),
    };
  }
}
