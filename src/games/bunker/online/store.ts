/**
 * «Бункер» online for the screens: the generic net store plus this game's view and actions.
 * Import with `await import('../online/store')` only when the player chooses online play.
 */
import { computed, signal, type ReadonlySignal, type Signal } from '@preact/signals';
import { createNetStore, type NetStore, type NetStoreOptions } from '../../../core/net/store';
import { newCode } from '../../../core/logic/room-code';
import type { OnlineShell } from '../../../core/screens/online/Shared';
import { truncate } from '../../../core/logic/text';
import { shortfall, type Shortfall } from '../logic/deal';
import { pickLot, type Took } from '../logic/engine';
import { activePool, bodyFormat, loadBuiltins, setNames, setup } from '../state/store';
import { t } from '../../../core/i18n';
import { bunkerRules, createDeal, EMPTY_ROOM, MODULES_MAX, nameOf, ONLINE_MAX, ONLINE_MIN, parseBunkerRoom, phaseOf, roomKind, viewFor, type BunkerOnlineSettings, type BunkerRoom, type BunkerView } from './logic';

export type VoteMode = BunkerOnlineSettings['vote'];

export interface BunkerOnline {
  net: NetStore<BunkerRoom>;
  shell: OnlineShell<BunkerRoom>;
  /** What this phone may show: the public record and its own dossier. */
  view: ReadonlySignal<BunkerView | null>;
  /** Room time, refreshed four times a second (the timers). */
  now: ReadonlySignal<number>;
  /** The admin can deal: 4–16 members, the modules loaded, in the lobby or at the finale. */
  canDeal: ReadonlySignal<boolean>;
  /** Categories with too few cards for this many players. */
  short: ReadonlySignal<Shortfall[]>;
  /** The ballot the admin picked in the lobby (an online-only setting). */
  voteMode: Signal<VoteMode>;
  /** This phone's sets in play («Базовий, 16+»). */
  modules: ReadonlySignal<string>;
  createRoom(): Promise<string>;
  joinRoom(code: string): Promise<boolean>;
  setName(name: string): void;
  pushSettings(): void;
  /** False when the deal failed (too few cards). */
  deal(): boolean;
  ready(): void;
  reveal(cats: number[]): void;
  done(): void;
  vote(seat: number): void;
  /** The admin's step to the next scene. */
  next(): void;
  skip(): void;
  pause(): void;
  resume(): void;
  minute(): void;
  closeVote(): void;
  recount(): void;
  /** Draws on this phone; the pick travels in the intent (concept §3.2). */
  lot(): void;
  exclude(seat: number): void;
  /** «Скасувати», until the dossier is opened. */
  undo(): void;
  /** «Відкрити досьє»: the exclusion is final. */
  open(): void;
  /** «Назад до обговорення» from a vote or a tie. */
  back(): void;
  /** Who takes the threat on: the admin says anything, a survivor only for themselves. */
  took(who: Took): void;
  finish(): void;
  toLobby(): void;
}

/** The sets as one line for the room: the built-ins come first, so 16+ is never cut off. */
export const setsLine = (): string => setNames().join(t('bunker.logic.listSep'));

/** This phone's Bunker setup as room settings (the player count comes from the room). */
export function settingsFromSetup(vote: VoteMode): BunkerOnlineSettings {
  const s = setup.value;
  return { plan: s.plan, vote, speech: s.speech, discussion: s.discussion, modules: truncate(setsLine(), MODULES_MAX) };
}

let instance: Promise<BunkerOnline> | null = null;

export function openBunkerOnline(opts: Partial<NetStoreOptions<BunkerRoom>> = {}): Promise<BunkerOnline> {
  instance ??= build(opts);
  return instance;
}

