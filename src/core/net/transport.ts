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
/** Failed connection attempts in a row after which a relay counts as down. */
const SWAP_AFTER = 3;
/** Extra connections a pool may open while fewer than `count` relays work. */
const EXTRA = 2;
/** A pool that has not reached any relay for this long after its start asks the next ones too (ms). */
const DARK_AFTER = 3_000;
/** How often a pool tries a better-ranked spare again (ms). */
const PROBE_EVERY = 30_000;
/** How often the pool reviews its relays (ms). */
const MAINTAIN_EVERY = 2_000;

/**
 * Keeps `count` relays OPEN, preferring the best-ranked ones that work from this network:
 * - while fewer are open, the next-ranked spares are added at once (up to `count + EXTRA`
 *   connections), and a relay that keeps failing makes room for another;
 * - once enough are open, the worst-ranked extras are dropped again;
 * - every 30 s a better-ranked spare is tried, so devices converge back on the room's top relays;
 * - when NO relay is open any more the device itself is offline: the set stays as it is, so it comes
 *   back on the relays the rest of the room uses;
 * - when none has opened since the start (all of the room's first choices may be down), the spares are
 *   tried as well: whoever else comes to this room does the same.
 * Devices on different networks may see different relays fail; adding spares quickly gives them
 * a shared relay within seconds instead of after the search gives up.
 */
export class RelayPool implements Transport {
  private conns: RelayConn[] = [];
  private spare: string[];
  private topics: string[] = [];
  private seen = new Set<string>();
  private seenOrder: string[] = [];
  /** Ids that failed verification (a relay replaying junk costs one lookup, not a signature check). */
  private rejected = new Set<string>();
  private rot = 0;
  private timer: ReturnType<typeof setInterval>;
  private lastProbe = 0;
  /** When this pool began, and whether any relay has ever opened for it. */
  private readonly born: number;
  private reached = false;

  constructor(private readonly o: PoolOptions) {
    const n = o.count ?? ROOM_RELAYS;
    this.spare = o.ranked.slice(n);
    this.born = this.clock();
    for (const url of o.ranked.slice(0, n)) this.add(url);
    this.timer = setInterval(() => this.maintain(), MAINTAIN_EVERY);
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

  private clock(): number {
    return (this.o.now ?? Date.now)();
  }

  /** The ranking position of a relay (lower is better). */
  private rank(url: string): number {
    const i = this.o.ranked.indexOf(url);
    return i < 0 ? Infinity : i;
  }

  private byRank = (a: RelayConn, b: RelayConn) => this.rank(a.url) - this.rank(b.url);

  private maintain(): void {
    const n = this.o.count ?? ROOM_RELAYS;
    for (const c of this.conns) c.checkQuiet();
    // A flooding relay goes for good.
    for (const c of [...this.conns]) if (c.flooding) this.drop(c, false);
    const open = this.conns.filter((c) => c.open).sort(this.byRank);
    if (open.length === 0) {
      // Offline: keep the set (see the class comment), unless nothing has ever answered.
      if (!this.reached && this.spare.length && this.conns.length < n + EXTRA && this.clock() - this.born >= DARK_AFTER) this.add(this.takeBestSpare());
      return;
    }
    this.reached = true;

    if (open.length < n) {
      if (this.spare.length === 0) return;
      if (this.conns.length < n + EXTRA) {
        this.add(this.takeBestSpare());
        return;
      }
      // Full: a relay that keeps failing makes room for the next spare.
      const down = this.conns.filter((c) => !c.open && c.failures >= SWAP_AFTER).sort(this.byRank).pop();
      if (down) {
        const next = this.takeBestSpare();
        this.drop(down);
        this.add(next);
      }
      return;
    }

    // Enough open: keep the best `n` open ones, plus better-ranked ones still retrying (not yet
    // given up), and drop the rest.
    const keep = open.slice(0, n);
    const worstKept = this.rank(keep[keep.length - 1]!.url);
    for (const c of [...this.conns]) {
      if (keep.includes(c)) continue;
      if (!c.open && c.failures < SWAP_AFTER && this.rank(c.url) < worstKept) continue;
      this.drop(c);
    }
    // Back home: now and then try a better-ranked spare; if it opens, the next review keeps it and
    // drops the worst.
    const now = this.clock();
    if (now - this.lastProbe < PROBE_EVERY) return;
    const better = [...this.spare].sort((a, b) => this.rank(a) - this.rank(b))[0];
    if (better === undefined || this.rank(better) >= worstKept || this.conns.length >= n + EXTRA) return;
    this.lastProbe = now;
    this.spare = this.spare.filter((u) => u !== better);
    this.add(better);
  }

  private drop(c: RelayConn, back = true): void {
    c.close();
    this.conns = this.conns.filter((x) => x !== c);
    if (back) this.spare.push(c.url);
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
    clearInterval(this.timer);
    for (const c of this.conns) c.close();
  }

  status(): TransportStatus {
    const n = this.o.count ?? ROOM_RELAYS;
    // The working relays first; extras still being tried are not part of the room's set.
    const set = [...this.conns].sort((a, b) => Number(b.open) - Number(a.open) || this.byRank(a, b)).slice(0, n);
    return {
      open: set.filter((c) => c.open).length,
      relays: set.map((c) => c.url),
      lastMessageAt: Math.max(0, ...this.conns.map((c) => c.lastMessageAt)),
    };
  }
}
