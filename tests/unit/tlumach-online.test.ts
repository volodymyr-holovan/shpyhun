/** Alias online (docs/concepts/15-online-all.md §4): the rules of the room, its size, the simulator, whole stores. */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { encodeMsg, MAX_BODY_BYTES } from '../../src/core/net/protocol';
import { Sim } from '../../src/core/net/sim';
import type { GameCtx, Pid, RoomState, View } from '../../src/core/net/types';
import { NAME_MAX } from '../../src/core/state/roster';
import { answer, createGame, start, teamNow, timeUp, type Config, type Game, type Turn } from '../../src/games/tlumach/logic/engine';
import { TEAM_NAME_MAX } from '../../src/games/tlumach/logic/names';
import { aliasRules, EMPTY_ROOM, parseAliasRoom, roomKind, speaker, TURN_MAX, viewFor, type AliasRoom, type AliasView } from '../../src/games/tlumach/online/logic';
import { build, crew, type AliasOnline } from '../../src/games/tlumach/online/store';
import { fakeRelay, until as wait } from './fake-relay';

const P = (i: number): Pid => (i + 1).toString(16).padStart(2, '0').repeat(32);
const CFG: Config = { sec: 60, target: 30, penalty: true, lastWord: 'all', levels: ['easy'] };
const TEAMS = ['Їжаки', 'Комети', 'Вареники', 'Пінгвіни', 'Метелики', 'Восьминоги'];
const SETUP = { levels: ['easy', 'normal'], sec: 60, target: 'auto', penalty: true, lastWord: 'all', hat: false, hatSize: 'auto' };

/** A room on one host: every action goes through JSON, as it does on the wire. */
class Room {
  r: AliasRoom = EMPTY_ROOM;
  roster: Pid[];
  members: Pid[];
  admin = P(0);
  now = 1_000_000;
  constructor(n: number, teams = 2) {
    this.roster = Array.from({ length: n }, (_, i) => P(i));
    this.members = this.roster.slice();
    this.act(0, 'settings', { settings: SETUP });
    this.act(0, 'teams', { teams: TEAMS.slice(0, teams) });
  }
  ctx(pid = ''): GameCtx {
    return { admin: pid === this.admin, now: this.now, members: this.members, roster: this.roster, online: this.members };
  }
  act(i: number, kind: string, data: Record<string, unknown> = {}): boolean {
    const before = this.r;
    const pid = this.roster[i]!;
    this.r = aliasRules.apply(before, { pid, seq: 1, kind: `tlumach:${kind}`, data: JSON.parse(JSON.stringify({ step: before.step, from: before.from, ...data })) }, this.ctx(pid));
    this.whole();
    return this.r !== before;
  }
  /** What is in the room survives the wire. */
  whole(): void {
    expect(parseAliasRoom(JSON.parse(JSON.stringify(this.r)))).toEqual(this.r);
  }
  kick(i: number): void {
    this.members = this.members.filter((p) => p !== this.roster[i]);
    this.r = aliasRules.tick!(this.r, this.ctx());
    this.whole();
  }
  come(): number {
    this.roster.push(P(this.roster.length));
    this.members.push(this.roster[this.roster.length - 1]!);
    this.r = aliasRules.tick!(this.r, this.ctx());
    this.whole();
    return this.roster.length - 1;
  }
  get g(): Game {
    return this.r.game!;
  }
  get by(): number {
    return speaker(this.r.game);
  }
  deal(cfg: Partial<Config> = {}, hat: string[] | null = null): this {
    const squads = this.r.squads.map((s) => s.map(String));
    expect(this.act(0, 'deal', { game: createGame(this.r.teams, { ...CFG, ...cfg }, 0, squads, new Map(), hat) })).toBe(true);
    return this;
  }
  /** The explainer's phone tells the turn as it stands there. */
  tell(g: Game, by = this.by, from = this.g.phase === 'ready' ? this.r.step : this.r.from): boolean {
    return this.act(by, 'turn', { from, phase: g.phase, turn: g.turn, ends: g.turn!.hidden || g.phase === 'review' ? 0 : this.now + g.turn!.left });
  }
  /** A whole turn with `ok` words guessed, told at once. */
  turn(ok = 3, to = -1): this {
    let k = 0;
    const w = () => `слово ${this.g.round}-${this.g.pos}-${k++}`;
    let g = start(this.g, w);
    for (let i = 0; i < ok; i++) g = answer(g, 'ok', 50_000 - i, w);
    g = timeUp(g, 9000);
    expect(this.tell(g)).toBe(true);
    if (g.phase === 'last') expect(this.tell({ ...g, phase: 'review', turn: { ...g.turn!, cur: '', left: 0, last: { w: g.turn!.last!.w, to } } })).toBe(true);
    return this;
  }
  view(i: number): AliasView {
    return viewFor(this.r, this.roster[i]!, this.members, this.roster);
  }
}
const sizes = (r: AliasRoom) => r.squads.map((s) => s.length);

