/**
 * The search over the games (docs/concepts/17-many-games.md §5). It reads whatever people type, a name, a
 * name with mistakes or a whole description, and works out how likely each game is the one they mean.
 * Pure: no network and no model, only the games' own texts and a table per language.
 */
import type { Kind, Tag } from '../../games/kinds';

/** The words people use for one game, written by hand (src/games/<id>/i18n/<lang>/find.ts). */
export interface FindTexts {
  /** Other names it is known by, and its name in other spellings, with commas between. */
  other: string;
  /** What it is about. */
  about: string;
  /** What is seen on its screens and on its field of the menu: the colour, the animal. */
  look: string;
  /** What one does in it. */
  does: string;
}

/** What a language brings (src/core/i18n/<lang>/find.ts). Lists of words are strings with spaces between. */
export interface FindLanguage {
  /** Letters people mix up; the first is read as the second. */
  same: Readonly<Record<string, string>>;
  /** Endings to cut, in folded letters; the longest that leaves a root goes. */
  endings: string;
  /** Words that say nothing about a game. */
  silent: string;
  /** What comes after them is not wanted. */
  no: string;
  /** Verbs that belong together with «не»: «один не знає слова» tells of a game and refuses nothing. */
  kept: string;
  /** …and goes on being unwanted after these. */
  and: string;
  /** Plain numbers in words, in every case. */
  numbers: Readonly<Record<string, number>>;
  /** Numbers that only people have: «семеро», «втрьох». */
  together: Readonly<Record<string, number>>;
  /** A number beside them is people, minutes, hours, or something that does not matter here (an age). */
  people: string;
  minutes: string;
  hours: string;
  elsewise: string;
  /** Companies without a number: at least and at most so many. */
  crowds: readonly { words: string; min?: number; max?: number }[];
  /** This language's letters on the keys of KEYS, in the same order. */
  keys: string;
  /** Latin letters for its own, the longest first. */
  latin: readonly (readonly [string, string])[];
  kinds: Readonly<Record<Kind, string>>;
  tags: Readonly<Record<Tag, string>>;
}

export interface FindGame {
  id: string;
  name: string;
  /** The line for screen readers on the menu. */
  description: string;
  kind: Kind;
  tags: readonly Tag[];
  players: readonly [min: number, max: number];
  texts: FindTexts;
}

export interface Found {
  id: string;
  /** 0…1; together with «none of them» they make 1. */
  p: number;
  /** The game's own words that led here; none when it was called by its name. */
  words: string[];
}

export interface Answer {
  /** The likeliest first. */
  games: Found[];
  /** How many people the text speaks of. */
  people: { min: number; max: number } | null;
  /** Nothing is like what was asked for; `games` are those that at least suit the number and leave out what is not wanted. */
  missed: boolean;
}

/** Longer texts are cut: nobody describes a game for that long. */
export const TEXT_MAX = 400;
const KEYS = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`";
/** The same keys with Shift. */
const SHIFTED: Readonly<Record<string, string>> = { '{': '[', '}': ']', ':': ';', '"': "'", '<': ',', '>': '.', '~': '`' };

/** How much a word says in each place. `part`: one word of another name of several, «схоже слово». */
const WEIGHT = { name: 10, other: 8, part: 4.5, kind: 5, about: 3, look: 3, does: 3 } as const;
/** From this weight on a word names what the game is, so «без…» can rule the game out. */
const NAMES = WEIGHT.kind;
/** «None of them», in the units of the sums; every word that led nowhere speaks for it. */
const NONE = 1.15;
const NONE_WORD = 0.14;
const NONE_MAX = 2.4;
/** From this nearness on it is the same word in another form. */
const SURE = 0.72;
/** A game this many times less likely than the best one is not shown. */
const FAR = 0.05;
/** Another reading of the same keys is a guess, so it has to be better. */
const GUESS = 0.85;

const APOSTROPHES = /['’ʼ`´‘]/g;
/** «17%» is one word: a number with its sign is a name, never a number of people. */
const WORD = /\p{N}+%|[\p{L}\p{N}]+/gu;
const list = (s: string): string[] => s.split(/\s+/).filter(Boolean);

/* ─────────────────────────── How near two words are ─────────────────────────── */

const ROW = 40;
let [prev2, prev, cur] = [new Uint8Array(ROW), new Uint8Array(ROW), new Uint8Array(ROW)];

/**
 * Wrong, missing, extra and swapped letters between `a` and `b`, or `most` + 1. `open`: the end of `b` may
 * be missing, for a word that is still being typed.
 */
export function mistakes(a: string, b: string, most: number, open = false): number {
  const n = a.length;
  const m = b.length;
  if (n >= ROW || m >= ROW || n - m > most || (!open && m - n > most)) return most + 1;
  for (let j = 0; j <= m; j++) prev[j] = j;
  let best = n;
  for (let i = 1; i <= n; i++) {
    cur[0] = i;
    let low = i;
    for (let j = 1; j <= m; j++) {
      let v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2]! + 1);
      cur[j] = v;
      if (v < low) low = v;
    }
    if (low > most) return most + 1;
    if (i === n) best = open ? low : cur[m]!;
    [prev2, prev, cur] = [prev, cur, prev2];
  }
  return best;
}

