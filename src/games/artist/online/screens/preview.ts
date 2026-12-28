/**
 * Dev tools only: a still online room for scripts/layout-sweep.mjs (states in scripts/sweep/artist-states.mjs),
 * built with the real deal, the real rules and `viewFor`. Nothing in the app imports this file.
 */
import { h } from 'preact';
import { computed, signal } from '@preact/signals';
import { stillNet, stillPid, stillShell } from '../../../../core/net/still';
import type { GameCtx, Pid } from '../../../../core/net/types';
import { navigate, resetTo } from '../../../../core/ui/nav';
import { createGame, EMPTY_HISTORY, linesInAll } from '../../logic/engine';
import { finish } from '../../../../core/logic/line';
import { allThemes } from '../../logic/themes';
import { onlinePreview } from '../../screens/OnlineLazy';
import { artistRules, EMPTY_ROOM, nameOf, packLine, viewFor, type ArtistRoom } from '../logic';
import type { ArtistOnline } from '../store';
import { OnlineScreen } from './Online';

export interface PreviewState {
  admin?: boolean;
  players?: number;
  laps?: number;
  /** A late guest: they came when the round was on. */
  guest?: boolean;
  /** This phone's seat. */
  seat?: number;
  at?: 'lobby' | 'deal' | 'ready' | 'draw' | 'talk' | 'ballot' | 'tally' | 'tie' | 'answers' | 'end';
  /** Lines on the sheet. */
  lines?: number;
  line?: 'lost' | 'host';
  /** The one whose turn it is has no connection. */
  away?: boolean;
  /** This phone has voted. */
  voted?: boolean;
}

const NAMES = ['Олена', 'Тарас', 'Марія-Анастасія Довга', '', 'Петро', 'Оксана', 'Богдан', 'Ярина', 'Бабуся Ганна', 'Іван', 'Соломія', 'Юрко'];

export function showArtistOnline(o: PreviewState, drawing: number[][]): void {
  const n = o.players ?? 5;
  const at = o.at ?? 'lobby';
  const pids = Array.from({ length: n }, (_, i) => stillPid(i));
  const roster = o.guest ? [...pids, stillPid(n)] : pids;
  const me = roster[o.guest ? n : (o.seat ?? 0)]!;
  const admin = o.admin ? me : roster.find((p) => p !== me)!;
  let room: ArtistRoom = EMPTY_ROOM;
  const act = (pid: Pid, kind: string, data: Record<string, unknown> = {}) => {
    const c: GameCtx = { admin: pid === admin, now: 0, members: roster, roster, online: roster };
    room = artistRules.apply(room, { pid, seq: 1, kind: `artist:${kind}`, data: { step: room.step, ...data } }, c);
  };
  pids.forEach((p, i) => act(p, 'name', { name: NAMES[i % NAMES.length]! }));
  act(admin, 'settings', { settings: { odd: 0, laps: o.laps ?? 0, themes: o.players === 12 ? ['Тварини', 'Їжа'] : [], more: o.players === 12 ? 3 : 0 } });
  if (at !== 'lobby') {
    const { game } = createGame({ players: pids.map((_, i) => String(i)), odd: n > 8 ? 2 : 1, laps: o.laps ?? 2, themes: allThemes.value.slice(0, 1) }, EMPTY_HISTORY, 1);
    act(admin, 'deal', { game: { ...game, word: 'Жирафа', odd: n > 8 ? [1, 5] : [1], first: 0 }, history: EMPTY_HISTORY });
    const ready = at === 'deal' ? 0 : at === 'ready' ? 3 : n;
    for (let i = 0; i < ready; i++) act(pids[i]!, 'ready');
  }
  if (at !== 'lobby' && at !== 'deal' && at !== 'ready') {
    const want = at === 'draw' ? (o.lines ?? 4) : linesInAll(room.game!);
    for (let k = 0; k < want; k++) act(pids[k % n]!, 'line', { line: packLine(finish(drawing[k % drawing.length]!)!) });
  }
  if (at === 'ballot' || at === 'tally' || at === 'tie' || at === 'answers' || at === 'end') {
    act(admin, 'ballot');
    const tie = at === 'tie';
    pids.forEach((p, i) => {
      if (at === 'ballot' && (i > n - 2 || (p === me && !o.voted))) return;
      act(p, 'vote', { seat: tie ? (i % 2 ? 0 : 1) : i === 1 ? 0 : 1 });
    });
    if (at !== 'ballot') act(admin, 'count');
    if (tie && n % 2) act(admin, 'count');
    if (at === 'answers' || at === 'end') act(admin, 'odd');
    if (at === 'end') act(admin, 'word');
  }

  const v = viewFor(room, me, roster, roster);
  const net = stillNet({ game: room, roster, me, admin, line: o.line, presence: o.away && v.drawer !== null ? { [v.drawer]: 'offline' } : at === 'lobby' ? { 3: 'unstable' } : {} });
  const noop = () => {};
  const a = {
    net,
    shell: stillShell(net, 'artist', (pid) => nameOf(room, pid, roster)),
    view: signal(v),
    sending: signal(false),
    canDeal: computed(() => !!o.admin && n >= 3),
    ...Object.fromEntries(['pushSettings', 'deal', 'ready', 'check', 'line', 'vote', 'start', 'skip', 'back', 'ballot', 'count', 'talk', 'openOdd', 'openWord', 'toLobby'].map((k) => [k, noop])),
  } as unknown as ArtistOnline;
  onlinePreview.value = () => h(OnlineScreen, { a });
  resetTo({ name: 'artist/home' });
  navigate({ name: 'artist/online' });
}
