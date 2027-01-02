/**
 * The UI-facing state of online play, game-agnostic (contract: docs/concepts/07-online-ui-contract.md).
 * It wires one OnlineSession to storage (`net:device`, `net:profile`, `net:session`, validated when
 * read) and exposes signals for the screens. Load it only with a dynamic import: nothing in the
 * offline path may import src/core/net.
 */
import { batch, signal, type Signal } from '@preact/signals';
import { keepCorrupt, readStored, schedule } from '../state/storage';
import { cleanLine } from '../logic/text';
import { isObj, own } from '../state/data';
import { dropped, K_SESSION, parseStage, SESSION_MAX_AGE, type Stage } from '../state/dropped';
import { adminSeat, chainHead } from './admin';
import { formatCode, readCode } from '../logic/room-code';
import { fromB64, toB64 } from './crypto';
import { newDeviceSecret } from './identity';
import { isFile, isRoomState } from './protocol';
import { OnlineSession, type SavedSession, type SessionOptions } from './session';
import { NET_TIMING } from './timing';
import { parseVaultSaved } from './vault';
import type { GameRules, Pid, RoomState, View } from './types';

/* ───────────── Types the screens use ───────────── */

/** Where the connection stands. */
export type NetPhase =
  /** No room. */
  | 'idle'
  /** Joining: looking for the room (up to 30 s). */
  | 'searching'
  /** In the room (lobby or game). */
  | 'joined'
  /** Stopped with an error (see `error`). */
  | 'failed';

export type NetError =
  /** No relay could be reached within 10 s. */
  | 'no-relay'
  /** Relays answered but no host welcomed us within 30 s (wrong code, or the room is gone). */
  | 'not-found'
  /** The admin removed this device from the room. */
  | 'kicked'
  /** The room was closed (a game running) and the admin answered «Ні». */
  | 'denied'
  /** The room has as many players as the game takes. */
  | 'full'
  /** The code belongs to a room of another game. */
  | 'wrong-game'
  /** A room of this game that another version of the app made; the two cannot play together. */
  | 'other-version'
  /** This device's seat went on with another device of the same name (§18.2). */
  | 'moved';

export type Presence = 'online' | 'unstable' | 'offline';

export interface Member {
  pid: Pid;
  presence: Presence;
  host: boolean;
  /** Holds admin rights: the chain head, or the device its player came back with (§18.2). */
  admin: boolean;
  /** Acts for an absent admin. */
  acting: boolean;
  me: boolean;
}

export type NetNotice =
  | { kind: 'acting-admin'; pid: Pid }
  | { kind: 'admin-back'; pid: Pid }
  | { kind: 'clock' }
  /** Somebody came back to their seat with another device (§18.2): everyone is told. */
  | { kind: 'returned'; pid: Pid }
  /** A message did not fit on the wire (concept 10 §2.6): shown, logged, retried; never silent. */
  | { kind: 'too-big' };

export interface ConnStatus {
  /** Relays connected / in use. */
  open: number;
  total: number;
  /** This device has heard nothing from any relay for 15 s («Немає зв’язку»). */
  lost: boolean;
  /** Host silent: 'ok' < 35 s ≤ 'waiting' (watch mode, «Чекаємо на хоста…»). */
  host: 'ok' | 'waiting';
  /** A relay rejected our timestamps («Перевір час на телефоні»). */
  clockIssue: boolean;
}

/** A room that can be resumed after an app restart. */
export interface Resumable {
  game: string;
  code: string;
  savedAt: number;
}

/* ───────────── Storage ───────────── */

const K_DEVICE = 'net:device';
const K_PROFILE = 'net:profile';
/** The files of the room in `net:session` (./shelf.ts): apart, so that a step of the game does not write them all again. */
const K_FILES = 'net:files';
/** A shelf is written when it has rested for this long. */
const FILES_REST_MS = 500;
const NAME_MAX = 24;

interface StoredSession<G> {
  v: 1;
  game: string;
  code: string;
  savedAt: number;
  /** For the menu's offer to come back (core/state/dropped.ts reads these without this file). */
  stage: Stage;
  left?: boolean;
  saved: SavedSession<G>;
}

