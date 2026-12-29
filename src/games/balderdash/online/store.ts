/** «Balderdash» online for the screens: the generic net store plus this game's view and actions. Loaded only when the player chooses online play. */
import { computed, effect, signal, type ReadonlySignal } from '@preact/signals';
import { cryptoU32, randomId } from '../../../core/logic/random';
import { createNetStore, type NetStore, type NetStoreOptions } from '../../../core/net/store';
import { shellFor, stepped } from '../../../core/net/shell';
import type { OnlineShell } from '../../../core/screens/online/Shared';
import { t } from '../../../core/i18n';
import { newPack } from '../screens/Setup';
import { playedWith, words } from '../logic/words';
import { kit, setup } from '../state/store';
import { balderdashRules, EMPTY_ROOM, nameOf, ONLINE_MAX, ONLINE_MIN, parseBalderdashRoom, roomKind, viewFor, type BalderdashRoom, type BalderdashView } from './logic';

export interface BalderdashOnline {
  net: NetStore<BalderdashRoom>;
  shell: OnlineShell<BalderdashRoom>;
  /** What this phone may show; its own answer is given before the room has heard of it. */
  view: ReadonlySignal<BalderdashView | null>;
  /** The admin can start: 3–10 people on the line, in the lobby or after a game. */
  canDeal: ReadonlySignal<boolean>;
  pushSettings(): void;
  deal(): void;
  give(text: string): void;
  vote(line: number): void;
  /** «Знаю це слово», and the admin's «Інше слово». */
  swap(): void;
  /* The admin's. */
  go(): void;
  open(): void;
  next(): void;
  finish(): void;
  toLobby(): void;
}

/** An answer the room neither took nor refused is given back to the hand after this long. */
const LOST_MS = 6000;

let instance: Promise<BalderdashOnline> | null = null;
export function openBalderdashOnline(opts: Partial<NetStoreOptions<BalderdashRoom>> = {}): Promise<BalderdashOnline> {
  instance ??= build(opts);
  return instance;
}

export async function build(opts: Partial<NetStoreOptions<BalderdashRoom>>): Promise<BalderdashOnline> {
  const net = await createNetStore<BalderdashRoom>({
    gameId: 'balderdash',
    rules: balderdashRules,
    parseGame: parseBalderdashRoom,
    kindOf: roomKind,
    stageOf: (r) => (r.game ? (r.game.phase === 'end' ? 'over' : 'game') : 'lobby'),
    maxMembers: ONLINE_MAX,
    ...opts,
  });
  const act = stepped(net, 'balderdash');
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
        if (net.unacked(`balderdash:${kind}`)) watch();
        else said.value = null;
      }, LOST_MS);
    watch();
  };

  // Every phone remembers what lay on its table, so none of them deals it again.
  let last = '';
  effect(() => {
    const g = net.room.value?.game.game;
    const key = g ? `${g.id}/${g.at}/${g.used}` : '';
    if (!g || key === last) return;
    last = key;
    const lines = playedWith(g).filter((at) => g.pack.some((w) => w.at === at && words.value[at]?.[0] === w.text));
    if (lines.length) kit.played('words', words.value.length, lines);
  });
  // The unfinished meaning of a word that is over is nobody's any more.
  effect(() => {
    if (told.value && told.value.phase !== 'write') kit.clearRoomDraft();
  });

  const o: BalderdashOnline = {
    net,
    shell: shellFor(net, {
      game: 'balderdash',
      empty: EMPTY_ROOM,
      invite: () => t('balderdash.online.shareText', { code: net.code.value ?? '' }),
      nameOf,
      opened: () => o.pushSettings(),
    }),
    view,
    canDeal: computed(() => {
      const phase = told.value?.phase;
      return net.amAdmin.value && (phase === 'lobby' || phase === 'end') && present.value.length >= ONLINE_MIN && present.value.length <= ONLINE_MAX;
    }),
    pushSettings() {
      if (net.amAdmin.value) net.act('balderdash:settings', { settings: { total: setup.value.total } });
    },
    deal() {
      const room = net.room.value;
      if (!room || !o.canDeal.value) return;
      const { total } = setup.value;
      net.act('balderdash:settings', { settings: { total } });
      act('deal', { game: { id: randomId('r'), players: present.value.map((p) => room.members.indexOf(p)), total, mix: cryptoU32(), pack: newPack() } });
    },
    give(text) {
      if (told.value?.phase === 'write' && text) say('give', -1, { text });
    },
    vote(line) {
      if (told.value?.phase === 'vote') say('vote', line, { line });
    },
    swap: () => act('swap'),
    go: () => act('go'),
    open: () => act('open'),
    next: () => act('next'),
    finish: () => act('finish'),
    toLobby: () => act('lobby'),
  };
  return o;
}
