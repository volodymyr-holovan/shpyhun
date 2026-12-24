/**
 * Alias state (docs/concepts/11-tlumach.md §3, §4.3): the setup, the words with the memory of
 * shown ones, the game in progress and its clock.
 *
 * The clock lives here, on performance.now(); the stored game only holds the milliseconds left at the
 * last step. The game is written at once on every step, never debounced.
 */
import { batch, effect, signal } from '@preact/signals';
import { schedule } from '../../../core/state/storage';
import type { Reader } from '../../../core/state/data';
import { randInt } from '../../../core/logic/random';
import { screenCaptured } from '../../../core/platform/platform';
import { presentNames, roster } from '../../../core/state/roster';
import { rememberPeople } from '../../../core/state/table';
import type { Level } from '../content/lint';
import {
  answer,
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
  start,
  takeLast,
  timeUp,
  turnsSaid,
  turnWords,
  uncommit,
  uncover,
  type Config,
  type Game,
} from '../logic/engine';
import { redrawNames, renameTeam, resizeTeams } from '../logic/names';
import { defaultSetup, KEYS, parseGame, parseSeen, parseSetup, type TlumachSetup } from '../logic/persist';
import { dealSquads, headcount, MAX_PEOPLE, MIN_SQUAD, moveOn, reseat, teamsFor } from '../logic/squads';
import { drawWord, emptySeen, levelAt, markSeen, pruneSeen, returnWord, type Seen, type Words } from '../logic/words';

/* ─────────────────────────── Signals ─────────────────────────── */

export const setup = signal<TlumachSetup>(defaultSetup());
export const play = signal<Game | null>(null);
export const wordsState = signal<'idle' | 'loading' | 'ready' | 'failed'>('idle');

let words: Words | null = null;
let seen: Seen = emptySeen();
/** Turns people have explained this evening, so a game set up anew does not start with the same ones again. */
let said: ReadonlyMap<string, number> = new Map();

/* ─────────────────────────── Boot ─────────────────────────── */

let persisting = false;

export function bootTlumach(_raw: ReadonlyMap<string, string>, read: Reader): void {
  batch(() => {
    setup.value = read(KEYS.setup, parseSetup) ?? defaultSetup();
    seen = read(KEYS.seen, parseSeen) ?? emptySeen();
    const g = read(KEYS.game, (raw) => parseGame(raw));
    // A finished game is not offered again; a running turn comes back covered.
    play.value = g && g.phase !== 'end' ? cover(g, g.turn?.left ?? 0) : null;
  });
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
  seen = emptySeen();
  said = new Map();
}

/** A backup's setup (the same parser as at boot). */
export function restoreSetup(raw: unknown): void {
  const s = parseSetup(raw);
  if (s) setup.value = s;
}

const saveSeen = (): void => schedule(KEYS.seen, () => seen);

/* ─────────────────────────── Words ─────────────────────────── */

let loading: Promise<void> | null = null;
let retried = false;

