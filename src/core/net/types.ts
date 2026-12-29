/**
 * Online play: the replicated room state and the messages of the room protocol
 * (docs/concepts/07-online.md §5–§7). Transport-agnostic: the transport authenticates `from`
 * (every Nostr event is signed by the sender's per-room key) and encrypts the body.
 */

/** A player id: the x-only public key of the device's per-room key pair (hex). */
export type Pid = string;

/** One link of the admin chain. Entry 0 names the creator; entry n is signed by the admin of entry n−1. */
export interface AdminEntry {
  n: number;
  to: Pid;
  sig: string;
}

/** An action a player asks the host to apply. `seq` counts 1, 2, 3… per player and room. */
export interface Intent {
  pid: Pid;
  seq: number;
  kind: string;
  data: unknown;
  /** A file that comes with it (./shelf.ts): the game gets its fingerprint (`GameCtx.file`). */
  file?: string;
}

/** The authoritative state: the host owns it, every member holds a full copy (owner's rule 4). */
export interface RoomState<G> {
  /** Fixed for the room's life; a snapshot with another id or creator is rejected. */
  roomId: string;
  creator: Pid;
  /** Fencing token: one host per epoch. */
  epoch: number;
  /** Increases on every applied change within the room. */
  rev: number;
  host: Pid;
  /** Admitted players in join order (the host included). */
  members: Pid[];
  kicked: Pid[];
  /** New members are admitted automatically while open (the lobby). */
  open: boolean;
  /**
   * Devices asking to join while the room is closed, waiting for the admin's «Пустити» / «Ні»
   * (`room:admit` / `room:deny`). Optional: rooms of older apps have none.
   */
  asks?: { pid: Pid; name: string }[];
  /** Room-key generation: increases on every kick (rekey, §4.1). */
  kg: number;
  admin: AdminEntry[];
  /** The last applied intent per player. Replicated, so a new host inherits it. */
  acks: Record<Pid, number>;
  /** The host that was lost at the last takeover, until it is heard again (acting admin, §5.4). */
  lostHost: Pid | null;
  /**
   * Seats that went on with another device of the same player (§18.2): old key → new key. Optional:
   * rooms of older apps have none.
   */
  moved?: Record<Pid, Pid>;
  /**
   * The sealed part of a game in progress (concept 10 §2.4, the vault): the header with the box only
   * the key holders can open. Optional (protocol stays 1): rooms without a vault have none. Only a
   * holder that hosts changes it; any other host carries it verbatim.
   */
  vault?: VaultHeader | null;
  game: G;
}

/** The vault's public header (concept 10 §2.4.2). */
export interface VaultHeader {
  /** The deal it belongs to, and the key generation (rotated when a holder is kicked). */
  gid: string;
  gk: number;
  /** The game key's public half (x-only hex). */
  gpk: string;
  /** Devices that confirmed the game key (vack), the dealer first: they rank first in a takeover. */
  holders: Pid[];
  /** The box's own monotonic revision (in its associated data; not the room's `rev`). */
  vrev: number;
  /** The private state, sealed for the holders, padded to a size fixed for the game (base64). */
  box: string;
  /** Revision of the latest `slices` message. */
  srev: number;
  /** Standbys picked for this deal so far (at most 3, concept §2.4.4). */
  picks: number;
  /** The room revision at the deal: members that reported it have the deal (durable, §2.4.7). */
  dr: number;
  /** The deal's first game key (generation 0): every phone pins it for the deal. */
  gpk0: string;
  /** Each rotation's new public key, signed by the key before it (generation 1, 2, …). */
  rot: { gk: number; gpk: string; sig: string }[];
  /**
   * Schnorr signature by the current game key over the whole header (`Vault.headerMsg`): only a
   * holder that hosts can write a header; a host without the key can only carry it verbatim.
   */
  sig: string;
}

/** The host's view of presence, carried with every snapshot and heartbeat. */
export interface View {
  /** Online members other than the host: the admin first, then join order (§7.2). */
  succ: Pid[];
  /** Milliseconds since the host last heard each member (the host itself: 0). */
  ages: Record<Pid, number>;
  /** The lowest `rev` every member in `succ` reported at this epoch (−1: none yet). Intents acked at or below it are durable. */
  stable: number;
}

