/**
 * One device in one online room, end to end (docs/concepts/07-online.md §4–§7): the room logic
 * (RoomNode) over the relay transport, with the envelope encryption, admission by `welcome`, rekey
 * on kick and the clock check. No UI and no storage here: the caller keeps the device secret and
 * shows `status()`.
 */
import { fromB64, joinKeys, open, randomBytes, roomKeys, seal, toB64, utf8, wrapKey, type JoinKeys, type RoomKeys } from './crypto';
import { signEvent, type NostrEvent } from './event';
import { roomIdentity, verifier, type Identity } from './identity';
import { RoomNode, type Persisted } from './node';
import { encodeMsg, parseMsg, type Welcome, type WireMsg } from './protocol';
import { rankRelays } from './relays';
import type { Timing } from './timing';
import { RelayPool, type Transport } from './transport';
import type { SocketFactory } from './nostr';
import type { GameRules, Msg, Out, Pid } from './types';

export interface SessionOptions<G> {
  /** 12 digits (normalised with code.ts). */
  code: string;
  deviceSecret: Uint8Array;
  rules: GameRules<G>;
  /** Present when this device creates the room. */
  create?: { game: G };
  /** Relay URLs to rank (default: relays.ts). */
  relays?: readonly string[];
  /** For tests: socket factory, clock, timing, tick period, PBKDF2 cost. */
  socket?: SocketFactory;
  now?: () => number;
  timing?: Partial<Timing>;
  tickMs?: number;
  iterations?: number;
  /** Called after anything that may change what the UI shows. */
  onChange?: () => void;
  /**
   * Write-ahead persistence (`net:session`): called before a snapshot or an intent leaves the device.
   * Contains the room key: store it only on this device.
   */
  onPersist?: (s: SavedSession<G>) => void;
  /** Resume after an app restart. */
  restore?: SavedSession<G>;
}

export interface SavedSession<G> {
  node: Persisted<G>;
  /** The room key (base64) and its generation, null before the welcome. */
  key: string | null;
  kg: number;
}

export interface SessionStatus {
  pid: Pid;
  joined: boolean;
  isHost: boolean;
  /** Relays connected out of those in use. */
  relaysOpen: number;
  relays: number;
  /** A relay rejected our timestamps: «Перевір час на телефоні». */
  clockIssue: boolean;
  /** No room key yet (waiting for the host's welcome). */
  waitingForKey: boolean;
}

const WELCOME_GAP = 3_000;
const KEY_REQUEST_GAP = 3_000;
/** Clock corrections below this are not worth applying (relays allow 60 s for ephemeral events). */
const CLOCK_TOLERANCE = 30_000;

export class OnlineSession<G> {
  readonly node: RoomNode<G>;
  private keys: RoomKeys | null = null;
  private transport: Transport;
  private timer: ReturnType<typeof setInterval>;
  private queue: Promise<void> = Promise.resolve();
  private welcomedAt = new Map<Pid, number>();
  private keyRequestedAt = -Infinity;
  private clockFix = 0;
  private clockIssue = false;
  private stopped = false;

  private constructor(
    private readonly o: SessionOptions<G>,
    private readonly join: JoinKeys,
    private readonly id: Identity,
  ) {
    const now = this.now();
    const cfg = {
      me: id.pid,
      rules: o.rules,
      signer: id.signer,
      verifier,
      timing: o.timing,
      onPersist: (p: Persisted<G>) => o.onPersist?.({ node: p, key: this.keys ? toB64(this.keys.key) : null, kg: this.keys?.kg ?? 0 }),
    };
    const savedKey = o.restore?.key ? fromB64(o.restore.key) : null;
    if (o.restore) {
      this.node = new RoomNode<G>(cfg, now, o.restore.node);
      if (savedKey && savedKey.length === 32) this.keys = roomKeys(savedKey, o.restore.kg);
    } else if (o.create) {
      this.node = RoomNode.create(cfg, join.roomId, o.create.game, now);
      this.keys = roomKeys(randomBytes(32), 0);
    } else this.node = new RoomNode<G>(cfg, now);
    this.transport = new RelayPool({
      ranked: rankRelays(join.topicJoin, o.relays),
      onEvent: (e, topic) => this.enqueue(() => this.receive(e, topic)),
      onClockError: () => this.onClockError(),
      socket: o.socket,
      now: o.now,
    });
    this.updateTopics();
    this.timer = setInterval(() => this.enqueue(async () => this.send(this.node.tick(this.now()))), o.tickMs ?? 250);
  }

