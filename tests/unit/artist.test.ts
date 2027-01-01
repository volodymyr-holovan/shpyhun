/** «Зайвий художник» (docs/concepts/13-artist.md): the rules, the line, the pencils and what is stored. */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  finish as finishDrawing, mayFinish, 
  addLine,
  autoLaps,
  autoOdd,
  backToTalk,
  callVote,
  clampOdd,
  createGame,
  dealNext,
  drawerNow,
  EMPTY_HISTORY,
  linesInAll,
  looksAgain,
  maxOdd,
  MAX_PLAYERS,
  MIN_PLAYERS,
  openAnswer,
  recordCheck,
  recordOpen,
  renameSeat,
  skipTurn,
  takeBack,
  turnOrder,
  widest,
  type Game,
  type History,
} from '../../src/games/artist/logic/engine';
import { finish, lengthOf, lineAt, MAX_POINTS, pathOf, place, SIDE, simplify } from '../../src/core/logic/line';
import { DEFAULT_SETUP, parseGame, parseHistory, parseSeen, parseSetup } from '../../src/games/artist/logic/persist';
import { PAPER, PENCILS } from '../../src/games/artist/logic/pencils';
import { allThemes, themesOn } from '../../src/games/artist/logic/themes';
import { subjectProblems } from '../../src/games/artist/content/lint';
import * as store from '../../src/games/artist/state/store';
import { written } from '../../src/core/state/seats';
import { wakeAll } from '../../src/games/registry';
import { bootApp, resetApp } from '../../src/boot';

const THEMES = allThemes.value;

const NOW = 1_800_000_000_000;
const names = (n: number) => Array.from({ length: n }, (_, i) => `П${i + 1}`);
/** Numbers one after another, so every draw can be repeated. */
function seeded(seed = 1): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return (x ^ (x >>> 14)) >>> 0;
  };
}
const make = (n = 5, cfg: { odd?: number; laps?: number } = {}, history: History = EMPTY_HISTORY, seed = 1) =>
  createGame({ players: names(n), odd: cfg.odd ?? 1, laps: cfg.laps ?? 2, themes: THEMES }, history, NOW, seeded(seed));
const dealt = (g: Game): Game => {
  while (g.phase === 'deal') g = dealNext(recordOpen(g, g.dealIdx));
  return g;
};
const LINE = [100, 100, 300, 300];
const drawn = (g: Game): Game => {
  g = dealt(g);
  while (g.phase === 'draw') g = addLine(g, LINE);
  return g;
};

describe('the talk before the last line', () => {
  it('everybody has drawn one, and a line can still be taken back', () => {
    let g: Game = { ...make(4).game, phase: 'draw' };
    for (let k = 0; k < 4; k++) {
      expect([mayFinish(g), finishDrawing(g)]).toEqual([false, g]);
      g = addLine(g, [[1, 1], [2, 2]] as never);
    }
    const talk = finishDrawing(g);
    expect(talk).toMatchObject({ phase: 'talk', lines: g.lines });
    expect(takeBack(talk)).toMatchObject({ phase: 'draw', lines: g.lines.slice(0, -1) });
  });
});

describe('the numbers', () => {
  it('those who know are at least two to one, and a small table draws more', () => {
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      expect(maxOdd(n)).toBeGreaterThanOrEqual(1);
      expect(n - maxOdd(n)).toBeGreaterThanOrEqual(2 * maxOdd(n));
      expect(autoOdd(n)).toBeLessThanOrEqual(maxOdd(n));
      expect(n * autoLaps(n)).toBeGreaterThanOrEqual(9);
    }
    expect([autoOdd(8), autoOdd(9)]).toEqual([1, 2]);
    expect([clampOdd(9, 5), clampOdd(0, 12), clampOdd(NaN, 12)]).toEqual([1, 1, 1]);
  });
});