const allowed = (length: number): number => (length < 4 ? 0 : length < 7 ? 1 : length < 11 ? 2 : 3);

/** 1: the same; 0: nothing in common. Two roots or two whole words; `typing`: `a` may be unfinished. */
export function nearness(a: string, b: string, typing = false): number {
  if (a === b) return 1;
  const long = Math.max(a.length, b.length);
  const short = Math.min(a.length, b.length);
  let p = 0;
  while (p < short && a[p] === b[p]) p++;
  if (p === short) {
    // Three letters are the beginning of too much: «вік» of «вікторина», «лиш…ться» of «лишн…ій».
    if (p < 4 && !(typing && p === a.length)) return 0;
    return p < 3 ? 0.6 : 0.7 + (0.25 * p) / long;
  }
  // The same root with other letters at its end: «пояснюва…» and «пояснен…».
  const kin = p >= 4 && p / long >= 0.6 ? 0.55 + (0.3 * p) / long : 0;
  const most = allowed(a.length);
  if (!most) return kin;
  const open = typing && a.length >= 4;
  const d = mistakes(a, b, most, open);
  if (d > most) return kin;
  const near = 1 - ((a.length < 5 ? 1.6 : 1.3) * d) / a.length - (a[0] === b[0] ? 0 : 0.1) - (open && b.length > a.length + d ? 0.1 : 0);
  return Math.max(kin, near);
}

/* ─────────────────────────── The index ─────────────────────────── */

interface Root {
  root: string;
  /** The word as it stands in the text, for people. */
  word: string;
  /** Which letters it has, one bit each. */
  mask: number;
  /** All the words of the texts with this root, folded, and their letters. */
  forms: string[];
  masks: number[];
  games: number[];
  weights: number[];
}
interface Hits {
  /** By game: what this word says for it. */
  sums: Float64Array;
  /** By game: the word of the text that was hit; '' when it was a name. */
  words: string[];
  /** By game: the word names what the game is. */
  named: boolean[];
  best: number;
}
interface Query {
  /** All of it in one piece. */
  whole: string;
  count: number;
  /** Folded, no two of one root. */
  words: string[];
  /** What is not wanted: with «без» for sure, with «не» only if it names a kind of game. */
  not: { word: string; sure: boolean }[];
  people: Answer['people'];
  /** The last word may be unfinished. */
  typing: boolean;
}

const maskOf = (s: string): number => {
  let m = 0;
  for (let i = 0; i < s.length; i++) m |= 1 << (s.charCodeAt(i) & 31);
  return m;
};
const bits = (x: number): number => {
  let n = 0;
  for (let v = x >>> 0; v; v &= v - 1) n++;
  return n;
};

/** `nearness` with a glance at the letters first, for most pairs have nothing in common. */
function like(a: string, mask: number, b: string, letters: number, typing: boolean): number {
  // Letters `b` has not got at all are mistakes already; two of ours may share a bit, so this never says no by error.
  if (bits(mask & ~letters) > allowed(a.length) && (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2] || a[3] !== b[3])) return 0;
  return nearness(a, b, typing);
}

export class Finder {
  private readonly roots: Root[];
  /** Names in one piece, for «зайвийхудожник» and «алі ас». */
  private readonly whole: { game: number; text: string }[] = [];
  private readonly endings: string[];
  private readonly silent: Set<string>;
  private readonly no: Set<string>;
  private readonly and: Set<string>;
  private readonly kept: Set<string>;
  private readonly people: Set<string>;
  private readonly minutes: Set<string>;
  private readonly hours: Set<string>;
  private readonly elsewise: Set<string>;
  private readonly numbers: Map<string, number>;
  private readonly together: Map<string, number>;
  /** Every word for every kind and tag, whether a game has them or not. */
  private readonly vocabulary: Set<string>;
  private readonly crowds: { roots: string[]; min?: number; max?: number }[];
  private readonly seen = new Map<string, Hits>();

