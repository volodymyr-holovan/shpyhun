/**
 * The search over the games (src/core/logic/find.ts) as people use it: a name, a name with mistakes, a
 * description, a whole story. docs/concepts/17-many-games.md §5.
 */
import { describe, expect, it } from 'vitest';
import { Finder, nearness, TEXT_MAX, type FindGame } from '../../src/core/logic/find';
import { mistakes } from '../../src/core/logic/mistakes';
import { language, texts } from '../../src/i18n/find/uk';
import { GAMES } from '../../src/games/registry';
import { KINDS, TAGS } from '../../src/games/kinds';
import { t } from '../../src/core/i18n';

const games: FindGame[] = GAMES.map((g) => ({ id: g.id, name: t(g.titleKey), description: t(g.descriptionKey), kind: g.kind, tags: g.tags, players: g.players, texts: texts[g.id]! }));
const finder = new Finder(games, language);
/** The likeliest game, or null when nothing is like it. */
const first = (q: string) => {
  const a = finder.find(q);
  return !a || a.missed ? null : a.games[0]!.id;
};
const all = (q: string) => finder.find(q)!.games.map((g) => g.id).sort();
const those = (fits: (g: FindGame) => boolean) => games.filter(fits).map((g) => g.id).sort();

describe('a name', () => {
  it.each([
    ['шпигун', 'spy'], ['мафія', 'mafia'], ['бункер', 'bunker'], ['alias', 'tlumach'], ['зайвий художник', 'artist'], ['зіпсований телефон', 'telephone'], ['just one', 'justone'], ['17%', 'balderdash'],
  ])('%s', (q, id) => {
    const a = finder.find(q)!;
    expect(a.games[0]!.id).toBe(id);
    expect(a.games[0]!.p).toBeGreaterThan(0.95);
  });
  it.each([
    // unfinished
    ['ш', 'spy'], ['шп', 'spy'], ['ма', 'mafia'], ['зі', 'telephone'], ['зіпс', 'telephone'], ['зайв', 'artist'],
    // with mistakes: a letter missing, wrong, extra, swapped, heard differently
    ['шпигн', 'spy'], ['шпіґун', 'spy'], ['шпиигун', 'spy'], ['шпигну', 'spy'], ['мафыя', 'mafia'], ['бункр', 'bunker'], ['телифон', 'telephone'], ['художнек', 'artist'],
    // in one piece, or in too many
    ['зайвийхудожник', 'artist'], ['алі ас', 'tlumach'],
    // other names, other languages
    ['spyfall', 'spy'], ['спайфол', 'spy'], ['шпион', 'spy'], ['аліас', 'tlumach'], ['еліас', 'tlumach'], ['тлумач', 'tlumach'], ['зламаний телефон', 'telephone'], ['глухий телефон', 'telephone'], ['gartic phone', 'telephone'], ['mafia', 'mafia'], ['джаст ван', 'justone'], ['одна підказка', 'justone'], ['тільки одна', 'justone'],
    // a name that is a number
    ['17 %', 'balderdash'], ['гра 17%', 'balderdash'], ['17 відсотків', 'balderdash'], ['сімнадцять відсотків', 'balderdash'], ['17 процентів', 'balderdash'], ['17', 'balderdash'], ['balderdash', 'balderdash'],
    // the other keyboard layout, Latin letters
    ['igbuey', 'spy'], ['vfasz', 'mafia'], ['<eyrth', 'bunker'], ['фдшфі', 'tlumach'], ['shpyhun', 'spy'], ['mafiya', 'mafia'], ['bunker', 'bunker'],
    // capitals, apostrophes and signs do not matter
    ['ШПИГУН!!!', 'spy'], ['  «Мафія»  ', 'mafia'],
  ])('%s', (q, id) => expect(first(q)).toBe(id));
});

describe('seventeen', () => {
  it('is people when it says so, and the game and people when it stands alone', () => {
    expect(finder.find('нас 17')!.people).toEqual({ min: 17, max: 17 });
    expect(finder.find('нас 17')!.games.map((g) => g.id)).not.toContain('balderdash');
    const alone = finder.find('17')!;
    expect(alone.games.map((g) => g.id)).toEqual(['balderdash', ...finder.find('нас 17')!.games.map((g) => g.id)]);
    expect(finder.find('17%')!.people).toBeNull();
    expect(finder.find('18%')!.missed).toBe(true);
  });
});

describe('a slip of the finger', () => {
  // Every letter of every name left out, doubled with another, swapped with the next or replaced by any other.
  // («17%» has no letters: another number is another thing.)
  it.each(games.filter((g) => /\p{L}/u.test(g.name)).map((g) => [g.name, g.id]))('anywhere in «%s» still finds it', (title, id) => {
    const name = title.toLowerCase();
    const letters = /[a-z]/.test(name) ? 'abcdefghijklmnopqrstuvwxyz' : 'абвгдежзиклмнопрстуфхцчшщьюяіїє';
    const slips = new Set<string>();
    for (let i = 0; i < name.length; i++) {
      if (name[i] === ' ') continue;
      slips.add(name.slice(0, i) + name.slice(i + 1));
      if (i + 1 < name.length && name[i + 1] !== ' ') slips.add(name.slice(0, i) + name[i + 1] + name[i] + name.slice(i + 2));
      for (const c of letters) slips.add(name.slice(0, i) + c + name.slice(i + 1)).add(name.slice(0, i) + c + name.slice(i));
    }
    expect([...slips].filter((q) => first(q) !== id)).toEqual([]);
  });
});

