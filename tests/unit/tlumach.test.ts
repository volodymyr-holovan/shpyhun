import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as storage from '../../src/core/state/storage';
import {
  answer,
  autoTarget,
  changePeople,
  commit,
  cover,
  createGame,
  dropNames,
  explainer,
  finish,
  LAST_MS,
  LAST_WORDS,
  lastTakers,
  leaders,
  mark,
  NOBODY,
  passOver,
  rematch,
  start,
  standings,
  takeLast,
  teamNow,
  timeUp,
  turnsSaid,
  turnTotal,
  turnWords,
  uncommit,
  uncover,
  tied,
  unequal,
  winner,
  type Config,
  type Game,
} from '../../src/games/tlumach/logic/engine';
import { parseGame, parseSeen, parseSetup } from '../../src/games/tlumach/logic/persist';
import { drawWord, levelAt, openSeen, packSeen, parseWords, playedWord, type Words } from '../../src/games/tlumach/logic/words';
import { dealSquads, moveOn, playable, reseat, teamsFor } from '../../src/games/tlumach/logic/squads';
import { canRedraw, randomNames, redrawNames, renameTeam, resizeTeams, TEAM_NAME_MAX } from '../../src/games/tlumach/logic/names';
import { TEAMS as TEAM_NAMES } from '../../src/games/tlumach/content/uk/teams';
import { sameStart, wordProblems } from '../../src/games/tlumach/content/lint';
import * as store from '../../src/games/tlumach/state/store';
import { addPerson, removePerson, resetRoster, roster } from '../../src/core/state/roster';

const CFG: Config = { sec: 60, target: 20, penalty: true, lastWord: 'all', levels: ['easy', 'normal'] };
const maker = () => {
  let k = 0;
  return () => `слово ${++k}`;
};
/** Deterministic uint32 source. */
const lcg = (seed: number) => {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    // The low bits of an LCG are poor: mix them.
    return (s ^ (s >>> 15)) >>> 0;
  };
};
const game = (n = 2, cfg: Partial<Config> = {}, starter = 0) => createGame(['А', 'Б', 'В', 'Г', 'Д', 'Е'].slice(0, n), { ...CFG, ...cfg }, starter);

/** One whole turn: `ok` guessed, `skip` skipped, the last word to `to`. */
function turn(g: Game, ok: number, skip = 0, to = NOBODY): Game {
  const w = maker();
  g = start(g, w);
  for (let i = 0; i < ok; i++) g = answer(g, 'ok', 50_000 - i * 100, w);
  for (let i = 0; i < skip; i++) g = answer(g, 'skip', 30_000 - i * 100, w);
  g = timeUp(g, 5000);
  if (g.phase === 'last') g = takeLast(g, to);
  return commit(g);
}

describe('a turn', () => {
  it('counts guessed and skipped words, and never costs points', () => {
    let g = turn(game(), 5, 2);
    expect(g.scores).toEqual([3, 0]);
    expect(teamNow(g)).toBe(1);
    g = turn(g, 1, 6);
    expect(g.scores).toEqual([3, 0]);
    expect(turn(game(2, { penalty: false }), 5, 2).scores).toEqual([5, 0]);
  });

  it('a step that does not apply changes nothing and draws nothing', () => {
    const boom = () => {
      throw new Error('drew a word');
    };
    const g = game();
    expect(answer(g, 'ok', 1000, boom)).toBe(g);
    expect(commit(g)).toBe(g);
    expect(mark(g, 0)).toBe(g);
    expect(takeLast(g, 0)).toBe(g);
    expect(uncommit(g)).toBe(g);
    expect(rematch(g)).toBe(g);
    expect(cover(g, 5)).toBe(g);
    const t = start(g, maker());
    expect(start(t, boom)).toBe(t);
    const c = cover(t, 30_000);
    expect(answer(c, 'ok', 20_000, boom)).toBe(c);
    expect(timeUp(c, 9000)).toBe(c);
    expect(cover(c, 10)).toBe(c);
  });

  it('a tap after zero ends the turn: no point, no new word', () => {
    const t = start(game(2, { lastWord: 'off' }), maker());
    const r = answer(t, 'ok', 0, () => {
      throw new Error('drew a word');
    }, 4000);
    expect(r.phase).toBe('review');
    expect(r.turn!.words).toEqual([{ w: 'слово 1', m: 'none', late: true }]);
    expect(turnTotal(r)).toBe(0);
  });

  it('the clock only runs down', () => {
    const w = maker();
    let g = answer(start(game(), w), 'ok', 40_000, w);
    expect(g.turn!.left).toBe(40_000);
    g = answer(g, 'ok', 55_000, w); // a measurement that went backwards
    expect(g.turn!.left).toBe(40_000);
    expect(cover(g, 99_000).turn!.left).toBe(40_000);
    expect(uncover(cover(g, 31_000)).turn).toMatchObject({ left: 31_000, hidden: false, cur: g.turn!.cur });
  });

  it('a word that has just appeared is dropped, not played for', () => {
    const r = timeUp(start(game(), maker()), 1500);
    expect(r.phase).toBe('review');
    expect(turnWords(r)).toEqual([]);
  });
});

