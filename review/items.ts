/**
 * Everything there is to check, as one list: messages key by key with their originals, and the content of
 * every game line by line.
 */
import type { Plural } from '../src/core/i18n';
import { core as coreUk } from '../src/core/i18n/uk';
import { core as coreDe } from '../src/core/i18n/de';
import { bluff as bluffUk } from '../src/core/bluff/i18n/uk';
import { bluff as bluffDe } from '../src/core/bluff/i18n/de';
import stock from './vorrat.json';

export type Text = string | Plural;
export interface Item {
  /** What the corrections call it; stays the same between versions of the page. */
  id: string;
  area: string;
  group: string;
  kind: 'message' | 'content' | 'stock' | 'search';
  /** The message key. */
  key?: string;
  uk?: Text;
  de: Text;
  alt: readonly Text[];
  why?: string;
}
export interface Area {
  id: string;
  name: string;
  items: Item[];
  groups: string[];
}

const catalogsUk = import.meta.glob<Record<string, object>>('../src/games/*/i18n/uk/index.ts', { eager: true });
const catalogsDe = import.meta.glob<Record<string, object>>('../src/games/*/i18n/de/index.ts', { eager: true });
const findUk = import.meta.glob<{ find?: Record<string, string> }>('../src/games/*/i18n/uk/find.ts', { eager: true });
const findDe = import.meta.glob<{ find?: Record<string, string> }>('../src/games/*/i18n/de/find.ts', { eager: true });
const variants = import.meta.glob<Record<string, { alt: Text[]; why?: string }>>('./variants/*.json', { eager: true, import: 'default' });
const originals = import.meta.glob<Record<string, string>>('./originals/*.json', { eager: true, import: 'default' });
const lists = import.meta.glob<string>('../src/games/*/content/de/*.txt', { eager: true, query: '?raw', import: 'default' });
const data = import.meta.glob<unknown>('../src/games/*/content/de/*.json', { eager: true, import: 'default' });
const modules = import.meta.glob<Record<string, unknown>>(['../src/games/spy/content/de/near.ts', '../src/games/tlumach/content/de/teams.ts'], { eager: true });

const alternatives: Record<string, { alt: Text[]; why?: string }> = Object.assign({}, ...Object.values(variants));
const gameOf = (path: string) => /games\/(\w+)\//.exec(path)![1]!;
const fileOf = (path: string) => /([\w-]+)\.\w+$/.exec(path)![1]!;
const isPlural = (v: unknown): v is Plural => typeof v === 'object' && v !== null && typeof (v as Plural).other === 'string' && typeof (v as Plural).one === 'string';

/** The games in the order of the menu. */
export const GAMES = ['spy', 'mafia', 'bunker', 'tlumach', 'artist', 'telephone', 'justone', 'codenames', 'balderdash'] as const;
export type GameId = (typeof GAMES)[number];

/** What the parts of a catalog are called for the reader; `null` stands for the game's own first lines. */
const GROUPS: Record<string, string> = {
  '': 'Name und Beschreibung',
  title: 'Name und Beschreibung',
  description: 'Name und Beschreibung',
  home: 'Startseite',
  setup: 'Vor der Runde',
  rules: 'Regeln',
  game: 'Im Spiel',
  online: 'Im Raum',
  roles: 'Rollen',
  voice: 'Erzählstimme',
  teams: 'Lager',
  library: 'Sets und Editor',
  logic: 'Meldungen und Namen',
  menu: 'Menü',
  settings: 'Einstellungen',
  deal: 'Austeilen',
  people: 'Spielerliste',
  update: 'Aktualisierung',
  common: 'Überall',
  units: 'Zahlwörter',
  cover: 'Verdeckte Karte',
  key: 'Karte der Kapitäne',
  end: 'Ende',
  vote: 'Abstimmung',
  write: 'Schreiben',
  talk: 'Besprechung',
  errors: 'Fehler',
  score: 'Punkte',
};
const groupOf = (part: string): string => GROUPS[part] ?? part.charAt(0).toUpperCase() + part.slice(1).replace(/([A-Z])/g, ' $1').toLowerCase();

function messages(area: string, ns: string, de: object, uk: object): Item[] {
  const out: Item[] = [];
  const walk = (d: unknown, u: unknown, path: string[]): void => {
    if (typeof d === 'string' || isPlural(d)) {
      const key = [ns, ...path].join('.');
      const more = alternatives[key];
      out.push({ id: key, key, area, group: groupOf(path.length > 1 ? path[0]! : ''), kind: 'message', uk: u as Text | undefined, de: d, alt: more?.alt ?? [], why: more?.why });
    } else if (d && typeof d === 'object') for (const [k, v] of Object.entries(d)) walk(v, (u as Record<string, unknown> | undefined)?.[k], [...path, k]);
  };
  walk(de, uk, []);
  return out;
}

/** Strings of a data file with a name for the list they stand in; ids and the like are left out. */
function strings(v: unknown, group: string, out: { text: string; group: string }[], key = ''): void {
  if (typeof v === 'string') {
    if (!/^(id|tag|v|kind|type|lang|icon|format)$/.test(key) && /\p{L}/u.test(v)) out.push({ text: v, group });
  } else if (Array.isArray(v)) for (const x of v) strings(x, group, out, key);
  else if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    const name = [o.name, o.title].find((x) => typeof x === 'string') as string | undefined;
    for (const [k, x] of Object.entries(o)) strings(x, name ?? group, out, k);
  }
}

