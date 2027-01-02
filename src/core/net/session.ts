/**
 * One device in one online room, end to end (docs/concepts/07-online.md §4–§7): the room logic
 * (RoomNode) over the relay transport, with the envelope encryption, admission by `welcome`, rekey
 * on kick and the clock check. No UI and no storage here: the caller keeps the device secret and
 * the saved session, and shows `status()`.
 *
 * Security rules (security review, December 2026):
 * - a welcome (a room key) is accepted only from the current host once this device has a key, only
 *   for a newer key generation, never by a host, never from a kicked member;
 * - on the first join, the device remembers who welcomed it and drops that key again if the first
 *   snapshot names another host;
 * - events with a timestamp more than 10 minutes off are dropped; pending work is bounded.
 */
import { dayKeys, fromB64, open, randomBytes, roomIdOf, roomKeys, seal, toB64, toHex, utcDay, utf8, wrapKey, type DayKeys, type RoomKeys } from './crypto';
import { signEvent, type NostrEvent } from './event';
import { roomIdentity, verifier, type Identity } from './identity';
import { RoomNode, type Persisted } from './node';
import { bodySize, encodeMsg, parseMsg, type Gone, type Wait, type Welcome, type WireMsg } from './protocol';
import { rankRelays } from './relays';
import { NET_TIMING, type Timing } from './timing';
import { RelayPool, type Transport } from './transport';
import { cryptoU32 } from '../logic/random';
import type { SocketFactory } from './nostr';
import type { GameRules, Msg, Out, Pid } from './types';
import { Vault } from './vault';
import { realCipher } from './vault-cipher';

export interface SessionOptions<G> {
  /** In its one spelling (core/logic/room-code.ts). */
  code: string;
  deviceSecret: Uint8Array;
  rules: GameRules<G>;
  /** Present when this device creates the room. */
  create?: { game: G };
  /** Somebody plays under this code already, and nobody has come in here yet. */
  onTaken?: () => void;
  /** Members a host admits at most (the game's online limit). */
  maxMembers?: number;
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
   * Contains the room key: keep it on this device only, delete it when the room ends.
   */
  onPersist?: (s: SavedSession<G>) => void;
  /** Resume after an app restart. */
  restore?: SavedSession<G>;
  /** The files of a game that has some (./shelf.ts): what was stored of them, and where a changed shelf goes. */
  files?: readonly string[];
  onFiles?: (texts: string[]) => void;
  /** The display name a joining device sends with its hello (the admin sees it in a late-join prompt). */
  joinName?: () => string;
  /**
   * A message was too big for the wire and was not sent (concept 10 §2.6: never silent). A snapshot
   * is retried later; the caller shows a notice. Default: a console warning only.
   */
  onTooBig?: (info: { t: string; size: number }) => void;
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
  /** Last time any relay sent anything (ms, local clock); 0 = never. */
  lastMessageAt: number;
  /** Joining a closed room: the host said the admin has to let this device in (heard recently). */
  asking: boolean;
  /** Joining: the room is there and looks for this player's old seat, or waits for a new host (§18.2). */
  returning: boolean;
}

const WELCOME_GAP = 3_000;
/** When a new room asks whether its code is free (ms after the start), and how long an answer counts. */
const KNOCKS = [0, 1_500, 4_000];
const KNOCKS_UNTIL = 10_000;
const WELCOMED_MAX = 64;
const KEY_REQUEST_GAP = 3_000;
/** Clock corrections below this are not worth applying (relays allow 60 s for ephemeral events). */
const CLOCK_TOLERANCE = 30_000;
/** Events stamped further than this from our (corrected) clock are dropped (review M1). */
const EVENT_WINDOW = 10 * 60_000;
/** Pending jobs at most; beyond that the oldest received events are dropped (review I2). */
const QUEUE_MAX = 200;
const DAY = 86_400_000;
/** A host's «wait» counts this long (it repeats it on every hello, every 3 s). */
const ASKING_FOR = 10_000;
/** A timer this late (it should run four times a second) means the system had put the app to sleep. */
const FROZEN_AFTER = 5_000;
/** A sealed goodbye is renewed this often: relays refuse ephemeral events older than a minute. */
const FAREWELL_EVERY = 40_000;
/** A snapshot too big to send is tried again after this long (the state may have shrunk). */
const TOO_BIG_RETRY = 5_000;

