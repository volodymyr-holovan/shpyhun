/**
 * The vault (concept docs/concepts/10-mafia-online.md §2.4): a game's private state sealed so that
 * only the key holders (the host and one standby) can read it, and per-seat slices that each phone
 * opens for itself. Game-agnostic: a game opts in with `GameRules.secret`.
 *
 * It is synchronous, like RoomNode, so it runs inside the node's own steps: the box is sealed before
 * every snapshot and every write-ahead copy (the stored room and the stored box always match), and
 * opened when a snapshot is adopted, without async gaps in between. The simulator runs this same
 * class with a fake cipher (`FakeCipher` in sim.ts).
 *
 * Rules (concept §2.4.2–§2.4.9):
 * - only a holder that hosts changes the header; any other host carries it verbatim;
 * - the box has its own monotonic `vrev` in its associated data; a holder never goes back to an
 *   older box and never replaces a good secret with nothing;
 * - the header is self-authenticating (security review, December 2026): signed with the game key,
 *   every rotation signed by the key before it, the deal's first key pinned (and stored) by every
 *   phone. A header that does not verify against the pin is foreign: the phone treats the game as
 *   locked, seals nothing to it, accepts no slices for it, never ranks its holders, and a holder
 *   takes the game back. So a member that hijacks the host cannot publish its own key;
 * - the game key is wrapped only to a standby this host picked or to a pid already in `holders`,
 *   never to a host that is not a holder (this class wraps only while it hosts, and the deal is
 *   always made by the host itself);
 * - a standby is confirmed by `vack`; the host re-wraps every 5 s until then; at most 3 standbys per
 *   deal; spectators never; living seats first; chosen with the host's randomness;
 * - kicking a holder rotates the key (a new generation, everything resealed, rewrapped);
 * - every sealed thing is padded to a fixed size and fails closed when it does not fit.
 */
import type { GameSecret, Intent, Msg, Out, Pid, RoomState, VaultHeader } from './types';

type Unsigned = Omit<VaultHeader, 'sig'>;

/** The crypto the vault needs, synchronous. Keys are hex strings; `pk` is x-only. */
export interface VaultCipher {
  newKey(): { sk: string; pk: string };
  pkOf(sk: string): string | null;
  /** ECDH: the x coordinate shared by (sk, pk) and (pk's secret, sk's public key); null for a bad key. */
  shared(sk: string, pk: string): Uint8Array | null;
  /** The key that wraps the game key from one device to another (wrapKey with purpose 'vault'). */
  wrapKey(sk: string, peer: Pid, roomId: string, a: Pid, b: Pid): Uint8Array | null;
  derive(ikm: Uint8Array, label: string): Uint8Array;
  seal(key: Uint8Array, plain: Uint8Array, aad: string): string;
  open(key: Uint8Array, sealed: string, aad: string): Uint8Array | null;
  /** Schnorr signatures with a game key (hex). */
  sign(sk: string, msg: string): string;
  verify(pk: string, msg: string, sig: string): boolean;
  /** Uniform uint32: crypto randomness on a phone, seeded in the simulator. */
  random(): number;
}

export interface VaultOptions<G> {
  me: Pid;
  /** This device's per-room secret key (hex). */
  sk: string;
  roomId: string;
  cipher: VaultCipher;
  secret: GameSecret<G>;
}

/** What the host's node tells the vault about presence. */
export interface HostEnv {
  now: number;
  /** Members the host counts as online (itself included). */
  online: readonly Pid[];
  /** Milliseconds since the host last heard a member. */
  age(p: Pid): number;
}

interface GameKey {
  gid: string;
  gk: number;
  sk: string;
  pk: string;
}

/** A standby that misses this long («Офлайн», 80 s) is replaced. */
export const STANDBY_OFFLINE = 80_000;
/** Standbys per deal at most; after that the host keeps going alone. */
export const MAX_STANDBYS = 3;
/** The host re-wraps the game key this often until the holder confirms it. */
export const REWRAP_MS = 5_000;
/** A member behind the header's `srev` this long asks for the slices again. */
const BEHIND_MS = 4_000;
const NEED_GAP = 10_000;
/** Slices are sent at most this often (changes in between go out together: one or two per slot burst). */
const SLICES_GAP = 2_500;
/** Game keys kept: the current deal's generations, and one for a deal not seen yet. */
const KEYS_KEPT = 6;
/** Slices may run at most this far ahead of the header the phone has (they can arrive before it). */
const SREV_AHEAD = 4;
/** A non-holder host has to be heard for this long before a holder takes the game back (I4). */
const RECLAIM_AFTER = 2_000;

const enc = new TextEncoder();
const dec = new TextDecoder();

/** `json` as UTF-8 in exactly `size` bytes (2-byte length, then zeros); null when it does not fit. */
export function pad(json: string, size: number): Uint8Array | null {
  const b = enc.encode(json);
  if (b.length + 2 > size || b.length > 0xffff) return null;
  const out = new Uint8Array(size);
  out[0] = b.length >> 8;
  out[1] = b.length & 0xff;
  out.set(b, 2);
  return out;
}

export function unpad(b: Uint8Array): string | null {
  if (b.length < 2) return null;
  const n = (b[0]! << 8) | b[1]!;
  if (n + 2 > b.length) return null;
  return dec.decode(b.subarray(2, 2 + n));
}

