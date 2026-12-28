/**
 * «Мафія» online for the screens: the generic net store plus this game's view, own slice and
 * actions. Import with `await import('../online/store')` only when the player chooses online play.
 */
import { computed, signal, type ReadonlySignal, type Signal } from '@preact/signals';
import { createNetStore, type NetStore, type NetStoreOptions } from '../../../core/net/store';
import { readStored, schedule } from '../../../core/state/storage';
import { newCode } from '../../../core/logic/room-code';
import type { Pid } from '../../../core/net/types';
import type { OnlineShell } from '../../../core/screens/online/Shared';
import { t } from '../../../core/i18n';
import { DEFAULT_RULES } from '../logic/engine';
import { daySecondsFor, setup } from '../state/store';
import {
  EMPTY_ROOM,
  MAFIA_ONLINE_V,
  TIMES,
  dueSlot,
  ONLINE_MAX,
  ONLINE_MIN,
  mafiaRules,
  nameAt,
  parseMafiaRoom,
  parseSlice,
  phaseOf,
  sliceFor,
  viewFor,
  type MafiaOnlineSettings,
  type MafiaRoom,
  type MafiaSlice,
  type MafiaView,
  type NightSec,
  type VoiceWhere,
} from './logic';

/** How long after its ack a phone waits for the echo in its slice before it sends its state again. */
export const RESYNC_MS = 6_000;
const K_MUTE = 'mafia:onlineMute';
const K_VOICED = 'mafia:onlineVoiced';
const VOICED_MAX = 64;
/** No ballot yet (a ballot is a seat or NOBODY = −1). */
const NO_TARGET = -99;

export interface MafiaOnline {
  net: NetStore<MafiaRoom>;
  shell: OnlineShell<MafiaRoom>;
  /** What this phone may show: the public part only. */
  view: ReadonlySignal<MafiaView | null>;
  /** This phone's own slice: its card and its own choices. Never another seat's. */
  slice: ReadonlySignal<MafiaSlice | null>;
  /** Room time, refreshed four times a second (timers). */
  now: ReadonlySignal<number>;
  /** The admin can deal: 5–16 members, everyone on the same rules version, in the lobby. */
  canDeal: ReadonlySignal<boolean>;
  /** The night length the admin picked in the lobby (an online-only setting). */
  nightSec: Signal<NightSec>;
  /** Where the narrator speaks (the admin's lobby setting, concept §8). */
  voice: Signal<VoiceWhere>;
  /** «Звук на цьому телефоні»: this phone's own mute, not room state. */
  localMute: Signal<boolean>;
  setLocalMute(on: boolean): void;
  /** The narrator said the lines of this step already (deal and phase counter; survives a reload). */
  voiced(key: string): boolean;
  markVoiced(key: string): void;
  /**
   * The game is locked (concept §2.4.6): the host cannot read it (both key holders gone, or a
   * hijack). `holders`: the names of the phones that can open it again.
   */
  lock: ReadonlySignal<{ locked: boolean; holders: string[]; holderPids: Pid[] }>;
  /**
   * Tonight's own picks (−1 = none), one per question. They live here, not in the screen, so the
   * slots send them while the form is covered, and a re-render or a cover keeps them (concept §5.6).
   */
  picks: ReadonlySignal<number[]>;
  /** Set tonight's pick for question `i` (the screen checks the mask first). False when the form is locked or paused. */
  pick(i: number, seat: number): boolean;
  createRoom(): Promise<string>;
  joinRoom(code: string): Promise<boolean>;
  setName(name: string): void;
  pushSettings(): void;
  deal(): boolean;
  seen(): void;
  next(): void;
  pause(): void;
  resume(): void;
  minute(): void;
  /**
   * The own choice in the step on screen: whom this phone put up, or its ballot (null: none). Shown from
   * the tap itself; the room confirms it a moment later.
   */
  mine: ReadonlySignal<number | null>;
  nominate(seat: number): void;
  withdraw(): void;
  ballot(target: number): void;
  closeVote(): void;
  kamikaze(seat: number): void;
  remove(seat: number): void;
  /** «Віддати місце»: an offline seat goes to a spectator's phone (concept §7). */
  reseat(seat: number, to: Pid): void;
  endGame(): void;
  /** «Завершити гру без розкриття ролей» (a locked game). */
  abandon(): void;
  again(): void;
}

/** The admin's offline Mafia setup as room settings (the table size comes from the room). */
export function settingsFromSetup(members: number, nightSec: NightSec, voice: VoiceWhere = 'off'): MafiaOnlineSettings {
  const s = setup.value;
  return {
    mafia: s.mafia,
    roles: s.roles.slice(),
    rules: { ...DEFAULT_RULES, ...s.rules, daySeconds: daySecondsFor(s, Math.max(ONLINE_MIN, members)) },
    nightSec,
    voice,
  };
}