type Job = { kind: 'receive' | 'local'; run: () => Promise<void> };

export class OnlineSession<G> {
  readonly node: RoomNode<G>;
  private keys: RoomKeys | null = null;
  private transport: Transport;
  private timer: ReturnType<typeof setInterval>;
  private jobs: Job[] = [];
  private running = false;
  private welcomedAt = new Map<Pid, number>();
  private keyRequestedAt = -Infinity;
  private clockFix = 0;
  private clockIssue = false;
  private stopped = false;
  /** Join topics by topic (yesterday, today, tomorrow) and the day they were derived for. */
  private days = new Map<string, DayKeys>();
  private today: DayKeys;
  private daysFor = '';
  /** Who gave us our first key (checked against the first snapshot's host). */
  private welcomer: Pid | null = null;
  /** Anything at all was heard from another member of the room: it is still there. */
  heardRoom = false;
  /** The transport was asked to resubscribe in this silence of the host. */
  private resubscribed = false;
  /** The room the screen was last told about: a changed one is shown at once, not at the next timer. */
  private shown: unknown = null;
  private soon: ReturnType<typeof setTimeout> | null = null;
  private tickedAt = Infinity;
  /** When the host last said the admin has to let us in (−∞: never). */
  private askingAt = -Infinity;
  /** When the room last said it is finding our seat, or a new host (§18.2). */
  private returningAt = -Infinity;
  /** A goodbye ready to go: a closing page has no time to encrypt (§18.3). */
  private farewell: { e: NostrEvent; at: number } | null = null;
  private farewellAt = -Infinity;
  /** Monotonic milliseconds (the node requires it): wall clock at start plus `performance.now()`. */
  private readonly base = Date.now() - performance.now();

  private constructor(
    private readonly o: SessionOptions<G>,
    private readonly roomId: string,
    today: DayKeys,
    private readonly id: Identity,
  ) {
    this.today = today;
    this.days.set(today.topicJoin, today);
    const now = this.now();
    const cfg = {
      me: id.pid,
      rules: o.rules,
      signer: id.signer,
      verifier,
      timing: o.timing,
      maxMembers: o.maxMembers,
      random: cryptoU32,
      myName: () => o.joinName?.() ?? '',
      // A game with a private part gets the vault (concept 10 §2.4): sealed, synchronous, in the node.
      vault: o.rules.secret ? new Vault<G>({ me: id.pid, sk: toHex(id.secret), roomId, cipher: realCipher(), secret: o.rules.secret }) : undefined,
      files: o.files,
      onFiles: (texts: string[]) => {
        o.onFiles?.(texts);
        this.changed();
      },
      onPersist: (p: Persisted<G>) => o.onPersist?.({ node: p, key: this.keys ? toB64(this.keys.key) : null, kg: this.keys?.kg ?? 0 }),
    };
    if (o.restore) {
      this.node = new RoomNode<G>(cfg, now, o.restore.node);
      const key = o.restore.key ? fromB64(o.restore.key) : null;
      const kg = o.restore.kg;
      const roomKg = o.restore.node.room?.kg ?? 0;
      // A saved key must be a 32-byte key of a plausible generation (review M4); otherwise ask again.
      if (key && key.length === 32 && Number.isSafeInteger(kg) && kg >= 0 && kg <= roomKg + 1) this.keys = roomKeys(key, kg);
    } else if (o.create) {
      this.node = RoomNode.create(cfg, roomId, o.create.game, now);
      this.keys = roomKeys(randomBytes(32), 0);
    } else this.node = new RoomNode<G>(cfg, now);
    this.transport = new RelayPool({
      // Ranked by the room id: stable across days (relays never see it).
      ranked: rankRelays(roomId, o.relays),
      onEvent: (e, topic) =>
        this.enqueue('receive', async () => {
          await this.receive(e, topic);
          this.publishSoon();
        }),
      onClockError: () => this.onClockError(),
      socket: o.socket,
      now: o.now,
    });
    this.daysFor = today.day;
    this.updateTopics();
    void this.refreshDays();
    const began = this.now();
    this.mayMove = !!o.create && !!o.onTaken;
    this.timer = setInterval(() => {
      if (this.mayMove && this.now() - began >= KNOCKS_UNTIL) this.mayMove = false;
      if (this.mayMove && this.now() - began >= (KNOCKS[this.knocks] ?? Infinity) && this.transport.status().open > 0) {
        this.knocks++;
        void this.sendJoin({ t: 'knock', from: this.id.pid }, this.today);
      }
      // The system froze this app for a while: as after any pause, ask and listen before speaking.
      const at = this.now();
      if (at - this.tickedAt > FROZEN_AFTER) this.resume();
      this.tickedAt = at;
      if (utcDay(this.wallNow()) !== this.daysFor) void this.refreshDays();
      // A host that hears nothing (its subscriptions may have died while publishing works): resubscribe
      // once per silence; the node steps down if that does not help (vault games only).
      const deaf = this.node.deafFor(this.now());
      const limit = { ...NET_TIMING, ...o.timing }.deafResubscribe;
      if (deaf < limit) this.resubscribed = false;
      else if (!this.resubscribed) {
        this.resubscribed = true;
        this.transport.resume();
      }
      this.enqueue('local', async () => {
        await this.send(this.node.tick(this.now()));
        if (this.now() - this.farewellAt >= FAREWELL_EVERY) await this.prepareFarewell();
      });
    }, o.tickMs ?? 250);
  }