function parseDevice(raw: unknown): Uint8Array<ArrayBuffer> | null {
  const b = typeof raw === 'string' ? fromB64(raw) : null;
  return b && b.length === 32 ? b : null;
}

export function parseProfile(raw: unknown): { name: string } | null {
  if (!isObj(raw)) return null;
  return { name: cleanLine(own(raw, 'name'), NAME_MAX) };
}

/**
 * Whose room it is by the tag in its state: 'mafia', 'bunker-2' (a game may add its rules' version).
 * Spy's rooms came first and have none.
 */
function roomGame(g: unknown): string | null {
  if (!isObj(g)) return null;
  const tag = own(g, 'g');
  if (tag === undefined) return 'spy';
  return typeof tag === 'string' ? (/^[a-z]{1,16}/.exec(tag)?.[0] ?? null) : null;
}

function isView(x: unknown): x is View {
  return isObj(x) && Array.isArray(x.succ) && isObj(x.ages) && typeof x.stable === 'number';
}

/** A saved session, validated; the game state through the game's own parser. */
/** The old value when the new one says the same: a screen is then not drawn again for nothing (the refresh runs every second). */
const kept = <T>(was: T, is: T): T => (JSON.stringify(was) === JSON.stringify(is) ? was : is);

export function parseStoredSession<G>(raw: unknown, parseGame: (g: unknown) => G | null, now = Date.now()): StoredSession<G> | null {
  if (!isObj(raw) || own(raw, 'v') !== 1) return null;
  const game = own(raw, 'game');
  const code = readCode(String(own(raw, 'code') ?? ''));
  const savedAt = own(raw, 'savedAt');
  const saved = own(raw, 'saved');
  if (typeof game !== 'string' || !code || typeof savedAt !== 'number' || !isObj(saved)) return null;
  if (now - savedAt > SESSION_MAX_AGE || savedAt - now > 5 * 60_000) return null;
  const node = own(saved, 'node');
  if (!isObj(node)) return null;
  const room = own(node, 'room');
  let parsedRoom: RoomState<G> | null = null;
  if (room !== null) {
    if (!isRoomState(room)) return null;
    const g = parseGame(room.game);
    if (g === null) return null;
    parsedRoom = { ...room, game: g };
  }
  const pending = own(node, 'pending');
  const view = own(node, 'view');
  const key = own(saved, 'key');
  const kg = own(saved, 'kg');
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
  return {
    v: 1,
    game,
    code,
    savedAt,
    stage: parseStage(own(raw, 'stage')),
    ...(own(raw, 'left') === true ? { left: true } : {}),
    saved: {
      node: {
        room: parsedRoom,
        nextSeq: Math.max(1, Math.floor(num(own(node, 'nextSeq')) ?? 1)),
        pending: Array.isArray(pending)
          ? pending.filter((i): i is { pid: Pid; seq: number; kind: string; data: unknown } => isObj(i) && typeof i.pid === 'string' && Number.isSafeInteger(i.seq) && typeof i.kind === 'string' && (i.file === undefined || isFile(i.file))).slice(-500)
          : [],
        view: isView(view) ? view : null,
        viewAt: num(own(node, 'viewAt')) ?? 0,
        admitted: own(node, 'admitted') === true,
        offset: num(own(node, 'offset')),
        offsetSamples: Array.isArray(own(node, 'offsetSamples')) ? (own(node, 'offsetSamples') as unknown[]).filter((x): x is number => typeof x === 'number' && Number.isFinite(x)).slice(-5) : [],
        // The vault's game keys (concept 10 §2.4.3), validated; anything else is dropped.
        ...(own(node, 'vault') !== undefined ? { vault: parseVaultSaved(own(node, 'vault')) ?? undefined } : {}),
      },
      key: typeof key === 'string' && key.length <= 64 ? key : null,
      kg: Number.isSafeInteger(kg) && (kg as number) >= 0 ? (kg as number) : 0,
    },
  };
}

/** Whatever is no file is refused by the shelf itself; here only the shape and the size. */
export function parseFiles(raw: unknown): { code: string; f: string[] } | null {
  if (!isObj(raw)) return null;
  const code = readCode(String(own(raw, 'code') ?? ''));
  const f = own(raw, 'f');
  return code && Array.isArray(f) && f.length <= FILES_MAX && f.every(isFile) ? { code, f } : null;
}