export type Msg<G> =
  /** `known`: the sender was admitted before (the session sends it only under the room key, which proves it). */
  /** `n`: the joiner's optional display name, shown in the admin's late-join prompt. */
  | { t: 'hello'; from: Pid; ep: number; rev: number; known?: boolean; n?: string }
  | { t: 'snap'; from: Pid; ep: number; rev: number; hostNow: number; state: RoomState<G>; view: View }
  | { t: 'hb'; from: Pid; ep: number; rev: number; hostNow: number; view: View }
  /** `seen`: ms since the sender last heard the host (watch mode shares it, so one device's lost beats never trigger a takeover). */
  | { t: 'phb'; from: Pid; ep: number; rev: number; watch: boolean; seen: number }
  | { t: 'intent'; from: Pid; intent: Intent }
  | { t: 'need'; from: Pid; ep: number; rev: number }
  /** `h`: the claimant holds the vault's game key (holders win every comparison, concept 10 §2.4.5). */
  | { t: 'claim'; from: Pid; ep: number; rev: number; rank: number; h?: boolean }
  | { t: 'veto'; from: Pid; ep: number }
  | { t: 'handover'; from: Pid; ep: number; to: Pid }
  /** The host asks a member to say something at once (§18.2): somebody of the same name is at the door. */
  | { t: 'ping'; from: Pid; to: Pid }
  /** The sender's page is closing, or (`left`) the player left the room (§18.3): a hint, never a proof. */
  | { t: 'bye'; from: Pid; left?: boolean }
  /** The vault (concept 10 §2.4): the game key wrapped for one holder, its confirmation, and the per-seat slices. */
  | { t: 'vkey'; from: Pid; to: Pid; gid: string; gk: number; gpk: string; w: string }
  | { t: 'vack'; from: Pid; gid: string; gk: number; vrev: number }
  | { t: 'slices'; from: Pid; gid: string; gk: number; gpk: string; srev: number; s: string[] }
  /** The shelf (./shelf.ts): files the state names, and a question for those that are missing (`any`: to everybody, not only to the host). */
  | { t: 'files'; from: Pid; f: string[] }
  | { t: 'want'; from: Pid; w: string[]; any?: boolean };

/** Where a message goes: the room topic (everyone) or the inbox (the host); all room relays or one in rotation. */
export interface Out<G> {
  topic: 'room' | 'inbox';
  fanout: 'all' | 'one';
  msg: Msg<G>;
}

/** Signs with this device's per-room key. */
export interface Signer {
  sign(message: string): string;
}

/** Checks a signature by a player's key. */
export interface Verifier {
  verify(pid: Pid, message: string, sig: string): boolean;
}

/** What the room tells a game's pure transition. */
export interface GameCtx {
  /** The sender may use admin rights (chain head or acting admin). */
  admin: boolean;
  /** Room time (the creator's clock, continuous across hosts), ms. */
  now: number;
  /** Members that are not kicked, in join order. */
  members: Pid[];
  /**
   * Every member ever admitted, kicked ones included, in join order (`RoomState.members`: append-only,
   * so an index into it never changes). Always set by the node; optional for hand-made contexts.
   */
  roster?: Pid[];
  /** Members the host's view counts as online (heard within `Timing.online`; the host itself included). Always set by the node. */
  online?: Pid[];
  /**
   * Uniform unsigned 32-bit integers: crypto randomness on a real host, seeded in the simulator.
   * A game draws its random choices (a deal) from here, so `apply` stays a pure function of its inputs.
   */
  random?: () => number;
  /**
   * Room time at which this device last became host or resumed hosting after a gap (a restart, a
   * resume, a silence): a game can give phones a grace period to resend what went to the old host
   * (concept 10 §5.3). Always set by the node; optional for hand-made contexts.
   */
  hostSince?: number;
  /**
   * The host cannot open the vault (it is not a key holder): game intents are acked as no-ops and
   * `tick` is not run (concept 10 §2.4.6). Set by the node when a vault is in use.
   */
  locked?: boolean;
  /**
   * The vault's durability of the deal (concept 10 §2.4.7): a standby confirmed the game key and
   * every online member reported a revision with the deal. Absent without a vault (always durable).
   */
  vault?: { durable: boolean };
  /** The fingerprint of the file that came with the action, when it is one of the game's (`GameRules.files`). */
  file?: string;
}

/** What a game with files tells the shelf (./shelf.ts). The state names a file by its fingerprint. */
export interface GameFiles<G> {
  /** Is this text one of the game's files at all? It comes from another device. */
  accept(text: string): boolean;
  /** Every file the state names; the others are forgotten. */
  named(g: G): readonly string[];
  /** Those that some screen shows now: they do not wait for others. */
  due(g: G): readonly string[];
}

