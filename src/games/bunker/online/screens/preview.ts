/**
 * Dev tools only: a still online room for scripts/layout-sweep.mjs (states in
 * scripts/sweep/bunker-states.mjs), built with the real deal, the real rules and `viewFor`. Nothing
 * in the app imports this file; the sweep loads it from the dev server and calls `showBunkerOnline`.
 */
import { h } from 'preact';
import { computed, signal } from '@preact/signals';
import type { Member } from '../../../../core/net/store';
import type { GameCtx, Pid } from '../../../../core/net/types';
import { navigate, resetTo } from '../../../../core/ui/nav';
import { hiddenCats, revealsDue } from '../../logic/engine';
import { activePool, bodyFormat, loadBuiltins, modulesLine } from '../../state/store';
import { onlinePreview } from '../../screens/OnlineLazy';
import { bunkerRules, createDeal, EMPTY_ROOM, nameOf, viewFor, type BunkerOnlineSettings, type BunkerRoom } from '../logic';
import type { BunkerOnline, VoteMode } from '../store';
import { OnlineScreen } from './Online';

export interface PreviewState {
  net?: 'idle' | 'searching' | 'joined';
  admin?: boolean;
  players?: number;
  seated?: boolean;
  /** This phone's seat. */
  seat?: number;
  open?: boolean;
  timers?: boolean;
  at?: 'lobby' | 'briefing' | 'deal' | 'ready' | 'round' | 'public' | 'picker' | 'picking' | 'public2' | 'discussion' | 'ballot' | 'result' | 'zero' | 'tie' | 'defence' | 'lot' | 'pending' | 'excluded' | 'word' | 'finale' | 'trait' | 'threat' | 'close';
}

const NAMES = ['Олена', 'Тарас', 'Марія-Анастасія Довга', '', 'Петро', 'Оксана', 'Богдан', 'Ярина'];
const P = (i: number): Pid => (i + 1).toString(16).padStart(2, '0').repeat(32);