describe('the shared last word', () => {
  const last = (g: Game) => timeUp(start(g, maker()), 5000);

  it('may belong to the team that is playing: nobody else can take it, and it can be corrected', () => {
    const own = last(game(3, { lastWord: 'own' }));
    expect(own.phase).toBe('last');
    expect(own.turn!.left).toBe(LAST_MS);
    expect(lastTakers(own)).toEqual([0]);
    expect(takeLast(own, 1)).toBe(own);
    let g = takeLast(own, 0);
    expect([g.phase, turnTotal(g)]).toEqual(['review', 1]);
    g = takeLast(g, NOBODY);
    expect(turnTotal(g)).toBe(0);
    expect(takeLast(g, 2)).toBe(g);
    expect(commit(takeLast(g, 0)).scores).toEqual([1, 0, 0]);
    // The next team has the same right to its own word.
    expect(lastTakers(last(commit(g)))).toEqual([1]);
  });

  it('goes to whoever guessed it, on top of the turn', () => {
    const g = last(game(3));
    expect(g).toMatchObject({ phase: 'last', turn: { left: LAST_MS, last: { w: 'слово 1', to: null } } });
    expect(commit(takeLast(g, 2)).scores).toEqual([0, 0, 1]);
    expect(commit(takeLast(g, 0)).scores).toEqual([1, 0, 0]);
    expect(commit(takeLast(g, NOBODY)).scores).toEqual([0, 0, 0]);
    expect(takeLast(g, 3)).toBe(g);
  });

  it('is not swallowed by the floor of a bad turn', () => {
    expect(turn(game(), 0, 5, 0).scores).toEqual([1, 0]);
  });

  it('once covered it stays covered, and the question can still be answered', () => {
    const g = last(game());
    for (const c of [cover(g, 9000), timeUp(g, 0)]) {
      expect(c.turn).toMatchObject({ hidden: true, left: 0 });
      expect(uncover(c)).toBe(c);
      expect(timeUp(c, 0)).toBe(c);
      expect(takeLast(c, 1).phase).toBe('review');
    }
  });

  it('can be corrected in the review', () => {
    const g = takeLast(last(game(3)), 2);
    expect(takeLast(g, 2)).toBe(g);
    expect(commit(takeLast(g, 1)).scores).toEqual([0, 1, 0]);
    // The correction is on record until it is taken back.
    expect(takeLast(g, NOBODY).turn!.last).toMatchObject({ to: NOBODY, o: 2 });
    expect(takeLast(takeLast(g, NOBODY), 2)).toEqual(g);
  });
});

describe('the review', () => {
  const review = (cfg: Partial<Config> = {}) => {
    const w = maker();
    let g = start(game(2, cfg), w);
    g = answer(answer(g, 'ok', 50_000, w), 'skip', 40_000, w);
    g = timeUp(g, 5000);
    return g.phase === 'last' ? takeLast(g, NOBODY) : g;
  };

  it('cycles +1 → −1 → 0 → +1 and says what was changed', () => {
    let g = review();
    const before = g.turn!.words;
    const seen = [];
    for (let i = 0; i < 3; i++) {
      g = mark(g, 0);
      const { m, o } = g.turn!.words[0]!;
      seen.push([m, o]);
    }
    // Put back as it was, it is not «змінено» any more.
    expect(seen).toEqual([['skip', 'ok'], ['none', 'ok'], ['ok', undefined]]);
    expect(g.turn!.words).toEqual(before);
  });

  it('a skipped word turns into a guessed one at the first tap', () => {
    let g = review();
    const seen = [];
    for (let i = 0; i < 3; i++) {
      g = mark(g, 1);
      const { m, o } = g.turn!.words[1]!;
      seen.push([m, o]);
    }
    expect(seen).toEqual([['ok', 'skip'], ['none', 'skip'], ['skip', undefined]]);
  });

  it('without the penalty a word is worth one or nothing', () => {
    let g = review({ penalty: false });
    expect(turnTotal(g)).toBe(1);
    g = mark(g, 0);
    expect(turnTotal(g)).toBe(0);
    g = mark(g, 0);
    expect(turnTotal(g)).toBe(1);
  });

  it('a late word is never counted as skipped', () => {
    let g = review({ lastWord: 'off' });
    const i = g.turn!.words.length - 1;
    for (const m of ['ok', 'none', 'ok', 'none']) {
      g = mark(g, i);
      expect(g.turn!.words[i]!.m).toBe(m);
    }
  });

  it('the list can be reopened until the next turn starts', () => {
    const r = mark(review(), 1);
    const c = commit(r);
    expect(uncommit(c)).toEqual({ ...r, back: null });
    expect(commit(uncommit(c))).toEqual(c);
    const s = start(c, maker());
    expect(uncommit(s)).toBe(s);
    expect(s.back).toBeNull();
  });
});