/** Load the word lists once (a separate chunk). A failure is reported in `wordsState`, never silent. */
export function loadWords(): Promise<void> {
  if (words) return Promise.resolve();
  wordsState.value = 'loading';
  loading ??= Promise.all([import('../content/uk/easy.json'), import('../content/uk/normal.json'), import('../content/uk/hard.json')])
    .then(([e, n, h]) => {
      words = { easy: e.default, normal: n.default, hard: h.default };
      seen = markSeen(pruneSeen(seen, words), words, turnWords(play.value));
      wordsState.value = 'ready';
    })
    .catch(() => {
      loading = null;
      wordsState.value = 'failed';
    });
  return loading;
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
export const targetFor = (s: TlumachSetup): number => (s.target === 'auto' ? autoTarget(s.teams.length) : s.target);

/** Words in the hat of the next game. */
export const hatFor = (s: TlumachSetup): number => (s.hatSize === 'auto' ? autoHat(s.teams.length) : s.hatSize);

/** `n` new words for a hat, level by level, all of them remembered as shown. */
function fillHat(levels: readonly Level[], n: number): string[] {
  const out: string[] = [];
  for (let k = 0; k < n; k++) {
    const r = drawWord(words!, seen, levelAt(levels, 1, k), out);
    seen = r.seen;
    // A list smaller than the hat would repeat itself.
    if (!out.includes(r.word)) out.push(r.word);
  }
  saveSeen();
  return out;
}

export function newGame(): boolean {
  const s = setup.value;
  if (s.hat && !words) return false;
  const cfg: Config = { sec: s.sec, target: targetFor(s), penalty: s.penalty, lastForAll: s.lastForAll, levels: s.levels };
  play.value = createGame(s.teams, cfg, randInt(s.teams.length), s.squads, said, s.hat ? fillHat(s.levels, hatFor(s)) : null);
  return true;
}

export function endGame(): void {
  if (play.value) {
    saveSeen();
    said = new Map([...said, ...turnsSaid(play.value)]);
  }
  play.value = null;
}

/** Marked on the menu and offered on the home screen. */
export const hasUnfinished = (): boolean => play.value !== null && play.value.phase !== 'end';

/* ─────────────────────────── The clock ─────────────────────────── */

/** Two ticks further apart than this mean the page was frozen: that time is not charged. */
const FROZEN_MS = 1500;
/** Taps this soon after a new word are a bounce; after the start or a pause the hand is still arriving. */
export const WORD_GUARD_MS = 250;
export const OPEN_GUARD_MS = 450;

/** performance.now() at which `turn.left` was true. */
let base = 0;
/** When the word was last uncovered, and how long taps are ignored after that. */
let shownAt = 0;
let guard = OPEN_GUARD_MS;
/**
 * Milliseconds that were left when the word on screen first appeared: how long it was in play once the
 * time is out, pauses aside. A word that came back from storage counts as played.
 */
let wordLeft = Infinity;
let lastTick = 0;

const now = (): number => performance.now();
const running = (g: Game | null): boolean => !!g?.turn && !g.turn.hidden && (g.phase === 'turn' || g.phase === 'last');

/** Milliseconds left right now. Time the page was frozen for is not counted. */
export function msLeft(): number {
  const g = play.value;
  if (!g?.turn) return 0;
  if (!running(g)) return g.turn.left;
  const at = now() - lastTick > FROZEN_MS ? lastTick : now();
  return Math.max(0, g.turn.left - (at - base));
}

/** The game was put in place from outside (the dev hook): start its clock now. */
export const syncClock = (): void => {
  wordLeft = Infinity;
  rebase(true);
};

function rebase(open: boolean): void {
  base = shownAt = lastTick = now();
  guard = open ? OPEN_GUARD_MS : WORD_GUARD_MS;
}

/* ─────────────────────────── Steps ─────────────────────────── */

function set(next: Game): boolean {
  if (next === play.value) return false;
  play.value = next;
  return true;
}

/** A word for the running turn: one of `from` (a hat), or a new one, when `k` words have been shown in it before. */
function draw(g: Game, k: number, from: readonly string[] | null): string {
  if (from) return from[randInt(from.length)]!;
  const r = drawWord(words!, seen, levelAt(g.cfg.levels, g.round, k), turnWords(g));
  seen = r.seen;
  return r.word;
}

/** A word may appear: the lists are here, the screen is not recorded, and somebody is looking at it. */
export const canShow = (): boolean => words !== null && !screenCaptured.value && document.visibilityState !== 'hidden';

export function startTurn(): boolean {
  const g = play.value;
  if (!g || !canShow()) return false;
  const next = start(g, (from) => draw(g, 0, from));
  if (next === g) return false;
  rebase(true);
  wordLeft = next.turn!.left;
  saveSeen();
  return set(next);
}

/** «Вгадали» / «Пропуск». Returns what happened, for the sound: nothing, the answer, or the end of the turn (no time, or no words in the hat). */
export function give(m: 'ok' | 'skip'): 'ignored' | 'done' | 'time' {
  const g = play.value;
  if (!g || g.phase !== 'turn' || !running(g) || !words) return 'ignored';
  if (now() - shownAt < guard) return 'ignored';
  const left = msLeft();
  if (left <= 0) return expire() ? 'time' : 'ignored';
  if (!set(answer(g, m, left, (from) => draw(g, g.turn!.words.length + 1, from)))) return 'ignored';
  if (play.value!.phase !== 'turn') return 'time';
  rebase(false);
  wordLeft = left;
  return 'done';
}

/** The time ran out (of the turn, or of the shared last word). */
function expire(): boolean {
  const g = play.value;
  if (!g || !running(g)) return false;
  const word = g.turn!.cur;
  const next = timeUp(g, wordLeft);
  if (next === g) return false;
  // Dropped as too fresh: nobody has played it, so it may come again.
  if (g.phase === 'turn' && !g.hat && !turnWords(next).includes(word)) seen = returnWord(seen, word);
  base = lastTick = now();
  return set(next);
}

/** Called about ten times a second while the clock runs. True when the time has just run out. */
export function tick(): boolean {
  const g = play.value;
  if (!running(g)) return false;
  if (now() - lastTick > FROZEN_MS) {
    pause();
    return false;
  }
  lastTick = now();
  return msLeft() <= 0 ? expire() : false;
}

/** Pause, blur, a call, back, recording: the clock stops and the word is covered. True if it did something. */
export function pause(): boolean {
  const g = play.value;
  return g && running(g) ? set(cover(g, msLeft())) : false;
}

export function resumeTurn(): boolean {
  const g = play.value;
  if (!g || !canShow()) return false;
  const next = uncover(g);
  if (next === g) return false;
  rebase(true);
  return set(next);
}

const step = (fn: (g: Game) => Game): boolean => (play.value ? set(fn(play.value)) : false);

export const giveLast = (to: number): boolean => step((g) => takeLast(g, to));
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

export function finishGame(): boolean {
  saveSeen(); // the words of a turn that is dropped were shown all the same
  return step(finish);
}

export const playAgain = (): boolean => step((g) => (g.hat && !words ? g : rematch(g, g.hat && g.phase === 'end' ? fillHat(g.cfg.levels, g.hat.words.length) : null)));

export function nextTurn(): boolean {
  saveSeen();
  return step(commit);
}

// Recording started while a word was on screen (iOS): cover it.
effect(() => {
  if (screenCaptured.value) pause();
});
