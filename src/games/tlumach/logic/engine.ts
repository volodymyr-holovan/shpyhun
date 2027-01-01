/**
 * Alias rules (docs/concepts/11-tlumach.md §1, §3): pure functions over one JSON value.
 *
 * The engine never reads a clock: every step that cares is told the milliseconds left. A step that
 * does not apply in the current phase returns the very same object. Words come from a `draw`
 * callback, called only once the step is accepted, so an ignored tap never burns a word.
 */
import type { Level } from '../content/lint';
import { MIN_SQUAD, reseat } from './squads';

export const MIN_TEAMS = 2;
export const MAX_TEAMS = 6;
export const SECONDS = [30, 45, 60, 90] as const;
export const TARGETS = [20, 30, 50, 100] as const;
/** The word on screen at the signal: everybody may guess it, only the team that is playing, or nobody (§1.3). */
export const LAST_WORDS = ['all', 'own', 'off'] as const;
export type LastWord = (typeof LAST_WORDS)[number];
/** The last word: how long it may be guessed. */
export const LAST_MS = 15_000;
/** A word on screen for less than this when the time runs out was never really in play. */
export const FRESH_MS = 2_000;
/** Words in the hat (§14); «auto» counts them by the teams. */
export const HAT_SIZES = [20, 40, 60] as const;
/** «Ніхто» took the last word. */
export const NOBODY = -1;
/** Turns kept for the strip. */
export const DONE_MAX = 60;

/** ok +1 · skip −1 (0 with the penalty off) · none 0: taken out by the table, or unresolved at the signal. */
export type Mark = 'ok' | 'skip' | 'none';
export type Phase = 'ready' | 'turn' | 'last' | 'review' | 'end';

export interface TurnWord {
  w: string;
  m: Mark;
  /** On screen when the time ran out: it can be counted or not, but nobody skipped it. */
  late?: true;
  /** The mark it had, when the review changed it (gone again when it is put back). */
  o?: Mark;
}

export interface Turn {
  words: TurnWord[];
  /** The word on screen (`turn`, `last`); empty in the review. */
  cur: string;
  /** Milliseconds left at the last step: of the turn, or of the shared last word. */
  left: number;
  /** The word is covered: paused, focus lost, or loaded from storage. */
  hidden: boolean;
  /** The shared last word and who took it (a team, NOBODY, or null while it is open). */
  last: { w: string; to: number | null; /** Who had it before the review changed that. */ o?: number } | null;
}

export interface Config {
  sec: number;
  target: number;
  /** «Пропуск» costs a point. */
  penalty: boolean;
  /** Who may guess the word that is on screen at the signal. */
  lastWord: LastWord;
  levels: Level[];
}

/** What is allowed to the explainer: words, gestures only, one word only. */
export type Stage = 0 | 1 | 2;
export const STAGES = 3;

/** «Капелюх» (§14): the same words three times. */
export interface Hat {
  words: string[];
  /** In the hat when the running turn began. What the turn has taken out of it leaves only on `commit`. */
  left: string[];
  stage: Stage;
}

/** Somebody in a team, and how many turns they have explained. */
export interface Member {
  name: string;
  turns: number;
}

export interface Game {
  v: 1;
  teams: string[];
  scores: number[];
  /** Who is in which team, when the players were split; null when the table sat down by itself. */
  squads: Member[][] | null;
  /** Who explains now: an index into the squad of the team whose turn it is. 0 without names. */
  who: number;
  cfg: Config;
  /** The hat, or null in the usual game. With a hat `cfg.target` and `cfg.lastWord` mean nothing. */
  hat: Hat | null;
  /** Circle number, from 1. */
  round: number;
  /** Teams playing this circle, in turn order (all of them, or the tied leaders in an extra circle). */
  order: number[];
  /** Whose turn: an index into `order`. */
  pos: number;
  extra: boolean;
  /** The team that opened the game; «Ще раз» moves on from it. */
  starter: number;
  phase: Phase;
  turn: Turn | null;
  /** Ended by hand: whoever leads has won. */
  early: boolean;
  /** …and not every team has had as many turns as the others. */
  unequal?: boolean;
  /** The turns that are over, for the strip at the top: whose, and how many points. */
  done: [team: number, points: number][];
  /** The game as it was in the last review, so the list can be reopened until the next turn starts. */
  back: Omit<Game, 'back'> | null;
}