async function build(opts: Partial<NetStoreOptions<BunkerRoom>>): Promise<BunkerOnline> {
  const net = await createNetStore<BunkerRoom>({
    gameId: 'bunker',
    rules: bunkerRules,
    parseGame: parseBunkerRoom,
    kindOf: roomKind,
    stageOf: (r) => (r.game ? (r.game.phase === 'finale' ? 'over' : 'game') : 'lobby'),
    maxMembers: ONLINE_MAX,
    ...opts,
  });
  const now = signal(net.roomNow());
  setInterval(() => (now.value = net.roomNow()), 250);
  const voteMode = signal<VoteMode>('secret');
  void loadBuiltins();

  const roster = computed(() => net.room.value?.members ?? []);
  const view = computed(() => {
    const room = net.room.value;
    const me = net.me.value;
    return room && me ? viewFor(room.game, me, roster.value, now.value) : null;
  });
  const short = computed(() => (activePool.value ? shortfall(activePool.value, Math.min(ONLINE_MAX, Math.max(ONLINE_MIN, net.members.value.length))) : []));
  const canDeal = computed(() => {
    const room = net.room.value;
    if (!room || !net.amAdmin.value || !activePool.value || short.value.length > 0) return false;
    const ph = phaseOf(room.game);
    const n = net.members.value.length;
    return (ph === 'lobby' || ph === 'finale') && n >= ONLINE_MIN && n <= ONLINE_MAX;
  });

  /** Game actions carry the step they were made at: a late one never acts on the next screen. */
  const act = (kind: string, data: Record<string, unknown> = {}) => {
    const room = net.room.value;
    if (room) net.act(`bunker:${kind}`, { step: room.game.step, ...data });
  };
  const sendName = () => {
    if (net.profileName.value) net.act('bunker:name', { name: net.profileName.value });
  };
  const setName = (name: string) => {
    net.setProfileName(name);
    if (net.room.value) net.act('bunker:name', { name: net.profileName.value });
  };

  const o: BunkerOnline = {
    net,
    shell: {
      net,
      game: 'bunker',
      invite: () => t('bunker.online.shareText', { code: net.code.value ?? '' }),
      nameOf: (pid) => (net.room.value ? nameOf(net.room.value.game, pid, roster.value) : ''),
      setName,
      createRoom: () => o.createRoom(),
      joinRoom: (code) => o.joinRoom(code),
    },
    view,
    now,
    canDeal,
    short,
    voteMode,
    modules: computed(setsLine),
    async createRoom() {
      const code = newCode();
      voteMode.value = 'secret';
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
    setName,
    pushSettings() {
      if (net.amAdmin.value) net.act('bunker:settings', { settings: settingsFromSetup(voteMode.value) });
    },
    deal() {
      const room = net.room.value;
      const pool = activePool.value;
      if (!room || !pool || !canDeal.value) return false;
      const settings = settingsFromSetup(voteMode.value);
      try {
        const data = createDeal({ settings, seats: net.members.value.map((m) => m.pid).slice(0, ONLINE_MAX), room: room.game, pool, body: bodyFormat });
        net.act('bunker:settings', { settings });
        act('deal', { ...data });
        return true;
      } catch {
        return false;
      }
    },
    ready: () => act('ready'),
    reveal: (cats) => act('reveal', { cats }),
    done: () => act('done'),
    vote: (seat) => act('vote', { seat }),
    next: () => act('next'),
    skip: () => act('skip'),
    pause: () => act('pause'),
    resume: () => act('resume'),
    minute: () => act('minute'),
    closeVote: () => act('vote-close'),
    recount: () => act('recount'),
    lot() {
      const g = net.room.value?.game.game;
      const seat = g ? pickLot(g) : null;
      if (seat !== null) act('lot', { seat });
    },
    exclude: (seat) => act('exclude', { seat }),
    undo: () => act('undo'),
    open: () => act('open'),
    back: () => act('back'),
    took: (who) => act('took', { seat: who }),
    finish: () => act('finale'),
    toLobby: () => act('lobby'),
  };
  return o;
}
