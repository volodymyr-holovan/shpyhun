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

  constructor(private readonly o: PoolOptions) {
    const n = o.count ?? ROOM_RELAYS;
    this.spare = o.ranked.slice(n);
    for (const url of o.ranked.slice(0, n)) this.add(url);
    this.swapTimer = setInterval(() => this.swapFailing(), 5_000);
  }

  private add(url: string): void {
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
  }

  private swapFailing(): void {
    for (const c of [...this.conns]) {
      if ((c.failures >= SWAP_AFTER || c.flooding) && this.spare.length > 0) {
        c.close();
        this.conns = this.conns.filter((x) => x !== c);
        this.spare.push(c.url);
        this.add(this.spare.shift()!);
      }
    }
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
    return {
      open: this.conns.filter((c) => c.open).length,
      relays: this.conns.map((c) => c.url),
      lastMessageAt: Math.max(0, ...this.conns.map((c) => c.lastMessageAt)),
    };
  }
}
