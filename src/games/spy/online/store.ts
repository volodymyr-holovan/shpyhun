/**
 * «Шпигун» online for the screens (contract: docs/concepts/07-online-ui-contract.md): the generic net
 * store plus this game's view and actions. Import with `await import('../online/store')` only when
 * the player chooses online play; then call `openSpyOnline()` once.
 */
import { computed, signal, type ReadonlySignal } from '@preact/signals';
import { createNetStore, type NetStore, type NetStoreOptions } from '../../../core/net/store';
import { newCode } from '../../../core/logic/room-code';
import { activeModules, activePool, getModule, setup } from '../state/store';
import { EMPTY_ROOM, ONLINE_MAX, ONLINE_MIN, createDeal, parseSpyRoom, phaseOf, spyRules, viewFor, type SpyRoom, type SpySettings, type SpyView } from './logic';
import type { Pid } from '../../../core/net/types';

export interface SpyOnline {
  net: NetStore<SpyRoom>;
  /** What this phone may show (own card only; tallies after the vote closes). */
  view: ReadonlySignal<SpyView | null>;
  /** Room time, refreshed every second (timers). */
  now: ReadonlySignal<number>;
  /** The admin can deal: 3–16 players on the line, in the lobby or after a reveal. */
  canDeal: ReadonlySignal<boolean>;
  createRoom(): Promise<string>;
  joinRoom(code: string): Promise<boolean>;
  setName(name: string): void;
  /** Admin: send the settings from this phone's Spy setup (mode, modules, spies, timer, rules). */
  pushSettings(): void;
  /** Admin: deal (first round and every next round). */
  deal(): boolean;
  ready(): void;
  startRound(): void;
  recheck(): void;
  pauseTimer(): void;
  resumeTimer(): void;
  addMinute(): void;
  openVote(): void;
  vote(target: Pid): void;
  closeVote(): void;
  continueRound(): void;
  guess(location: string): void;
  reveal(): void;
  /** Admin, after the reveal: back to the room, where the game can be changed. */
  toLobby(): void;
}

/** This phone's Spy setup as room settings (count and names come from the room). */
export function settingsFromSetup(allowGuess = true): SpySettings {
  const s = setup.value;
  return {
    // «Схоже слово» is for one phone: an older app in the room would tell the spy.
    mode: s.mode === 'questions' ? 'questions' : 'words',
    spies: s.spies,
    timer: s.mode === 'questions' ? s.timerQuestions : s.timerWords,
    modules: activeModules.value.map((m) => m.name),
    rules: s.rules,
    allowGuess,
  };
}

let instance: Promise<SpyOnline> | null = null;

/** The one Spy online store (created on first use). `opts` are for tests. */
export function openSpyOnline(opts: Partial<NetStoreOptions<SpyRoom>> = {}): Promise<SpyOnline> {
  instance ??= build(opts);
  return instance;
}

async function build(opts: Partial<NetStoreOptions<SpyRoom>>): Promise<SpyOnline> {
  const net = await createNetStore<SpyRoom>({
    gameId: 'spy',
    rules: spyRules,
    parseGame: (g) => parseSpyRoom(g, Date.now()),
    // Rooms of other games carry a game tag (Mafia: `g: 'mafia'`); a Spy room never has one.
    kindOf: (g) => (!!g && typeof g === 'object' && !('g' in g) ? 'ours' : 'other-game'),
    // Rounds follow one another in a room: between them it waits, it is never over.
    stageOf: (r) => (r.game && phaseOf(r) !== 'reveal' ? 'game' : 'lobby'),
    maxMembers: ONLINE_MAX,
    ...opts,
  });
  const now = signal(net.roomNow());
  setInterval(() => (now.value = net.roomNow()), 1000);

  const members = computed(() => net.members.value.map((m) => m.pid));
  // Somebody whose phone is gone is not dealt in: they would hold up the deal and every vote.
  const present = computed(() => net.members.value.filter((m) => m.presence !== 'offline').map((m) => m.pid));
  const view = computed(() => {
    const room = net.room.value;
    const me = net.me.value;
    if (!room || !me) return null;
    return viewFor(room.game, me, members.value, now.value);
  });
  const canDeal = computed(() => {
    const room = net.room.value;
    if (!room || !net.amAdmin.value) return false;
    const ph = phaseOf(room.game);
    const n = present.value.length;
    return (ph === 'lobby' || ph === 'reveal') && n >= ONLINE_MIN && n <= ONLINE_MAX;
  });
  const act = (kind: string, data: unknown = null) => net.act(kind, data);

  const sendName = () => {
    if (net.profileName.value) act('spy:name', { name: net.profileName.value });
  };

  const o: SpyOnline = {
    net,
    view,
    now,
    canDeal,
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
      if (net.room.value) act('spy:name', { name: net.profileName.value });
    },
    pushSettings() {
      if (net.amAdmin.value) act('spy:settings', { settings: settingsFromSetup(net.room.value?.game.settings?.allowGuess ?? true) });
    },
    deal() {
      const room = net.room.value;
      if (!room || !canDeal.value) return false;
      const settings = settingsFromSetup(room.game.settings?.allowGuess ?? true);
      const pool = activePool.value;
      if (pool.length < 2) return false;
      const seats = present.value.slice(0, ONLINE_MAX);
      const { game, history } = createDeal({
        settings,
        seats,
        room: room.game,
        members: members.value,
        pool,
        moduleName: (id) => getModule(id)?.name ?? '',
        now: net.roomNow(),
      });
      act('spy:settings', { settings });
      act('spy:deal', { seats, game, history });
      return true;
    },
    ready: () => act('spy:ready'),
    startRound: () => act('spy:start'),
    recheck: () => act('spy:check'),
    pauseTimer: () => act('spy:pause'),
    resumeTimer: () => act('spy:resume'),
    addMinute: () => act('spy:minute'),
    openVote: () => act('spy:vote-open'),
    vote: (target) => act('spy:vote', { target }),
    closeVote: () => act('spy:vote-close'),
    continueRound: () => act('spy:continue'),
    guess: (location) => act('spy:guess', { text: location }),
    reveal: () => act('spy:reveal'),
    toLobby: () => act('spy:lobby'),
  };
  return o;
}
