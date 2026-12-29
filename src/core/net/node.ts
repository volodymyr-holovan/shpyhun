/**
 * One device in an online room (docs/concepts/07-online.md §5–§7), as a deterministic state machine.
 * No I/O, no clock, no randomness: the caller passes `now` and delivers messages; every method
 * returns the messages to publish. `now` must be MONOTONIC milliseconds (for example a wall-clock
 * base fixed at start plus `performance.now()`): a clock that jumps would look like a long silence. The same class plays the host and the
 * player role and switches between them on takeover, handover and fencing.
 *
 * Guarantees (tested in tests/unit/net-*.test.ts with the simulator in ./sim.ts):
 * - every intent is applied at most once, and none is lost: a device keeps its intents until an ack
 *   is durable (every online member reported a revision that contains it) and re-sends them when a
 *   newer host shows a lower ack;
 * - one host per epoch is accepted; a host demotes itself on a verified snapshot of a higher epoch;
 * - host outages up to about 65 s never move the host (members count silence from the last
 *   heartbeat they heard: 90 s threshold − one 15 s beat − the 5 s listen; plus PreVote vetoes);
 * - a restarted host resumes at epoch + 1 from its write-ahead copy (`onPersist`);
 * - admin rights follow a signed chain that no host can forge.
 */
import { actingAdmin, chainExtends, chainHead, genesis, isAdmin, transferEntry, verifyChain } from './admin';
import { cryptoU32 } from '../logic/random';
import { cleanLine, dedupeKey } from '../logic/text';
import { Shelf } from './shelf';
import { NET_TIMING, type Timing } from './timing';
import type { GameRules, Intent, Msg, Notice, Out, Pid, RoomState, Signer, Verifier, View } from './types';
import type { HostEnv, Vault } from './vault';

export interface NodeConfig<G> {
  me: Pid;
  rules: GameRules<G>;
  signer: Signer;
  verifier: Verifier;
  timing?: Partial<Timing>;
  /**
   * Write-ahead persistence: called with the state to save BEFORE a snapshot or an intent leaves
   * the device, and after adopting a snapshot. Store it synchronously (or at least before sending).
   */
  onPersist?: (p: Persisted<G>) => void;
  /** Members a host admits at most (the game's online limit; §4.3). */
  maxMembers?: number;
  /** What this device's player is called at the door (§18.2). */
  myName?: () => string;
  /** Uniform uint32 for `GameCtx.random` (default: crypto randomness; the simulator seeds it). */
  random?: () => number;
  /**
   * The vault of a game with a private part (concept 10 §2.4). The node seals before every snapshot
   * and write-ahead copy, opens on adoption, ranks holders first, and locks the game while its host
   * cannot read it. Without one, everything is as in online Spy.
   */
  vault?: Vault<G>;
  /** The shelf of a game with files (./shelf.ts): what was stored of it, and where a changed one goes. */
  files?: readonly string[];
  onFiles?: (texts: string[]) => void;
}

/** What survives an app restart (`net:session`). */
export interface Persisted<G> {
  room: RoomState<G> | null;
  nextSeq: number;
  pending: Intent[];
  /** The last view and when it arrived (local clock): succession and presence after a restart. */
  view: View | null;
  /** This device was admitted to the room at some point. */
  admitted: boolean;
  viewAt: number;
  offset: number | null;
  offsetSamples: number[];
  /** The vault's own part (its game keys), when the game has one. */
  vault?: unknown;
}

interface Claim {
  from: Pid;
  ep: number;
  rev: number;
  rank: number;
  /** The claimant holds the vault's key (from the public header): holders win. */
  h: boolean;
  at: number;
}

const MAX_ACK_HISTORY = 64;
/** Intents kept for re-sending after a host change (acked ones are dropped oldest-first beyond this). */
const MAX_PENDING = 500;
/** Ages are capped so views serialise to JSON. */
const NEVER = 1e9;
const MAX_NOTICES = 50;
/** Devices that may wait for the admin's approval at once (a closed room; spam beyond this is ignored). */
const MAX_ASKS = 8;
const ASK_NAME_MAX = 24;
/** Seats remembered as moved to another device (§18.2); the oldest are forgotten beyond this. */
const MAX_MOVED = 40;
const NO_FILES: ReadonlyMap<string, string> = new Map();

/** Is claim a better than claim b (same epoch)? A holder, then higher rev, then lower rank, then lower pid. */
function better(a: Claim, b: Claim): boolean {
  if (a.h !== b.h) return a.h;
  if (a.rev !== b.rev) return a.rev > b.rev;
  if (a.rank !== b.rank) return a.rank < b.rank;
  return a.from < b.from;
}

/** How fast one device may speak: a burst is let through, then one at a time (Timing.burst, Timing.pace). */
class Pace {
  private left: number;
  private at = 0;
  /** When the last few went (Timing.calm). */
  private readonly last: number[] = [];
  constructor(private readonly t: Timing) {
    this.left = t.burst;
  }
  /** Tapping without a pause: the relays are to be spared. */
  busy(now: number): boolean {
    return this.last.length >= this.t.calm && now - this.last[0]! < this.t.calmIn;
  }
  /** From when on the next one may go. */
  freeAt(): number {
    return this.left >= 1 ? -Infinity : this.at + (1 - this.left) * this.t.pace;
  }
  /** One has gone, whether it was its turn or not (a snapshot that somebody asked for). */
  take(now: number): void {
    this.left = Math.max(0, Math.min(this.t.burst, this.left + Math.max(0, now - this.at) / this.t.pace) - 1);
    this.at = now;
    this.last.push(now);
    if (this.last.length > this.t.calm) this.last.shift();
  }
}

export class RoomNode<G> {
  readonly me: Pid;
  readonly t: Timing;
  private readonly rules: GameRules<G>;
  private readonly signer: Signer;
  private readonly myName?: () => string;
  private readonly verifier: Verifier;
  private readonly onPersist: ((p: Persisted<G>) => void) | undefined;
  private readonly maxMembers: number;
  private readonly random: () => number;
  private readonly vault: Vault<G> | undefined;
  private readonly shelf: Shelf | undefined;
  private readonly onFiles: ((texts: string[]) => void) | undefined;
  /** The shelf as it was last stored. */
  private shelfSaved = 0;
  /** What the state names, and what its screens need, worked out once for every state. */
  private naming: { game: G; named: ReadonlySet<string>; due: ReadonlySet<string> } | null = null;

  room: RoomState<G> | null = null;
  /** The freshest view (snapshots and heartbeats): presence and succession. */
  view: View | null = null;
  /** The view of the last accepted snapshot: what the acting admin is computed from, the same on every device. */
  snapView: View | null = null;
  /** Admitted once: a later state that lost us (a takeover from an older copy) re-admits us on hello. */
  admitted = false;
  isHost = false;
  /** Room time = local clock + offset (the creator's clock, carried on across hosts). */
  offset: number | null = null;
  private offsetSamples: number[] = [];

  private hostHeardAt: number;
  /** The (epoch, rev) each member reported in its heartbeats: the freshest state claims first. */
  private peerState: Record<Pid, [number, number]> = {};
  /** The freshest host contact reported by other members in watch mode (this epoch). */
  private peerHostAt = -Infinity;
  /** Last time each other device was heard (local clock). */
  private heard: Record<Pid, number> = {};
  private lastRecvAt: number;
  /** Local clock: when this device last became host or resumed hosting (GameCtx.hostSince). */
  private hostSince = -Infinity;
  private inGap = false;
  private listenUntil = -Infinity;
  private suspended = false;

  /* Outbox. */
  private nextSeq = 1;
  pending: Intent[] = [];
  private sentSeq = 0;
  /** Up to here an action may have reached somebody: it stays as it was said. */
  private goneSeq = 0;
  /** How fast this device may speak (Timing.burst, Timing.pace). */
  private readonly snapPace: Pace;
  private readonly actPace: Pace;
  private sentAt = -Infinity;
  private tries = 0;
  /** Own ack per snapshot at the current epoch, for durability. */
  private ackHist: { ep: number; host: Pid; rev: number; ack: number }[] = [];

  /* Host. */
  private dirtyAt: number | null = null;
  private lastSnapAt = -Infinity;
  /** The last snapshot went to one relay only: once it is calm, all of them get it. */
  private owed = false;
  private lastHbAt = -Infinity;
  private lastNeedAt = -Infinity;
  private memberRev: Record<Pid, number> = {};
  /**
   * Joining devices that say a member's name (§18.2): since when that member is asked whether they are here,
   * and until when the device is told to wait. Each has a question of its own: what the member had answered
   * for somebody else, before their phone died, says nothing.
   */
  private seeking: Record<Pid, { at: number; until: number }> = {};
  /**
   * Guests of the running game who have said a player's name at the door: which seats that may be, since when
   * they are asked about and when to ask again.
   */
  private guests: Record<Pid, { at: number; seats: Pid[]; next: number }> = {};
  /** This device is such a guest and has come back: until then it says its name to whoever hosts the room, once to each. */
  private nameUntil = -Infinity;
  private namedTo: Pid | null = null;
  /** Who said goodbye a moment ago, and until when what they had sent before may still come in. */
  private leaving: Record<Pid, number> = {};
  /** A heartbeat is due at once: somebody said goodbye and everyone should see it. */
  private hbSoon = false;
  private handover: { to: Pid; ep: number; at: number } | null = null;
  private handoverEp = 0;
  private pendingHandoverTo: Pid | null = null;
  private restoredHost = false;

