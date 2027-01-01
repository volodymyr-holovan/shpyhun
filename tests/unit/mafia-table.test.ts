import { beforeEach, describe, expect, it } from 'vitest';
import { alive, createGame, DEFAULT_RULES, choose, finishNow, script, setCount, type MafiaGame, type Rules } from '../../src/games/mafia/logic/engine';
import { addMinute, AWAY_MS, clockWaits, comeBack, goAway, holdClock, isRunning, openClock, pauseClock, releaseClock, runClock, timeLeft } from '../../src/games/mafia/logic/clock';
import { begin, countHands, dawn, goOn, leaveGame, LOG_MAX, openVote, passOn, takeAlong, takeOver, talkOn, verdict } from '../../src/games/mafia/logic/story';
import type { RoleId } from '../../src/games/mafia/logic/roles';
import { backupMafia, bootMafia, commit, DEFAULT_SETUP, game, isOver, parseGame, parseSaved, parseSetup, patchSetup, resetMafia, restoreMafia, setGame, setup, undo } from '../../src/games/mafia/state/store';

const T0 = 1_000_000;

/** A dealt game with the roles in seat order, in the host's hands. */
function dealt(roles: RoleId[], rules: Partial<Rules> = {}, host: 'host' | 'phone' = 'host'): MafiaGame {
  const names = roles.map((_, i) => `№${i + 1}`);
  const g = createGame(names, roles, host, { ...DEFAULT_RULES, ...rules }, T0, () => 0);
  return { ...g, players: names.map((name, i) => ({ name, role: roles[i]!, alive: true })), phase: 'handoff', log: [] };
}
const TOWN: RoleId[] = ['mafia', 'doctor', 'commissar', 'civilian', 'civilian', 'civilian', 'civilian'];
const day = (rules: Partial<Rules> = { daySeconds: 300 }, roles = TOWN) => begin(dealt(roles, rules), T0);
/** Day 1 without a verdict, then into the first acting night. */
const night = (roles = TOWN, rules: Partial<Rules> = {}) => goOn(verdict(openVote(day(rules, roles), T0), null), T0);

describe('the clock of the day', () => {
  it('starts with the tap that hands the phone to the host, and runs down', () => {
    const g = day();
    expect(g.phase).toBe('day');
    expect(isRunning(g.clock)).toBe(true);
    expect(timeLeft(g.clock!, T0 + 60_000)).toBe(240_000);
    expect(timeLeft(g.clock!, T0 + 900_000)).toBe(0);
  });
  it('waits for a tap after the last card when nobody is the host', () => {
    let g: MafiaGame = { ...dealt(TOWN, { daySeconds: 300 }, 'phone'), phase: 'deal', dealIdx: TOWN.length - 1 };
    g = passOn(g, T0);
    expect(g.phase).toBe('day');
    expect(clockWaits(g)).toBe(true);
    expect(clockWaits(runClock(g, T0))).toBe(false);
  });
  it('a game without a timer has no clock, and nothing makes one', () => {
    const g = day({ daySeconds: 0 });
    expect(g.clock).toBeUndefined();
    for (const f of [runClock, pauseClock, addMinute, holdClock, releaseClock, goAway, comeBack]) expect(f(g, T0)).toBe(g);
  });
  it('pause keeps what is left; +1 min adds to it, running or not', () => {
    const p = pauseClock(day(), T0 + 100_000);
    expect(p.clock).toEqual({ left: 200_000, ends: null });
    expect(addMinute(p, T0 + 500_000).clock).toEqual({ left: 260_000, ends: null });
    expect(timeLeft(addMinute(day(), T0 + 100_000).clock!, T0 + 100_000)).toBe(260_000);
  });
  it('a clock that ran out goes on for one more minute', () => {
    const g = addMinute(day(), T0 + 400_000);
    expect(isRunning(g.clock)).toBe(true);
    expect(timeLeft(g.clock!, T0 + 400_000)).toBe(60_000);
  });
  it('the vote holds it; back to the talk it goes on, but not if a person had paused it', () => {
    const v = openVote(day(), T0 + 100_000);
    expect(v.clock).toEqual({ left: 200_000, ends: null, held: true });
    const back = talkOn(v, T0 + 900_000);
    expect(back.phase).toBe('day');
    expect(timeLeft(back.clock!, T0 + 900_000)).toBe(200_000);
    expect(isRunning(back.clock)).toBe(true);
    const paused = talkOn(openVote(pauseClock(day(), T0 + 100_000), T0 + 110_000), T0 + 120_000);
    expect(isRunning(paused.clock)).toBe(false);
  });
  it('a glance at another app costs nothing special; a long absence stops it where the table last saw it', () => {
    const away = goAway(day(), T0 + 50_000);
    expect(timeLeft(comeBack(away, T0 + 50_000 + AWAY_MS - 1).clock!, T0 + 60_000)).toBe(240_000);
    const late = comeBack(away, T0 + 50_000 + AWAY_MS);
    expect(late.clock).toEqual({ left: 250_000, ends: null });
  });
  it('a new day has a new clock, and the night has none', () => {
    const n = goOn(verdict(openVote(day(), T0 + 100_000), null), T0 + 110_000);
    expect(n.phase).toBe('night');
    expect(n.clock).toBeUndefined();
    const d = goOn(dawn(n), T0 + 200_000);
    expect(timeLeft(d.clock!, T0 + 200_000)).toBe(300_000);
    expect(openClock(d, T0, false).clock).toEqual({ left: 300_000, ends: null });
  });
});