function fromHexSafe(h: string): Uint8Array {
  const out = new Uint8Array(h.length >> 1);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(2 * i, 2 * i + 2), 16) || 0;
  return out;
}

function parseJson(s: string | null): unknown {
  if (s === null) return undefined;
  try {
    return JSON.parse(s);
  } catch {
    return undefined;
  }
}

/** The deal a phone trusts: its first key (pinned), the newest generation and slices revision seen. */
interface Pin {
  gid: string;
  gpk0: string;
  gk: number;
  srev: number;
}

/** The vault's own persisted part (`net:session`): the game keys and the pin. The box lives in the room. */
export interface VaultSaved {
  keys: GameKey[];
  pin?: Pin | null;
}

const HEX64 = /^[0-9a-f]{64}$/;
const GID = /^[a-z0-9-]{1,32}$/;
const nat = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) >= 0 && (x as number) <= 1e12;

export function parseVaultSaved(raw: unknown): VaultSaved | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const keys = (raw as { keys?: unknown }).keys;
  if (!Array.isArray(keys)) return null;
  const out: GameKey[] = [];
  for (const k of keys.slice(-KEYS_KEPT)) {
    if (!k || typeof k !== 'object') return null;
    const { gid, gk, sk, pk } = k as Record<string, unknown>;
    if (typeof gid !== 'string' || !GID.test(gid) || !nat(gk)) return null;
    if (typeof sk !== 'string' || !HEX64.test(sk) || typeof pk !== 'string' || !HEX64.test(pk)) return null;
    out.push({ gid, gk, sk, pk });
  }
  const pr = (raw as { pin?: unknown }).pin;
  let pin: Pin | null = null;
  if (pr && typeof pr === 'object') {
    const { gid, gpk0, gk, srev } = pr as Record<string, unknown>;
    if (typeof gid === 'string' && GID.test(gid) && typeof gpk0 === 'string' && HEX64.test(gpk0) && nat(gk) && (srev === -1 || nat(srev))) pin = { gid, gpk0, gk, srev: srev as number };
  }
  return { keys: out, pin };
}

export class Vault<G> {
  readonly me: Pid;
  private readonly o: VaultOptions<G>;
  private readonly c: VaultCipher;
  private readonly s: GameSecret<G>;
  private keys: GameKey[] = [];
  private outbox: Out<G>[] = [];

  /* Trust. */
  private pin: Pin | null = null;
  /** The newest header that verified against the pin (holders, a takeover's starting point). */
  private trusted: VaultHeader | null = null;
  /** Rotation links already checked. */
  private goodSigs = new Set<string>();
  /** Header signatures already checked, with the exact message each one covers. */
  private goodHeaders = new Map<string, string>();

  /* Holder (not hosting): the latest full game it could open, for a takeover. */
  private held: { gid: string; vrev: number; game: G } | null = null;
  private opened: { tag: string; secret: unknown } | null = null;

  /* Host. */
  private sealedSecret: unknown = undefined;
  private sealedKey: GameKey | null = null;
  private sliceJson: string[] = [];
  private slicesMsg: Extract<Msg<G>, { t: 'slices' }> | null = null;
  private slicesDirty = false;
  private slicesSentAt = -Infinity;
  private needAt = -Infinity;
  /** Pids the game key is being wrapped to (until a vack for this generation), and when last sent. */
  private wraps = new Map<Pid, number>();
  /** Holders that confirmed (vack with a box) this generation, not yet in the header. */
  private confirmed = new Set<Pid>();
  /** The standby being handed the key, not yet confirmed. */
  private standby: Pid | null = null;
  private tooBigFlag = false;

  /* Member. */
  private srev = -1;
  private sliceGid: string | null = null;
  private mine: { gid: string; srev: number; data: unknown } | null = null;
  private buffered: Extract<Msg<G>, { t: 'slices' }> | null = null;
  private behindSince: number | null = null;
  private needSentAt = -Infinity;
  private seenGid: string | null = null;
  private lastAck = '';
  private foreignHostAt: number | null = null;

  constructor(o: VaultOptions<G>) {
    this.o = o;
    this.me = o.me;
    this.c = o.cipher;
    this.s = o.secret;
  }

  /* ───────────── Persistence ───────────── */

  persist(): VaultSaved {
    return { keys: this.keys.map((k) => ({ ...k })), pin: this.pin && { ...this.pin } };
  }

  restore(saved: unknown): void {
    const p = parseVaultSaved(saved);
    // A key must be the secret of its public half: anything else is dropped.
    this.keys = p ? p.keys.filter((k) => this.c.pkOf(k.sk) === k.pk) : [];
    this.pin = p?.pin ?? null;
    if (this.pin) {
      this.srev = this.pin.srev;
      this.sliceGid = this.pin.gid;
    }
  }

  /**
   * After a restart, before the node starts: a holder reopens the stored box. A host gets its secret
   * back in the room; a member keeps it aside for a takeover. Without a key the room stays public.
   */
  reopen(room: RoomState<G> | null): RoomState<G> | null {
    if (!room) return room;
    const g = this.s.strip(room.game);
    const base = g === room.game ? room : { ...room, game: g };
    const h = this.trust(base.vault);
    if (!h) return base;
    const secret = this.openBox(h, base.game);
    if (secret === undefined) return base;
    const full = this.s.restore(base.game, secret);
    if (full === base.game) return base;
    this.held = { gid: h.gid, vrev: h.vrev, game: full };
    return base.host === this.me ? { ...base, game: full } : base;
  }