  /* Player. */
  private lastPhbAt = -Infinity;
  /** Report in on all relays after a gap, a resume or a demotion. */
  private announce = false;
  /** That report goes to the room topic (after a demotion: it endorses the newer epoch for everyone). */
  private announceRoom = false;
  private lastReportAt = -Infinity;
  /** A snapshot request that came up while listening. */
  private needLater = false;
  /** Ask for the state at the next tick, listening or not (after a restart or a resume, §18.1). */
  private needNow = false;
  private lastHelloAt = -Infinity;
  private lastNeedSentAt = -Infinity;
  private claim: Claim | null = null;
  private seenClaim: Claim | null = null;
  private claimBlockedUntil = -Infinity;
  private succAt = -Infinity;

  notices: Notice[] = [];

  constructor(cfg: NodeConfig<G>, now: number, restore?: Persisted<G>) {
    this.me = cfg.me;
    this.rules = cfg.rules;
    this.signer = cfg.signer;
    this.myName = cfg.myName;
    this.verifier = cfg.verifier;
    this.onPersist = cfg.onPersist;
    this.maxMembers = cfg.maxMembers ?? 16;
    this.random = cfg.random ?? cryptoU32;
    this.vault = cfg.vault;
    this.t = { ...NET_TIMING, ...cfg.timing };
    this.shelf = cfg.rules.files && new Shelf(this.t, cfg.rules.files.accept, cfg.files);
    this.shelfSaved = this.shelf?.version ?? 0;
    this.onFiles = cfg.onFiles;
    this.snapPace = new Pace(this.t);
    this.actPace = new Pace(this.t);
    this.hostHeardAt = now;
    this.lastRecvAt = now;
    if (restore) {
      // A holder reopens its stored box before anything runs (concept 10 §2.4.3).
      if (this.vault) this.vault.restore(restore.vault);
      this.room = this.vault ? this.vault.reopen(restore.room) : restore.room;
      this.pending = restore.pending.slice();
      const ack = restore.room?.acks[this.me] ?? 0;
      this.nextSeq = Math.max(restore.nextSeq, ack + 1);
      this.goneSeq = this.nextSeq - 1;
      this.view = restore.view;
      this.snapView = restore.view;
      this.admitted = restore.admitted;
      this.succAt = restore.viewAt;
      this.offset = restore.offset;
      this.offsetSamples = restore.offsetSamples.slice(-5);
      if (restore.view) for (const [p, age] of Object.entries(restore.view.ages)) if (p !== this.me) this.heard[p] = restore.viewAt - age;
      // A restarted device listens first; a restarted host then resumes at epoch + 1.
      this.listenUntil = now + this.t.listen;
      this.restoredHost = restore.room?.host === this.me;
      // A question claims nothing, so it does not wait: whoever hosts the room now answers with its state.
      this.needNow = !!restore.room;
      // A guest of the running game comes in by the name again: their own seat may be free by now (§18.2).
      if (restore.room && !this.plays(this.me)) this.nameUntil = now + this.t.nameFor;
    }
  }

  /** The creator's device: host, admin and member 1 of a new room. */
  static create<G>(cfg: NodeConfig<G>, roomId: string, game: G, now: number): RoomNode<G> {
    const n = new RoomNode(cfg, now);
    n.room = {
      roomId,
      creator: cfg.me,
      epoch: 0,
      rev: 0,
      host: cfg.me,
      members: [cfg.me],
      kicked: [],
      open: true,
      kg: 0,
      admin: [genesis(roomId, cfg.me, cfg.signer)],
      acks: { [cfg.me]: 0 },
      lostHost: null,
      game,
    };
    n.isHost = true;
    n.offset = 0;
    n.dirtyAt = now;
    return n;
  }

  /* ───────────── Queries ───────────── */

  get joined(): boolean {
    return !!this.room && this.room.members.includes(this.me) && !this.room.kicked.includes(this.me);
  }

  /** Whole milliseconds, also when the host is an older version that counted fractions. */
  roomNow(now: number): number {
    return Math.round(now + (this.offset ?? 0));
  }

  persist(): Persisted<G> {
    return {
      // Never the private part: a holder's copy keeps only the box (sealed from the same secret).
      room: this.room && this.vault ? this.vault.strip(this.room) : this.room,
      nextSeq: this.nextSeq,
      // A private choice never goes to storage in plain text: only its place in the sequence. After a
      // restart it is sent empty (a no-op on the host) and the game's state-based resend follows.
      pending: this.vault ? this.pending.map((i) => (this.rules.privateKinds?.includes(i.kind) ? { ...i, data: null } : i)) : this.pending.slice(),
      view: this.view,
      admitted: this.admitted,
      viewAt: this.succAt,
      offset: this.offset,
      offsetSamples: this.offsetSamples.slice(),
      ...(this.vault ? { vault: this.vault.persist() } : {}),
    };
  }

  private save(): void {
    // The stored box must match the stored room: seal first.
    if (this.isHost) this.vaultSync(this.lastNow);
    this.onPersist?.(this.persist());
  }

  /** The latest time any input was given (the vault's header sync inside save()). */
  private lastNow = 0;

  /* ───────────── The vault ───────────── */

  private hostEnv(now: number): HostEnv {
    return {
      now,
      online: this.gameCtx(now).online,
      age: (p) => (p === this.me ? 0 : now - (this.heard[p] ?? -Infinity)),
    };
  }

  /** Host: bring the vault header up to date with the game (a changed header is a new revision). */
  private vaultSync(now: number): void {
    if (!this.vault || !this.isHost || !this.room) return;
    const r = this.vault.hostSync(this.room, this.hostEnv(now));
    if (r !== this.room) {
      this.room = { ...r, rev: this.room.rev + 1 };
      if (this.dirtyAt === null) this.dirtyAt = now;
    }
    if (this.vault.takeTooBig()) this.notice({ kind: 'too-big' });
  }

  /** The host cannot read its game (concept 10 §2.4.6). */
  private locked(): boolean {
    return !!this.vault && !!this.room && this.vault.locked(this.room);
  }

  /** The vault's messages (wraps, confirmations, slices) go out with the node's. */
  private withVault(out: Out<G>[]): Out<G>[] {
    if (this.vault) out.push(...this.vault.drain());
    return out;
  }

  /** A key holder ranks first in a takeover: from a header this device verified, never from a forged one. */
  private holder(p: Pid): boolean {
    if (!this.room) return false;
    return this.vault ? this.vault.holders(this.room).includes(p) : !!this.room.vault?.holders.includes(p);
  }

  /** The vault as the UI needs it: whether the room's header is trusted, and the holders. */
  vaultView(): { trusted: boolean; holders: Pid[] } | null {
    return this.vault && this.room ? this.vault.view(this.room) : null;
  }

  /**
   * How long this host of a vault game has heard nothing at all from any relay (its own echoes
   * included): a host whose subscriptions died while publishing still works. 0 otherwise.
   */
  deafFor(now: number): number {
    return this.vault && this.isHost ? Math.max(0, now - this.lastRecvAt) : 0;
  }

  /** The vault's state for the UI: this phone's slice and whether the game is locked. */
  vaultSlice(): { gid: string; srev: number; data: unknown } | null {
    return this.vault ? this.vault.slice() : null;
  }

  private notice(n: Notice): void {
    this.notices.push(n);
    if (this.notices.length > MAX_NOTICES) this.notices.shift();
  }

  private listening(now: number): boolean {
    return now < this.listenUntil;
  }

  /* ───────────── Inputs ───────────── */

  /** A local player action. `file`: something too big for the state that comes with it (./shelf.ts). */
  act(kind: string, data: unknown, now: number, file?: string): Out<G>[] {
    this.lastNow = now;
    // Its own device has it from the start: it shows it without the room, and can answer for it.
    if (file !== undefined) this.shelf?.put(file, now);
    const said = { kind, data, ...(file === undefined ? {} : { file }) };
    const last = this.pending[this.pending.length - 1];
    // Only the last one in the queue: what was done in between keeps its place.
    const again = last && this.sameMatter(last.kind, kind) && last.seq > (this.room?.acks[this.me] ?? 0);
    // On its way already, word for word (a card looked at once more before the host has answered): one more
    // message, and one more snapshot for everybody, would say nothing new.
    if (again && last.kind === kind && last.file === file && JSON.stringify(last.data) === JSON.stringify(data)) return this.tick(now);
    if (again && !this.isHost && last.seq > this.goneSeq) this.pending[this.pending.length - 1] = { pid: this.me, seq: last.seq, ...said };
    else this.pending.push({ pid: this.me, seq: this.nextSeq++, ...said });
    this.save();
    return this.tick(now);
  }

