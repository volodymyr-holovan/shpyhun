/**
 * Dev tools only: a still online room for scripts/layout-sweep.mjs (states in scripts/sweep/balderdash-states.mjs),
 * built with the real rules and `viewFor`. Nothing in the app imports this file.
 */
import { h } from 'preact';
import { computed, signal } from '@preact/signals';
import { STILL_NOW, stillNet, stillPid, stillShell } from '../../../../core/net/still';
import type { GameCtx, Pid } from '../../../../core/net/types';
import { navigate, resetTo } from '../../../../core/ui/nav';
import { onlinePreview } from '../../screens/OnlineLazy';
import { openingNow, type Opening, type Word } from '../../logic/game';
import { kit } from '../../state/store';
import { balderdashRules, EMPTY_ROOM, nameOf, viewFor, type BalderdashRoom } from '../logic';
import type { BalderdashOnline } from '../store';
import { OnlineScreen } from './Online';

export interface PreviewState {
  admin?: boolean;
  players?: number;
  total?: number;
  /** Words that are over. */
  past?: number;
  guest?: boolean;
  at?: 'lobby' | 'write' | 'vote' | 'open' | 'score' | 'end';
  /** How many have written or voted; this phone is the first of them. */
  given?: number;
  /** Which page of the opening. */
  opening?: Opening['at'] | 'told';
  pack: Word[];
  made: string[];
  line?: 'lost' | 'host';
}

const NAMES = ['Олена', 'Тарас', 'Марія-Анастасія Довга', '', 'Петро', 'Оксана', 'Богдан', 'Ярина', 'Бабуся Ганна', 'Іван'];

export function showBalderdashOnline(o: PreviewState): void {
  const n = o.players ?? 5;
  const at = o.at ?? 'lobby';
  const total = o.total ?? 3;
  const pids = Array.from({ length: n }, (_, i) => stillPid(i));
  const roster = o.guest ? [...pids, stillPid(n)] : pids;
  let room: BalderdashRoom = EMPTY_ROOM;
  const act = (pid: Pid, kind: string, data: Record<string, unknown> = {}) => {
    const c: GameCtx = { admin: true, now: STILL_NOW, members: pids, roster, online: roster };
    room = balderdashRules.apply(room, { pid, seq: 1, kind: `balderdash:${kind}`, data: { step: room.step, ...data } }, c);
  };
  pids.forEach((p, i) => act(p, 'name', { name: NAMES[i % NAMES.length]! }));
  act(pids[0]!, 'settings', { settings: { total } });
  if (at !== 'lobby') {
    const g = () => room.game!;
    act(pids[0]!, 'deal', { game: { id: 'r1', players: pids.map((_, i) => i), total, mix: 5, pack: o.pack.slice(0, total + 10) } });
    const writeAll = (k = n) => pids.slice(0, k).forEach((p, i) => act(p, 'give', { text: o.made[(i + g().at) % o.made.length]! }));
    const voteAll = (k = n) => pids.slice(0, k).forEach((p, i) => act(p, 'vote', { line: g().lines.findIndex((l, x) => !l.by.includes(i) && x >= (i % 3)) }));
    const openTo = (want: string) => {
      for (let i = 0; i < 40 && g().phase === 'open'; i++) {
        const now = openingNow(g());
        if (now.at === 'line' ? (now.told ? 'told' : 'line') === want : now.at === want) return;
        act(pids[0]!, 'open');
      }
    };
    for (let i = 0; i < (at === 'end' ? total : (o.past ?? 0)); i++) {
      writeAll();
      voteAll();
      openTo('');
      act(pids[0]!, 'next');
    }
    if (at !== 'end') {
      writeAll(at === 'write' ? (o.given ?? 0) : n);
      if (at !== 'write') voteAll(at === 'vote' ? (o.given ?? 0) : n);
      if (at === 'open') openTo(o.opening ?? 'line');
      if (at === 'score') openTo('');
    }
  }
  kit.clearRoomDraft();
  const me = o.guest ? roster[n]! : pids[0]!;
  const admin = o.admin ? me : roster.find((p) => p !== me)!;
  const net = stillNet({ game: room, roster, me, admin, line: o.line, presence: at === 'lobby' ? { 3: 'unstable' } : {} });
  const noop = () => {};
  const a = {
    net,
    shell: stillShell(net, 'balderdash', (pid) => nameOf(room, pid, roster)),
    view: signal(viewFor(room, me, roster, roster)),
    canDeal: computed(() => !!o.admin && n >= 3),
    ...Object.fromEntries(['pushSettings', 'deal', 'give', 'vote', 'swap', 'go', 'open', 'next', 'finish', 'toLobby'].map((k) => [k, noop])),
  } as unknown as BalderdashOnline;
  // A preview that shows something else than it was asked for is worse than none.
  if (at !== 'lobby' && room.game!.phase !== at) throw new Error(`the preview is at ${room.game!.phase}, not ${at}`);
  onlinePreview.value = () => h(OnlineScreen, { a });
  resetTo({ name: 'balderdash/home' });
  navigate({ name: 'balderdash/online' });
}
