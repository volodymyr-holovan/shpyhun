/**
 * Alias state (docs/concepts/11-tlumach.md §3, §4.3): the setup, the words with the memory of
 * shown ones, the game in progress and its clock.
 *
 * The running turn is `state/table.ts`. The game is written at once on every step, never debounced.
 */
import { batch, effect, signal } from '@preact/signals';
import { schedule } from '../../../core/state/storage';
import type { Reader } from '../../../core/state/data';
import { randInt } from '../../../core/logic/random';
import { isInstalled, screenCaptured } from '../../../core/platform/platform';
import { presentNames, roster } from '../../../core/state/roster';
import { rememberPeople } from '../../../core/state/table';
import { perLanguage, perLangKey } from '../../../core/i18n';
import { FALLBACK_LANGUAGE, LANGUAGES } from '../../../i18n/languages';
import type { Level } from '../content/lint';
import {
  autoHat,
  autoTarget,
  changePeople,
  commit,
  cover,
  createGame,
  dropNames,
  finish,
  mark,
  MAX_TEAMS,
  passOver,
  rematch,
  turnsSaid,
  turnWords,
  uncommit,
  type Config,
  type Game,
} from '../logic/engine';
import { redrawNames, renameTeam, resizeTeams } from '../logic/names';
import { defaultSetup, KEYS, parseGame, parseSeen, parseSetup, type TlumachSetup } from '../logic/persist';
import { dealSquads, headcount, MAX_PEOPLE, MIN_SQUAD, moveOn, reseat, teamsFor } from '../logic/squads';
import { createTable, type Lexicon } from './table';
import { drawWord, levelAt, openSeen, packSeen, parseWords, playedWord, type Seen, type StoredSeen, type Words } from '../logic/words';

/* ─────────────────────────── Signals ─────────────────────────── */

export const setup = signal<TlumachSetup>(defaultSetup());
export const play = signal<Game | null>(null);
export const wordsState = signal<'idle' | 'loading' | 'ready' | 'failed'>('idle');

let words: Words | null = null;
/** The language of `words`. Every language remembers its own: a memory is a list of places in a list. */
let lang: string = FALLBACK_LANGUAGE;
/** The memories as they were stored, until their words are here. */
let stored: Record<string, StoredSeen | null> = {};
let seen: Seen | null = null;
/** Turns people have explained this evening, so a game set up anew does not start with the same ones again. */
let said: ReadonlyMap<string, number> = new Map();

/* ─────────────────────────── Boot ─────────────────────────── */

let persisting = false;
let remember = false;

export function bootTlumach(raw: ReadonlyMap<string, string>, read: Reader): void {
  // A visit in a browser leaves nothing behind but the setup and the game: its words are drawn at random,
  // and only the open page knows which ones have been.
  remember = isInstalled();
  batch(() => {
    setup.value = read(KEYS.setup, parseSetup) ?? defaultSetup();
    stored = remember ? Object.fromEntries(Object.keys(LANGUAGES).map((l) => [l, read(perLangKey(KEYS.seen, l), parseSeen)])) : {};
    seen = words && openSeen(stored[lang] ?? null, words);
    const g = read(KEYS.game, (raw) => parseGame(raw));
    // A finished game is not offered again; a running turn comes back covered.
    play.value = g && g.phase !== 'end' ? cover(g, g.turn?.left ?? 0) : null;
  });
  if (!remember && raw.has(KEYS.seen)) schedule(KEYS.seen, () => undefined);
  if (persisting) return;
  persisting = true;
  effect(() => {
    const v = setup.value;
    schedule(KEYS.setup, () => v);
  });
  effect(() => {
    const v = play.value;
    schedule(KEYS.game, () => v ?? undefined, 0);
  });
}

export function resetTlumach(): void {
  batch(() => {
    setup.value = defaultSetup();
    play.value = null;
  });
  stored = {};
  seen = words && openSeen(null, words);
  said = new Map();
}

/** A backup's setup (the same parser as at boot). */
export function restoreSetup(raw: unknown): void {
  const s = parseSetup(raw);
  if (s) setup.value = s;
}

