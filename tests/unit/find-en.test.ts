/** The search over the games in English (docs/concepts/26-english.md): what people would type. */
import { describe, expect, it } from 'vitest';
import { Finder, type FindGame } from '../../src/core/logic/find';
import { language, texts } from '../../src/i18n/find/en';
import { shell } from '../../src/i18n/en';
import { GAMES } from '../../src/games/registry';

const shells = shell as unknown as Record<string, { title: string; description: string }>;
const games: FindGame[] = GAMES.filter((g) => texts[g.id]).map((g) => ({ id: g.id, name: shells[g.id]!.title, description: shells[g.id]!.description, kind: g.kind, tags: g.tags, players: g.players, texts: texts[g.id]! }));
const finder = new Finder(games, language);
const first = (q: string) => {
  const a = finder.find(q);
  return !a || a.missed ? null : a.games[0]!.id;
};
const all = (q: string) => finder.find(q)!.games.map((g) => g.id).sort();
const those = (fits: (g: FindGame) => boolean) => games.filter(fits).map((g) => g.id).sort();

describe('a name in English', () => {
  it.each([
    ['spy', 'spy'], ['mafia', 'mafia'], ['bunker', 'bunker'], ['alias', 'tlumach'], ['odd artist out', 'artist'], ['broken telephone', 'telephone'], ['just one', 'justone'], ['codenames', 'codenames'], ['17%', 'balderdash'], ['17 %', 'balderdash'],
    // unfinished
    ['sp', 'spy'], ['odd art', 'artist'], ['broken', 'telephone'], ['code', 'codenames'],
    // with mistakes
    ['spyes', 'spy'], ['mafea', 'mafia'], ['maffia', 'mafia'], ['bunkr', 'bunker'], ['brocken telefone', 'telephone'], ['brokentelephone', 'telephone'], ['allias', 'tlumach'], ['kodenames', 'codenames'],
    // other names
    ['spyfall', 'spy'], ['imposter', 'spy'], ['werewolf', 'mafia'], ['the werewolves of millers hollow', 'mafia'], ['taboo', 'tlumach'], ['articulate', 'tlumach'], ['gartic phone', 'telephone'], ['telestrations', 'telephone'], ['chinese whispers', 'telephone'], ['fake artist', 'artist'], ['balderdash', 'balderdash'], ['fictionary', 'balderdash'], ['17 percent', 'balderdash'], ['end of the world', 'bunker'],
    ['SPY!!!', 'spy'], ['“Mafia”', 'mafia'],
  ])('%s', (q, id) => expect(first(q)).toBe(id));
});

describe('a description in English', () => {
  it.each([
    ['one of us doesn’t know where we are', 'spy'],
    ['everyone knows the location except one', 'spy'],
    ['the game where the town falls asleep and someone gets killed at night', 'mafia'],
    ['with a detective and a doctor', 'mafia'],
    ['who gets into the shelter and who stays outside', 'bunker'],
    ['explain words without saying them', 'tlumach'],
    ['describe the word, against the clock', 'tlumach'],
    ['everybody draws one picture, one line each, and one person doesn’t know what', 'artist'],
    ['draw, then describe the drawing, then draw it again and laugh at the end', 'telephone'],
    ['everybody writes a hint and the same ones are crossed out', 'justone'],
    ['25 words, red and blue team, a captain gives clues', 'codenames'],
    ['you make up fake definitions of rare words', 'balderdash'],
    ['the one with the parrot', 'tlumach'],
    ['the one with the hamster', 'bunker'],
    ['the yellow one', 'bunker'],
    ['something funny', 'telephone'],
    ['who among us is lying about the place', 'spy'],
    ['wolf in sheep’s clothing', 'mafia'],
  ])('%s', (q, id) => expect(first(q)).toBe(id));
  it('by kind', () => {
    expect(all('drawing game')).toEqual(those((g) => g.kind === 'draw'));
    expect(all('something with drawing')).toEqual(those((g) => g.kind === 'draw'));
    expect(all('no drawing')).not.toContain('artist');
    expect(all('without drawing')).not.toContain('telephone');
  });
  it('by people', () => {
    expect(finder.find('four of us')!.people).toEqual({ min: 4, max: 4 });
    expect(finder.find('we are 7')!.people).toEqual({ min: 7, max: 7 });
    expect(finder.find('there are eight of us')!.people).toEqual({ min: 8, max: 8 });
    expect(finder.find('for 5 people')!.people).toEqual({ min: 5, max: 5 });
    expect(finder.find('for 5 to 8 players')!.people).toEqual({ min: 5, max: 8 });
    expect(finder.find('a game for 15 minutes')!.people).toBeNull();
    expect(finder.find('for 12 year olds')!.people).toBeNull();
    expect(finder.find('big group')!.people).toEqual({ min: 8, max: 99 });
  });
  it('by what it is not', () => {
    for (const q of ['chess', 'football', 'asdfgh', 'weather forecast', 'a recipe for soup']) expect([q, first(q)]).toEqual([q, null]);
  });
  it('a question that says nothing leaves every game on the page', () => {
    for (const q of ['how are you', 'what should we play']) expect([q, finder.find(q)!.games.length]).toEqual([q, 9]);
  });
  it('typed with the Ukrainian keyboard on', () => {
    expect(first('ьфашф')).toBe('mafia');
    expect(first('игтлук')).toBe('bunker');
  });
});
