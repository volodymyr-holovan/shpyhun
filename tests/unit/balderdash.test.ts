/** «Balderdash» (docs/concepts/21-balderdash.md): the rules, what is stored, the words, a room. */
import { describe, expect, it } from 'vitest';
import { newDeck } from '../../src/core/logic/deck';
import { encodeMsg, MAX_BODY_BYTES } from '../../src/core/net/protocol';
import type { GameCtx, Pid, RoomState, View } from '../../src/core/net/types';
import { NAME_MAX } from '../../src/core/state/roster';
import {
  believers, canSwap, closeIf, createRound, finish, gains, isReal, LENGTHS, LINES_MIN, MAX_PLAYERS, MEANING_MAX, neat, next, openingNow, openings, orderOf, reveal, seat, SPARE, swapWord, table, takeBack, toOpen, totals, toVote, toWrite, turnOf, vote, voterNow, wordNow, write, writerNow,
  type Round,
} from '../../src/games/balderdash/logic/game';
import { parseGame, parseSetup, WORD_MAX } from '../../src/games/balderdash/logic/persist';
import { drawPack, playedWith, words } from '../../src/games/balderdash/logic/words';
import { balderdashRules, EMPTY_ROOM, mayGoOn, parseBalderdashRoom, roomKind, viewFor, type BalderdashRoom, type RoomGame } from '../../src/games/balderdash/online/logic';

