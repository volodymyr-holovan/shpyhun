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
  game: G;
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
  | { t: 'claim'; from: Pid; ep: number; rev: number; rank: number }
  | { t: 'veto'; from: Pid; ep: number }
  | { t: 'handover'; from: Pid; ep: number; to: Pid };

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
   * The game is in a step of private picks (concept 10 §2.5): the host coalesces changes into one
   * snapshot per `Timing.quietCoalesce`, so snapshots follow bursts of picks, not each pick.
   */
  quiet?(game: G): boolean;
}

/** Things the UI should tell the player (§5, §7). */
export type Notice =
  | { kind: 'became-host' }
  | { kind: 'demoted'; host: Pid }
  | { kind: 'host-changed'; host: Pid }
  | { kind: 'joined' }
  | { kind: 'kicked' }
  /** The admin answered «Ні» to this device's request to join. */
  | { kind: 'denied' };
