/** «Брехалище» (docs/concepts/22-fibs.md): its own rules, the nearness to the truth, the facts, what is stored, a room. What it shares with «17%» is tested in balderdash.test.ts. */
import { describe, expect, it } from 'vitest';
import { newDeck } from '../../src/core/logic/deck';
import { encodeMsg, MAX_BODY_BYTES } from '../../src/core/net/protocol';
import type { GameCtx, Pid, RoomState, View } from '../../src/core/net/types';
import { NAME_MAX } from '../../src/core/state/roster';
import { tooClose, type Known } from '../../src/games/fibs/logic/close';
import { BLANK, CATEGORIES, drawFact, factsOf, readFacts, type Fact } from '../../src/games/fibs/logic/facts';
import {
  APP, canSwap, circlesFor, createRound, finish, gains, isReal, LIE_MAX, LINES_MIN, MAX_PLAYERS, neat, next, OFFER, offers, orderOf, pick, pickerNow, reveal, swapFact, toOpen, totals, toVote, toWrite, TRUTH, turnOf, vote, voterNow, write, writerNow,
  type Round,
} from '../../src/games/fibs/logic/game';
import { parseGame, parseSetup, readFact } from '../../src/games/fibs/logic/persist';
import { EMPTY_ROOM, fibsRules, parseFibsRoom, roomKind, viewFor, type FibsRoom, type RoomGame } from '../../src/games/fibs/online/logic';

const fact = (i = 0, cat = 'animals'): Fact => ({ cat, at: i, of: 90, text: `Факт ${i} про ${BLANK}`, answer: `справжнє слово ${i}`, also: ['слово'], lies: ['кіт', 'пес', 'лис', 'їжак'] });
const round = (n = 5, circles = 1, first = 0, mix = 7): Round => createRound({ n, first, circles, mix });
const written = (g: Round, text = (s: number) => `Вигадка ${s}`): Round => {
  if (g.phase === 'pick') g = pick(g, fact(g.no, CATEGORIES[g.no % CATEGORIES.length]));
  g = toWrite(g);
  while (g.phase === 'write') g = write(g, writerNow(g), text(writerNow(g)));
  return g;
};
/** Everybody votes for what `of` says: a seat for its lie, −1 for the truth. */
const voted = (g: Round, of: (s: number) => number): Round => {
  g = toVote(g);
  while (voterNow(g) >= 0) {
    const s = voterNow(g);
    g = vote(g, s, g.lines.findIndex((l, i) => (of(s) < 0 ? isReal(g, i) : l.by.includes(of(s)))));
  }
  return g;
};
const opened = (g: Round): Round => {
  g = toOpen(g);
  while (g.phase === 'open') g = reveal(g);
  return g;
};

