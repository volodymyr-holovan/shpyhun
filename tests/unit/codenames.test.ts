/** «Codenames»: the rules, the board, what is stored, and a room (docs/concepts/20-codenames.md). */
import { describe, expect, it } from 'vitest';
import { newDeck, markUsed } from '../../src/core/logic/deck';
import type { GameCtx, Pid, RoomState, View } from '../../src/core/net/types';
import { encodeMsg, MAX_BODY_BYTES } from '../../src/core/net/protocol';
import { BLACK, BOARD, clue, createRound, finish, left, mayStop, NOBODY, open, other, passOn, skip, triesLeft, type Card, type Round } from '../../src/games/codenames/logic/game';
import { parseGame, parseSetup, type Game } from '../../src/games/codenames/logic/persist';
import { drawBoard, LONG, WIDE, words } from '../../src/games/codenames/logic/words';
import { codenamesRules, EMPTY_ROOM, enough, opensWords, parseCodenamesRoom, roomKind, viewFor, type CodenamesRoom } from '../../src/games/codenames/online/logic';

/** 0–8 blue, 9–16 red, 17 black, the rest nobody's. */
const cards = (): Card[] => Array.from({ length: BOARD }, (_, i) => ({ text: `слово${i}`, at: i, owner: i < 9 ? 0 : i < 17 ? 1 : i === 17 ? BLACK : NOBODY, open: false }));
const round = (): Round => createRound({ cards: cards(), first: 0 });
const FREE = 20;

describe('a turn', () => {
  it('is a clue, then as many words as it says and one more', () => {
    let g = clue(round(), 2);
    expect(triesLeft(g)).toBe(3);
    expect(mayStop(g)).toBe(false);
    expect(passOn(g)).toBe(g); // one word at least
    g = open(g, 0);
    expect([g.phase, triesLeft(g), mayStop(g)]).toEqual(['board', 2, true]);
    g = open(open(g, 1), 2);
    expect([g.phase, g.last]).toEqual(['done', 2]);
    g = passOn(g);
    expect([g.phase, g.turn, g.opened]).toEqual(['key', 1, 0]);
  });
  it('ends with nobody’s word and with one of the others, which counts for them', () => {
    expect(open(clue(round(), 3), FREE).phase).toBe('done');
    const g = open(clue(round(), 3), 9);
    expect([g.phase, left(g, 1)]).toEqual(['done', 7]);
  });
  it('has no end of tries after a zero', () => {
    let g = clue(round(), 0);
    for (let i = 0; i < 8; i++) g = open(g, i);
    expect([g.phase, triesLeft(g)]).toEqual(['board', Infinity]);
  });
  it('takes nothing twice and nothing out of its time', () => {
    const g = open(clue(round(), 2), 0);
    expect(open(g, 0)).toBe(g);
    expect(open(g, 99)).toBe(g);
    expect(clue(g, 1)).toBe(g);
    expect(open(round(), 0).phase).toBe('key');
  });
  it('may be passed over by hand', () => expect(skip(clue(round(), 2))).toMatchObject({ turn: 1, phase: 'key' }));
});

describe('the end', () => {
  it('is the black word: the others have won', () => expect(open(clue(round(), 1), 17)).toMatchObject({ phase: 'end', won: 1 }));
  it('is the last word of a side', () => {
    let g = clue(round(), 9);
    for (let i = 0; i < 9; i++) g = open(g, i);
    expect(g).toMatchObject({ phase: 'end', won: 0 });
    expect(skip(g)).toBe(g);
  });
  it('is the last word of the others, opened for them', () => {
    let g: Round = { ...round(), cards: cards().map((c, i) => ({ ...c, open: i > 9 && i < 17 })) };
    g = open(clue(g, 1), 9);
    expect(g).toMatchObject({ phase: 'end', won: 1 });
  });
});

describe('the board', () => {
  it('is 25 different words, the long ones in the wide places, no two of one stem', () => {
    const list = words.value;
    const deck = newDeck(list.length);
    for (let k = 0; k < 40; k++) {
      const first = (k % 2) as 0 | 1;
      const b = drawBoard(list, deck, first);
      for (const c of b) markUsed(deck, c.at);
      expect(b).toHaveLength(BOARD);
      expect(b.every((c) => list[c.at] === c.text)).toBe(true);
      expect(new Set(b.map((c) => c.text.toLowerCase().replace(/’/g, '').slice(0, 4))).size).toBe(BOARD);
      expect(b.filter((c, i) => c.text.length > LONG && !(WIDE as readonly number[]).includes(i))).toEqual([]);
      const n = (o: number) => b.filter((c) => c.owner === o).length;
      expect([n(first), n(other(first)), n(NOBODY), n(BLACK)]).toEqual([9, 8, 7, 1]);
    }
  });
});

