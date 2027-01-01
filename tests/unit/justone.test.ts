/** «Just One» (docs/concepts/19-just-one.md): which hints are alike, the rules, what is stored, a room. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newDeck } from '../../src/core/logic/deck';
import { encodeMsg, MAX_BODY_BYTES } from '../../src/core/net/protocol';
import type { GameCtx, Pid, RoomState, View } from '../../src/core/net/types';
import { NAME_MAX } from '../../src/core/state/roster';
import { alike, holds } from '../../src/games/justone/logic/alike';
import {
  canSwap, canUndo, closeIf, createRound, guesserOf, HINT_MAX, hintsEach, LENGTHS, MAX_PLAYERS, next, openWord, SPARE, strike, swapWord, toggle, toGuess, turnOf, undo, verdict, wonOf, wordNow, write, writerNow, writersOf,
  type Round,
} from '../../src/games/justone/logic/game';
import { parseGame, parseSetup, WORD_MAX } from '../../src/games/justone/logic/persist';
import { drawPack, words } from '../../src/games/justone/logic/words';
import { EMPTY_ROOM, justoneRules, parseJustoneRoom, roomKind, viewFor, type JustoneRoom, type RoomGame } from '../../src/games/justone/online/logic';

const pack = (total: number) => Array.from({ length: total + SPARE }, (_, i) => ({ text: `Слово${i}`, at: i }));
const round = (n = 5, total = 13, first = 0): Round => createRound({ n, first, total, pack: pack(total) });
const LINES = ['дим', 'вежа', 'лампа', 'хвиля', 'риба', 'камінь', 'трава', 'сніг', 'вухо', 'лист', 'цвях', 'пісок'];
const all = (g: Round): Round => writersOf(g).reduce((x, s) => write(x, s, [LINES[s]!]), g);

describe('hints that are alike', () => {
  it.each([
    ['зірка', 'зірки'], ['зірка', 'Зірка'], ['зірка', ' ЗІРКА '], ['м’яч', "м'яч"], ['вай-фай', 'вай фай'], ['море', 'моря'], ['ліс', 'ліси'], ['великий', 'велика'], ['самотність', 'самотнсть'], ['ліхтарик', 'ліхтраик'], ['книга', 'книги'], ['синій', 'синя'],
  ])('%s and %s', (a, b) => expect([alike(a, b), alike(b, a)]).toEqual([true, true]));
  it.each([['кіт', 'кит'], ['сон', 'сом'], ['море', 'гора'], ['дощ', 'борщ'], ['рука', 'ріка'], ['зима', 'літо'], ['сад', 'садити'], ['', ''], ['кава', 'лава'], ['горіх', 'гора'], ['мишка', 'кишка']])('%s and %s are two', (a, b) => expect(alike(a, b)).toBe(false));
  it('a hint must not hold the word itself', () => {
    for (const [hint, word] of [['лісовий', 'Ліс'], ['ліс', 'Ліс'], ['маяки', 'Маяк'], ['холодильники', 'Холодильник']]) expect(holds(hint!, word!)).toBe(true);
    for (const [hint, word] of [['дерева', 'Ліс'], ['світло', 'Маяк'], ['ящик', 'Я']]) expect(holds(hint!, word!)).toBe(false);
  });
  it('goes out with all its likes, and not alone', () => {
    const hints = ['море', 'світло', 'Моря', 'маячок', 'скеля'].map((text, by) => ({ by, text, out: false }));
    expect(strike(hints, 'Маяк').map((h) => h.out)).toEqual([true, false, true, false, false]);
  });
});

describe('the rules', () => {
  it('everybody but one writes, in the order of the table, and the next word has another guesser', () => {
    let g = round(5, 13, 3);
    for (let k = 0; k < 7; k++) {
      expect(guesserOf(g)).toBe((3 + k) % 5);
      expect(writersOf(g)).toEqual([1, 2, 3, 4].map((i) => (3 + k + i) % 5));
      const seen = new Set<number>();
      while (g.phase === 'write') {
        const s = writerNow(g);
        const turn = turnOf(g);
        seen.add(s);
        g = write(g, s, [LINES[s]!]);
        expect(turnOf(g)).toBeGreaterThan(turn);
      }
      expect(seen.size).toBe(4);
      g = next(verdict(toGuess(g), 'won'));
    }
    expect(wonOf(g)).toBe(7);
  });
  it('the guesser cannot write, nobody writes twice, and nothing goes on out of turn', () => {
    const g = round();
    expect(write(g, 0, ['а'])).toBe(g);
    const one = write(g, 2, ['дим']);
    expect(write(one, 2, ['інше'])).toBe(one);
    for (const f of [toGuess, openWord, next, undo]) expect(f(one)).toBe(one);
    expect(verdict(one, 'won')).toBe(one);
    expect(toggle(one, 0)).toBe(one);
  });
  it('three players write two hints each', () => {
    expect([3, 4, 12].map(hintsEach)).toEqual([2, 1, 1]);
    const g = write(write(round(3), 1, ['дим', 'вежа', 'зайве']), 2, ['лампа']);
    expect(g.phase).toBe('check');
    expect(g.hints.map((h) => h.text)).toEqual(['дим', 'вежа', 'лампа']);
  });
  it('a wrong answer takes the next word along, a pass does not, the last one takes nothing', () => {
    const play = (fates: ('won' | 'wrong' | 'passed')[], total = 13) => fates.reduce((g, f) => next(verdict(toGuess(all(g)), f)), round(4, total));
    expect(play(['wrong']).past.map((p) => p.fate)).toEqual(['wrong', 'gone']);
    expect(play(['passed']).past.map((p) => p.fate)).toEqual(['passed']);
    const last = play(['won', 'won', 'won', 'won', 'won', 'won', 'wrong'], 7);
    expect(last.phase).toBe('end');
    expect(last.past).toHaveLength(7);
    expect(wonOf(last)).toBe(6);
  });
  it.each([...LENGTHS])('%i words: the pack lasts whatever happens', (total) => {
    for (const fate of ['won', 'wrong', 'passed'] as const) {
      let g = round(7, total);
      let steps = 0;
      while (g.phase !== 'end') {
        while (steps % 3 === 0 && canSwap(g)) g = swapWord(g);
        g = next(verdict(toGuess(all(g)), fate));
        expect(++steps).toBeLessThanOrEqual(total);
      }
      expect(g.past).toHaveLength(total);
      expect(new Set(g.past.filter((p) => p.word).map((p) => p.word)).size).toBe(g.past.filter((p) => p.word).length);
    }
  });
  it('another word takes back what was written', () => {
    const g = write(round(), 1, ['дим']);
    const other = swapWord(g);
    expect([wordNow(other), other.given, other.hints, other.past, guesserOf(other)]).toEqual(['Слово1', [], [], [], 0]);
  });
  it('a verdict tapped by mistake is taken back, until something is written', () => {
    const before = openWord(toGuess(all(round())));
    const after = next(verdict(before, 'wrong'));
    expect(canUndo(after)).toBe(true);
    const back = undo(after);
    expect([wordNow(back), guesserOf(back), back.phase, back.fate, back.past, back.hints]).toEqual([wordNow(before), 0, 'answer', null, [], before.hints]);
    expect(next(verdict(back, 'won')).past.map((p) => p.fate)).toEqual(['won']);
    expect(canUndo(write(after, writerNow(after), ['дим']))).toBe(false);
  });
});

describe('what is stored', () => {
  const game = (g: Round) => ({ v: 1 as const, id: 'j1', createdAt: Date.now(), players: Array.from({ length: g.n }, (_, i) => `Гравець ${i + 1}`), ...g });
  it('every step comes back as it was', () => {
    let g = round(4, 7);
    const states: Round[] = [g];
    const at = (x: Round) => states.push((g = x));
    while (g.phase !== 'end') {
      while (g.phase === 'write') at(write(g, writerNow(g), [LINES[writerNow(g)]!]));
      at(toggle(g, 0));
      at(toGuess(g));
      at(g.past.length % 3 ? openWord(g) : verdict(g, 'passed'));
      if (!g.fate) at(verdict(g, g.past.length % 2 ? 'wrong' : 'won'));
      at(next(g));
    }
    // The check is for rooms: a game saved in it before 1.12 goes on with the guessing.
    for (const s of states.map(game)) expect(parseGame(JSON.parse(JSON.stringify(s)))).toEqual(s.phase === 'check' ? toGuess(s) : s);
  });
  it('nothing damaged gets in, and nothing throws', () => {
    const good = JSON.parse(JSON.stringify(game(next(verdict(toGuess(all(round(4, 7))), 'won'))))) as Record<string, unknown>;
    const junk = [null, undefined, -1, 1e9, 1.5, 'x', '', [], {}, [null], [[]], { length: 3 }, true, '__proto__'];
    for (const key of Object.keys(good)) {
      for (const bad of junk) {
        const g = parseGame({ ...good, [key]: bad });
        if (g) expect([g.players.length, wordNow(g).length > 0, guesserOf(g) < g.n]).toEqual([4, true, true]);
      }
    }
    for (const bad of junk) {
      expect(parseGame(bad)).toBeNull();
      const s = parseSetup(bad);
      if (s) expect([s.count, LENGTHS.includes(s.total as 7)]).toEqual([5, true]);
    }
    expect(parseGame({ ...good, createdAt: Date.now() - 13 * 3600_000 })).toBeNull();
  });
});

describe('the words', () => {
  it('a pack has no word twice, and what was played stays out', () => {
    const deck = newDeck(words.value.length);
    const drawn = drawPack(words.value, deck, 21);
    expect(drawn).toHaveLength(21 + SPARE);
    expect(new Set(drawn.map((w) => w.at)).size).toBe(drawn.length);
    for (const w of drawn) expect(words.value[w.at]).toBe(w.text);
  });
  it('fit what is stored', () => {
    expect(Math.max(...words.value.map((w) => w.length))).toBeLessThanOrEqual(WORD_MAX);
    expect(words.value.length).toBeGreaterThan(800);
  });
  it('no two of the list are the same hint of one another', () => {
    // A form of a word is the same word; one beside it would be a second chance to see it.
    const list = readFileSync('src/games/justone/content/uk/words.txt', 'utf8').trim().split('\n').map((w) => w.toLowerCase());
    expect(new Set(list).size).toBe(list.length);
  });
});

/* ─────────────────────────── A room ─────────────────────────── */

