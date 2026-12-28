/**
 * Dev tools only: a still online room for scripts/layout-sweep.mjs (states in
 * scripts/sweep/telephone-states.mjs), built with the real rules and `viewFor`. Nothing in the app
 * imports this file.
 */
import { h } from 'preact';
import { computed, signal } from '@preact/signals';
import { fingerprint } from '../../../../core/net/shelf';
import { STILL_NOW, stillNet, stillPid, stillShell } from '../../../../core/net/still';
import type { GameCtx, Pid } from '../../../../core/net/types';
import { navigate, resetTo } from '../../../../core/ui/nav';
import { onlinePreview } from '../../screens/OnlineLazy';
import { addStroke } from '../../logic/sketch';
import { roomDraft } from '../../state/store';
import { EMPTY_DRAFT } from '../../logic/persist';
import { EMPTY_ROOM, hasGiven, nameOf, seatOf, telephoneRules, viewFor, type TelephoneRoom } from '../logic';
import type { TelephoneOnline } from '../store';
import { OnlineScreen } from './Online';

export interface PreviewState {
  admin?: boolean;
  players?: number;
  sec?: number;
  /** Room time that is left of the step, seconds. */
  left?: number;
  /** A late guest: they came when the round was on. */
  guest?: boolean;
  at?: 'lobby' | 'work' | 'show' | 'free';
  /** Steps everybody has given. */
  steps?: number;
  /** …and how many have given the next one; this phone is the first of them. */
  given?: number;
  /** Which chain is shown, and how far: 0 is the page before the first one, 99 all of it. */
  chain?: number;
  shown?: number;
  line?: 'lost' | 'host';
  /** The drawings have not come yet. */
  missing?: boolean;
  /** Nobody has given anything. */
  empty?: boolean;
}

/** [pencil, wide, points] of a stroke. */
type Drawn = [number, number, number[]][];

const NAMES = ['Олена', 'Тарас', 'Марія-Анастасія Довга', '', 'Петро', 'Оксана', 'Богдан', 'Ярина', 'Бабуся Ганна', 'Іван', 'Соломія', 'Юрко'];
const TASKS = ['Пінгвін смажить яєчню', 'Водій автобуса штовхає візок у супермаркеті', 'Кіт миє вікно', 'Бабуся стрибає з парашутом', 'Кухар ловить рибу'];
const SAID = ['Офіціант несе фрукти', 'Клоун дуже радий, що прийшла весна і можна гуляти в парку', 'Кіт'];

export function showTelephoneOnline(o: PreviewState, drawings: Drawn[]): void {
  const n = o.players ?? 5;
  const at = o.at ?? 'lobby';
  const pids = Array.from({ length: n }, (_, i) => stillPid(i));
  const roster = o.guest ? [...pids, stillPid(n)] : pids;
  const me = roster[o.guest ? n : 0]!;
  const admin = o.admin ? me : roster.find((p) => p !== me)!;
  const codes = drawings.map((d) => d.reduce((code, [pen, wide, points]) => addStroke(code, pen, !!wide, points), ''));
  let room: TelephoneRoom = EMPTY_ROOM;
  const act = (pid: Pid, kind: string, data: Record<string, unknown> = {}, file?: string) => {
    const c: GameCtx = { admin: pid === admin, now: STILL_NOW - ((o.sec ?? 0) - (o.left ?? o.sec ?? 0)) * 1000, members: roster, roster, online: roster, ...(file ? { file } : {}) };
    room = telephoneRules.apply(room, { pid, seq: 1, kind: `telephone:${kind}`, data: { step: room.step, ...data } }, c);
  };
  pids.forEach((p, i) => act(p, 'name', { name: NAMES[i % NAMES.length]! }));
  act(admin, 'settings', { settings: { sec: o.sec ?? 0 } });
  if (at !== 'lobby') {
    act(admin, 'deal', { game: { id: 'r1', players: pids.map((_, i) => i), tasks: pids.map((_, i) => ({ text: TASKS[i % TASKS.length]!, at: [i, i] })), sec: o.sec ?? 0 } });
    const give = (i: number) => {
      const w = viewFor(room, pids[i]!, roster, roster).work;
      if (w?.kind === 'say') act(pids[i]!, 'give', { text: o.empty ? '' : SAID[(i + room.game!.k) % SAID.length]! });
      else if (w) act(pids[i]!, 'give', { none: true }, o.empty ? undefined : fingerprint(codes[(i + room.game!.k) % codes.length]!));
    };
    const until = at === 'work' ? (o.steps ?? 0) : Infinity;
    while (room.game!.phase === 'work' && room.game!.k < until) pids.forEach((_, i) => give(i));
    for (let i = 0; i < (o.given ?? 0); i++) give(i);
    if (at === 'free' && room.game!.phase === 'show') act(admin, 'all');
    if (at === 'show') {
      const chain = o.chain ?? 0;
      const want = o.shown ?? 1;
      while (room.game!.phase === 'show' && !(room.game!.c === chain && (room.game!.shown === want || (want === 99 && room.game!.shown > room.game!.chains[chain]!.length)))) act(admin, 'next');
    }
  }

  roomDraft.value = EMPTY_DRAFT;
  const net = stillNet({ game: room, roster, me, admin, line: o.line, presence: at === 'lobby' ? { 3: 'unstable' } : {} });
  const files = new Map(o.missing ? [] : codes.map((code) => [fingerprint(code), code]));
  const noop = () => {};
  const seat = seatOf(room, me, roster);
  const a = {
    net,
    shell: stillShell(net, 'telephone', (pid) => nameOf(room, pid, roster)),
    view: signal(viewFor(room, me, roster, roster)),
    drawing: (fp: string) => files.get(fp) ?? '',
    canDeal: computed(() => !!o.admin && n >= 3),
    ...Object.fromEntries(['pushSettings', 'deal', 'give', 'swap', 'go', 'stop', 'next', 'all', 'toLobby'].map((k) => [k, noop])),
  } as unknown as TelephoneOnline;
  // A preview that shows something else than it was asked for is worse than none.
  if (at === 'work' && o.given && seat === 0 && !hasGiven(room.game!, 0)) throw new Error('the preview is not where it should be');
  onlinePreview.value = () => h(OnlineScreen, { a });
  resetTo({ name: 'telephone/home' });
  navigate({ name: 'telephone/online' });
}