/** The next word: one of `from`, or any word nobody has seen (null, the usual game). */
export type Draw = (from: readonly string[] | null) => string;

/** The automatic target: more teams, fewer points, about the same evening. */
export const autoTarget = (teams: number): number => (teams <= 3 ? 30 : 20);
/** Enough words for every team to explain once before the hat is empty. */
export const autoHat = (teams: number): number => Math.max(30, teams * 10);

/** Every team once, starting from `first`. */
const circle = (n: number, first: number): number[] => Array.from({ length: n }, (_, i) => (first + i) % n);

/** The member who has explained least; between equals, the first in the order of the squad. */
const nextUp = (squad: readonly Member[]): number => squad.reduce((best, m, i) => (m.turns < squad[best]!.turns ? i : best), 0);

/** Name the explainer of the turn that is about to start. */
const seat = (g: Game): Game => ({ ...g, who: g.squads && g.phase === 'ready' ? nextUp(g.squads[teamNow(g)]!) : 0 });

/**
 * `said`: turns people have explained before this game, so that a new one goes on from there.
 * `hat`: the words to be played three times, all different; null for the usual game.
 */
export function createGame(
  teams: readonly string[],
  cfg: Config,
  starter: number,
  squads: readonly (readonly string[])[] | null = null,
  said: ReadonlyMap<string, number> = new Map(),
  hat: readonly string[] | null = null,
): Game {
  const n = teams.length;
  if (n < MIN_TEAMS || n > MAX_TEAMS) throw new RangeError(`teams: ${n}`);
  if (squads && (squads.length !== n || squads.some((s) => s.length < MIN_SQUAD))) throw new RangeError('squads');
  if (hat && (hat.length === 0 || new Set(hat).size !== hat.length)) throw new RangeError('hat');
  return seat({
    v: 1,
    teams: teams.slice(),
    scores: teams.map(() => 0),
    squads: squads
      ? squads.map((s) => {
          // Only the difference inside a team matters.
          const least = Math.min(...s.map((name) => said.get(name) ?? 0));
          return s.map((name) => ({ name, turns: (said.get(name) ?? 0) - least }));
        })
      : null,
    who: 0,
    cfg: { ...cfg, levels: cfg.levels.slice() },
    hat: hat ? { words: hat.slice(), left: hat.slice(), stage: 0 } : null,
    round: 1,
    order: circle(n, starter),
    pos: 0,
    extra: false,
    starter,
    phase: 'ready',
    turn: null,
    early: false,
    done: [],
    back: null,
  });
}

/** The team whose turn it is (or was, in the review). */
export function teamNow(g: Game): number {
  return g.order[g.pos]!;
}

/** Who explains this turn, or null when the players were not split. */
export const explainer = (g: Game): string | null => g.squads?.[teamNow(g)]?.[g.who]?.name ?? null;

/** Turns explained so far, by name. */
export const turnsSaid = (g: Game): Map<string, number> => new Map((g.squads ?? []).flat().map((m) => [m.name, m.turns]));

/** Somebody else explains: the next person of the same team. Whoever was passed over is asked again next time. */
export function passOver(g: Game): Game {
  const squad = g.squads?.[teamNow(g)];
  if (g.phase !== 'ready' || !squad || squad.length < 2) return g;
  return { ...g, who: (g.who + 1) % squad.length };
}

/**
 * People came or left between two turns. Teams and scores stay; a newcomer is level with the team, so
 * they neither wait for a whole circle nor owe one. The last list can no longer be reopened.
 */
export function changePeople(g: Game, names: readonly string[]): Game {
  if (g.phase !== 'ready' || !g.squads || names.length < g.teams.length * MIN_SQUAD) return g;
  const said = turnsSaid(g);
  if (said.size === names.length && names.every((n) => said.has(n))) return g;
  const squads = reseat(
    g.squads.map((s) => s.map((m) => m.name)),
    names,
  ).map((s) => {
    const known = s.filter((n) => said.has(n)).map((n) => said.get(n)!);
    const level = known.length ? Math.min(...known) : 0;
    return s.map((name) => ({ name, turns: said.get(name) ?? level }));
  });
  return seat({ ...g, squads, back: null });
}

/** The table goes on without names. */
export const dropNames = (g: Game): Game => (g.phase === 'ready' && g.squads ? { ...g, squads: null, who: 0, back: null } : g);

/* ─────────────────────────── The hat ─────────────────────────── */

