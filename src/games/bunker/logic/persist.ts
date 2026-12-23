/**
 * Parsers for every stored «Бункер» value (`bunker:` keys, docs/concepts/09-bunker.md §8.3).
 * Each returns a clean value built only from own, known fields, or null when the value is unusable,
 * so the reader keeps a copy under `corrupt:*` and reports it (core/state/data.ts). A game is never
 * half-loaded: one inconsistency rejects the whole `bunker:game`.
 */
import { cleanLine } from '../../../core/logic/text';
import { NAME_MAX } from '../../../core/state/roster';
import { CAPS } from '../content/lint';
import { BUILTIN_IDS, LIMITS, sanitizeModule, FORMAT, VERSION, type BunkerModule } from './content';
import { KEY_LETTERS, packKey, USED_MAX, type UsedKeys } from './deal';
import { NOBODY, PHASES, finaleSteps, type BunkerGame, type Finale, type Out, type Took, type Vote } from './engine';
import { CLOCK_MAX, clockLeft, type Clock, type DealView, type OfflineState, type TurnView } from './offline';
import { exclusionsTotal, FEATURES_TOTAL, MAX_PLAYERS, MIN_PLAYERS, places, ROUNDS, THREATS, TRAITS, type PlanKind } from './rules';

export const KEYS = {
  setup: 'bunker:setup',
  game: 'bunker:game',
  history: 'bunker:history',
  builtinPrefs: 'bunker:builtinPrefs',
  modules: 'bunker:modules',
  mod: (id: string) => `bunker:mod:${id}`,
} as const;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const own = (o: Record<string, unknown>, k: string): unknown => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
const isInt = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isStr = (v: unknown, max: number, allowEmpty = false): v is string =>
  typeof v === 'string' && v.length <= max && (allowEmpty || v.trim() !== '');
const intArr = (v: unknown, len: number, min: number, max: number): v is number[] =>
  Array.isArray(v) && v.length === len && v.every((x) => isInt(x, min, max));

/* ─────────────────────────── bunker:setup ─────────────────────────── */

export type PlanSetting = 'auto' | PlanKind;
export const SPEECH_OPTIONS = [0, 30, 45, 60] as const;
export const DISCUSSION_OPTIONS = [0, 60, 120, 180] as const;

export interface BunkerSetup {
  count: number;
  plan: PlanSetting;
  /** Speech timer in seconds (0 = off). */
  speech: number;
  /** Discussion timer in seconds (0 = off). */
  discussion: number;
  /** Active user module ids. */
  modules: string[];
  /** Seats take the present names from the shared roster (set only when on). */
  names?: true;
}

export const DEFAULT_SETUP: BunkerSetup = { count: 6, plan: 'auto', speech: 0, discussion: 0, modules: [] };

const ID_RE = /^[a-z0-9-]{1,40}$/;
const ids = (v: unknown, max: number): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && ID_RE.test(x)))].slice(0, max) : [];

/** Setup is preferences: anything unusable falls back to its default field by field. */
export function parseSetup(raw: unknown): BunkerSetup | null {
  if (!isObj(raw)) return null;
  const pick = <T extends string | number>(v: unknown, opts: readonly T[], d: T): T => (opts.includes(v as T) ? (v as T) : d);
  const count = own(raw, 'count');
  return {
    count: isInt(count, MIN_PLAYERS, MAX_PLAYERS) ? count : DEFAULT_SETUP.count,
    plan: pick(own(raw, 'plan'), ['auto', 'quick', 'full'] as const, 'auto'),
    speech: pick(own(raw, 'speech'), SPEECH_OPTIONS, 0),
    discussion: pick(own(raw, 'discussion'), DISCUSSION_OPTIONS, 0),
    modules: ids(own(raw, 'modules'), LIMITS.modules),
    ...(own(raw, 'names') === true ? { names: true as const } : {}),
  };
}

/* ─────────────────────────── bunker:builtinPrefs ─────────────────────────── */

export interface BuiltinPrefs {
  /** The 16+ module, off by default. */
  adult: boolean;
}

export function parseBuiltinPrefs(raw: unknown): BuiltinPrefs | null {
  if (!isObj(raw)) return null;
  return { adult: own(raw, 'adult') === true };
}

/* ─────────────────────────── bunker:history ─────────────────────────── */

/** The cards of the last 3 games, newest first. */
export interface BunkerHistory {
  games: UsedKeys[];
}
export const HISTORY_GAMES = 3;
const USED_RE = /^[\w-]*$/;
const HASH_RE = /^[0-9a-f]{8}$/;

