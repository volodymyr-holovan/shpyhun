/**
 * A deterministic network for testing RoomNode (docs/concepts/07-online.md §11.1): a virtual clock,
 * a seeded RNG, per-copy latency and loss, duplication and reordering, partitions, devices that lose
 * the network, app suspend/resume and clock skew. Fan-out 'all' sends one copy per room relay,
 * 'one' a single copy. Duplicates reach the node (no transport dedupe) to prove idempotency.
 * Not part of the app bundle: only tests import it.
 */
import { RoomNode, type NodeConfig, type Persisted } from './node';
import type { GameRules, Msg, Out, Pid, Signer, Verifier } from './types';

export interface SimOptions {
  seed: number;
  /** Per-copy latency range in ms. */
  latency: [min: number, max: number];
  /** Probability that one copy is lost. */
  loss: number;
  /** Probability of an extra duplicate copy. */
  dup: number;
  /** Copies for fan-out 'all' (the number of room relays). */
  relays: number;
  /** Tick period of every device in ms. */
  tick: number;
}

const DEFAULTS: SimOptions = { seed: 1, latency: [50, 400], loss: 0, dup: 0, relays: 3, tick: 250 };

/** mulberry32: small, fast, deterministic. */
export function rng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Fake signatures: unforgeable inside the simulation because only the key owner's Signer knows
 * its secret; the verifier recomputes from the registry.
 */
export class FakeKeys implements Verifier {
  private secrets = new Map<Pid, string>();
  signer(pid: Pid): Signer {
    const secret = `k-${pid}-${this.secrets.size}`;
    this.secrets.set(pid, secret);
    return { sign: (m) => mac(secret, m) };
  }
  verify(pid: Pid, message: string, sig: string): boolean {
    const s = this.secrets.get(pid);
    return !!s && mac(s, message) === sig;
  }
}

function mac(secret: string, m: string): string {
  // FNV-1a over secret|message, twice with different seeds: deterministic, good enough for tests.
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const s = `${secret}|${m}`;
  for (let i = 0; i < s.length; i++) {
    h1 = Math.imul(h1 ^ s.charCodeAt(i), 0x01000193);
    h2 = Math.imul(h2 ^ s.charCodeAt(i), 0x5bd1e995);
  }
  return (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16);
}

interface Device<G> {
  node: RoomNode<G>;
  cfg: NodeConfig<G>;
  /** The last write-ahead copy (NodeConfig.onPersist): what a restart starts from. */
  saved: Persisted<G> | null;
  /** Added to the virtual time to give the device's own clock. */
  skew: number;
  online: boolean;
  suspended: boolean;
  /** Partition group; messages pass only within a group. */
  group: number;
}

interface Pending<G> {
  at: number;
  order: number;
  to: Pid;
  from: Pid;
  topic: 'room' | 'inbox';
  msg: Msg<G>;
}

/** Binary min-heap on (at, order). */
class Queue<T extends { at: number; order: number }> {
  private h: T[] = [];
  get size(): number {
    return this.h.length;
  }
  push(x: T): void {
    const h = this.h;
    h.push(x);
    let i = h.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.less(h[p]!, h[i]!)) break;
      [h[p], h[i]] = [h[i]!, h[p]!];
      i = p;
    }
  }
  peek(): T | undefined {
    return this.h[0];
  }
  pop(): T | undefined {
    const h = this.h;
    const top = h[0];
    const last = h.pop();
    if (h.length > 0 && last) {
      h[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < h.length && this.less(h[l]!, h[m]!)) m = l;
        if (r < h.length && this.less(h[r]!, h[m]!)) m = r;
        if (m === i) break;
        [h[m], h[i]] = [h[i]!, h[m]!];
        i = m;
      }
    }
    return top;
  }
  private less(a: T, b: T): boolean {
    return a.at < b.at || (a.at === b.at && a.order < b.order);
  }
}

export class Sim<G> {
  readonly o: SimOptions;
  readonly keys = new FakeKeys();
  readonly devices = new Map<Pid, Device<G>>();
  time = 0;
  private rand: () => number;
  private gameRand: () => number;
  private q = new Queue<Pending<G>>();
  private order = 0;
  private nextTick = 0;
  /** Every message published (for budget checks): [time, from, fanout]. */
  readonly sent: { at: number; from: Pid; fanout: 'all' | 'one'; t: Msg<G>['t'] }[] = [];

  constructor(
    private readonly rules: GameRules<G>,
    opts: Partial<SimOptions> = {},
    private readonly timing: NodeConfig<G>['timing'] = undefined,
  ) {
    this.o = { ...DEFAULTS, ...opts };
    this.rand = rng(this.o.seed);
    this.gameRand = rng(this.o.seed ^ 0x5eed);
  }

  /** One-way cuts: "from>to" pairs whose messages are dropped. */
  private cuts = new Set<string>();
  /** Called after every delivery and every tick round (property checks on every event). */
  observer: (() => void) | null = null;

  private config(pid: Pid): NodeConfig<G> {
    return {
      me: pid,
      rules: this.rules,
      signer: this.keys.signer(pid),
      verifier: this.keys,
      timing: this.timing,
      // Seeded game randomness (a deal on the host), separate from the network's.
      random: () => Math.floor(this.gameRand() * 0x1_0000_0000),
      onPersist: (p) => {
        const d = this.devices.get(pid);
        if (d) d.saved = structuredClone(p);
      },
    };
  }