describe('the rules', () => {
  it('everybody chooses as often as was agreed, one after another', () => {
    let g = round(4, 2, 3);
    const pickers: number[] = [];
    const turns: number[] = [];
    while (g.phase !== 'end') {
      pickers.push(pickerNow(g));
      turns.push(turnOf(g));
      g = next(opened(voted(written(g), () => -1)));
    }
    expect(pickers).toEqual([3, 0, 1, 2, 3, 0, 1, 2]);
    expect(turns).toEqual([...turns].sort((a, b) => a - b));
    expect(totals(g)).toEqual([16, 16, 16, 16]);
    expect([3, 4, 5, 10].map((n) => circlesFor(n))).toEqual([2, 2, 1, 1]);
    expect(circlesFor(10, 3)).toBe(3);
  });
  it('offers six at a time, without what has been played while there is anything else', () => {
    let g = round(10, 2);
    const seen: string[] = [];
    while (g.phase !== 'end') {
      const all = offers(g);
      expect(new Set(all).size).toBe(CATEGORIES.length);
      expect(offers(g)).toEqual(all);
      const six = all.slice(0, OFFER);
      expect(six.some((c) => g.cats.includes(c))).toBe(false);
      seen.push(six.join());
      g = next(opened(voted(written(pick(g, fact(0, six[0]))), () => -1)));
    }
    expect(new Set(seen).size).toBe(20);
    // A small list goes round again.
    expect(offers({ mix: 1, no: 2, cats: ['a', 'b'] }, ['a', 'b', 'c'])[0]).toBe('c');
  });
  it('two points for the truth, one for everybody deceived, nothing for what the app slipped in', () => {
    let g = written(round(3));
    expect(g.lines).toHaveLength(LINES_MIN);
    expect(g.lines.map((l) => l.of).sort()).toEqual(['', '', '', APP, TRUTH].sort());
    expect(g.lines.every((l) => l.text === neat(l.text))).toBe(true);
    const app = g.lines.findIndex((l) => l.of === APP);
    g = vote(vote(vote(toVote(g), 0, g.lines.findIndex((_, i) => isReal(g, i))), 1, g.lines.findIndex((l) => l.by.includes(0))), 2, app);
    expect(gains(opened(g))).toEqual([3, 0, 0]);
  });
  it('five lines lie on the table however few have written, and never two alike', () => {
    expect(written(round(3), () => '').lines).toHaveLength(LINES_MIN);
    const same = written(round(3), (s) => ['Кіт', 'кіт', 'пес.'][s]!);
    expect(same.lines).toHaveLength(LINES_MIN);
    expect(new Set(same.lines.map((l) => l.text.toLowerCase())).size).toBe(LINES_MIN);
    expect(written(round(8)).lines.filter((l) => l.of === APP)).toEqual([]);
  });
  it('the truth is not where the hand expects it', () => {
    const at = Array.from({ length: 600 }, (_, m) => written(round(5, 1, 0, m * 7919)).lines.findIndex((l) => l.of === TRUTH));
    for (let i = 0; i < 6; i++) expect(at.filter((x) => x === i).length).toBeGreaterThan(60);
  });
  it('another fact takes back what was written and nobody’s turn', () => {
    let g = toWrite(pick(round(4), fact(1)));
    g = write(g, writerNow(g), 'Щось');
    const before = turnOf(g);
    const now = swapFact(g, fact(2));
    expect([now.given, now.phase, now.fact!.at, pickerNow(now), now.cats]).toEqual([[], 'write', 2, pickerNow(g), g.cats]);
    expect(turnOf(now)).toBeGreaterThan(before);
    expect(swapFact(g, fact(1))).toBe(g);
    expect(canSwap(written(g))).toBe(false);
  });
  it('what is out of turn changes nothing', () => {
    const g = round();
    expect([toWrite(g), write(g, 0, 'а'), swapFact(g, fact()), next(g), toVote(g)]).toEqual([g, g, g, g, g]);
    const f = pick(g, fact());
    expect(pick(f, fact(2))).toBe(f);
    expect(finish(g)).toMatchObject({ phase: 'end', points: [0, 0, 0, 0, 0] });
  });
});

describe('too near the truth', () => {
  const known = (answer: string, also: string[] = [], lies: string[] = [], text = `Щось там ${BLANK}`): Known => ({ text, answer, also, lies });
  const anton = known('синдром Антона', ['синдром Антона — Бабінського', 'anton syndrome'], ['синдром Гомера', 'синдром світлої ночі', 'синдром Брайля', 'синдром Едіпа']);
  it.each([
    ['синдром Антона', anton], ['Антона', anton], ['антон', anton], ['Синдром антона!', anton], ['синдром антонова', anton], ['Anton', anton],
    ['Дарт Вейдер', known('Дарт Вейдер')], ['вейдер', known('Вейдер')], ['Darth Vader', known('Дарт Вейдер')], ['дартвейдер', known('Дарт Вейдер')], ['дарт вейдір', known('Дарт Вейдер')],
    ['сендвич з солониною', known('сендвіч із солониною')], ['Сендвіч', known('сендвіч із солониною', ['сендвіч'])],
    ['пінгвінові', known('пінгвіну')], ['королівському пінгвіну', known('пінгвіну')], ['кити', known('кит')], ['чотири секунди', known('чотири секунди')],
    ['пірʼя', known('пір’я')], ["пір'я", known('пір’я')],
  ] as [string, Known][])('%s', (guess, f) => expect(tooClose(guess, f)).toBe(true));
  it.each([
    ['синдром Гомера', anton], ['синдром', anton], ['синдром вареної картоплі', anton], ['', anton], ['...', anton],
    ['кіт', known('кит')], ['Люк Скайвокер', known('Дарт Вейдер')], ['сендвіч із тунцем', known('сендвіч із солониною')], ['12 годин', known('14 годин')],
    ['його власного нігтя', known('його власного зуба', ['зуба'], ['морської мушлі'])], ['позіхнув', known('чхнув', ['пчихнув'])], ['бублики', known('кубики')],
    ['начальником пошти', known('начальником станції')], ['рак', known('мак')], ['слон', known('сон')],
  ] as [string, Known][])('not %s', (guess, f) => expect(tooClose(guess, f)).toBe(false));
});

