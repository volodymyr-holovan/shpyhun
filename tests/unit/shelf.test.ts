/** The page of games: shelves, chips and what the phone remembers (core/logic/shelf.ts, core/state/games.ts). */
import { beforeEach, describe, expect, it } from 'vitest';
import { FIELDS_MAX, isFiltered, matches, NO_FILTER, offered, seats, shelves, type Shelved } from '../../src/core/logic/shelf';
import { bootGames, favourites, lastPlayed, parseIds, resetGames, toggleFavourite, wanted } from '../../src/core/state/games';
import { stack } from '../../src/core/ui/nav';
import { GAMES } from '../../src/games/registry';
import { KINDS, TAGS } from '../../src/games/kinds';

const game = (id: string, over: Partial<Shelved> = {}): Shelved => ({ id, kind: 'roles', tags: [], players: [3, 12], ...over });
const ids = (list: readonly { id: string }[]) => list.map((g) => g.id);
const none = () => false;

describe('shelves', () => {
  const list = [game('a'), game('b', { kind: 'draw' }), game('c', { kind: 'talk' }), game('d'), game('e', { kind: 'draw' }), game('f', { kind: 'words' })];
  it('stand in the order of the kinds, and only where there is a game', () => {
    expect(shelves(list, none, [], []).map((s) => [s.id, ids(s.games)])).toEqual([['roles', ['a', 'd']], ['talk', ['c']], ['words', ['f']], ['draw', ['b', 'e']]]);
  });
  it('begin with yours: the unfinished, the favourites, the last played, each once', () => {
    const many = Array.from({ length: 30 }, (_, i) => game(`g${i}`));
    const first = shelves(many, (g) => g.id === 'g7', ['g3', 'g7', 'gone'], ['g3', 'g9', 'g1', 'g2', 'g4', 'g5'])[0]!;
    expect(first.id).toBe('yours');
    expect(ids(first.games)).toEqual(['g7', 'g3', 'g9', 'g1', 'g2', 'g4']);
  });
  it('a shortcut is not the whole list again: a third of the games at most', () => {
    expect(ids(shelves(list, none, ['a', 'b', 'c', 'd'], [])[0]!.games)).toEqual(['a', 'b']);
  });
});

describe('chips', () => {
  it('leave the games that suit all of them', () => {
    const g = game('a', { kind: 'draw', tags: ['quiet', 'short'], players: [3, 12] });
    expect(matches(g, NO_FILTER, [])).toBe(true);
    expect(matches(g, { ...NO_FILTER, people: { min: 13, max: 13 } }, [])).toBe(false);
    expect(matches(g, { ...NO_FILTER, kind: 'draw', tags: ['quiet', 'short'], people: { min: 12, max: 12 } }, [])).toBe(true);
    expect(matches(g, { ...NO_FILTER, tags: ['quiet', 'teams'] }, [])).toBe(false);
    expect(matches(g, { ...NO_FILTER, fav: true }, [])).toBe(false);
    expect(matches(g, { ...NO_FILTER, fav: true }, ['a'])).toBe(true);
    expect(isFiltered(NO_FILTER)).toBe(false);
    expect(isFiltered({ ...NO_FILTER, tags: ['quiet'] })).toBe(true);
  });
  it('a company without an upper end needs a game that seats the least of it', () => {
    expect(seats(game('a', { players: [4, 16] }), { min: 8, max: 99 })).toBe(true);
    expect(seats(game('a', { players: [3, 6] }), { min: 8, max: 99 })).toBe(false);
    expect(seats(game('a', { players: [5, 30] }), { min: 3, max: 5 })).toBe(false);
  });
  it('offer nothing that would change nothing', () => {
    const list = [game('a', { tags: ['quiet', 'short'] }), game('b', { kind: 'draw', tags: ['short'] })];
    expect(offered(list, TAGS)).toEqual({ kinds: ['roles', 'draw'], tags: ['quiet'] });
  });
});

describe('what the phone remembers', () => {
  const boot = (raw: unknown) => bootGames(<T,>(key: string, parse: (x: unknown) => T | null) => (key === 'core:games' ? parse(raw) : null) as never);
  const open = (name: 'menu' | 'spy/home' | 'spy/setup' | 'spy/game' | 'mafia/online') => void (stack.value = [{ name }]);
  beforeEach(() => {
    open('menu');
    resetGames();
  });
  it('favourites, the newest first', () => {
    toggleFavourite('spy');
    toggleFavourite('artist');
    expect(favourites.value).toEqual(['artist', 'spy']);
    toggleFavourite('spy');
    expect(favourites.value).toEqual(['artist']);
  });
  it('games that were played, not those that were only looked at', () => {
    boot(null);
    open('spy/home');
    open('spy/setup');
    expect(lastPlayed.value).toEqual([]);
    open('spy/game');
    open('menu');
    open('mafia/online');
    expect(lastPlayed.value).toEqual(['mafia', 'spy']);
    open('menu');
    open('spy/game');
    expect(lastPlayed.value).toEqual(['spy', 'mafia']);
  });
  it('nothing from a damaged value', () => {
    for (const bad of [7, 'spy', [], { fav: 'spy' }, { fav: [1, null, {}], last: 5 }]) {
      boot(bad);
      expect([favourites.value, lastPlayed.value]).toEqual([[], []]);
    }
    boot({ fav: ['spy', 'spy', '../x', '__proto__', 'A'], last: ['bunker'] });
    expect([favourites.value, lastPlayed.value]).toEqual([['spy'], ['bunker']]);
    expect(parseIds(Array.from({ length: 5000 }, (_, i) => `g${i}`)).length).toBe(99);
  });
  it('forgets with everything else', () => {
    toggleFavourite('spy');
    wanted.value = { text: 'х', filter: { ...NO_FILTER, fav: true } };
    resetGames();
    expect([favourites.value, wanted.value]).toEqual([[], { text: '', filter: NO_FILTER }]);
  });
});

describe('the games there are', () => {
  it('say what they are', () => {
    for (const g of GAMES) {
      expect(KINDS).toContain(g.kind);
      expect(g.tags.length).toBeGreaterThan(0);
      expect(new Set(g.tags).size).toBe(g.tags.length);
      for (const x of g.tags) expect(TAGS).toContain(x);
    }
    expect(GAMES.length).toBeLessThanOrEqual(FIELDS_MAX + 40);
  });
});