  /** Both say how one and the same thing is now (`GameRules.lastWins`). */
  private sameMatter(a: string, b: string): boolean {
    return !!this.rules.lastWins?.some((k) => (typeof k === 'string' ? k === a && k === b : k.includes(a) && k.includes(b)));
  }

  /** The admin hands the rights to `to`: an entry signed with this device's key, sent as an intent. */
  transferAdmin(to: Pid, now: number): Out<G>[] {
    if (!this.room) return [];
    const entry = transferEntry(this.room.roomId, this.room.admin, to, this.signer);
    return this.act('room:transfer', { entry }, now);
  }

  /** The host leaves (or the admin moved the host): hand the room to `to`, or the first in succession. */
  handOver(now: number, to?: Pid): Out<G>[] {
    if (!this.isHost || !this.room) return [];
    const target = to ?? this.successor(now) ?? this.computeView(now).succ[0];
    if (!target || target === this.me) return [];
    const ep = Math.max(this.room.epoch, this.handoverEp) + 1;
    this.handoverEp = ep;
    this.handover = { to: target, ep, at: now };
    return [this.snapOut(now), { topic: 'room', fanout: 'all', msg: { t: 'handover', from: this.me, ep, to: target } }];
  }

  /** Who takes the room best: heard within one heartbeat, and able to read a game with a vault. */
  private successor(now: number): Pid | null {
    const room = this.room!;
    const view = this.computeView(now);
    const vaultGame = !!room.vault && this.rules.secret?.gid(room.game) === room.vault.gid;
    return view.succ.find((p) => view.ages[p]! < this.t.phb + this.t.listen && (!vaultGame || this.holder(p))) ?? null;
  }

  /**
   * The host's app went to the background, where a phone stops it within seconds (§7.5): somebody who is
   * surely awake takes the room at once, so nobody waits for a silent host. Nobody like that: it stays.
   */
  stepAside(now: number): Out<G>[] {
    if (!this.isHost || !this.room || this.handover) return [];
    const to = this.successor(now);
    return to ? this.handOver(now, to) : [];
  }

  suspend(): void {
    this.suspended = true;
  }

  resume(now: number): Out<G>[] {
    this.suspended = false;
    this.listenUntil = now + this.t.listen;
    this.inGap = false;
    // Whoever hosts the room by now answers with its state; a host that nobody replaced hears nothing.
    this.needNow = !!this.room;
    // After listening, a host announces itself and a player reports in (all relays), so silences end early.
    if (this.isHost) {
      this.hostSince = now;
      this.markDirty(now);
    } else {
      this.announce = true;
    }
    return [];
  }

  /** What a closing page or a leaving player says (§18.3); null when nobody would miss this device. */
  goodbye(left: boolean): Out<G> | null {
    if (!this.joined) return null;
    return { topic: 'room', fanout: 'all', msg: { t: 'bye', from: this.me, ...(left ? { left } : {}) } };
  }

  receive(msg: Msg<G>, now: number): Out<G>[] {
    if (this.suspended) return [];
    this.lastNow = now;
    this.lastRecvAt = now;
    if (this.inGap) {
      this.inGap = false;
      this.listenUntil = Math.max(this.listenUntil, now + this.t.listen);
      if (this.isHost) {
        this.hostSince = now;
        this.markDirty(now);
      } else this.announce = true;
    }
    const before = this.heard[msg.from];
    // A question comes from a device that is back; anything else may have been on its way before the goodbye.
    if (msg.t === 'need' || msg.t === 'hello') delete this.leaving[msg.from];
    if (msg.from !== this.me && !this.isLeaving(msg.from, now) && (!this.room || this.room.members.includes(msg.from))) this.heard[msg.from] = now;
    const out: Out<G>[] = [];
    switch (msg.t) {
      case 'snap':
        this.onSnap(msg, now, out);
        break;
      case 'hb':
        this.onHb(msg, now, out);
        break;
      case 'phb':
        if (this.isHost && this.room && msg.ep === this.room.epoch) this.memberRev[msg.from] = msg.rev;
        this.peerState[msg.from] = [msg.ep, msg.rev];
        // A member who heard the host more recently than we did keeps us from claiming.
        if (!this.isHost && this.room && msg.ep === this.room.epoch && msg.seen >= 0) {
          this.peerHostAt = Math.max(this.peerHostAt, now - Math.min(msg.seen, NEVER));
        }
        break;
      case 'hello':
        this.onHello(msg, now, out);
        break;
      case 'need':
        if (this.isHost && this.room && msg.from !== this.me) {
          if (msg.ep === this.room.epoch) this.memberRev[msg.from] = msg.rev;
          if (!this.listening(now) && now - this.lastNeedAt >= this.t.needMinGap) {
            this.lastNeedAt = now;
            out.push(this.snapOut(now));
          }
          // The slices go with the snapshot (a member that missed them asks with `need`).
          if (!this.listening(now)) this.vault?.onNeed(this.room, now);
        }
        break;
      case 'vkey':
      case 'vack':
      case 'slices':
        if (this.vault && this.room && msg.from !== this.me && this.room.members.includes(msg.from) && !this.room.kicked.includes(msg.from)) this.vault.receive(msg, this.room, this.isHost, now);
        break;
      case 'files':
        this.shelf?.receive(msg.f, now);
        break;
      case 'want':
        this.onWant(msg, now);
        break;
      case 'intent':
        if (this.isHost && !this.listening(now) && msg.intent.pid === msg.from) this.apply(msg.intent, now);
        break;
      case 'claim':
        this.onClaim(msg, now, out);
        break;
      case 'ping':
        // Somebody of this player's name is at the door: any word shows that the seat is taken.
        if (msg.to === this.me && !this.isHost && this.joined && this.room && msg.from === this.room.host) {
          this.lastPhbAt = now;
          out.push({ topic: 'inbox', fanout: 'all', msg: { t: 'phb', from: this.me, ep: this.room.epoch, rev: this.room.rev, watch: false, seen: Math.min(this.hostSilence(now), NEVER) } });
        }
        break;
      case 'bye':
        this.onBye(msg, before, now);
        break;
      case 'veto':
        if (this.claim && msg.ep < this.claim.ep) {
          this.claim = null;
          this.claimBlockedUntil = now + this.t.vetoBlock;
        }
        if (this.seenClaim && msg.ep < this.seenClaim.ep) this.seenClaim = null;
        break;
      case 'handover':
        if (this.room && msg.from === this.room.host && msg.ep > this.room.epoch && msg.to === this.me && this.joined) {
          this.becomeHost(msg.ep, now, false);
          out.push(this.snapOut(now));
        }
        break;
    }
    if (this.isHost && this.room?.lostHost && msg.from === this.room.lostHost) {
      this.room = { ...this.room, lostHost: null, rev: this.room.rev + 1 };
      this.markDirty(now);
    }
    if (!this.listening(now)) out.push(...this.flush(now));
    return this.withVault(out);
  }

  /** Timers. Call often (the app: every 250 ms and on resume). */
  tick(now: number): Out<G>[] {
    if (this.suspended) return [];
    this.lastNow = now;
    if (now - this.lastRecvAt >= this.t.gap) this.inGap = true;
    // Put away and called back time after time, one question answers for all of them.
    if (this.needNow && this.room && now - this.lastNeedSentAt >= this.t.needMinGap) {
      // Before the listening is over (§18.1): asking is not speaking for the room.
      this.needNow = false;
      this.lastNeedSentAt = now;
      return [{ topic: 'inbox', fanout: 'all', msg: { t: 'need', from: this.me, ep: this.room.epoch, rev: this.room.rev } }];
    }
    if (this.listening(now)) return [];
    const out: Out<G>[] = [];
    if (this.restoredHost) {
      this.restoredHost = false;
      // Nobody took over while we were gone: continue as host, but at a new epoch, so members accept
      // our (possibly older) state and re-send whatever it does not ack.
      if (this.room?.host === this.me && this.joined) this.becomeHost(this.room.epoch + 1, now, false);
    }
    if (!this.joined) {
      // The seat is with another device of this player: only the name and the code bring it back.
      if (this.room?.moved?.[this.me] !== undefined) return out;
      if (now - this.lastHelloAt >= this.t.helloEvery) {
        this.lastHelloAt = now;
        out.push({ topic: 'inbox', fanout: 'all', msg: { t: 'hello', from: this.me, ep: this.room?.epoch ?? -1, rev: this.room?.rev ?? -1, known: this.admitted } });
      }
      return out;
    }
    // A deaf host of a vault game (it hears nothing, not even its own echoes, for `deafStepDown`) stops
    // publishing: its heartbeats would hold off a takeover while it cannot hear one intent. A key
    // holder then takes over; this device follows again as soon as it hears anything.
    if (this.isHost && this.vault && now - this.lastRecvAt >= this.t.deafStepDown) return [];
    if (this.isHost) this.hostTick(now, out);
    else {
      if (this.needLater) this.needOut(now, out);
      this.playerTick(now, out);
      if (this.vault && this.room && !this.isHost) this.vault.memberTick(this.room, now, this.hostHeardAt);
      this.shelfTick(now, out);
    }
    out.push(...this.flush(now));
    return this.withVault(out);
  }