const pack = (total: number) => Array.from({ length: total + SPARE }, (_, i) => ({ text: `Слово${i}`, means: `Справжнє значення ${i}`, at: i }));
const round = (n = 5, total = 3, first = 0, mix = 7): Round => createRound({ n, first, total, pack: pack(total), mix });
const written = (g: Round, text = (s: number) => `Вигадка ${s}`): Round => {
  g = toWrite(g);
  while (g.phase === 'write') g = write(g, writerNow(g), text(writerNow(g)));
  return g;
};
/** Everybody votes for what `of` says: a seat for its meaning, −1 for the truth. */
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
  it('goes round the table from another player each time, and every meaning is on the table once', () => {
    let g = round(5, 3, 3);
    for (let k = 0; k < 3; k++) {
      expect(orderOf(g)).toEqual([0, 1, 2, 3, 4].map((i) => (3 + k + i) % 5));
      const turns: number[] = [];
      g = toWrite(g);
      while (g.phase === 'write') {
        turns.push(turnOf(g));
        g = write(g, writerNow(g), `Вигадка ${writerNow(g)}`);
      }
      expect(turns).toEqual([...turns].sort((a, b) => a - b));
      expect(new Set(turns).size).toBe(5);
      expect(g.lines).toHaveLength(6);
      expect(g.lines.filter((_, i) => isReal(g, i)).map((l) => l.text)).toEqual([wordNow(g).means]);
      g = opened(voted(g, (s) => (s + 1) % 5));
      expect(g.phase).toBe(k === 2 ? 'end' : 'score');
      g = next(g);
    }
    expect(totals(g)).toEqual([3, 3, 3, 3, 3]);
  });
  it('two points for the truth, one for everybody deceived, nothing for one’s own', () => {
    let g = voted(written(round(5)), (s) => [-1, 0, 0, 3, 1][s]!);
    g = opened(g);
    // 0 found the truth and was believed twice; 1 was believed once; 3 voted for the own one.
    expect(gains(g)).toEqual([4, 1, 0, 0, 0]);
    expect(totals(g)).toEqual([4, 1, 0, 0, 0]);
    expect(table(totals(g))).toEqual([[1, 0], [2, 1], [3, 2], [3, 3], [3, 4]]);
  });
  it('two who wrote the same share one line and its points; whoever hit the truth is not shown twice', () => {
    const g = written(round(5), (s) => ['Старий гриб', 'старий  гриб.', 'Справжнє значення 0', 'Риба', 'Гора'][s]!);
    expect(g.lines).toHaveLength(LINES_MIN);
    expect(g.lines.find((l) => l.text === 'Старий гриб')!.by).toEqual([0, 1]);
    expect(g.lines.find((_, i) => isReal(g, i))!.by).toEqual([2]);
    const done = opened(voted(g, (s) => [3, 0, -1, 0, -1][s]!));
    // 1 voted for the shared one, which is also theirs: so 3 alone was deceived by it. 2 and 4 found the truth, and 2 gave it to 4.
    expect(gains(done)).toEqual([1, 1, 3, 1, 2]);
  });
  it('a small table gets meanings of other words, and they are never the words to come', () => {
    let g = round(3, 8);
    const taken = new Set<string>();
    for (let k = 0; k < 8; k++) {
      g = written(g);
      const app = g.lines.filter((l) => l.of && l.of !== wordNow(g).text);
      if (k < 8 && g.pack.length - g.used > g.at + 8 - k) expect(g.lines.length).toBeGreaterThanOrEqual(LINES_MIN);
      for (const l of app) {
        expect(taken.has(l.of)).toBe(false);
        taken.add(l.of);
      }
      expect(playedWith(g)).toContain(g.at);
      g = next(opened(voted(g, () => -1)));
      expect(taken.has(wordNow(g).text)).toBe(false);
    }
    expect(g.phase).toBe('end');
  });
  it('another word takes back what was written and leaves enough for the rest of the game', () => {
    let g = toWrite(round(4, 3));
    g = write(g, writerNow(g), 'Щось');
    const was = wordNow(g).text;
    g = swapWord(g);
    expect([g.given, g.no, g.phase, wordNow(g).text !== was]).toEqual([[], 0, 'write', true]);
    let n = 1;
    while (canSwap(g)) [g, n] = [swapWord(g), n + 1];
    expect(n).toBe(SPARE);
    expect(swapWord(g)).toBe(g);
    for (let k = 0; k < 3; k++) g = next(opened(voted(written(g), () => -1)));
    expect(g.phase).toBe('end');
  });
  it('what is out of turn changes nothing', () => {
    const g = round();
    expect(write(g, 0, 'а')).toBe(g);
    const w = toWrite(g);
    const one = write(w, 0, 'а');
    expect(write(one, 0, 'б')).toBe(one);
    expect(write(one, 9, 'б')).toBe(one);
    expect(vote(one, 0, 0)).toBe(one);
    expect(toOpen(toVote(written(g)))).toMatchObject({ phase: 'vote' }); // nobody has answered
    expect([toVote(g), reveal(g), next(g), takeBack(g)]).toEqual([g, g, g, g]);
  });
  it('the last answer is taken back, one after another', () => {
    let g = voted(written(round(4)), () => -1);
    expect(voterNow(g)).toBe(-1);
    for (const s of [3, 2, 1, 0]) {
      g = takeBack(g);
      expect(voterNow(g)).toBe(s);
    }
    expect(takeBack(g)).toBe(g);
  });
  it('opens from the least believed to the truth, and what nobody believed at the end', () => {
    let g = toOpen(voted(written(round(5)), (s) => [1, 2, 1, 1, -1][s]!));
    const seen: string[] = [];
    while (g.phase === 'open') {
      const o = openingNow(g);
      seen.push(o.at === 'rest' ? `rest ${o.lines.length}` : `${o.at} ${believers(g, o.line).length}${o.at === 'line' ? (o.told ? ' told' : '') : ''}`);
      g = reveal(g);
    }
    expect(seen).toEqual(['line 1', 'line 1 told', 'line 3', 'line 3 told', 'real 1', 'rest 3']);
    expect(openings(g)).toHaveLength(6);
  });
  it('a turn passed over leaves no line and still may vote', () => {
    const g = written(round(5), (s) => (s === 2 ? '' : `Вигадка ${s}`));
    expect(g.lines).toHaveLength(5);
    expect(gains(opened(voted(g, () => -1)))).toEqual([2, 2, 2, 2, 2]);
  });
  it('the end in the middle counts what has been opened and nothing else', () => {
    const g = next(opened(voted(written(round(4)), () => -1)));
    expect(totals(finish(g))).toEqual([2, 2, 2, 2]);
    expect(totals(finish(voted(written(g), () => -1)))).toEqual([2, 2, 2, 2]);
    expect(totals(finish(opened(voted(written(g), () => -1))))).toEqual([4, 4, 4, 4]);
  });
  it('is mixed the same on every phone and differently from word to word', () => {
    const order = (g: Round) => written(g).lines.map((l) => l.by[0] ?? -1).join();
    expect(order(round(6))).toBe(order(round(6)));
    expect(new Set(Array.from({ length: 20 }, (_, m) => order(round(6, 3, 0, m)))).size).toBeGreaterThan(10);
    // The truth is not where the hand expects it.
    const at = Array.from({ length: 600 }, (_, m) => written(round(5, 3, 0, m * 7919)).lines.findIndex((l) => l.of));
    for (let i = 0; i < 6; i++) expect(at.filter((x) => x === i).length).toBeGreaterThan(60);
  });
  it.each([
    ['стара міра довжини.', 'Стара міра довжини'], ['— риба;', 'Риба'], ['їжа "для бідних"', 'Їжа «для бідних»'], ['...', ''], ['', ''], ['Те, що було…', 'Те, що було…'],
  ])('a hand is not known by its commas: %s', (raw, clean) => expect(neat(raw)).toBe(clean));
});