describe('the teams of the lobby', () => {
  it('seat everybody in the smallest one, and leave people where they went', () => {
    const t = new Room(4);
    expect(sizes(t.r)).toEqual([2, 2]);
    // Oneself, or anybody for the admin; nobody else.
    expect(t.act(1, 'move', { who: 1, team: 0 })).toBe(true);
    expect(sizes(t.r)).toEqual([3, 1]);
    expect(t.act(2, 'move', { who: 3, team: 0 })).toBe(false);
    expect(t.act(0, 'move', { who: 3, team: 0 })).toBe(true);
    // An empty team stays empty until somebody goes there: a swap is made of two moves.
    expect(sizes(t.r)).toEqual([4, 0]);
    expect(t.view(0).short).toBe(true);
    const guest = t.come();
    expect(t.r.squads[1]).toEqual([guest]);
    t.kick(2);
    expect(t.r.squads.flat().sort()).toEqual([0, 1, 3, 4]);
  });

  it('follow their number: a new one takes people from the largest, those of a removed one are seated', () => {
    const t = new Room(7);
    expect(t.act(1, 'teams', { teams: TEAMS.slice(0, 3) })).toBe(false);
    expect(t.act(0, 'teams', { teams: TEAMS.slice(0, 3) })).toBe(true);
    expect(sizes(t.r).every((n) => n >= 2)).toBe(true);
    expect(t.act(0, 'teams', { teams: TEAMS.slice(0, 2) })).toBe(true);
    expect(t.r.squads.flat()).toHaveLength(7);
    // Another name moves nobody.
    const before = t.r.squads;
    t.act(0, 'teams', { teams: ['Сови', 'Комети'] });
    expect(t.r.squads).toEqual(before);
    for (const bad of [null, [], ['Одна'], ['А', 'А'], ['А', ' '], [...TEAMS, 'Ще']]) expect(t.act(0, 'teams', { teams: bad })).toBe(false);
  });

  it('are dealt anew by the admin only, and nobody is lost to a list that is out of date', () => {
    const t = new Room(5);
    expect(t.act(1, 'mix', { squads: [[4, 3, 2], [1, 0]] })).toBe(false);
    expect(t.act(0, 'mix', { squads: [[4, 3], [1, 0]] })).toBe(true);
    // The third came while the list was on its way.
    expect(t.r.squads.flat().sort()).toEqual([0, 1, 2, 3, 4]);
    for (const bad of [[[0, 0], [1]], [[0], [1], [2]], [[-1], [2]], 'x', [['0'], [1]]]) expect(t.act(0, 'mix', { squads: bad })).toBe(false);
  });
});