  /** The creator's device. */
  create(pid: Pid, game: G, skew = 0): RoomNode<G> {
    const cfg = this.config(pid);
    const node = RoomNode.create(cfg, 'room-1', game, this.time + skew);
    this.devices.set(pid, { node, cfg, saved: null, skew, online: true, suspended: false, group: 0 });
    return node;
  }

  /** A device that joins with hello. */
  join(pid: Pid, skew = 0): RoomNode<G> {
    const cfg = this.config(pid);
    const node = new RoomNode(cfg, this.time + skew);
    this.devices.set(pid, { node, cfg, saved: null, skew, online: true, suspended: false, group: 0 });
    return node;
  }

  node(pid: Pid): RoomNode<G> {
    return this.devices.get(pid)!.node;
  }

  clock(pid: Pid): number {
    const d = this.devices.get(pid)!;
    return this.time + d.skew;
  }

  /**
   * Kill the app and start it again from its last write-ahead copy (same key: same pid). In-memory
   * changes made after that copy are lost, as on a real phone. `from` forces an older copy.
   */
  restart(pid: Pid, from?: Persisted<G>): RoomNode<G> {
    const d = this.devices.get(pid)!;
    const saved = structuredClone(from ?? d.saved ?? d.node.persist());
    d.node = new RoomNode(d.cfg, this.clock(pid), saved);
    d.suspended = false;
    return d.node;
  }

  /** Change a device's clock (a jump; nodes require monotonic time, so this is a fault). */
  setSkew(pid: Pid, skew: number): void {
    this.devices.get(pid)!.skew = skew;
  }

  /** Drop messages from `from` to `to` (one direction). */
  cut(from: Pid, to: Pid): void {
    this.cuts.add(`${from}>${to}`);
  }

  uncut(): void {
    this.cuts.clear();
  }

  setOnline(pid: Pid, online: boolean): void {
    this.devices.get(pid)!.online = online;
  }

  suspend(pid: Pid): void {
    const d = this.devices.get(pid)!;
    d.suspended = true;
    d.node.suspend();
  }

  resume(pid: Pid): void {
    const d = this.devices.get(pid)!;
    d.suspended = false;
    this.publish(pid, d.node.resume(this.clock(pid)));
  }

  /** Split the devices into groups; the rest go to group 0. */
  partition(groups: Pid[][]): void {
    for (const d of this.devices.values()) d.group = 0;
    groups.forEach((g, i) => g.forEach((p) => (this.devices.get(p)!.group = i + 1)));
  }

  heal(): void {
    for (const d of this.devices.values()) d.group = 0;
  }

  act(pid: Pid, kind: string, data: unknown): void {
    this.publish(pid, this.node(pid).act(kind, data, this.clock(pid)));
  }

  /** Run any node method that returns messages and publish them. */
  do(pid: Pid, f: (n: RoomNode<G>, now: number) => Out<G>[]): void {
    this.publish(pid, f(this.node(pid), this.clock(pid)));
  }

  private canSend(d: Device<G>): boolean {
    return d.online && !d.suspended;
  }

  publish(from: Pid, outs: Out<G>[]): void {
    const src = this.devices.get(from)!;
    for (const o of outs) {
      this.sent.push({ at: this.time, from, fanout: o.fanout, t: o.msg.t });
      if (!this.canSend(src)) continue;
      const copies = o.fanout === 'all' ? this.o.relays : 1;
      for (const pid of this.devices.keys()) {
        // Inbox: the host subscribes. Room: everyone, the sender included (relays echo).
        if (o.topic === 'inbox' && pid === from) continue;
        for (let c = 0; c < copies; c++) {
          if (this.rand() < this.o.loss) continue;
          const n = this.rand() < this.o.dup ? 2 : 1;
          for (let k = 0; k < n; k++) {
            const [lo, hi] = this.o.latency;
            this.q.push({ at: this.time + lo + this.rand() * (hi - lo), order: this.order++, to: pid, from, topic: o.topic, msg: structuredClone(o.msg) });
          }
        }
      }
    }
  }

  private deliver(p: Pending<G>): void {
    const d = this.devices.get(p.to);
    const s = this.devices.get(p.from);
    if (!d || !s || !d.online || d.suspended || d.group !== s.group || this.cuts.has(`${p.from}>${p.to}`)) return;
    if (p.topic === 'inbox' && !d.node.isHost) return;
    // The transport authenticates the sender (signed events): a body claiming another sender is dropped.
    if (p.msg.from !== p.from) return;
    this.publish(p.to, d.node.receive(p.msg, this.clock(p.to)));
    this.observer?.();
  }

  /** Advance virtual time by `ms`, delivering messages and ticking every device. */
  run(ms: number): void {
    const end = this.time + ms;
    while (this.time < end) {
      const nextMsg = this.q.peek();
      const t = Math.min(end, this.nextTick, nextMsg ? nextMsg.at : Infinity);
      this.time = Math.max(this.time, t);
      while (this.q.size > 0 && this.q.peek()!.at <= this.time) this.deliver(this.q.pop()!);
      if (this.time >= this.nextTick) {
        this.nextTick = this.time + this.o.tick;
        for (const [pid, d] of this.devices) if (!d.suspended) this.publish(pid, d.node.tick(this.clock(pid)));
        this.observer?.();
      }
      if (t === end && this.time >= end) break;
    }
  }

  /** Current hosts as each device sees itself. */
  hosts(): Pid[] {
    return [...this.devices].filter(([, d]) => d.node.isHost).map(([p]) => p);
  }
}
