/** «Зіпсований телефон» (docs/concepts/16-broken-telephone.md): the drawing as a string, the chain, the tasks and what is stored. */
import { beforeEach, describe, expect, it } from 'vitest';
import { newDeck, markUsed } from '../../src/core/logic/deck';
import { written } from '../../src/core/state/seats';
import { wakeAll } from '../../src/games/registry';
import { bootApp, resetApp } from '../../src/boot';
import { warHits } from '../../src/games/bunker/content/policy';
import { addStroke, CODE_MAX, isFull, PENS, readSketch, RUBBER, undoStroke, widthOf } from '../../src/games/telephone/logic/sketch';
import {
  finish, mayFinish,
  chainFor,
  createGame,
  drawingsOf,
  isLastTurn,
  lastWords,
  MAX_PLAYERS,
  MIN_PLAYERS,
  nextKind,
  pageAt,
  passOn,
  renameSeat,
  seatNow,
  showAgain,
  showNext,
  stepsFor,
  swapTask,
  type Game,
} from '../../src/games/telephone/logic/chain';
import { DEFAULT_SETUP, parseDraft, parseGame, parseSetup } from '../../src/games/telephone/logic/persist';
import { drawTask, lists, repeats } from '../../src/games/telephone/logic/tasks';
import { whatProblems, whoProblems, WHAT_MIN, WHO_MIN } from '../../src/games/telephone/content/lint';
import * as store from '../../src/games/telephone/state/store';

const NOW = 1_800_000_000_000;
const names = (n: number) => Array.from({ length: n }, (_, i) => `П${i + 1}`);
const PIC = addStroke('', 0, false, [100, 100, 300, 300]);
const make = (n = 5, first = 0): Game => createGame({ players: names(n), first, sec: 0, task: { text: 'Слон їсть піцу', at: [0, 0] } }, NOW, 't');
const work = (g: Game): string => (nextKind(g.links) === 'draw' ? PIC : `слова ${g.step}`);
const played = (g: Game): Game => {
  while (g.phase === 'turn') g = passOn(g, work(g));
  return g;
};
/** A line that wanders all over the sheet. */
const scribble = (points: number, seed = 1): number[] => Array.from({ length: points * 2 }, (_, i) => Math.round(500 + 499 * Math.sin((i + seed) * (i % 2 ? 1.7 : 2.3))));

describe('the show before everybody has had the phone', () => {
  it('needs something to compare, and then it is the same show', () => {
    const one = passOn(make(), PIC);
    expect([mayFinish(make()), mayFinish(one), finish(one)]).toEqual([false, false, one]);
    const two = passOn(one, 'слон');
    expect(finish(two)).toMatchObject({ phase: 'table', links: two.links });
    expect(parseGame(JSON.parse(JSON.stringify(finish(two))), NOW)).toEqual(finish(two));
  });
});