describe('the vote', () => {
  it('everybody alive is on the list, and one tap decides', () => {
    const v = openVote(day(), T0);
    expect(v.vote?.nominees).toEqual(alive(v));
    const out = verdict(v, 3);
    expect(out.players[3]!.alive).toBe(false);
    expect(out.report).toBe('vote');
    expect(out.dead).toEqual([3]);
  });
  it('nobody leaves on «Ніхто»', () => {
    const v = verdict(openVote(day(), T0), null);
    expect(alive(v)).toHaveLength(TOWN.length);
    expect(v.phase).toBe('morning');
    expect(v.dead).toEqual([]);
  });
  it('the alibi and the dead cannot be voted out, and a verdict needs a vote', () => {
    const v = { ...openVote(day(), T0), alibi: 3 };
    expect(verdict(v, 3)).toBe(v);
    const gone = { ...v, players: v.players.map((p, i) => (i === 4 ? { ...p, alive: false } : p)) };
    expect(verdict(gone, 4)).toBe(gone);
    const d = day();
    expect(verdict(d, 1)).toBe(d);
  });
  it('hands: the most votes leave; equal hands vote again; equal again, nobody leaves', () => {
    let v = openVote(day(), T0);
    v = setCount(setCount(v, 3, 3), 4, 3);
    const again = countHands(v);
    expect(again.phase).toBe('vote');
    expect(again.vote).toMatchObject({ round: 2, tied: [3, 4] });
    expect(alive(countHands(setCount(setCount(again, 3, 3), 4, 3)))).toHaveLength(TOWN.length);
    expect(countHands(setCount(setCount(again, 3, 4), 4, 3)).players[3]!.alive).toBe(false);
  });
});

describe('the end waits for its news', () => {
  it('the last death is read out first, then the winner', () => {
    const v = verdict(openVote(day(), T0), 0);
    expect(v.phase).toBe('end');
    expect(v.winner).toBe('town');
    expect(v.news).toBe(true);
    expect(isOver(v)).toBe(false);
    const done = goOn(v, T0);
    expect(done.news).toBeUndefined();
    expect(isOver(done)).toBe(true);
  });
  it('a game that somebody ends by going home names the winner at once', () => {
    const g = leaveGame(day(), 0);
    expect(g.phase).toBe('end');
    expect(isOver(g)).toBe(true);
    expect(g.players[0]!.out?.cause).toBe('left');
  });
  it('a saved game keeps its unread news over a restart', () => {
    const v = verdict(openVote(day(), T0), 0);
    expect(parseSaved(JSON.parse(JSON.stringify(v)), T0)?.news).toBe(true);
  });
});