/** One game's keys. Up to 1.5 it was the catastrophe and the features only, as whole hashes. */
function parseUsed(raw: unknown): UsedKeys {
  if (typeof raw === 'string') return raw.length <= USED_MAX && raw.length % KEY_LETTERS === 0 && USED_RE.test(raw) ? raw : '';
  if (!isObj(raw)) return '';
  const feat = own(raw, 'feat');
  const old = [own(raw, 'cat'), ...(Array.isArray(feat) ? feat.slice(0, FEATURES_TOTAL) : [])];
  // Its keys are told apart by place, so the list ends at the first that is not one.
  const end = old.findIndex((x) => typeof x !== 'string' || !HASH_RE.test(x));
  return (old as string[]).slice(0, end < 0 ? old.length : end).map((x) => packKey(parseInt(x, 16))).join('');
}

export function parseHistory(raw: unknown): BunkerHistory | null {
  if (!isObj(raw) || !Array.isArray(own(raw, 'games'))) return null;
  return { games: (own(raw, 'games') as unknown[]).slice(0, HISTORY_GAMES).map(parseUsed) };
}

/** Add a finished deal to the history (newest first, at most 3). */
export const pushHistory = (h: BunkerHistory, keys: UsedKeys): BunkerHistory => ({
  games: [keys, ...h.games].slice(0, HISTORY_GAMES),
});

/* ─────────────────────────── bunker:modules, bunker:mod:<id> ─────────────────────────── */

export interface ModuleIndexEntry {
  id: string;
  enabled: boolean;
}

/** The index of user modules: unique ids, never a built-in id, at most 50. */
export function parseModuleIndex(raw: unknown): ModuleIndexEntry[] | null {
  if (!Array.isArray(raw)) return null;
  const seen = new Set<string>(BUILTIN_IDS);
  const out: ModuleIndexEntry[] = [];
  for (const e of raw.slice(0, LIMITS.modules * 2)) {
    if (!isObj(e)) continue;
    const id = own(e, 'id');
    if (typeof id !== 'string' || !ID_RE.test(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, enabled: own(e, 'enabled') === true });
    if (out.length >= LIMITS.modules) break;
  }
  return out;
}

/** A stored user module: stored in the export format, sanitised again on boot; the id comes from the key. */
export function parseUserModule(raw: unknown, id: string): BunkerModule | null {
  if (!ID_RE.test(id) || (BUILTIN_IDS as readonly string[]).includes(id)) return null;
  return sanitizeModule(raw, { id })?.module ?? null;
}

/** What a user module is stored as (the export format). */
export const storedModule = (m: BunkerModule): Record<string, unknown> => ({ format: FORMAT, version: VERSION, ...m });

/* ─────────────────────────── bunker:game ─────────────────────────── */

/** Room for the composite «Вік і тіло» line: the sex, the age and the body detail. */
const DOSSIER_TEXT_MAX = CAPS.trait + CAPS.body;

function parseVote(raw: unknown, g: { n: number }): Vote | null {
  if (!isObj(raw)) return null;
  const k = own(raw, 'k');
  const cand = own(raw, 'cand');
  const tally = own(raw, 'tally');
  const tie = own(raw, 'tie');
  const lot = own(raw, 'lot');
  const pending = own(raw, 'pending');
  if (k !== 0 && k !== 1) return null;
  if (!Array.isArray(cand) || cand.length > g.n || !cand.every((s) => isInt(s, 0, g.n - 1)) || new Set(cand).size !== cand.length) return null;
  if (tally !== null && !intArr(tally, cand.length, 0, 99)) return null;
  if (tie !== null && (!Array.isArray(tie) || tie.length < 2 || !tie.every((s) => cand.includes(s)) || new Set(tie).size !== tie.length)) return null;
  if (lot !== null && !(Array.isArray(tie) && tie.includes(lot))) return null;
  let p: Vote['pending'] = null;
  if (pending !== null) {
    if (!isObj(pending)) return null;
    // Up to 1.5 it also held a deadline; now it waits for a tap, however long.
    const seat = own(pending, 'seat');
    if (typeof seat !== 'number' || !cand.includes(seat)) return null;
    p = { seat };
  }
  return {
    k,
    cand: (cand as number[]).slice(),
    tally: tally === null ? null : (tally as number[]).slice(),
    tie: tie === null ? null : (tie as number[]).slice(),
    lot: lot as number | null,
    pending: p,
  };
}