  /* ───────────── Host ───────────── */

  private markDirty(now: number): void {
    if (this.dirtyAt === null) this.dirtyAt = now;
  }

  /**
   * When the change goes out. The first one after a pause leaves at once, so a tap is on every phone as
   * soon as the network allows; the ones right behind it are gathered. A game in a quiet step (a night
   * of picks) gets one snapshot per burst, never one per pick.
   */
  private snapDueAt(): number {
    const at = this.dirtyAt!;
    if (this.rules.quiet?.(this.room!.game)) return Math.max(at + this.t.quietCoalesce, this.snapPace.freeAt());
    return Math.max(at, Math.min(at + this.t.coalesce, this.lastSnapAt + this.t.lead), this.snapPace.freeAt());
  }

  /**
   * How long until this host's changed state is due to be published (the caller then ticks), null when
   * there is nothing to publish or this device may not speak now.
   */
  snapWait(now: number): number | null {
    if (!this.isHost || !this.room || this.dirtyAt === null || this.suspended || this.listening(now)) return null;
    return Math.max(0, this.snapDueAt() - now);
  }

  private computeView(now: number): View {
    const room = this.room!;
    const head = chainHead(room.admin);
    const ages: Record<Pid, number> = {};
    for (const p of room.members) ages[p] = p === this.me ? 0 : Math.min(NEVER, now - (this.heard[p] ?? -NEVER));
    const others = room.members.filter((p) => p !== this.me && !room.kicked.includes(p));
    const online = others.filter((p) => ages[p]! < this.t.online);
    const succ = [...online.filter((p) => p === head), ...online.filter((p) => p !== head)];
    // Durable = every member reported a revision at least this high, so any future host starts from
    // a state that contains the ack. Members who seem to have left count too: one may come back and
    // be elected with its old state (the chaos test found exactly that). Memory stays bounded by
    // MAX_PENDING instead.
    let stable = room.rev;
    for (const p of others) stable = Math.min(stable, this.memberRev[p] ?? -1);
    return { succ, ages, stable };
  }

  private snapOut(now: number, fanout: 'all' | 'one' = 'all'): Out<G> {
    this.vaultSync(now);
    const room = this.room!;
    this.view = this.computeView(now);
    this.snapView = this.view;
    this.succAt = now;
    this.lastSnapAt = now;
    this.snapPace.take(now);
    this.owed = fanout === 'one';
    this.dirtyAt = null;
    this.recordAck(room.epoch, room.host, room.rev, room.acks[this.me] ?? 0);
    this.save();
    return {
      topic: 'room',
      fanout,
      // The private part never leaves the device: the vault header carries it sealed.
      msg: { t: 'snap', from: this.me, ep: room.epoch, rev: room.rev, hostNow: this.roomNow(now), state: this.vault ? this.vault.strip(room) : room, view: this.view },
    };
  }

  private hostTick(now: number, out: Out<G>[]): void {
    const room = this.room!;
    if (this.handover) {
      if (now - this.handover.at < this.t.handoverTimeout) return;
      // The target never took over: try the next member in succession.
      const view = this.computeView(now);
      const next = view.succ.find((p) => p !== this.handover!.to);
      this.handover = null;
      if (next) {
        out.push(...this.handOver(now, next));
        return;
      }
    }
    this.applyOwn(now);
    // A locked game stands still (concept 10 §2.4.6): no deadline moves while nobody can read it.
    // Nor does a vault game whose host hears nothing (a gap): its progress alone would be private
    // to the holders and later win over what the room saw (a night resolved without anyone's forms).
    if (this.rules.tick && !this.locked() && !(this.vault && this.inGap)) {
      const g = this.rules.tick(this.room!.game, this.gameCtx(now));
      if (g !== room.game) {
        this.room = { ...this.room!, game: g, rev: this.room!.rev + 1 };
        this.markDirty(now);
      }
    }
    if (this.pendingHandoverTo && this.dirtyAt === null) {
      const to = this.pendingHandoverTo;
      this.pendingHandoverTo = null;
      out.push(...this.handOver(now, to));
      return;
    }
    this.vaultSync(now);
    if (this.vault && this.room) this.vault.hostTick(this.room, this.hostEnv(now));
    this.guestTick(now, out);
    // Before the state that names them.
    this.shelfTick(now, out);
    // One after another without a pause: a relay in rotation carries each, and the last one goes to all.
    if (this.dirtyAt !== null && now >= this.snapDueAt()) out.push(this.snapOut(now, this.snapPace.busy(now) ? 'one' : 'all'));
    else if (now - this.lastSnapAt >= (this.owed ? this.t.pace : this.t.snapEvery)) out.push(this.snapOut(now));
    else if (this.hbSoon || now - Math.max(this.lastSnapAt, this.lastHbAt) >= this.t.hostHb) {
      this.hbSoon = false;
      this.lastHbAt = now;
      this.view = this.computeView(now);
      this.succAt = now;
      out.push({ topic: 'room', fanout: 'one', msg: { t: 'hb', from: this.me, ep: this.room!.epoch, rev: this.room!.rev, hostNow: this.roomNow(now), view: this.view } });
    }
    this.prune();
  }

  /** The host's own intents go through the same queue and are applied locally. */
  private applyOwn(now: number): void {
    for (const i of this.pending) {
      const ack = this.room!.acks[this.me] ?? 0;
      if (i.seq === ack + 1) this.apply(i, now);
    }
  }

  private apply(i: Intent, now: number): void {
    const room = this.room!;
    if (this.handover || !room.members.includes(i.pid) || room.kicked.includes(i.pid)) return;
    if (!Number.isSafeInteger(i.seq) || i.seq < 1) return;
    const ack = room.acks[i.pid] ?? 0;
    if (i.seq <= ack) {
      // A resend: the sender has not seen its ack yet.
      this.markDirty(now);
      return;
    }
    if (i.seq !== ack + 1) return;
    // Admin rights from the last published snapshot's view: what every member can recompute.
    const view = this.snapView ?? this.computeView(now);
    let next: RoomState<G> = room;
    if (i.kind.startsWith('room:')) next = this.applyRoom(room, i, view);
    else {
      // Locked: game intents are acked as no-ops, never deferred (that would stall the seq chain);
      // the game's own exits (its name, ending without the reveal) still pass (concept 10 §2.4.6).
      const locked = this.locked();
      let intent: Intent | null = i;
      if (locked && !this.rules.secret?.pass.includes(i.kind)) intent = null;
      // A private choice arrives sealed to its seat's key: opened here, so `apply` stays pure.
      else if (this.vault && i.pid !== this.me && this.rules.privateKinds?.includes(i.kind)) intent = this.vault.openIntent(i, room);
      const file = i.file !== undefined ? this.shelf?.put(i.file, now) : null;
      if (intent) next = { ...room, game: this.rules.apply(room.game, intent, { admin: isAdmin(room, view, i.pid, this.t), ...this.gameCtx(now), ...(file ? { file } : {}) }) };
    }
    this.room = { ...next, acks: { ...next.acks, [i.pid]: i.seq }, rev: room.rev + 1 };
    // An admitted joiner counts as heard now (its hello was), not as offline until its first beat.
    for (const p of next.members) if (!room.members.includes(p)) this.heard[p] = now;
    this.markDirty(now);
  }

  /** What a game's transitions are told besides the sender's rights. */
  private gameCtx(now: number) {
    const room = this.room!;
    const online = this.activeMembers().filter((p) => p === this.me || now - (this.heard[p] ?? -Infinity) < this.t.online);
    const base = { now: this.roomNow(now), members: this.activeMembers(), roster: room.members.slice(), online, random: this.random, hostSince: this.roomNow(this.hostSince) };
    if (!this.vault) return base;
    return { ...base, locked: this.vault.locked(room), vault: { durable: this.durable(online) } };
  }

  /**
   * The deal is durable (concept 10 §2.4.7): a standby confirmed the game key with a box that holds
   * the deal, and every ONLINE member reported a revision that contains it (offline members never
   * block it; `view.stable` would).
   */
  private durable(online: readonly Pid[]): boolean {
    const room = this.room!;
    const h = room.vault;
    if (!this.vault || !h || !this.vault.standbyReady(room)) return false;
    return online.every((p) => p === this.me || (this.memberRev[p] ?? -1) >= h.dr);
  }

  /** The members the host counts as online now (the host itself included); [] on a player. */
  onlineMembers(now: number): Pid[] {
    return this.isHost && this.room ? this.gameCtx(now).online : [];
  }