  static async start<G>(o: SessionOptions<G>): Promise<OnlineSession<G>> {
    const join = await joinKeys(o.code, o.iterations);
    return new OnlineSession(o, join, roomIdentity(o.deviceSecret, join.roomId));
  }

  get pid(): Pid {
    return this.id.pid;
  }

  /** Monotonic milliseconds (the node requires it): wall clock at start plus `performance.now()`. */
  private readonly base = Date.now() - performance.now();
  private now(): number {
    return this.o.now ? this.o.now() : this.base + performance.now();
  }

  status(): SessionStatus {
    const t = this.transport.status();
    return {
      pid: this.id.pid,
      joined: this.node.joined,
      isHost: this.node.isHost,
      relaysOpen: t.open,
      relays: t.relays.length,
      clockIssue: this.clockIssue,
      waitingForKey: this.keys === null,
    };
  }

  /** A player action (see node.ts and the game's rules). */
  act(kind: string, data: unknown): void {
    this.enqueue(async () => this.send(this.node.act(kind, data, this.now())));
  }

  /** The app came back to the foreground or the network returned. */
  resume(): void {
    this.transport.resume();
    this.enqueue(async () => this.send(this.node.resume(this.now())));
  }

  /** The app went to the background (the node then listens first on resume). */
  pause(): void {
    this.node.suspend();
  }

  stop(): void {
    this.stopped = true;
    clearInterval(this.timer);
    this.transport.close();
  }

  /** Serialise everything that touches the node: decryption is async, the node is not. */
  private enqueue(f: () => Promise<void>): void {
    this.queue = this.queue.then(f).catch(() => undefined);
  }

  private changed(): void {
    this.o.onChange?.();
  }

  private updateTopics(): void {
    const t = [this.join.topicJoin];
    if (this.keys) t.push(this.keys.topicRoom, this.keys.topicInbox);
    this.transport.setTopics(t);
  }

  private createdAt(): number {
    return Math.floor((this.now() + this.clockFix) / 1000);
  }

  private onClockError(): void {
    const off = this.node.offset;
    if (off !== null && Math.abs(off) > CLOCK_TOLERANCE && this.clockFix !== off) {
      // The host's clock is accepted by the relays: borrow it.
      this.clockFix = off;
    } else this.clockIssue = true;
    this.changed();
  }

  /* ───────────── Sending ───────────── */

  private async send(outs: Out<G>[]): Promise<void> {
    if (this.stopped) return;
    this.hostDuties();
    for (const o of outs) {
      if (o.msg.t === 'hello') {
        // A device that holds the room key proves earlier admission by saying hello under it.
        if (o.msg.known && this.keys) await this.sendRoom('inbox', 'all', o.msg);
        else await this.sendJoin({ ...o.msg, known: false });
      } else await this.sendRoom(o.topic, o.fanout, o.msg);
    }
    if (outs.length) this.changed();
  }

  private async envelope(topic: string, key: Uint8Array<ArrayBuffer>, msg: WireMsg, prefix: number | null): Promise<NostrEvent | null> {
    const body = encodeMsg(msg);
    if (!body) return null;
    const sealed = await seal(key, body, utf8(topic + this.id.pid));
    const content = prefix === null ? sealed : new Uint8Array([prefix, ...sealed]);
    return signEvent(this.id, topic, toB64(content), this.createdAt());
  }

  private async sendJoin(msg: WireMsg): Promise<void> {
    const e = await this.envelope(this.join.topicJoin, this.join.kJoin, msg, null);
    if (e) this.transport.publish(e, 'all');
  }

  private async sendRoom(topic: 'room' | 'inbox', fanout: 'all' | 'one', msg: Msg<G>): Promise<void> {
    const k = this.keys;
    if (!k) return;
    const t = topic === 'room' ? k.topicRoom : k.topicInbox;
    const e = await this.envelope(t, k.kEnc, msg as WireMsg, k.kg & 0xff);
    if (e) this.transport.publish(e, fanout);
  }

  /* ───────────── Host duties: admission and rekey ───────────── */