const LISTS: Record<string, string> = {
  'words-easy': 'Wörter: leicht',
  'words-normal': 'Wörter: mittel',
  'words-hard': 'Wörter: schwer',
  words: 'Wörter',
  themes: 'Themen',
  tasks: 'Aufgaben',
  teams: 'Teamnamen',
  near: 'Ähnliche Wörter',
  base: 'Karten',
  adult: 'Karten ab 16',
};

function content(game: string): Item[] {
  const out: Item[] = [];
  const seen = new Set<string>();
  const from = originals[`./originals/${game}.json`] ?? {};
  const add = (text: string, group: string) => {
    const id = `${game}#${text}`;
    if (seen.has(id)) return; // one word, one decision, wherever it stands in the game
    seen.add(id);
    out.push({ id, area: game, group, kind: 'content', uk: from[text], de: text, alt: alternatives[id]?.alt ?? [], why: alternatives[id]?.why });
  };
  for (const [path, v] of Object.entries(data)) {
    if (gameOf(path) !== game) continue;
    const all: { text: string; group: string }[] = [];
    strings(v, LISTS[fileOf(path)] ?? fileOf(path), all);
    for (const x of all) add(x.text, game === 'spy' ? `Set: ${x.group}` : game === 'artist' ? `Thema: ${x.group}` : x.group);
  }
  for (const [path, m] of Object.entries(modules)) {
    if (gameOf(path) !== game) continue;
    const all: { text: string; group: string }[] = [];
    for (const v of Object.values(m)) if (typeof v === 'object') strings(v, LISTS[fileOf(path)] ?? fileOf(path), all);
    for (const x of all) add(x.text, x.group);
  }
  for (const [path, raw] of Object.entries(lists)) if (gameOf(path) === game) for (const l of raw.split(/\r?\n/)) if (l.trim() && !l.startsWith('#')) add(l, LISTS[fileOf(path)] ?? fileOf(path));
  return out;
}

function search(): Item[] {
  const LABEL: Record<string, string> = { other: 'andere Namen', about: 'worum es geht', look: 'was man sieht', does: 'was man tut' };
  return GAMES.flatMap((g) => {
    const de = findDe[`../src/games/${g}/i18n/de/find.ts`]?.find;
    const uk = findUk[`../src/games/${g}/i18n/uk/find.ts`]?.find;
    return Object.entries(de ?? {}).map(([k, v]): Item => ({ id: `suche.${g}.${k}`, area: 'suche', group: `${titleOf(g)}: ${LABEL[k] ?? k}`, kind: 'search', uk: uk?.[k], de: v, alt: [] }));
  });
}

const catalog = (all: Record<string, Record<string, object>>, lang: string, g: string): object => all[`../src/games/${g}/i18n/${lang}/index.ts`]?.[g] ?? {};
export const titleOf = (g: string): string => (catalog(catalogsDe, 'de', g) as { title?: string }).title ?? g;

const area = (id: string, name: string, items: Item[]): Area => ({ id, name, items, groups: [...new Set(items.map((i) => i.group))] });

export const areas: readonly Area[] = [
  area('core', 'Menü und Räume', [...messages('core', 'core', coreDe, coreUk), ...messages('core', 'bluff', bluffDe, bluffUk).map((i) => ({ ...i, group: 'Erfinden und raten (17 %)' }))]),
  ...GAMES.map((g) => area(g, titleOf(g), [...messages(g, g, catalog(catalogsDe, 'de', g), catalog(catalogsUk, 'uk', g)), ...content(g)])),
  area('suche', 'Suche', search()),
  area('vorrat', 'Wörter für später', (stock as { key: string; area: string; uk: string; de: string; alt?: string[] }[]).map((s) => ({ id: `vorrat.${s.key}`, area: 'vorrat', group: s.area, kind: 'stock' as const, uk: s.uk, de: s.de, alt: s.alt ?? [] }))),
];
/** Which kind of place a line of the content stands in: the name of a set is not where its words are. */
export const slotOf = (i: Item): string => `#${i.area}/${i.group}${i.group.replace(/^(Set|Thema): /, '') === i.de ? '/Name' : ''}`;
export const byId: ReadonlyMap<string, Item> = new Map(areas.flatMap((a) => a.items.map((i) => [i.id, i])));

/** German texts of controls that end or leave something, found through their originals: bots keep away from them. */
export function dangerous(): Set<string> {
  const UK = /^(Вийти|Вилучити|Поділитися|Відкрити в застосунку|Приєднатися|Створити|Скопіювати|Закінчити|Завершити|Інше слово|Знаю це слово|Меню гри|Кімнат|Нова гра|Скасувати|Повернутися|Змінити|Правила)|кімнат/i;
  const out = new Set<string>();
  for (const i of byId.values()) if (i.kind === 'message' && typeof i.uk === 'string' && typeof i.de === 'string' && i.uk.length < 40 && UK.test(i.uk)) out.add(i.de);
  return out;
}