  /** The room as it may leave the device (wire and storage): no private part. */
  strip(room: RoomState<G>): RoomState<G> {
    if (this.s.get(room.game) === undefined) return room;
    return { ...room, game: this.s.strip(room.game) };
  }

  /** The game ended or was abandoned: keys, pin and held game go (nothing left to protect). */
  private forget(): void {
    this.keys = [];
    this.pin = null;
    this.trusted = null;
    this.held = null;
    this.mine = null;
    this.opened = null;
    this.srev = -1;
    this.sliceGid = null;
    this.goodSigs.clear();
    this.goodHeaders.clear();
    this.seatKeys.clear();
  }

  /* ───────────── Trust: signed headers ───────────── */

  /** What a header's signature covers: every field (the box included) of the room's vault. */
  private headerMsg(h: Unsigned): string {
    const rot = h.rot.map((r) => `${r.gk}:${r.gpk}:${r.sig}`).join(',');
    return `vault|${this.o.roomId}|${h.gid}|${h.gk}|${h.gpk}|${h.gpk0}|${h.holders.join(',')}|${h.vrev}|${h.srev}|${h.picks}|${h.dr}|${rot}|${h.box}`;
  }

  private rotMsg(gid: string, gk: number, gpk: string): string {
    return `rot|${this.o.roomId}|${gid}|${gk}|${gpk}`;
  }

  /** The chain from the deal's first key to the header's key, and the header's own signature. */
  private verifies(h: VaultHeader): boolean {
    if (h.rot.length !== h.gk || h.rot.length > 32) return false;
    let pk = h.gpk0;
    for (let i = 0; i < h.rot.length; i++) {
      const r = h.rot[i]!;
      if (r.gk !== i + 1) return false;
      const tag = `r|${h.gid}|${pk}|${r.gk}|${r.gpk}|${r.sig}`;
      if (!this.goodSigs.has(tag)) {
        if (!this.c.verify(pk, this.rotMsg(h.gid, r.gk, r.gpk), r.sig)) return false;
        this.goodSigs.add(tag);
      }
      pk = r.gpk;
    }
    if (pk !== h.gpk) return false;
    const { sig, ...rest } = h;
    const msg = `${h.gpk}|${this.headerMsg(rest)}`;
    // A cached signature counts only for exactly the message it was checked on.
    if (this.goodHeaders.get(sig) === msg) return true;
    if (!this.c.verify(h.gpk, this.headerMsg(rest), sig)) return false;
    if (this.goodHeaders.size > 16) this.goodHeaders.clear();
    if (this.goodSigs.size > 256) this.goodSigs.clear();
    this.goodHeaders.set(sig, msg);
    return true;
  }

  /**
   * The header if this phone can trust it: signed along the key chain of the deal it pinned (the
   * first header it saw for a deal pins its first key), never an older generation. Null otherwise.
   */
  private trust(h: VaultHeader | null | undefined): VaultHeader | null {
    if (!h) return null;
    const pin = this.pin;
    if (pin && pin.gid === h.gid && (h.gpk0 !== pin.gpk0 || h.gk < pin.gk)) return null;
    if (!this.verifies(h)) return null;
    if (!pin || pin.gid !== h.gid) {
      // A new deal: pin its first key; the keys of an older deal go.
      this.pin = { gid: h.gid, gpk0: h.gpk0, gk: h.gk, srev: -1 };
      this.trusted = null;
      if (pin) this.keys = this.keys.filter((k) => k.gid !== pin.gid);
    } else if (h.gk > pin.gk) this.pin = { ...pin, gk: h.gk };
    const t = this.trusted;
    if (!t || t.gid !== h.gid || h.gk > t.gk || (h.gk === t.gk && (h.vrev > t.vrev || (h.vrev === t.vrev && h.srev >= t.srev)))) this.trusted = h;
    return h;
  }

  /** The vault as this phone sees it: a deal in progress, whether its header is trusted, its holders. */
  view(room: RoomState<G>): { trusted: boolean; holders: Pid[] } | null {
    if (!this.live(room)) return null;
    return { trusted: !!this.trust(room.vault), holders: this.holders(room) };
  }

  /** The holders of a trusted header (rankings never take them from an unverified one). */
  holders(room: RoomState<G>): Pid[] {
    const h = this.trust(room.vault);
    if (h) return h.holders;
    const t = this.trusted;
    return t && t.gid === this.s.gid(room.game) ? t.holders : [];
  }

  /* ───────────── Keys and boxes ───────────── */

  private key(gid: string, gk: number, pk?: string): GameKey | undefined {
    return this.keys.find((k) => k.gid === gid && k.gk === gk && (pk === undefined || k.pk === pk));
  }

  /** Keep a key; never at the cost of the current deal's keys (a key for an unseen deal cannot wipe them). */
  private addKey(k: GameKey): void {
    const keep = [...this.keys.filter((x) => !(x.gid === k.gid && x.gk === k.gk)), k];
    const current = this.pin?.gid;
    while (keep.length > KEYS_KEPT) {
      const i = keep.findIndex((x) => x.gid !== current && x !== k);
      keep.splice(i >= 0 ? i : 0, 1);
    }
    this.keys = keep;
  }