  /**
   * The last snapshot could not be sent (too big for the wire): try again after `ms` instead of
   * dropping the change (the session raises a notice). A no-op on a player.
   */
  retryLater(now: number, ms: number): void {
    if (!this.isHost || !this.room) return;
    this.dirtyAt = Math.max(this.dirtyAt ?? -Infinity, now + ms - this.t.coalesce);
  }

  private applyRoom(room: RoomState<G>, i: Intent, view: View): RoomState<G> {
    const admin = isAdmin(room, view, i.pid, this.t);
    const d = (i.data ?? {}) as Record<string, unknown>;
    switch (i.kind) {
      case 'room:transfer': {
        // Only the chain head itself, with an entry it signed.
        if (chainHead(room.admin) !== i.pid) return room;
        const e = d.entry as { n: number; to: Pid; sig: string } | undefined;
        if (!e || e.n !== room.admin.length || !room.members.includes(e.to) || room.kicked.includes(e.to)) return room;
        const chain = [...room.admin, { n: e.n, to: e.to, sig: e.sig }];
        return verifyChain(chain, room.roomId, room.creator, this.verifier) ? { ...room, admin: chain } : room;
      }
      case 'room:kick': {
        const p = d.pid as Pid;
        if (!admin || typeof p !== 'string' || p === room.host || p === chainHead(room.admin) || room.kicked.includes(p)) return room;
        return { ...room, kicked: [...room.kicked, p], kg: room.kg + 1 };
      }
      case 'room:lock':
        return admin ? { ...room, open: false } : room;
      case 'room:open': {
        // Open again (a new game in the lobby): whoever is waiting comes in.
        if (!admin) return room;
        let r: RoomState<G> = { ...room, open: true };
        for (const a of room.asks ?? []) r = this.admit(r, a.pid);
        return { ...r, asks: [] };
      }
      case 'room:admit': {
        const p = d.pid as Pid;
        if (!admin || typeof p !== 'string' || !(room.asks ?? []).some((a) => a.pid === p)) return room;
        return { ...this.admit(room, p), asks: (room.asks ?? []).filter((a) => a.pid !== p) };
      }
      case 'room:deny': {
        // «Ні»: the device is turned away for this room's life (it never had the key: no rekey).
        const p = d.pid as Pid;
        if (!admin || typeof p !== 'string' || !(room.asks ?? []).some((a) => a.pid === p)) return room;
        return { ...room, asks: (room.asks ?? []).filter((a) => a.pid !== p), kicked: room.kicked.includes(p) ? room.kicked : [...room.kicked, p] };
      }
      case 'room:host': {
        const to = d.to as Pid;
        // While a game with a vault runs, the host moves only to a key holder (concept 10 §2.4.6).
        const vaultGame = !!room.vault && this.rules.secret?.gid(room.game) === room.vault.gid;
        if (vaultGame && !(this.vault ? this.vault.holders(room) : room.vault!.holders).includes(to)) return room;
        if (admin && typeof to === 'string' && to !== this.me && room.members.includes(to) && !room.kicked.includes(to)) this.pendingHandoverTo = to;
        return room;
      }
      default:
        return room;
    }
  }

  /** Add a member (bounded by `maxMembers`); unchanged when full or already in. */
  private admit(room: RoomState<G>, p: Pid): RoomState<G> {
    if (room.members.includes(p) || room.kicked.includes(p)) return room;
    const active = room.members.filter((x) => !room.kicked.includes(x)).length;
    if (active >= this.maxMembers) return room;
    return { ...room, members: [...room.members, p], acks: { ...room.acks, [p]: room.acks[p] ?? 0 } };
  }

  /* ───────────── A player who comes back with another device (§18.2) ───────────── */

  /** The members this name may mean, the likeliest first: whom everybody sees under it, then «… 2», «… 3». */
  private membersNamed(room: RoomState<G>, name: string): Pid[] {
    const key = dedupeKey(cleanLine(name, ASK_NAME_MAX));
    if (!key || !this.rules.nameOf) return [];
    const members = this.activeMembers();
    const called = members.map((p) => [p, dedupeKey(this.rules.nameOf!(room.game, p, room.members, members))] as const);
    const first = called.find(([, k]) => k === key);
    if (!first) return [];
    // The room called the second Тарас «Тарас 2», but what that player types is «Тарас».
    return [first[0], ...called.filter(([, k]) => k.startsWith(`${key} `) && /^\d+$/.test(k.slice(key.length + 1))).map(([p]) => p)];
  }

  /** The question about the seat that this joining device may mean; null when too many are being looked into. */
  private question(from: Pid, now: number): { at: number; until: number } | null {
    for (const [p, q] of Object.entries(this.seeking)) if (q.until <= now && now - q.at >= this.t.pingFor) delete this.seeking[p];
    if (!this.seeking[from] && Object.keys(this.seeking).length >= MAX_ASKS) return null;
    return (this.seeking[from] ??= { at: now, until: -Infinity });
  }

  /** Is this member away? Asked `since` then; the answer may take a ping (`wait`). */
  private isAway(p: Pid, since: number, now: number, out: Out<G>[]): 'away' | 'here' | 'wait' {
    if (p === this.me) return 'here';
    const at = this.heard[p] ?? -Infinity;
    const age = now - at;
    if (age >= this.t.online) return 'away';
    if (at > since) return 'here';
    if (now - since >= this.t.pingWait && age >= this.t.pingAge) return 'away';
    // Asked again with every hello of the newcomer: one lost question must not cost a player the seat.
    out.push({ topic: 'room', fanout: 'all', msg: { t: 'ping', from: this.me, to: p } });
    return 'wait';
  }

  private plays(p: Pid): boolean {
    return !!this.rules.plays?.(this.room!.game, p, this.room!.members);
  }

  /**
   * A player tried another device while the old one still answered, and was let in as a guest. Now they come
   * in once more by the name: the room looks again whether their own seat is free.
   */
  private guestAsks(from: Pid, name: string | undefined, now: number): void {
    if (!name || this.guests[from] || this.plays(from)) return;
    const seats = this.membersNamed(this.room!, name).filter((p) => p !== from && this.plays(p));
    if (seats.length) this.guests[from] = { at: now, seats, next: now };
  }

  /** This device has come back as a guest of the running game: whoever hosts the room hears what its player is called. */
  private sayName(now: number, out: Out<G>[]): void {
    const room = this.room!;
    if (now >= this.nameUntil || this.plays(this.me)) return;
    // Nobody hosts the room (the old phone may have been the host): whoever does it next hears the name too.
    if (!this.isHost && this.hostSilence(now) >= this.t.hostAway) this.nameUntil = Math.max(this.nameUntil, now + this.t.hostAway);
    if (room.host === this.namedTo) return;
    this.namedTo = room.host;
    if (this.isHost) this.guestAsks(this.me, this.myName?.(), now);
    else out.push({ topic: 'inbox', fanout: 'all', msg: { t: 'hello', from: this.me, ep: room.epoch, rev: room.rev, known: false } });
  }

  private guestTick(now: number, out: Out<G>[]): void {
    this.sayName(now, out);
    for (const [from, q] of Object.entries(this.guests)) {
      const asks: Out<G>[] = [];
      const [seat, state] = q.seats.filter((p) => this.plays(p)).map((p) => [p, this.isAway(p, q.at, now, asks)] as const).find(([, x]) => x !== 'here') ?? [];
      if (seat && state === 'wait' && !this.plays(from)) {
        if (now < q.next) continue;
        q.next = now + this.t.helloEvery;
        out.push(...asks);
        continue;
      }
      delete this.guests[from];
      if (seat && !this.plays(from) && this.room!.members.includes(from) && !this.room!.kicked.includes(from)) this.takeSeat(seat, from, now);
    }
  }

  /**
   * The seat of `old` goes on with the device `next`: the same place in the list, so every index holds. A
   * `next` who was here as a guest changes places with it.
   */
  private takeSeat(old: Pid, next: Pid, now: number): void {
    const room = this.room!;
    const guest = room.members.includes(next);
    const { [next]: _, ...rest } = room.moved ?? {};
    const moved = Object.fromEntries([...Object.entries(rest), [old, next]].slice(-MAX_MOVED));
    this.room = {
      ...room,
      members: room.members.map((p) => (p === old ? next : p === next ? old : p)),
      // The old device's count stays: should it take the seat back, it goes on from there.
      acks: { ...room.acks, [next]: room.acks[next] ?? 0 },
      asks: (room.asks ?? []).filter((a) => a.pid !== next),
      lostHost: room.lostHost === old ? null : room.lostHost,
      moved,
      game: this.rules.moveSeat ? this.rules.moveSeat(room.game, old, next) : room.game,
      rev: room.rev + 1,
    };
    delete this.seeking[next];
    if (!guest) {
      delete this.heard[old];
      delete this.memberRev[old];
      this.heard[next] = now;
    }
    if (next !== this.me) this.notice({ kind: 'returned', pid: next });
    this.markDirty(now);
  }