describe('a drawing as a string', () => {
  it('keeps every stroke: its pencil, its width and its place', () => {
    let code = addStroke('', 1, true, [0, 0, 1000, 1000, 1000, 0]);
    code = addStroke(code, RUBBER, false, [500, 504]);
    code = addStroke(code, 4, false, [200, 200, 240, 210, 290, 260]);
    expect(readSketch(code)).toEqual([
      { pen: 1, wide: true, points: [0, 0, 1000, 1000, 1000, 0] },
      { pen: RUBBER, wide: false, points: [500, 504] },
      { pen: 4, wide: false, points: [200, 200, 240, 212, 292, 260] },
    ]);
    expect(widthOf(RUBBER, true)).toBeGreaterThan(widthOf(0, true));
  });

  it('is never off the sheet and never off by more than half a step of the grid', () => {
    const raw = scribble(150);
    const [s] = readSketch(addStroke('', 0, false, raw))!;
    expect(s!.points.every((v) => v >= 0 && v <= 1000)).toBe(true);
    expect(Math.abs(s!.points[0]! - raw[0]!)).toBeLessThanOrEqual(2);
    expect(Math.abs(s!.points[s!.points.length - 1]! - raw[raw.length - 1]!)).toBeLessThanOrEqual(2);
  });

  it('takes back one stroke at a time', () => {
    const one = addStroke('', 0, false, [10, 10, 200, 200]);
    const two = addStroke(one, 3, false, [400, 400]);
    expect(undoStroke(two)).toBe(one);
    expect(undoStroke(one)).toBe('');
    expect(undoStroke('')).toBe('');
  });

  it('never grows over the limit: lines get simpler, and then the sheet is full', () => {
    let code = '';
    let n = 0;
    for (let k = 0; k < 2000; k++) {
      const next = addStroke(code, k % PENS.length, false, scribble(400, k));
      if (next === code) break;
      code = next;
      n++;
    }
    expect(code.length).toBeLessThanOrEqual(CODE_MAX);
    expect(isFull(code)).toBe(true);
    expect(n).toBeGreaterThan(20); // even with the wildest lines
    expect(readSketch(code)).toHaveLength(n);
  });

  it('a drawing with usual lines stays small', () => {
    let code = '';
    for (let k = 0; k < 40; k++) code = addStroke(code, 0, false, Array.from({ length: 60 }, (_, i) => (i % 2 ? 200 + 60 * Math.sin(i / 6) + k * 15 : 200 + i * 4)));
    expect(code.length).toBeLessThan(3000);
  });

  it('refuses what is not a drawing', () => {
    for (const bad of [null, 7, '', '.', 'AAAAA', 'A.', '<svg>.', 'ZAAAA.', 'AD7AA.', 'AAAAAA.', 'AAAAA_AAA.', PIC + PIC.slice(0, 3), 'A'.repeat(CODE_MAX + 5) + '.', `${PIC.slice(0, -1)}//.`]) expect(readSketch(bad)).toBeNull();
    // A step over the edge.
    expect(readSketch('AAAAAAA.')).toBeNull();
  });
});

describe('the chain', () => {
  it('goes once round the table: words are drawn, a drawing is put into words', () => {
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      const g = played(make(n, 2));
      expect(g.phase).toBe('table');
      expect(g.links.map((l) => l.kind)).toEqual(Array.from({ length: n }, (_, i) => (i % 2 ? 'say' : 'draw')));
      expect(g.links.map((l) => l.by)).toEqual(Array.from({ length: n }, (_, i) => (2 + i) % n));
    }
  });

  it('a skipped turn leaves nothing: the next one gets the same', () => {
    let g = passOn(make(), PIC);
    expect(nextKind(g.links)).toBe('say');
    g = passOn(g, null);
    expect([nextKind(g.links), g.step, seatNow(g)]).toEqual(['say', 2, 2]);
    g = passOn(g, 'Кіт');
    expect(nextKind(g.links)).toBe('draw');
  });

  it('nobody did anything: there is nothing to show', () => {
    let g = make(3);
    while (g.phase === 'turn') g = passOn(g, null);
    expect([g.phase, g.links.length]).toEqual(['end', 0]);
    expect(showAgain(g)).toBe(g);
  });

  it('another task only before the first work is handed over', () => {
    const other = { text: 'Кит спить', at: [3, 4] as [number, number] };
    expect(swapTask(make(), other)).toMatchObject({ task: 'Кит спить', at: [3, 4] });
    const g = passOn(make(), PIC);
    expect(swapTask(g, other)).toBe(g);
    expect(isLastTurn(make(3))).toBe(false);
  });

  it('the show opens one link at a time and never one ahead', () => {
    let g = showNext(played(make(5)));
    const seen: string[] = [];
    while (g.phase === 'show') {
      const p = pageAt(g.task, g.links, g.shown);
      seen.push([p.asked.text, p.drawing.by, p.said?.text ?? '–'].join(' | '));
      g = showNext(g);
    }
    expect(seen).toEqual(['Слон їсть піцу | 0 | –', 'Слон їсть піцу | 0 | слова 1', 'слова 1 | 2 | –', 'слова 1 | 2 | слова 3', 'слова 3 | 4 | –']);
    expect(g.phase).toBe('end');
    expect(lastWords(g.links)?.text).toBe('слова 3');
    expect(drawingsOf(g.links)).toHaveLength(3);
    expect(showAgain(g)).toMatchObject({ phase: 'show', shown: 1 });
  });

  it('a name written on a cover stays different from the others', () => {
    expect(renameSeat(make(3), 1, 'п1').players).toEqual(['П1', 'п1 2', 'П3']);
  });
});