  private boxKey(k: GameKey): Uint8Array {
    return this.c.derive(fromHexSafe(k.sk), `box/${k.gid}/${k.gk}`);
  }

  private boxAad(h: { gid: string; gk: number; vrev: number }): string {
    return `box|${this.o.roomId}|${h.gid}|${h.gk}|${h.vrev}`;
  }

  /** The secret in a trusted header's box, if this device holds its key (undefined otherwise). */
  private openBox(h: VaultHeader, game: G): unknown {
    if (!h.box) return undefined;
    const k = this.key(h.gid, h.gk, h.gpk);
    if (!k) return undefined;
    const aad = this.boxAad(h);
    // Cached on the key, the associated data AND the box: a box replayed under another vrev or gk is opened again (and fails).
    const tag = `${k.pk}|${aad}|${h.box}`;
    if (this.opened?.tag === tag) return this.opened.secret;
    const plain = this.c.open(this.boxKey(k), h.box, aad);
    const raw = plain ? parseJson(unpad(plain)) : undefined;
    if (raw === undefined) return undefined;
    const secret = this.s.parse(raw, this.s.strip(game));
    if (secret === null || secret === undefined) return undefined;
    this.opened = { tag, secret };
    return secret;
  }

  /** Seat keys, cached: one ECDH per seat and key generation (concept §2.7). */
  private seatKeys = new Map<string, Uint8Array | null>();

  private seatKey(cacheKey: string, make: () => Uint8Array | null): Uint8Array | null {
    let k = this.seatKeys.get(cacheKey);
    if (k === undefined) {
      if (this.seatKeys.size > 64) this.seatKeys.clear();
      k = make();
      this.seatKeys.set(cacheKey, k);
    }
    return k;
  }

  private sliceKeyHost(k: GameKey, pid: Pid, seat: number): Uint8Array | null {
    return this.seatKey(`h|${k.pk}|${pid}|${seat}`, () => {
      const x = this.c.shared(k.sk, pid);
      return x ? this.c.derive(x, `slice/${this.o.roomId}/${k.gid}/${k.gk}/${seat}`) : null;
    });
  }

  private sliceKeyMember(gid: string, gk: number, gpk: string, seat: number): Uint8Array | null {
    return this.seatKey(`m|${gpk}|${gid}|${gk}|${seat}`, () => {
      const x = this.c.shared(this.o.sk, gpk);
      return x ? this.c.derive(x, `slice/${this.o.roomId}/${gid}/${gk}/${seat}`) : null;
    });
  }

  /* ───────────── Queries for the node and the store ───────────── */

  /** The game in the room is the vault's deal (a game with a private part is in progress). */
  private live(room: RoomState<G>): boolean {
    const h = room.vault;
    return !!h && this.s.gid(room.game) === h.gid;
  }

  /** The host cannot read the game (concept §2.4.6): game intents become no-ops, `tick` stops. */
  locked(room: RoomState<G>): boolean {
    return this.live(room) && this.s.get(room.game) === undefined;
  }

  /** This device can continue the game as host: it holds the secret, or a held game and the trusted key. */
  canHost(room: RoomState<G>): boolean {
    if (this.s.get(room.game) !== undefined) return true;
    const t = this.trusted;
    const gid = this.s.gid(room.game);
    return !!t && !!this.held && gid === t.gid && this.held.gid === gid && !!this.key(t.gid, t.gk, t.gpk);
  }

  /** This phone's own slice (null until one arrives for the current deal). */
  slice(): { gid: string; srev: number; data: unknown } | null {
    return this.mine;
  }

  /** A change could not be sealed (overflow): the caller shows a notice once. */
  takeTooBig(): boolean {
    const f = this.tooBigFlag;
    this.tooBigFlag = false;
    return f;
  }

  drain(): Out<G>[] {
    const o = this.outbox;
    this.outbox = [];
    return o;
  }

  /* ───────────── Becoming host ───────────── */

  /**
   * At a takeover or a handover: continue from the latest full game this holder has, under the
   * newest header it trusts (a forged header in the room it followed is dropped).
   */
  hostRoom(room: RoomState<G>): RoomState<G> {
    this.resetHost();
    if (this.s.get(room.game) !== undefined) return room;
    const t = this.trusted;
    if (!t || !this.canHost(room)) return room;
    const game = this.s.merge(room.game, this.held!.game);
    if (game === room.game) return room;
    return { ...room, vault: t, game };
  }

  private resetHost(): void {
    this.sealedSecret = undefined;
    this.sealedKey = null;
    this.sliceJson = [];
    this.slicesMsg = null;
    this.slicesDirty = false;
    this.wraps.clear();
    this.confirmed.clear();
    this.standby = null;
  }

  /**
   * A host this device cannot trust hosts a game it holds (a lost host and standby, a hijack, or a
   * forged header): take it back at a higher epoch from the own latest state (concept §2.4.6, the I4
   * path used legitimately).
   */
  shouldReclaim(room: RoomState<G>, now: number): boolean {
    const foreign = room.host !== this.me && this.live(room) && this.canHost(room) && !this.holders(room).includes(room.host);
    const forged = room.host !== this.me && this.live(room) && this.canHost(room) && !this.trust(room.vault);
    if (!foreign && !forged) {
      this.foreignHostAt = null;
      return false;
    }
    this.foreignHostAt ??= now;
    return now - this.foreignHostAt >= RECLAIM_AFTER;
  }

