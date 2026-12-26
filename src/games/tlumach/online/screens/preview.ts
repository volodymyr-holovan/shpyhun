/**
 * Dev tools only: a still online room for scripts/layout-sweep.mjs (states in scripts/sweep/tlumach-states.mjs),
 * built with the real rules and `viewFor`. Nothing in the app imports this file.
 */
import { h } from 'preact';
import { computed, signal } from '@preact/signals';
import { STILL_NOW, stillNet, stillPid, stillShell } from '../../../../core/net/still';
import type { GameCtx, Pid } from '../../../../core/net/types';
import { navigate, resetTo } from '../../../../core/ui/nav';
import { createGame, type Config, type Game, type Turn } from '../../logic/engine';
import { loadWords } from '../../state/store';
import { createTable } from '../../state/table';
import { onlinePreview } from '../../screens/OnlineLazy';
import { aliasRules, EMPTY_ROOM, nameOf, speaker, viewFor, type AliasRoom } from '../logic';
import type { AliasOnline } from '../store';
import { settingsFromSetup } from '../store';
import { OnlineScreen } from './Online';

export interface PreviewState {
  admin?: boolean;
  /** This phone explains. */
  mine?: boolean;
  /** …or is in the same team. */
  mate?: boolean;
  /** …or came in the middle of a turn. */
  guest?: boolean;
  players?: number;
  teams?: string[];
  at?: 'lobby' | 'ready' | 'turn' | 'paused' | 'last' | 'who' | 'review' | 'end';
  /** Words said in the turn. */
  words?: number;
  hat?: boolean;
  own?: boolean;
  scores?: number[];
  line?: 'lost' | 'host';
  /** The explainer has no connection. */
  away?: boolean;
  /** A team has lost its people. */
  short?: boolean;
}

const NAMES = ['Олена', 'Тарас', 'Марія-Анастасія Довга', '', 'Петро', 'Оксана', 'Богдан', 'Ярина', 'Бабуся Ганна', 'Іван', 'Соломія', 'Юрко', 'Дмитро', 'Христина', 'Лесь', 'Майя'];
const WORDS = ['парасолька', 'маяк', 'їжак', 'робити з мухи слона', 'сусід', 'підводний човен', 'календар', 'ялинка', 'двірник', 'сходи', 'запізнення', 'м’ята', 'черга', 'вітрило', 'совість', 'гойдалка', 'бджоляр', 'папуга'];

let shown = 0;

export function showAliasOnline(o: PreviewState): void {
  void loadWords();
  const n = o.players ?? 5;
  const at = o.at ?? 'lobby';
  const teams = o.teams ?? ['Їжаки', 'Комети'];
  const pids = Array.from({ length: n }, (_, i) => stillPid(i));
  const roster = o.guest ? [...pids, stillPid(n)] : pids;
  const squads = teams.map((_, k) => pids.map((__, i) => i).filter((i) => i % teams.length === k));
  // The second turn: the team that is not the first of the list has it, and its second person explains.
  const explains = squads[1]![1] ?? squads[1]![0]!;
  const other = squads[0]![0]!;
  const mate = squads[1]!.find((i) => i !== explains)!;
  const me = roster[o.guest ? n : o.mine ? explains : o.mate ? mate : other]!;
  const admin = o.admin ? me : roster.find((p) => p !== me && p !== pids[explains])!;
  let room: AliasRoom = EMPTY_ROOM;
  const act = (pid: Pid, kind: string, data: Record<string, unknown> = {}) => {
    const c: GameCtx = { admin: pid === admin, now: STILL_NOW, members: pids, roster, online: pids };
    room = aliasRules.apply(room, { pid, seq: 1, kind: `tlumach:${kind}`, data: { step: room.step, from: room.from, ...data } }, c);
  };
  pids.forEach((p, i) => act(p, 'name', { name: NAMES[i % NAMES.length]! }));
  act(admin, 'settings', { settings: { ...settingsFromSetup(), hat: !!o.hat, lastWord: o.own ? 'own' : 'all' } });
  act(admin, 'teams', { teams });
  act(admin, 'mix', { squads });
  if (at !== 'lobby') {
    const cfg: Config = { sec: 60, target: 30, penalty: true, lastWord: o.own ? 'own' : 'all', levels: ['easy', 'normal'] };
    const g = createGame(teams, cfg, 1, squads.map((s) => s.map(String)), new Map(), o.hat ? [...WORDS, ...WORDS.map((w) => `${w} ще`)] : null);
    act(admin, 'deal', { game: { ...g, who: squads[1]!.indexOf(explains) } });
    const scores = o.scores;
    if (scores) room = { ...room, game: { ...room.game!, round: 3, scores } };
    if (o.short) room = { ...room, game: { ...room.game!, squads: room.game!.squads!.map((s, k) => (k ? s : s.slice(0, 1))) } };
  }
  const count = o.words ?? 6;
  const cur = WORDS[count % WORDS.length]!;
  const words = WORDS.slice(0, count).map((w, i) => ({ w, m: i % 4 === 2 ? 'skip' : 'ok' }));
  const turn = (phase: string, more: Partial<Turn> = {}) =>
    act(pids[speaker(room.game)]!, 'turn', { from: room.from < 0 ? room.step : room.from, phase, ends: STILL_NOW + (more.left ?? 34_000), turn: { words, cur, left: 34_000, hidden: false, last: null, ...more } });
  if (at !== 'lobby' && at !== 'ready') turn('turn');
  if (at === 'paused') turn('turn', { hidden: true });
  if (at === 'last') turn('last', { left: 9000, last: { w: cur, to: null } });
  if (at === 'who') turn('last', { left: 0, hidden: true, last: { w: cur, to: null } });
  if (at === 'review' || at === 'end') turn('review', { cur: '', left: 0, last: o.hat ? null : { w: cur, to: 0 } });
  if (at === 'end') room = { ...room, game: { ...room.game!, phase: 'end', turn: null, order: [1], round: 4, scores: o.scores ?? [21, 33], back: room.game! } };

  const by = speaker(room.game);
  const net = stillNet({ game: room, roster, me, admin, line: o.line, presence: o.away && by >= 0 ? { [by]: 'offline' } : at === 'lobby' ? { 3: 'unstable' } : {} });
  const v = viewFor(room, me, roster, roster);
  const copy = signal<Game | null>(v.mine && (v.phase === 'turn' || v.phase === 'last') ? room.game : null);
  const table = createTable(copy, { ready: () => true, next: () => WORDS[1]!, played: () => {} });
  table.syncClock();
  const noop = () => false;
  const a = {
    net,
    shell: stillShell(net, 'tlumach', (pid) => nameOf(room, pid, roster)),
    view: computed(() => (copy.value ? { ...v, phase: copy.value.phase, table: { ...copy.value, squads: v.table!.squads } } : v)),
    table,
    teams: signal(teams),
    canDeal: signal(!!o.admin && n >= teams.length * 2),
    ...Object.fromEntries(['pushSettings', 'setTeamCount', 'setTeamName', 'otherNames', 'mix', 'move', 'deal', 'start', 'call', 'flip', 'last', 'next', 'cut', 'list', 'finish', 'toLobby'].map((k) => [k, noop])),
    start: table.startTurn,
  } as unknown as AliasOnline;
  // A new page for every state: a sheet of the last one must not stay open.
  const key = ++shown;
  onlinePreview.value = () => h(OnlineScreen, { a, key });
  resetTo({ name: 'tlumach/home' });
  navigate({ name: 'tlumach/online' });
}