describe('a game', () => {
  it('goes turn by turn to its winner and back to the lobby with the same teams', () => {
    const t = new Room(4).deal({ target: 20 });
    const { squads } = { squads: t.g.squads!.map((s) => s.map((m) => Number(m.name))) };
    const order: number[] = [];
    while (t.g.phase !== 'end') {
      order.push(t.by);
      t.turn(t.g.pos === 0 ? 7 : 4);
      expect(t.g.phase).toBe('review');
      expect(t.act(t.by, 'next')).toBe(true);
    }
    // Teams take turns, and so do people in a team.
    expect(new Set(order.slice(0, 4))).toEqual(new Set([0, 1, 2, 3]));
    expect(t.g.scores).toEqual([21, 12]);
    expect(t.act(1, 'lobby')).toBe(false);
    expect(t.act(0, 'lobby')).toBe(true);
    expect(t.r.game).toBeNull();
    expect(t.r.squads).toEqual(squads);
  });

  it('takes the turn from the explainer alone, for the turn that is on, and never backwards', () => {
    const t = new Room(4).deal();
    const by = t.by;
    const step = t.r.step;
    const g = answer(start(t.g, () => 'маяк'), 'ok', 50_000, () => 'кавун');
    expect(t.tell(g, (by + 1) % 4)).toBe(false);
    expect(t.tell(g, by, step + 1)).toBe(false);
    expect(t.tell(g, by, step)).toBe(true);
    expect([t.r.from, t.r.ends]).toEqual([step, t.now + 50_000]);
    // An older message that comes later, a finished turn that comes back to life.
    expect(t.tell(start({ ...g, phase: 'ready' }, () => 'маяк'), by)).toBe(false);
    const over = { ...timeUp(g, 9000) };
    expect(t.tell(over, by)).toBe(true);
    expect(t.tell(g, by)).toBe(false);
    // The room's clock cannot be told more than the turn can have.
    const u = new Room(4).deal();
    const s = start(u.g, () => 'маяк');
    u.act(u.by, 'turn', { from: u.r.step, phase: 'turn', turn: s.turn, ends: u.now + 9e9 });
    expect(u.r.ends).toBe(u.now + 60_000);
  });

  it('the list is corrected by the explainer and the admin, said outright', () => {
    const t = new Room(4).deal().turn(3);
    const by = t.by;
    const other = [1, 2, 3].find((i) => i !== by)!;
    expect(t.act(other, 'mark', { i: 0, m: 'skip' })).toBe(false);
    expect(t.act(by, 'mark', { i: 0, m: 'skip' })).toBe(true);
    // The same once more changes nothing: a resent message does not turn the word over.
    expect(t.act(by, 'mark', { i: 0, m: 'skip' })).toBe(false);
    expect(t.act(0, 'mark', { i: 0, m: 'none' })).toBe(true);
    expect(t.act(0, 'mark', { i: 9, m: 'ok' })).toBe(false);
    expect(t.act(0, 'mark', { i: 1, m: 'best' })).toBe(false);
    expect(t.act(0, 'last', { to: 1 })).toBe(true);
    expect(t.act(0, 'last', { to: 7 })).toBe(false);
    expect(t.act(other, 'next')).toBe(other === 0);
    if (t.g.phase === 'review') t.act(0, 'next');
    // The next team is on; what was meant for the last turn does nothing.
    expect(t.g.phase).toBe('ready');
    expect(t.act(0, 'mark', { i: 1, m: 'none' })).toBe(false);
    expect(t.g.scores).toEqual([2, 1]);
    // The admin opens the list once more.
    expect(t.act(0, 'list')).toBe(true);
    expect([t.g.phase, t.by]).toEqual(['review', by]);
    expect(t.act(by, 'mark', { i: 0, m: 'ok' })).toBe(true);
    t.act(by, 'next');
    expect(t.g.scores).toEqual([3, 1]);
  });

  it('somebody else of the team may explain, until the turn has begun', () => {
    const t = new Room(6).deal();
    const crewNow = () => t.g.squads![teamNow(t.g)]!.map((m) => Number(m.name));
    const by = t.by;
    const mate = crewNow().find((i) => i !== by && i !== 0)!;
    const foe = [1, 2, 3, 4, 5].find((i) => !crewNow().includes(i))!;
    expect(t.act(foe, 'who', { who: crewNow().indexOf(mate) })).toBe(false);
    const step = t.r.step;
    expect(t.act(mate, 'who', { who: crewNow().indexOf(mate) })).toBe(true);
    expect(t.by).toBe(mate);
    // The one who was to explain has pressed the button in the same moment: too late.
    expect(t.tell(start(t.g, () => 'маяк'), by, step)).toBe(false);
    expect(t.tell(start(t.g, () => 'маяк'), mate)).toBe(true);
    expect(t.act(0, 'who', { who: crewNow().indexOf(by) })).toBe(false);
  });

  it('a deal is a fresh game of the people of the room', () => {
    const t = new Room(4);
    const squads = t.r.squads.map((s) => s.map(String));
    const fresh = () => createGame(t.r.teams, CFG, 0, squads);
    expect(t.act(1, 'deal', { game: fresh() })).toBe(false);
    for (const bad of [null, { ...fresh(), scores: [5, 0] }, { ...fresh(), round: 2 }, { ...fresh(), squads: null }, { ...fresh(), squads: [[{ name: 'Оля', turns: 0 }, { name: '1', turns: 0 }], [{ name: '2', turns: 0 }, { name: '3', turns: 0 }]] }, start(fresh(), () => 'маяк')])
      expect(t.act(0, 'deal', { game: bad })).toBe(false);
    expect(t.act(0, 'deal', { game: fresh(), step: 99 })).toBe(false);
    expect(t.act(0, 'deal', { game: fresh() })).toBe(true);
    // Not over a running game.
    expect(t.act(0, 'deal', { game: fresh() })).toBe(false);
    t.act(0, 'finish');
    expect(t.g.phase).toBe('end');
    // Somebody came before the next one: they are in it.
    const guest = t.come();
    expect(t.act(0, 'deal', { game: { ...fresh(), squads: t.g.squads } })).toBe(true);
    expect(t.g.squads!.flat().map((m) => m.name)).toContain(String(guest));
  });
});