describe('what is stored', () => {
  const game = (g: Round) => ({ v: 1 as const, id: 'b1', createdAt: Date.now(), players: Array.from({ length: g.n }, (_, i) => `Гравець ${i + 1}`), ...g });
  it('every step comes back as it was', () => {
    let g = round(3, 5);
    const states: Round[] = [g];
    const at = (x: Round) => states.push((g = x));
    while (g.phase !== 'end') {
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
    for (const from of [round(4), written(round(4)), toOpen(voted(written(round(4)), () => -1))]) {
      const good = JSON.parse(JSON.stringify(game(from))) as Record<string, unknown>;
      for (const key of Object.keys(good)) {
        for (const bad of junk) {
          const g = parseGame({ ...good, [key]: bad });
          if (!g) continue;
          expect([g.players.length, wordNow(g).text.length > 0, orderOf(g).length, totals(g).length]).toEqual([4, true, 4, 4]);
          if (g.phase === 'open') expect(openingNow(g)).toBeTruthy();
        }
      }
    }
    for (const bad of junk) {
      expect(parseGame(bad)).toBeNull();
      const s = parseSetup(bad);
      if (s) expect([s.count, LENGTHS.includes(s.total as 3)]).toEqual([5, true]);
    }
    const good = game(round(4));
    expect(parseGame(good)).toEqual(good);
    expect(parseGame({ ...good, createdAt: Date.now() - 13 * 3600_000 })).toBeNull();
  });
});

describe('the words', () => {
  it('a pack has no word twice', () => {
    const drawn = drawPack(words.value, newDeck(words.value.length), 8);
    expect(drawn).toHaveLength(8 + SPARE);
    expect(new Set(drawn.map((w) => w.at)).size).toBe(drawn.length);
    for (const w of drawn) expect(words.value[w.at]).toEqual([w.text, w.means]);
  });
  it('fit what is stored, and a meaning looks like a player’s', () => {
    expect(words.value.length).toBeGreaterThanOrEqual(260);
    for (const [text, means] of words.value) {
      expect([text, text.length <= WORD_MAX, means.length <= MEANING_MAX, neat(means)]).toEqual([text, true, true, means]);
    }
  });
});

const P = (i: number): Pid => (i + 1).toString(16).padStart(2, '0').repeat(32);
class Table {
  r: BalderdashRoom = EMPTY_ROOM;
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
    this.r = balderdashRules.apply(this.r, { pid: P(i), seq: 1, kind: `balderdash:${kind}`, data: JSON.parse(JSON.stringify({ step, ...data })) }, this.ctx(P(i)));
    if (this.r !== before) expect(parseBalderdashRoom(JSON.parse(JSON.stringify(this.r)))).toEqual(this.r);
    return this.r !== before;
  }
  tick(): void {
    this.r = balderdashRules.tick!(this.r, this.ctx());
  }
  get g(): RoomGame {
    return this.r.game!;
  }
  deal(total = 3): this {
    expect(this.act(0, 'deal', { game: { id: 'r1', players: this.members.map((m) => this.roster.indexOf(m)), total, mix: 7, pack: pack(total) } })).toBe(true);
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
  it('writes at once, votes at once, and the admin opens and leads on', () => {
    const t = new Table(4).deal();
    expect(t.g.phase).toBe('write');
    expect(t.give(2, 0, 3)).toEqual([true, true, true]);
    expect(t.view(1).seats.map((s) => s.ready)).toEqual([true, false, true, true]);
    t.give(1);
    expect(t.g.phase).toBe('vote'); // nobody has to read aloud
    expect(t.act(2, 'vote', { line: t.view(2).own })).toBe(false);
    expect(t.act(2, 'vote', { line: t.truth() })).toBe(true);
    expect(t.act(2, 'vote', { line: t.view(0).own })).toBe(true); // changed their mind
    t.votes(0, 1, 3);
    expect(t.g.phase).toBe('open');
    expect(t.act(1, 'open')).toBe(false);
    t.open();
    expect(t.g.phase).toBe('score');
    expect(t.view(3).plus).toEqual([3, 2, 0, 2]);
    expect(t.act(1, 'next')).toBe(false);
    expect(t.act(0, 'next')).toBe(true);
    expect([t.g.no, t.g.phase, t.g.points]).toEqual([1, 'write', [3, 2, 0, 2]]);
  });
  it('nobody is told whose a meaning is, or which is real, before the opening', () => {
    const t = new Table(5).deal();
    for (const i of [0, 1, 2, 3, 4]) expect(JSON.stringify(t.view(i))).not.toContain(wordNow(t.g).means);
    t.give(0, 1, 2, 3, 4);
    const v = t.view(1);
    expect(v.lines.every((l) => !l.by.length && !l.of)).toBe(true);
    expect([v.round, v.plus]).toEqual([null, [0, 0, 0, 0, 0]]);
    expect(v.lines[v.own]!.text).toBe('Вигадка 1');
    t.votes(0);
    expect(t.view(1).picked).toBe(-1);
    expect(t.view(0).picked).toBe(t.truth());
  });
  it('whoever wrote the truth is not told so, and may vote for it', () => {
    const t = new Table(4).deal();
    t.act(1, 'give', { text: wordNow(t.g).means });
    t.give(0, 2, 3);
    expect(t.view(1).own).toBe(-1);
    expect(t.votes(1)).toEqual([true]);
  });
  it('a late tap does nothing in the next scene', () => {
    const t = new Table(4).deal();
    const step = t.r.step;
    t.give(0, 1, 2, 3);
    expect(t.act(1, 'give', { text: 'Пізно' }, step)).toBe(false);
    expect(t.act(0, 'go', {}, step)).toBe(false);
    expect(t.act(1, 'vote', { line: 0 }, step)).toBe(false);
  });
  it('whoever knows the word asks for another while nobody has written; then only the admin may', () => {
    const t = new Table(4).deal();
    const [was, step] = [wordNow(t.g).text, t.r.step];
    expect(t.view(2)).toMatchObject({ maySwap: true, adminMaySwap: false });
    expect(t.act(2, 'swap')).toBe(true);
    expect(wordNow(t.g).text).not.toBe(was);
    expect(t.act(1, 'swap', {}, step)).toBe(false); // the same word was too easy for two: one goes, not two
    t.give(1);
    expect(t.act(2, 'swap')).toBe(false);
    expect(t.view(0)).toMatchObject({ maySwap: false, adminMaySwap: true });
    expect(t.act(0, 'swap')).toBe(true);
    expect(t.g.given).toEqual([]);
  });
  it('a silent phone holds the table up only while most of it is at it, and whoever left does not at all', () => {
    const t = new Table(5).deal();
    t.online = t.online.filter((m) => m !== P(4));
    t.give(0, 1);
    t.tick();
    expect(t.g.phase).toBe('write');
    t.members = t.members.filter((m) => m !== P(3));
    t.give(2);
    expect(t.g.phase).toBe('vote');
    t.votes(0, 1);
    expect(t.g.phase).toBe('vote');
    t.votes(2);
    expect(t.g.phase).toBe('open');
    t.open();
    expect(t.view(0).points).toEqual([2, 2, 2, 0, 0]);
  });
  it('the admin does not wait for the rest once more than half are ready', () => {
    const t = new Table(5).deal();
    t.give(0, 1);
    expect([mayGoOn(t.g), t.act(0, 'go')]).toEqual([false, false]);
    t.give(2);
    expect([t.act(1, 'go'), t.act(0, 'go')]).toEqual([false, true]);
    expect(t.g.phase).toBe('vote');
    t.votes(0, 1, 2);
    expect(t.act(0, 'go')).toBe(true);
    expect(t.g.phase).toBe('open');
  });
  it('who comes in the middle plays from the next word', () => {
    const t = new Table(4).deal();
    t.roster = [...t.roster, P(4)];
    t.members = t.roster.slice();
    t.online = t.members;
    expect(t.view(4)).toMatchObject({ mySeat: -1, own: -1, picked: -1 });
    expect(t.give(4)).toEqual([false]);
    t.give(0, 1, 2, 3);
    t.votes(0, 1, 2, 3);
    t.open().act(0, 'next');
    expect(t.g.players).toEqual([0, 1, 2, 3, 4]);
    expect(t.view(4)).toMatchObject({ mySeat: 4, points: [2, 2, 2, 2, 0] });
    expect(new Set(orderOf(t.g)).size).toBe(5);
  });
  it('everybody goes, and it neither hangs nor throws', () => {
    const t = new Table(4).deal();
    t.members = [P(0)];
    t.online = t.members;
    for (let i = 0; i < 40; i++) t.tick();
    expect(t.g.phase).toBe('write'); // it waits for the one who is left
    t.give(0);
    expect(t.g.phase).toBe('vote');
    t.members = [];
    for (let i = 0; i < 5; i++) t.tick();
    expect(t.act(0, 'lobby')).toBe(true);
  });
  it('a storm of taps leaves a state that can be read', () => {
    let s = 7;
    const rnd = (n: number) => Math.floor(((s = (s * 48271) % 2147483647) / 2147483647) * n);
    const t = new Table(6).deal();
    const kinds = ['give', 'vote', 'swap', 'go', 'open', 'next', 'finish', 'deal', 'nonsense'];
    const moves = new Set<string>();
    for (let i = 0; i < 6000; i++) {
      const kind = kinds[rnd(kinds.length)]!;
      if ((kind === 'finish' || kind === 'swap') && rnd(12)) continue;
      const data = kind === 'deal' ? { game: { id: `r${i}`, players: [0, 1, 2, 3, 4, 5], total: 3, mix: i, pack: pack(3) } } : { text: ['гриб', 'Гора.', '', 5, 'Справжнє значення 1'][rnd(5)], line: rnd(9) - 1 };
      if (t.act(rnd(6), kind, data)) moves.add(kind);
    }
    expect([...moves].sort()).toEqual(kinds.filter((k) => k !== 'nonsense').sort());
  });
  it('the largest table fits one message', () => {
    const t = new Table(MAX_PLAYERS);
    t.roster.forEach((_, i) => t.act(i, 'name', { name: `${i}`.padEnd(NAME_MAX, 'Ї') }));
    const long = (i: string, n: number) => i.padEnd(n, 'Ї');
    t.act(0, 'deal', { game: { id: 'r'.repeat(40), players: t.roster.map((_, i) => i), total: 8, mix: 4e9, pack: Array.from({ length: 18 }, (_, i) => ({ text: long(`${i}`, WORD_MAX), means: long(`З${i}`, MEANING_MAX), at: 900 })) } });
    t.roster.forEach((_, i) => t.act(i, 'give', { text: long(`В${i}`, MEANING_MAX) }));
    expect(t.g.lines).toHaveLength(11);
    const state: RoomState<BalderdashRoom> = {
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
    expect([roomKind({ g: 'balderdash-1' }), roomKind({ g: 'balderdash-9' }), roomKind({ g: 'justone-1' }), roomKind(null)]).toEqual(['ours', 'other-version', 'other-game', 'other-game']);
  });
  it('more people keep whose turn it is', () => {
    const g = next(opened(voted(written(round(4, 3, 2)), () => -1)));
    expect(orderOf(seat(g, 6))[0]).toBe(orderOf(g)[0]);
    expect(closeIf(toWrite(g), () => true).phase).toBe('read');
  });
});