  constructor(
    private readonly games: readonly FindGame[],
    private readonly lang: FindLanguage,
  ) {
    const folded = (s: string) => list(s).map((w) => this.fold(w));
    const set = (s: string) => new Set(folded(s));
    const map = (o: Readonly<Record<string, number>>) => new Map(Object.entries(o).map(([k, v]) => [this.fold(k), v]));
    this.endings = folded(lang.endings).sort((a, b) => b.length - a.length);
    this.silent = set(lang.silent);
    this.no = set(lang.no);
    this.and = set(lang.and);
    this.kept = set(lang.kept);
    this.people = set(lang.people);
    this.minutes = set(lang.minutes);
    this.hours = set(lang.hours);
    this.elsewise = set(lang.elsewise);
    this.numbers = map(lang.numbers);
    this.together = map(lang.together);
    this.crowds = lang.crowds.map((c) => ({ roots: folded(c.words).map((w) => this.root(w)), min: c.min, max: c.max }));
    this.vocabulary = new Set([...Object.values(lang.kinds), ...Object.values(lang.tags)].flatMap((s) => folded(s).map((w) => this.root(w))));
    const at = new Map<string, Root>();
    games.forEach((g, i) => {
      const add = (text: string, weight: number) => {
        for (const word of text.replace(APOSTROPHES, '’').match(/\p{N}+%|[\p{L}\p{N}’]+/gu) ?? []) {
          const f = this.fold(word);
          if (this.silent.has(f) && weight < WEIGHT.other) continue;
          const root = this.root(f);
          let r = at.get(root);
          if (!r) at.set(root, (r = { root, word: word.toLowerCase(), mask: maskOf(root), forms: [], masks: [], games: [], weights: [] }));
          if (!r.forms.includes(f)) {
            r.forms.push(f);
            r.masks.push(maskOf(f));
          }
          const k = r.games.indexOf(i);
          if (k < 0) {
            r.games.push(i);
            r.weights.push(weight);
          } else if (r.weights[k]! < weight) r.weights[k] = weight;
        }
      };
      add(g.name, WEIGHT.name);
      for (const name of g.texts.other.split(',')) add(name, this.tokens(name).length > 1 ? WEIGHT.part : WEIGHT.other);
      add(lang.kinds[g.kind], WEIGHT.kind);
      for (const tag of g.tags) add(lang.tags[tag], WEIGHT.kind);
      add(`${g.description} ${g.texts.about}`, WEIGHT.about);
      add(g.texts.look, WEIGHT.look);
      add(g.texts.does, WEIGHT.does);
      for (const name of [g.name, ...g.texts.other.split(',')]) this.whole.push({ game: i, text: this.root(this.tokens(name).join('')) });
    });
    this.roots = [...at.values()];
  }

  /** What was typed, or null while nothing was. */
  find(raw: string): Answer | null {
    const text = raw.slice(0, TEXT_MAX);
    const tokens = this.tokens(text);
    if (!tokens.length) return null;
    const typed = this.weigh(this.read(text));
    if (typed.best >= WEIGHT.about) return this.withNumber(tokens, typed.answer);
    // Little came of it: the same keys on the other layout, or our words in Latin letters.
    let best = typed;
    for (const other of this.readings(text)) {
      const x = this.weigh(this.read(other));
      if (x.best > WEIGHT.kind && x.best * GUESS > best.best) best = x;
    }
    return best.answer;
  }

  /** «17» may be seventeen people or the beginning of «17%»: the game stands before those for so many. */
  private withNumber(tokens: string[], a: Answer): Answer {
    const g = tokens.length === 1 && a.people ? this.games.find((x) => this.tokens(x.name)[0] === `${tokens[0]}%`) : undefined;
    return g ? { ...a, missed: false, games: [{ id: g.id, p: a.missed ? 1 : (a.games[0]?.p ?? 1), words: [] }, ...(a.missed ? [] : a.games.filter((x) => x.id !== g.id))] } : a;
  }

  private fold(s: string): string {
    let out = '';
    for (const c of s.toLowerCase().replace(APOSTROPHES, '')) out += this.lang.same[c] ?? c;
    return out;
  }

  private tokens(s: string): string[] {
    return this.fold(s.normalize('NFC')).replace(/(\d)\s+%/g, '$1%').match(WORD) ?? [];
  }

  private root(word: string): string {
    for (const e of this.endings) if (word.length - e.length >= 3 && word.endsWith(e)) return word.slice(0, -e.length);
    return word;
  }