/** For tests and the dev hook. */
export const memory = (): Seen | null => seen;

/** The word has been played, so its turn comes again only in the next circle. */
export function played(word: string): void {
  if (!words || !seen) return;
  playedWord(words, seen, word);
  if (remember) schedule(perLangKey(KEYS.seen, lang), () => packSeen(seen!));
}

/* ─────────────────────────── Words ─────────────────────────── */

let retried = false;
const lists = perLanguage<Words>(
  {
    uk: () =>
      Promise.all([import('../content/uk/words-easy.txt?raw'), import('../content/uk/words-normal.txt?raw'), import('../content/uk/words-hard.txt?raw')]).then(([e, n, h]) => ({
        easy: parseWords(e.default),
        normal: parseWords(n.default),
        hard: parseWords(h.default),
      })),
    de: () =>
      Promise.all([import('../content/de/words-easy.txt?raw'), import('../content/de/words-normal.txt?raw'), import('../content/de/words-hard.txt?raw')]).then(([e, n, h]) => ({
        easy: parseWords(e.default),
        normal: parseWords(n.default),
        hard: parseWords(h.default),
      })),
    en: () =>
      Promise.all([import('../content/en/words-easy.txt?raw'), import('../content/en/words-normal.txt?raw'), import('../content/en/words-hard.txt?raw')]).then(([e, n, h]) => ({
        easy: parseWords(e.default),
        normal: parseWords(n.default),
        hard: parseWords(h.default),
      })),
  },
  (list, l) => {
    if (seen) stored[lang] = packSeen(seen);
    words = list;
    lang = l;
    seen = openSeen(stored[l] ?? null, list);
    wordsState.value = 'ready';
  },
  'tlumach',
);

/** Load the word lists once (a separate chunk). A failure is reported in `wordsState`, never silent. */
export function loadWords(): Promise<void> {
  if (words) return Promise.resolve();
  wordsState.value = 'loading';
  return lists.load().catch(() => void (wordsState.value = 'failed'));
}

/** «Спробувати ще». Browsers may keep refusing a module that failed once, so the second time the page reloads. */
export function retryWords(): void {
  if (retried) location.reload();
  else {
    retried = true;
    void loadWords();
  }
}

/* ─────────────────────────── Setup ─────────────────────────── */

export function patchSetup(patch: Partial<TlumachSetup>): void {
  setup.value = { ...setup.value, ...patch };
}

/** Another number of teams. Players who were split are split again: there is no fair way to keep the old teams. */
export function setTeamCount(n: number): void {
  const s = setup.value;
  patchSetup({ teams: resizeTeams(s.teams, n), squads: s.squads && dealSquads(s.squads.flat(), n) });
}
export const setTeamName = (i: number, name: string): void => patchSetup({ teams: renameTeam(setup.value.teams, i, name) });
export const otherNames = (): void => patchSetup({ teams: redrawNames(setup.value.teams) });

/* ─────────────────────────── The people, when they are split ─────────────────────────── */

/** Who is marked in the phone's list, each name once. */
const present = (): string[] => presentNames(roster.value, MAX_PEOPLE);
export const presentCount = (): number => present().length;

/** The most teams that can be made: with names, two people to a team at least. */
export const maxTeams = (): number => {
  const s = setup.value.squads;
  return s ? Math.max(setup.value.teams.length, Math.min(MAX_TEAMS, teamsFor(headcount(s)))) : MAX_TEAMS;
};

/** «Поділити» and «Перемішати»: everybody in the list, at random. */
export function splitPeople(): boolean {
  const names = present();
  const teams = setup.value.teams.length;
  if (names.length < teams * MIN_SQUAD) return false;
  patchSetup({ squads: dealSquads(names, teams) });
  rememberPeople(names.length);
  return true;
}

/** The list has changed since the split: the teams stay as they are, the difference is seated. */
export function seatPeople(): void {
  const { squads, teams } = setup.value;
  if (!squads) return;
  const names = present();
  // Too few are here tonight: the split was optional, so the game goes on without it.
  if (names.length < teams.length * MIN_SQUAD) return unsplit();
  const now = new Set(names);
  if (headcount(squads) === names.length && squads.flat().every((n) => now.has(n))) return;
  patchSetup({ squads: reseat(squads, names) });
  rememberPeople(names.length);
}

