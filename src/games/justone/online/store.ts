/** «Just One» online for the screens: the generic net store plus this game's view and actions. Loaded only when the player chooses online play. */
import { computed, effect, signal, type ReadonlySignal } from '@preact/signals';
import { randomId } from '../../../core/logic/random';
import { createNetStore, type NetStore, type NetStoreOptions } from '../../../core/net/store';
import { shellFor, stepped } from '../../../core/net/shell';
import type { OnlineShell } from '../../../core/screens/online/Shared';
import { t } from '../../../core/i18n';
import { newPack } from '../screens/Setup';
import { words } from '../logic/words';
import { kit, setup } from '../state/store';
import { EMPTY_ROOM, justoneRules, nameOf, ONLINE_MAX, ONLINE_MIN, parseJustoneRoom, roomKind, viewFor, type JustoneRoom, type JustoneView } from './logic';

export interface JustoneOnline {
  net: NetStore<JustoneRoom>;
  shell: OnlineShell<JustoneRoom>;
  /** What this phone may show; its own hint is given before the room has heard of it. */
  view: ReadonlySignal<JustoneView | null>;
  /** The admin can start: 3–12 people on the line, in the lobby or after a game. */
  canDeal: ReadonlySignal<boolean>;
  pushSettings(): void;
  deal(): void;
  /* The writers'. */
  give(lines: readonly string[]): void;
  strike(i: number, out: boolean): void;
  show(): void;
  verdict(won: boolean): void;
  swap(): void;
  /* The one's who guesses. */
  pass(): void;
  /* The admin's. */
  go(): void;
  next(): void;
  skip(): void;
  undo(): void;
  finish(): void;
  toLobby(): void;
}

/** A hint the room neither took nor refused is given back to the hand after this long. */
const LOST_MS = 6000;

let instance: Promise<JustoneOnline> | null = null;
export function openJustoneOnline(opts: Partial<NetStoreOptions<JustoneRoom>> = {}): Promise<JustoneOnline> {
  instance ??= build(opts);
  return instance;
}

export async function build(opts: Partial<NetStoreOptions<JustoneRoom>>): Promise<JustoneOnline> {
  const net = await createNetStore<JustoneRoom>({
    gameId: 'justone',
    rules: justoneRules,
    parseGame: parseJustoneRoom,
    kindOf: roomKind,
    stageOf: (r) => (r.game ? (r.game.phase === 'end' ? 'over' : 'game') : 'lobby'),
    maxMembers: ONLINE_MAX,
    ...opts,
  });
  const act = stepped(net, 'justone');
  const present = computed(() => net.members.value.filter((m) => m.presence !== 'offline').map((m) => m.pid));
  const told = computed(() => {
    const room = net.room.value;
    const me = net.me.value;
    return room && me ? viewFor(room.game, me, net.members.value.map((m) => m.pid), room.members) : null;
  });
  /** What this phone has said and the room has not answered yet: the screen does not wait for it. */
  const given = signal<{ no: number; step: number } | null>(null);
  const struck = signal<{ no: number; step: number; out: Readonly<Record<number, boolean>> } | null>(null);
  const view = computed(() => {
    const v = told.value;
    if (!v || v.role !== 'writer') return v;
    if (v.phase === 'write' && given.value?.no === v.no && given.value.step === v.step) return { ...v, seats: v.seats.map((s, i) => (i === v.mySeat ? { ...s, given: true } : s)) };
    const mine = struck.value;
    if (v.phase === 'check' && mine?.no === v.no && mine.step === v.step) return { ...v, hints: v.hints.map((h, i) => (i in mine.out ? { ...h, out: mine.out[i]! } : h)) };
    return v;
  });
  // What the room has taken in is the room's again, so that another writer's tap is seen.
  effect(() => {
    const v = told.value;
    const mine = struck.peek();
    if (!v || !mine) return;
    const left = Object.entries(mine.out).filter(([i, out]) => v.hints[+i]?.out !== out);
    if (mine.no !== v.no || mine.step !== v.step || !left.length) struck.value = null;
    else if (left.length < Object.keys(mine.out).length) struck.value = { ...mine, out: Object.fromEntries(left) };
  });

  // Every phone remembers what was played at its table, so none of them deals it again.
  let last = '';
  effect(() => {
    const g = net.room.value?.game.game;
    const key = g ? `${g.id}/${g.at}` : '';
    if (!g || g.phase === 'write' || key === last) return;
    last = key;
    const { text, at } = g.pack[g.at]!;
    if (words.value[at] === text) kit.played('words', words.value.length, [at]);
  });
  // The unfinished hint of a word that is over is nobody's any more.
  effect(() => {
    if (told.value && told.value.phase !== 'write') kit.clearRoomDraft();
  });

  const o: JustoneOnline = {
    net,
    shell: shellFor(net, {
      game: 'justone',
      empty: EMPTY_ROOM,
      invite: () => t('justone.online.shareText', { code: net.code.value ?? '' }),
      nameOf,
      opened: () => o.pushSettings(),
    }),
    view,
    canDeal: computed(() => {
      const phase = told.value?.phase;
      return net.amAdmin.value && (phase === 'lobby' || phase === 'end') && present.value.length >= ONLINE_MIN && present.value.length <= ONLINE_MAX;
    }),
    pushSettings() {
      if (net.amAdmin.value) net.act('justone:settings', { settings: { total: setup.value.total } });
    },
    deal() {
      const room = net.room.value;
      if (!room || !o.canDeal.value) return;
      const { total } = setup.value;
      net.act('justone:settings', { settings: { total } });
      act('deal', { game: { id: randomId('r'), players: present.value.map((p) => room.members.indexOf(p)), total, pack: newPack() } });
    },
    give(lines) {
      const v = view.value;
      if (v?.phase !== 'write' || v.role !== 'writer') return;
      const mine = { no: v.no, step: v.step };
      act('give', { lines });
      given.value = mine;
      const watch = () =>
        setTimeout(() => {
          if (given.value !== mine) return;
          if (net.unacked('justone:give')) watch();
          else given.value = null;
        }, LOST_MS);
      watch();
    },
    strike(i, out) {
      const v = told.value;
      if (v?.phase !== 'check') return;
      const before = struck.value?.no === v.no && struck.value.step === v.step ? struck.value.out : {};
      const mine = { no: v.no, step: v.step, out: { ...before, [i]: out } };
      struck.value = mine;
      act('strike', { i, out });
      setTimeout(() => {
        if (struck.value === mine) struck.value = null;
      }, LOST_MS);
    },
    show: () => act('show'),
    verdict: (won) => act('verdict', { won }),
    swap: () => act('swap'),
    pass: () => act('pass'),
    go: () => act('go'),
    next: () => act('next'),
    skip: () => act('skip'),
    undo: () => act('undo'),
    finish: () => act('finish'),
    toLobby: () => act('lobby'),
  };
  return o;
}
