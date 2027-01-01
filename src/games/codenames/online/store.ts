/** «Codenames» online for the screens: the generic net store plus this game's view and actions. Loaded only when the player chooses online play. */
import { computed, effect, signal, type ReadonlySignal } from '@preact/signals';
import { randomId, shuffle } from '../../../core/logic/random';
import { createNetStore, type NetStore, type NetStoreOptions } from '../../../core/net/store';
import { shellFor, stepped } from '../../../core/net/shell';
import type { OnlineShell } from '../../../core/screens/online/Shared';
import { t } from '../../../core/i18n';
import { other, type Side } from '../logic/game';
import { words } from '../logic/words';
import { newBoard, seen, setup, whoBegins } from '../state/store';
import { codenamesRules, EMPTY_ROOM, enough, nameOf, ONLINE_MAX, ONLINE_MIN, parseCodenamesRoom, roomKind, viewFor, type CodenamesRoom, type CodenamesView } from './logic';

export interface CodenamesOnline {
  net: NetStore<CodenamesRoom>;
  shell: OnlineShell<CodenamesRoom>;
  view: ReadonlySignal<CodenamesView | null>;
  /** The word this phone points at, or −1. It does not wait for the room. */
  point: ReadonlySignal<number>;
  /** The admin can start: 4–16 people, two at least on a side. */
  canDeal: ReadonlySignal<boolean>;
  pushSettings(): void;
  deal(): void;
  /** Milliseconds the running half of the turn has left. */
  msLeft(): number;
  /* Before a game. */
  move(who: number, to: Side): void;
  lead(who: number): void;
  mix(): void;
  /* The captain's. */
  give(count: number, text: string): void;
  /* The team's. */
  pointAt(i: number): void;
  open(i: number): void;
  stop(): void;
  /* The admin's. */
  skip(): void;
  finish(): void;
  toLobby(): void;
}

let instance: Promise<CodenamesOnline> | null = null;
export function openCodenamesOnline(opts: Partial<NetStoreOptions<CodenamesRoom>> = {}): Promise<CodenamesOnline> {
  instance ??= build(opts);
  return instance;
}

export async function build(opts: Partial<NetStoreOptions<CodenamesRoom>>): Promise<CodenamesOnline> {
  const net = await createNetStore<CodenamesRoom>({
    gameId: 'codenames',
    rules: codenamesRules,
    parseGame: parseCodenamesRoom,
    kindOf: roomKind,
    stageOf: (r) => (r.game ? (r.game.phase === 'end' ? 'over' : 'game') : 'lobby'),
    maxMembers: ONLINE_MAX,
    ...opts,
  });
  const act = stepped(net, 'codenames');
  const view = computed(() => {
    const room = net.room.value;
    const me = net.me.value;
    return room && me ? viewFor(room.game, me, net.members.value.map((m) => m.pid), room.members) : null;
  });
  /** A pointed word belongs to one turn and goes with it. */
  const turnKey = (v: CodenamesView) => `${v.id}/${v.clues.length}`;
  const pointed = signal({ turn: '', i: -1 });
  const point = computed(() => {
    const v = view.value;
    const { turn, i } = pointed.value;
    return v?.phase === 'board' && turn === turnKey(v) && i >= 0 && !v.round!.cards[i]!.open ? i : -1;
  });

  // Every phone remembers what lay on its table, so none of them deals it again.
  let last = '';
  effect(() => {
    const g = net.room.value?.game.game;
    if (!g || g.id === last) return;
    last = g.id;
    if (g.cards.every((c) => words.value[c.at] === c.text)) seen(g.cards);
  });

  const o: CodenamesOnline = {
    net,
    shell: shellFor(net, {
      game: 'codenames',
      empty: EMPTY_ROOM,
      invite: () => t('codenames.online.shareText', { code: net.code.value ?? '' }),
      nameOf,
      opened: () => o.pushSettings(),
    }),
    view,
    point,
    canDeal: computed(() => {
      const v = view.value;
      const room = net.room.value;
      return !!v && !!room && net.amAdmin.value && (v.phase === 'lobby' || v.phase === 'end') && net.members.value.length >= ONLINE_MIN && enough(room.game.squads);
    }),
    pushSettings() {
      if (net.amAdmin.value) net.act('codenames:settings', { settings: { time: setup.value.time } });
    },
    deal() {
      const room = net.room.value;
      if (!room || !o.canDeal.value) return;
      const first = room.game.first === -1 ? whoBegins() : other(room.game.first);
      net.act('codenames:settings', { settings: { time: setup.value.time } });
      act('deal', { game: { id: randomId('r'), first, cards: newBoard(first) } });
    },
    msLeft: () => (view.value?.ends ? Math.max(0, view.value.ends - net.roomNow()) : 0),
    move: (who, to) => net.act('codenames:move', { who, to }),
    lead: (who) => net.act('codenames:lead', { who }),
    mix() {
      const v = view.value;
      if (!v) return;
      const all = shuffle(v.squads.flat().map((p) => p.i));
      const half = Math.ceil(all.length / 2);
      net.act('codenames:mix', { squads: [all.slice(0, half), all.slice(half)] });
    },
    give: (count, text) => act('clue', { count, text }),
    pointAt(i) {
      const v = view.value;
      if (v?.phase !== 'board') return;
      const to = point.value === i ? -1 : i;
      pointed.value = { turn: turnKey(v), i: to };
      act('point', { i: to });
    },
    open: (i) => act('open', { i }),
    stop: () => act('stop'),
    skip: () => act('skip'),
    finish: () => act('finish'),
    toLobby: () => act('lobby'),
  };
  return o;
}