describe('the end', () => {
  it('finishes the circle before anybody wins', () => {
    let g = turn(game(3), 25);
    expect(g.phase).toBe('ready');
    g = turn(g, 3);
    g = turn(g, 26);
    expect(g.phase).toBe('end');
    expect(winner(g)).toBe(2);
    expect(standings(g)).toEqual([2, 0, 1]);
  });

  it('three leaders play on, the circle shrinks to those still tied, and all return in a rematch', () => {
    let g = game(4);
    for (const n of [20, 20, 20, 19]) g = turn(g, n);
    expect(g).toMatchObject({ phase: 'ready', extra: true, order: [0, 1, 2], pos: 0 });
    expect(lastTakers(g)).toEqual([0, 1, 2]);
    // The fourth team cannot be given a last word that would put it on top.
    const w = maker();
    const l = timeUp(start(g, w), 5000);
    expect(takeLast(l, 3)).toBe(l);
    for (const n of [2, 5, 5]) g = turn(g, n);
    expect(g).toMatchObject({ extra: true, order: [1, 2] });
    g = turn(g, 0, 4);
    g = turn(g, 1);
    expect(winner(g)).toBe(2);
    expect(leaders(g)).toEqual([2]);
    const again = rematch(g);
    expect(again).toMatchObject({ order: [1, 2, 3, 0], starter: 1, extra: false, scores: [0, 0, 0, 0] });
  });

  it('the target reached by someone else’s last word still finishes the circle', () => {
    let g = game();
    g = { ...g, scores: [0, 19] };
    g = turn(g, 0, 0, 1);
    expect(g).toMatchObject({ phase: 'ready', scores: [0, 20], pos: 1 });
    g = turn(g, 0);
    expect(winner(g)).toBe(1);
  });

  it('«Завершити зараз» works from every phase and counts as an end, with a winner', () => {
    const w = maker();
    const ready = turn(game(), 3);
    const running = answer(start(ready, w), 'ok', 50_000, w);
    const last = timeUp(running, 5000);
    const review = takeLast(last, 1);
    expect(finish(game())).toMatchObject({ phase: 'end', early: true, scores: [0, 0] });
    expect([winner(finish(game())), tied(finish(game()))]).toEqual([null, false]);
    for (const [g, scores] of [
      [ready, [3, 0]],
      [running, [3, 0]],
      [last, [3, 0]],
    ] as const) {
      const e = finish(g);
      expect(e).toMatchObject({ phase: 'end', early: true, turn: null, scores });
      // Who leads has won, and the table hears that not everybody has had as many turns.
      expect(winner(e)).toBe(0);
      expect(unequal(e)).toBe(true);
      expect(parseGame(JSON.parse(JSON.stringify(e)))).toEqual(e);
      expect(finish(e)).toBe(e);
    }
    const e = finish(review);
    expect(e.scores).toEqual([3, 2]);
    expect(unequal(e)).toBe(false);
    expect(uncommit(e).phase).toBe('review');
  });

  it('a finish that completes the game is an ordinary win', () => {
    const g = turn(game(), 21);
    const w = maker();
    const e = finish(takeLast(timeUp(start(g, w), 5000), NOBODY));
    expect(e.early).toBe(false);
    expect(winner(e)).toBe(0);
  });

  it('more teams, fewer points', () => {
    expect([2, 3, 4, 5, 6].map(autoTarget)).toEqual([30, 30, 20, 20, 20]);
  });
});