describe('«Як усе було»', () => {
  it('writes every choice with its answer, and every death with its cause', () => {
    let g = night(TOWN);
    g = choose(g, { kind: 'kill', role: 'mafia' }, 0, 3);
    g = choose(g, { kind: 'heal' }, 1, 4);
    g = choose(g, { kind: 'check', role: 'commissar' }, 2, 0);
    g = dawn(g);
    expect(g.log?.at(-1)).toEqual({
      n: 1,
      day: false,
      deeds: [{ role: 'mafia', to: [3] }, { role: 'doctor', to: [4] }, { role: 'commissar', to: [0], yes: true }],
      out: [{ seat: 3, cause: 'mafia' }],
    });
  });
  it('a day without a verdict is a chapter too', () => {
    expect(verdict(openVote(day(), T0), null).log).toEqual([{ n: 1, day: true, deeds: [], out: [] }]);
  });
  it('the Kamikaze and whoever goes along share one chapter', () => {
    const roles: RoleId[] = ['mafia', 'mafia', 'kamikaze', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian'];
    let g = verdict(openVote(day({}, roles), T0), 2);
    expect(g.kamikaze).toBe(2);
    expect(goOn(g, T0)).toBe(g);
    g = takeAlong(g, 0);
    expect(g.log).toHaveLength(1);
    expect(g.log![0]!.out).toEqual([{ seat: 2, cause: 'vote' }, { seat: 0, cause: 'kamikaze' }]);
  });
  it('a game of version 1.5 has no log and gets none', () => {
    const { log: _none, ...old } = night();
    expect(dawn(old).log).toBeUndefined();
  });
});

describe('somebody goes home, somebody takes over', () => {
  it('a player who leaves takes a lover along but no victim, and the game goes on', () => {
    const roles: RoleId[] = ['mafia', 'cupid', 'kamikaze', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian'];
    const g = leaveGame({ ...day({}, roles), phase: 'day', lovers: [2, 5] }, 5);
    expect(g.players[5]!.out?.cause).toBe('left');
    expect(g.players[2]!.out?.cause).toBe('lover');
    expect(g.kamikaze).toBeNull();
    expect(g.phase).toBe('day');
  });
  it('leaving at night does not shift the steps', () => {
    const g = night();
    expect(script(leaveGame(g, 1)).map((s) => s.role)).toEqual(script(g).map((s) => s.role));
  });
  it('only a player who is out takes the phone over, once and for good', () => {
    const g = begin(dealt(TOWN, {}, 'phone'), T0);
    expect(takeOver(g, 3)).toBe(g);
    const out = verdict(openVote(g, T0), 3);
    const h = takeOver(out, 3);
    expect(h.host).toBe('host');
    expect(takeOver(h, 3)).toBe(h);
    expect(takeOver(out, 99)).toBe(out);
  });
});

/** A game exactly as version 1.5.0 wrote it. */
const old = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  v: 1, id: 'm-abc', createdAt: T0, host: 'host', voice: false, seats: true,
  rules: { firstNightKill: false, closed: false, lastWord: true, raiseAll: true, suicideEnds: true, daySeconds: 120 },
  players: TOWN.map((role, i) => ({ name: `№${i + 1}`, role, alive: i !== 6, ...(i === 6 ? { out: { at: 1, day: true, cause: 'vote' } } : {}) })),
  phase: 'day', dealIdx: 6, opens: [1, 1, 1, 1, 1, 1, 1], night: 1, order: [], step: 0, choices: { mafia: {}, cover: {} },
  lovers: null, doctorLast: null, doctorSelfUsed: false, courtesanLast: null, bodyguardLast: null, alibi: null, sergeantPromoted: false,
  dead: [], report: 'dawn', kamikaze: null, vote: null, suicideWon: null, winner: null,
  ...over,
});