function parseOut(raw: unknown, rounds: number): Out | null | undefined {
  if (raw === null) return null;
  if (!isObj(raw)) return undefined;
  const r = own(raw, 'r');
  const why = own(raw, 'why');
  if (!isInt(r, 1, rounds) || (why !== 'vote' && why !== 'left')) return undefined;
  return { r, why };
}

/** Who takes the threats on: one answer per threat, a player still in or nobody. Anything else is «not said». */
function parseTook(raw: unknown, n: number, out: readonly (Out | null)[]): Finale['took'] {
  const list = Array.isArray(raw) ? raw : [];
  return Array.from({ length: THREATS }, (_, i): Took => {
    const x: unknown = list[i];
    return x === NOBODY || (isInt(x, 0, n - 1) && out[x] === null) ? x : null;
  });
}

/** Validate a shared game value; null on any inconsistency. */
export function parseGame(raw: unknown): BunkerGame | null {
  if (!isObj(raw) || own(raw, 'v') !== 1) return null;
  const n = own(raw, 'n');
  if (!isInt(n, MIN_PLAYERS, MAX_PLAYERS) || own(raw, 'places') !== places(n)) return null;
  const plan = own(raw, 'plan');
  const rounds = Array.isArray(plan) ? plan.length - 1 : -1;
  if (rounds !== ROUNDS.quick && rounds !== ROUNDS.full) return null;
  if (!intArr(plan, rounds + 1, 0, MAX_PLAYERS) || plan[0] !== 0 || plan[1] !== 0) return null;
  if (plan.reduce((a, b) => a + b, 0) > exclusionsTotal(n)) return null;

  const cat = own(raw, 'cat');
  if (!isObj(cat) || !isStr(own(cat, 'title'), CAPS.catTitle) || !isStr(own(cat, 'text'), CAPS.catText) || !isInt(own(cat, 'years'), 1, LIMITS.yearsMax)) return null;
  const feat = own(raw, 'feat');
  const threat = own(raw, 'threat');
  if (!Array.isArray(feat) || feat.length !== FEATURES_TOTAL || !feat.every((x) => isStr(x, CAPS.feature))) return null;
  if (!Array.isArray(threat) || threat.length !== THREATS || !threat.every((x) => isStr(x, CAPS.threat))) return null;
  const featShown = own(raw, 'featShown');
  if (!isInt(featShown, 0, FEATURES_TOTAL)) return null;

  const sex = own(raw, 'sex');
  const d = own(raw, 'd');
  const shown = own(raw, 'shown');
  const outRaw = own(raw, 'out');
  if (!Array.isArray(sex) || sex.length !== n || !sex.every((x) => x === 'm' || x === 'f')) return null;
  if (!Array.isArray(d) || d.length !== n || !d.every((row) => Array.isArray(row) && row.length === TRAITS && row.every((x) => isStr(x, DOSSIER_TEXT_MAX)))) return null;
  if (!Array.isArray(shown) || shown.length !== n || !shown.every((row) => intArr(row, TRAITS, 0, rounds))) return null;
  if (!Array.isArray(outRaw) || outRaw.length !== n) return null;
  const out = outRaw.map((o) => parseOut(o, rounds));
  if (out.some((o) => o === undefined)) return null;

  const round = own(raw, 'round');
  const starter = own(raw, 'starter');
  const turn = own(raw, 'turn');
  // Up to 1.5 the players outside had a step of their own before a vote: the table was still talking.
  const phase = own(raw, 'phase') === 'word' ? 'discussion' : own(raw, 'phase');
  if (!isInt(round, 0, rounds) || !isInt(starter, 0, n - 1) || !isInt(turn, 0, n - 1)) return null;
  if (typeof phase !== 'string' || !(PHASES as readonly string[]).includes(phase)) return null;
  const early = phase === 'briefing' || phase === 'deal';
  if (early !== (round === 0)) return null;
  if ((shown as number[][]).some((row) => row.some((r) => r > round))) return null;
  if ((out as (Out | null)[]).some((o) => o !== null && o.r > round)) return null;

  const voteRaw = own(raw, 'vote');
  const vote = voteRaw === null ? null : parseVote(voteRaw, { n });
  if (voteRaw !== null && vote === null) return null;
  const needsVote = phase === 'vote' || phase === 'tie' || phase === 'excluded';
  if (needsVote !== (vote !== null)) return null;
  if (phase === 'tie' && !vote!.tie) return null;
  if (phase === 'excluded' && !vote!.pending) return null;
  if (phase !== 'excluded' && vote?.pending) return null;

  const finRaw = own(raw, 'finale');
  let finale: BunkerGame['finale'] = null;
  if (finRaw !== null) {
    if (!isObj(finRaw) || !isInt(own(finRaw, 'step'), 0, 99)) return null;
    finale = { step: own(finRaw, 'step') as number, took: parseTook(own(finRaw, 'took'), n, out as (Out | null)[]) };
  }
  if ((phase === 'finale') !== (finale !== null)) return null;

  const game: BunkerGame = {
    v: 1,
    n,
    places: places(n),
    plan: (plan as number[]).slice(),
    cat: { title: own(cat, 'title') as string, text: own(cat, 'text') as string, years: own(cat, 'years') as number },
    feat: (feat as string[]).slice(),
    featShown,
    threat: (threat as string[]).slice(),
    sex: (sex as ('m' | 'f')[]).slice(),
    d: (d as string[][]).map((row) => row.slice()),
    shown: (shown as number[][]).map((row) => row.slice()),
    out: out as (Out | null)[],
    round,
    starter,
    turn,
    phase: phase as BunkerGame['phase'],
    vote,
    finale,
  };
  if (game.finale && game.finale.step >= finaleSteps(game)) game.finale.step = finaleSteps(game) - 1;
  return game;
}