describe('split players', () => {
  const PEOPLE = [['Оля', 'Тарас', 'Ліза'], ['Іван', 'Юрко']];
  const split = (said?: Map<string, number>) => createGame(['А', 'Б'], CFG, 0, PEOPLE, said);
  /** Who explained the next `n` turns. */
  const whose = (g: Game, n: number): [string[], Game] => {
    const out: string[] = [];
    for (let i = 0; i < n; i++) {
      out.push(explainer(g)!);
      g = turn(g, 0);
    }
    return [out, g];
  };

  it('take turns inside a team, whatever the size of it', () => {
    expect(whose(split(), 10)[0]).toEqual(['Оля', 'Іван', 'Тарас', 'Юрко', 'Ліза', 'Іван', 'Оля', 'Юрко', 'Тарас', 'Іван']);
  });

  it('a person passed over is asked again next time', () => {
    const g = passOver(split());
    expect(explainer(g)).toBe('Тарас');
    expect(explainer(passOver(passOver(g)))).toBe('Оля');
    expect(whose(g, 5)[0]).toEqual(['Тарас', 'Іван', 'Оля', 'Юрко', 'Ліза']);
    const running = start(g, maker());
    expect(passOver(running)).toBe(running);
    expect(passOver(game())).toEqual(game());
  });

  it('a reopened list does not count the turn twice', () => {
    const [, g] = whose(split(), 3);
    expect(commit(uncommit(g))).toEqual(g);
    expect(turnsSaid(g)).toEqual(new Map([['Оля', 1], ['Тарас', 1], ['Ліза', 0], ['Іван', 1], ['Юрко', 0]]));
  });

  it('the order goes on after a reload, a rematch and a new game', () => {
    const [, g] = whose(split(), 3);
    expect(parseGame(JSON.parse(JSON.stringify(g)))).toEqual(g);
    // The other team starts the rematch.
    const again = rematch(finish(g));
    expect(explainer(again)).toBe('Юрко');
    expect(whose(again, 2)[0]).toEqual(['Юрко', 'Ліза']);
    expect(explainer(split(turnsSaid(g)))).toBe('Ліза');
  });

  it('come and go between turns: the score stays, a newcomer neither waits nor owes', () => {
    let [, g] = whose(split(), 6);
    g = { ...g, scores: [7, 5] };
    const now = ['Оля', 'Ліза', 'Іван', 'Юрко', 'Дмитро'];
    const next = changePeople(g, now);
    expect(next.scores).toEqual([7, 5]);
    expect(next.squads!.map((s) => s.map((m) => m.name).sort())).toEqual([['Ліза', 'Оля'].sort(), ['Іван', 'Юрко']].map((x, i) => (i === 0 ? [...x, 'Дмитро'].sort() : x)));
    expect(turnsSaid(next).get('Дмитро')).toBe(1);
    expect(next.back).toBeNull();
    // Nobody came or left: nothing happens, and the last list can still be reopened.
    expect(changePeople(g, ['Юрко', 'Іван', 'Ліза', 'Тарас', 'Оля'])).toBe(g);
    // Too few for two teams.
    expect(changePeople(g, ['Оля', 'Іван', 'Юрко'])).toBe(g);
    expect(dropNames(g)).toMatchObject({ squads: null, who: 0, scores: [7, 5] });
  });

  it('are dealt evenly and at random, moved by hand, seated anew', () => {
    const all = Array.from({ length: 11 }, (_, i) => `Г${i}`);
    const firsts = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const s = dealSquads(all, 4, lcg(seed));
      expect(s.flat().sort()).toEqual([...all].sort());
      expect(s.map((x) => x.length).sort()).toEqual([2, 3, 3, 3]);
      firsts.add(s.map((x) => x.length).join());
    }
    expect(firsts.size).toBeGreaterThan(1);
    expect(teamsFor(7)).toBe(3);
    expect(moveOn([['а', 'б'], ['в', 'г']], 'г')).toEqual([['а', 'б', 'г'], ['в']]);
    expect(playable([['а', 'б', 'г'], ['в']])).toBe(false);
    expect(moveOn([['а', 'б', 'г'], ['в']], 'в')).toEqual([['а', 'б', 'г'], ['в']]);
    // A team left alone takes somebody from the largest.
    expect(reseat([['а', 'б'], ['в', 'г', 'ґ', 'д']], ['а', 'в', 'г', 'ґ', 'д']).map((x) => x.length)).toEqual([2, 3]);
  });

  it('a damaged split is refused; a game saved before there was one still loads', () => {
    const [, g] = whose(split(), 1);
    const { squads: _s, who: _w, ...old } = game();
    expect(parseGame(old)).toEqual(game());
    for (const bad of [
      { ...g, squads: [g.squads![0]] },
      { ...g, squads: [g.squads![0], [{ name: 'Іван', turns: 0 }]] },
      { ...g, squads: [g.squads![0], [{ name: 'Оля', turns: 0 }, { name: 'Іван', turns: 0 }]] },
      { ...g, squads: [g.squads![0], [{ name: 'Іван', turns: -1 }, { name: 'Юрко', turns: 0 }]] },
      { ...g, squads: [g.squads![0], ['Іван', 'Юрко']] },
      { ...g, squads: 'так' },
      { ...g, who: 2 },
      { ...game(), who: 1 },
    ])
      expect(parseGame(bad)).toBeNull();
    expect(parseSetup({ teams: ['А', 'Б'], squads: PEOPLE })!.squads).toEqual(PEOPLE);
    expect(parseSetup({ teams: ['А', 'Б'], squads: [['Оля'], ['Оля']] })!.squads).toBeNull();
    expect(parseSetup({ teams: ['А', 'Б', 'В'], squads: PEOPLE })!.squads).toBeNull();
    expect(parseSetup({ teams: ['А', 'Б'] })!.squads).toBeNull();
  });
});