describe('a new round', () => {
  it('deals the subject of one theme, and as many odd ones as asked', () => {
    for (let seed = 1; seed < 60; seed++) {
      const { game: g } = make(12, { odd: 3 }, EMPTY_HISTORY, seed);
      const theme = THEMES.find((x) => x.name === g.theme)!;
      expect(theme.words).toContain(g.word);
      expect(theme.words).toEqual(expect.arrayContaining(g.texts));
      expect(new Set(g.odd).size).toBe(3);
      expect(g.phase).toBe('deal');
    }
  });

  it('an odd one starts half as often, but does start', () => {
    let odd = 0;
    const rounds = 4000;
    for (let seed = 1; seed <= rounds; seed++) {
      const { game: g } = make(5, {}, EMPTY_HISTORY, seed);
      if (g.odd.includes(g.first)) odd++;
    }
    // One of five: 0.5 / 4.5.
    expect(odd / rounds).toBeGreaterThan(0.08);
    expect(odd / rounds).toBeLessThan(0.145);
  });

  it('whoever was odd in the last round is so again less often', () => {
    let h = EMPTY_HISTORY;
    let again = 0;
    for (let i = 1; i <= 120; i++) {
      const before = h.oddRounds[0]?.[0];
      h = make(6, {}, h, i * 7919).history;
      if (h.oddRounds[0]![0] === before) again++;
    }
    expect(again).toBeLessThan(28);
    expect(h.oddRounds).toHaveLength(2);
  });

  it('the cards of a theme have one size: it is worked out from its widest subjects', () => {
    const g = make().game;
    const theme = THEMES.find((x) => x.id === g.themeId)!;
    expect([theme.words[g.at], theme.words.length]).toEqual([g.word, g.of]);
    expect(g.texts).toEqual(widest(theme.words));
    for (const x of THEMES) {
      const w = widest(x.words);
      expect(w.length).toBeLessThanOrEqual(24);
      expect(Math.max(...w.map((s) => s.length))).toBe(Math.max(...x.words.map((s) => s.length)));
    }
  });
});

describe('the phases', () => {
  it('nobody skips a card, and the last one opens the sheet', () => {
    let g = make(3).game;
    expect(dealNext(g)).toBe(g);
    g = recordOpen(g, 1);
    expect(g.opens).toEqual([0, 0, 0]);
    g = dealNext(recordOpen(g, 0));
    expect(g.dealIdx).toBe(1);
    g = dealt(g);
    expect(g.phase).toBe('draw');
    expect(drawerNow(g)).toBe(g.first);
  });

  it('a name is written before the card is opened, and stays unique', () => {
    let g = make(3).game;
    g = renameSeat(g, 0, 'п2');
    expect(g.players[0]).toBe('п2 2');
    expect(renameSeat(g, 1, 'Оля')).toBe(g);
    g = recordOpen(g, 0);
    expect(renameSeat(g, 0, 'Оля')).toBe(g);
  });

  it('everybody draws in turn, as many times as agreed', () => {
    let g = dealt(make(5, { laps: 3 }).game);
    const who: number[] = [];
    while (g.phase === 'draw') {
      who.push(drawerNow(g)!);
      g = addLine(g, LINE);
    }
    expect(who).toHaveLength(15);
    expect(who.slice(0, 5)).toEqual(turnOrder(g));
    expect(who.slice(5, 10)).toEqual(who.slice(0, 5));
    expect(g.phase).toBe('talk');
    expect(drawerNow(g)).toBeNull();
    expect(addLine(g, LINE)).toBe(g);
  });

  it('a line can be taken back, also out of the talk; a turn can be skipped', () => {
    let g = dealt(make(4, { laps: 1 }).game);
    expect(takeBack(g)).toBe(g);
    g = skipTurn(addLine(g, LINE));
    expect(g.lines).toEqual([LINE, []]);
    g = takeBack(g);
    expect(g.lines).toEqual([LINE]);
    g = drawn(g);
    g = takeBack(g);
    expect([g.phase, g.lines.length]).toEqual(['draw', 3]);
  });

  it('the answers open in any order, and only a closed vote goes back to the talk', () => {
    const talk = drawn(make().game);
    const vote = callVote(talk);
    expect(backToTalk(vote).phase).toBe('talk');
    for (const [a, b] of [['odd', 'word'], ['word', 'odd']] as const) {
      const one = openAnswer(vote, a);
      expect([one.shownOdd, one.shownWord, one.phase]).toEqual([a === 'odd', a === 'word', 'vote']);
      expect(backToTalk(one)).toBe(one);
      expect(openAnswer(one, b).phase).toBe('end');
    }
    expect(openAnswer(talk, 'odd')).toBe(talk);
    expect(takeBack(vote)).toBe(vote);
  });

  it('second looks are counted in public', () => {
    let g = make(3).game;
    g = dealt(recordOpen(recordOpen(g, 0), 0));
    // The deal opened the first card a third time on its way.
    expect(looksAgain(g)).toEqual([{ name: 'П1', count: 2 }]);
    g = recordCheck(g, 2);
    expect(looksAgain(g).at(-1)).toEqual({ name: 'П3', count: 1 });
    expect(recordCheck(g, 7)).toBe(g);
  });
});