const DEAL_VIEWS: readonly DealView[] = ['cover', 'open', 'hidden'];
const TURN_VIEWS: readonly TurnView[] = ['cover', 'private', 'hidden', 'public'];

/**
 * The clock is a convenience: an unusable one is dropped, the game stays. Nobody saw it tick while the
 * app was closed: it stands where it was.
 */
function parseClock(raw: unknown, now: number): Clock | undefined {
  if (!isObj(raw)) return undefined;
  const key = own(raw, 'key');
  const left = own(raw, 'left');
  const ends = own(raw, 'ends');
  if (typeof key !== 'string' || key.length > 20 || !isInt(left, 0, CLOCK_MAX)) return undefined;
  if (typeof ends !== 'number' || !Number.isFinite(ends)) return { key, left, ends: null, ...(own(raw, 'held') === true ? { held: true as const } : {}) };
  const away = own(raw, 'away');
  return { key, left: Math.round(clockLeft({ key, left, ends }, typeof away === 'number' && Number.isFinite(away) ? away : now)), ends: null };
}

/** Validate the offline wrapper (`bunker:game`); null on any inconsistency. */
export function parseOfflineState(raw: unknown, now = Date.now()): OfflineState | null {
  if (!isObj(raw)) return null;
  const game = parseGame(own(raw, 'game'));
  if (!game) return null;
  const names = own(raw, 'names');
  if (!Array.isArray(names) || names.length !== game.n || !names.every((x) => typeof x === 'string' && x.length <= NAME_MAX * 4)) return null;
  const dealIdx = own(raw, 'dealIdx');
  const dealView = own(raw, 'dealView');
  const turnView = own(raw, 'turnView');
  const opens = own(raw, 'opens');
  const checks = own(raw, 'checks');
  const saved = own(raw, 'saved');
  if (!isInt(dealIdx, 0, game.n - 1) || !(DEAL_VIEWS as readonly unknown[]).includes(dealView) || !(TURN_VIEWS as readonly unknown[]).includes(turnView)) return null;
  if (!intArr(opens, game.n, 0, 999) || !intArr(checks, game.n, 0, 999)) return null;
  if (typeof saved !== 'number' || !Number.isFinite(saved)) return null;
  const clock = parseClock(own(raw, 'clock'), now);
  // A committed reveal must be on its public card; a picker or a public card without one is inconsistent.
  if (game.phase === 'turn' && game.round >= 2) {
    const did = game.shown[game.turn]!.some((r) => r === game.round);
    if (did && turnView !== 'public') return null;
    if (!did && turnView === 'public') return null;
  }
  return {
    game,
    names: (names as string[]).map((x) => cleanLine(x, NAME_MAX)),
    dealIdx,
    dealView: dealView as DealView,
    opens: (opens as number[]).slice(),
    turnView: turnView as TurnView,
    checks: (checks as number[]).slice(),
    saved,
    ...(clock ? { clock } : {}),
  };
}