describe('the order of the race', () => {
  it('the leader first; equal scores in the order of play', () => {
    expect(standings({ ...game(4, {}, 2), scores: [5, 9, 5, 5] })).toEqual([1, 2, 3, 0]);
  });
});

describe('the setup in the store', () => {
  beforeEach(() => {
    store.resetTlumach();
    resetRoster();
  });
  const people = (...n: string[]) => n.forEach((x) => addPerson(x));

  it('splits the people of the phone, follows who is here, and goes on without them when they are few', () => {
    expect(store.splitPeople()).toBe(false);
    people('Оля', 'Тарас', 'Ліза', 'Іван', 'Юрко');
    expect(store.splitPeople()).toBe(true);
    expect(store.setup.value.squads!.flat()).toHaveLength(5);
    // Five people make two teams at most.
    expect(store.maxTeams()).toBe(2);
    people('Дмитро');
    store.seatPeople();
    expect(store.setup.value.squads!.map((s) => s.length)).toEqual([3, 3]);
    store.setTeamCount(3);
    expect(store.setup.value.squads!.map((s) => s.length)).toEqual([2, 2, 2]);
    removePerson(roster.value[0]!.id);
    store.seatPeople();
    expect(store.setup.value.squads).toBeNull();
    expect(store.setup.value.teams).toHaveLength(3);
  });

  it('a new game asks first those who have explained least', () => {
    people('Оля', 'Тарас', 'Іван', 'Юрко');
    store.splitPeople();
    store.newGame();
    const g = store.play.value!;
    const first = explainer(g)!;
    store.play.value = turn(g, 1);
    store.endGame();
    for (let i = 0; i < 12; i++) {
      store.newGame();
      expect(explainer(store.play.value!)).not.toBe(first);
      store.play.value = null;
    }
  });

  it('comes back from a backup, and a broken one changes nothing', () => {
    store.patchSetup({ sec: 90, target: 50, penalty: false });
    const saved = JSON.parse(JSON.stringify(store.setup.value));
    store.resetTlumach();
    expect(store.setup.value.sec).toBe(60);
    store.restoreSetup('нісенітниця');
    expect(store.setup.value.sec).toBe(60);
    store.restoreSetup(saved);
    expect(store.setup.value).toEqual(saved);
  });

  it('the chosen time and target stay for the next game', () => {
    store.patchSetup({ sec: 45, target: 50 });
    store.newGame();
    store.play.value = finish(store.play.value!);
    store.playAgain();
    expect(store.play.value!.cfg).toMatchObject({ sec: 45, target: 50 });
    store.endGame();
    store.newGame();
    expect(store.play.value!.cfg).toMatchObject({ sec: 45, target: 50 });
  });
});