export async function showBunkerOnline(o: PreviewState): Promise<void> {
  await loadBuiltins();
  const n = o.players ?? 6;
  const at = o.at ?? 'lobby';
  const pids = Array.from({ length: n }, (_, i) => P(i));
  const roster = o.seated === false ? [...pids, P(n)] : pids;
  const me = roster[o.seated === false ? n : (o.seat ?? 0)]!;
  const admin = o.admin ? me : roster.find((p) => p !== me)!;
  const settings: BunkerOnlineSettings = { plan: 'auto', vote: o.open ? 'open' : 'secret', speech: o.timers ? 45 : 0, discussion: o.timers ? 120 : 0, modules: modulesLine() };
  let now = Date.now();
  let room: BunkerRoom = EMPTY_ROOM;
  const ctx = (isAdmin: boolean): GameCtx => ({ admin: isAdmin, now, members: roster, roster, online: roster });
  const act = (pid: Pid, kind: string, data: Record<string, unknown> = {}) => {
    room = bunkerRules.apply(room, { pid, seq: 1, kind: `bunker:${kind}`, data: { step: room.step, ...data } }, ctx(pid === admin));
    room = bunkerRules.tick!(room, ctx(false));
  };
  const next = () => act(admin, 'next');
  const g = () => room.game!;
  const speaker = () => pids[g().turn]!;
  const revealNow = () => act(speaker(), 'reveal', { cats: hiddenCats(g(), g().turn).slice(0, revealsDue(g(), g().turn)) });
  const circle = () => {
    next();
    while (g().phase === 'turn') {
      if (g().round > 1) revealNow();
      act(speaker(), 'done');
    }
  };
  /** Ballots by a rule: voter → target seat (its own seat goes to the next candidate). */
  const ballots = (target: (voter: number) => number) => {
    pids.forEach((p, i) => {
      const want = target(i);
      if (want >= 0) act(p, 'vote', { seat: want === i ? g().vote!.cand.find((c) => c !== i)! : want });
    });
  };
  const voteOut = () => {
    while (g().phase !== 'vote') next();
    ballots(() => g().vote!.cand[0]!);
    act(admin, 'vote-close');
    act(admin, 'exclude', { seat: g().vote!.cand[g().vote!.tally!.indexOf(Math.max(...g().vote!.tally!))]! });
  };
  const toVote = () => {
    for (let k = 0; k < 8 && g().phase !== 'vote'; k++) {
      if (g().phase === 'roundStart') circle();
      else next();
    }
  };

  pids.forEach((p, i) => act(p, 'name', { name: NAMES[i % NAMES.length]! }));
  act(admin, 'settings', { settings });
  const seatMe = pids.indexOf(me);
  if (at !== 'lobby') {
    act(admin, 'deal', { ...createDeal({ settings, seats: pids, room, pool: activePool.value!, body: bodyFormat }) });
    if (at !== 'briefing') next();
    if (at === 'ready') [0, 1, 2].forEach((i) => act(pids[i]!, 'ready'));
    if (at !== 'briefing' && at !== 'deal' && at !== 'ready') {
      next(); // round 1
      if (at === 'public') next();
      else if (at !== 'round') {
        circle();
        if (at === 'picker' || at === 'picking' || at === 'public2') {
          next();
          next();
          if (at === 'picker') while (g().turn !== seatMe) (revealNow(), act(speaker(), 'done'));
          if (at === 'picking') while (g().turn === seatMe) (revealNow(), act(speaker(), 'done'));
          if (at === 'public2') revealNow();
        } else if (at !== 'discussion') {
          toVote();
          const two = () => g().vote!.cand.slice(0, 2);
          if (at === 'ballot') ballots((i) => (i % 3 === 2 ? -1 : g().vote!.cand[(i * 2) % 3]!));
          if (at === 'result') {
            ballots((i) => g().vote!.cand[i % 4 ? 1 : 2]!);
            act(admin, 'vote-close');
          }
          if (at === 'zero') act(admin, 'vote-close');
          if (at === 'tie' || at === 'defence' || at === 'lot') {
            const tie = () => {
              const [a, b] = two();
              act(pids[a!]!, 'vote', { seat: b! });
              act(pids[b!]!, 'vote', { seat: a! });
              act(admin, 'vote-close');
            };
            tie();
            if (at !== 'tie') next();
            if (at === 'lot') {
              next();
              next();
              tie();
              act(admin, 'lot', { seat: two()[1]! });
            }
          }
          if (at === 'pending' || at === 'excluded') {
            voteOut();
            if (at === 'excluded') {
              now += 6000;
              room = bunkerRules.tick!(room, ctx(false));
            }
          }
          if (at === 'word' || at === 'finale' || at === 'trait' || at === 'threat' || at === 'close') {
            voteOut();
            now += 6000;
            room = bunkerRules.tick!(room, ctx(false));
            if (at === 'word') {
              for (let k = 0; k < 12 && g().phase !== 'word' && g().phase !== 'finale'; k++) {
                if (g().phase === 'roundStart') circle();
                else if (g().phase === 'vote') {
                  voteOut();
                  now += 6000;
                  room = bunkerRules.tick!(room, ctx(false));
                } else next();
              }
            } else {
              act(admin, 'finale');
              const ins = g().out.filter((x) => !x).length;
              const steps = at === 'trait' ? 1 : at === 'threat' ? ins + 1 : at === 'close' ? 99 : 0;
              for (let k = 0; k < steps; k++) next();
            }
          }
        }
      }
    }
  }
  if (at === 'pending') room = { ...room, game: { ...g(), vote: { ...g().vote!, pending: { ...g().vote!.pending!, until: now + 600_000 } } } };

  const members: Member[] = roster.map((pid, i) => ({ pid, presence: i === 4 ? 'offline' : i === 3 ? 'unstable' : 'online', host: pid === admin, admin: pid === admin, acting: false, me: pid === me }));
  const noop = () => {};
  const phase = o.net ?? 'joined';
  const net = {
    phase: signal(phase),
    error: signal(null),
    code: signal(phase === 'idle' ? null : '4821-0937-5512'),
    me: signal(me),
    room: signal({ members: roster, game: room }),
    members: signal(members),
    amHost: signal(!!o.admin),
    amAdmin: signal(!!o.admin),
    status: signal({ open: 3, total: 3, lost: false, host: 'ok' as const, clockIssue: false }),
    notices: signal([]),
    profileName: signal('Олена'),
    asking: signal(false),
    resumable: signal(null),
    roomNow: () => now,
    dismiss: noop,
    act: noop,
    leave: async () => {},
  };
  const b = {
    net,
    shell: { net, nameOf: (pid: Pid) => nameOf(room, pid, roster), setName: noop, createRoom: async () => '', joinRoom: async () => true },
    view: signal(phase === 'joined' ? viewFor(room, me, roster, now) : null),
    now: signal(now),
    canDeal: computed(() => !!o.admin),
    short: signal([]),
    voteMode: signal<VoteMode>(settings.vote),
    modules: signal(settings.modules),
    pushSettings: noop,
    deal: () => true,
    ...Object.fromEntries(['ready', 'reveal', 'done', 'vote', 'next', 'skip', 'pause', 'resume', 'minute', 'closeVote', 'recount', 'lot', 'exclude', 'undo', 'finish', 'toLobby', 'setName'].map((k) => [k, noop])),
  } as unknown as BunkerOnline;
  onlinePreview.value = () => h(OnlineScreen, { b });
  resetTo({ name: 'bunker/home' });
  navigate({ name: 'bunker/online' });
}
