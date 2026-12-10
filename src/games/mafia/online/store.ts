/**
 * «Мафія» online for the screens: the generic net store plus this game's view, own slice and
 * actions. Import with `await import('../online/store')` only when the player chooses online play.
 */
import { computed, signal, type ReadonlySignal, type Signal } from '@preact/signals';
import { createNetStore, type NetStore, type NetStoreOptions } from '../../../core/net/store';
import { newCode } from '../../../core/net/code';
import type { Pid } from '../../../core/net/types';
import type { OnlineShell } from '../../../core/screens/online/Shared';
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
} from './logic';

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
  nominate(seat: number): void;
  withdraw(): void;
  ballot(target: number): void;
  closeVote(): void;
  kamikaze(seat: number): void;
  remove(seat: number): void;
  endGame(): void;
  again(): void;
}

/** The admin's offline Mafia setup as room settings (the table size comes from the room). */
export function settingsFromSetup(members: number, nightSec: NightSec): MafiaOnlineSettings {
  const s = setup.value;
  return {
    mafia: s.mafia,
    roles: s.roles.slice(),
    rules: { ...DEFAULT_RULES, ...s.rules, daySeconds: daySecondsFor(s, Math.max(ONLINE_MIN, members)) },
    nightSec,
    voice: 'off',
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
    isGame: (g) => !!g && typeof g === 'object' && (g as { g?: unknown }).g === 'mafia',
    maxMembers: ONLINE_MAX,
    ...opts,
  });
  const now = signal(net.roomNow());
  setInterval(() => (now.value = net.roomNow()), 250);
  const nightSec = signal<NightSec>(60);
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
    // Stage M3 delivers the sealed slice here; until then the plain adapter computes it locally.
    const sealed = net.slice.value;
    if (sealed !== null) return parseSlice(sealed, room.game.seats.length);
    return sliceFor(room.game, v.mySeat);
  });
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
  let night = { key: '', slot: -1, data: null as FormData | null, sentAB: [-1, -1], jitter: [] as number[], host: '', resync: false };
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
      night = { key, slot: sl.fs ?? -1, data: null, sentAB: [echo[0] ?? -1, echo[1] ?? -1], jitter: v.sched.slots.map(() => Math.floor(Math.random() * TIMES.slotJitter)), host: room.host, resync: false };
    }
    if (room.host !== night.host) {
      night.host = room.host;
      night.resync = true;
    }
    if (!v.sched.running) return;
    const due = dueSlot(v.sched.slots, net.roomNow(), night.jitter);
    const inFlight = night.data !== null && (sl.fs ?? -1) < night.data.slot;
    const [a = -1, b = -1] = picks.value;
    if (due > night.slot) {
      if (inFlight) Object.assign(night.data!, { slot: due, a, b });
      else {
        night.data = { gid: v.gid, night: v.night, slot: due, a, b };
        act('mafia:form', night.data);
      }
      night.slot = due;
      night.sentAB = [a, b];
      night.resync = false;
      return;
    }
    // A new host that lacks what this phone sent (an unlock or a takeover): send the current state again.
    if (night.resync && !inFlight && night.slot >= 0 && (sl.fs ?? -1) >= 0 && ((echo[0] ?? -1) !== night.sentAB[0] || (echo[1] ?? -1) !== night.sentAB[1])) {
      night.data = { gid: v.gid, night: v.night, slot: night.slot, a, b };
      act('mafia:form', night.data);
      night.sentAB = [a, b];
    }
    if (night.resync && !inFlight) night.resync = false;
  };
  setInterval(nightTick, 250);

  const o: MafiaOnline = {
    net,
    shell: {
      net,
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
      net.setProfileName(name);
      if (net.room.value) sendName();
    },
    pushSettings() {
      const room = net.room.value;
      if (!net.amAdmin.value || !room) return;
      const ph = phaseOf(room.game);
      if (ph !== 'lobby' && ph !== 'end') return;
      act('mafia:settings', { round: room.game.round, settings: settingsFromSetup(members.value.length, nightSec.value) });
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
    nominate: (seat) => stepAct('mafia:nominate', { seat }),
    withdraw: () => stepAct('mafia:withdraw'),
    ballot: (target) => stepAct('mafia:ballot', { target }),
    closeVote: () => stepAct('mafia:vote-close'),
    kamikaze: (seat) => stepAct('mafia:kamikaze', { seat }),
    remove: (seat) => {
      const v = view.value;
      if (v?.gid) act('mafia:remove', { gid: v.gid, seat });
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
