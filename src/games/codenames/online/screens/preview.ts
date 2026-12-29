/**
 * Dev tools only: a still online room for scripts/layout-sweep.mjs (states in scripts/sweep/codenames-states.mjs),
 * built with the real rules and `viewFor`. Nothing in the app imports this file.
 */
import { h } from 'preact';
import { computed, signal } from '@preact/signals';
import { STILL_NOW, stillNet, stillPid, stillShell } from '../../../../core/net/still';
import type { GameCtx, Pid } from '../../../../core/net/types';
import { navigate, resetTo } from '../../../../core/ui/nav';
import { onlinePreview } from '../../screens/OnlineLazy';
import type { Card } from '../../logic/game';
import { codenamesRules, EMPTY_ROOM, enough, nameOf, viewFor, type CodenamesRoom } from '../logic';
import type { CodenamesOnline } from '../store';
import { OnlineScreen } from './Online';

export interface PreviewState {
  admin?: boolean;
  players?: number;
  time?: number;
  /** Whose phone it is: a captain or one of the team, of the blue or the red ones (blue begins). */
  as?: 'captain' | 'team';
  side?: 0 | 1;
  at?: 'lobby' | 'key' | 'board' | 'end';
  /** Turns that are over. */
  past?: number;
  /** Words opened in this one. */
  opened?: number;
  /** How many of the others point at a word. */
  pointing?: number;
  point?: number;
  black?: boolean;
  cards: Card[];
  line?: 'lost' | 'host';
}

const NAMES = ['Олена', 'Тарас', 'Марія-Анастасія Довга', '', 'Петро', 'Оксана', 'Богдан', 'Ярина', 'Бабуся Ганна', 'Іван', 'Соломія', 'Юрко', 'Софія', 'Дмитро', 'Катя', 'Лев'];
const CLUES = ['звір', 'кухня', 'подорож', 'інструмент', 'мандрівка довкола світу', 'зима'];

export function showCodenamesOnline(o: PreviewState): void {
  const n = o.players ?? 6;
  const at = o.at ?? 'lobby';
  const roster = Array.from({ length: n }, (_, i) => stillPid(i));
  let room: CodenamesRoom = EMPTY_ROOM;
  const act = (pid: Pid, kind: string, data: Record<string, unknown> = {}) => {
    const c: GameCtx = { admin: true, now: STILL_NOW, members: roster, roster, online: roster };
    room = codenamesRules.apply(room, { pid, seq: 1, kind: `codenames:${kind}`, data: { step: room.step, ...data } }, c);
  };
  roster.forEach((p, i) => act(p, 'name', { name: NAMES[i % NAMES.length]! }));
  act(roster[0]!, 'settings', { settings: { time: o.time ?? 0 } });
  const one = (side: 0 | 1, captain: boolean) => roster[captain ? room.caps[side] : room.squads[side].find((p) => p !== room.caps[side])!]!;
  if (at !== 'lobby') {
    act(roster[0]!, 'deal', { game: { id: 'r1', first: 0, cards: o.cards } });
    let k = 0;
    const g = () => room.game!;
    const find = (owner: number) => g().cards.findIndex((c) => c.owner === owner && !c.open);
    const give = () => act(one(g().turn, true), 'clue', { count: 2, text: CLUES[k++ % CLUES.length]! });
    const opens = (owner: number) => act(one(g().turn, false), 'open', { i: find(owner) });
    for (let i = 0; i < (at === 'end' ? 40 : (o.past ?? 0)) && g().phase !== 'end'; i++) {
      give();
      opens(g().turn);
      if (at === 'end' && o.black && i > 3) opens(3);
      else if (g().phase === 'board') i % 3 === 1 ? act(one(g().turn, false), 'stop') : opens(2);
      if (g().phase === 'board') act(one(g().turn, false), 'stop');
    }
    if (at === 'board') {
      give();
      for (let i = 0; i < (o.opened ?? 0); i++) opens(g().turn);
      room.squads[g().turn].filter((p) => p !== room.caps[g().turn]).slice(1, 1 + (o.pointing ?? 0)).forEach((p, i) => act(roster[p]!, 'point', { i: g().cards.findIndex((c, x) => !c.open && x >= 2 + (i >> 1)) }));
    }
  }
  const side = o.side ?? 0;
  const me = one(side, o.as === 'captain');
  const admin = o.admin ? me : roster.find((p) => p !== me)!;
  const net = stillNet({ game: room, roster, me, admin, line: o.line, presence: at === 'lobby' ? { 3: 'unstable' } : {} });
  const noop = () => {};
  const a = {
    net,
    shell: stillShell(net, 'codenames', (pid) => nameOf(room, pid, roster)),
    view: signal(viewFor(room, me, roster, roster)),
    point: signal(o.point ?? -1),
    canDeal: computed(() => !!o.admin && enough(room.squads)),
    msLeft: () => 47_000,
    ...Object.fromEntries(['pushSettings', 'deal', 'move', 'lead', 'mix', 'give', 'pointAt', 'open', 'stop', 'skip', 'toLobby'].map((x) => [x, noop])),
  } as unknown as CodenamesOnline;
  // A preview that shows something else than it was asked for is worse than none.
  if (at !== 'lobby' && room.game!.phase !== at) throw new Error(`the preview is at ${room.game!.phase}, not ${at}`);
  onlinePreview.value = () => h(OnlineScreen, { a });
  resetTo({ name: 'codenames/home' });
  navigate({ name: 'codenames/online' });
}