let instance: Promise<MafiaOnline> | null = null;

export function openMafiaOnline(opts: Partial<NetStoreOptions<MafiaRoom>> = {}): Promise<MafiaOnline> {
  instance ??= build(opts);
  return instance;
}

async function build(opts: Partial<NetStoreOptions<MafiaRoom>>): Promise<MafiaOnline> {
  const net = await createNetStore<MafiaRoom>({
    gameId: 'mafia',
    rules: mafiaRules,
    parseGame: parseMafiaRoom,
    kindOf: (g) => (!!g && typeof g === 'object' && (g as { g?: unknown }).g === 'mafia' ? 'ours' : 'other-game'),
    stageOf: (r) => {
      const ph = phaseOf(r);
      return ph === 'lobby' ? 'lobby' : ph === 'end' ? 'over' : 'game';
    },
    maxMembers: ONLINE_MAX,
    ...opts,
  });
  const now = signal(net.roomNow());
  setInterval(() => (now.value = net.roomNow()), 250);
  const nightSec = signal<NightSec>(60);
  const voice = signal<VoiceWhere>('off');
  // This phone's narrator state: the mute and the lines already said (public step keys only).
  const prefs = opts.memory ? new Map<string, string>() : await readStored('mafia:online');
  const parse = (k: string): unknown => {
    try {
      return JSON.parse(prefs.get(k) ?? 'null');
    } catch {
      return null;
    }
  };
  const localMute = signal(parse(K_MUTE) === true);
  const voicedRaw = parse(K_VOICED);
  let voicedKeys: string[] = Array.isArray(voicedRaw) ? voicedRaw.filter((x): x is string => typeof x === 'string' && x.length <= 80).slice(-VOICED_MAX) : [];
  const store = (k: string, v: () => unknown) => {
    if (!opts.memory) schedule(k, v, 300);
  };
  const picks = signal<number[]>([-1, -1]);

  const members = computed(() => net.members.value.map((m) => m.pid));
  const view = computed(() => {
    const room = net.room.value;
    const me = net.me.value;
    if (!room || !me) return null;
    return viewFor(room.game, me, members.value, room.members, now.value);
  });
  const slice = computed<MafiaSlice | null>(() => {
    const room = net.room.value;
    const v = view.value;
    if (!room || !v || v.mySeat < 0) return null;
    // The vault's slice, opened by this phone (its revision is the vault's). Without a vault (tests,
    // the plain adapter) or on the host, it is computed from the private part held in memory.
    const sealed = net.slice.value;
    if (sealed && sealed.gid === room.game.gid) {
      const sl = parseSlice(sealed.data, room.game.seats.length);
      return sl && sl.seat === v.mySeat ? { ...sl, srev: sealed.srev } : null;
    }
    if (room.game.secret) return sliceFor(room.game, v.mySeat);
    return null;
  });
  const lock = computed(() => {
    const room = net.room.value;
    const vv = net.vault.value;
    const h = room?.vault;
    if (!room || !h || !room.game.pub || h.gid !== room.game.gid) return { locked: false, holders: [], holderPids: [] };
    // Only a header this phone verified counts: a forged one (a hijack) is a lock, and its holders are not shown.
    const holders = vv?.holders ?? [];
    const holderPids = holders.filter((p) => room.members.includes(p) && !room.kicked.includes(p));
    return { locked: !vv || !vv.trusted || !holders.includes(room.host), holders: holderPids.map((p) => nameAt(room.game, room.members.indexOf(p))), holderPids };
  });
  /** The slice belongs to exactly the state this phone shows (the header's revision): echoes compare. */
  const sliceCurrent = (sl: MafiaSlice | null) => {
    const h = net.room.value?.vault;
    return !!sl && (!h || sl.srev === h.srev);
  };
  const canDeal = computed(() => {
    const room = net.room.value;
    const v = view.value;
    if (!room || !v || !net.amAdmin.value || v.phase !== 'lobby' || !room.game.settings) return false;
    const n = members.value.length;
    return n >= ONLINE_MIN && n <= ONLINE_MAX && members.value.every((p) => room.game.vers[room.members.indexOf(p)] === MAFIA_ONLINE_V);
  });
  const act = (kind: string, data: unknown = null) => net.act(kind, data);
  /** Game intents carry the deal id and the step they belong to (a stale one is a no-op). */
  const stepAct = (kind: string, extra: Record<string, unknown> = {}) => {
    const v = view.value;
    if (v?.gid) act(kind, { gid: v.gid, step: v.step, ...extra });
  };
  const sendName = () => act('mafia:name', { name: net.profileName.value, v: MAFIA_ONLINE_V });

  /*
   * The night's slots (concept §5.4), state-based: at each slot time (+ this phone's random 0–2 s)
   * a living phone enqueues ONE `mafia:form` carrying its current picks, unless one is still
   * unacked; then that one is brought up to date in place, so a resend carries the current state
   * (the plain adapter's stand-in for sealing at send time, M3). Without loss every living phone
   * sends exactly one intent per slot, whatever it picked or changed.
   */
  type FormData = { gid: string; night: number; slot: number; a: number; b: number };
  let night = { key: '', slot: -1, data: null as FormData | null, jitter: [] as number[], wasInFlight: false, ackedAt: 0 };
  const nightTick = () => {
    const v = view.value;
    const sl = slice.value;
    const room = net.room.value;
    if (!v || !room || v.phase !== 'night' || !v.meAlive || !v.sched || !v.gid || !sl?.asks) return;
    const key = `${v.gid}:${v.night}`;
    const echo = sl.mine ?? [];
    if (night.key !== key) {
      // A new night (or a reload mid-night): start from what the host holds.
      picks.value = [echo[0] ?? -1, echo[1] ?? -1];
      night = { key, slot: sl.fs ?? -1, data: null, jitter: v.sched.slots.map(() => Math.floor(Math.random() * TIMES.slotJitter)), wasInFlight: false, ackedAt: Date.now() };
    }
    if (!v.sched.running) return;
    const inFlight = net.unacked('mafia:form');
    if (night.wasInFlight && !inFlight) night.ackedAt = Date.now();
    night.wasInFlight = inFlight;
    const due = dueSlot(v.sched.slots, net.roomNow(), night.jitter);
    const [a = -1, b = -1] = picks.value;
    if (due > night.slot) {
      // At most one form in flight: an unacked one is brought up to date (sealed at send time).
      if (inFlight && night.data) Object.assign(night.data, { slot: due, a, b });
      else {
        night.data = { gid: v.gid, night: v.night, slot: due, a, b };
        act('mafia:form', night.data);
      }
      night.slot = due;
      night.wasInFlight = true;
      return;
    }
    // State-based (concept §2.4.6, §5.4): after an unlock or a host change, the host's echo of this
    // phone's form may lack what it sent. Compared only with a slice of exactly the state on screen,
    // never while locked, and only a while after the ack (the echo follows the snapshot).
    if (inFlight || night.slot < 0 || lock.value.locked || !sliceCurrent(sl) || Date.now() - night.ackedAt < RESYNC_MS) return;
    const n = sl.asks.length;
    if ((sl.fs ?? -1) < night.slot || [a, b].slice(0, n).some((x, i) => (echo[i] ?? -1) !== x)) {
      night.data = { gid: v.gid, night: v.night, slot: night.slot, a, b };
      act('mafia:form', night.data);
      night.wasInFlight = true;
    }
  };
  /**
   * The tap on a name, shown before the room has answered. It holds for its step and gives way to what the
   * room says once that had the time to arrive (the room may have refused it).
   */
  const chosen = signal<{ key: string; seat: number | null; kind: string } | null>(null);
  let chosenAt = 0;
  const stepKey = () => (view.value?.gid ? `${view.value.gid}:${view.value.step}` : '');
  const choose = (kind: string, seat: number | null) => {
    chosenAt = Date.now();
    chosen.value = { key: stepKey(), seat, kind };
  };
  const mine = computed(() => {
    const c = chosen.value;
    return c && c.key === stepKey() ? c.seat : (slice.value?.mine?.[0] ?? null);
  });
  const chosenTick = () => {
    const c = chosen.value;
    if (!c) return;
    if (c.key === stepKey() && net.unacked(c.kind)) chosenAt = Date.now();
    else if (c.key !== stepKey() || (Date.now() - chosenAt >= RESYNC_MS && sliceCurrent(slice.value))) chosen.value = null;
  };
  /** The own ballot, state-based like the form: sent again when the host's echo lacks it. */
  let ballot = { key: '', target: NO_TARGET, wasInFlight: false, ackedAt: 0 };
  const ballotTick = () => {
    const v = view.value;
    const sl = slice.value;
    if (!v || v.phase !== 'vote' || !v.meAlive || !v.gid || ballot.key !== `${v.gid}:${v.step}`) return;
    const inFlight = net.unacked('mafia:ballot');
    if (ballot.wasInFlight && !inFlight) ballot.ackedAt = Date.now();
    ballot.wasInFlight = inFlight;
    if (inFlight || lock.value.locked || !sliceCurrent(sl) || Date.now() - ballot.ackedAt < RESYNC_MS) return;
    if ((sl!.mine?.[0] ?? NO_TARGET) !== ballot.target) {
      act('mafia:ballot', { gid: v.gid, step: v.step, target: ballot.target });
      ballot.wasInFlight = true;
    }
  };
  setInterval(() => {
    nightTick();
    ballotTick();
    chosenTick();
  }, 250);

  const o: MafiaOnline = {
    net,
    shell: {
      net,
      game: 'mafia',
      invite: () => t('mafia.online.shareText', { code: net.code.value ?? '' }),
      nameOf: (pid: Pid) => {
        const room = net.room.value;
        return room ? nameAt(room.game, room.members.indexOf(pid)) : '';
      },
      setName: (name) => o.setName(name),
      createRoom: () => o.createRoom(),
      joinRoom: (code) => o.joinRoom(code),
    },
    view,
    slice,
    now,
    canDeal,
    nightSec,
    voice,
    lock,
    localMute,
    setLocalMute(on) {
      localMute.value = on;
      store(K_MUTE, () => on);
    },
    voiced: (key) => voicedKeys.includes(key),
    markVoiced(key) {
      if (voicedKeys.includes(key)) return;
      voicedKeys = [...voicedKeys, key].slice(-VOICED_MAX);
      store(K_VOICED, () => voicedKeys);
    },
    picks,
    pick(i, seat) {
      const v = view.value;
      if (!v || v.phase !== 'night' || !v.meAlive || !v.sched || !v.sched.running || net.roomNow() >= v.sched.lockAt) return false;
      const next = picks.value.slice();
      next[i] = seat;
      // A new first pick of a pair clears a second pick that now repeats it.
      if (i === 0 && next[1] === seat) next[1] = -1;
      picks.value = next;
      return true;
    },
    async createRoom() {
      const code = newCode();
      await net.create(code, EMPTY_ROOM);
      o.pushSettings();
      sendName();
      return code;
    },
    async joinRoom(code) {
      const ok = await net.join(code);
      if (ok) sendName();
      return ok;
    },
    setName(name) {
      const was = net.profileName.value;
      net.setProfileName(name);
      if (net.room.value && net.profileName.value !== was) sendName();
    },
    pushSettings() {
      const room = net.room.value;
      if (!net.amAdmin.value || !room) return;
      const ph = phaseOf(room.game);
      if (ph !== 'lobby' && ph !== 'end') return;
      act('mafia:settings', { round: room.game.round, settings: settingsFromSetup(members.value.length, nightSec.value, voice.value) });
    },
    deal() {
      const room = net.room.value;
      if (!room || !canDeal.value) return false;
      o.pushSettings();
      act('mafia:deal', { round: room.game.round });
      // From now on a new phone asks the admin first (concept §7).
      net.setOpen(false);
      return true;
    },
    seen: () => stepAct('mafia:seen'),
    next: () => stepAct('mafia:next'),
    pause: () => stepAct('mafia:pause'),
    resume: () => stepAct('mafia:resume'),
    minute: () => stepAct('mafia:minute'),
    mine,
    nominate: (seat) => {
      choose('mafia:nominate', seat);
      stepAct('mafia:nominate', { seat });
    },
    withdraw: () => {
      choose('mafia:withdraw', null);
      stepAct('mafia:withdraw');
    },
    ballot: (target) => {
      const v = view.value;
      if (!v?.gid) return;
      ballot = { key: `${v.gid}:${v.step}`, target, wasInFlight: true, ackedAt: Date.now() };
      choose('mafia:ballot', target);
      stepAct('mafia:ballot', { target });
    },
    closeVote: () => stepAct('mafia:vote-close'),
    kamikaze: (seat) => stepAct('mafia:kamikaze', { seat }),
    remove: (seat) => {
      const v = view.value;
      if (v?.gid) act('mafia:remove', { gid: v.gid, seat });
    },
    reseat: (seat, to) => {
      const v = view.value;
      if (v?.gid) act('mafia:reseat', { gid: v.gid, seat, to });
    },
    abandon: () => {
      const v = view.value;
      if (v?.gid) act('mafia:abandon', { gid: v.gid });
    },
    endGame: () => {
      const v = view.value;
      if (v?.gid) act('mafia:end', { gid: v.gid });
    },
    again: () => {
      const v = view.value;
      if (!v?.gid) return;
      act('mafia:again', { gid: v.gid });
      net.setOpen(true);
    },
  };
  return o;
}