describe('people come and go', () => {
  it('a guest listens to the turn and is seated before the next one', () => {
    const t = new Room(4).deal();
    t.tell(start(t.g, () => 'маяк'));
    const guest = t.come();
    expect(t.view(guest).myTeam).toBe(-1);
    t.turn();
    expect(t.view(guest).myTeam).toBe(-1);
    t.act(0, 'next');
    expect(t.view(guest).myTeam).toBeGreaterThanOrEqual(0);
  });

  it('the explainer is removed: the turn ends with what was guessed', () => {
    const t = new Room(6).deal({}, null);
    if (t.by === 0) t.act(0, 'who', { who: (t.g.who + 1) % 3 });
    const by = t.by;
    let k = 0;
    const g = answer(answer(start(t.g, () => `с${k++}`), 'ok', 50_000, () => `с${k++}`), 'ok', 49_000, () => 'на екрані');
    t.tell(g);
    t.kick(by);
    expect(t.g.phase).toBe('review');
    expect(t.r.ends).toBe(0);
    expect(JSON.stringify(t.r)).not.toContain('на екрані');
    t.act(0, 'next');
    expect(t.g.scores).toEqual([2, 0]);
    expect(t.g.squads!.flat().map((m) => m.name)).not.toContain(String(by));
  });

  it('whoever is chosen to explain stays chosen when others come and go', () => {
    const t = new Room(8).deal();
    t.act(0, 'who', { who: 2 });
    const by = t.by;
    const step = t.r.step;
    const mate = t.g.squads![0]!.map((m) => Number(m.name)).find((i) => i !== by && i !== 0)!;
    t.kick(mate);
    t.come();
    expect([t.by, t.r.step]).toEqual([by, step]);
  });

  it('too few for two teams: nothing starts, the admin takes the room back', () => {
    const t = new Room(4).deal();
    const gone = [1, 2, 3].find((i) => i !== t.by)!;
    t.kick(gone);
    expect(t.view(0).short).toBe(true);
    expect(t.act(0, 'lobby')).toBe(true);
    expect(t.r.squads.flat().sort()).toEqual([0, 1, 2, 3].filter((i) => i !== gone));
  });

  it('the admin ends the turn of a phone that is gone', () => {
    const t = new Room(4).deal();
    const g = answer(start(t.g, () => 'маяк'), 'ok', 50_000, () => 'кавун');
    t.tell(g);
    const other = [1, 2, 3].find((i) => i !== t.by)!;
    expect(t.act(other, 'cut')).toBe(false);
    expect(t.act(0, 'cut')).toBe(true);
    // What the phone tells when it is back comes too late.
    expect(t.tell(answer(g, 'ok', 40_000, () => 'їжак'))).toBe(false);
    expect(t.g.turn!.words).toEqual([{ w: 'маяк', m: 'ok' }]);
  });
});