describe('random games', () => {
  it('keep every promise: equal turns, scores that add up and never fall, the winner on top, a clean reload at any step', () => {
    for (let seed = 1; seed <= 120; seed++) {
      const rnd = lcg(seed);
      const pick = (n: number) => rnd() % n;
      const w = maker();
      const n = 2 + pick(5);
      const names = Array.from({ length: n * 2 + pick(4) }, (_, i) => `Г${i}`);
      let g = game(n, { target: [20, 30][pick(2)]!, penalty: pick(4) > 0, lastWord: LAST_WORDS[pick(3)]!, sec: 60 }, pick(n));
      if (seed % 2) g = createGame(g.teams, g.cfg, g.starter, dealSquads(names, n, rnd));
      const turns = new Array<number>(n).fill(0);
      let steps = 0;
      while (g.phase !== 'end') {
        expect(++steps).toBeLessThan(20_000);
        // The stored form is always accepted and unchanged.
        expect(parseGame(JSON.parse(JSON.stringify(g)))).toEqual(g);
        // Nobody explains twice while somebody of the team has not.
        for (const s of g.squads ?? []) {
          const t = s.map((m) => m.turns);
          expect(Math.max(...t) - Math.min(...t)).toBeLessThanOrEqual(1);
        }
        const before = g;
        switch (g.phase) {
          case 'ready':
            if (g.back && pick(9) === 0) g = commit(uncommit(g));
            if (g.pos === 0 && !g.extra) expect(new Set(turns).size).toBe(1);
            g = start(g, w);
            break;
          case 'turn': {
            const r = pick(12);
            if (r === 0) g = uncover(cover(g, g.turn!.left - pick(3000)));
            else if (r === 1) g = timeUp(g, pick(4000));
            else g = answer(g, r < 9 ? 'ok' : 'skip', g.turn!.left - pick(9000), w, pick(4000));
            break;
          }
          case 'last':
            g = pick(4) === 0 ? cover(g, 0) : takeLast(g, pick(2) ? NOBODY : lastTakers(g)[pick(lastTakers(g).length)]!);
            if (g === before) g = takeLast(g, NOBODY);
            break;
          case 'review': {
            if (g.turn!.words.length && pick(3) === 0) g = mark(g, pick(g.turn!.words.length));
            const team = teamNow(g);
            const next = commit(g);
            turns[team]!++;
            const gain = next.scores.map((s, i) => s - g.scores[i]!);
            expect(gain.every((x) => x >= 0)).toBe(true);
            const other = g.turn!.last && g.turn!.last.to !== NOBODY && g.turn!.last.to !== team ? 1 : 0;
            expect(gain.reduce((a, b) => a + b, 0)).toBe(turnTotal(g) + other);
            g = next;
            break;
          }
        }
      }
      const win = winner(g)!;
      expect(g.scores[win]).toBe(Math.max(...g.scores));
      expect(g.scores.filter((s) => s === g.scores[win]).length).toBe(1);
      expect(g.scores[win]!).toBeGreaterThanOrEqual(g.cfg.target);
      expect(parseGame(JSON.parse(JSON.stringify(g)))).toEqual(g);
    }
  }, 60_000);
});

describe('stored data', () => {
  it('a damaged game is refused whole', () => {
    const w = maker();
    const good = takeLast(timeUp(answer(start(turn(game(3), 4), w), 'ok', 50_000, w), 5000), 1);
    const last = timeUp(start(game(3), maker()), 5000);
    const running = start(game(3), maker());
    expect(parseGame(good)).toEqual(good);
    const bad: unknown[] = [
      null,
      [],
      'x',
      { ...good, v: 2 },
      { ...good, scores: [1, 2] },
      { ...good, scores: [1, 2, -1] },
      { ...good, scores: [1, 2, NaN] },
      { ...good, teams: ['А', 'А', 'В'] },
      { ...good, teams: ['А', '', 'В'] },
      { ...good, order: [0, 0, 1] },
      { ...good, order: [0, 1] },
      { ...good, order: [0, 1, 7] },
      { ...good, pos: 3 },
      { ...good, starter: 5 },
      { ...good, phase: 'nope' },
      { ...good, phase: 'ready' },
      { ...good, phase: 'turn' },
      { ...good, turn: null },
      { ...good, early: true },
      { ...good, turn: { ...good.turn!, last: { w: 'слово', to: null } } },
      { ...good, turn: { ...good.turn!, last: { w: 'слово', to: 4 } } },
      { ...good, extra: true, order: [0, 2], pos: 0, turn: { ...good.turn!, last: { w: 'слово', to: 1 } } },
      { ...good, turn: { ...good.turn!, words: [{ w: 'а', m: 'skip', late: true }] } },
      { ...good, turn: { ...good.turn!, words: [{ w: 'а', m: 'ok', o: 'ok' }] } },
      { ...good, turn: { ...good.turn!, last: { w: 'слово', to: 1, o: 1 } } },
      { ...running, turn: { ...running.turn!, left: 61_000 } },
      { ...running, turn: { ...running.turn!, cur: '' } },
      { ...running, back: good },
      { ...last, turn: { ...last.turn!, last: null } },
      { ...last, turn: { ...last.turn!, cur: 'інше' } },
      { ...good, cfg: { ...good.cfg, sec: 10 } },
      { ...good, cfg: { ...good.cfg, levels: [] } },
    ];
    bad.forEach((b, i) => expect(parseGame(b), `#${i}`).toBeNull());
  });

  it('setup falls back field by field and repairs names', () => {
    expect(parseSetup(7)).toBeNull();
    const s = parseSetup({ teams: ['Їжаки', 'їжаки', '', 5, 'Дуже довга назва команди'], levels: ['hard', 'x'], sec: 5, target: 30, penalty: 'так', lastWord: 'own' })!;
    expect(s.teams.length).toBe(5);
    expect(new Set(s.teams.map((x) => x.toLocaleLowerCase('uk'))).size).toBe(5);
    expect(s.teams.every((x) => x.length > 0 && [...x].length <= TEAM_NAME_MAX)).toBe(true);
    expect(s).toMatchObject({ levels: ['hard'], sec: 60, target: 30, penalty: true, lastWord: 'own' });
    // Before 1.7 it was a yes or a no.
    expect(parseSetup({ lastForAll: false })!.lastWord).toBe('off');
    expect(parseSetup({ lastForAll: true })!.lastWord).toBe('all');
    expect(parseSetup({ lastWord: 'x', lastForAll: false })!.lastWord).toBe('all');
    const { lastWord: _, ...cfg } = CFG;
    const old = JSON.parse(JSON.stringify(game())) as Game;
    expect(parseGame({ ...old, cfg: { ...cfg, lastForAll: false } })!.cfg).toEqual({ ...CFG, lastWord: 'off' });
    expect(parseGame({ ...old, cfg })).toBeNull();
    expect(parseGame({ ...old, cfg: { ...cfg, lastWord: 'x' } })).toBeNull();
    expect(parseSetup({ teams: ['одна'], levels: [] })).toMatchObject({ levels: ['easy', 'normal'], target: 'auto' });
  });

  it('the memory of shown words survives odd values', () => {
    expect(parseSeen({ easy: ['а', 3, 'а', ''], normal: 'x', hard: { b: 'AA==', r: [] } })).toEqual({ easy: ['а'], hard: { b: 'AA==', r: [] } });
    expect(parseSeen([])).toBeNull();
  });
});

