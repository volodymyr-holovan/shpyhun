/**
 * A minimal NIP-01 client for one relay (docs/concepts/07-online.md §2.4): subscribe with a filter,
 * publish events, resubscribe after reconnects. Reconnects are silent, with jittered backoff
 * (0.5 s → 15 s) and at once on `resume()`. Rate-limit replies pause publishing to this relay
 * (1 s → 60 s); `created_at` rejections are reported as clock problems.
 */
import type { NostrEvent } from './event';

export interface Filter {
  kinds: number[];
  '#x': string[];
}

export interface RelayHandlers {
  onEvent(e: unknown, url: string): void;
  /** The relay rejected an event because of its timestamp: this device's clock is probably wrong. */
  onClockError?(url: string): void;
  onStatus?(url: string, open: boolean): void;
}

export type SocketFactory = (url: string) => WebSocket;

/** A relay that sends more than this many events per second (sustained) is dropped (review I2). */
const EVENT_RATE = 50;
const EVENT_BURST = 100;
/** A connection counts as healthy after this long open (or after a message), review M2. */
const STABLE_AFTER = 10_000;
const BACKOFF_MIN = 500;
/** A socket that has not opened by then is given up and retried. */
const CONNECT_TIMEOUT = 10_000;
const BACKOFF_MAX = 15_000;
/** An open socket that says nothing for this long is asked to say something… */
const QUIET_AFTER = 50_000;
/** …and dropped when it does not within this long: a network that went away leaves sockets that only look open. */
const PROBE_WAIT = 5_000;
const RATE_MIN = 1_000;
const RATE_MAX = 60_000;
const QUEUE_MAX = 64;
/** Linear patterns only (no nested quantifiers). */
const RATE_RE = /rate-?limit|too many|too fast|slow down/i;
const CLOCK_RE = /created_at|too old|too new|in the future|in the past|timestamp/i;

export class RelayConn {
  private ws: WebSocket | null = null;
  private subs = new Map<string, Filter>();
  private queue: NostrEvent[] = [];
  private attempts = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;
  private rateDelay = RATE_MIN;
  rateLimitedUntil = 0;
  failures = 0;
  lastMessageAt = 0;
  /** Exceeded the event rate: the pool replaces this relay. */
  flooding = false;
  private tokens = EVENT_BURST;
  private tokensAt = 0;
  private stableTimer: ReturnType<typeof setTimeout> | null = null;
  private resubTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private probeTimer: ReturnType<typeof setTimeout> | null = null;
  /** When this socket opened or last answered; what the silence is counted from. */
  private aliveAt = 0;

  constructor(
    readonly url: string,
    private readonly h: RelayHandlers,
    private readonly socket: SocketFactory = (u) => new WebSocket(u),
    private readonly now: () => number = () => Date.now(),
  ) {}

  get open(): boolean {
    return this.ws?.readyState === 1;
  }

  get rateLimited(): boolean {
    return this.now() < this.rateLimitedUntil;
  }

  connect(): void {
    if (this.closed || this.ws) return;
    let ws: WebSocket;
    try {
      ws = this.socket(this.url);
    } catch {
      this.retry();
      return;
    }
    this.ws = ws;
    let opened = false;
    // A socket can hang in CONNECTING (a dead mobile network, a black-holed address): give up on it
    // so the backoff tries again, instead of waiting for a close that never comes.
    const connectTimer = setTimeout(() => {
      if (opened || this.ws !== ws) return;
      this.ws = null;
      ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null;
      try {
        ws.close();
      } catch {
        /* already closing */
      }
      this.failures++;
      this.retry();
    }, CONNECT_TIMEOUT);
    ws.onopen = () => {
      clearTimeout(connectTimer);
      opened = true;
      this.aliveAt = this.now();
      // Backoff resets only once the connection proved stable (a relay that accepts and drops at once
      // must not get a reconnect storm).
      if (this.stableTimer) clearTimeout(this.stableTimer);
      this.stableTimer = setTimeout(() => this.healthy(), STABLE_AFTER);
      for (const [id, f] of this.subs) this.send(['REQ', id, f]);
      const q = this.queue;
      this.queue = [];
      for (const e of q) this.publish(e);
      this.h.onStatus?.(this.url, true);
    };
    ws.onmessage = (m) => this.handle(m.data);
    ws.onerror = () => {
      /* onclose follows */
    };
    ws.onclose = () => {
      clearTimeout(connectTimer);
      if (this.stableTimer) clearTimeout(this.stableTimer);
      this.stableTimer = null;
      this.stopProbe();
      if (this.ws === ws) this.ws = null;
      if (opened) this.h.onStatus?.(this.url, false);
      this.failures++;
      this.retry();
    };
  }

  private healthy(): void {
    this.attempts = 0;
    this.failures = 0;
  }