  /* ───────────── The host ───────────── */

  /**
   * Bring the header up to date with the host's game (called before every snapshot and write-ahead
   * copy, and on every tick). The same room when nothing changed. Every new header is signed.
   */
  hostSync(room: RoomState<G>, env: HostEnv): RoomState<G> {
    const g = room.game;
    const gid = this.s.gid(g);
    const secret = this.s.get(g);
    if (gid === null) {
      // No game: no vault (the game ended or was abandoned), and no keys kept.
      if (!room.vault && this.sealedKey === null && !this.keys.length) return room;
      this.resetHost();
      this.forget();
      return room.vault ? { ...room, vault: null } : room;
    }
    // Not a holder: carry the header verbatim, never touch it (locked).
    if (secret === undefined) return room;
    const roster = room.members;
    const seats = this.s.slices(g, roster);
    // Start from the newest header this host trusts (never from a forged one).
    const inRoom = this.trust(room.vault);
    const h: VaultHeader | null = inRoom && inRoom.gid === gid ? inRoom : this.trusted && this.trusted.gid === gid ? this.trusted : null;
    let key = h ? this.key(h.gid, h.gk, h.gpk) : undefined;
    // A header this host trusts but cannot sign for: leave the room as it is (not a holder of it).
    if (h && !key) return room;
    let next: Unsigned;
    let rotated = false;
    if (!h || !key) {
      // A new deal, made here: a fresh game key pair, this device its first holder.
      this.resetHost();
      this.keys = this.keys.filter((k) => k.gid === gid);
      key = this.fresh(gid, 0);
      next = { gid, gk: 0, gpk: key.pk, gpk0: key.pk, rot: [], holders: [this.me], vrev: 0, box: '', srev: 0, picks: 0, dr: room.rev };
    } else {
      const { sig: _s, ...base } = h;
      next = base;
      const kicked = h.holders.filter((p) => room.kicked.includes(p) || !room.members.includes(p));
      if (kicked.length) {
        // A holder was kicked: rotate the key, the new public key signed by the old one.
        const prev = key;
        key = this.fresh(gid, h.gk + 1);
        const holders = [...new Set([this.me, ...h.holders.filter((p) => !kicked.includes(p))])];
        next = { ...next, gk: key.gk, gpk: key.pk, rot: [...h.rot, { gk: key.gk, gpk: key.pk, sig: this.c.sign(prev.sk, this.rotMsg(gid, key.gk, key.pk)) }], holders };
        this.wraps.clear();
        this.confirmed.clear();
        for (const p of holders) if (p !== this.me) this.wraps.set(p, -Infinity);
        rotated = true;
      } else if (!h.holders.includes(this.me)) next = { ...next, holders: [...h.holders, this.me] };
    }
    // Confirmed standbys join the header.
    if (this.confirmed.size) {
      const add = [...this.confirmed].filter((p) => !next.holders.includes(p) && roster.includes(p) && !room.kicked.includes(p));
      this.confirmed.clear();
      if (add.length) next = { ...next, holders: [...next.holders, ...add] };
    }
    // The box: resealed only when the secret changed (identity) or the key did.
    if (secret !== this.sealedSecret || this.sealedKey !== key || rotated || !next.box) {
      const vrev = next.vrev + 1;
      const plain = pad(JSON.stringify(secret), this.s.pads.box(seats.length));
      if (plain) {
        const aad = this.boxAad({ gid, gk: key.gk, vrev });
        const box = this.c.seal(this.boxKey(key), plain, aad);
        next = { ...next, vrev, box };
        this.sealedSecret = secret;
        this.sealedKey = key;
        this.opened = { tag: `${key.pk}|${aad}|${box}`, secret };
      } else this.tooBigFlag = true; // Fail closed: the old box stays.
    }
    // The slices: resealed when any seat's content changed (or the key did).
    // A seat moved to another device («Віддати місце») is resealed too: the pid is part of the key.
    const json = seats.map((x) => `${x.pid}:${JSON.stringify(x.data)}`);
    if (rotated || this.sliceJson.length !== json.length || json.some((j, i) => j !== this.sliceJson[i]) || !this.slicesMsg || this.slicesMsg.gk !== key.gk) {
      const srev = next.srev + 1;
      const s: string[] = [];
      let ok = true;
      for (let i = 0; i < seats.length && ok; i++) {
        const plain = pad(JSON.stringify(seats[i]!.data), this.s.pads.slice);
        const k = plain && this.sliceKeyHost(key, seats[i]!.pid, i);
        if (!plain || !k) ok = false;
        else s.push(this.c.seal(k, plain, this.sliceAad(gid, key.gk, srev, i)));
      }
      if (ok) {
        next = { ...next, srev };
        this.sliceJson = json;
        this.slicesMsg = { t: 'slices', from: this.me, gid, gk: key.gk, gpk: key.pk, srev, s };
        this.slicesDirty = true;
        const mySeat = seats.findIndex((x) => x.pid === this.me);
        this.mine = mySeat >= 0 ? { gid, srev, data: seats[mySeat]!.data } : null;
        this.srev = srev;
        this.sliceGid = gid;
      } else this.tooBigFlag = true;
    }
    next = this.manageStandby(room, next, key, env);
    const same =
      !!h &&
      next.gk === h.gk &&
      next.vrev === h.vrev &&
      next.srev === h.srev &&
      next.picks === h.picks &&
      next.holders.length === h.holders.length &&
      next.holders.every((p, i) => p === h.holders[i]);
    if (same && room.vault === h) return room;
    const signed: VaultHeader = same ? h! : { ...next, sig: this.c.sign(key.sk, this.headerMsg(next)) };
    // The host trusts its own header: pin it, remember it, never check its own signature again.
    this.pin = !this.pin || this.pin.gid !== gid ? { gid, gpk0: signed.gpk0, gk: signed.gk, srev: signed.srev } : { ...this.pin, gk: signed.gk, srev: Math.max(this.pin.srev, signed.srev) };
    const { sig: own, ...ownRest } = signed;
    if (this.goodHeaders.size > 16) this.goodHeaders.clear();
    this.goodHeaders.set(own, `${signed.gpk}|${this.headerMsg(ownRest)}`);
    let pk = signed.gpk0;
    for (const r of signed.rot) {
      this.goodSigs.add(`r|${gid}|${pk}|${r.gk}|${r.gpk}|${r.sig}`);
      pk = r.gpk;
    }
    this.trusted = signed;
    return { ...room, vault: signed };
  }