describe('chains in a room', () => {
  it('everybody works at every step, nobody gets a chain twice, and from four on it ends in words', () => {
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      const steps = stepsFor(n);
      expect(steps).toBeLessThanOrEqual(n);
      if (n > 3) expect(steps % 2).toBe(0);
      const had = Array.from({ length: n }, () => new Set<number>());
      for (let s = 0; s < steps; s++) {
        const now = had.map((_, seat) => chainFor(seat, s, n));
        expect(new Set(now).size).toBe(n);
        now.forEach((c, seat) => had[seat]!.add(c));
        if (s === 0) expect(now).toEqual(had.map((_, seat) => seat));
      }
      expect(had.every((h) => h.size === steps)).toBe(true);
    }
  });
});

describe('the tasks', () => {
  it('are clean, many and different', () => {
    const { who, what } = lists.value;
    expect(who.length).toBeGreaterThanOrEqual(WHO_MIN);
    expect(what.length).toBeGreaterThanOrEqual(WHAT_MIN);
    expect(new Set(who).size).toBe(who.length);
    expect(new Set(what).size).toBe(what.length);
    expect(who.flatMap((w) => whoProblems(w).map((p) => `${w}: ${p}`))).toEqual([]);
    expect(what.flatMap((w) => whatProblems(w).map((p) => `${w}: ${p}`))).toEqual([]);
    expect([...who, ...what].flatMap(warHits)).toEqual([]);
  });

  it('nobody does something to themselves', () => {
    expect(repeats('Жирафа', 'фотографує жирафу')).toBe(true);
    expect(repeats('Дракон', 'керує літаком')).toBe(false);
    const l = { who: ['Жирафа'], what: ['фотографує жирафу', 'п’є чай'] };
    for (let i = 0; i < 20; i++) expect(drawTask(l, { who: newDeck(1), what: newDeck(2) }).text).toBe('Жирафа п’є чай');
  });

  it('a room gets different ones, and what was played does not come back soon', () => {
    const l = lists.value;
    const decks = { who: newDeck(l.who.length), what: newDeck(l.what.length) };
    const seen = new Set<string>();
    let again = 0;
    for (let round = 0; round < 8; round++) {
      const table: ReturnType<typeof drawTask>[] = [];
      for (let i = 0; i < MAX_PLAYERS; i++) table.push(drawTask(l, decks, table));
      expect(new Set(table.map((x) => x.at[0])).size).toBe(MAX_PLAYERS);
      expect(new Set(table.map((x) => x.at[1])).size).toBe(MAX_PLAYERS);
      for (const x of table) {
        if (seen.has(l.who[x.at[0]]!)) again++;
        seen.add(l.who[x.at[0]]!);
        markUsed(decks.who, x.at[0]);
        markUsed(decks.what, x.at[1]);
      }
    }
    // Once in a while the deck lets an old acquaintance back early (core/logic/deck.ts).
    expect(again).toBeLessThan(16);
  });

  it('a language may bring whole sentences', () => {
    const l = { who: ['A cat sleeps on the moon', 'A king washes the dishes'], what: [''] };
    const decks = { who: newDeck(2), what: newDeck(1) };
    const a = drawTask(l, decks);
    expect(l.who).toContain(a.text);
    expect(drawTask(l, decks, [a]).text).not.toBe(a.text);
  });
});