describe('a description', () => {
  it.each([
    ['хтось один не знає місця', 'spy'], ['гра про бомбосховище і хто лишиться', 'bunker'], ['вночі всі сплять, а мафіозі прокидаються', 'mafia'], ['намалюй слона', 'telephone'], ['слово', 'tlumach'],
    ['та де біла ворона', 'spy'], ['та з папугою', 'tlumach'], ['рожева', 'telephone'], ['де слон', 'telephone'], ['вовк', 'mafia'], ['хомяк', 'bunker'], ['хом’як', 'bunker'],
    ['щось про кінець світу', 'bunker'], ['вбивства вночі', 'mafia'], ['хто вбивця', 'mafia'], ['один не знає, що всі малюють', 'artist'],
    ['поясніть слово, не називаючи', 'tlumach'], ['пояснювати слова', 'tlumach'], ['командна гра', 'tlumach'], ['в командах', 'tlumach'], ['з ведучим', 'mafia'],
    ['один малює, інший вгадує, і так далі по колу', 'telephone'], ['для дітей', 'telephone'], ['дітям 7 років', 'telephone'], ['смішна гра', 'telephone'], ['локація', 'spy'], ['одна лінія', 'artist'],
    ['по черзі малюємо і пишемо, що бачимо, а потім дивимося, що вийшло', 'telephone'],
    ['дві кози на мосту', 'justone'], ['однакові підказки вибувають', 'justone'], ['кооперативна гра', 'justone'], ['балдердаш', 'balderdash'], ['вигадати значення слова', 'balderdash'], ['рідкісні слова зі словника', 'balderdash'], ['fictionary', 'balderdash'], ['качки на ставку', 'balderdash'], ['вікторина', 'fibs'], ['неймовірні факти', 'fibs'], ['фібідж', 'fibs'], ['вигадати відповідь, щоб інші повірили', 'fibs'], ['собаки', 'fibs'], ['коднеймс', 'codenames'], ['кодові імена', 'codenames'], ['капітан підказує слово і число', 'codenames'], ['два зайці на снігу', 'codenames'], ['дві команди і чорне слово', 'codenames'], ['пишемо слово-підказку, а один вгадує', 'justone'],
    ['ми з друзями на дачі, нас десь дев’ять людей, хочемо пограти у щось, де треба брехати і вираховувати, хто зрадник, але без ведучого', 'spy'],
  ])('%s', (q, id) => expect(first(q)).toBe(id));
  it('offers all that fit alike', () => {
    expect(all('гра, де треба малювати')).toEqual(['artist', 'telephone']);
    expect(finder.find('нас восьмеро, один малює, інші вгадують')!.games.slice(0, 2).map((g) => g.id).sort()).toEqual(['artist', 'telephone']);
    expect(all('щось тихе')).toEqual(those((g) => g.tags.includes('quiet')));
    // Two games are just that.
    expect(finder.find('хтось не знає слова')!.games.slice(0, 2).map((g) => g.id).sort()).toEqual(['justone', 'spy']);
    expect(all('блеф')).toEqual(['mafia', 'spy']);
    expect(all('на вечір')).toEqual(those((g) => g.tags.includes('long')));
  });
  it('says which words led there, and none when it was the name', () => {
    expect(finder.find('біла ворона')!.games[0]!.words).toEqual(['біла', 'ворона']);
    expect(finder.find('мафія')!.games[0]!.words).toEqual([]);
  });
});

describe('what is not wanted', () => {
  it('leaves the games out that it names', () => {
    expect(all('без малювання')).toEqual(those((g) => g.kind !== 'draw'));
    expect(all('без карт і малювання')).toEqual(those((g) => g.kind !== 'draw' && g.kind !== 'cards'));
    expect(all('не мафія')).toEqual(those((g) => g.id !== 'mafia'));
  });
  it('is not every «не»', () => expect(all('не знає слова')).toContain('spy'));
});

describe('people and minutes', () => {
  it.each([
    ['нас 7', 7, 7], ['7', 7, 7], ['на п’ятьох', 5, 5], ['втрьох', 3, 3], ['нас восьмеро', 8, 8], ['5-6 людей', 5, 6], ['двадцять п’ять людей', 25, 25], ['нас двадцять', 20, 20], ['велика компанія', 8, 99], ['для великої компанії', 8, 99],
  ])('%s', (q, min, max) => expect(finder.find(q)!.people).toEqual({ min, max }));
  it('keeps the games that seat so many', () => {
    expect(all('втрьох')).toEqual(those((g) => g.players[0] <= 3));
    expect(all('нас 20')).toEqual(those((g) => g.players[1] >= 20));
    expect(finder.find('вдвох')!.games).toEqual([]);
  });
  it('does not take minutes, ages and parts of a name for people', () => {
    for (const q of ['хвилин на десять', 'дітям 7 років', 'гра на 15 хвилин']) expect(finder.find(q)!.people).toBeNull();
    expect(all('хвилин на десять')).not.toContain('mafia');
  });
});