describe('drawing words', () => {
  const words: Words = {
    easy: Array.from({ length: 12 }, (_, i) => `л${i}`),
    normal: Array.from({ length: 9 }, (_, i) => `з${i}`),
    hard: ['с0', 'с1'],
  };

  it('levels alternate, shifted by the circle, the same for every team', () => {
    const row = (round: number) => [0, 1, 2, 3].map((k) => levelAt(['normal', 'easy'], round, k));
    expect(row(1)).toEqual(['easy', 'normal', 'easy', 'normal']);
    expect(row(2)).toEqual(['normal', 'easy', 'normal', 'easy']);
    expect(levelAt(['hard'], 5, 3)).toBe('hard');
  });

  const none = () => openSeen(null, words);

  it('nothing repeats while the level has something new; words that were only shown stay new', () => {
    const seen = none();
    const rng = lcg(5);
    const got: string[] = [];
    for (let i = 0; i < 10; i++) {
      const w = drawWord(words, seen, 'easy', [], rng);
      playedWord(words, seen, w);
      got.push(w);
    }
    expect(new Set(got).size).toBe(10);
    // Shown and put away, whatever the number of times: nothing is used up.
    for (let i = 0; i < 50; i++) drawWord(words, seen, 'normal', [], rng);
    expect(seen.normal.used).toBe(0);
  });

  it('never repeats a word within a turn while there is another, nor one that begins like it', () => {
    const seen = none();
    for (const w of words.hard) playedWord(words, seen, w);
    for (let s = 1; s < 60; s++) expect(drawWord(words, seen, 'hard', ['с0'], lcg(s))).toBe('с1');
    // Two words, both already in this turn: a repeat beats a dead end.
    expect(['с0', 'с1']).toContain(drawWord(words, none(), 'hard', ['с0', 'с1']));
    const alike: Words = { ...words, easy: ['гойдалка', 'гойдатися', 'кіт'] };
    for (let s = 1; s < 60; s++) expect(drawWord(alike, openSeen(null, alike), 'easy', ['гойдалка'], lcg(s))).toBe('кіт');
  });

  it('the memory is stored as numbers, and the words of 1.6 are taken over', () => {
    const seen = openSeen(parseSeen({ easy: ['л1', 'старе', 'л2', 'л1'], normal: 'x', hard: ['с0'] }), words);
    expect([seen.easy.recent, seen.easy.used, seen.normal.used, seen.hard.used]).toEqual([[1, 2], 2, 0, 1]);
    expect(openSeen(parseSeen(JSON.parse(JSON.stringify(packSeen(seen)))), words)).toEqual(seen);
    playedWord(words, seen, 'немає');
    expect(seen.easy.used + seen.normal.used + seen.hard.used).toBe(3);
  });

  it('a list file is a word per line', () => {
    expect(parseWords('кіт\r\nпес\r\n')).toEqual(['кіт', 'пес']);
    expect(parseWords('кіт\nкіт у мішку\n')).toEqual(['кіт', 'кіт у мішку']);
  });
});