/** Words still in the hat after what this turn has guessed; the one on screen is among them. */
export function inHat(g: Game): string[] {
  if (!g.hat) return [];
  const out = new Set((g.turn?.words ?? []).filter((w) => w.m === 'ok').map((w) => w.w));
  return g.hat.left.filter((w) => !out.has(w));
}

/** The hat holds nothing but the word on screen: there is nothing to skip it for. */
export const lastInHat = (g: Game): boolean => g.hat !== null && inHat(g).length === 1;

/** What the next word may be: not the one just put back, and those skipped in this turn only when nothing else is left. */
function pool(g: Game, just: string): string[] {
  const all = inHat(g).filter((w) => w !== just);
  const skipped = new Set(g.turn!.words.filter((w) => w.m !== 'ok').map((w) => w.w));
  const fresh = all.filter((w) => !skipped.has(w));
  return fresh.length ? fresh : all;
}

/* ─────────────────────────── The turn ─────────────────────────── */

export function start(g: Game, draw: Draw): Game {
  if (g.phase !== 'ready') return g;
  return { ...g, phase: 'turn', back: null, turn: { words: [], cur: draw(g.hat ? g.hat.left : null), left: g.cfg.sec * 1000, hidden: false, last: null } };
}

/** «Вгадали» or «Пропуск» with `left` ms on the clock. At zero the tap came too late: the turn is over. */
export function answer(g: Game, m: 'ok' | 'skip', left: number, draw: Draw, shownFor = FRESH_MS): Game {
  if (g.phase !== 'turn' || g.turn!.hidden) return g;
  if (left <= 0) return timeUp(g, shownFor);
  const t = g.turn!;
  const rest = clampLeft(t, left);
  if (!g.hat) return { ...g, turn: { ...t, words: [...t.words, { w: t.cur, m }], cur: draw(null), left: rest } };
  if (m === 'skip' && lastInHat(g)) return g;
  // A word that came back in the same turn counts once, the way it ended.
  const next: Game = { ...g, turn: { ...t, words: [...t.words.filter((w) => w.w !== t.cur), { w: t.cur, m }], left: rest } };
  const from = pool(next, t.cur);
  // The hat is empty: the turn ends here, whatever is left on the clock.
  if (from.length === 0) return { ...next, phase: 'review', turn: { ...next.turn!, cur: '', left: 0 } };
  return { ...next, turn: { ...next.turn!, cur: draw(from) } };
}

/** The clock can only run down, whatever the caller measured. */
const clampLeft = (t: Turn, left: number): number => Math.max(0, Math.min(t.left, Math.round(left)));

/** Pause, blur, a call, back: the clock stops and the word is covered. Safe to repeat. */
export function cover(g: Game, left: number): Game {
  if ((g.phase !== 'turn' && g.phase !== 'last') || g.turn!.hidden) return g;
  // Interrupted during the shared last word: it stays covered for good, only the question remains.
  const rest = g.phase === 'last' ? 0 : clampLeft(g.turn!, left);
  return { ...g, turn: { ...g.turn!, left: rest, hidden: true } };
}

export function uncover(g: Game): Game {
  if (g.phase !== 'turn' || !g.turn!.hidden) return g;
  return { ...g, turn: { ...g.turn!, hidden: false } };
}

/**
 * The time ran out. In the turn: a word that has just appeared is dropped (`dropped()` names it),
 * otherwise it is played on (`cfg.lastWord`) or listed as «не встигли». In `last`: the word is covered.
 */
export function timeUp(g: Game, shownFor: number): Game {
  const t = g.turn;
  if (g.phase === 'last' && t) return t.left === 0 && t.hidden ? g : { ...g, turn: { ...t, left: 0, hidden: true } };
  if (g.phase !== 'turn' || !t || t.hidden) return g;
  if (shownFor < FRESH_MS) return { ...g, phase: 'review', turn: { ...t, cur: '', left: 0 } };
  if (g.cfg.lastWord !== 'off' && !g.hat) return { ...g, phase: 'last', turn: { ...t, left: LAST_MS, last: { w: t.cur, to: null } } };
  return { ...g, phase: 'review', turn: { ...t, words: [...t.words.filter((w) => !g.hat || w.w !== t.cur), { w: t.cur, m: 'none', late: true }], cur: '', left: 0 } };
}