/* ───────────── The store ───────────── */

const NO_FILES: ReadonlyMap<string, string> = new Map();
/** Files of one room at the most: a dozen chains and what waits for its state. */
const FILES_MAX = 200;

export interface NetStore<G> {
  phase: Signal<NetPhase>;
  error: Signal<NetError | null>;
  /** The room code as it is shown: «A7K3M». */
  code: Signal<string | null>;
  me: Signal<Pid | null>;
  room: Signal<RoomState<G> | null>;
  members: Signal<Member[]>;
  amHost: Signal<boolean>;
  /** Admin rights now (the chain head, or acting for an absent admin). */
  amAdmin: Signal<boolean>;
  /** This device can hand the admin's rights on: the signed chain names its own key. */
  canTransfer: Signal<boolean>;
  status: Signal<ConnStatus>;
  /** Shown once each; the screen removes what it showed with `dismiss`. */
  notices: Signal<NetNotice[]>;
  /** Optional display name of this device («Твоє ім’я»). */
  profileName: Signal<string>;
  /** Joining a closed room: waiting for the admin's «Пустити» («Чекаємо, поки адмін пустить»). */
  asking: Signal<boolean>;
  /** Searching for the way back: after an app restart, or while the room looks into this name's seat (§18). */
  returning: Signal<boolean>;
  /**
   * This phone's sealed part of the game (concept 10 §2.4, the vault), opened: `{ gid, srev, data }`
   * (the deal, the vault's revision, the game's slice), or null. Games without a vault never set it.
   */
  slice: Signal<{ gid: string; srev: number; data: unknown } | null>;
  /**
   * The vault of the game in progress as this phone verified it: whether the room's header is
   * trusted (signed along the pinned key chain) and its key holders. Null without one.
   */
  vault: Signal<{ trusted: boolean; holders: Pid[] } | null>;
  /** The files the game's state names, by fingerprint, as far as they are here (./shelf.ts). */
  files: Signal<ReadonlyMap<string, string>>;
  resumable: Signal<Resumable | null>;
  /** The code typed here belongs to a room of this other game: the entry goes there and clears it. */
  strayed: Signal<{ game: string; code: string } | null>;
  /** Room time now (ms): timers. */
  roomNow(): number;
  /** `onTaken`: another room has this code (./open.ts). */
  create(code: string, game: G, onTaken?: () => void): Promise<void>;
  join(input: string): Promise<boolean>;
  resume(): Promise<void>;
  leave(): Promise<void>;
  /** `file`: something too big for the state that comes with the action. */
  act(kind: string, data: unknown, file?: string): void;
  /** An action of this kind is still waiting for the host's ack (state-based resends). */
  unacked(kind: string): boolean;
  kick(pid: Pid): void;
  transferAdmin(pid: Pid): void;
  /** Admin: let a waiting device in, or turn it away (closed rooms, concept 10 §7). */
  admit(pid: Pid): void;
  deny(pid: Pid): void;
  /** Admin: close the room to new devices (they ask first), or open it again. */
  setOpen(open: boolean): void;
  setProfileName(name: string): void;
  dismiss(n: NetNotice): void;
  /** App lifecycle (native pause/resume, visibility). */
  appPaused(): void;
  appResumed(): void;
  /** The page is closing (`pagehide`): say goodbye (§18.3). */
  appClosing(): void;
}

export interface NetStoreOptions<G> {
  gameId: string;
  rules: GameRules<G>;
  parseGame: (g: unknown) => G | null;
  /**
   * A cheap check of whose a room's state is (not a full parse): a code of another game's room, or of
   * a version of the app that plays by other rules, ends the join instead of misreading its state.
   * Default: ours.
   */
  kindOf?: (g: unknown) => 'ours' | 'other-game' | 'other-version';
  /** Where the game stands, for the offer to come back (§18.4). Default: always in the middle of it. */
  stageOf?: (g: G) => Stage;
  maxMembers: number;
  /** For tests: relays, sockets, timing, PBKDF2 cost. */
  session?: Partial<Pick<SessionOptions<G>, 'relays' | 'socket' | 'timing' | 'tickMs' | 'iterations'>>;
  /** For tests: skip storage. */
  memory?: boolean;
  /** For tests: how long joining searches (no relay / give up), ms. */
  search?: { noRelay: number; giveUp: number };
}

