/**
 * «Зіпсований телефон» online for the screens: the generic net store plus this game's view and actions.
 * Loaded only when the player chooses online play.
 */
import { computed, effect, signal, type ReadonlySignal } from '@preact/signals';
import { randomId } from '../../../core/logic/random';
import { createNetStore, type NetStore, type NetStoreOptions } from '../../../core/net/store';
import { shellFor, stepped } from '../../../core/net/shell';
import type { OnlineShell } from '../../../core/screens/online/Shared';
import { t } from '../../../core/i18n';
import type { Task } from '../logic/chain';
import { lists } from '../logic/tasks';
import { newTask } from '../logic/new-task';
import { played, roomDraft, setup } from '../state/store';
import { EMPTY_DRAFT } from '../logic/persist';
import { EMPTY_ROOM, nameOf, ONLINE_MAX, ONLINE_MIN, parseTelephoneRoom, roomKind, telephoneRules, viewFor, type TelephoneRoom, type TelephoneView } from './logic';

export interface TelephoneOnline {
  net: NetStore<TelephoneRoom>;
  shell: OnlineShell<TelephoneRoom>;
  /** What this phone may show; its own work is given before the room has heard of it. */
  view: ReadonlySignal<TelephoneView | null>;
  /** A drawing by its fingerprint; '' while it is still on its way. */
  drawing(fp: string): string;
  /** The admin can start: 3–12 people on the line, in the lobby or after a round. */
  canDeal: ReadonlySignal<boolean>;
  pushSettings(): void;
  deal(): void;
  /** This phone's work of this step: a drawing or words; null when there is nothing. */
  give(text: string | null): void;
  /** Something else to draw. */
  swap(): void;
  /* The admin's. */
  /** «Не чекати решти». */
  go(): void;
  /** «Показати, що вийшло», after any step. */
  stop(): void;
  next(): void;
  /** Everybody leafs on their own. */
  all(): void;
  toLobby(): void;
}

/** Work the room neither took nor refused is given back to the hand after this long. */
const LOST_MS = 6000;

let instance: Promise<TelephoneOnline> | null = null;

export function openTelephoneOnline(opts: Partial<NetStoreOptions<TelephoneRoom>> = {}): Promise<TelephoneOnline> {
  instance ??= build(opts);
  return instance;
}

export async function build(opts: Partial<NetStoreOptions<TelephoneRoom>>): Promise<TelephoneOnline> {
  const net = await createNetStore<TelephoneRoom>({
    gameId: 'telephone',
    rules: telephoneRules,
    parseGame: parseTelephoneRoom,
    kindOf: roomKind,
    stageOf: (r) => (r.game ? (r.game.phase === 'free' ? 'over' : 'game') : 'lobby'),
    maxMembers: ONLINE_MAX,
    ...opts,
  });
  const act = stepped(net, 'telephone');
  const present = computed(() => net.members.value.filter((m) => m.presence !== 'offline').map((m) => m.pid));

  const told = computed(() => {
    const room = net.room.value;
    const me = net.me.value;
    return room && me ? viewFor(room.game, me, net.members.value.map((m) => m.pid), room.members) : null;
  });
  /** What this phone has said and the room has not answered yet: the screen does not wait for it. */
  const given = signal<{ no: number; step: number } | null>(null);
  const other = signal<{ no: number; task: Task } | null>(null);
  const view = computed(() => {
    const v = told.value;
    if (!v?.work) return v;
    if (given.value?.no === v.no && given.value.step === v.step) return { ...v, work: null, seats: v.seats.map((s, i) => (i === v.mySeat ? { ...s, given: true } : s)) };
    return other.value?.no === v.no && v.k === 0 ? { ...v, work: { ...v.work, seen: other.value.task.text } } : v;
  });

  // Every phone remembers what was drawn at its table, so none of them deals it again.
  let last = '';
  effect(() => {
    const g = net.room.value?.game.game;
    if (!g || g.k === 0 || g.id === last) return;
    last = g.id;
    const l = lists.value;
    for (const { text, at } of g.tasks) if ([l.who[at[0]], l.what[at[1]]].filter(Boolean).join(' ') === text) played(l, at);
  });

  // The unfinished work of a round that is over is nobody's any more.
  effect(() => {
    if (told.value && told.value.phase !== 'work' && roomDraft.peek().id) roomDraft.value = EMPTY_DRAFT;
  });

  const o: TelephoneOnline = {
    net,
    shell: shellFor(net, {
      game: 'telephone',
      empty: EMPTY_ROOM,
      invite: () => t('telephone.online.shareText', { code: net.code.value ?? '' }),
      nameOf,
      opened: () => o.pushSettings(),
    }),
    view,
    drawing: (fp) => net.files.value.get(fp) ?? '',
    canDeal: computed(() => {
      const phase = told.value?.phase;
      return net.amAdmin.value && (phase === 'lobby' || phase === 'free') && present.value.length >= ONLINE_MIN && present.value.length <= ONLINE_MAX;
    }),
    pushSettings() {
      if (net.amAdmin.value) net.act('telephone:settings', { settings: { sec: setup.value.sec } });
    },
    deal() {
      const room = net.room.value;
      if (!room || !o.canDeal.value) return;
      const { sec } = setup.value;
      const tasks: Task[] = [];
      for (let i = 0; i < present.value.length; i++) tasks.push(newTask(tasks));
      net.act('telephone:settings', { settings: { sec } });
      act('deal', { game: { id: randomId('r'), players: present.value.map((p) => room.members.indexOf(p)), tasks, sec } });
    },
    give(text) {
      const v = view.value;
      if (!v?.work) return;
      const mine = { no: v.no, step: v.step };
      if (v.work.kind === 'draw') act('give', text ? {} : { none: true }, text || undefined);
      else act('give', { text: text ?? '' });
      given.value = mine;
      const watch = () =>
        setTimeout(() => {
          if (given.value !== mine) return;
          if (net.unacked('telephone:give')) watch();
          else given.value = null;
        }, LOST_MS);
      watch();
    },
    swap() {
      const g = net.room.value?.game.game;
      const v = view.value;
      if (!g || !v?.work || v.k > 0) return;
      const task = newTask(other.value?.no === v.no ? [...g.tasks, other.value.task] : g.tasks);
      other.value = { no: v.no, task };
      act('task', { task });
    },
    go: () => act('go'),
    stop: () => act('stop'),
    next: () => act('next'),
    all: () => act('all'),
    toLobby: () => act('lobby'),
  };
  return o;
}