  private retry(): void {
    if (this.closed || this.timer) return;
    const base = Math.min(BACKOFF_MAX, BACKOFF_MIN * 2 ** this.attempts++);
    const delay = base * (0.7 + Math.random() * 0.6);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.connect();
    }, delay);
  }

  /** App resumed or the network came back: reconnect now, without backoff. */
  resume(): void {
    if (this.closed) return;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.attempts = 0;
    if (this.ws && this.ws.readyState > 1) this.ws = null;
    if (this.open) this.probe();
    else this.connect();
  }

  /** Is an open socket really alive? The same subscription once more: a relay must answer it (EOSE). */
  probe(): void {
    const sub = this.subs.entries().next().value;
    if (!this.open || !sub || this.probeTimer) return;
    const ws = this.ws;
    const asked = this.now();
    if (!this.send(['REQ', sub[0], sub[1]])) return this.dropDead(ws);
    this.probeTimer = setTimeout(() => {
      this.probeTimer = null;
      if (this.ws === ws && this.aliveAt < asked) this.dropDead(ws);
    }, PROBE_WAIT);
  }

  /** Quiet for so long that it may be dead? (The pool asks now and then.) */
  checkQuiet(): void {
    if (this.open && this.now() - this.aliveAt >= QUIET_AFTER) this.probe();
  }

  private stopProbe(): void {
    if (this.probeTimer) clearTimeout(this.probeTimer);
    this.probeTimer = null;
  }

  /** Closing a dead socket can take a minute of its own: forget it and connect anew. */
  private dropDead(ws: WebSocket | null): void {
    if (this.closed || !ws || this.ws !== ws) return;
    ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null;
    try {
      ws.close();
    } catch {
      /* already gone */
    }
    if (this.stableTimer) clearTimeout(this.stableTimer);
    this.stableTimer = null;
    this.stopProbe();
    this.ws = null;
    this.h.onStatus?.(this.url, false);
    this.connect();
  }

  subscribe(id: string, filter: Filter): void {
    this.subs.set(id, filter);
    if (this.open) this.send(['REQ', id, filter]);
  }

  unsubscribe(id: string): void {
    if (this.subs.delete(id) && this.open) this.send(['CLOSE', id]);
  }

  /** Queued while disconnected (bounded); false when rate-limited (try another relay). */
  publish(e: NostrEvent): boolean {
    if (this.rateLimited) return false;
    if (!this.open) {
      this.queue.push(e);
      if (this.queue.length > QUEUE_MAX) this.queue.shift();
      return true;
    }
    return this.send(['EVENT', e]);
  }

  close(): void {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    if (this.stableTimer) clearTimeout(this.stableTimer);
    this.stopProbe();
    for (const t of this.resubTimers.values()) clearTimeout(t);
    this.resubTimers.clear();
    this.timer = null;
    try {
      this.ws?.close();
    } catch {
      /* ignore */
    }
    this.ws = null;
  }

  private send(msg: unknown[]): boolean {
    try {
      this.ws!.send(JSON.stringify(msg));
      return true;
    } catch {
      return false;
    }
  }

  private rateLimit(): void {
    this.rateLimitedUntil = this.now() + this.rateDelay;
    this.rateDelay = Math.min(RATE_MAX, this.rateDelay * 2);
  }

  private handle(data: unknown): void {
    if (typeof data !== 'string' || data.length > 200_000) return;
    const now = this.now();
    this.lastMessageAt = now;
    this.aliveAt = now;
    if (this.attempts > 0 || this.failures > 0) this.healthy();
    // Token bucket against a flooding relay.
    this.tokens = Math.min(EVENT_BURST, this.tokens + ((now - this.tokensAt) / 1000) * EVENT_RATE);
    this.tokensAt = now;
    if (this.tokens < 1) {
      this.flooding = true;
      this.failures = Math.max(this.failures, 3);
      try {
        this.ws?.close();
      } catch {
        /* ignore */
      }
      return;
    }
    this.tokens -= 1;
    let msg: unknown;
    try {
      msg = JSON.parse(data);
    } catch {
      return;
    }
    if (!Array.isArray(msg)) return;
    const [type, a, b, c] = msg as unknown[];
    if (type === 'EVENT' && typeof a === 'string' && this.subs.has(a)) this.h.onEvent(b, this.url);
    else if (type === 'OK') {
      if (b === true) {
        if (this.now() > this.rateLimitedUntil + 5 * 60_000) this.rateDelay = RATE_MIN;
        return;
      }
      const reason = typeof c === 'string' ? c : '';
      if (RATE_RE.test(reason)) this.rateLimit();
      else if (CLOCK_RE.test(reason)) this.h.onClockError?.(this.url);
    } else if (type === 'NOTICE' && typeof a === 'string' && RATE_RE.test(a)) this.rateLimit();
    else if (type === 'CLOSED' && typeof a === 'string') {
      const f = this.subs.get(a);
      if (!f) return;
      if (typeof b === 'string' && RATE_RE.test(b)) this.rateLimit();
      // Resubscribe after a pause; one pending timer per subscription (review M3).
      if (this.resubTimers.has(a)) return;
      this.resubTimers.set(
        a,
        setTimeout(() => {
          this.resubTimers.delete(a);
          const cur = this.subs.get(a);
          if (cur && this.open) this.send(['REQ', a, cur]);
        }, Math.max(RATE_MIN, this.rateLimitedUntil - this.now())),
      );
    }
  }
}
