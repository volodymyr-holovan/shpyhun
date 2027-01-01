/** The search over the games in German (docs/concepts/24-german.md): what people there would type. */
import { describe, expect, it } from 'vitest';
import { Finder, type FindGame } from '../../src/core/logic/find';
import { language, texts } from '../../src/i18n/find/de';
import { shell } from '../../src/i18n/de';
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

describe('a name in German', () => {
  it.each([
    ['spion', 'spy'], ['mafia', 'mafia'], ['bunker', 'bunker'], ['alias', 'tlumach'], ['kunstfälscher', 'artist'], ['stille post', 'telephone'], ['just one', 'justone'], ['codenames', 'codenames'], ['17 %', 'balderdash'],
    // unfinished
    ['sp', 'spy'], ['kunst', 'artist'], ['stille', 'telephone'], ['code', 'codenames'],
    // with mistakes, without umlauts
    ['spjon', 'spy'], ['kunstfaelscher', 'artist'], ['kunstfalscher', 'artist'], ['kunstfelscher', 'artist'], ['stile post', 'telephone'], ['stillepost', 'telephone'], ['maffia', 'mafia'], ['bunkr', 'bunker'], ['jast one', 'justone'],
    // other names
    ['imposter', 'spy'], ['werwolf', 'mafia'], ['Die Werwölfe von Düsterwald', 'mafia'], ['tabu', 'tlumach'], ['gartic phone', 'telephone'], ['flüsterpost', 'telephone'], ['fake artist', 'artist'], ['nobody is perfect', 'balderdash'], ['17 prozent', 'balderdash'], ['Mord in Palermo', 'mafia'], ['weltuntergang', 'bunker'],
    ['SPION!!!', 'spy'], ['„Mafia“', 'mafia'],
  ])('%s', (q, id) => expect(first(q)).toBe(id));
});

describe('a description in German', () => {
  it.each([
    ['einer weiß nicht, an welchem Ort die anderen sind', 'spy'],
    ['alle kennen den Ort außer einem', 'spy'],
    ['das spiel wo die stadt einschläft und nachts jemand umgebracht wird', 'mafia'],
    ['mit Kommissar und Arzt', 'mafia'],
    ['wer darf in den Schutzraum und wer bleibt draußen', 'bunker'],
    ['man muss Wörter erklären ohne sie zu sagen', 'tlumach'],
    ['Begriffe umschreiben auf Zeit', 'tlumach'],
    ['alle malen zusammen ein Bild, jeder einen Strich, und einer weiß nicht was', 'artist'],
    ['abwechselnd zeichnen und beschreiben, und am Ende ist alles verdreht', 'telephone'],
    ['jeder schreibt einen Hinweis und doppelte fliegen raus', 'justone'],
    ['25 Wörter, rotes und blaues Team, ein Kapitän gibt Tipps', 'codenames'],
    ['man erfindet Bedeutungen für seltene Wörter', 'balderdash'],
    ['das mit dem papagei', 'tlumach'],
    ['das mit dem hamster', 'bunker'],
    ['das gelbe', 'bunker'],
    ['wolf im schafspelz', 'mafia'],
  ])('%s', (q, id) => expect(first(q)).toBe(id));
  it('by kind', () => {
    expect(all('zeichenspiel')).toEqual(those((g) => g.kind === 'draw'));
    expect(all('was zum Zeichnen')).toEqual(those((g) => g.kind === 'draw'));
    expect(first('ohne zeichnen')).not.toBe('artist');
    expect(all('ohne zeichnen')).not.toContain('telephone');
  });
  it('by people', () => {
    expect(finder.find('zu viert')!.people).toEqual({ min: 4, max: 4 });
    expect(finder.find('wir sind 7')!.people).toEqual({ min: 7, max: 7 });
    expect(finder.find('wir sind zu acht')!.people).toEqual({ min: 8, max: 8 });
    expect(finder.find('für 5 Personen')!.people).toEqual({ min: 5, max: 5 });
    expect(finder.find('für 5 bis 8 Leute')!.people).toEqual({ min: 5, max: 8 });
    expect(finder.find('ein Spiel für 15 Minuten')!.people).toBeNull();
    expect(finder.find('ab 12 Jahren')!.people).toBeNull();
    expect(finder.find('große Gruppe')!.people).toEqual({ min: 8, max: 99 });
  });
  it('by what it is not', () => {
    for (const q of ['Schach', 'Fußball', 'asdfgh', 'Hallo', 'wie gehts', 'wo sind wir gerade']) expect([q, first(q)]).toEqual([q, null]);
  });
  it('typed with the English keyboard on', () => {
    expect(first('yeichenspiel')).toMatch(/artist|telephone/);
  });
});