describe('the line', () => {
  it('a place on the screen becomes a place on the sheet, never outside it', () => {
    const box = { left: 20, top: 100, width: 300, height: 300 };
    expect(place(20, 100, box)).toEqual([0, 0]);
    expect(place(170, 250, box)).toEqual([500, 500]);
    expect(place(-50, 9999, box)).toEqual([0, SIDE]);
  });

  it('keeps the shape and drops the points that do not change it', () => {
    const straight = Array.from({ length: 200 }, (_, i) => [i * 5, i * 5]).flat();
    expect(simplify(straight)).toEqual([0, 0, 995, 995]);
    const circle = Array.from({ length: 400 }, (_, i) => [Math.round(500 + 400 * Math.cos(i / 63.7)), Math.round(500 + 400 * Math.sin(i / 63.7))]).flat();
    const thin = simplify(circle);
    expect(thin.length).toBeLessThan(140);
    expect(Math.abs(lengthOf(thin) - lengthOf(circle)) / lengthOf(circle)).toBeLessThan(0.02);
    expect(thin.slice(0, 2)).toEqual(circle.slice(0, 2));
    expect(thin.slice(-2)).toEqual(circle.slice(-2));
  });

  it('a long scribble fits the cap, fast', () => {
    const rng = seeded(5);
    const scribble = Array.from({ length: 12000 }, () => rng() % (SIDE + 1));
    const at = performance.now();
    const line = finish(scribble)!;
    expect(line.length / 2).toBeLessThanOrEqual(MAX_POINTS);
    expect(performance.now() - at).toBeLessThan(1000);
  });

  it('a brush of the hand is not a line', () => {
    expect(finish([])).toBeNull();
    expect(finish([500, 500])).toBeNull();
    expect(finish([500, 500, 510, 510])).toBeNull();
    expect(finish([500, 500, 540, 500])).toEqual([500, 500, 540, 500]);
  });

  it('is drawn from its first point to its last', () => {
    expect(pathOf([])).toBe('');
    expect(pathOf([10, 20, 30, 40])).toBe('M10 20L30 40');
    expect(pathOf([0, 0, 100, 0, 100, 100])).toBe('M0 0Q100 0 100 50L100 100');
  });

  it('a tap finds the nearest line, the upper one of two', () => {
    const lines = [[0, 100, 1000, 100], [], [0, 500, 1000, 500], [500, 0, 500, 1000]];
    expect(lineAt(lines, 200, 130)).toBe(0);
    expect(lineAt(lines, 500, 500)).toBe(3);
    expect(lineAt(lines, 200, 300)).toBeNull();
  });
});

/* ─────────────────────────── The pencils ─────────────────────────── */