  /** The host is finding out whether this joining device may take its player's seat (the session tells it so). */
  isSeeking(pid: Pid, now: number): boolean {
    return (this.seeking[pid]?.until ?? -Infinity) > now;
  }

  /** The first member in the succession answers a joiner while the host is silent (§18.2). */
  answersForHost(now: number): boolean {
    if (!this.room || this.isHost || !this.joined || this.hostSilence(now) < this.t.hostAway) return false;
    const succ = this.view?.succ.length ? this.view.succ : this.fallbackSucc();
    return succ.find((p) => p === this.me || now - (this.heard[p] ?? -Infinity) < this.t.online) === this.me;
  }

  private isLeaving(p: Pid, now: number): boolean {
    return now < (this.leaving[p] ?? -Infinity);
  }

  private onBye(msg: Extract<Msg<G>, { t: 'bye' }>, before: number | undefined, now: number): void {
    const room = this.room;
    if (!room || msg.from === this.me || !room.members.includes(msg.from)) return;
    this.leaving[msg.from] = now + this.t.byeLate;
    if (msg.from === room.host) {
      if (this.isHost) return;
      // The others need not wait out the whole silence: whoever hosts next does it at a new epoch.
      // A host that leaves with the button names the next one itself (§7.4), so there is time for that too.
      const at = now - (this.t.takeover - this.t.byeHost);
      this.hostHeardAt = Math.min(this.hostHeardAt, at);
      this.peerHostAt = Math.min(this.peerHostAt, at);
      this.heard[msg.from] = Math.min(before ?? now, now - (this.t.online - this.t.byeGrace));
      return;
    }
    this.heard[msg.from] = msg.left ? -Infinity : Math.min(before ?? now, now - (this.t.online - this.t.byeGrace));
    if (this.isHost) this.hbSoon = true;
  }

  /** A device waits for the admin's approval to join this closed room (the session tells it so). */
  isAsking(pid: Pid): boolean {
    return !!this.room?.asks?.some((a) => a.pid === pid);
  }

  /** The room this device hosts has as many players as the game takes, and this one is not among them (the session says so). */
  hasNoPlace(pid: Pid): boolean {
    const room = this.room;
    return !!room && this.isHost && !room.members.includes(pid) && room.members.filter((p) => !room.kicked.includes(p)).length >= this.maxMembers;
  }

  private onHello(msg: Extract<Msg<G>, { t: 'hello' }>, now: number, out: Out<G>[]): void {
    if (!this.isHost || !this.room || this.listening(now)) return;
    const room = this.room;
    if (room.kicked.includes(msg.from)) return;
    if (!room.members.includes(msg.from)) {
      // The nickname of somebody who is away: their seat goes on with this device (§18.2).
      const named = msg.n ? this.membersNamed(room, msg.n) : [];
      if (named.length) {
        const q = this.question(msg.from, now);
        if (!q) return;
        // In this order: a «Тарас 2» whom an earlier try has left behind is no seat for somebody whose own may
        // be free in a moment.
        const [seat, state] = named.map((p) => [p, this.isAway(p, q.at, now, out)] as const).find(([, x]) => x !== 'here') ?? [];
        if (seat && state === 'away') return this.takeSeat(seat, msg.from, now);
        q.until = seat ? now + 2 * this.t.helloEvery : -Infinity;
        if (seat) return;
      }
      if (this.hasNoPlace(msg.from)) return;
      // Closed rooms re-admit only devices that were admitted before (the session proves it by the
      // room key); `seq` acks start at 0 again and the device re-sends what this state lacks.
      // A new device waits for the admin's «Пустити» instead (concept 10 §7).
      if (!room.open && !msg.known) {
        const asks = room.asks ?? [];
        if (asks.some((a) => a.pid === msg.from) || asks.length >= MAX_ASKS) return;
        this.room = { ...room, asks: [...asks, { pid: msg.from, name: cleanLine(msg.n, ASK_NAME_MAX) }], rev: room.rev + 1 };
        this.markDirty(now);
        return;
      }
      this.room = { ...room, members: [...room.members, msg.from], acks: { ...room.acks, [msg.from]: room.acks[msg.from] ?? 0 }, rev: room.rev + 1 };
      // Its hello is the first thing we heard from it: without this a newcomer showed as offline
      // until its first heartbeat.
      this.heard[msg.from] = now;
      this.markDirty(now);
      return;
    }
    this.guestAsks(msg.from, msg.n, now);
    if (now - this.lastNeedAt >= this.t.needMinGap) {
      this.lastNeedAt = now;
      out.push(this.snapOut(now));
    }
  }

  /* ───────────── Player ───────────── */

  private playerTick(now: number, out: Out<G>[]): void {
    const room = this.room!;
    this.sayName(now, out);
    const silence = now - this.hostHeardAt;
    // Takeover waits for the group's freshest contact with the host, not just ours.
    const groupSilence = now - Math.max(this.hostHeardAt, this.peerHostAt);
    const watch = silence >= this.t.watchAfter;
    // One report for a flurry of returns; a demoted host tells its former members at once.
    const report = this.announce && (this.announceRoom || now - this.lastReportAt >= this.t.needMinGap);
    if (report || now - this.lastPhbAt >= (watch ? this.t.watchPhb : this.t.phb)) {
      this.lastPhbAt = now;
      if (this.announce) this.lastReportAt = now;
      // In a quiet step (a night of picks, concept 10 §12) a report after a gap goes to one relay in
      // rotation: every phone hits the same gap when the host falls silent, and 16 reports on every
      // relay would eat the write budget. A demoted host still tells everyone on every relay.
      const fanout = this.announce && (this.announceRoom || !this.quietGame()) ? 'all' : 'one';
      const topic = watch || this.announceRoom ? 'room' : 'inbox';
      this.announce = false;
      this.announceRoom = false;
      out.push({ topic, fanout, msg: { t: 'phb', from: this.me, ep: room.epoch, rev: room.rev, watch, seen: Math.min(silence, NEVER) } });
    }
    if (this.seenClaim && now - this.seenClaim.at >= this.t.claimForget) this.seenClaim = null;
    // A non-holder hosts a game this device holds (lost holders, or a hijack): take it back at a
    // higher epoch from the own latest state (concept 10 §2.4.6, the I4 path used legitimately).
    if (this.vault && !this.claim && this.vault.shouldReclaim(room, now)) {
      this.becomeHost(room.epoch + 1, now, false);
      out.push(this.snapOut(now));
      return;
    }
    // Two missed heartbeats: ask for a snapshot (all relays), so one lost beat never adds up to a takeover.
    if (silence >= 2 * this.t.hostHb && !watch && now - this.lastNeedSentAt >= this.t.needRetry) this.needOut(now, out);

    if (this.claim) {
      if (now - this.claim.at >= this.t.claimWindow) {
        const ep = this.claim.ep;
        this.claim = null;
        this.becomeHost(ep, now, true);
        out.push(this.snapOut(now));
      }
      return;
    }
    if (groupSilence < this.t.takeover || now < this.claimBlockedUntil) return;
    if (this.seenClaim && this.seenClaim.ep > room.epoch) return;
    const succ = this.view?.succ.length ? this.view.succ : this.fallbackSucc();
    if (!succ.includes(this.me)) return;
    const alive = (p: Pid) => p === this.me || now - (this.heard[p] ?? -Infinity) < this.t.healthy;
    const healthy = Object.entries(this.heard).some(([p, at]) => p !== this.me && p !== room.host && now - at < this.t.healthy);
    if (!healthy) return;
    // Fresher state first (a takeover from an older copy loses less), then succession order.
    const state = (p: Pid): [number, number] => (p === this.me ? [room.epoch, room.rev] : this.peerState[p] ?? [-1, -1]);
    // Key holders first (concept 10 §2.4.5), then fresher state, then succession order.
    const order = succ.filter(alive).map((p, i) => ({ p, i, h: this.holder(p) ? 1 : 0, s: state(p) }));
    order.sort((a, b) => b.h - a.h || b.s[0] - a.s[0] || b.s[1] - a.s[1] || a.i - b.i);
    const rank = order.findIndex((x) => x.p === this.me);
    if (groupSilence < this.t.takeover + rank * this.t.stagger) return;
    const h = this.holder(this.me);
    this.claim = { from: this.me, ep: room.epoch + 1, rev: room.rev, rank, h, at: now };
    out.push({ topic: 'room', fanout: 'all', msg: { t: 'claim', from: this.me, ep: this.claim.ep, rev: room.rev, rank, ...(this.vault ? { h } : {}) } });
  }

  private activeMembers(): Pid[] {
    const room = this.room!;
    return room.members.filter((p) => !room.kicked.includes(p));
  }

