/**
 * The game as one phone plays it: the same rules (logic/engine.ts), and beside them what the table
 * reads when all is over. Every death and every verdict goes through here and leaves its lines in
 * `log`; the end of the game waits until the news that decided it has been read out (`news`).
 * Online rooms use the engine directly and never keep a log.
 */
import {
  applyDawn,
  advanceVote,
  alive,
  checkAnswer,
  compareAnswer,
  dayNumber,
  dealNext,
  eliminateByVote,
  finishIfWon,
  kamikazePick,
  mafiaTarget,
  removePlayer,
  resolveDawn,
  startDay,
  startFirst,
  startNight,
  startVote,
  voteOutcome,
  isAlive,
  type Chapter,
  type Deed,
  type MafiaGame,
} from './engine';
import { holdClock, openClock, releaseClock } from './clock';
import type { RoleId } from './roles';

/** More nights and days than thirty players can live through. */
export const LOG_MAX = 80;

/** Add to the chapter of this night or day, opening it if needed. Games of version 1.5 have no log and get none. */
function write(g: MafiaGame, n: number, day: boolean, add: Partial<Pick<Chapter, 'deeds' | 'out'>>): MafiaGame {
  if (!g.log) return g;
  const log = g.log.slice();
  const last = log[log.length - 1];
  const here = last && last.n === n && last.day === day ? last : null;
  const next: Chapter = { n, day, deeds: [...(here?.deeds ?? []), ...(add.deeds ?? [])], out: [...(here?.out ?? []), ...(add.out ?? [])] };
  if (here) log[log.length - 1] = next;
  else log.push(next);
  return { ...g, log: log.slice(-LOG_MAX) };
}

/** Who has left between two states, in the order it happened where the engine tells it. */
function left(before: MafiaGame, after: MafiaGame): Chapter['out'] {
  const gone = after.players.flatMap((p, i) => (before.players[i]!.alive && !p.alive ? [i] : []));
  const order = [...after.dead.filter((s) => gone.includes(s)), ...gone.filter((s) => !after.dead.includes(s))];
  return order.map((seat) => ({ seat, cause: after.players[seat]!.out!.cause }));
}

/** What everybody did tonight, in the order the roles woke. */
function deeds(g: MafiaGame): Deed[] {
  const c = g.choices;
  const list: Deed[] = [];
  const add = (role: RoleId, to: number | readonly number[] | undefined, yes?: boolean) => {
    if (to !== undefined) list.push({ role, to: typeof to === 'number' ? [to] : [...to], ...(yes === undefined ? {} : { yes }) });
  };
  if (c.cupid) add('cupid', c.cupid);
  add('courtesan', c.courtesan);
  add('mafia', mafiaTarget(g, null) ?? undefined);
  if (c.don !== undefined) add('don', c.don, checkAnswer(g, 'don', c.don));
  add('maniac', c.maniac);
  add('doctor', c.doctor);
  add('bodyguard', c.bodyguard);
  if (c.commissar !== undefined) add(g.sergeantPromoted ? 'sergeant' : 'commissar', c.commissar, checkAnswer(g, 'commissar', c.commissar));
  if (c.journalist) add('journalist', c.journalist, compareAnswer(g, ...c.journalist));
  return list;
}

/** A death or a verdict: if it ended the game, it is read out before the winner is named. */
const told = (g: MafiaGame): MafiaGame => (g.phase === 'end' ? { ...g, news: true } : g);

/** The card is hidden and the phone goes on. After the last one the day waits for a tap to start its clock. */
export function passOn(g: MafiaGame, now: number): MafiaGame {
  const next = dealNext(g);
  return next.phase === 'day' ? openClock(next, now, false) : next;
}

/** The host has the phone: the night, or Day 1. */
export function begin(g: MafiaGame, now: number): MafiaGame {
  const next = startFirst(g);
  return next.phase === 'day' ? openClock(next, now, true) : next;
}

export function dawn(g: MafiaGame): MafiaGame {
  if (g.phase !== 'night') return g;
  const d = resolveDawn(g);
  const next = applyDawn(g, d);
  return told(write(next, g.night, false, { deeds: deeds(g), out: left(g, next) }));
}

/** The Kamikaze takes somebody along. */
export function takeAlong(g: MafiaGame, target: number): MafiaGame {
  const next = kamikazePick(g, target);
  if (next === g) return g;
  const byDay = g.report === 'vote';
  return told(write(next, byDay ? dayNumber(g) : g.night, byDay, { out: left(g, next) }));
}

/** From the morning to the talk, from the verdict to the night, from the last news to the winner. */
export function goOn(g: MafiaGame, now: number): MafiaGame {
  if (g.phase === 'end') {
    const { news: _read, ...rest } = g;
    return rest;
  }
  if (g.phase !== 'morning' || g.kamikaze !== null) return g;
  if (g.report === 'dawn') return openClock(startDay(g), now, true);
  const { clock: _day, ...rest } = g;
  return startNight(rest);
}

/** The vote: everybody alive is on the list. */
export function openVote(g: MafiaGame, now: number): MafiaGame {
  return g.phase === 'day' ? holdClock(startVote(g, alive(g)), now) : g;
}

/** «Назад»: nothing is decided yet, they talk on. */
export function talkOn(g: MafiaGame, now: number): MafiaGame {
  return g.phase === 'vote' ? releaseClock({ ...g, phase: 'day', vote: null }, now) : g;
}

/** The town's decision: this player, or nobody. */
export function verdict(g: MafiaGame, seat: number | null): MafiaGame {
  if (g.phase !== 'vote' || (seat !== null && (!isAlive(g, seat) || seat === g.alibi))) return g;
  const next: MafiaGame = seat === null ? { ...g, phase: 'morning', report: 'vote', dead: [], vote: null } : eliminateByVote(g, [seat]);
  return told(write(next, dayNumber(g), true, { out: left(g, next) }));
}

/** The hands are counted: the verdict, or another round among those with equal votes. */
export function countHands(g: MafiaGame): MafiaGame {
  const o = voteOutcome(g);
  if (o.kind === 'tie') return advanceVote(g);
  return verdict(g, o.kind === 'out' ? o.seats[0]! : null);
}

/**
 * Somebody goes home. Everybody sees it, so there is nothing to read out: a game this ends goes
 * straight to the winner, and a Kamikaze who follows a lover takes nobody along.
 */
export function leaveGame(g: MafiaGame, seat: number): MafiaGame {
  let next = removePlayer(g, seat);
  if (next === g) return g;
  if (next.kamikaze !== g.kamikaze) next = finishIfWon({ ...next, kamikaze: null });
  const night = g.phase === 'night' || (g.phase === 'morning' && g.report === 'dawn');
  return write(next, night ? g.night : dayNumber(g), !night, { out: left(g, next) });
}

/** A player who is out takes over from the phone: from now on a person holds it and sees everything. One way only. */
export function takeOver(g: MafiaGame, seat: number): MafiaGame {
  if (g.host !== 'phone' || !g.players[seat] || g.players[seat]!.alive || g.phase === 'end') return g;
  return { ...g, host: 'host' };
}