  private fresh(gid: string, gk: number): GameKey {
    const { sk, pk } = this.c.newKey();
    const k = { gid, gk, sk, pk };
    this.addKey(k);
    return k;
  }

  private sliceAad(gid: string, gk: number, srev: number, seat: number): string {
    return `slice|${this.o.roomId}|${gid}|${gk}|${srev}|${seat}`;
  }

  /** Keep one online standby holder (concept §2.4.4): pick one when none is online, at most 3 per deal. */
  private manageStandby(room: RoomState<G>, h: Unsigned, key: GameKey, env: HostEnv): Unsigned {
    const gone = (p: Pid) => room.kicked.includes(p) || !room.members.includes(p);
    const up = (p: Pid) => !gone(p) && env.age(p) < STANDBY_OFFLINE;
    if (this.standby && (gone(this.standby) || h.holders.includes(this.standby))) {
      if (!h.holders.includes(this.standby)) this.wraps.delete(this.standby);
      this.standby = null;
    }
    if (h.holders.some((p) => p !== this.me && up(p))) return h;
    if (this.standby && up(this.standby)) return h;
    if (this.standby) {
      // The picked one never confirmed and is offline now: give up on it.
      this.wraps.delete(this.standby);
      this.standby = null;
    }
    if (h.picks >= MAX_STANDBYS) return h;
    const cand = this.s.standbys(room.game, room.members);
    const ok = (p: Pid) => p !== this.me && !gone(p) && env.online.includes(p) && !h.holders.includes(p);
    let pool = cand.living.filter(ok);
    if (!pool.length) pool = cand.seated.filter(ok);
    if (!pool.length) return h;
    const pick = pool[this.c.random() % pool.length]!;
    this.standby = pick;
    this.wraps.set(pick, -Infinity);
    this.wrapNow(pick, key, env.now);
    return { ...h, picks: h.picks + 1 };
  }

  private wrapNow(to: Pid, key: GameKey, now: number): void {
    const wk = this.c.wrapKey(this.o.sk, to, this.o.roomId, this.me, to);
    if (!wk) return;
    const w = this.c.seal(wk, fromHexSafe(key.sk), `vkey|${this.o.roomId}|${to}|${key.gid}|${key.gk}|${key.pk}`);
    this.wraps.set(to, now);
    this.outbox.push({ topic: 'room', fanout: 'all', msg: { t: 'vkey', from: this.me, to, gid: key.gid, gk: key.gk, gpk: key.pk, w } });
  }

  /** Host timers: re-wrap until confirmed (online devices only); send changed slices. */
  hostTick(room: RoomState<G>, env: HostEnv): void {
    const h = room.vault;
    const now = env.now;
    if (!h || !this.live(room) || this.s.get(room.game) === undefined) return;
    const key = this.key(h.gid, h.gk, h.gpk);
    if (!key) return;
    for (const [p, at] of this.wraps) {
      if (room.kicked.includes(p) || !room.members.includes(p)) this.wraps.delete(p);
      else if (now - at >= REWRAP_MS && env.age(p) < STANDBY_OFFLINE) this.wrapNow(p, key, now);
    }
    if (this.slicesDirty && this.slicesMsg && now - this.slicesSentAt >= SLICES_GAP) this.sendSlices(now);
  }

  private sendSlices(now: number): void {
    if (!this.slicesMsg) return;
    this.slicesDirty = false;
    this.slicesSentAt = now;
    this.outbox.push({ topic: 'room', fanout: 'all', msg: this.slicesMsg });
  }

  /** A member asked for the state (`need`): the slices go with the snapshot. */
  onNeed(room: RoomState<G>, now: number): void {
    if (!this.live(room) || !this.slicesMsg || now - this.needAt < 2_000) return;
    this.needAt = now;
    this.slicesDirty = true;
    if (now - this.slicesSentAt >= SLICES_GAP) this.sendSlices(now);
  }