/** How long a device waiting for the admin's approval keeps asking before it gives up. */
const ASK_GIVE_UP_MS = 10 * 60_000;
/** …and one whose seat the room is looking into, or that waits for a new host. */
const RETURN_GIVE_UP_MS = 3 * 60_000;
/** Back after a restart: the room may be silent for this long (a lost host) before somebody is heard. */
const RESUME_GIVE_UP_MS = 45_000;

const SEARCH_NO_RELAY_MS = 10_000;
const SEARCH_GIVE_UP_MS = 30_000;
const REFRESH_MS = 1_000;

export async function createNetStore<G>(o: NetStoreOptions<G>): Promise<NetStore<G>> {
  const stored = o.memory ? new Map<string, string>() : await readStored('net:');
  const read = <T>(key: string, parse: (v: unknown) => T | null): T | null => {
    const s = stored.get(key);
    if (s === undefined) return null;
    // A saved session with a vault may hold a game key (concept 10 §2.4.3): when corrupt, it is
    // dropped, never kept aside (the exception to the keep-corrupt-data rule).
    const keep = (raw: string) => {
      if (key === K_SESSION && raw.includes('"vault"')) save(key, () => undefined);
      else keepCorrupt(key, raw);
    };
    try {
      const v = parse(JSON.parse(s));
      if (v === null) keep(s);
      return v;
    } catch {
      keep(s);
      return null;
    }
  };
  const save = (key: string, get: () => unknown, delay = 0) => {
    if (!o.memory) schedule(key, get, delay);
  };

  let device = read(K_DEVICE, parseDevice);
  if (!device) {
    device = newDeviceSecret();
    const d = device;
    save(K_DEVICE, () => toB64(d));
  }
  const deviceSecret = device;
  const profile = read(K_PROFILE, parseProfile) ?? { name: '' };
  // A room of another game or version is not ours to parse (nor to report as corrupt): skip it.
  const otherGame = (() => {
    const raw = stored.get(K_SESSION);
    if (raw === undefined) return false;
    try {
      const v: unknown = JSON.parse(raw);
      if (!isObj(v)) return false;
      if (typeof own(v, 'game') === 'string' && own(v, 'game') !== o.gameId) return true;
      const saved = own(v, 'saved');
      const node = isObj(saved) ? own(saved, 'node') : null;
      const room = isObj(node) ? own(node, 'room') : null;
      return isObj(room) && isObj(own(room, 'game')) && !!o.kindOf && o.kindOf(own(room, 'game')) !== 'ours';
    } catch {
      return false;
    }
  })();
  let storedSession = otherGame ? null : read(K_SESSION, (v) => parseStoredSession(v, o.parseGame));
  if (storedSession && storedSession.game !== o.gameId) storedSession = null;

  const s: NetStore<G> = {
    phase: signal('idle'),
    error: signal(null),
    code: signal(null),
    me: signal(null),
    room: signal(null),
    members: signal([]),
    amHost: signal(false),
    amAdmin: signal(false),
    canTransfer: signal(false),
    status: signal({ open: 0, total: 0, lost: false, host: 'ok', clockIssue: false }),
    notices: signal([]),
    profileName: signal(profile.name),
    asking: signal(false),
    returning: signal(false),
    slice: signal(null),
    vault: signal(null),
    files: signal(NO_FILES),
    resumable: signal(storedSession ? { game: storedSession.game, code: formatCode(storedSession.code), savedAt: storedSession.savedAt } : null),
    strayed: signal(null),
    roomNow: () => (session ? session.node.roomNow(session.clock()) : Date.now()),
    create: async (code, game, onTaken) => start(code, { create: { game }, onTaken }),
    join: async (input) => {
      const code = readCode(input);
      if (!code) return false;
      await start(code, {});
      return true;
    },
    resume: async () => {
      if (!storedSession) return;
      await start(storedSession.code, { restore: storedSession.saved });
    },
    leave: () => (leaving ??= depart().finally(() => (leaving = null))),
    act: (kind, data, file) => session?.act(kind, data, file),
    unacked: (kind) => !!session?.unacked(kind),
    kick: (pid) => session?.act('room:kick', { pid }),
    transferAdmin: (pid) => session?.transferAdmin(pid),
    admit: (pid) => session?.act('room:admit', { pid }),
    deny: (pid) => session?.act('room:deny', { pid }),
    setOpen: (open) => session?.act(open ? 'room:open' : 'room:lock', null),
    setProfileName: (name) => {
      const n = cleanLine(name, NAME_MAX);
      s.profileName.value = n;
      save(K_PROFILE, () => ({ name: n }), 300);
    },
    dismiss: (n) => {
      s.notices.value = s.notices.value.filter((x) => x !== n);
    },
    appPaused: () => session?.pause(),
    appResumed: () => session?.resume(),
    appClosing: () => session?.closing(),
  };

  let session: OnlineSession<G> | null = null;
  /** Counts the ways into a room: one that was given up while its keys were being made ends quietly. */
  let attempt = 0;
  /** On the way out: whoever opens the next room waits for it, a second «Вийти» is the same one. */
  let leaving: Promise<void> | null = null;
  let refreshTimer: ReturnType<typeof setInterval> | null = null;
  let searchTimer: ReturnType<typeof setTimeout> | null = null;
  let noRelayTimer: ReturnType<typeof setTimeout> | null = null;
  let lastActing: Pid | null = null;
  let clockShown = false;
  let code: string | null = null;
  /** Going back to a saved room: not «in» until somebody there was heard. */
  let resuming = false;
  /** The last game state checked with `kindOf`, and the answer. */
  let checkedGame: unknown = undefined;
  let kind: 'ours' | 'other-game' | 'other-version' = 'ours';
  let tooBigAt = -Infinity;
  /** The stored shelf, for the way back into its room. */
  let shelf = read(K_FILES, parseFiles);

  function stopTimers(): void {
    if (refreshTimer) clearInterval(refreshTimer);
    if (searchTimer) clearTimeout(searchTimer);
    if (noRelayTimer) clearTimeout(noRelayTimer);
    refreshTimer = searchTimer = noRelayTimer = null;
  }

  async function depart(): Promise<void> {
    attempt++;
    const cur = session;
    stopTimers();
    session = null;
    if (cur) {
      // Out of a running game with the button: the way back stays open (§18.4), a wrong tap costs nothing.
      const back = s.phase.value === 'joined' && storedSession?.code === code && storedSession.stage === 'game' && !!storedSession.saved.node.room && storedSession.saved.node.room.members.length > 1;
      await cur.leave();
      // Only now: a host that hands the room on saves it once more.
      if (back) keepLeft();
      else if (storedSession?.code === code) forget();
    }
    code = null;
    resetSignals();
  }

  /** Delete the saved room, including its key (review M5): on leave, kick or failure. */
  function forget(): void {
    storedSession = null;
    s.resumable.value = null;
    dropped.value = null;
    save(K_SESSION, () => undefined);
    if (shelf) save(K_FILES, () => undefined);
    shelf = null;
  }

  function keepLeft(): void {
    const entry: StoredSession<G> = { ...storedSession!, savedAt: Date.now(), left: true };
    storedSession = entry;
    s.resumable.value = { game: entry.game, code: formatCode(entry.code), savedAt: entry.savedAt };
    dropped.value = { game: entry.game, code: entry.code, stage: entry.stage, left: true };
    save(K_SESSION, () => entry, 0);
  }

  function resetSignals(): void {
    batch(() => {
      s.phase.value = 'idle';
      s.code.value = null;
      s.me.value = null;
      s.room.value = null;
      s.members.value = [];
      s.amHost.value = false;
      s.amAdmin.value = false;
      s.canTransfer.value = false;
      s.asking.value = false;
      s.returning.value = false;
      s.slice.value = null;
      s.vault.value = null;
      s.files.value = NO_FILES;
      s.notices.value = [];
    });
    checkedGame = undefined;
    kind = 'ours';
  }

  function fail(e: NetError): void {
    const cur = session;
    const c = code;
    attempt++;
    stopTimers();
    session = null;
    code = null;
    cur?.stop();
    // Another room this phone can go back to is not lost over a wrong code, nor any room over a lost network.
    if (storedSession?.code === c && e !== 'no-relay') forget();
    else if (storedSession) {
      s.resumable.value = { game: storedSession.game, code: formatCode(storedSession.code), savedAt: storedSession.savedAt };
      dropped.value = offerOf(storedSession);
    }
    batch(() => {
      resetSignals();
      // The code stays in its field: it may need one letter changed, or a second try.
      if (c) s.code.value = formatCode(c);
      s.phase.value = 'failed';
      s.error.value = e;
    });
  }

  const offerOf = (x: StoredSession<G>) => (x.stage === 'over' ? null : { game: x.game, code: x.code, stage: x.stage, left: !!x.left });

  async function start(c: string, extra: Partial<SessionOptions<G>>): Promise<void> {
    const mine = ++attempt;
    if (session || leaving) {
      await s.leave();
      // Leaving is an attempt of its own; anything beyond it is a newer wish than this one.
      if (attempt > mine + 1) return;
    }
    const current = ++attempt;
    code = c;
    resuming = !!extra.restore;
    batch(() => {
      s.error.value = null;
      s.phase.value = extra.create ? 'joined' : 'searching';
      s.returning.value = resuming;
      s.code.value = formatCode(c);
      dropped.value = null;
    });
    let entered = false;
    const fresh = await OnlineSession.start<G>({
      code: c,
      deviceSecret,
      rules: o.rules,
      maxMembers: o.maxMembers,
      ...o.session,
      ...extra,
      files: extra.restore && shelf?.code === c ? shelf.f : [],
      onFiles: (f) => {
        if (code !== c || current !== attempt) return;
        const mine = { code: c, f };
        shelf = mine;
        save(K_FILES, () => (shelf === mine ? mine : undefined), FILES_REST_MS);
      },
      onChange: () => refresh(),
      joinName: () => s.profileName.value,
      onTooBig: () => {
        // One notice per 30 s: a snapshot that does not fit is retried every few seconds.
        if (Date.now() - tooBigAt < 30_000) return;
        tooBigAt = Date.now();
        s.notices.value = [...s.notices.value, { kind: 'too-big' as const }].slice(-10);
      },
      onPersist: (saved) => {
        const room = saved.node.room;
        // Still at the door (perhaps with a wrong code): nothing to come back to, and the room this
        // phone can go back to must not give way to it.
        if (code !== c || !room || (!entered && current !== attempt)) return;
        const entry: StoredSession<G> = { v: 1, game: o.gameId, code: c, savedAt: Date.now(), stage: o.stageOf ? o.stageOf(room.game) : 'game', saved };
        storedSession = entry;
        // Write-ahead: immediately (the node calls this before anything leaves the device).
        save(K_SESSION, () => entry, 0);
      },
    });
    // «Скасувати» while the keys were being made (a second or so on an old phone): the room must not get a
    // guest who has already gone.
    if (current !== attempt) return fresh.stop();
    entered = true;
    session = fresh;
    s.me.value = fresh.pid;
    refreshTimer = setInterval(refresh, REFRESH_MS);
    if (!extra.create) {
      noRelayTimer = setTimeout(() => {
        if (session && session.status().relaysOpen === 0 && s.phase.value === 'searching') fail('no-relay');
      }, o.search?.noRelay ?? SEARCH_NO_RELAY_MS);
      const giveUp = o.search?.giveUp ?? (resuming ? RESUME_GIVE_UP_MS : SEARCH_GIVE_UP_MS);
      const startedAt = Date.now();
      const check = () => {
        if (!session || s.phase.value !== 'searching') return;
        // Waiting for the admin's approval: keep asking (bounded), the admin may be busy.
        const st = session.status();
        if (Date.now() - startedAt < (st.asking ? ASK_GIVE_UP_MS : st.returning ? RETURN_GIVE_UP_MS : 0)) {
          searchTimer = setTimeout(check, giveUp);
          return;
        }
        fail(session.status().relaysOpen === 0 ? 'no-relay' : 'not-found');
      };
      searchTimer = setTimeout(check, giveUp);
    }
    refresh();
  }

  /** §7.1: the host is amber after 35 s of silence and offline after 50 s. */
  function hostPresence(silence: number): Presence {
    return silence < 35_000 ? 'online' : silence < 50_000 ? 'unstable' : 'offline';
  }

  /** §7.1: a player is amber after 55 s unheard by the host and offline after 80 s. */
  function presence(age: number | undefined): Presence {
    if (age === undefined) return 'online';
    return age < 55_000 ? 'online' : age < 80_000 ? 'unstable' : 'offline';
  }

  function refresh(): void {
    const cur = session;
    if (!cur) return;
    const node = cur.node;
    const st = cur.status();
    const now = cur.clock();
    const room = node.room;
    const notices: NetNotice[] = [];
    for (const n of node.takeNotices()) {
      if (n.kind === 'kicked') {
        fail('kicked');
        return;
      }
      if (n.kind === 'denied' || n.kind === 'moved' || n.kind === 'full') {
        fail(n.kind);
        return;
      }
      if (n.kind === 'returned') notices.push({ kind: 'returned', pid: n.pid });
      // Which device holds the game is nothing a player has to know: the room's sheet says it.
      if (n.kind === 'too-big' && Date.now() - tooBigAt >= 30_000) {
        tooBigAt = Date.now();
        notices.push({ kind: 'too-big' });
      }
    }
    const acting = node.actingAdmin();
    // The admin on another device of theirs is still the admin: nothing to say.
    const seat = room ? adminSeat(room) : null;
    if (acting !== seat) {
      if (acting && acting !== lastActing) notices.push({ kind: 'acting-admin', pid: acting });
      if (!acting && lastActing && room) notices.push({ kind: 'admin-back', pid: chainHead(room.admin) });
    }
    lastActing = acting === seat ? null : acting;
    if (st.clockIssue && !clockShown) {
      clockShown = true;
      notices.push({ kind: 'clock' });
    }
    // A room of another game (a Spy code typed into Mafia) or of another version: leave it
    // instead of misreading its state.
    if (room && room.game !== checkedGame) {
      checkedGame = room.game;
      kind = o.kindOf ? o.kindOf(room.game) : 'ours';
    }
    if (room && kind !== 'ours') {
      const other = kind === 'other-game' ? roomGame(room.game) : null;
      const at = code;
      // In one step: whoever hears of the other room first tidies up after the error.
      batch(() => {
        fail(kind === 'other-game' ? 'wrong-game' : 'other-version');
        if (other && at) s.strayed.value = { game: other, code: at };
      });
      return;
    }
    const view = node.view;
    const head = room ? chainHead(room.admin) : null;
    const members: Member[] = room
      ? room.members
          .filter((p) => !room.kicked.includes(p))
          .map((p) => ({
            pid: p,
            presence: p === cur.pid ? 'online' : p === room.host ? hostPresence(node.hostSilence(now)) : presence(view?.ages[p]),
            host: p === room.host,
            admin: p === seat,
            acting: p === acting && p !== seat,
            me: p === cur.pid,
          }))
      : [];
    batch(() => {
      if (s.phase.value === 'searching' && node.joined && (!resuming || node.isHost || cur.heardRoom)) {
        s.phase.value = 'joined';
        if (searchTimer) clearTimeout(searchTimer);
        if (noRelayTimer) clearTimeout(noRelayTimer);
      }
      s.room.value = room;
      s.files.value = node.files();
      s.slice.value = node.vaultSlice();
      const vv = node.vaultView();
      const was = s.vault.value;
      if (!vv || !was || vv.trusted !== was.trusted || vv.holders.join() !== was.holders.join()) s.vault.value = vv;
      s.members.value = kept(s.members.value, members);
      s.amHost.value = node.isHost;
      s.asking.value = st.asking;
      s.returning.value = s.phase.value === 'searching' && (resuming || st.returning);
      s.amAdmin.value = !!room && (head === cur.pid || acting === cur.pid);
      s.canTransfer.value = head === cur.pid;
      s.status.value = kept(s.status.value, {
        open: st.relaysOpen,
        total: st.relays,
        lost: st.lastMessageAt === 0 ? false : Date.now() - st.lastMessageAt > 15_000 && st.relaysOpen === 0,
        host: node.isHost || node.hostSilence(now) < NET_TIMING.watchAfter ? 'ok' : 'waiting',
        clockIssue: st.clockIssue,
      });
      if (notices.length) s.notices.value = [...s.notices.value, ...notices].slice(-10);
    });
  }

  return s;
}