  private *readings(text: string): Generator<string> {
    const low = text.toLowerCase();
    const { keys, latin } = this.lang;
    const swap = (from: string, to: string) =>
      Array.from(low, (c) => {
        const at = from.indexOf(from === KEYS ? (SHIFTED[c] ?? c) : c);
        return at < 0 ? c : to[at]!;
      }).join('');
    if (/[a-z]/.test(low)) {
      yield swap(KEYS, keys);
      let out = '';
      for (let i = 0; i < low.length; ) {
        const hit = latin.find(([l]) => low.startsWith(l, i));
        out += hit ? hit[1] : low[i]!;
        i += hit ? hit[0].length : 1;
      }
      yield out;
    }
    if ([...low].some((c) => keys.includes(c))) yield swap(keys, KEYS);
  }

  /** Takes the text apart: numbers of people and minutes, what is not wanted, and the words that say something. */
  private read(text: string): Query {
    const tokens = this.tokens(text);
    const q: Query = { whole: this.root(tokens.join('')), count: tokens.length, words: [], not: [], people: null, typing: /[\p{L}\p{N}]$/u.test(text) };
    const near = (i: number, set: Set<string>) => [i - 1, i + 1, i - 2, i + 2].some((k) => set.has(tokens[k] ?? ''));
    const seat = (n: number) => (q.people = q.people ? { min: Math.min(q.people.min, n), max: Math.max(q.people.max, n) } : { min: n, max: n });
    const last = (t: string) => (/^\d/.test(t) && !t.endsWith('%') ? parseInt(t, 10) : this.numbers.get(t));
    const used = new Set<number>();
    tokens.forEach((t, i) => {
      const many = this.together.get(t);
      let n = many ?? last(t);
      if (n === undefined) return;
      used.add(i);
      // «двадцять п’ять»: the tens have been here before.
      const tens = i ? this.numbers.get(tokens[i - 1]!) : undefined;
      if (tens && tens >= 20 && tens % 10 === 0 && n < 10) n += tens;
      else if (many === undefined && n >= 20 && n % 10 === 0 && this.numbers.has(t) && (this.numbers.get(tokens[i + 1] ?? '') ?? 10) < 10) return;
      if (many !== undefined) seat(many);
      else if (near(i, this.minutes)) this.time(q, n);
      else if (near(i, this.hours)) this.time(q, n * 60);
      else if (near(i, this.elsewise)) return;
      else if (n >= 1 && n < 100 && (tokens.length === 1 || near(i, this.people))) seat(n);
    });
    for (const c of this.crowds) {
      const at = c.roots.map((r) => tokens.findIndex((t) => nearness(this.root(t), r) >= 0.8));
      if (q.people || at.some((i) => i < 0)) continue;
      q.people = { min: c.min ?? 1, max: c.max ?? c.min ?? 99 };
      at.forEach((i) => used.add(i));
    }
    let not: 'no' | 'sure' | null = null;
    let fresh = true;
    const roots = new Set<string>();
    tokens.forEach((t, i) => {
      if (this.no.has(t) && !this.kept.has(tokens[i + 1] ?? '')) {
        not = t === this.fold(list(this.lang.no)[0]!) ? 'sure' : 'no';
        fresh = true;
        return;
      }
      const goesOn = not && this.and.has(t);
      if (goesOn) fresh = true;
      if (used.has(i) || this.silent.has(t) || this.people.has(t) || this.minutes.has(t) || this.hours.has(t) || goesOn) return;
      if (not && fresh) {
        q.not.push({ word: t, sure: not === 'sure' });
        fresh = false;
      } else {
        not = null;
        const root = this.root(t);
        if (!roots.has(root)) q.words.push(t);
        roots.add(root);
      }
    });
    // «зі» says nothing in a sentence; alone it is the beginning of a name.
    const end = tokens[tokens.length - 1]!;
    if (!q.words.length && !q.not.length && q.typing && !used.has(tokens.length - 1) && this.look(end, true).best) q.words.push(end);
    return q;
  }

  /** A time is a tag like any other. */
  private time(q: Query, minutes: number): void {
    const tag: Tag | null = minutes <= 15 ? 'short' : minutes >= 40 ? 'long' : null;
    if (tag) q.words.push(this.fold(list(this.lang.tags[tag])[0]!));
  }

