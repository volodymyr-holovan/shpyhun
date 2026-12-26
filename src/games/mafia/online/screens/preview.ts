/**
 * Dev tools only: a still online Mafia room for scripts/layout-sweep.mjs, so every online screen can
 * be looked at without relays. Nothing in the app imports this file; the sweep loads it from the dev
 * server and calls `showMafiaOnline(state)`. The room is built with the real rules (logic.ts).
 */
import { h } from 'preact';
import { computed, signal } from '@preact/signals';
import type { MafiaOnline } from '../store';
import { EMPTY_ROOM, MAFIA_ONLINE_V, NOBODY, TIMES, asksFor, mafiaRules, nameAt, sliceFor, validSeats, viewFor, type MafiaOnlineSettings, type MafiaRoom, type NightSec } from '../logic';
import type { Member } from '../../../../core/net/store';
import type { GameCtx } from '../../../../core/net/types';
import { DEFAULT_RULES, type Winner } from '../../logic/engine';
import { isMafia, type RoleId } from '../../logic/roles';
import { onlinePreview } from '../../screens/OnlineLazy';
import { OnlineScreen } from './Online';
import { navigate, resetTo } from '../../../../core/ui/nav';

export interface MafiaPreviewState {
  net?: 'idle' | 'searching' | 'failed' | 'joined';
  asking?: boolean;
  /** What is wrong with the connection. */
  line?: 'lost' | 'host';
  phase?: 'lobby' | 'deal' | 'wait' | 'night' | 'result' | 'news' | 'verdict' | 'last' | 'day' | 'vote' | 'revote' | 'defence' | 'kamikaze' | 'end' | 'spectator';
  admin?: boolean;
  players?: number;
  /** This phone is a mafioso (the card shows the family). */
  mafia?: boolean;
  /** This phone holds this role (first seat with it), instead of a civilian. */
  role?: RoleId;
  dead?: boolean;
  /** The night form: picks made (collapsed), locked (T − 8 s), or the night paused. */
  form?: 'done' | 'locked' | 'paused';
  /** The night: a Cupid's acquaintance night (night 0) instead of Night 1. */
  cupid?: boolean;
  /** The end: who has won (else the admin has stopped the game). */
  won?: Winner;
  /** The phones that hold the game are gone. */
  locked?: boolean;
  /** The clock of the step, in seconds. */
  left?: number;
  /** This phone sits at this seat (overrides `role`/`mafia`). */
  seat?: number;
}

const NAMES = ['Олена', 'Тарас', 'Марія-Анастасія Довгоіменна', 'Іван', 'Петро', 'Оксана', 'Богдан', 'Ярина', 'Олександра-Анастасія', 'Святослав', 'Христина', 'Мирослава', 'Ростислав', 'Любомира', 'Всеволод', 'Ганна'];

let previewPicks = [-1, -1];