  /** The deal is durable from the vault's side: another holder confirmed a box with the deal. */
  standbyReady(room: RoomState<G>): boolean {
    const h = room.vault;
    return !!h && this.live(room) && h.holders.some((p) => p !== this.me && room.members.includes(p) && !room.kicked.includes(p));
  }

  /** A private intent as the host's game sees it: opened, or null (cannot be opened: a no-op). */
  openIntent(i: Intent, room: RoomState<G>): Intent | null {
    const h = room.vault;
    if (!h || !this.live(room)) return i;
    const d = i.data as { k?: unknown; s?: unknown } | null;
    if (!d || typeof d !== 'object' || typeof d.k !== 'number' || typeof d.s !== 'string') return null;
    const k = this.key(h.gid, d.k);
    const seat = this.s.seatOf(room.game, room.members, i.pid);
    if (!k || seat < 0) return null;
    const sk = this.sliceKeyHost(k, i.pid, seat);
    const plain = sk && this.c.open(sk, d.s, this.intentAad(h.gid, k.gk, seat, i.seq, i.kind));
    const data = plain ? parseJson(unpad(plain)) : undefined;
    return data === undefined ? null : { ...i, data };
  }

  private intentAad(gid: string, gk: number, seat: number, seq: number, kind: string): string {
    return `intent|${this.o.roomId}|${gid}|${gk}|${seat}|${seq}|${kind}`;
  }

  /* ───────────── Every device ───────────── */

  /**
   * A private intent as it leaves this phone, sealed at send time to the seat key of a TRUSTED
   * header only. Null = not now: never sealed to a key this phone cannot verify.
   */
  sealIntent(i: Intent, room: RoomState<G>): Intent | null {
    if (!room.vault) return i;
    if (!this.live(room)) return null;
    const h = this.trust(room.vault);
    if (!h) return null;
    const seat = this.s.seatOf(room.game, room.members, this.me);
    if (seat < 0) return null;
    const plain = pad(JSON.stringify(i.data), this.s.pads.intent);
    if (!plain) {
      this.tooBigFlag = true;
      return null;
    }
    const k = this.sliceKeyMember(h.gid, h.gk, h.gpk, seat);
    if (!k) return null;
    return { ...i, data: { k: h.gk, s: this.c.seal(k, plain, this.intentAad(h.gid, h.gk, seat, i.seq, i.kind)) } };
  }

  /**
   * After the node adopted a snapshot. A holder opens a trusted box when it is not older than what it
   * holds; a demoted host keeps its own latest game. Returns whether the member should report its
   * revision at once (a new deal: the host waits for every online member before the cards open).
   */
  adopted(room: RoomState<G>, prev: RoomState<G> | null, now: number): { report: boolean } {
    const gid = this.s.gid(room.game);
    if (prev && this.s.get(prev.game) !== undefined && prev.vault) {
      // Demoted: what this device hosted is the newest it knows.
      const pg = this.s.gid(prev.game);
      if (pg && (!this.held || this.held.gid !== pg || this.held.vrev <= prev.vault.vrev)) this.held = { gid: pg, vrev: prev.vault.vrev, game: prev.game };
      this.resetHost();
    }
    if (gid === null) {
      // Back in the lobby: nothing to keep.
      if (this.keys.length || this.pin || this.held) this.forget();
      return { report: false };
    }
    const h = this.live(room) ? this.trust(room.vault) : null;
    if (h) {
      if (!this.held || this.held.gid !== h.gid || h.vrev >= this.held.vrev) {
        const secret = this.openBox(h, room.game);
        if (secret !== undefined) {
          const full = this.s.restore(room.game, secret);
          if (full !== room.game) {
            this.held = { gid: h.gid, vrev: h.vrev, game: full };
            this.ack(h.gid, h.gk, h.vrev, false);
          }
        }
      }
      if (this.held && this.held.gid !== h.gid) this.held = null;
      if (this.sliceGid !== h.gid) {
        this.sliceGid = h.gid;
        this.srev = -1;
        this.mine = null;
        this.behindSince = null;
      }
    }
    if (this.buffered) {
      const b = this.buffered;
      this.buffered = null;
      this.onSlices(b, room);
    }
    let report = false;
    if (h && this.seenGid !== h.gid) {
      this.seenGid = h.gid;
      report = true;
    }
    void now;
    return { report };
  }

  /** `vkey`, `vack` and `slices`. */
  receive(msg: Msg<G>, room: RoomState<G>, isHost: boolean, now: number): void {
    switch (msg.t) {
      case 'vkey':
        if (!isHost) this.onVkey(msg, room);
        break;
      case 'vack':
        if (isHost) this.onVack(msg, room);
        break;
      case 'slices':
        // Slices come from the host only (a standby or any other member cannot send them).
        if (!isHost && msg.from === room.host) {
          // Progress: slices are arriving (during a burst the header may run ahead of them for a while).
          if (this.behindSince !== null) this.behindSince = now;
          this.onSlices(msg, room);
        }
        break;
    }
  }