describe('what is stored', () => {
  const now = Date.now();
  it('an end before the last word has a winner: fewer words to go, and level the one that began', () => {
    expect(finish(round())).toEqual(round());
    const begun = clue(round(), 1);
    expect(finish(begun)).toEqual(begun); // nothing open yet: the head start of the second side is no lead
    expect(finish(open(begun, FREE))).toMatchObject({ phase: 'end', won: 1 });
    expect(finish(open(begun, 0))).toMatchObject({ phase: 'end', won: 0 });
    for (const g of [finish(open(begun, FREE)), finish(open(begun, 0))]) expect(parseGame(JSON.parse(JSON.stringify(game(g))), now)).toEqual(game(g));
  });
  const game = (g: Round): Game => ({ v: 1, id: 'c1', createdAt: now - 1000, time: 60, since: now - 500, ...g });
  it('comes back as it was, at every step', () => {
    let g = round();
    const seen = [g];
    for (const step of [(x: Round) => clue(x, 2), (x: Round) => open(x, 0), (x: Round) => open(x, FREE), passOn, (x: Round) => clue(x, 1), (x: Round) => open(x, 17)]) seen.push((g = step(g)));
    for (const s of seen.map(game)) expect(parseGame(JSON.parse(JSON.stringify(s)), now)).toEqual(s);
  });
  it('is dropped when it is damaged, too old or says what its board does not', () => {
    const good = game(clue(round(), 2));
    const bad: unknown[] = [null, [], {}, { ...good, v: 2 }, { ...good, createdAt: now - 13 * 3600_000 }, { ...good, cards: good.cards.slice(1) }, { ...good, cards: good.cards.map((c) => ({ ...c, owner: 0 })) }, { ...good, cards: good.cards.map((c) => ({ ...c, text: 'одне' })) }, { ...good, phase: 'end' }, { ...good, phase: 'end', won: 0 }, { ...good, turn: 3 }, { ...good, clues: [] }, { ...good, clues: [{ side: 0, count: 99 }] }, { ...good, last: 4 }];
    for (const b of bad) expect(parseGame(b, now)).toBeNull();
  });
  it('knows its settings', () => {
    expect(parseSetup({ first: 1, time: 120 })).toEqual({ first: 1, time: 120 });
    expect(parseSetup({ first: 7, time: 5 })).toEqual({ first: -1, time: 0 });
    expect(parseSetup('x')).toBeNull();
  });
});

/* ─────────────────────────── A room ─────────────────────────── */

const P = (i: number): Pid => String(i).padStart(64, '0');
function table(n: number) {
  const t = {
    r: EMPTY_ROOM as CodenamesRoom,
    roster: Array.from({ length: n }, (_, i) => P(i)),
    gone: new Set<number>(),
    now: 1000,
    ctx(admin: boolean): GameCtx {
      return { admin, now: t.now, members: t.roster.filter((_, i) => !t.gone.has(i)), roster: t.roster, online: t.roster };
    },
    /** Whether it changed anything. Player 0 is the admin. */
    act(who: number, kind: string, data: Record<string, unknown> = {}): boolean {
      const was = t.r;
      t.r = codenamesRules.apply(t.r, { pid: P(who), seq: 1, kind: `codenames:${kind}`, data: { step: t.r.step, ...data } }, t.ctx(who === 0));
      return t.r !== was;
    },
    tick() {
      t.r = codenamesRules.tick!(t.r, t.ctx(false));
    },
    view: (who: number) => viewFor(t.r, P(who), t.ctx(false).members, t.roster),
    deal: (first: 0 | 1 = 0) => t.act(0, 'deal', { game: { id: 'r1', first, cards: cards() } }),
  };
  t.tick();
  return t;
}