describe('the facts', () => {
  it('a line is read whatever is left out of it', () => {
    expect(readFacts(`# note\nФакт ${BLANK} | сіль | солі; сіллю | цукор; мед; крейда; пісок\n\nІнший ${BLANK} | так`)).toEqual([
      { text: `Факт ${BLANK}`, answer: 'сіль', also: ['солі', 'сіллю'], lies: ['цукор', 'мед', 'крейда', 'пісок'] },
      { text: `Інший ${BLANK}`, answer: 'так', also: [], lies: [] },
    ]);
  });
  it('every one can be stored and sent, and is drawn with its place in the list', async () => {
    const list = await factsOf('animals');
    expect(list.length).toBeGreaterThan(50);
    list.forEach((f, at) => {
      const whole: Fact = { cat: 'animals', at, of: list.length, ...f };
      expect(readFact(JSON.parse(JSON.stringify(whole)))).toEqual(whole);
      expect([f.text, tooClose(f.answer, f), f.lies.filter((l) => tooClose(l, f))]).toEqual([f.text, true, []]);
    });
    const decks: string[] = [];
    const drawn = await drawFact('animals', (cat, size) => (decks.push(`${cat} ${size}`), newDeck(size)), 3);
    expect(drawn.at).not.toBe(3);
    expect(drawn).toEqual({ cat: 'animals', at: drawn.at, of: list.length, ...list[drawn.at]! });
    expect(decks).toEqual([`animals ${list.length}`]);
    await expect(factsOf('nothing')).rejects.toThrow();
  });
});