describe('what a phone shows', () => {
  it('the word on screen is only on the phone that explains', () => {
    const t = new Room(4).deal();
    const g = answer(start(t.g, () => 'маяк'), 'skip', 50_000, () => 'таємне');
    t.tell(g);
    const all = () => [0, 1, 2, 3].map((i) => JSON.stringify(t.view(i))).join('');
    expect(all()).toContain('маяк');
    expect(all()).not.toContain('таємне');
    const last = timeUp(g, 9000);
    t.tell(last);
    expect(t.g.phase).toBe('last');
    expect(all()).not.toContain('таємне');
    t.tell({ ...last, phase: 'review', turn: { ...last.turn!, cur: '', left: 0, last: { w: 'таємне', to: 1 } } });
    expect(all()).toContain('таємне');
    // On the race before the next turn there is no word at all.
    t.act(0, 'next');
    expect(all()).not.toContain('таємне');
  });

  it('nobody reads what is in the hat', () => {
    const hat = Array.from({ length: 30 }, (_, i) => `слово${i}!`);
    const t = new Room(4).deal({ lastWord: 'off' }, hat);
    const read = () => new Set([0, 1, 2, 3].map((i) => JSON.stringify(t.view(i))).join('').match(/слово\d+!/g) ?? []);
    expect(read().size).toBe(0);
    let g = start(t.g, (from) => from![0]!);
    g = answer(g, 'ok', 50_000, (from) => from![0]!);
    g = answer(g, 'skip', 49_000, (from) => from![0]!);
    t.tell(g);
    expect([...read()]).toEqual(['слово0!']);
    expect(t.view(1).table!.hat!.left).toHaveLength(t.g.hat!.left.length);
    t.tell(timeUp(g, 9000));
    expect([...read()]).toEqual(['слово0!']);
    t.act(0, 'next');
    expect(read().size).toBe(0);
  });
});

