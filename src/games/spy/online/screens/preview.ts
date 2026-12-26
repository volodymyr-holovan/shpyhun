/**
 * Dev tools only: a still online room for scripts/layout-sweep.mjs, so every online screen can be
 * looked at without relays. Nothing in the app imports this file; the sweep loads it from the dev
 * server and calls `showOnline(state)`.
 */
import { h } from 'preact';
import { computed, signal } from '@preact/signals';
import type { SpyOnline } from '../store';
import type { PlayerView, SpyPhase, SpyView } from '../logic';
import type { Member } from '../../../../core/net/store';
import { DEFAULT_RULES } from '../../logic/engine';
import { onlinePreview } from '../../screens/OnlineLazy';
import { OnlineScreen } from './Online';
import { navigate, resetTo } from '../../../../core/ui/nav';

export interface PreviewState {
  net?: 'idle' | 'searching' | 'failed' | 'joined';
  /** A saved room: the entry offers it, «searching» returns to it. */
  back?: boolean;
  error?: 'no-relay' | 'not-found' | 'kicked' | 'moved' | null;
  phase?: SpyPhase;
  admin?: boolean;
  spy?: boolean;
  ready?: boolean;
  seated?: boolean;
  players?: number;
  timerLeft?: number | null;
  voted?: string | null;
  /** What is wrong with the connection. */
  line?: 'lost' | 'host';
  tie?: boolean;
  /** «Схоже слово»; `word`: its word is open at the end. */
  near?: boolean;
  word?: boolean;
  old?: boolean;
}

const NAMES = ['Олена', 'Тарас', 'Марія-Анастасія Довгоіменна', 'Іван', 'Петро', 'Оксана', 'Богдан', 'Ярина'];
const LOCATIONS = ['Аптека', 'Аеропорт', 'Бібліотека', 'Вокзал', 'Кінотеатр', 'Лікарня', 'Пляж', 'Ресторан', 'Супермаркет', 'Театр', 'Школа', 'Цирк', 'Квіткова крамниця', 'Набережна'];

export function showOnline(o: PreviewState): void {
  const n = o.players ?? 5;
  const pids = Array.from({ length: n }, (_, i) => String(i).repeat(64).slice(0, 64));
  const me = pids[0]!;
  const phase = o.phase ?? 'lobby';
  const players: PlayerView[] = pids.map((pid, i) => ({
    pid,
    name: NAMES[i % NAMES.length]!,
    seated: phase !== 'lobby' && (i !== 0 || o.seated !== false),
    ready: i === 0 ? !!o.ready : i < 3,
    checks: i === 1 && phase !== 'lobby' && phase !== 'deal' ? 1 : 0,
    voted: phase === 'vote' && i < 3,
    me: i === 0,
  }));
  const members: Member[] = pids.map((pid, i) => ({
    pid,
    presence: i === 4 ? 'offline' : i === 3 ? 'unstable' : 'online',
    host: i === (o.admin ? 0 : 1),
    admin: i === (o.admin ? 0 : 1),
    acting: false,
    me: i === 0,
  }));
  const view: SpyView = {
    phase,
    round: 1,
    near: !!o.near,
    settings: { mode: o.near ? 'near' : 'words', spies: 0, timer: 300, modules: ['Класика', 'Місто зблизька'], rules: DEFAULT_RULES, allowGuess: true },
    seated: o.seated !== false,
    card: o.near ? { title: 'Кавоварка', note: 'У когось слово трохи інше', spy: false } : o.spy ? { title: 'Ти шпигун', note: 'Набір невідомий', spy: true } : { title: 'Набережна', note: 'Набір «Місто зблизька»', spy: false },
    canGuess: !!o.spy && (phase === 'round' || phase === 'vote' || phase === 'results'),
    players,
    starter: phase === 'lobby' || phase === 'deal' ? null : NAMES[1]!,
    timer: o.timerLeft === null ? null : { total: 300_000, left: o.timerLeft ?? 252_000, running: (o.timerLeft ?? 1) > 0 },
    locations: LOCATIONS,
    vote:
      phase === 'vote' || phase === 'results'
        ? {
            open: phase === 'vote',
            mine: o.voted ?? null,
            voted: 3,
            total: n,
            tally: phase === 'results' ? [{ pid: pids[1]!, name: NAMES[1]!, votes: 3 }, { pid: pids[3]!, name: NAMES[3]!, votes: o.tie ? 3 : 1 }] : null,
            missing: phase === 'results' ? 1 : n - 3,
          }
        : null,
    guess: null,
    reveal: phase === 'reveal' ? { location: o.near ? (o.word ? 'Кавоварка' : null) : 'Набережна', spies: [NAMES[1]!], spyPids: [pids[1]!], theme: o.near ? '' : 'Місто зблизька', near: o.word ? 'Чайник' : null } : null,
  };
  const noop = () => {};
  const net = {
    phase: signal(o.net ?? 'joined'),
    error: signal(o.error ?? null),
    code: signal(o.net === 'idle' ? null : 'A7K3M'),
    me: signal(me),
    room: signal(null),
    members: signal(members),
    amHost: signal(!!o.admin),
    amAdmin: signal(!!o.admin),
    status: signal({ open: 3, total: 3, lost: o.line === 'lost', host: o.line === 'host' ? ('waiting' as const) : ('ok' as const), clockIssue: false }),
    notices: signal([]),
    profileName: signal('Олена'),
    asking: signal(false),
    returning: signal(!!o.back),
    canTransfer: signal(!!o.admin),
    slice: signal(null),
    resumable: signal(o.back ? { game: 'spy', code: 'A7K3M', savedAt: 0 } : null),
    strayed: signal(null),
    roomNow: () => Date.now(),
    create: async () => {},
    join: async () => true,
    resume: async () => {},
    leave: async () => {},
    act: noop,
    kick: noop,
    transferAdmin: noop,
    admit: noop,
    deny: noop,
    setOpen: noop,
    setProfileName: noop,
    dismiss: noop,
    appPaused: noop,
    appResumed: noop,
  };
  const spy = {
    net,
    view: signal(o.net && o.net !== 'joined' ? null : view),
    now: signal(Date.now()),
    canDeal: computed(() => !!o.admin && n >= 3),
    tooOld: signal(o.old ? [NAMES[1]!, NAMES[2]!] : []),
    createRoom: async () => '',
    joinRoom: async () => true,
    setName: noop,
    pushSettings: noop,
    deal: () => true,
    ready: noop,
    startRound: noop,
    recheck: noop,
    pauseTimer: noop,
    resumeTimer: noop,
    addMinute: noop,
    openVote: noop,
    vote: noop,
    closeVote: noop,
    continueRound: noop,
    guess: noop,
    reveal: noop,
    toLobby: noop,
  } as unknown as SpyOnline;
  onlinePreview.value = () => h(OnlineScreen, { spy });
  resetTo({ name: 'spy/home' });
  navigate({ name: 'spy/online' });
}