/** The turn ends where it stands: its phone is gone. What was guessed counts, the word on screen does not. */
export function cut(g: Game): Game {
  const t = g.turn;
  if ((g.phase !== 'turn' && g.phase !== 'last') || !t) return g;
  return { ...g, phase: 'review', turn: { ...t, cur: '', left: 0, hidden: false, last: t.last && { w: t.last.w, to: NOBODY } } };
}

/** Teams that may take the last word: the one playing, or all of them; in an extra circle only those still in it. */
export function lastTakers(g: Game): number[] {
  if (g.cfg.lastWord === 'own') return [teamNow(g)];
  const all = g.teams.map((_, i) => i);
  return g.extra ? all.filter((i) => g.order.includes(i)) : all;
}

/** Who guessed the last word: a team or NOBODY. Works again in the review, to correct it. */
export function takeLast(g: Game, to: number): Game {
  const t = g.turn;
  if ((g.phase !== 'last' && g.phase !== 'review') || !t?.last) return g;
  if (to !== NOBODY && !lastTakers(g).includes(to)) return g;
  if (g.phase === 'review' && t.last.to === to) return g;
  const was = t.last.o ?? t.last.to;
  const last = { w: t.last.w, to, ...(was !== null && was !== to ? { o: was } : {}) };
  return { ...g, phase: 'review', turn: { ...t, cur: '', left: 0, hidden: false, last } };
}

/* ─────────────────────────── The review ─────────────────────────── */

/** The first tap turns a slip of the thumb round, whichever way it went; the second takes the word out. */
const CYCLE: Record<Mark, readonly Mark[]> = { ok: ['ok', 'skip', 'none'], skip: ['skip', 'ok', 'none'], none: ['none', 'ok', 'skip'] };

/** One tap on a listed word: +1 → −1 → 0, or −1 → +1 → 0; with the penalty off +1 ↔ 0; a late word 0 ↔ +1. */
export function mark(g: Game, i: number): Game {
  const w = g.turn?.words[i];
  if (g.phase !== 'review' || !w) return g;
  const was = w.o ?? w.m;
  if (w.late) return setMark(g, i, w.m === 'ok' ? 'none' : 'ok');
  if (g.cfg.penalty) return setMark(g, i, CYCLE[was][(CYCLE[was].indexOf(w.m) + 1) % 3]!);
  return setMark(g, i, w.m === 'ok' ? 'skip' : 'ok');
}

/** The same, said outright: what a tap on another phone has made of the word. */
export function setMark(g: Game, i: number, m: Mark): Game {
  const w = g.turn?.words[i];
  // Nobody skipped a word that was on screen when the time ran out.
  if (g.phase !== 'review' || !w || w.m === m || (w.late && m === 'skip')) return g;
  const was = w.o ?? w.m;
  const next: TurnWord = { w: w.w, m, ...(w.late ? { late: true as const } : {}), ...(was !== m ? { o: was } : {}) };
  const words = g.turn!.words.map((x, k) => (k === i ? next : x));
  return { ...g, turn: { ...g.turn!, words } };
}

const pointsOf = (g: Game, m: Mark): number => (m === 'ok' ? 1 : m === 'skip' && g.cfg.penalty ? -1 : 0);

/** The turn's points for its own team. Never below zero, so a score never falls. */
export function turnTotal(g: Game): number {
  const t = g.turn;
  if (!t) return 0;
  const own = Math.max(0, t.words.reduce((s, w) => s + pointsOf(g, w.m), 0));
  return own + (t.last?.to === teamNow(g) ? 1 : 0);
}

/* ─────────────────────────── The score ─────────────────────────── */

const strip = (g: Game): Omit<Game, 'back'> => {
  const { back: _, ...rest } = g;
  return rest;
};

/** Teams with the best score among those still playing. */
export function leaders(g: Game): number[] {
  const best = Math.max(...g.order.map((i) => g.scores[i]!));
  return g.order.filter((i) => g.scores[i] === best);
}

/** Has anyone reached the target? (The circle is played to its end all the same.) */
export const reached = (g: Game): boolean => !g.hat && g.scores.some((s) => s >= g.cfg.target);

/** The full length of the race: the target, or, with a hat, a little more than the leader has. */
export const raceLength = (g: Game): number => (g.hat ? Math.max(g.hat.words.length, ...g.scores.map((s) => s * 1.15)) : g.cfg.target);