describe('the words of a game', () => {
  const boot = (raw: Record<string, string>) => {
    const map = new Map(Object.entries(raw));
    store.bootTlumach(map, (key, parse) => (map.has(key) ? parse(JSON.parse(map.get(key)!)) : null));
  };
  const total = () => {
    const s = store.memory();
    return s ? s.easy.used + s.normal.used + s.hard.used : -1;
  };
  beforeEach(async () => {
    store.resetTlumach();
    await store.loadWords();
    vi.useFakeTimers();
    vi.stubGlobal('document', { visibilityState: 'visible' });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    boot({});
  });
  const pass = (ms: number) => {
    for (let t = 0; t < ms; t += 100) {
      vi.advanceTimersByTime(100);
      store.tick();
    }
  };

  it('a word counts once it is answered or explained to the end, not when it appears', () => {
    boot({});
    store.newGame();
    expect(total()).toBe(0);
    store.startTurn();
    pass(1000);
    expect(total()).toBe(0);
    store.give('ok');
    expect(total()).toBe(1);
    pass(1000);
    store.give('skip');
    expect(total()).toBe(2);
    // The third is on the screen when the app goes away: still new.
    pass(1000);
    store.pause();
    store.endGame();
    expect(total()).toBe(2);
    store.newGame();
    store.startTurn();
    pass(61_000);
    expect(store.play.value!.phase).toBe('last');
    expect(total()).toBe(3);
  });

  it('the installed app remembers, a visit in a browser does not', () => {
    const write = vi.spyOn(storage, 'schedule');
    const keys = () => write.mock.calls.filter(([k]) => k === 'tlumach:seen').map(([, get]) => get());
    boot({ 'tlumach:seen': JSON.stringify({ easy: ['кіт'] }) });
    expect(total()).toBe(0);
    // What an earlier version left there is cleared away.
    expect(keys()).toEqual([undefined]);
    store.newGame();
    store.startTurn();
    pass(1000);
    store.give('ok');
    expect(keys()).toHaveLength(1);

    write.mockClear();
    vi.stubGlobal('window', { Capacitor: { isNativePlatform: () => true } });
    boot({ 'tlumach:seen': JSON.stringify({ easy: ['кіт'] }) });
    expect(total()).toBe(1);
    store.newGame();
    store.startTurn();
    pass(1000);
    store.give('ok');
    expect(total()).toBe(2);
    expect(keys()).toHaveLength(1);
    expect(parseSeen(JSON.parse(JSON.stringify(keys()[0])))).not.toBeNull();
    write.mockRestore();
  });
});

describe('team names', () => {
  it('are short, distinct and always there', () => {
    expect(new Set(TEAM_NAMES).size).toBe(TEAM_NAMES.length);
    expect(TEAM_NAMES.every((x) => [...x].length <= 10)).toBe(true);
    const six = randomNames(6);
    expect(new Set(six).size).toBe(6);
    expect(randomNames(6, six).some((x) => six.includes(x))).toBe(false);
    expect(resizeTeams(six, 3)).toEqual(six.slice(0, 3));
    expect(new Set(resizeTeams(six.slice(0, 2), 6)).size).toBe(6);
  });

  it('«Інші назви» replaces our names and keeps the ones written by hand', () => {
    const next = redrawNames(['Їжаки', 'Мамині пиріжки', 'Комети']);
    expect(next[1]).toBe('Мамині пиріжки');
    expect(TEAM_NAMES).toContain(next[0]);
    expect(next).not.toContain('Їжаки');
    expect(next).not.toContain('Комети');
    expect(new Set(next).size).toBe(3);
    expect(canRedraw(['Мамині пиріжки', 'Тато'])).toBe(false);
  });

  it('a repeated name gets a number that still fits; an empty one a new name', () => {
    expect(renameTeam(['Їжаки', 'Комети'], 1, '  їжаки ')).toEqual(['Їжаки', 'їжаки 2']);
    expect(renameTeam(['Чотирнадцять!!', 'Б', 'Чотирнадцять 2'], 1, 'Чотирнадцять!!')[1]).toBe('Чотирнадцять 3');
    const n = renameTeam(['Їжаки', 'Комети'], 1, '   ');
    expect(TEAM_NAMES).toContain(n[1]);
    expect(n[1]).not.toBe('Їжаки');
  });
});

describe('word lint', () => {
  it('accepts what the lists are made of and refuses the rest', () => {
    for (const ok of ['кавун', 'м’яч', 'кіт у мішку', 'дрес-код', 'ґудзик']) expect(wordProblems(ok), ok).toEqual([]);
    for (const bad of ['Кавун', "м'яч", 'wifi', 'кіт  у', ' кіт', '', 'а', 'надзвичайнийший', 'пістолет', 'рак', 7]) expect(wordProblems(bad).length, String(bad)).toBeGreaterThan(0);
  });
  it('sees words that give each other away', () => {
    expect(sameStart('гойдалка', 'гойдатися')).toBe(true);
    expect(sameStart('кіт', 'кита')).toBe(false);
    expect(sameStart('крокодил', 'крокодилячі сльози')).toBe(false);
  });
});