describe('saved games', () => {
  it('finishing while the news that decided the game is on the page leads to its end, with its real winner', () => {
    const told = verdict(openVote(day({}, ['mafia', 'civilian', 'civilian', 'civilian', 'civilian']), T0), 0);
    expect(told).toMatchObject({ phase: 'end', news: true, winner: 'town' });
    expect(finishNow(told)).toBe(told); // over already: the button only turns the page (screens/game/course.tsx)
    expect(goOn(told, T0)).toMatchObject({ phase: 'end', winner: 'town' });
    expect(goOn(told, T0).news).toBeUndefined();
  });
  it('a day of version 1.5.0 loads with a standing clock and can be finished', () => {
    const g = parseSaved(old(), T0 + 1000)!;
    expect(g.clock).toEqual({ left: 120_000, ends: null });
    expect(g.rules).toEqual({ firstNightKill: false, closed: false, lastWord: true, daySeconds: 120 });
    expect(goOn(verdict(openVote(g, T0), 0), T0).winner).toBe('town');
  });
  it('a night of version 1.5.0 starts over: its steps had other numbers', () => {
    const g = parseSaved(old({ phase: 'night', night: 2, step: 2, choices: { mafia: { 0: 3 }, doctor: 3, cover: {} } }), T0)!;
    expect(g.step).toBe(0);
    expect(g.choices).toEqual({ mafia: {}, cover: {} });
    expect(g.phase).toBe('night');
  });
  it('the third round of version 1.5.0 becomes a vote among the tied', () => {
    const g = parseSaved(old({ phase: 'vote', vote: { nominees: [1, 2, 3], counts: { 1: 3, 2: 3 }, round: 3, tied: [1, 2] } }), T0)!;
    expect(g.vote).toMatchObject({ round: 2, tied: [1, 2] });
  });
  it('a first vote of version 1.5.0, among nominees only, opens to everybody alive', () => {
    const g = parseSaved(old({ phase: 'vote', vote: { nominees: [1, 2], counts: {}, round: 1, tied: [] } }), T0)!;
    expect(g.vote!.nominees).toEqual([0, 1, 2, 3, 4, 5]);
    expect(countHands({ ...g, vote: { ...g.vote!, counts: { 4: 5 } } }).dead).toEqual([4]);
  });
  it('a phone whose time was set back keeps the game, and its clock never grows', () => {
    const g = day();
    const back = parseSaved(JSON.parse(JSON.stringify(g)), T0 - 3_600_000)!;
    expect(back.createdAt).toBeLessThanOrEqual(T0 - 3_600_000);
    expect(back.clock).toEqual({ left: 300_000, ends: null });
    expect(timeLeft(g.clock!, T0 - 3_600_000)).toBe(300_000);
  });
  it('a game of today survives a restart: the log, the news and what is left of the clock', () => {
    const g = day();
    const back = parseSaved(JSON.parse(JSON.stringify(g)), T0 + 100_000)!;
    expect(back.clock).toEqual({ left: 200_000, ends: null });
    const away = parseSaved(JSON.parse(JSON.stringify(goAway(g, T0 + 50_000))), T0 + 500_000)!;
    expect(away.clock).toEqual({ left: 250_000, ends: null });
    const n = dawn(choose(night(), { kind: 'kill', role: 'mafia' }, 0, 3));
    expect(parseSaved(JSON.parse(JSON.stringify(n)), T0)).toEqual(n);
  });
  it('rubbish in the new fields never crashes and never comes through', () => {
    const chapters = Array.from({ length: LOG_MAX + 50 }, (_, i) => ({ n: i, day: true, deeds: 'x', out: [{ seat: 99, cause: 'vote' }, { seat: 1, cause: 'boredom' }, null] }));
    for (const clock of [null, 5, {}, { ends: 'x' }, { left: -5, ends: null }, { left: 1e12, ends: Number.NaN }, { ends: 1e300, left: 0 }]) {
      const g = parseSaved(old({ clock, news: 'yes', log: chapters }), T0)!;
      expect(g).not.toBeNull();
      expect(g.news).toBeUndefined();
      expect(g.log!.length).toBeLessThanOrEqual(LOG_MAX);
      expect(g.log!.every((c) => c.out.length === 0 && c.deeds.length === 0)).toBe(true);
      expect(g.clock!.left).toBeGreaterThanOrEqual(0);
      expect(g.clock!.left).toBeLessThanOrEqual(3_600_000);
    }
    const deeds = [{ role: 'mafia', to: [0, 1, 2, 3] }, { role: 'wizard', to: [1] }, { role: 'doctor', to: [77] }, 3, { role: 'commissar', to: [1], yes: 'so' }];
    expect(parseSaved(old({ log: [{ n: 1, day: false, deeds, out: [] }] }), T0)!.log![0]!.deeds).toEqual([{ role: 'mafia', to: [0, 1] }, { role: 'commissar', to: [1] }]);
  });
  it('unusable games are dropped', () => {
    for (const bad of [null, [], 'x', { v: 2 }, old({ players: [] }), old({ phase: 'lunch' }), old({ phase: 'end', winner: 'suicide' }), old({ createdAt: T0 - 13 * 3_600_000 })]) expect(parseGame(bad, T0)).toBeNull();
  });
});