describe('on the wire', () => {
  const state = (t: Room): RoomState<AliasRoom> => ({
    roomId: 'f'.repeat(32),
    creator: P(0),
    epoch: 99,
    rev: 99_999,
    host: P(0),
    members: t.roster,
    kicked: [],
    open: true,
    asks: [],
    kg: 3,
    admin: Array.from({ length: 5 }, (_, n) => ({ n, to: P(n), sig: 'f'.repeat(128) })),
    acks: Object.fromEntries(t.roster.map((p) => [p, 9999])),
    lostHost: P(1),
    game: t.r,
  });
  const size = (t: Room): number => {
    const view: View = { succ: t.roster.slice(1), ages: Object.fromEntries(t.roster.map((p) => [p, 99_999])), stable: 99_999 };
    return encodeMsg({ t: 'snap', from: P(0), ep: 99, rev: 99_999, hostNow: 1_800_000_000_000, state: state(t), view })?.length ?? Infinity;
  };
  /** The longest words of the lists, all different. */
  const long = ['easy', 'normal', 'hard']
    .flatMap((l) => readFileSync(`src/games/tlumach/content/uk/words-${l}.txt`, 'utf8').split(/\r?\n/))
    .filter((w) => w && !w.startsWith('#'))
    .sort((a, b) => b.length - a.length);
  const crowded = (): Room => {
    const t = new Room(16, 6);
    t.roster.forEach((_, i) => t.act(i, 'name', { name: `${String.fromCharCode(1040 + i)}${'Ж'.repeat(NAME_MAX)}` }));
    t.act(0, 'teams', { teams: TEAMS.map((_, i) => `${String.fromCharCode(1040 + i)}${'Щ'.repeat(TEAM_NAME_MAX - 1)}`) });
    return t;
  };

  it('the longest turn fits one message, with the list before it', () => {
    const t = crowded().deal();
    const tell = (words: string[]) => {
      const turn: Turn = { words: words.map((w) => ({ w, m: 'none', o: 'skip' })), cur: '', left: 0, hidden: false, last: { w: long[200]!, to: 3, o: 4 } };
      expect(t.act(t.by, 'turn', { from: t.r.step, phase: 'review', turn, ends: 0 })).toBe(true);
    };
    const room = MAX_BODY_BYTES - 1800;
    tell(long.slice(0, TURN_MAX));
    expect(size(t)).toBeLessThan(room);
    // So long a list is not kept for later.
    t.act(0, 'next');
    expect(t.g.back).toBeNull();
    tell(long.slice(0, 50));
    t.act(0, 'next');
    expect(t.g.back).not.toBeNull();
    expect(size(t)).toBeLessThan(room);
    expect(size(t)).toBeGreaterThan(8000);
  });

  it('a hat of the longest words fits too', () => {
    const t = crowded().deal({ lastWord: 'off' }, long.slice(0, 60));
    let g = start(t.g, (from) => from![0]!);
    for (let i = 0; i < 55; i++) g = answer(g, i % 2 ? 'ok' : 'skip', 50_000 - i, (from) => from![0]!);
    t.tell(timeUp(g, 9000));
    expect(size(t)).toBeLessThan(MAX_BODY_BYTES - 1800);
    t.act(0, 'next');
    expect(size(t)).toBeLessThan(MAX_BODY_BYTES - 1800);
  });

  it('refuses damaged and foreign rooms', () => {
    const t = new Room(4).deal().turn();
    const ok = JSON.parse(JSON.stringify(t.r));
    for (const bad of [null, [], {}, { ...ok, g: 'artist-1' }, { ...ok, v: 2 }, { ...ok, game: { ...ok.game, squads: null } }, { ...ok, game: { ...ok.game, scores: ['x'] } }]) expect(parseAliasRoom(bad)).toBeNull();
    expect(roomKind(ok)).toBe('ours');
    expect(roomKind({ g: 'tlumach-9' })).toBe('other-version');
    expect(roomKind({ g: 'mafia' })).toBe('other-game');
  });

  it('any noise leaves the room whole', () => {
    let s = 7;
    const rnd = () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8;
    const pick = <T,>(xs: readonly T[]): T => xs[rnd() % xs.length]!;
    const kinds = ['name', 'settings', 'teams', 'mix', 'move', 'deal', 'turn', 'mark', 'last', 'next', 'who', 'cut', 'list', 'finish', 'lobby'];
    for (let round = 0; round < 60; round++) {
      const t = new Room(4 + (rnd() % 5));
      for (let i = 0; i < 150; i++) {
        const who = rnd() % t.roster.length;
        if (rnd() % 50 === 0 && t.members.length > 3 && who > 0) t.kick(who);
        if (rnd() % 50 === 0 && t.roster.length < 16) t.come();
        if (!t.members.includes(t.roster[who]!)) continue;
        const words = [{ w: 'а', m: 'ok' }, { w: 'б', m: 'skip' }].slice(0, rnd() % 3);
        const turn = pick([null, {}, { words, cur: 'в', left: rnd() % 70_000, hidden: rnd() % 2 === 0, last: null }, { words, cur: '', left: 0, hidden: false, last: { w: 'г', to: pick([-1, 0, 1, 7]) } }]);
        t.act(rnd() % 3 ? who : 0, pick(kinds), {
          name: pick(['', 'Оля', 7]),
          settings: pick([null, {}, { hat: true }]),
          teams: pick([null, TEAMS.slice(0, 3), TEAMS.slice(0, 2)]),
          squads: pick([null, [[0, 1], [2, 3]], [[9], [1]]]),
          who: pick([-1, 0, 1, 2, 'x']),
          team: pick([-1, 0, 1, 5]),
          game: pick([null, createGame(TEAMS.slice(0, 2), CFG, 0, [['0', '1'], ['2', '3']]), t.r.game]),
          phase: pick(['ready', 'turn', 'last', 'review', 'end', 3]),
          turn,
          ends: pick([0, 5, -1, 'x']),
          i: pick([-1, 0, 1]),
          m: pick(['ok', 'none', 'x']),
          to: pick([-1, 0, 1, 9]),
          ...(rnd() % 3 ? {} : { step: pick([-1, 0, 5]) }),
          ...(t.r.game?.phase === 'ready' && rnd() % 2 ? { from: t.r.step } : {}),
        });
        for (const k of t.members) t.view(t.roster.indexOf(k));
      }
    }
  });
});