describe('what is stored', () => {
  const round = (g: unknown, now = NOW + 1000) => parseGame(JSON.parse(JSON.stringify(g)), now);
  it('a game survives a reload at every step', () => {
    let g = make(6, 3);
    const steps = [g];
    while (g.phase === 'turn') steps.push((g = passOn(g, g.step === 2 ? null : work(g))));
    while (g.phase !== 'end') steps.push((g = showNext(g)));
    for (const s of steps) expect(round(s)).toEqual(s);
  });
  it('a damaged or an old one is dropped', () => {
    const g = passOn(passOn(make(), PIC), 'Кіт');
    const bad: Record<string, unknown>[] = [
      { v: 2 },
      { players: names(2) },
      { players: ['а', 'а', 'б'] },
      { step: 9 },
      { step: 1 },
      { task: '' },
      { phase: 'show' },
      { phase: 'turn', step: 5 },
      { first: -1 },
      { at: [1] },
      { links: [{ by: 0, kind: 'say', text: 'Кіт' }] },
      { links: [{ by: 0, kind: 'draw', text: '<b>' }, g.links[1]] },
      { links: [g.links[0], { ...g.links[1], by: 0 }] },
      { links: [g.links[0], { ...g.links[1], by: 77 }] },
      { createdAt: NOW - 13 * 3_600_000 },
    ];
    for (const b of bad) expect([b, round({ ...g, ...b })]).toEqual([b, null]);
    for (const b of [null, [], 'x', 3]) expect(parseGame(b)).toBeNull();
  });
  it('the setup and the draft are cleaned', () => {
    expect(parseSetup({ count: 99, sec: 61, first: -4, useNames: 'x' })).toEqual({ ...DEFAULT_SETUP, count: MAX_PLAYERS, sec: 0, first: 0 });
    expect(parseDraft({ id: 't', step: 1, text: `Кіт\n${'а'.repeat(99)}`, used: -5, opened: 1 })).toEqual({ id: 't', step: 1, text: `Кіт ${'а'.repeat(56)}`, used: 0, opened: false });
    expect(parseDraft({ id: 't', step: 1, text: PIC, used: 5, opened: true })?.text).toBe(PIC);
    expect(parseDraft({ id: 't', step: '1', text: '' })).toBeNull();
  });
});

describe('the store', () => {
  beforeEach(async () => {
    await bootApp();
    await wakeAll();
    resetApp();
    written.value = [];
  });
  const begin = () => store.startGame(drawTask(lists.value, store.decksOf(lists.value)));

  it('somebody else begins every round', () => {
    store.setCount(3);
    const firsts: number[] = [];
    for (let r = 0; r < 4; r++) {
      expect(begin()).toBe(true);
      firsts.push(store.game.value!.first);
      while (store.game.value!.phase !== 'end') store.step((g) => (g.phase === 'turn' ? passOn(g, work(g)) : showNext(g)));
    }
    expect(firsts).toEqual([0, 1, 2, 0]);
    expect(store.hasUnfinished()).toBe(false);
  });

  it('the work waits under the cover and never moves to another turn', () => {
    begin();
    const g = store.game.value!;
    store.patchDraft(g, { text: PIC, opened: true });
    expect(store.draftOf(g)).toMatchObject({ text: PIC, opened: true });
    store.step((x) => passOn(x, PIC));
    expect(store.draftOf(store.game.value!)).toMatchObject({ text: '', opened: false, used: 0 });
    // A clock that stops late writes about a turn that is over.
    store.patchDraft(g, { used: 5 });
    expect(store.draftOf(store.game.value!).used).toBe(0);
  });

  it('a name on a cover stays for the next rounds', () => {
    store.setCount(4);
    begin();
    store.nameSeat(1, 'Оля');
    expect(store.game.value!.players[1]).toBe('Оля');
    begin();
    expect(store.game.value!.players[1]).toBe('Оля');
  });
});