  private onVkey(msg: Extract<Msg<G>, { t: 'vkey' }>, room: RoomState<G>): void {
    // Only from the current host, only for this device; the key must match its public half.
    if (msg.to !== this.me || msg.from !== room.host || room.kicked.includes(msg.from)) return;
    let k = this.key(msg.gid, msg.gk, msg.gpk);
    if (!k) {
      const wk = this.c.wrapKey(this.o.sk, msg.from, this.o.roomId, this.me, msg.from);
      const plain = wk && this.c.open(wk, msg.w, `vkey|${this.o.roomId}|${this.me}|${msg.gid}|${msg.gk}|${msg.gpk}`);
      if (!plain || plain.length !== 32) return;
      let hex = '';
      for (const b of plain) hex += b.toString(16).padStart(2, '0');
      // Self-authenticating: the key must be the secret of the public key it came with. It is used
      // only with a header that verifies against the pin, so a hijacker's key is inert.
      if (this.c.pkOf(hex) !== msg.gpk) return;
      k = { gid: msg.gid, gk: msg.gk, sk: hex, pk: msg.gpk };
      this.addKey(k);
    }
    let vrev = 0;
    const h = this.live(room) ? this.trust(room.vault) : null;
    if (h && h.gid === k.gid && h.gk === k.gk && h.gpk === k.pk) {
      const secret = this.openBox(h, room.game);
      if (secret !== undefined) {
        const full = this.s.restore(room.game, secret);
        if (full !== room.game && (!this.held || this.held.gid !== h.gid || h.vrev >= this.held.vrev)) this.held = { gid: h.gid, vrev: h.vrev, game: full };
        vrev = h.vrev;
      }
    }
    this.ack(k.gid, k.gk, vrev, true);
  }

  /** Confirm a key (and the newest box opened with it) to the host. */
  private ack(gid: string, gk: number, vrev: number, always: boolean): void {
    const tag = `${gid}/${gk}/${vrev > 0 ? 1 : 0}`;
    if (!always && this.lastAck === tag) return;
    if (!this.key(gid, gk)) return;
    this.lastAck = tag;
    this.outbox.push({ topic: 'inbox', fanout: 'all', msg: { t: 'vack', from: this.me, gid, gk, vrev } });
  }

  private onVack(msg: Extract<Msg<G>, { t: 'vack' }>, room: RoomState<G>): void {
    const h = room.vault;
    if (!h || msg.gid !== h.gid || msg.gk !== h.gk || !this.wraps.has(msg.from)) return;
    // Confirmed with a box (the deal is in every box of this deal): a holder from now on.
    if (msg.vrev >= 1) {
      this.wraps.delete(msg.from);
      if (!h.holders.includes(msg.from)) this.confirmed.add(msg.from);
      if (this.standby === msg.from) this.standby = null;
    }
  }

  private onSlices(msg: Extract<Msg<G>, { t: 'slices' }>, room: RoomState<G>): void {
    const h = this.live(room) ? this.trust(room.vault) : null;
    // Only slices for the TRUSTED header's key: a member cannot forge them (it has no game key), and
    // a hijacker's own key is never trusted.
    if (!h || msg.gid !== h.gid || msg.gk !== h.gk || msg.gpk !== h.gpk) {
      if (!this.buffered || msg.srev > this.buffered.srev) this.buffered = msg;
      return;
    }
    // Never older than what this phone had (also across a restart), never far ahead of the header.
    const floor = Math.max(this.sliceGid === msg.gid ? this.srev : -1, this.pin?.gid === msg.gid ? this.pin.srev : -1);
    if (msg.srev <= floor || msg.srev > h.srev + SREV_AHEAD) return;
    const seat = this.s.seatOf(room.game, room.members, this.me);
    if (seat < 0 || seat >= msg.s.length) {
      this.mine = null;
      return;
    }
    const k = this.sliceKeyMember(msg.gid, msg.gk, msg.gpk, seat);
    const plain = k && this.c.open(k, msg.s[seat]!, this.sliceAad(msg.gid, msg.gk, msg.srev, seat));
    const data = plain ? parseJson(unpad(plain)) : undefined;
    if (data === undefined) return;
    this.sliceGid = msg.gid;
    this.srev = msg.srev;
    if (this.pin?.gid === msg.gid) this.pin = { ...this.pin, srev: msg.srev };
    this.behindSince = null;
    this.mine = { gid: msg.gid, srev: msg.srev, data };
  }

  /**
   * Member timers: ask again when the header shows newer slices than this phone has and the host
   * spoke since without sending them; never into a silent host (a new host's snapshot brings them),
   * and on one relay (the write budget, §12).
   */
  memberTick(room: RoomState<G>, now: number, hostHeardAt: number): void {
    const h = this.live(room) ? this.trust(room.vault) : null;
    if (!h || this.s.seatOf(room.game, room.members, this.me) < 0) {
      this.behindSince = null;
      return;
    }
    const behind = this.sliceGid !== h.gid || this.srev < h.srev;
    if (!behind) {
      this.behindSince = null;
      return;
    }
    this.behindSince ??= now;
    if (hostHeardAt - this.behindSince >= BEHIND_MS && now - this.needSentAt >= NEED_GAP) {
      this.needSentAt = now;
      this.outbox.push({ topic: 'inbox', fanout: 'one', msg: { t: 'need', from: this.me, ep: room.epoch, rev: room.rev } });
    }
  }
}