  /** What one word says for every game. */
  private look(word: string, typing: boolean): Hits {
    const key = typing ? `${word}…` : word;
    let h = this.seen.get(key);
    if (h) return h;
    const n = this.games.length;
    h = { sums: new Float64Array(n), words: new Array<string>(n).fill(''), named: new Array<boolean>(n).fill(false), best: 0 };
    let near = this.near(word, typing, typing);
    // Without its ending a short word is too short to be read with a mistake: «моф…» is nothing, «мофія» is «мафія».
    if (!typing && !near.some(([, x]) => x >= SURE)) near = near.concat(this.near(word, false, true));
    const nearest = near.reduce((m, [, x]) => Math.max(m, x), 0);
    for (const [r, x] of near) {
      // A word that is known as it stands is no mistake for another one.
      if (nearest === 1 && x < SURE) continue;
      const rare = Math.log(1 + n / r.games.length) / Math.log(1 + n);
      for (let k = 0; k < r.games.length; k++) {
        const g = r.games[k]!;
        const w = r.weights[k]!;
        // Two letters are the beginning of a name, or nothing yet.
        if (word.length < 3 && x < 1 && w < WEIGHT.other) continue;
        const v = w * rare * x * x;
        if (w >= NAMES && x >= 0.8) h.named[g] = true;
        if (v <= h.sums[g]!) continue;
        h.sums[g] = v;
        h.words[g] = w >= WEIGHT.other ? '' : r.word;
        if (v > h.best) h.best = v;
      }
    }
    if (this.seen.size > 300) this.seen.clear();
    this.seen.set(key, h);
    return h;
  }

  /**
   * The roots like this word. `whole`: the words are compared with their endings on; an unfinished one has
   * none yet, so for it both are looked at.
   */
  private near(word: string, typing: boolean, whole: boolean): [Root, number][] {
    const root = this.root(word);
    const out: [Root, number][] = [];
    const [mine, all] = [maskOf(root), maskOf(word)];
    for (const r of this.roots) {
      let x = whole && !typing ? 0 : like(root, mine, r.root, r.mask, false);
      if (whole && x < 1) for (let i = 0; i < r.forms.length; i++) x = Math.max(x, like(word, all, r.forms[i]!, r.masks[i]!, typing));
      if (x >= 0.5) out.push([r, x]);
    }
    return out;
  }

  private weigh(q: Query): { answer: Answer; best: number } {
    const n = this.games.length;
    const sums = new Float64Array(n);
    const why: string[][] = Array.from({ length: n }, () => []);
    const out = new Array<boolean>(n).fill(false);
    let lost = 0;
    const words = q.words.slice();
    for (const x of q.not) {
      const h = this.look(x.word, false);
      if (h.named.includes(true)) h.named.forEach((y, g) => (out[g] ||= y));
      else if (!x.sure && !this.vocabulary.has(this.root(x.word))) words.push(x.word); // «хтось не знає слова» tells of the game
    }
    words.forEach((word, i) => {
      const h = this.look(word, q.typing && i === q.words.length - 1);
      if (!h.best) lost++;
      for (let g = 0; g < n; g++) {
        const v = h.sums[g]!;
        if (!v) continue;
        sums[g] = sums[g]! + v;
        const w = h.words[g]!;
        if (w && v >= 0.8 && !why[g]!.includes(w)) why[g]!.push(w);
      }
    });
    // A name written in one piece, or in too many.
    if (words.length && q.count <= 4 && q.whole.length >= 4)
      for (const { game, text } of this.whole) {
        const near = nearness(q.whole, text, q.typing);
        if (near >= 0.75) sums[game] = Math.max(sums[game]!, WEIGHT.name * near * near);
      }
    const said = words.length > 0;
    const seats = (g: FindGame) => !q.people || (q.people.max === 99 ? g.players[1] >= q.people.min : q.people.min >= g.players[0] && q.people.max <= g.players[1]);
    // A number that suits nobody was hardly about the table.
    const fits = said && !this.games.some(seats) ? () => true : seats;
    let best = 0;
    let total = 0;
    const none = said ? Math.min(NONE_MAX, NONE + NONE_WORD * lost) : 0;
    const exp = Array.from(sums, (s, g) => {
      if (out[g] || !fits(this.games[g]!)) return 0;
      best = Math.max(best, s);
      const e = Math.exp(s);
      total += e;
      return e;
    });
    total += Math.exp(none);
    const top = Math.exp(best);
    const left = this.games.map((g, i): Found => ({ id: g.id, p: exp[i]! / total, words: why[i]!.slice(0, 3) })).filter((_, i) => exp[i]! > 0);
    // Only numbers and «без…»: every game that is left is an answer.
    let games = said ? left.filter((x) => x.p > Math.exp(none) / total && x.p >= (top / total) * FAR).sort((a, b) => b.p - a.p) : left;
    const missed = !games.length;
    if (missed && (q.people || out.includes(true))) games = left.map((x) => ({ ...x, words: [] }));
    return { answer: { games, people: q.people, missed }, best: said ? best : WEIGHT.about };
  }
}