export const unsplit = (): void => patchSetup({ squads: null });
export const movePlayer = (name: string): void => patchSetup({ squads: setup.value.squads && moveOn(setup.value.squads, name) });

/** Switch a level; the last one stays on. */
export function toggleLevel(l: Level, on: boolean): void {
  const cur = setup.value.levels;
  const next = on ? [...cur, l] : cur.filter((x) => x !== l);
  if (next.length) patchSetup({ levels: next });
}

/** The target of the next game: the chosen one, or by the number of teams. */
export const targetFor = (s: Pick<TlumachSetup, 'target'>, teams: number): number => (s.target === 'auto' ? autoTarget(teams) : s.target);

/** Words in the hat of the next game. */
export const hatFor = (s: Pick<TlumachSetup, 'hatSize'>, teams: number): number => (s.hatSize === 'auto' ? autoHat(teams) : s.hatSize);

/** `n` new words for a hat, level by level. */
export function fillHat(levels: readonly Level[], n: number): string[] {
  const out: string[] = [];
  for (let k = 0; k < n; k++) {
    const word = drawWord(words!, seen!, levelAt(levels, 1, k), out);
    // A list smaller than the hat would repeat itself.
    if (!out.includes(word)) out.push(word);
  }
  return out;
}

export function newGame(): boolean {
  const s = setup.value;
  if (s.hat && !words) return false;
  const cfg: Config = { sec: s.sec, target: targetFor(s, s.teams.length), penalty: s.penalty, lastWord: s.lastWord, levels: s.levels };
  play.value = createGame(s.teams, cfg, randInt(s.teams.length), s.squads, said, s.hat ? fillHat(s.levels, hatFor(s, s.teams.length)) : null);
  return true;
}

export function endGame(): void {
  if (play.value) said = new Map([...said, ...turnsSaid(play.value)]);
  play.value = null;
}

/** Marked on the menu and offered on the home screen. */
export const hasUnfinished = (): boolean => play.value !== null && play.value.phase !== 'end';

/* ─────────────────────────── The turn ─────────────────────────── */

export const lexicon: Lexicon = {
  ready: () => words !== null,
  next: (g, k) => drawWord(words!, seen!, levelAt(g.cfg.levels, g.round, k), turnWords(g)),
  played,
};
export const table = createTable(play, lexicon);
export const { msLeft, syncClock, canShow, startTurn, give, tick, pause, resumeTurn, giveLast } = table;

/* ─────────────────────────── Steps ─────────────────────────── */

const step = (fn: (g: Game) => Game): boolean => {
  const g = play.value;
  const next = g && fn(g);
  if (next === g) return false;
  play.value = next;
  return true;
};

export const flipWord = (i: number): boolean => step((g) => mark(g, i));
export const reopenList = (): boolean => step(uncommit);
/** Somebody else explains this turn. */
export const nextPerson = (): boolean => step(passOver);
export function playWithoutNames(): boolean {
  if (!step(dropNames)) return false;
  unsplit();
  return true;
}

/** The people of the list, marked anew between two turns, take their places. */
export function changeSquads(): boolean {
  const names = present();
  if (!step((g) => changePeople(g, names))) return false;
  // The next game is set up with the same teams.
  const g = play.value!;
  if (g.teams.length === setup.value.teams.length) patchSetup({ squads: g.squads!.map((s) => s.map((m) => m.name)) });
  rememberPeople(names.length);
  return true;
}

export const finishGame = (): boolean => step(finish);

export const playAgain = (): boolean => step((g) => (g.hat && !words ? g : rematch(g, g.hat && g.phase === 'end' ? fillHat(g.cfg.levels, g.hat.words.length) : null)));

export const nextTurn = (): boolean => step(commit);

// Recording started while a word was on screen (iOS): cover it.
effect(() => {
  if (screenCaptured.value) pause();
});