describe('setup, backup and undo', () => {
  beforeEach(() => resetMafia());
  it('the setup of version 1.5.0 loads; the dropped variants are ignored', () => {
    const s = parseSetup({ useNames: true, count: 12, mafia: 2, roles: ['don', 'don', 'wizard'], host: 'phone', voiceHost: true, voicePhone: false, timer: 180, rules: { closed: true, raiseAll: true, suicideEnds: true } })!;
    expect(s).toEqual({ useNames: true, count: 12, mafia: 2, roles: ['don'], host: 'phone', voiceHost: true, voicePhone: false, timer: 180, rules: { firstNightKill: false, closed: true, lastWord: true } });
    expect(parseSetup('x')).toBeNull();
  });
  it('a backup brings the setup back and never a running game', () => {
    patchSetup({ count: 13, host: 'phone' });
    setGame(day());
    const copy = JSON.parse(JSON.stringify(backupMafia()));
    expect(JSON.stringify(copy)).not.toContain('players');
    resetMafia();
    restoreMafia(copy);
    expect(setup.value).toMatchObject({ count: 13, host: 'phone' });
    expect(game.value).toBeNull();
  });
  it('a broken backup changes nothing', () => {
    patchSetup({ count: 13 });
    for (const bad of [null, 'x', [], {}, { setup: 5 }]) restoreMafia(bad);
    expect(setup.value.count).toBe(13);
    restoreMafia({ setup: { count: 9999, roles: 'x' } });
    expect(setup.value.count).toBeLessThanOrEqual(30);
    expect(setup.value.roles).toEqual([]);
  });
  it('«Назад» from the vote to the talk: the clock goes on', () => {
    const g = day();
    setGame(g);
    commit(openVote(g, Date.now()));
    expect(isRunning(game.value!.clock)).toBe(false);
    undo();
    expect(game.value!.phase).toBe('day');
    if (game.value!.clock!.left > 0) expect(isRunning(game.value!.clock)).toBe(true);
  });
  it('«Назад» takes back a verdict, but not the time', () => {
    const g = day();
    setGame(g);
    const v = openVote(g, T0 + 100_000);
    commit(v);
    commit(verdict(v, 3));
    undo();
    expect(game.value!.phase).toBe('vote');
    expect(alive(game.value!)).toHaveLength(TOWN.length);
    undo();
    expect(game.value!.phase).toBe('day');
    expect(timeLeft(game.value!.clock!, T0 + 100_000)).toBe(200_000);
    undo();
    expect(game.value!.phase).toBe('day');
  });
  it('boot reads what is stored and drops a broken game quietly', () => {
    const read = <X,>(key: string, parse: (raw: unknown) => X | null) => (key === 'mafia:setup' ? parse({ count: 11 }) : null);
    bootMafia(new Map([['mafia:game', '{broken']]), read as never);
    expect(setup.value.count).toBe(11);
    expect(game.value).toBeNull();
    expect(DEFAULT_SETUP.count).toBe(8);
  });
});