type Triple = [number, number, number];
const linear = (h: string): Triple =>
  [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as Triple;
const luminance = (h: string): number => {
  const [r, g, b] = linear(h);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
function lab(h: string): Triple {
  const [r, g, b] = linear(h);
  const f = (v: number) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
/** CIEDE2000: how far apart two colours look. */
function distance(one: string, two: string): number {
  const rad = Math.PI / 180;
  const [l1, a1, b1] = lab(one);
  const [l2, a2, b2] = lab(two);
  const mean = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2;
  const g = 0.5 * (1 - Math.sqrt(mean ** 7 / (mean ** 7 + 25 ** 7)));
  const c1 = Math.hypot(a1 * (1 + g), b1);
  const c2 = Math.hypot(a2 * (1 + g), b2);
  const h1 = (Math.atan2(b1, a1 * (1 + g)) / rad + 360) % 360;
  const h2 = (Math.atan2(b2, a2 * (1 + g)) / rad + 360) % 360;
  let dh = h2 - h1;
  if (dh > 180) dh -= 360;
  if (dh < -180) dh += 360;
  const dH = 2 * Math.sqrt(c1 * c2) * Math.sin((dh / 2) * rad);
  const l = (l1 + l2) / 2;
  const c = (c1 + c2) / 2;
  const h = Math.abs(h1 - h2) <= 180 ? (h1 + h2) / 2 : (h1 + h2 + 360) / 2;
  const t = 1 - 0.17 * Math.cos((h - 30) * rad) + 0.24 * Math.cos(2 * h * rad) + 0.32 * Math.cos((3 * h + 6) * rad) - 0.2 * Math.cos((4 * h - 63) * rad);
  const sl = 1 + (0.015 * (l - 50) ** 2) / Math.sqrt(20 + (l - 50) ** 2);
  const sc = 1 + 0.045 * c;
  const sh = 1 + 0.015 * c * t;
  const turn = -2 * Math.sqrt(c ** 7 / (c ** 7 + 25 ** 7)) * Math.sin(60 * Math.exp(-(((h - 275) / 25) ** 2)) * rad);
  return Math.sqrt(((l2 - l1) / sl) ** 2 + ((c2 - c1) / sc) ** 2 + (dH / sh) ** 2 + turn * ((c2 - c1) / sc) * (dH / sh));
}

describe('the pencils', () => {
  it('there is one for everybody, and it can be seen on paper', () => {
    expect(PENCILS).toHaveLength(MAX_PLAYERS);
    for (const p of PENCILS) expect((luminance(PAPER) + 0.05) / (luminance(p) + 0.05), p).toBeGreaterThanOrEqual(3);
  });
  it('no two can be taken for one another, least of all the first six', () => {
    PENCILS.forEach((a, i) => {
      for (const b of PENCILS.slice(i + 1)) expect(distance(a, b), `${a} ${b}`).toBeGreaterThan(PENCILS.indexOf(b) < 6 ? 22 : 18);
    });
  });
});

/* ─────────────────────────── The subjects ─────────────────────────── */

describe('the subjects', () => {
  it('follow the rules, each in one theme', () => {
    const all = THEMES.flatMap((x) => x.words);
    expect(new Set(all.map((w) => w.toLocaleLowerCase('uk'))).size).toBe(all.length);
    for (const w of all) expect(subjectProblems(w), w).toEqual([]);
  });
  it('a bad one is caught', () => {
    for (const bad of [7, 'слон', 'Elephant', "М'яч", 'Дуже велика синя машина', 'Мікрохвильоподібне']) expect(subjectProblems(bad).length, String(bad)).toBeGreaterThan(0);
  });
  it('some theme is always on', () => {
    expect(themesOn([])).toHaveLength(THEMES.length);
    expect(themesOn(['food', 'nope'])).toHaveLength(THEMES.length - 1);
    expect(themesOn(THEMES.map((x) => x.id))).toHaveLength(THEMES.length);
  });
});

/* ─────────────────────────── What is stored ─────────────────────────── */

describe('stored values', () => {
  const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

  it('a game survives storage in every phase', () => {
    const start = make(5).game;
    const talk = drawn(start);
    const vote = callVote(talk);
    for (const g of [start, dealNext(recordOpen(start, 0)), dealt(start), skipTurn(addLine(dealt(start), LINE)), recordCheck(talk, 1), openAnswer(vote, 'word'), openAnswer(openAnswer(vote, 'word'), 'odd')]) expect(parseGame(copy(g), NOW + 1000)).toEqual(g);
  });

  it('an old, damaged or impossible game is dropped whole', () => {
    const g = addLine(dealt(make(5).game), LINE);
    const bad: Record<string, unknown>[] = [
      { v: 2 },
      { players: ['a', 'b'] },
      { players: [...names(4), 'П1'] },
      { odd: [] },
      { odd: [9] },
      { odd: [1, 1] },
      { word: '' },
      { themeId: 'Їжа' },
      { at: 9999 },
      { of: 0 },
      { texts: [] },
      { texts: 'x' },
      { laps: 0 },
      { first: 5 },
      { dealIdx: -1 },
      { opens: [1, 1] },
      { checks: null },
      { lines: [[1]] },
      { lines: [[0, 5000]] },
      { lines: [['0', 1]] },
      { lines: Array.from({ length: 11 }, () => LINE) },
      { lines: [Array.from({ length: MAX_POINTS * 2 + 2 }, () => 1)] },
      { phase: 'talk' },
      { phase: 'deal' },
      { phase: 'x' },
      { createdAt: NOW - 13 * 3600_000 },
      { createdAt: NOW + 3600_000 },
    ];
    expect(parseGame(copy(g), NOW)).toEqual(g);
    for (const patch of bad) expect(parseGame({ ...copy(g), ...patch }, NOW), JSON.stringify(patch).slice(0, 60)).toBeNull();
    for (const junk of [null, 3, 'x', [], {}]) expect(parseGame(junk, NOW)).toBeNull();
    // Both answers open is the end: a vote like that would have no way on.
    expect(parseGame({ ...copy(callVote(drawn(make(5).game))), shownOdd: true, shownWord: true }, NOW)?.phase).toBe('end');
  });

  it('a setup and a history are repaired field by field', () => {
    expect(parseSetup({})).toEqual(DEFAULT_SETUP);
    expect(parseSetup({ count: 99, odd: 9, laps: 7, off: ['food', 3, 'ЇЖА', 'x'.repeat(40)], useNames: 'yes' })).toEqual({ useNames: false, count: MAX_PLAYERS, odd: maxOdd(MAX_PLAYERS), laps: 3, off: ['food'] });
    expect(parseSetup([])).toBeNull();
    expect(parseHistory({ oddRounds: [['Оля'], 'x', ['a']], lastFirst: 7 })).toEqual({ oddRounds: [['Оля'], []], lastFirst: null });
    expect(parseSeen({ food: { b: 'AA==', r: [] }, 'ЇЖА': { b: 'AA==' }, home: 7 })).toEqual({ food: { b: 'AA==', r: [] } });
    expect(parseSeen([])).toBeNull();
  });
});

describe('the store', () => {
  beforeEach(async () => {
    await bootApp();
    await wakeAll();
    await resetApp();
    written.value = [];
  });

  it('deals to the seats, and a written name stays for the next round', () => {
    store.setCount(4);
    expect(store.startGame(THEMES)).toBe(true);
    const g = store.game.value!;
    expect(g.players).toEqual(['Гравець 1', 'Гравець 2', 'Гравець 3', 'Гравець 4']);
    expect(linesInAll(g)).toBe(12);
    store.nameSeat(0, 'Оля');
    expect(store.game.value!.players[0]).toBe('Оля');
    if (g.odd[0] === 0) expect(store.history.value.oddRounds[0]).toEqual(['Оля']);
    store.startGame(THEMES);
    expect(store.game.value!.players[0]).toBe('Оля');
    expect(store.hasUnfinished()).toBe(true);
    store.endGame();
    expect(store.hasUnfinished()).toBe(false);
  });

  it('a subject is used up when the drawing begins, not when some have seen their card', () => {
    const used = () => [...store.memory().values()].reduce((n, d) => n + d.used, 0);
    store.setCount(3);
    store.startGame(THEMES);
    store.step((g) => dealNext(recordOpen(g, 0)));
    store.step((g) => dealNext(recordOpen(g, 1)));
    store.endGame();
    expect(used()).toBe(0);
    store.startGame(THEMES);
    for (const i of [0, 1, 2]) store.step((g) => dealNext(recordOpen(g, i)));
    expect(store.game.value!.phase).toBe('draw');
    expect(used()).toBe(1);
    // Every subject comes once before the first returns.
    const words = new Set<string>();
    for (let k = 0; k < 150; k++) {
      store.startGame(THEMES);
      for (const i of [0, 1, 2]) store.step((g) => dealNext(recordOpen(g, i)));
      words.add(store.game.value!.word);
    }
    expect(words.size).toBeGreaterThan(145);
  });

  it('too many odd ones for a smaller table are clamped, the choice is kept', () => {
    store.setCount(12);
    store.patchSetup({ odd: 3 });
    expect(store.oddNow.value).toBe(3);
    store.setCount(5);
    expect([store.oddNow.value, store.setup.value.odd]).toEqual([1, 3]);
  });
});