export function showMafiaOnline(o: MafiaPreviewState): void {
  previewPicks = [-1, -1];
  const n = o.players ?? 8;
  const pids = Array.from({ length: n + 1 }, (_, i) => (i + 1).toString(16).padStart(2, '0').repeat(32));
  const all = pids.slice(0, n);
  const phase = o.phase ?? 'lobby';
  let now = Date.now();
  let seq = 0;
  let x = 99;
  const random = () => (x = (Math.imul(x, 1103515245) + 12345) >>> 0);
  const members = phase === 'spectator' ? pids : all;
  const ctx = (pid: string): GameCtx => ({ admin: pid === all[0], now, members: phase === 'spectator' ? all : members, roster: pids, online: members, random });
  let r: MafiaRoom = EMPTY_ROOM;
  const act = (pid: string, kind: string, data: unknown = null) => (r = mafiaRules.apply(r, { pid, seq: ++seq, kind, data }, ctx(pid)));
  const st = (extra: Record<string, unknown> = {}) => ({ gid: r.gid, step: r.pub?.step, ...extra });
  const settings: MafiaOnlineSettings = {
    mafia: 0,
    roles: o.cupid ? ['doctor', 'commissar', 'cupid'] : ['doctor', 'commissar', 'don', 'courtesan', 'kamikaze', 'sergeant', 'journalist'],
    rules: { ...DEFAULT_RULES, daySeconds: phase === 'day' ? 300 : 0 },
    nightSec: 60 as NightSec,
    voice: 'off',
  };
  all.forEach((p, i) => act(p, 'mafia:name', { name: NAMES[i % NAMES.length]!, v: MAFIA_ONLINE_V }));
  act(all[0]!, 'mafia:settings', { round: 0, settings });
  // This phone: seat 0, or the first mafioso / civilian as asked.
  let me = all[0]!;
  if (phase !== 'lobby') {
    act(all[0]!, 'mafia:deal', { round: 0 });
    const roles = r.secret!.game.players.map((p) => p.role);
    const seat = o.role ? roles.indexOf(o.role) : o.mafia ? roles.findIndex((x) => isMafia(x)) : roles.findIndex((x) => x === 'civilian');
    me = o.seat !== undefined ? all[o.seat]! : o.admin ? all[0]! : all[Math.max(0, seat)]!;
    if (phase === 'spectator') me = pids[n]!;
    if (phase === 'wait') all.slice(0, 3).forEach((p) => act(p, 'mafia:seen', st()));
    if (phase === 'wait' && !all.slice(0, 3).includes(me)) act(me, 'mafia:seen', st());
    if (phase !== 'deal' && phase !== 'wait') {
      for (const p of all) act(p, 'mafia:seen', st());
      const victimSeat = r.secret!.game.players.findIndex((p, i) => p.role === 'civilian' && r.seats[i] !== pids.indexOf(me));
      if (o.dead) {
        const mySeat = r.seats.indexOf(pids.indexOf(me));
        act(all[0]!, 'mafia:remove', { gid: r.gid, seat: mySeat === 0 ? 1 : mySeat });
      }
      let picks = [-1, -1];
      if (phase === 'night' || phase === 'result') {
        // Day 1 with nobody nominated → «Сьогодні ніхто не залишає гру» → Night 1 (Cupid: night 0 comes first).
        if (r.pub!.phase === 'day') {
          act(all[0]!, 'mafia:next', st());
          act(all[0]!, 'mafia:next', st());
        }
        const g = r.secret!.game;
        const mySeat = r.seats.indexOf(pids.indexOf(me));
        const valid = (seat: number, k: number) => {
          const a = asksFor(g, seat)[k];
          return a ? (validSeats(g, a, seat).filter((x) => x !== seat)[k] ?? -1) : -1;
        };
        // The family's suggestions; everyone's picks for the result.
        all.forEach((p, seat) => {
          if (!g.players[seat]!.alive || (seat === mySeat && phase === 'night')) return;
          if (phase === 'result' || isMafia(g.players[seat]!.role)) act(p, 'mafia:form', { gid: r.gid, night: r.pub!.night, slot: 0, a: valid(seat, 0), b: valid(seat, 1) });
        });
        if (mySeat >= 0 && g.players[mySeat]!.alive) picks = [valid(mySeat, 0), valid(mySeat, 1)];
        if (o.form === 'paused') act(all[0]!, 'mafia:pause', st());
        if (o.form === 'locked') now = r.pub!.ends! - TIMES.lock + 2_000;
        if (phase === 'result') {
          now = r.pub!.ends! + 1;
          r = mafiaRules.tick!(r, { now, members, roster: pids, online: members, random });
          now += 500;
        }
      }
      previewPicks = picks;
      if (phase === 'news') {
        // A night with deaths, shown as the morning paper.
        act(all[0]!, 'mafia:remove', { gid: r.gid, seat: victimSeat });
        r = { ...r, pub: { ...r.pub!, phase: 'news', report: 'dawn', dead: [victimSeat], ends: now + 8000, dur: 8000 } };
      }
      if (phase === 'day') {
        act(all[1]!, 'mafia:nominate', st({ seat: 2 }));
        act(all[3]!, 'mafia:nominate', st({ seat: 4 }));
        act(me, 'mafia:nominate', st({ seat: 5 }));
      }
      if (['vote', 'revote', 'verdict', 'last', 'defence', 'kamikaze', 'end'].includes(phase)) {
        const tie = phase === 'revote' || phase === 'defence';
        const kamikaze = r.secret!.game.players.findIndex((p) => p.role === 'kamikaze');
        act(all[0]!, 'mafia:settings', { round: r.round, settings });
        const noms = tie ? [2, 3] : phase === 'vote' ? all.map((_, i) => i).filter((i) => i % 2 === 1) : [phase === 'kamikaze' ? kamikaze : victimSeat];
        noms.forEach((s, i) => act(all[(s + 1) % n]!, 'mafia:nominate', st({ seat: s, i })));
        act(all[0]!, 'mafia:next', st());
        if (phase === 'vote') {
          all.slice(0, 3).forEach((p) => act(p, 'mafia:ballot', st({ target: noms[0] })));
          act(me, 'mafia:ballot', st({ target: noms[1] }));
        } else {
          all.forEach((p, i) => act(p, 'mafia:ballot', st({ target: tie ? noms[i % 2] : i === 2 ? NOBODY : noms[0] })));
          now += 1;
          act(all[0]!, 'mafia:vote-close', st());
          if (phase === 'revote') {
            act(all[0]!, 'mafia:next', st());
            act(all[0]!, 'mafia:next', st());
          }
          if (phase === 'last' || phase === 'kamikaze') act(all[0]!, 'mafia:next', st());
          if (phase === 'end') act(all[0]!, 'mafia:end', { gid: r.gid });
          if (o.won && r.pub) r = { ...r, pub: { ...r.pub, winner: o.won, stopped: false } };
        }
      }
    }
  }
  if (o.left !== undefined && r.pub) r = { ...r, pub: { ...r.pub, ends: now + o.left * 1000 } };
  const room = r;
  const view = viewFor(room, me, members, pids, now);
  const mySeat = view.mySeat;
  const list: Member[] = members.map((pid, i) => ({
    pid,
    presence: i === 4 ? 'offline' : i === 3 ? 'unstable' : 'online',
    host: i === 0,
    admin: i === 0,
    acting: false,
    me: pid === me,
  }));
  const noop = () => {};
  const shownPicks = o.form === 'done' || o.form === 'locked' ? previewPicks : [-1, -1];
  const net = {
    phase: signal(o.net ?? 'joined'),
    error: signal(o.net === 'failed' ? 'not-found' : null),
    code: signal(o.net === 'idle' ? null : 'A7K3M'),
    me: signal(me),
    room: signal({ members: pids, asks: [], game: room } as unknown),
    members: signal(list),
    amHost: signal(!!o.admin),
    amAdmin: signal(!!o.admin),
    status: signal({ open: 3, total: 3, lost: o.line === 'lost', host: o.line === 'host' ? ('waiting' as const) : ('ok' as const), clockIssue: false }),
    notices: signal([]),
    profileName: signal('Олена'),
    asking: signal(!!o.asking),
    returning: signal(false),
    canTransfer: signal(!!o.admin),
    slice: signal(null),
    resumable: signal(null),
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
  const m = {
    net,
    shell: { net, game: 'mafia', invite: () => '', nameOf: (pid: string) => nameAt(room, pids.indexOf(pid)), setName: noop, createRoom: async () => '', joinRoom: async () => true },
    view: signal(o.net && o.net !== 'joined' ? null : view),
    slice: signal(mySeat >= 0 ? sliceFor(room, mySeat) : null),
    mine: signal(sliceFor(room, mySeat)?.mine?.[0] ?? null),
    now: signal(now),
    canDeal: computed(() => !!o.admin && n >= 5),
    lock: signal({ locked: !!o.locked, holders: o.locked ? ['Олена', 'Тарас'] : [], holderPids: [] }),
    voice: signal('off'),
    localMute: signal(false),
    setLocalMute: noop,
    voiced: () => true,
    markVoiced: noop,
    reseat: noop,
    abandon: noop,
    nightSec: signal(60),
    picks: signal(shownPicks),
    pick: () => true,
    createRoom: async () => '',
    joinRoom: async () => true,
    setName: noop,
    pushSettings: noop,
    deal: () => true,
    seen: noop,
    next: noop,
    pause: noop,
    resume: noop,
    minute: noop,
    nominate: noop,
    withdraw: noop,
    ballot: noop,
    closeVote: noop,
    kamikaze: noop,
    remove: noop,
    endGame: noop,
    again: noop,
  } as unknown as MafiaOnline;
  onlinePreview.value = () => h(OnlineScreen, { m });
  resetTo({ name: 'mafia/home' });
  navigate({ name: 'mafia/online' });
}