describe('nothing like it', () => {
  it.each(['футбол', 'погода завтра', 'asdfgh', 'ййй', 'шахи', 'привіт', 'як справи', 'де ми зараз', '🙂', '!!!'])('%s', (q) => expect(first(q)).toBeNull());
  it('still shows what suits the number and leaves out what is not wanted', () => {
    const a = finder.find('нас восьмеро, щось про футбол без малювання')!;
    expect(a.missed).toBe(true);
    expect(a.games.map((g) => g.id).sort()).toEqual(those((g) => g.kind !== 'draw' && g.players[1] >= 8));
  });
  it('is no answer at all for an empty field', () => {
    for (const q of ['', '   ', '—']) expect(finder.find(q)).toBeNull();
  });
});

describe('the sums', () => {
  it('are probabilities: from 0 to 1, together at most 1, the likeliest first', () => {
    for (const q of ['малювати', 'слово', 'хто шпигун', 'голосувати', 'гра']) {
      const p = finder.find(q)!.games.map((g) => g.p);
      expect(p.every((x) => x > 0 && x <= 1)).toBe(true);
      expect(p.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(1 + 1e-9);
      expect(p).toEqual([...p].sort((a, b) => b - a));
    }
  });
  it('do not depend on what was asked before', () => {
    const fresh = new Finder(games, language);
    for (const q of ['м', 'ма', 'мал', 'малю', 'малюв', 'малюнок']) expect(finder.find(q)).toEqual(fresh.find(q));
  });
});

describe('the parts', () => {
  it('count wrong letters', () => {
    expect(mistakes('шпигун', 'шпигун', 2)).toBe(0);
    expect(mistakes('шпгун', 'шпигун', 2)).toBe(1);
    expect(mistakes('шпиугн', 'шпигун', 2)).toBe(1);
    expect(mistakes('кіт', 'слон', 1)).toBe(2);
    expect(mistakes('зіпсв', 'зіпсован', 2, true)).toBe(1);
  });
  it('know roots from chance', () => {
    expect(nearness('малюв', 'малюн')).toBeGreaterThan(0.7);
    expect(nearness('вікторин', 'вік')).toBe(0);
    expect(nearness('лиш', 'лишн')).toBe(0);
    expect(nearness('слон', 'слов')).toBeLessThan(0.72);
  });
  it('every game has its words, every kind and tag has its own', () => {
    for (const g of GAMES) for (const field of Object.values(texts[g.id]!)) expect(field.length, g.id).toBeGreaterThan(10);
    for (const k of KINDS) expect(language.kinds[k].length).toBeGreaterThan(10);
    for (const x of TAGS) expect(language.tags[x].length).toBeGreaterThan(5);
    expect(Array.from(language.keys)).toHaveLength("qwertyuiop[]asdfghjkl;'zxcvbnm,.`".length);
  });
});

describe('the speed', () => {
  // As many games as the menu may once hold, each with texts as long as today's.
  const many: FindGame[] = Array.from({ length: 36 }, (_, i) => {
    const g = games[i % games.length]!;
    const shift = (s: string) => s.replace(/\p{L}{5,}/gu, (w, at: number) => w.slice(0, 3) + String.fromCharCode(0x430 + ((i * 7 + at) % 32)) + w.slice(3));
    return { ...g, id: `g${i}`, name: shift(g.name), texts: { other: shift(g.texts.other), about: shift(g.texts.about), look: shift(g.texts.look), does: shift(g.texts.does) } };
  });
  it('is a few milliseconds a letter with 36 games', () => {
    const big = new Finder(many, language);
    const story = 'ми з друзями на дачі нас десять людей хочемо пограти у щось де треба малювати і вгадувати';
    big.find('розігрів');
    const start = performance.now();
    for (let i = 1; i <= story.length; i++) big.find(story.slice(0, i));
    // Ten times what it takes here (about 0.5 ms), for a slow and busy machine.
    expect((performance.now() - start) / story.length).toBeLessThan(5);
  });
  it('does not grow with what is pasted in', () => {
    const start = performance.now();
    for (const junk of ['а'.repeat(100_000), 'аб '.repeat(50_000), '\u0301'.repeat(50_000), '1 '.repeat(50_000)]) finder.find(junk);
    expect(performance.now() - start).toBeLessThan(200);
    expect(finder.find(`${'малювати '.repeat(5)}${'х'.repeat(TEXT_MAX * 2)}`)!.games.length).toBeGreaterThan(0);
  });
});