/** The hat after the turn: what was guessed is out of it; an empty one is filled again for the next stage. Null: that was the last. */
function hatAfter(g: Game): Hat | null {
  const hat = g.hat!;
  const left = inHat(g);
  if (left.length) return { ...hat, left };
  return hat.stage + 1 < STAGES ? { ...hat, left: hat.words, stage: (hat.stage + 1) as Stage } : null;
}

/** «Далі»: add the turn to the score and move on: next team, next circle, an extra circle, or the end. */
export function commit(g: Game): Game {
  if (g.phase !== 'review' || !g.turn) return g;
  const team = teamNow(g);
  const scores = g.scores.slice();
  scores[team] = scores[team]! + turnTotal(g);
  const to = g.turn.last?.to;
  if (typeof to === 'number' && to !== NOBODY && to !== team) scores[to] = scores[to]! + 1;
  const squads = g.squads?.map((s, i) => (i === team ? s.map((m, k) => (k === g.who ? { ...m, turns: m.turns + 1 } : m)) : s)) ?? null;
  const next: Game = { ...g, done: [...g.done, [team, turnTotal(g)] as [number, number]].slice(-DONE_MAX), scores, squads, phase: 'ready', turn: null, back: strip(g), pos: g.pos + 1 };
  if (g.hat) {
    const hat = hatAfter(g);
    // The third time the hat is empty the game is over; those who share the lead have won together.
    if (!hat) return seat({ ...next, phase: 'end', pos: 0, order: leaders(next) });
    return seat({ ...next, hat, ...(next.pos < g.order.length ? {} : { round: g.round + 1, pos: 0 }) });
  }
  if (next.pos < g.order.length) return seat(next);
  // The circle is complete: everybody has had the same number of turns.
  if (!g.extra && !reached(next)) return seat({ ...next, round: g.round + 1, pos: 0 });
  const top = leaders(next);
  if (top.length === 1) return seat({ ...next, phase: 'end', pos: 0, order: top });
  return seat({ ...next, round: g.round + 1, pos: 0, order: top, extra: true });
}

/** Reopen the last list, until the next turn starts. */
export function uncommit(g: Game): Game {
  if ((g.phase !== 'ready' && g.phase !== 'end') || !g.back) return g;
  return { ...g.back, back: null };
}

/** «Завершити й порахувати»: the listed turn counts, a running one does not. Who leads has won. */
export function finish(g: Game): Game {
  if (g.phase === 'end') return g;
  const c = g.phase === 'review' ? commit(g) : g;
  if (c.phase === 'end') return c;
  return { ...c, phase: 'end', turn: null, early: true, who: 0, pos: 0, order: leaders({ ...c, order: c.teams.map((_, i) => i) }), ...(c.pos !== 0 && !c.hat ? { unequal: true } : {}) };
}

/** Did some teams have fewer turns when the game was ended by hand? */
export const unequal = (g: Game): boolean => g.early && g.unequal === true;

/** The winner, or null when the lead is shared or nobody has a point. */
export const winner = (g: Game): number | null => (g.phase === 'end' && g.order.length === 1 ? g.order[0]! : null);

/** The game is over and nobody is alone on top. */
export const tied = (g: Game): boolean => g.phase === 'end' && g.order.length > 1 && g.scores.some((s) => s > 0);

/** The same teams, people and settings from zero; the next team starts, and so do those who explained least. A hat needs new words. */
export function rematch(g: Game, hat: readonly string[] | null = null): Game {
  if (g.phase !== 'end' || !!g.hat !== !!hat) return g;
  return createGame(g.teams, g.cfg, (g.starter + 1) % g.teams.length, g.squads?.map((s) => s.map((m) => m.name)) ?? null, turnsSaid(g), hat);
}

/** Teams from first to last; between equals, whoever plays sooner in a circle. */
export function standings(g: Game): number[] {
  const n = g.teams.length;
  const seatOf = (i: number) => (i - g.starter + n) % n;
  return g.teams.map((_, i) => i).sort((a, b) => g.scores[b]! - g.scores[a]! || seatOf(a) - seatOf(b));
}

/** Every word of the running turn, so it counts as seen after a reload. */
export const turnWords = (g: Game | null): string[] => {
  const t = g?.turn ?? null;
  if (!t) return [];
  return [...t.words.map((w) => w.w), ...(t.cur ? [t.cur] : []), ...(t.last ? [t.last.w] : [])];
};