describe('on the simulator', () => {
  it('a turn goes on over a bad network when the host is lost in the middle of it', () => {
    const sim = new Sim<AliasRoom>(aliasRules, { seed: 5, loss: 0.15, dup: 0.1 });
    const pids = [0, 1, 2, 3, 4].map(P);
    const until = (cond: () => boolean, what: string, ms = 120_000) => {
      for (let i = 0; i < ms; i += 250) {
        if (cond()) return;
        sim.run(250);
      }
      throw new Error(`timed out: ${what}`);
    };
    sim.create(P(0), EMPTY_ROOM);
    pids.slice(1).forEach((p) => sim.join(p));
    until(() => pids.every((p) => sim.node(p).joined && sim.node(p).room!.members.length === 5), 'join');
    const admin = P(1);
    sim.do(P(0), (node, now) => node.transferAdmin(admin, now));
    until(() => pids.every((p) => sim.node(p).room!.admin.length === 2), 'the rights');
    let live = pids;
    const room = (p = live[1]!) => sim.node(p).room!.game;
    const act = (p: Pid, kind: string, data: Record<string, unknown> = {}) => sim.act(p, `tlumach:${kind}`, { step: room(p).step, from: room(p).from, ...data });
    act(admin, 'teams', { teams: TEAMS.slice(0, 2) });
    until(() => live.every((p) => room(p).squads.flat().length === 5), 'the teams');
    const roster = () => sim.node(live[1]!).room!.members;
    // Somebody who stays explains first.
    const squads = room().squads.map((s) => s.slice().sort((a, b) => Number(roster()[a] === P(0)) - Number(roster()[b] === P(0))).map(String));
    act(admin, 'deal', { game: createGame(room().teams, CFG, 0, squads) });
    until(() => live.every((p) => room(p).game?.phase === 'ready'), 'the deal');
    const by = roster()[speaker(room().game)]!;
    const from = room(by).step;
    let k = 0;
    let g = start(room(by).game!, () => `слово${k++}`);
    const tell = () => act(by, 'turn', { from, phase: g.phase, turn: g.turn, ends: 0 });
    const say = (n: number) => {
      for (let i = 0; i < n; i++) g = answer(g, 'ok', g.turn!.left - 500, () => `слово${k++}`);
      tell();
    };
    tell();
    say(2);
    until(() => live.every((p) => room(p).game!.turn?.words.length === 2), 'the first words');
    sim.setOnline(P(0), false);
    live = pids.slice(1);
    say(3);
    until(() => live.every((p) => sim.node(p).room!.host !== P(0)), 'takeover', 400_000);
    until(() => live.every((p) => room(p).game!.turn?.words.length === 5), 'the words said meanwhile');
    g = timeUp(g, 9000);
    tell();
    until(() => live.every((p) => room(p).game!.phase === 'last'), 'the end of the time');
    g = { ...g, phase: 'review', turn: { ...g.turn!, cur: '', left: 0, last: { w: g.turn!.last!.w, to: 1 } } };
    tell();
    until(() => live.every((p) => room(p).game!.phase === 'review'), 'the list');
    act(by, 'next');
    until(() => live.every((p) => room(p).game!.phase === 'ready'), 'the next team');
    expect(room().game!.scores).toEqual([5, 1]);
  });
});

/* ─────────────────────────── Whole stores over a relay ─────────────────────────── */