describe('a room', () => {
  it('seats people into the smaller team, the first of each is its captain', () => {
    const t = table(5);
    expect(t.r.squads).toEqual([[0, 2, 4], [1, 3]]);
    expect(t.r.caps).toEqual([0, 1]);
    expect(t.act(2, 'move', { who: 2, to: 1 })).toBe(true);
    expect(t.act(2, 'move', { who: 4, to: 1 })).toBe(false); // only for oneself
    expect(t.act(2, 'lead', { who: 2 })).toBe(true);
    expect(t.r.caps).toEqual([0, 2]);
    // The captain who goes over leaves the place to the next one.
    t.act(0, 'move', { who: 0, to: 1 });
    expect(t.r.caps[0]).toBe(4);
    expect(enough(t.r.squads)).toBe(false);
    expect(t.deal()).toBe(false);
  });
  it('plays a turn: only the captain gives, only the team opens, one word at a time', () => {
    const t = table(6);
    t.act(0, 'settings', { settings: { time: 60 } });
    expect(t.act(1, 'deal', { game: { id: 'x', first: 0, cards: cards() } })).toBe(false);
    expect(t.deal()).toBe(true);
    expect(t.r.ends).toBe(61_000);
    expect(t.act(2, 'clue', { count: 2, text: 'звір' })).toBe(false);
    expect(t.act(1, 'clue', { count: 2, text: 'звір' })).toBe(false);
    expect(t.act(0, 'clue', { count: 2, text: ' Слово3 ' })).toBe(false); // it lies on the board
    t.now = 5000;
    expect(t.act(0, 'clue', { count: 1, text: ' звір ' })).toBe(true);
    expect(t.r.ends).toBe(65_000);
    expect(t.r.game!.clues).toEqual([{ side: 0, count: 1, text: 'звір' }]);
    // The captain and the other side point at nothing.
    expect(t.act(0, 'point', { i: 3 })).toBe(false);
    expect(t.act(3, 'point', { i: 3 })).toBe(false);
    expect(t.act(2, 'point', { i: 3 })).toBe(true);
    expect(t.view(4).points).toEqual({ 3: ['Гравець 3'] });
    expect(t.view(2).points).toEqual({}); // one's own is seen without the room
    const step = t.r.step;
    expect(t.act(2, 'open', { i: 3 })).toBe(true);
    expect(t.r.game!.points).toEqual([]);
    expect(t.act(4, 'open', { i: 4, step })).toBe(false); // of two at once the first
    expect(t.act(3, 'stop')).toBe(false);
    expect(t.act(4, 'open', { i: FREE })).toBe(true);
    expect(t.r.game).toMatchObject({ phase: 'key', turn: 1, last: FREE, opened: 0 });
  });
  it('shows the key to captains only, and the numbers to all', () => {
    const t = table(6);
    t.deal();
    expect(t.view(0).round!.cards[17]!.owner).toBe(BLACK);
    expect(t.view(1).round!.cards[0]!.owner).toBe(0);
    expect(t.view(2).round!.cards.every((c) => c.owner === NOBODY)).toBe(true);
    expect(t.view(2).left).toEqual([9, 8]);
    t.act(0, 'clue', { count: 1, text: 'звір' });
    t.act(2, 'open', { i: 0 });
    expect(t.view(3).round!.cards[0]!.owner).toBe(0);
    t.act(2, 'open', { i: 17 });
    expect(t.view(2)).toMatchObject({ phase: 'end', round: { won: 1 } });
    expect(t.view(2).round!.cards[17]!.owner).toBe(BLACK);
  });
  it('gives the captain’s place on when they leave, and they who know the key open nothing', () => {
    const t = table(6);
    t.deal();
    t.gone.add(0);
    t.tick();
    expect(t.r.caps[0]).toBe(2);
    expect(t.view(2).role).toBe('captain');
    expect(opensWords(t.r, 2)).toBe(false);
    t.gone.delete(0);
    t.tick();
    // Back again: into the smaller team, with the key in their head.
    expect(t.view(0).role).toBe('knows');
    expect(t.act(0, 'lead', { who: 4 })).toBe(true);
    expect(t.view(2).role).toBe('knows');
    expect(t.view(2).whole).toBe(false);
    t.act(0, 'skip');
    expect(t.r.game!.turn).toBe(1);
  });
  it('lets a newcomer in at once and says when a team has nobody left', () => {
    const t = table(4);
    t.deal();
    t.roster.push(P(4));
    t.tick();
    expect(t.view(4)).toMatchObject({ role: 'team', mySide: 0 });
    t.gone.add(1).add(3);
    t.tick();
    expect(t.view(0).whole).toBe(false);
    expect(t.act(0, 'lobby')).toBe(true);
    expect(t.r.game).toBeNull();
  });
  it('goes on with other captains', () => {
    const t = table(6);
    t.deal();
    t.act(0, 'clue', { count: 1, text: 'звір' });
    t.act(2, 'open', { i: 17 });
    expect(t.act(0, 'deal', { game: { id: 'r2', first: 1, cards: cards().map((c) => ({ ...c, owner: c.owner === 0 ? 1 : c.owner === 1 ? 0 : c.owner })) } })).toBe(true);
    expect(t.r).toMatchObject({ no: 2, first: 1, caps: [2, 3], game: { knew: [2, 3], turn: 1 } });
  });
  it('mixes people, and never twice the same one', () => {
    const t = table(4);
    expect(t.act(0, 'mix', { squads: [[3, 1], [0, 2]] })).toBe(true);
    expect(t.r).toMatchObject({ squads: [[3, 1], [0, 2]], caps: [3, 0] });
    expect(t.act(0, 'mix', { squads: [[3, 3], [0, 2]] })).toBe(false);
    expect(t.act(1, 'mix', { squads: [[0, 1], [2, 3]] })).toBe(false);
    // Somebody left out is seated all the same.
    t.act(0, 'mix', { squads: [[3], [0, 2]] });
    expect(t.r.squads.flat().sort()).toEqual([0, 1, 2, 3]);
  });
  it('a storm of taps leaves a state that can be read', () => {
    const t = table(8);
    let s = 42;
    const rnd = (n: number) => Math.floor(((s = (s * 48271) % 2147483647) / 2147483647) * n);
    const kinds = ['clue', 'clue', 'point', 'point', 'open', 'open', 'open', 'stop', 'move', 'lead', 'mix', 'deal', 'deal', 'skip', 'lobby', 'name', 'settings', 'nonsense'];
    const moves = new Set<string>();
    for (let k = 0; k < 6000; k++) {
      const kind = kinds[rnd(kinds.length)]!;
      if (kind === 'lobby' && rnd(12)) continue;
      const data: Record<string, unknown> = { count: rnd(10), text: rnd(9) ? 'звір' : '', i: rnd(27) - 1, who: rnd(9), to: rnd(3), squads: [[0, 2], [1, 3]], name: `Х${rnd(5)}`, settings: { time: [0, 60, 7][rnd(3)] }, game: { id: `r${k}`, first: 0, cards: cards() } };
      if (!rnd(20)) data.step = rnd(100);
      if (!rnd(60)) t.gone.has(3) ? t.gone.delete(3) : t.gone.add(3);
      if (t.act(rnd(8), kind, data)) moves.add(kind);
      if (!rnd(5)) t.tick();
      if (k % 40 === 0) expect(parseCodenamesRoom(JSON.parse(JSON.stringify(t.r)))).toEqual(t.r);
    }
    // Nonsense changes nothing by itself, but a room catches up with who is here at every word it hears.
    moves.delete('nonsense');
    expect([...moves].sort()).toEqual([...new Set(kinds)].filter((k) => k !== 'nonsense').sort());
  });
  it('nothing damaged gets in, and nothing throws', () => {
    const t = table(6);
    t.deal();
    const good = JSON.parse(JSON.stringify(t.r));
    expect(parseCodenamesRoom(good)).toEqual(t.r);
    for (const bad of [null, {}, { ...good, g: 'spy-1' }, { ...good, squads: [[0, 0], [1]] }, { ...good, squads: 'x' }, { ...good, game: { ...good.game, knew: ['x'] } }, { ...good, game: { ...good.game, points: [[1]] } }, { ...good, game: { ...good.game, cards: [] } }]) expect(parseCodenamesRoom(bad)).toBeNull();
    for (const data of [null, 5, [], { step: t.r.step }, { step: t.r.step, i: 'x', count: -1, text: {}, who: 1e9, to: 'a', squads: [1, 2] }]) {
      for (const kind of ['name', 'settings', 'move', 'lead', 'mix', 'deal', 'clue', 'point', 'open', 'stop']) expect(() => codenamesRules.apply(t.r, { pid: P(2), seq: 1, kind: `codenames:${kind}`, data }, t.ctx(true))).not.toThrow();
    }
    expect([roomKind({ g: 'codenames-2' }), roomKind({ g: 'codenames-9' }), roomKind({ g: 'justone-1' }), roomKind(null)]).toEqual(['ours', 'other-version', 'other-game', 'other-game']);
  });
  it('the largest table fits one message', () => {
    const t = table(16);
    t.r = { ...t.r, names: t.roster.map(() => 'Ш'.repeat(24)) };
    t.act(0, 'deal', { game: { id: 'r'.repeat(20), first: 0, cards: cards().map((c, i) => ({ ...c, text: `Щ${'ї'.repeat(12)}${i}`, at: 99_000 + i })) } });
    const g = t.r.game!;
    t.r = { ...t.r, game: { ...g, clues: Array.from({ length: 40 }, () => ({ side: 0 as const, count: 9, text: 'Щ'.repeat(24) })), knew: t.roster.map((_, i) => i), points: t.roster.map((_, i) => [i, 20]) } };
    const state: RoomState<CodenamesRoom> = {
      roomId: 'f'.repeat(32), creator: P(0), epoch: 99, rev: 99_999, host: P(0), members: t.roster, kicked: [], open: true, asks: [], kg: 3,
      admin: Array.from({ length: 5 }, (_, n) => ({ n, to: P(n), sig: 'f'.repeat(128) })),
      acks: Object.fromEntries(t.roster.map((p) => [p, 9999])),
      lostHost: P(1),
      game: t.r,
    };
    const view: View = { succ: t.roster.slice(1), ages: Object.fromEntries(t.roster.map((p) => [p, 99_999])), stable: 99_999 };
    expect(encodeMsg({ t: 'snap', from: P(0), ep: 99, rev: 99_999, hostNow: 1_800_000_000_000, state, view })!.length).toBeLessThan(MAX_BODY_BYTES - 1800);
  });
});