/** What a game with private state tells the vault (concept 10 §2.4, §11.4). */
export interface GameSecret<G> {
  /** The deal in progress that has a private part, or null (no game: no vault). */
  gid(g: G): string | null;
  /** The private part, present only on a key holder; undefined elsewhere. */
  get(g: G): unknown;
  /** The game without its private part (what goes on the wire and into storage). */
  strip(g: G): G;
  /** Put a private part (validated with `parse`) into a public game; the same `g` when it does not belong. */
  restore(g: G, secret: unknown): G;
  /**
   * Continue a held full game (public part and secret of one box) in the current public room: the
   * room's own public fields (names, versions) win; `g` when the held game is not this room's deal.
   */
  merge(g: G, held: G): G;
  /** A private part read from a box, validated against the public game; null when invalid. */
  parse(raw: unknown, g: G): unknown | null;
  /** Every seat's slice in seat order with the seat's device (pid from the roster). */
  slices(g: G, roster: readonly Pid[]): { pid: Pid; data: unknown }[];
  /** The seat of a device (index into `slices`), or −1 (a spectator). */
  seatOf(g: G, roster: readonly Pid[], pid: Pid): number;
  /** Standby candidates: devices of living seats, and of every seat (concept §2.4.4: never spectators). */
  standbys(g: G, roster: readonly Pid[]): { living: Pid[]; seated: Pid[] };
  /** Game intents that a locked game still applies (concept §2.4.6: the name, ending without the reveal). */
  pass: readonly string[];
  /** Padding in bytes (concept §2.5): the box (fixed per game, by the table size), one slice, one intent's data. */
  pads: { box(seats: number): number; slice: number; intent: number };
}

/** What a game provides to the room: pure transitions. Misfitting intents return the state unchanged (same object). */
export interface GameRules<G> {
  apply(game: G, intent: Intent, ctx: GameCtx): G;
  /** Time-driven changes, run by the host (for example a timer that ran out). Return the same object when nothing changes. */
  tick?(game: G, ctx: Omit<GameCtx, 'admin'>): G;
  /**
   * Intent kinds that carry a player's private choices (concept 10 §2.4.8, §12): their resends start
   * later (`Timing.privateResend`) and pause while the host is silent (`Timing.privateQuiet`, watch
   * mode), so a burst of them into a silent inbox does not eat the relays' write budget.
   */
  privateKinds?: readonly string[];
  /**
   * Intent kinds that say how something is now (a name, the settings, a ballot), not what has happened:
   * a newer one takes the place of one that has not left the device yet, so a finger that taps through
   * ten choices sends the first and the last. Said again word for word before the host has answered, it
   * is not sent a second time. Kinds that speak of the same thing (to put somebody up, to take that back)
   * stand together in a list.
   */
  lastWins?: readonly (string | readonly string[])[];
  /**
   * The game is in a step of private picks (concept 10 §2.5): the host coalesces changes into one
   * snapshot per `Timing.quietCoalesce`, so snapshots follow bursts of picks, not each pick.
   */
  quiet?(game: G): boolean;
  /** The game has a private part that only key holders may read (concept 10 §2.4: the vault). */
  secret?: GameSecret<G>;
  /** The game has files that are too big for its state. */
  files?: GameFiles<G>;
  /** The name everybody sees for a member (a typed one or «Гравець 3»): a returning player is found by it (§18.2). */
  nameOf?(game: G, pid: Pid, roster: readonly Pid[], members: readonly Pid[]): string;
  /**
   * A seat goes on with another device (§18.2). Only for a game whose state holds keys: one that
   * counts by the index in the member list has nothing to change.
   */
  moveSeat?(game: G, from: Pid, to: Pid): G;
  /** Has this member a place in the game that is running? A guest without one may still get the seat of the player they are (§18.2). */
  plays?(game: G, pid: Pid, roster: readonly Pid[]): boolean;
}

/** Things the UI should tell the player (§5, §7). */
export type Notice =
  | { kind: 'became-host' }
  | { kind: 'demoted'; host: Pid }
  | { kind: 'host-changed'; host: Pid }
  | { kind: 'joined' }
  | { kind: 'kicked' }
  /** The admin answered «Ні» to this device's request to join. */
  | { kind: 'denied' }
  /** Joining: every place in the room is taken. */
  | { kind: 'full' }
  /** This device's seat went on with another device of the same name (§18.2). */
  | { kind: 'moved' }
  /** A player came back with another device: said to everyone, so that no seat is taken in silence. */
  | { kind: 'returned'; pid: Pid }
  /** The vault could not seal a change: it overflowed its padding (fail closed, concept 10 §2.5). */
  | { kind: 'too-big' };