  static async start<G>(o: SessionOptions<G>): Promise<OnlineSession<G>> {
    const roomId = roomIdOf(o.code);
    const today = await dayKeys(o.code, utcDay(Date.now()), o.iterations);
    return new OnlineSession(o, roomId, today, roomIdentity(o.deviceSecret, roomId));
  }

  get pid(): Pid {
    return this.id.pid;
  }

  /** Monotonic milliseconds of this session (what the node's times are measured in). */
  clock(): number {
    return this.now();
  }

  private now(): number {
    return this.o.now ? this.o.now() : Math.floor(this.base + performance.now());
  }

  private wallNow(): number {
    return this.now() + this.clockFix;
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
      lastMessageAt: t.lastMessageAt,
      asking: !this.node.room && this.now() - this.askingAt < ASKING_FOR,
      returning: !this.node.room && this.now() - this.returningAt < ASKING_FOR,
    };
  }

  /** A new room, still empty and seconds old, may go to another code. */
  private mayMove: boolean;
  private knocks = 0;

  /** The node has taken an action that the screen has not been told about. */
  private told = true;

  /**
   * A player action (see node.ts and the game's rules). The node takes it at once: it is synchronous, and an
   * action must not wait in the queue behind the messages that are being opened, nor be dropped with them.
   */
  act(kind: string, data: unknown = null, file?: string): void {
    if (this.stopped) return;
    const outs = this.node.act(kind, data, this.now(), file);
    // Hundreds of taps in one go: the screen is told once.
    if (!outs.length && !this.told) return;
    this.told = false;
    this.enqueue('local', async () => {
      this.told = true;
      await this.send(outs);
      this.publishSoon();
    });
  }

  /** An action of this kind has not been answered by the room yet. */
  unacked(kind: string): boolean {
    return this.node.unacked(kind);
  }

  /** Transfer admin rights (signed with this device's key; only the admin's own device can). */
  transferAdmin(to: Pid): void {
    this.enqueue('local', async () => this.send(this.node.transferAdmin(to, this.now())));
  }

  /** The app came back to the foreground or the network returned. */
  resume(): void {
    this.transport.resume();
    this.enqueue('local', async () => this.send(this.node.resume(this.now())));
  }

  /**
   * The app went to the background: a host hands the room on while it still can (§7.5). The session goes
   * on as long as the system lets it run, so a player with another window in front stays in the room.
   */
  pause(): void {
    if (this.node.isHost) this.enqueue('local', async () => this.send(this.node.stepAside(this.now())));
  }

  /** Seal a goodbye while there is time for it. */
  private async prepareFarewell(): Promise<void> {
    const k = this.keys;
    const bye = this.node.goodbye(false);
    if (!k || !bye) return;
    this.farewellAt = this.now();
    const e = await this.envelope(k.topicRoom, k.kEnc, bye.msg as WireMsg, k.kg & 0xff);
    this.farewell = e && { e, at: this.now() };
  }

  /** The page is closing: say so now, synchronously (§18.3). The room treats it as a hint. */
  closing(): void {
    const f = this.farewell;
    if (this.stopped || !f || this.now() - f.at > 2 * FAREWELL_EVERY) return;
    this.transport.publish(f.e, 'all');
    // Should the page live on (the browser kept it), the next goodbye needs an event of its own.
    this.farewell = null;
    this.farewellAt = -Infinity;
  }

  /** Leave the room: a host hands it to the next member first. Resolves when sent (or after 1.5 s). */
  async leave(): Promise<void> {
    if (this.node.isHost) {
      await new Promise<void>((resolve) => {
        this.enqueue('local', async () => {
          await this.send(this.node.handOver(this.now()));
          resolve();
        });
        setTimeout(resolve, 1500);
      });
      await new Promise((r) => setTimeout(r, 300));
    }
    // Everyone sees at once that this player is gone; closing the sockets waits for what was sent.
    const bye = this.node.goodbye(true);
    if (bye) await Promise.race([this.send([bye]), new Promise((r) => setTimeout(r, 500))]);
    this.stop();
  }

  stop(): void {
    this.stopped = true;
    this.jobs = [];
    clearInterval(this.timer);
    if (this.soon) clearTimeout(this.soon);
    this.transport.close();
  }

  /** Serialise everything that touches the node (decryption is async, the node is not); bounded. */
  private enqueue(kind: Job['kind'], run: () => Promise<void>): void {
    if (this.stopped) return;
    this.jobs.push({ kind, run });
    if (this.jobs.length > QUEUE_MAX) {
      const i = this.jobs.findIndex((j) => j.kind === 'receive');
      this.jobs.splice(i >= 0 ? i : 0, 1);
    }
    if (!this.running) void this.drain();
  }

  private async drain(): Promise<void> {
    this.running = true;
    while (this.jobs.length && !this.stopped) {
      const j = this.jobs.shift()!;
      try {
        await j.run();
      } catch {
        /* one bad job never stops the session */
      }
    }
    this.running = false;
  }

  private changed(): void {
    this.shown = this.node.room;
    this.o.onChange?.();
  }

  /**
   * A host answers a player when the change is due, not at the next tick (up to 250 ms later). Never
   * called after a tick, so a change that the tick may not publish waits for the ordinary ones.
   */
  private publishSoon(): void {
    const wait = this.node.snapWait(this.now());
    if (wait === null || this.soon || this.stopped) return;
    this.soon = setTimeout(() => {
      this.soon = null;
      this.enqueue('local', async () => this.send(this.node.tick(this.now())));
    }, wait);
  }

  private async refreshDays(): Promise<void> {
    const now = this.wallNow();
    const want = [utcDay(now - DAY), utcDay(now), utcDay(now + DAY)];
    this.daysFor = want[1]!;
    const keep = new Map<string, DayKeys>();
    for (const d of this.days.values()) if (want.includes(d.day)) keep.set(d.topicJoin, d);
    for (const day of want) {
      if ([...keep.values()].some((d) => d.day === day)) continue;
      const k = await dayKeys(this.o.code, day, this.o.iterations);
      keep.set(k.topicJoin, k);
    }
    if (this.stopped) return;
    this.days = keep;
    this.today = [...keep.values()].find((d) => d.day === want[1])!;
    this.updateTopics();
  }

  private updateTopics(): void {
    const t = [...this.days.keys()];
    if (this.keys) t.push(this.keys.topicRoom, this.keys.topicInbox);
    this.transport.setTopics(t);
  }

  private createdAt(): number {
    return Math.floor(this.wallNow() / 1000);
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
        const n = this.o.joinName?.() || undefined;
        if (o.msg.known && this.keys) await this.sendRoom('inbox', 'all', o.msg);
        else await this.sendJoin({ ...o.msg, known: false, ...(n ? { n } : {}) }, this.today);
      } else await this.sendRoom(o.topic, o.fanout, o.msg);
    }
    if (outs.length || this.node.room !== this.shown) this.changed();
  }

  private async envelope(topic: string, key: Uint8Array<ArrayBuffer>, msg: WireMsg, prefix: number | null): Promise<NostrEvent | null> {
    const body = encodeMsg(msg);
    if (!body) {
      this.tooBig(msg);
      return null;
    }
    const sealed = await seal(key, body, utf8(topic + this.id.pid));
    const content = prefix === null ? sealed : new Uint8Array([prefix, ...sealed]);
    return signEvent(this.id, topic, toB64(content), this.createdAt());
  }

  /**
   * Loud encode failure (concept 10 §2.6): log the type and size, tell the caller, and keep the
   * change: a snapshot that did not fit is retried later instead of being lost.
   */
  private tooBig(msg: WireMsg): void {
    const size = bodySize(msg);
    console.warn(`online: ${msg.t} not sent, ${size} bytes is over the limit`);
    if (msg.t === 'snap') this.node.retryLater(this.now(), TOO_BIG_RETRY);
    this.o.onTooBig?.({ t: msg.t, size });
    this.changed();
  }

  private async sendJoin(msg: WireMsg, day: DayKeys): Promise<void> {
    const e = await this.envelope(day.topicJoin, day.kJoin, msg, null);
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
      for (const p of room.members) if (p !== this.id.pid && !room.kicked.includes(p)) void this.welcome(p, this.today);
      // The removed device can no longer read the room: tell it directly (signed by the host).
      for (const p of room.kicked) void this.sendJoin({ t: 'gone', from: this.id.pid, to: p }, this.today);
    }
  }

  private async welcome(to: Pid, day: DayKeys): Promise<void> {
    const room = this.node.room;
    const k = this.keys;
    if (!room || !k || room.kicked.includes(to) || !room.members.includes(to)) return;
    const last = this.welcomedAt.get(to) ?? -Infinity;
    if (this.now() - last < WELCOME_GAP) return;
    this.welcomedAt.delete(to);
    this.welcomedAt.set(to, this.now());
    while (this.welcomedAt.size > WELCOMED_MAX) this.welcomedAt.delete(this.welcomedAt.keys().next().value!);
    const wk = wrapKey(this.id.secret, to, this.roomId, this.id.pid, to, 'welcome');
    const key = toB64(await seal(wk, k.key, utf8(`${this.roomId}|${to}|${k.kg}`)));
    const msg: Welcome = { t: 'welcome', from: this.id.pid, to, kg: k.kg, key };
    await this.sendJoin(msg, day);
  }

  /** Ask the host for the current key (after a rekey we missed). */
  private async requestKey(): Promise<void> {
    if (this.now() - this.keyRequestedAt < KEY_REQUEST_GAP) return;
    this.keyRequestedAt = this.now();
    const r = this.node.room;
    await this.sendJoin({ t: 'hello', from: this.id.pid, ep: r?.epoch ?? -1, rev: r?.rev ?? -1, known: false }, this.today);
  }

  /* ───────────── Receiving ───────────── */

  private async receive(e: NostrEvent, topic: string): Promise<void> {
    if (this.stopped) return;
    if (Math.abs(e.created_at * 1000 - this.wallNow()) > EVENT_WINDOW) return;
    const raw = fromB64(e.content);
    if (!raw) return;
    const day = this.days.get(topic);
    if (day) {
      const plain = await open(day.kJoin, raw, utf8(topic + e.pubkey));
      const msg = plain && this.parse(plain, e.pubkey);
      if (!msg) return;
      if (msg.t === 'welcome') await this.onWelcome(msg, e.pubkey);
      else if (msg.t === 'knock') {
        if (this.node.isHost && msg.from !== this.id.pid) await this.sendJoin({ t: 'taken', from: this.id.pid, to: msg.from }, day);
      } else if (msg.t === 'taken') {
        if (msg.to !== this.id.pid || !this.mayMove || (this.node.room?.members.length ?? 1) > 1) return;
        this.mayMove = false;
        this.o.onTaken?.();
      } else if (msg.t === 'gone') {
        // Only our current host can tell us we were removed.
        const room = this.node.room;
        if (msg.to === this.id.pid && room && e.pubkey === room.host && !this.node.isHost) this.node.markKicked();
        // Not in yet: the admin said «Ні». (Anyone with the code could send this; it only stops
        // this device's own attempt, so it is accepted without proof.)
        else if (msg.to === this.id.pid && !room) this.node.markDenied();
        this.changed();
      } else if (msg.t === 'wait') {
        if (msg.to === this.id.pid && !this.node.room) {
          if (msg.why === 'full') this.node.markFull();
          else if (msg.why) this.returningAt = this.now();
          else this.askingAt = this.now();
          this.changed();
        }
      } else if (msg.t === 'hello') {
        const room = this.node.room;
        if (this.node.isHost && room?.kicked.includes(msg.from)) {
          const gone: Gone = { t: 'gone', from: this.id.pid, to: msg.from };
          await this.sendJoin(gone, day);
          return;
        }
        // The join topic proves only the code, not admission.
        const outs = this.node.receive({ ...(msg as Extract<Msg<G>, { t: 'hello' }>), known: false }, this.now());
        if (this.node.isHost) await this.welcome(msg.from, day);
        const why = this.node.isHost && this.node.isSeeking(msg.from, this.now()) ? 'seat' : this.node.answersForHost(this.now()) ? 'host' : this.node.hasNoPlace(msg.from) ? 'full' : undefined;
        if (why || (this.node.isHost && this.node.isAsking(msg.from))) {
          const wait: Wait = { t: 'wait', from: this.id.pid, to: msg.from, ...(why ? { why } : {}) };
          await this.sendJoin(wait, day);
        }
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
    if (!msg || msg.t === 'welcome' || msg.t === 'gone' || msg.t === 'wait' || msg.t === 'knock' || msg.t === 'taken') return;
    // The inbox is the host's: other members ignore it (the simulator's model).
    if (topic === k.topicInbox && !this.node.isHost) return;
    if (msg.t === 'snap' && this.welcomer && !this.node.room) {
      // Our first state must come from whoever gave us the key; otherwise the key was not the room's.
      if (msg.from !== this.welcomer) {
        this.keys = null;
        this.welcomer = null;
        this.updateTopics();
        await this.requestKey();
        return;
      }
    }
    if (msg.from !== this.id.pid) this.heardRoom = true;
    await this.send(this.node.receive(msg as Msg<G>, this.now()));
    // The private part arrives beside the room, and changes nothing in it.
    if (msg.t === 'slices' && msg.from !== this.id.pid) this.changed();
    if (this.node.room) this.welcomer = null;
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

  /**
   * Accept a room key only from someone entitled to give it (security review C1):
   * - a host never takes a key from anyone;
   * - with a key: only the current host, not kicked, and only a newer generation;
   * - known room but no key (restored): only a member that is not kicked;
   * - first join: whoever answers, checked against the first snapshot's host.
   */
  private async onWelcome(msg: Welcome, sender: Pid): Promise<void> {
    if (msg.to !== this.id.pid || this.node.isHost) return;
    const room = this.node.room;
    if (this.keys) {
      if (!room || sender !== room.host || room.kicked.includes(sender) || msg.kg <= this.keys.kg) return;
    } else if (room) {
      if (!room.members.includes(sender) || room.kicked.includes(sender)) return;
    }
    const wrapped = fromB64(msg.key);
    if (!wrapped) return;
    const wk = wrapKey(this.id.secret, sender, this.roomId, this.id.pid, sender, 'welcome');
    const key = await open(wk, wrapped, utf8(`${this.roomId}|${this.id.pid}|${msg.kg}`));
    if (!key || key.length !== 32) return;
    if (!room) this.welcomer = sender;
    this.keys = roomKeys(key, msg.kg);
    this.updateTopics();
    this.changed();
    // Ask for the state at once instead of waiting for the next heartbeat.
    const r = this.node.room;
    await this.sendRoom('inbox', 'all', { t: 'need', from: this.id.pid, ep: r?.epoch ?? -1, rev: r?.rev ?? -1 });
  }
}