describe('the explainer’s phone', () => {
  const cleanup: (() => unknown)[] = [];
  beforeAll(() => {
    (globalThis as { document?: unknown }).document ??= { visibilityState: 'visible' };
  });
  afterEach(async () => {
    for (const f of cleanup.splice(0).reverse()) await f();
  });
  async function four(): Promise<AliasOnline[]> {
    const r = await fakeRelay();
    cleanup.push(() => r.close());
    const all: AliasOnline[] = [];
    for (let i = 0; i < 4; i++) {
      const a = await build({ memory: true, session: { relays: [r.url], iterations: 1000, tickMs: 40 }, search: { noRelay: 1000, giveUp: 8000 } });
      cleanup.push(() => a.net.leave());
      all.push(a);
    }
    await all[0]!.shell.createRoom();
    const code = all[0]!.net.code.value!;
    for (const a of all.slice(1)) await a.shell.joinRoom(code);
    await wait(() => all.every((a) => a.net.members.value.length === 4 && a.view.value?.squads.flat().length === 4 && a.view.value.settings), 15_000, 'join');
    return all;
  }
  const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
  const words = (a: AliasOnline) => a.view.value!.table?.turn?.words.length ?? 0;
  const phases = (all: AliasOnline[]) => all.map((a) => a.view.value!.phase).join();

  it('runs the turn by itself, tells the table, and hands over', { timeout: 60_000 }, async () => {
    const all = await four();
    const admin = all[0]!;
    await wait(() => admin.canDeal.value, 5000, 'the teams');
    admin.deal();
    await wait(() => phases(all) === 'ready,ready,ready,ready', 8000, 'the deal');
    const by = all.find((a) => a.view.value!.mine)!;
    const others = all.filter((a) => a !== by);
    expect(others.every((a) => !a.start())).toBe(true);
    expect(by.start()).toBe(true);
    expect(by.view.value!.table!.turn!.cur).not.toBe('');
    await sleep(300);
    for (let i = 0; i < 3; i++) {
      await sleep(300);
      expect(by.table.give('ok')).toBe('done');
    }
    expect(words(by)).toBe(3);
    await wait(() => others.every((a) => words(a) === 3), 8000, 'the words');
    expect(others.every((a) => a.view.value!.table!.turn!.cur === '' && a.view.value!.ends > 0)).toBe(true);
    // A pause is told at once.
    expect(by.table.pause()).toBe(true);
    await wait(() => others.every((a) => a.view.value!.table!.turn!.hidden && a.view.value!.ends === 0), 4000, 'the pause');
    // The admin ends the turn from another phone (or from this one, when it explains).
    if (by !== admin) {
      admin.cut();
      await wait(() => phases(all) === 'review,review,review,review', 5000, 'the cut');
      // A quick correction and the step right behind it: both arrive, in this order.
      expect(admin.flip(0)).toBe(true);
      expect(admin.view.value!.table!.turn!.words[0]!.m).toBe('skip');
      admin.next();
      await wait(() => phases(all) === 'ready,ready,ready,ready', 8000, 'the next team');
      expect(admin.view.value!.table!.scores.reduce((x, y) => x + y)).toBe(1);
    }
    expect(all.every((a) => a.view.value!.table!.turn === null || a.view.value!.phase !== 'ready')).toBe(true);
  });

  it('a mate takes the turn over before the one it was given to', { timeout: 60_000 }, async () => {
    const all = await four();
    await wait(() => all[0]!.canDeal.value, 5000, 'the teams');
    all[0]!.deal();
    await wait(() => phases(all) === 'ready,ready,ready,ready', 8000, 'the deal');
    const by = all.find((a) => a.view.value!.mine)!;
    const v = by.view.value!;
    const place = 1 - crew(v).who;
    const mate = all.find((a) => a.net.me.value === crew(v).people[place]!.pid)!;
    mate.call(place);
    await wait(() => all.every((a) => a.view.value!.speaker?.pid === mate.net.me.value), 5000, 'the other one');
    expect(by.start()).toBe(false);
    expect(mate.start()).toBe(true);
    await wait(() => all.every((a) => a.view.value!.phase === 'turn'), 5000, 'the turn');
    await sleep(500);
    // No word at all in the turn, and it ends by itself being cut by the admin on whichever phone.
    expect(mate.table.give('skip')).toBe('done');
    all[0]!.cut();
    await wait(() => all.every((a) => a.view.value!.phase === 'review'), 8000, 'the list');
  });
});
