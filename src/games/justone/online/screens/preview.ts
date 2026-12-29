/**
 * Dev tools only: a still online room for scripts/layout-sweep.mjs (states in scripts/sweep/justone-states.mjs),
 * built with the real rules and `viewFor`. Nothing in the app imports this file.
 */
import { h } from 'preact';
import { computed, signal } from '@preact/signals';
import { STILL_NOW, stillNet, stillPid, stillShell } from '../../../../core/net/still';
import type { GameCtx, Pid } from '../../../../core/net/types';
import { navigate, resetTo } from '../../../../core/ui/nav';
import { onlinePreview } from '../../screens/OnlineLazy';
import { guesserOf, writersOf } from '../../logic/game';
import { kit } from '../../state/store';
import { EMPTY_ROOM, justoneRules, nameOf, viewFor, type JustoneRoom } from '../logic';
import type { JustoneOnline } from '../store';
import { OnlineScreen } from './Online';

export interface PreviewState {
  admin?: boolean;
  players?: number;
  total?: number;
  /** Words that are over. */
  past?: number;
  /** This phone's part: a writer, the one who guesses, or somebody who came late. */
  as?: 'writer' | 'guesser' | 'guest';
  at?: 'lobby' | 'write' | 'check' | 'guess' | 'answer' | 'end';
  /** How many have written; this phone is the first of them. */
  given?: number;
  word?: string;
  line?: 'lost' | 'host';
}

const NAMES = ['Олена', 'Тарас', 'Марія-Анастасія Довга', '', 'Петро', 'Оксана', 'Богдан', 'Ярина', 'Бабуся Ганна', 'Іван', 'Соломія', 'Юрко'];
const WORDS = ['Маяк', 'Пиріг', 'Холодильник', 'Тінь', 'Міст', 'Сантехнік', 'Єдиноріг', 'Поліцейський', 'Лабіринт', 'Кактус', 'Веселка', 'Цвях'];
const HINTS = ['світло', 'море', 'ліхтарник', 'море', 'самотність', 'скеля', 'кораблекатастрофа', 'башта', 'ніч', 'промінь', 'моря'];

export function showJustoneOnline(o: PreviewState): void {
  const n = o.players ?? 5;
  const at = o.at ?? 'lobby';
  const total = o.total ?? 13;
  const as = o.as ?? 'writer';
  const pids = Array.from({ length: n }, (_, i) => stillPid(i));
  const late = as === 'guest';
  const roster = late ? [...pids, stillPid(n)] : pids;
  let room: JustoneRoom = EMPTY_ROOM;
  // The admin of the rules here is the last one at the table; whose phone this is comes at the end.
  const act = (pid: Pid, kind: string, data: Record<string, unknown> = {}) => {
    const c: GameCtx = { admin: true, now: STILL_NOW, members: pids, roster, online: roster };
    room = justoneRules.apply(room, { pid, seq: 1, kind: `justone:${kind}`, data: { step: room.step, ...data } }, c);
  };
  pids.forEach((p, i) => act(p, 'name', { name: NAMES[i % NAMES.length]! }));
  act(pids[0]!, 'settings', { settings: { total } });
  let me = pids[0]!;
  if (at !== 'lobby') {
    const pack = Array.from({ length: total + 4 }, (_, i) => ({ text: WORDS[(i + 0) % WORDS.length]!, at: i }));
    if (o.word) pack.forEach((w) => (w.text = o.word!));
    act(pids[0]!, 'deal', { game: { id: 'r1', players: pids.map((_, i) => i), total, pack } });
    const writers = () => writersOf(room.game!).map((s) => pids[s]!);
    const writeAll = (k = n) => writers().slice(0, k).forEach((p, i) => act(p, 'give', { lines: [HINTS[i % HINTS.length]!, ...(n === 3 ? [HINTS[i + 4]!] : [])] }));
    const play = (fate: number) => {
      writeAll();
      act(writers()[0]!, 'show');
      if (fate % 5 === 3) act(pids[guesserOf(room.game!)]!, 'pass');
      else act(writers()[0]!, 'verdict', { won: fate % 5 !== 1 });
    };
    for (let i = 0; room.game!.phase !== 'end' && (at === 'end' || room.game!.past.length < (o.past ?? 0)); i++) {
      play(i);
      act(pids[0]!, 'next');
    }
    if (at !== 'end') {
      me = late ? roster[n]! : as === 'guesser' ? pids[guesserOf(room.game!)]! : writers()[0]!;
      if (at === 'write') writeAll(o.given ?? 0);
      else writeAll();
      if (at === 'guess' || at === 'answer') act(writers()[0]!, 'show');
      if (at === 'answer') act(writers()[0]!, 'verdict', { won: false });
    }
  }
  kit.clearRoomDraft();
  const admin = o.admin ? me : roster.find((p) => p !== me)!;
  const net = stillNet({ game: room, roster, me, admin, line: o.line, presence: at === 'lobby' ? { 3: 'unstable' } : {} });
  const noop = () => {};
  const a = {
    net,
    shell: stillShell(net, 'justone', (pid) => nameOf(room, pid, roster)),
    view: signal(viewFor(room, me, roster, roster)),
    canDeal: computed(() => !!o.admin && n >= 3),
    ...Object.fromEntries(['pushSettings', 'deal', 'give', 'strike', 'show', 'verdict', 'swap', 'pass', 'go', 'next', 'skip', 'undo', 'finish', 'toLobby'].map((k) => [k, noop])),
  } as unknown as JustoneOnline;
  // A preview that shows something else than it was asked for is worse than none.
  if (at !== 'lobby' && room.game!.phase !== at) throw new Error(`the preview is at ${room.game!.phase}, not ${at}`);
  onlinePreview.value = () => h(OnlineScreen, { a });
  resetTo({ name: 'justone/home' });
  navigate({ name: 'justone/online' });
}
