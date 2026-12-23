import { describe, expect, it } from 'vitest';
import {
  answer,
  autoTarget,
  commit,
  cover,
  createGame,
  finish,
  LAST_MS,
  lastTakers,
  leaders,
  mark,
  NOBODY,
  rematch,
  start,
  standings,
  takeLast,
  teamNow,
  timeUp,
  turnTotal,
  turnWords,
  uncommit,
  uncover,
  unequal,
  winner,
  type Config,
  type Game,
} from '../../src/games/tlumach/logic/engine';
import { parseGame, parseSeen, parseSetup } from '../../src/games/tlumach/logic/persist';
import { drawWord, emptySeen, levelAt, markSeen, pruneSeen, returnWord, type Words } from '../../src/games/tlumach/logic/words';
import { randomNames, renameTeam, resizeTeams, TEAM_NAME_MAX, TEAM_NAMES } from '../../src/games/tlumach/logic/names';
import { sameStart, wordProblems } from '../../src/games/tlumach/content/lint';

const CFG: Config = { sec: 60, target: 20, penalty: true, lastForAll: true, levels: ['easy', 'normal'] };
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
    const t = start(game(2, { lastForAll: false }), maker());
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

  it('without the penalty a word is worth one or nothing', () => {
    let g = review({ penalty: false });
    expect(turnTotal(g)).toBe(1);
    g = mark(g, 0);
    expect(turnTotal(g)).toBe(0);
    g = mark(g, 0);
    expect(turnTotal(g)).toBe(1);
  });

  it('a late word is never counted as skipped', () => {
    let g = review({ lastForAll: false });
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

  it('«Завершити зараз» works from every phase and never names a winner', () => {
    const w = maker();
    const ready = turn(game(), 3);
    const running = answer(start(ready, w), 'ok', 50_000, w);
    const last = timeUp(running, 5000);
    const review = takeLast(last, 1);
    expect(finish(game())).toMatchObject({ phase: 'end', early: true, scores: [0, 0] });
    for (const [g, scores] of [
      [ready, [3, 0]],
      [running, [3, 0]],
      [last, [3, 0]],
    ] as const) {
      const e = finish(g);
      expect(e).toMatchObject({ phase: 'end', early: true, turn: null, scores });
      expect(winner(e)).toBeNull();
      expect(unequal(e)).toBe(true);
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

describe('random games', () => {
  it('keep every promise: equal turns, scores that add up and never fall, the winner on top, a clean reload at any step', () => {
    for (let seed = 1; seed <= 120; seed++) {
      const rnd = lcg(seed);
      const pick = (n: number) => rnd() % n;
      const w = maker();
      const n = 2 + pick(5);
      let g = game(n, { target: [20, 30][pick(2)]!, penalty: pick(4) > 0, lastForAll: pick(3) > 0, sec: 60 }, pick(n));
      const turns = new Array<number>(n).fill(0);
      let steps = 0;
      while (g.phase !== 'end') {
        expect(++steps).toBeLessThan(20_000);
        // The stored form is always accepted and unchanged.
        expect(parseGame(JSON.parse(JSON.stringify(g)))).toEqual(g);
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
    const s = parseSetup({ teams: ['Їжаки', 'їжаки', '', 5, 'Дуже довга назва команди'], levels: ['hard', 'x'], sec: 5, target: 30, penalty: 'так', lastForAll: false })!;
    expect(s.teams.length).toBe(5);
    expect(new Set(s.teams.map((x) => x.toLocaleLowerCase('uk'))).size).toBe(5);
    expect(s.teams.every((x) => x.length > 0 && [...x].length <= TEAM_NAME_MAX)).toBe(true);
    expect(s).toMatchObject({ levels: ['hard'], sec: 60, target: 30, penalty: true, lastForAll: false });
    expect(parseSetup({ teams: ['одна'], levels: [] })).toMatchObject({ levels: ['easy', 'normal'], target: 'auto' });
  });

  it('the memory of shown words survives odd values', () => {
    expect(parseSeen({ easy: ['а', 3, 'а', ''], normal: 'x' })).toEqual({ easy: ['а'], normal: [], hard: [] });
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

  it('nothing repeats until the level runs out; then the older half returns first', () => {
    let seen = emptySeen();
    const rng = lcg(5);
    const got: string[] = [];
    for (let i = 0; i < 12; i++) {
      const r = drawWord(words, seen, 'easy', [], rng);
      seen = r.seen;
      got.push(r.word);
    }
    expect(new Set(got).size).toBe(12);
    const r = drawWord(words, seen, 'easy', [], rng);
    expect(got.slice(0, 6)).toContain(r.word);
    expect(r.seen.easy.length).toBe(7);
    expect(r.seen.easy.at(-1)).toBe(r.word);
  });

  it('never repeats a word within a turn while there is another', () => {
    for (let s = 1; s < 60; s++) {
      const r = drawWord(words, { ...emptySeen(), hard: ['с0', 'с1'] }, 'hard', ['с0'], lcg(s));
      expect(r.word).toBe('с1');
    }
    // Two words, both already in this turn: a repeat beats a dead end.
    expect(['с0', 'с1']).toContain(drawWord(words, emptySeen(), 'hard', ['с0', 'с1']).word);
  });

  it('forgets removed words, returns a dropped one, remembers the running turn', () => {
    const seen = { easy: ['л1', 'старе', 'л2', 'л1'], normal: [], hard: ['с0'] };
    expect(pruneSeen(seen, words)).toEqual({ easy: ['л2', 'л1'], normal: [], hard: ['с0'] });
    expect(returnWord(seen, 'с0').hard).toEqual([]);
    expect(markSeen(emptySeen(), words, ['з3', 'немає', 'з3'])).toEqual({ easy: [], normal: ['з3'], hard: [] });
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