  private hostDuties(): void {
    const room = this.node.room;
    if (!this.node.isHost || !room || !this.keys) return;
    if (room.kg > this.keys.kg) {
      // A kick: a fresh room key for everyone else, delivered one by one.
      this.keys = roomKeys(randomBytes(32), room.kg);
      this.updateTopics();
      this.welcomedAt.clear();
      for (const p of room.members) if (p !== this.id.pid && !room.kicked.includes(p)) void this.welcome(p);
    }
  }

  private async welcome(to: Pid): Promise<void> {
    const room = this.node.room;
    const k = this.keys;
    if (!room || !k || room.kicked.includes(to) || !room.members.includes(to)) return;
    const last = this.welcomedAt.get(to) ?? -Infinity;
    if (this.now() - last < WELCOME_GAP) return;
    this.welcomedAt.set(to, this.now());
    const wk = wrapKey(this.id.secret, to, this.join.roomId, this.id.pid, to);
    const key = toB64(await seal(wk, k.key, utf8(`${this.join.roomId}|${to}|${k.kg}`)));
    const msg: Welcome = { t: 'welcome', from: this.id.pid, to, kg: k.kg, key };
    await this.sendJoin(msg);
  }

  /** Ask the host for the current key (after a rekey we missed). */
  private async requestKey(): Promise<void> {
    if (this.now() - this.keyRequestedAt < KEY_REQUEST_GAP) return;
    this.keyRequestedAt = this.now();
    const r = this.node.room;
    await this.sendJoin({ t: 'hello', from: this.id.pid, ep: r?.epoch ?? -1, rev: r?.rev ?? -1 });
  }

  /* ───────────── Receiving ───────────── */

  private async receive(e: NostrEvent, topic: string): Promise<void> {
    if (this.stopped) return;
    const raw = fromB64(e.content);
    if (!raw) return;
    if (topic === this.join.topicJoin) {
      const plain = await open(this.join.kJoin, raw, utf8(topic + e.pubkey));
      const msg = plain && this.parse(plain, e.pubkey);
      if (!msg) return;
      if (msg.t === 'welcome') await this.onWelcome(msg, e.pubkey);
      else if (msg.t === 'hello') {
        // The join topic proves only the code, not admission.
        const outs = this.node.receive({ ...(msg as Extract<Msg<G>, { t: 'hello' }>), known: false }, this.now());
        if (this.node.isHost) await this.welcome(msg.from);
        await this.send(outs);
      }
      return;
    }
    const k = this.keys;
    if (!k || raw.length < 1) return;
    if (raw[0] !== (k.kg & 0xff)) {
      // Sealed with a key we do not have (a rekey we missed): ask for it.
      if (e.pubkey !== this.id.pid) await this.requestKey();
      return;
    }
    const plain = await open(k.kEnc, raw.subarray(1), utf8(topic + e.pubkey));
    const msg = plain && this.parse(plain, e.pubkey);
    if (!msg || msg.t === 'welcome') return;
    // The inbox is the host's: other members ignore it (the simulator's model).
    if (topic === k.topicInbox && !this.node.isHost) return;
    await this.send(this.node.receive(msg as Msg<G>, this.now()));
  }

  private parse(plain: Uint8Array, sender: string): WireMsg | null {
    let raw: unknown;
    try {
      raw = JSON.parse(new TextDecoder().decode(plain));
    } catch {
      return null;
    }
    const msg = parseMsg(raw);
    // The signed sender must be the claimed sender.
    return msg && msg.from === sender ? msg : null;
  }

  private async onWelcome(msg: Welcome, sender: Pid): Promise<void> {
    if (msg.to !== this.id.pid || (this.keys && msg.kg <= this.keys.kg)) return;
    const wrapped = fromB64(msg.key);
    if (!wrapped) return;
    const wk = wrapKey(this.id.secret, sender, this.join.roomId, this.id.pid, sender);
    const key = await open(wk, wrapped, utf8(`${this.join.roomId}|${this.id.pid}|${msg.kg}`));
    if (!key || key.length !== 32) return;
    this.keys = roomKeys(key, msg.kg);
    this.updateTopics();
    this.changed();
    // Ask for the state at once instead of waiting for the next heartbeat.
    const r = this.node.room;
    await this.sendRoom('inbox', 'all', { t: 'need', from: this.id.pid, ep: r?.epoch ?? -1, rev: r?.rev ?? -1 });
  }
}
