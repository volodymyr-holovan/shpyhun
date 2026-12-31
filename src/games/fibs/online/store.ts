/** «Брехалище» online for the screens: the generic net store plus this game's view and actions. Loaded only when the player chooses online play. */
import { computed, effect, signal, type ReadonlySignal } from '@preact/signals';
import { cryptoU32, randomId } from '../../../core/logic/random';
import { createNetStore, type NetStore, type NetStoreOptions } from '../../../core/net/store';
import { shellFor, stepped } from '../../../core/net/shell';
import type { OnlineShell } from '../../../core/screens/online/Shared';
import { t } from '../../../core/i18n';
import { drawFact, factsOf, type Fact } from '../logic/facts';
import { circlesFor } from '../logic/game';
import { kit, setup } from '../state/store';
import { EMPTY_ROOM, fibsRules, nameOf, ONLINE_MAX, ONLINE_MIN, parseFibsRoom, roomKind, viewFor, type FibsRoom, type FibsView } from './logic';

export interface FibsOnline {
  net: NetStore<FibsRoom>;
  shell: OnlineShell<FibsRoom>;
  /** What this phone may show; its own answer is given before the room has heard of it. */
  view: ReadonlySignal<FibsView | null>;
  /** How many would play if a game began now. */
  present: ReadonlySignal<number>;
  /** The admin can start: 3–10 people on the line, in the lobby or after a game. */
  canDeal: ReadonlySignal<boolean>;
  pushSettings(): void;
  deal(): void;
  /** The category is chosen; its fact was drawn on this phone. */
  pick(fact: Fact): void;
  give(text: string): void;
  vote(line: number): void;
  /** «Знаю відповідь», and the admin's «Інший факт». False: it could not be fetched. */
  swap(): Promise<boolean>;
  /* The admin's. */
  go(): void;
  open(): void;
  next(): void;
  finish(): void;
  toLobby(): void;
}

/** An answer the room neither took nor refused is given back to the hand after this long. */
const LOST_MS = 6000;

let instance: Promise<FibsOnline> | null = null;
export function openFibsOnline(opts: Partial<NetStoreOptions<FibsRoom>> = {}): Promise<FibsOnline> {
  instance ??= build(opts);
  return instance;
}

export async function build(opts: Partial<NetStoreOptions<FibsRoom>>): Promise<FibsOnline> {
  const net = await createNetStore<FibsRoom>({
    gameId: 'fibs',
    rules: fibsRules,
    parseGame: parseFibsRoom,
    kindOf: roomKind,
    stageOf: (r) => (r.game ? (r.game.phase === 'end' ? 'over' : 'game') : 'lobby'),
    maxMembers: ONLINE_MAX,
    ...opts,
  });
  const act = stepped(net, 'fibs');
  const present = computed(() => net.members.value.filter((m) => m.presence !== 'offline').map((m) => m.pid));
  const told = computed(() => {
    const room = net.room.value;
    const me = net.me.value;
    return room && me ? viewFor(room.game, me, net.members.value.map((m) => m.pid), room.members) : null;
  });
  /** What this phone has said and the room has not answered yet: the screen does not wait for it. */
  const said = signal<{ id: string; step: number; line: number } | null>(null);
  const view = computed(() => {
    const v = told.value;
    const mine = said.value;
    if (!v || v.mySeat < 0 || mine?.id !== v.id || mine.step !== v.step) return v;
    return { ...v, picked: v.phase === 'vote' ? mine.line : v.picked, seats: v.seats.map((s, i) => (i === v.mySeat ? { ...s, ready: true } : s)) };
  });
  const say = (kind: string, line: number, data: Record<string, unknown>) => {
    const v = told.value;
    if (!v) return;
    const mine = { id: v.id, step: v.step, line };
    act(kind, data);
    said.value = mine;
    const watch = () =>
      setTimeout(() => {
        if (said.value !== mine) return;
        if (net.unacked(`fibs:${kind}`)) watch();
        else said.value = null;
      }, LOST_MS);
    watch();
  };

  // Every phone remembers what lay on its table, so none of them deals it again.
  let last = '';
  effect(() => {
    const fact = net.room.value?.game.game?.fact;
    if (!fact || fact.text === last) return;
    last = fact.text;
    factsOf(fact.cat).then(
      (list) => {
        if (list[fact.at]?.text === fact.text) kit.played(fact.cat, list.length, [fact.at]);
      },
      () => {},
    );
  });
  // The unfinished lie about a fact that is over is nobody's any more.
  effect(() => {
    if (told.value && told.value.phase !== 'write') kit.clearRoomDraft();
  });

  const o: FibsOnline = {
    net,
    shell: shellFor(net, {
      game: 'fibs',
      empty: EMPTY_ROOM,
      invite: () => t('fibs.online.shareText', { code: net.code.value ?? '' }),
      nameOf,
      opened: () => o.pushSettings(),
    }),
    view,
    present: computed(() => present.value.length),
    canDeal: computed(() => {
      const phase = told.value?.phase;
      return net.amAdmin.value && (phase === 'lobby' || phase === 'end') && present.value.length >= ONLINE_MIN && present.value.length <= ONLINE_MAX;
    }),
    pushSettings() {
      if (net.amAdmin.value) net.act('fibs:settings', { settings: { circles: setup.value.circles } });
    },
    deal() {
      const room = net.room.value;
      if (!room || !o.canDeal.value) return;
      const { circles } = setup.value;
      net.act('fibs:settings', { settings: { circles } });
      act('deal', { game: { id: randomId('r'), players: present.value.map((p) => room.members.indexOf(p)), circles: circlesFor(present.value.length, circles), mix: cryptoU32() } });
    },
    pick(fact) {
      if (told.value?.phase === 'pick') act('pick', { fact });
    },
    give(text) {
      if (told.value?.phase === 'write' && text) say('give', -1, { text });
    },
    vote(line) {
      if (told.value?.phase === 'vote') say('vote', line, { line });
    },
    async swap() {
      const now = told.value;
      if (!now?.fact) return false;
      try {
        const fact = await drawFact(now.fact.cat, kit.deck, now.fact.at);
        // Somebody else was faster: that one is on the table already.
        if (told.value?.step === now.step) act('swap', { fact });
        return true;
      } catch {
        return false;
      }
    },
    go: () => act('go'),
    open: () => act('open'),
    next: () => act('next'),
    finish: () => act('finish'),
    toLobby: () => act('lobby'),
  };
  return o;
}