describe('what is stored', () => {
  const game = (g: Round) => ({ v: 1 as const, id: 'f1', createdAt: Date.now(), players: Array.from({ length: g.n }, (_, i) => `Гравець ${i + 1}`), ...g });
  it('every step comes back as it was', () => {
    let g = round(3, 2);
    const states: Round[] = [g];
    const at = (x: Round) => states.push((g = x));
    while (g.phase !== 'end') {
      at(pick(g, fact(g.no)));
      if (g.no === 1) at(swapFact(g, fact(50)));
      at(toWrite(g));
      while (g.phase === 'write') at(write(g, writerNow(g), writerNow(g) ? `Вигадка ${writerNow(g)}` : ''));
      at(toVote(g));
      while (voterNow(g) >= 0) at(vote(g, voterNow(g), voterNow(g)));
      at(toOpen(g));
      while (g.phase === 'open') at(reveal(g));
      if (g.phase === 'score') at(next(g));
    }
    at(finish(round(3)));
    expect(states.length).toBeGreaterThan(60);
    for (const s of states.map(game)) expect(parseGame(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
  it('nothing damaged gets in, and nothing throws', () => {
    const junk = [null, undefined, -1, 1e9, 1.5, 'x', '', [], {}, [null], [[]], { length: 3 }, true, '__proto__', [-1, -1, -1, -1]];
    for (const from of [round(4), pick(round(4), fact()), written(round(4)), toOpen(voted(written(round(4)), () => -1))]) {
      const good = JSON.parse(JSON.stringify(game(from))) as Record<string, unknown>;
      for (const key of Object.keys(good)) {
        for (const bad of junk) {
          const g = parseGame({ ...good, [key]: bad });
          if (!g) continue;
          expect([g.players.length, orderOf(g).length, totals(g).length, g.phase === 'pick' || g.phase === 'end' || !!g.fact]).toEqual([4, 4, 4, true]);
        }
      }
      if (!from.fact) continue;
      for (const key of Object.keys(from.fact)) for (const bad of junk) expect(() => readFact({ ...from.fact, [key]: bad })).not.toThrow();
    }
    expect(readFact({ ...fact(), text: 'Без пропуску' })).toBeNull();
    expect(readFact({ ...fact(), text: `${BLANK} і ${BLANK}` })).toBeNull();
    expect(readFact({ ...fact(), lies: ['кіт'] })).toBeNull();
    for (const bad of junk) {
      expect(parseGame(bad)).toBeNull();
      const s = parseSetup(bad);
      if (s) expect([s.count, s.circles]).toEqual([5, 0]);
    }
    expect(parseGame({ ...game(round(4)), createdAt: Date.now() - 13 * 3600_000 })).toBeNull();
  });
});

const P = (i: number): Pid => (i + 1).toString(16).padStart(2, '0').repeat(32);
class Table {
  r: FibsRoom = EMPTY_ROOM;
  roster: Pid[];
  members: Pid[];
  online: Pid[];
  constructor(n: number) {
    this.roster = Array.from({ length: n }, (_, i) => P(i));
    this.members = this.roster.slice();
    this.online = this.roster.slice();
  }
  ctx(pid = ''): GameCtx {
    return { admin: pid === P(0), now: 1, members: this.members, roster: this.roster, online: this.online };
  }
  act(i: number, kind: string, data: Record<string, unknown> = {}, step = this.r.step): boolean {
    const before = this.r;
    this.r = fibsRules.apply(this.r, { pid: P(i), seq: 1, kind: `fibs:${kind}`, data: JSON.parse(JSON.stringify({ step, ...data })) }, this.ctx(P(i)));
    if (this.r !== before) expect(parseFibsRoom(JSON.parse(JSON.stringify(this.r)))).toEqual(this.r);
    return this.r !== before;
  }
  tick(): void {
    this.r = fibsRules.tick!(this.r, this.ctx());
  }
  get g(): RoomGame {
    return this.r.game!;
  }
  deal(circles = 1): this {
    expect(this.act(0, 'deal', { game: { id: 'r1', players: this.members.map((m) => this.roster.indexOf(m)), circles, mix: 7 } })).toBe(true);
    return this;
  }
  pick(i = pickerNow(this.g)): this {
    expect(this.act(i, 'pick', { fact: fact(this.g.no) })).toBe(true);
    return this;
  }
  view = (i: number) => viewFor(this.r, P(i), this.members, this.roster);
  give = (...who: number[]) => who.map((i) => this.act(i, 'give', { text: `Вигадка ${i}` }));
  truth = () => this.g.lines.findIndex((_, i) => isReal(this.g, i));
  votes = (...who: number[]) => who.map((i) => this.act(i, 'vote', { line: this.truth() }));
  open(): this {
    for (let i = 0; i < 40 && this.g.phase === 'open'; i++) this.act(0, 'open');
    return this;
  }
}

describe('a room', () => {
  it('one chooses, all write at once and vote at once, the admin leads on, and another one chooses', () => {
    const t = new Table(4).deal();
    expect([t.g.phase, t.g.total, t.view(0).picker]).toEqual(['pick', 4, 0]);
    expect(t.act(2, 'pick', { fact: fact() })).toBe(false);
    t.pick();
    expect(t.g.phase).toBe('write');
    expect(t.give(2, 0, 3, 1)).toEqual([true, true, true, true]);
    expect(t.g.phase).toBe('vote');
    expect(t.act(2, 'vote', { line: t.view(2).own })).toBe(false);
    t.votes(0, 1, 2, 3);
    expect(t.g.phase).toBe('open');
    t.open();
    expect(t.act(1, 'next')).toBe(false);
    expect(t.act(0, 'next')).toBe(true);
    expect([t.g.phase, t.view(1).picker, t.g.points, t.view(3).fact]).toEqual(['pick', 1, [2, 2, 2, 2], null]);
    t.pick(1);
  });
  it('the admin may choose for whoever is away', () => {
    const t = new Table(4).deal().pick();
    t.give(0, 1, 2, 3);
    t.votes(0, 1, 2, 3);
    t.open().act(0, 'next');
    t.members = t.members.filter((m) => m !== P(1));
    expect(t.view(0).seats[1]!.pid).toBeNull();
    expect(t.act(2, 'pick', { fact: fact(5) })).toBe(false);
    expect(t.act(0, 'pick', { fact: fact(5) })).toBe(true);
  });
  it('a fact that cannot be read is not taken', () => {
    const t = new Table(4).deal();
    for (const bad of [null, {}, 'x', { ...fact(), text: 'ні' }, { ...fact(), lies: [] }, { ...fact(), cat: '../x' }]) expect(t.act(0, 'pick', { fact: bad })).toBe(false);
  });
  it('nobody is told whose a line is, or which is true, before the opening', () => {
    const t = new Table(5).deal().pick();
    t.give(0, 1, 2, 3, 4);
    const v = t.view(1);
    expect(v.lines.every((l) => !l.by.length && !l.of)).toBe(true);
    expect([v.round, v.plus]).toEqual([null, [0, 0, 0, 0, 0]]);
    expect(v.lines[v.own]!.text).toBe('Вигадка 1');
  });
  it('whoever knows the answer gives another fact while nobody has written; then only the admin may', () => {
    const t = new Table(4).deal().pick();
    const step = t.r.step;
    expect(t.view(2)).toMatchObject({ maySwap: true, adminMaySwap: false });
    expect(t.act(2, 'swap', { fact: fact(20) })).toBe(true);
    expect(t.act(1, 'swap', { fact: fact(21) }, step)).toBe(false); // it was too easy for two: one goes, not two
    t.give(1);
    expect(t.act(2, 'swap', { fact: fact(22) })).toBe(false);
    expect(t.act(0, 'swap', { fact: fact(22) })).toBe(true);
    expect([t.g.given, t.g.fact!.at, t.g.phase]).toEqual([[], 22, 'write']);
  });
  it('who comes while a category is chosen plays this fact, who comes later the next one', () => {
    const t = new Table(4).deal();
    const come = (i: number) => {
      t.roster = [...t.roster, P(i)];
      t.members = [...t.members, P(i)];
      t.online = t.members;
    };
    come(4);
    expect(t.view(4).mySeat).toBe(-1);
    t.pick(0);
    expect([t.view(4).mySeat, t.g.phase]).toEqual([4, 'write']);
    come(5);
    expect(t.give(5)).toEqual([false]);
    t.give(0, 1, 2, 3, 4);
    t.votes(0, 1, 2, 3, 4);
    t.open().act(0, 'next');
    expect([t.view(5).mySeat, pickerNow(t.g), t.view(5).points]).toEqual([5, 1, [2, 2, 2, 2, 2, 0]]);
  });
  it('nobody waits for whoever has left', () => {
    const t = new Table(4).deal().pick();
    t.give(0, 1);
    t.members = t.members.slice(0, 2);
    t.tick();
    expect(t.g.phase).toBe('vote');
    t.votes(0, 1);
    expect(t.g.phase).toBe('open');
  });
  it('a storm of taps leaves a state that can be read', () => {
    let s = 7;
    const rnd = (n: number) => Math.floor(((s = (s * 48271) % 2147483647) / 2147483647) * n);
    const t = new Table(6).deal();
    const kinds = ['pick', 'give', 'vote', 'swap', 'go', 'open', 'next', 'finish', 'deal', 'nonsense'];
    const moves = new Set<string>();
    for (let i = 0; i < 6000; i++) {
      const kind = kinds[rnd(kinds.length)]!;
      if ((kind === 'finish' || kind === 'swap') && rnd(12)) continue;
      const data = kind === 'deal' ? { game: { id: `r${i}`, players: [0, 1, 2, 3, 4, 5], circles: 1, mix: i } } : { fact: fact(rnd(80)), text: ['гриб', 'Гора.', '', 5, 'кіт'][rnd(5)], line: rnd(9) - 1 };
      if (t.act(rnd(6), kind, data)) moves.add(kind);
    }
    expect([...moves].sort()).toEqual(kinds.filter((k) => k !== 'nonsense').sort());
  });
  it('the largest table fits one message', () => {
    const t = new Table(MAX_PLAYERS);
    const long = (i: string, n: number) => i.padEnd(n, 'Ї');
    t.roster.forEach((_, i) => t.act(i, 'name', { name: long(`${i}`, NAME_MAX) }));
    t.deal(3);
    t.act(0, 'pick', { fact: { cat: 'videogames', at: 99, of: 100, text: long(BLANK, 200), answer: long('П', LIE_MAX), also: Array.from({ length: 30 }, (_, i) => long(`${i}`, LIE_MAX)), lies: Array.from({ length: 8 }, (_, i) => long(`Б${i}`, LIE_MAX)) } });
    t.roster.forEach((_, i) => t.act(i, 'give', { text: long(`В${i}`, LIE_MAX) }));
    expect(t.g.lines).toHaveLength(11);
    const state: RoomState<FibsRoom> = {
      roomId: 'f'.repeat(32), creator: P(0), epoch: 99, rev: 99_999, host: P(0), members: t.roster, kicked: [], open: true, asks: [], kg: 3,
      admin: Array.from({ length: 5 }, (_, n) => ({ n, to: P(n), sig: 'f'.repeat(128) })),
      acks: Object.fromEntries(t.roster.map((p) => [p, 9999])),
      lostHost: P(1),
      game: t.r,
    };
    const view: View = { succ: t.roster.slice(1), ages: Object.fromEntries(t.roster.map((p) => [p, 99_999])), stable: 99_999 };
    expect(encodeMsg({ t: 'snap', from: P(0), ep: 99, rev: 99_999, hostNow: 1_800_000_000_000, state, view })!.length).toBeLessThan(MAX_BODY_BYTES - 1800);
  });
  it('knows its own rooms', () => {
    expect([roomKind({ g: 'fibs-1' }), roomKind({ g: 'fibs-9' }), roomKind({ g: 'justone-1' }), roomKind(null)]).toEqual(['ours', 'other-version', 'other-game', 'other-game']);
  });
});