const P = (i: number): Pid => (i + 1).toString(16).padStart(2, '0').repeat(32);
class Table {
  r: JustoneRoom = EMPTY_ROOM;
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
    this.r = justoneRules.apply(this.r, { pid: P(i), seq: 1, kind: `justone:${kind}`, data: JSON.parse(JSON.stringify({ step, ...data })) }, this.ctx(P(i)));
    if (this.r !== before) expect(parseJustoneRoom(JSON.parse(JSON.stringify(this.r)))).toEqual(this.r);
    return this.r !== before;
  }
  tick(): void {
    this.r = justoneRules.tick!(this.r, this.ctx());
  }
  get g(): RoomGame {
    return this.r.game!;
  }
  deal(total = 13): this {
    expect(this.act(0, 'deal', { game: { id: 'r1', players: this.members.map((m) => this.roster.indexOf(m)), total, pack: pack(total) } })).toBe(true);
    return this;
  }
  view = (i: number) => viewFor(this.r, P(i), this.members, this.roster);
  writeAll(): this {
    for (const s of writersOf(this.g)) this.act(this.g.players[s]!, 'give', { lines: [LINES[s]!, LINES[s + 1] ?? 'ще'] });
    return this;
  }
}

describe('a room', () => {
  it('writes at once, checks together, guesses, and the admin leads on', () => {
    const t = new Table(4).deal();
    const g0 = guesserOf(t.g);
    expect(t.view(g0)).toMatchObject({ role: 'guesser', word: null, hints: [] });
    expect(t.act(g0, 'give', { lines: ['ага'] })).toBe(false);
    t.writeAll();
    expect(t.g.phase).toBe('check');
    expect(t.view(g0)).toMatchObject({ word: null, hints: [] });
    const w = writersOf(t.g);
    expect(t.act(g0, 'strike', { i: 0, out: true })).toBe(false);
    expect(t.act(w[2]!, 'strike', { i: 0, out: true })).toBe(true);
    expect(t.act(w[1]!, 'strike', { i: 0, out: true })).toBe(false); // it is out already
    expect(t.act(w[1]!, 'show')).toBe(true);
    expect(t.view(g0).hints).toHaveLength(2);
    expect(t.view(g0)).toMatchObject({ word: null, out: 1 });
    expect(t.act(g0, 'verdict', { won: true })).toBe(false);
    expect(t.act(w[0]!, 'pass')).toBe(false);
    expect(t.act(w[0]!, 'verdict', { won: true })).toBe(true);
    expect(t.view(g0).word).toBe(wordNow(t.g));
    expect(t.act(1, 'next')).toBe(false);
    expect(t.act(0, 'next')).toBe(true);
    expect(t.g.past).toHaveLength(1);
  });
  it('a late tap does nothing in the next scene', () => {
    const t = new Table(4).deal();
    const step = t.r.step;
    t.writeAll();
    expect(t.act(1, 'give', { lines: ['пізно'] }, step)).toBe(false);
    expect(t.act(0, 'go', {}, step)).toBe(false);
  });
  it('nobody but the guesser is told what nobody should know', () => {
    const t = new Table(6).deal();
    const secret = wordNow(t.g);
    const at = guesserOf(t.g);
    for (const go of [() => {}, () => t.writeAll(), () => t.act(writersOf(t.g)[0]!, 'show')]) {
      go();
      expect(JSON.stringify(t.view(at))).not.toContain(secret);
    }
  });
  it('the guesser leaves: the word goes back and the next one guesses another', () => {
    const t = new Table(5).deal();
    const [gone, word] = [guesserOf(t.g), wordNow(t.g)];
    t.act(writersOf(t.g)[0]!, 'give', { lines: ['дим'] });
    t.members = t.members.filter((m) => m !== P(gone));
    t.online = t.members;
    t.tick();
    expect(guesserOf(t.g)).toBe((gone + 1) % 5);
    expect(wordNow(t.g)).not.toBe(word);
    expect([t.g.given, t.g.past, t.g.phase]).toEqual([[], [], 'write']);
    // …and nobody waits for the one who is gone.
    t.writeAll();
    expect(t.g.phase).toBe('check');
  });
  it('a silent phone holds the table up only while most of it has not written', () => {
    const t = new Table(5).deal();
    const w = writersOf(t.g);
    t.online = t.online.filter((m) => m !== P(w[3]!));
    t.act(w[0]!, 'give', { lines: ['дим'] });
    t.tick();
    expect(t.g.phase).toBe('write');
    t.act(w[1]!, 'give', { lines: ['вежа'] });
    t.act(w[2]!, 'give', { lines: ['лампа'] });
    expect(t.g.phase).toBe('check');
  });
  it('who comes in the middle plays from the next word, and the order goes on', () => {
    const t = new Table(4).deal();
    t.roster = [...t.roster, P(4)];
    t.members = t.roster.slice();
    t.online = t.members;
    expect(t.view(4)).toMatchObject({ role: 'guest', word: null });
    t.writeAll();
    t.act(writersOf(t.g)[0]!, 'show');
    t.act(writersOf(t.g)[0]!, 'verdict', { won: true });
    const was = guesserOf(t.g);
    t.act(0, 'next');
    expect(t.g.players).toEqual([0, 1, 2, 3, 4]);
    expect(guesserOf(t.g)).toBe((was + 1) % 5);
    expect(t.view(4).role).not.toBe('guest');
  });
  it('everybody goes, and it neither hangs nor throws', () => {
    const t = new Table(4).deal();
    t.members = [P(0)];
    t.online = t.members;
    for (let i = 0; i < 40; i++) t.tick();
    expect(['write', 'check', 'end']).toContain(t.g.phase);
    t.members = [];
    t.tick();
    expect(t.act(0, 'lobby')).toBe(true);
  });
  it('a storm of taps leaves a state that can be read', () => {
    let s = 7;
    const rnd = (n: number) => Math.floor(((s = (s * 48271) % 2147483647) / 2147483647) * n);
    const t = new Table(6).deal(7);
    const kinds = ['give', 'strike', 'show', 'pass', 'verdict', 'swap', 'go', 'next', 'skip', 'undo', 'finish', 'deal', 'nonsense'];
    const moves = new Set<string>();
    for (let i = 0; i < 6000; i++) {
      const kind = kinds[rnd(kinds.length)]!;
      if (kind === 'finish' && rnd(8)) continue;
      const data = kind === 'deal' ? { game: { id: `r${i}`, players: [0, 1, 2, 3, 4, 5], total: 7, pack: pack(7) } } : { lines: [LINES[rnd(12)], rnd(3) ? undefined : 5], i: rnd(9) - 1, out: !!rnd(2), won: !!rnd(2) };
      if (t.act(rnd(6), kind, data)) moves.add(kind);
    }
    expect([...moves].sort()).toEqual(kinds.filter((k) => k !== 'nonsense').sort());
  });
  it('the largest table fits one message', () => {
    const t = new Table(MAX_PLAYERS);
    t.roster.forEach((_, i) => t.act(i, 'name', { name: `${i}`.padEnd(NAME_MAX, 'Ї') }));
    const long = Array.from({ length: 13 + SPARE }, (_, i) => ({ text: `${i}`.padEnd(WORD_MAX, 'Ї'), at: 900 }));
    t.act(0, 'deal', { game: { id: 'r'.repeat(40), players: t.roster.map((_, i) => i), total: 13, pack: long } });
    while (t.g.past.length < 12) {
      for (const s of writersOf(t.g)) t.act(s, 'give', { lines: [`${s}`.padEnd(HINT_MAX, 'Ї')] });
      t.act(writersOf(t.g)[0]!, 'show');
      t.act(writersOf(t.g)[0]!, 'verdict', { won: true });
      t.act(0, 'next');
    }
    for (const s of writersOf(t.g)) t.act(s, 'give', { lines: [`${s}`.padEnd(HINT_MAX, 'Ї')] });
    const state: RoomState<JustoneRoom> = {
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
    expect([roomKind({ g: 'justone-1' }), roomKind({ g: 'justone-9' }), roomKind({ g: 'telephone-1' }), roomKind(null)]).toEqual(['ours', 'other-version', 'other-game', 'other-game']);
  });
  it('closes a round that waits for nobody', () => expect(closeIf(round(4), () => true).phase).toBe('check'));
});