  /** Succession without a view (never received one): key holders, then the admin, then join order, without the host. */
  private fallbackSucc(): Pid[] {
    const room = this.room!;
    const head = chainHead(room.admin);
    const m = room.members.filter((p) => p !== room.host && !room.kicked.includes(p));
    const order = [...m.filter((p) => p === head), ...m.filter((p) => p !== head)];
    return [...order.filter((p) => this.holder(p)), ...order.filter((p) => !this.holder(p))];
  }

  private becomeHost(ep: number, now: number, takeover: boolean): void {
    // A holder continues from the latest full game it holds (the private part is never in the room it followed).
    if (this.vault) this.room = this.vault.hostRoom(this.room!);
    const room = this.room!;
    const old = room.host;
    this.room = { ...room, epoch: ep, rev: room.rev + 1, host: this.me, lostHost: takeover ? old : room.lostHost };
    this.isHost = true;
    this.hostSince = now;
    // A new host has not heard most members directly (their heartbeats went to the old host's
    // inbox): start from the last view, and assume members it knows nothing about are online until
    // one heartbeat period has passed.
    for (const p of room.members) {
      if (p === this.me) continue;
      const fromView = this.view?.ages[p] !== undefined ? this.succAt - this.view.ages[p]! : now;
      if (p === old && takeover) this.heard[p] = Math.min(this.heard[p] ?? fromView, fromView);
      else this.heard[p] = Math.max(this.heard[p] ?? -Infinity, fromView);
    }
    this.memberRev = {};
    this.ackHist = [];
    this.seenClaim = null;
    this.handover = null;
    this.lastHbAt = now;
    // Room time is the creator's clock; any member that got a snapshot has samples of it.
    if (this.offset === null) this.offset = 0;
    this.notice({ kind: 'became-host' });
    this.markDirty(now);
  }

  private onClaim(msg: Extract<Msg<G>, { t: 'claim' }>, now: number, out: Out<G>[]): void {
    const room = this.room;
    if (!room || msg.from === this.me) return;
    if (msg.ep <= room.epoch) {
      // The claimant missed a takeover: the host shows it the current epoch.
      if (this.isHost && !this.listening(now)) out.push(this.snapOut(now));
      return;
    }
    if (this.isHost) {
      // Alive: answer at once so the claimant aborts, even while listening after a gap (a claim is not
      // a newer epoch yet; vetoing it publishes nothing stale).
      {
        this.lastHbAt = now;
        this.view = this.computeView(now);
        out.push({ topic: 'room', fanout: 'all', msg: { t: 'veto', from: this.me, ep: room.epoch } });
        out.push({ topic: 'room', fanout: 'all', msg: { t: 'hb', from: this.me, ep: room.epoch, rev: room.rev, hostNow: this.roomNow(now), view: this.view } });
      }
      return;
    }
    const succFresh = now - this.succAt < this.t.actingAdmin;
    const inSucc = (this.view?.succ ?? []).includes(msg.from);
    if (now - this.hostHeardAt < this.t.stickiness || (succFresh && !inSucc)) {
      if (!this.listening(now)) out.push({ topic: 'room', fanout: 'all', msg: { t: 'veto', from: this.me, ep: room.epoch } });
      return;
    }
    // The holder flag from the public header where there is one (a claim cannot lie its way up).
    const h = this.vault ? this.vault.holders(room).includes(msg.from) : room.vault ? room.vault.holders.includes(msg.from) : !!msg.h;
    const c: Claim = { from: msg.from, ep: msg.ep, rev: msg.rev, rank: msg.rank, h, at: now };
    if (!this.seenClaim || c.ep > this.seenClaim.ep || (c.ep === this.seenClaim.ep && better(c, this.seenClaim))) this.seenClaim = c;
    if (this.claim && c.ep >= this.claim.ep && (c.ep > this.claim.ep || better(c, this.claim))) this.claim = null;
  }

  /* ───────────── Snapshots and heartbeats ───────────── */

  /** Accept snapshots and heartbeats only from the host of the highest epoch (fencing). */
  private fence(from: Pid, ep: number): 'same' | 'newer' | 'reject' {
    const room = this.room!;
    if (ep < room.epoch) return 'reject';
    if (ep === room.epoch) {
      if (from === room.host) return 'same';
      // Two hosts at one epoch (rare double claim): the lower pid wins, deterministically.
      return from < room.host ? 'newer' : 'reject';
    }
    return room.members.includes(from) && !room.kicked.includes(from) ? 'newer' : 'reject';
  }

  private onSnap(msg: Extract<Msg<G>, { t: 'snap' }>, now: number, out: Out<G>[]): void {
    const s = msg.state;
    if (s.host !== msg.from || s.epoch !== msg.ep || s.rev !== msg.rev) return;
    if (msg.from === this.me) return;
    if (!this.room) {
      if (!verifyChain(s.admin, s.roomId, s.creator, this.verifier)) return;
      this.adopt(msg, now);
      return;
    }
    if (s.roomId !== this.room.roomId || s.creator !== this.room.creator) return;
    if (!verifyChain(s.admin, s.roomId, s.creator, this.verifier)) return;
    const f = this.fence(msg.from, msg.ep);
    // Within one epoch the host may only add to the chain. Across epochs the newer state wins even
    // with a shorter (or forked) chain: a transfer made on the losing side of a partition is still
    // a pending intent of its admin and is applied again by the new host.
    if (f === 'same' && !chainExtends(this.room.admin, s.admin)) return;
    // Limit (§5.3, the security review's I4): a current member could send a higher-epoch snapshot
    // and become host while the host is alive. Requiring evidence (a seen claim, another member's
    // report) let a lone stale host and the real one each hold their side forever in the chaos
    // test, so the newer epoch wins as in Raft. Kicked players cannot do this (the room is rekeyed);
    // members already hold every role under the friendly trust model.
    if (f === 'reject') {
      this.answerStale(msg.ep, now, out);
      return;
    }
    // This device is up to date with a living host: nothing is left to listen for (§18.1).
    if (!this.isHost) this.listenUntil = Math.min(this.listenUntil, now);
    if (f === 'same') {
      if (!this.isLeaving(msg.from, now)) this.hostHeardAt = now;
      this.sampleOffset(msg.hostNow, now);
      this.view = msg.view;
      this.snapView = msg.view;
      this.succAt = now;
      if (msg.rev <= this.room.rev) {
        this.prune();
        return;
      }
    }
    this.adopt(msg, now);
  }

  private adopt(msg: Extract<Msg<G>, { t: 'snap' }>, now: number): void {
    const prevRoom = this.room;
    const wasJoined = this.joined;
    const prevHost = this.room?.host;
    const prevEpoch = this.room?.epoch ?? -1;
    if (this.isHost && msg.from !== this.me) {
      this.isHost = false;
      this.handover = null;
      this.announce = true;
      // Our former members still trust us: tell them on the room topic which epoch we now follow.
      this.announceRoom = true;
      this.notice({ kind: 'demoted', host: msg.from });
    } else if (prevHost !== undefined && prevHost !== msg.from) this.notice({ kind: 'host-changed', host: msg.from });
    this.room = msg.state;
    this.view = msg.view;
    this.snapView = msg.view;
    this.succAt = now;
    if (!this.isLeaving(msg.from, now) || msg.ep !== prevEpoch) this.hostHeardAt = now;
    this.sampleOffset(msg.hostNow, now);
    this.claim = null;
    this.seenClaim = null;
    if (msg.ep !== prevEpoch || msg.from !== prevHost) {
      // Revisions of different hosts are not comparable, even within one epoch.
      this.ackHist = [];
      // A new host may have started from an older state: re-send whatever it does not ack.
      this.sentSeq = 0;
    }
    const ack = msg.state.acks[this.me] ?? 0;
    this.recordAck(msg.ep, msg.from, msg.rev, ack);
    if (!prevRoom) {
      // Nothing queued before the first snapshot was ever sent, while the room may remember this device
      // from an earlier visit (it left and typed the code again, or came through another game's entry):
      // count on from there, or the host would take the new actions for old ones.
      this.pending = this.pending.map((i, n) => ({ ...i, seq: ack + 1 + n }));
      this.nextSeq = ack + 1 + this.pending.length;
    } else this.nextSeq = Math.max(this.nextSeq, ack + 1);
    if (this.vault) {
      // A holder opens the box (kept aside, not in the room it follows); a new deal is reported at once.
      if (this.vault.adopted(this.room, prevRoom, now).report && this.joined) this.announce = true;
    }
    if (!wasJoined && this.joined) this.notice({ kind: 'joined' });
    if (this.joined) this.admitted = true;
    if (this.room.kicked.includes(this.me)) this.notice({ kind: 'kicked' });
    else if (this.room.moved?.[this.me] !== undefined && (!this.joined || (wasJoined && prevRoom && prevRoom.moved?.[this.me] === undefined))) this.notice({ kind: 'moved' });
    // Whoever came back with another device while this one was in the room: said once.
    if (prevRoom && wasJoined && this.room.moved) {
      for (const [old, next] of Object.entries(this.room.moved)) {
        if (next !== this.me && prevRoom.moved?.[old] !== next && prevRoom.members.includes(old) && this.room.members.includes(next)) this.notice({ kind: 'returned', pid: next });
      }
    }
    this.prune();
    this.save();
    this.listenUntil = Math.min(this.listenUntil, now);
  }

  private onHb(msg: Extract<Msg<G>, { t: 'hb' }>, now: number, out: Out<G>[]): void {
    if (!this.room || msg.from === this.me) return;
    const f = this.fence(msg.from, msg.ep);
    if (f === 'reject') {
      this.answerStale(msg.ep, now, out);
      return;
    }
    if (f === 'newer') {
      // A heartbeat proves nothing (no state, no chain): ask for the snapshot, which is verified
      // before anyone (a host included) follows it.
      this.claim = null;
      this.needOut(now, out);
      return;
    }
    if (!this.isLeaving(msg.from, now)) this.hostHeardAt = now;
    this.sampleOffset(msg.hostNow, now);
    this.view = msg.view;
    this.succAt = now;
    if (msg.rev > this.room.rev) this.needOut(now, out);
    // Heard from the host and nothing newer to fetch: up to date, no need to listen on (§18.1).
    else if (!this.isHost) this.listenUntil = Math.min(this.listenUntil, now);
    this.prune();
  }

  /**
   * A stale host is still talking (after a partition heals). The host answers with its snapshot; a
   * member reports its epoch on the room topic, which is the evidence the stale side needs (§7.3).
   */
  private answerStale(ep: number, now: number, out: Out<G>[]): void {
    if (!this.room || ep >= this.room.epoch || this.listening(now)) return;
    if (this.isHost) out.push(this.snapOut(now));
    else {
      this.announce = true;
      this.announceRoom = true;
    }
  }

  private needOut(now: number, out: Out<G>[]): void {
    if (this.listening(now)) {
      this.needLater = true;
      return;
    }
    this.needLater = false;
    if (now - this.lastNeedSentAt < this.t.needMinGap) return;
    this.lastNeedSentAt = now;
    const r = this.room!;
    // A quiet step asks one relay in rotation (retried every `needRetry`): see the phb above.
    out.push({ topic: 'inbox', fanout: this.quietGame() ? 'one' : 'all', msg: { t: 'need', from: this.me, ep: r.epoch, rev: r.rev } });
  }

  /** The game is in a quiet step (GameRules.quiet): online Spy has none. */
  private quietGame(): boolean {
    return !!this.room && !!this.rules.quiet?.(this.room.game);
  }

  private sampleOffset(hostNow: number, now: number): void {
    if (this.isHost) return;
    this.offsetSamples = [...this.offsetSamples.slice(-4), hostNow - now];
    // The least-delayed sample is the largest one.
    this.offset = Math.max(...this.offsetSamples);
  }

  /* ───────────── The shelf (./shelf.ts) ───────────── */

  /** What is on this device's shelf, by fingerprint; the same map until it changes. */
  files(): ReadonlyMap<string, string> {
    return this.shelf?.list() ?? NO_FILES;
  }

  private onWant(msg: Extract<Msg<G>, { t: 'want' }>, now: number): void {
    const room = this.room;
    if (!this.shelf || !room || msg.from === this.me || !this.joined || !room.members.includes(msg.from) || room.kicked.includes(msg.from)) return;
    if (this.isHost) this.shelf.wanted(msg.w, now, 0);
    else if (msg.any) this.shelf.wanted(msg.w, now, (1 + this.activeMembers().indexOf(this.me)) * this.t.fileRank);
  }

  private shelfTick(now: number, out: Out<G>[]): void {
    const { shelf } = this;
    const files = this.rules.files;
    if (!shelf || !files || !this.room) return;
    const { game } = this.room;
    if (this.naming?.game !== game) this.naming = { game, named: new Set(files.named(game)), due: new Set(files.due(game)) };
    const { named, due } = this.naming;
    shelf.tidy(named, now);
    for (const f of shelf.outgoing(named, due, this.isHost, now)) out.push({ topic: 'room', fanout: 'all', msg: { t: 'files', from: this.me, f } });
    const q = shelf.question(named, due, this.isHost, now);
    if (q) out.push({ topic: q.any ? 'room' : 'inbox', fanout: 'all', msg: { t: 'want', from: this.me, w: q.w, ...(q.any ? { any: true } : {}) } });
    if (shelf.version === this.shelfSaved) return;
    this.shelfSaved = shelf.version;
    this.onFiles?.([...shelf.list().values()]);
  }

  /* ───────────── Outbox and durability ───────────── */

  private recordAck(ep: number, host: Pid, rev: number, ack: number): void {
    this.ackHist.push({ ep, host, rev, ack });
    if (this.ackHist.length > MAX_ACK_HISTORY) this.ackHist.shift();
  }

  /** Drop intents whose ack is durable: in a snapshot at this epoch at or below `view.stable`. */
  private prune(): void {
    if (!this.room || !this.view) return;
    const { epoch, host } = this.room;
    const stable = this.view.stable;
    let durable = 0;
    for (const h of this.ackHist) if (h.ep === epoch && h.host === host && h.rev <= stable) durable = Math.max(durable, h.ack);
    if (durable > 0) this.pending = this.pending.filter((i) => i.seq > durable);
    if (this.pending.length > MAX_PENDING) {
      // Acked ones go first; beyond that the oldest unacked (a device that never reaches a host).
      const ack = this.room.acks[this.me] ?? 0;
      let drop = this.pending.length - MAX_PENDING;
      this.pending = this.pending.filter((i) => !(i.seq <= ack && drop-- > 0));
      if (this.pending.length > MAX_PENDING) this.pending = this.pending.slice(-MAX_PENDING);
    }
  }

  /** Send the lowest intent the current host has not acked; resend on a backoff. */
  private flush(now: number): Out<G>[] {
    if (!this.room || !this.joined || this.isHost || this.listening(now)) return [];
    const ack = this.room.acks[this.me] ?? 0;
    const next = this.pending.find((i) => i.seq > ack);
    if (!next) return [];
    // Private choices wait for a host that listens: nothing goes into a silence (watch mode and the
    // stretch before it); the host's next message, or a new host's snapshot, lets them out again
    // (concept 10 §2.4.8, §12).
    const priv = !!this.rules.privateKinds?.includes(next.kind);
    if (priv && now - this.hostHeardAt >= this.t.privateQuiet) return [];
    let fanout: 'all' | 'one' = 'all';
    if (next.seq !== this.sentSeq) {
      if (now < this.actPace.freeAt()) return [];
      // Unanswered, it is said again on every relay.
      if (this.actPace.busy(now)) fanout = 'one';
      this.actPace.take(now);
      this.sentSeq = next.seq;
      this.goneSeq = Math.max(this.goneSeq, next.seq);
      this.tries = 0;
    } else {
      const sched = priv ? this.t.privateResend : this.t.resend;
      const wait = sched[Math.min(this.tries - 1, sched.length - 1)] ?? 0;
      if (now - this.sentAt < wait) return [];
      // A private intent is resent only after the host spoke without acking it (it was lost), never
      // into a host that has said nothing since.
      if (priv && this.hostHeardAt <= this.sentAt) return [];
    }
    // A private choice is sealed at send time, with its current content (concept 10 §2.4.8).
    const sent = priv && this.vault ? this.vault.sealIntent(next, this.room) : next;
    if (!sent) return [];
    this.sentAt = now;
    this.tries++;
    this.lastPhbAt = now;
    return [{ topic: 'inbox', fanout, msg: { t: 'intent', from: this.me, intent: sent } }];
  }

  /** An intent of this kind is still waiting for the host's ack (the store's state-based resends). */
  unacked(kind: string): boolean {
    const ack = this.room?.acks[this.me] ?? 0;
    return this.pending.some((i) => i.kind === kind && i.seq > ack);
  }

  /** Milliseconds since this device last heard its host (0 on the host itself). */
  hostSilence(now: number): number {
    return this.isHost ? 0 : Math.max(0, now - this.hostHeardAt);
  }

  /** The admin turned this joining device away (the session got the host's `gone` before any state). */
  markDenied(): void {
    if (!this.room) this.notice({ kind: 'denied' });
  }

  /** The host of the room at this door has no place left. */
  markFull(): void {
    if (!this.room) this.notice({ kind: 'full' });
  }

  /** The host said this device was removed (the session checked the sender). */
  markKicked(): void {
    if (this.room && !this.room.kicked.includes(this.me)) this.room = { ...this.room, kicked: [...this.room.kicked, this.me] };
    this.notice({ kind: 'kicked' });
  }

  /** Drain the notices for the UI. */
  takeNotices(): Notice[] {
    const n = this.notices;
    this.notices = [];
    return n;
  }

  /** For tests and the UI: the acting admin as this device computes it. */
  actingAdmin(): Pid | null {
    return this.room ? actingAdmin(this.room, this.snapView, this.t) : null;
  }
}
