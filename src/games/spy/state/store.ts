import { signal, computed, effect, batch } from '@preact/signals';
import { schedule, flush, wipeAll, type Backend } from '../../../core/state/storage';
import { int, isObj, makeReader, oneOf, openData, own, bool, storageIssue, strArr, type Reader } from '../../../core/state/data';
import { bootSettings, parseSettings, resetSettings, settings, type Settings } from '../../../core/state/settings';
import { cleanLine, dedupeKey } from '../../../core/logic/text';
import { LIMITS, uniqueName, type ModuleData, cleanList, parseDifficulty, type Difficulty } from '../logic/modules';
import { randomId } from '../../../core/logic/random';
import { t, tn } from '../../../core/i18n';
import { BUILTIN_MODULES, type BuiltinModule } from '../data/builtin';
import { buildPool, sortUk, type PoolModule } from '../logic/pool';
import {
  autoSpies,
  autoTimerMinutes,
  clampSpies,
  maxSpies,
  createGame,
  DEFAULT_RULES,
  EMPTY_HISTORY,
  GameError,
  MAX_PLAYERS,
  MIN_PLAYERS,
  RECENT_CAP,
  type Game,
  type History,
  type Mode,
  type Rules,
} from '../logic/engine';

export { GameError };
export type { Mode, Game, Rules };
// App-wide settings live in the core; re-exported for the spy screens and tests.
export { settings, patchSettings, parseSettings, DEFAULT_SETTINGS } from '../../../core/state/settings';
export type { Settings, Theme, RevealStyle } from '../../../core/state/settings';
export { storageIssue } from '../../../core/state/data';

/* ───────────────────────────── Types ───────────────────────────── */

/** Timer value in seconds: 0 = off, -1 = automatic by group size. */
export const TIMER_AUTO = -1;
export const TIMER_MAX_SEC = 60 * 60;

export interface Setup {
  mode: Mode;
  useNames: boolean;
  /** Player count when names are off. */
  count: number;
  /** 0 = automatic. */
  spies: number;
  moduleIds: string[];
  timerWords: number;
  timerQuestions: number;
  rules: Rules;
}

export interface Person {
  id: string;
  name: string;
  present: boolean;
}

export interface UserModule extends ModuleData {
  id: string;
  createdAt: number;
  updatedAt: number;
}

export interface BuiltinPref {
  id: string;
  hidden: boolean;
  /** Normalised keys of switched-off locations. */
  disabled: string[];
}

export interface LibModule {
  id: string;
  name: string;
  description: string;
  tag: string;
  builtin: boolean;
  locations: readonly string[];
  /** Switched-off location keys (built-ins only). */
  disabled: ReadonlySet<string>;
  /** Locations that take part in the game. */
  activeCount: number;
  /** Undefined for unrated user modules. */
  difficulty?: Difficulty;
}

/* ─────────────────────────── Defaults ──────────────────────────── */

export const DEFAULT_SETUP: Setup = {
  mode: 'words',
  useNames: false,
  count: 5,
  spies: 0,
  moduleIds: ['places-classic', 'places-city'],
  timerWords: 0,
  timerQuestions: TIMER_AUTO,
  rules: DEFAULT_RULES,
};

const GAME_MAX_AGE_MS = 12 * 60 * 60 * 1000;

/* ──────────────────────── Parsers (defensive) ───────────────────── */

const ID_RE = /^[a-z0-9-]{1,64}$/;
const builtinIds = new Set(BUILTIN_MODULES.map((m) => m.id));

function parseRules(raw: unknown): Rules {
  if (!isObj(raw)) return DEFAULT_RULES;
  const d = DEFAULT_RULES;
  return {
    spyKnowsTheme: bool(own(raw, 'spyKnowsTheme'), d.spyKnowsTheme),
    spiesKnowEachOther: bool(own(raw, 'spiesKnowEachOther'), d.spiesKnowEachOther),
    allowRecheck: bool(own(raw, 'allowRecheck'), d.allowRecheck),
    listSize: oneOf(own(raw, 'listSize'), [0, 20, 30] as const, d.listSize),
  };
}

const timerVal = (v: unknown, d: number) => (v === TIMER_AUTO ? TIMER_AUTO : int(v, 0, TIMER_MAX_SEC, d));

export function parseSetup(raw: unknown): Setup | null {
  if (!isObj(raw)) return null;
  const d = DEFAULT_SETUP;
  const ids = own(raw, 'moduleIds');
  return {
    mode: oneOf(own(raw, 'mode'), ['words', 'questions'] as const, d.mode),
    useNames: bool(own(raw, 'useNames'), d.useNames),
    count: int(own(raw, 'count'), MIN_PLAYERS, MAX_PLAYERS, d.count),
    spies: int(own(raw, 'spies'), 0, MAX_PLAYERS, d.spies),
    moduleIds: Array.isArray(ids) ? strArr(ids, LIMITS.modules + BUILTIN_MODULES.length).filter((x) => ID_RE.test(x)) : d.moduleIds,
    timerWords: timerVal(own(raw, 'timerWords'), d.timerWords),
    timerQuestions: timerVal(own(raw, 'timerQuestions'), d.timerQuestions),
    rules: parseRules(own(raw, 'rules')),
  };
}

export function parseRoster(raw: unknown): Person[] | null {
  if (!Array.isArray(raw)) return null;
  const out: Person[] = [];
  const seen = new Set<string>();
  for (const p of raw.slice(0, MAX_PLAYERS * 2)) {
    if (!isObj(p)) continue;
    const name = cleanLine(own(p, 'name'), LIMITS.playerName);
    const id = own(p, 'id');
    if (!name || typeof id !== 'string' || !ID_RE.test(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name, present: bool(own(p, 'present'), true) });
  }
  return out;
}

export function parseUserModule(raw: unknown): UserModule | null {
  if (!isObj(raw)) return null;
  const id = own(raw, 'id');
  if (typeof id !== 'string' || !ID_RE.test(id) || builtinIds.has(id)) return null;
  const locs = own(raw, 'locations');
  if (!Array.isArray(locs)) return null;
  const { items } = cleanList(strArr(locs, LIMITS.locationsPerModule * 2));
  const now = Date.now();
  return {
    id,
    name: cleanLine(own(raw, 'name'), LIMITS.moduleName) || t('spy.logic.names.untitledModule'),
    description: cleanLine(own(raw, 'description'), LIMITS.description),
    locations: items,
    ...((d) => (d ? { difficulty: d } : {}))(parseDifficulty(own(raw, 'difficulty'))),
    createdAt: int(own(raw, 'createdAt'), 0, Number.MAX_SAFE_INTEGER, now),
    updatedAt: int(own(raw, 'updatedAt'), 0, Number.MAX_SAFE_INTEGER, now),
  };
}

export function parseBuiltinPrefs(raw: unknown): BuiltinPref[] | null {
  if (!Array.isArray(raw)) return null;
  const known = new Set(BUILTIN_MODULES.map((m) => m.id));
  const out: BuiltinPref[] = [];
  for (const p of raw.slice(0, 500)) {
    if (!isObj(p)) continue;
    const id = own(p, 'id');
    if (typeof id !== 'string' || !known.has(id) || out.some((o) => o.id === id)) continue;
    out.push({ id, hidden: bool(own(p, 'hidden'), false), disabled: strArr(own(p, 'disabled'), 2000).map((k) => k.slice(0, 200)) });
  }
  return out;
}

export function parseHistory(raw: unknown): History | null {
  if (!isObj(raw)) return null;
  const rounds = own(raw, 'spyRounds');
  const last = own(raw, 'lastStarter');
  return {
    recent: [...new Set(strArr(own(raw, 'recent'), RECENT_CAP).map((k) => k.slice(0, 200)))],
    spyRounds: Array.isArray(rounds) ? rounds.slice(0, 2).map((r) => strArr(r, MAX_PLAYERS)) : [],
    lastStarter: typeof last === 'string' ? last.slice(0, 64) : null,
  };
}

/** The frozen public list: never truncated below the answer, never empty, always containing the answer. */
function restoreList(raw: unknown, location: string): string[] | null {
  if (!Array.isArray(raw)) return null;
  const list = strArr(raw, LIMITS.totalLocations + 2000).map((x) => cleanLine(x, LIMITS.location)).filter(Boolean);
  if (list.length === 0) return null;
  const key = dedupeKey(location);
  if (!list.some((x) => dedupeKey(x) === key)) return sortUk([...list, location]);
  return list;
}

export function parseGame(raw: unknown, now = Date.now()): Game | null {
  if (!isObj(raw) || own(raw, 'v') !== 1) return null;
  // Labels may carry a " 2" de-duplication suffix, so allow a little over the roster limit.
  const players = strArr(own(raw, 'players'), MAX_PLAYERS).map((p) => cleanLine(p, LIMITS.playerName + 4));
  const n = players.length;
  if (n < MIN_PLAYERS || players.some((p) => !p)) return null;
  const spiesRaw = own(raw, 'spies');
  const spies = Array.isArray(spiesRaw)
    ? [...new Set(spiesRaw.filter((x): x is number => Number.isInteger(x) && x >= 0 && x < n))].sort((a, b) => a - b)
    : [];
  if (spies.length < 1 || spies.length > maxSpies(n)) return null;
  const location = cleanLine(own(raw, 'location'), LIMITS.location);
  if (!location) return null;
  const createdAt = int(own(raw, 'createdAt'), 0, Number.MAX_SAFE_INTEGER, 0);
  // Too old, or from the future (clock changed): don't resume.
  if (now - createdAt > GAME_MAX_AGE_MS || createdAt - now > 5 * 60 * 1000) return null;
  const timerTotal = int(own(raw, 'timerTotal'), 0, 6 * TIMER_MAX_SEC * 1000, 0);
  const endsAt = own(raw, 'timerEndsAt');
  const counts = (k: string) => {
    const a = own(raw, k);
    return Array.from({ length: n }, (_, i) => (Array.isArray(a) ? int(a[i], 0, 9999, 0) : 0));
  };
  const list = own(raw, 'list');
  const hint = own(raw, 'themeHint');
  const phase = oneOf(own(raw, 'phase'), ['deal', 'ready', 'round', 'reveal'] as const, 'deal');
  return {
    v: 1,
    id: typeof own(raw, 'id') === 'string' ? (own(raw, 'id') as string).slice(0, 40) : randomId('g'),
    createdAt,
    mode: oneOf(own(raw, 'mode'), ['words', 'questions'] as const, 'words'),
    players,
    spies,
    location,
    locationKey: dedupeKey(location),
    moduleName: cleanLine(own(raw, 'moduleName'), LIMITS.moduleName),
    themeHint: typeof hint === 'string' ? cleanLine(hint, LIMITS.moduleName) || null : null,
    spiesKnowEachOther: bool(own(raw, 'spiesKnowEachOther'), false),
    allowRecheck: bool(own(raw, 'allowRecheck'), true),
    list: restoreList(list, location),
    moduleIds: strArr(own(raw, 'moduleIds'), 1000).filter((x) => ID_RE.test(x)),
    starter: int(own(raw, 'starter'), 0, n - 1, 0),
    phase,
    dealIdx: int(own(raw, 'dealIdx'), 0, n - 1, 0),
    opens: counts('opens'),
    checks: counts('checks'),
    timerTotal,
    timerEndsAt: typeof endsAt === 'number' && Number.isFinite(endsAt) ? endsAt : null,
    timerLeft: int(own(raw, 'timerLeft'), 0, timerTotal, timerTotal),
  };
}

/* ───────────────────────────── State ───────────────────────────── */

export const setup = signal<Setup>(DEFAULT_SETUP);
export const roster = signal<Person[]>([]);
export const userModules = signal<UserModule[]>([]);
export const builtinPrefs = signal<BuiltinPref[]>([]);
export const history = signal<History>(EMPTY_HISTORY);
export const game = signal<Game | null>(null);
/** One-off notes already shown (stored under 'spy:tips'). */
export const tips = signal<string[]>([]);
/** Games were played before this launch (history existed at boot): returning players get "what's new" notes. */
const playedBefore = signal(false);

/** 1.2: the role now stays until «Передати». Shown once, on the first deal, to players who knew the old flow. */
export const showDealNews = computed(() => playedBefore.value && !tips.value.includes('deal-v2'));

export function markDealNewsSeen(): void {
  if (!tips.value.includes('deal-v2')) tips.value = [...tips.value, 'deal-v2'];
}
export const ready = signal(false);

/**
 * Open storage, boot the app settings and this game. Used by the tests; the app boots
 * every game through src/boot.ts.
 */
export async function bootStore(custom?: Backend): Promise<void> {
  const raw = await openData(custom);
  const { read, corrupt } = makeReader(raw);
  bootSettings(read);
  bootSpy(raw, read);
  if (corrupt() && storageIssue.value === 'none') storageIssue.value = 'corrupt';
}

/**
 * Read this game's keys and start persisting them. The spy game predates the multi-game
 * layout, so its keys are unprefixed (settings excepted, which belong to the core).
 */
export function bootSpy(raw: ReadonlyMap<string, string>, read: Reader): void {

  // The index gives the order; any mod:* key it misses (crash between writes, lost index) is still loaded.
  const index = read('modules', (v) => (Array.isArray(v) ? strArr(v, LIMITS.modules).filter((x) => ID_RE.test(x)) : null)) ?? [];
  const orphans = [...raw.keys()].filter((k) => k.startsWith('mod:')).map((k) => k.slice(4)).filter((id) => ID_RE.test(id) && !index.includes(id));
  const mods: UserModule[] = [];
  for (const id of [...index, ...orphans].slice(0, LIMITS.modules)) {
    const m = read(`mod:${id}`, parseUserModule);
    // A bad module was copied to corrupt:*; drop the original so it isn't re-copied on every boot.
    if (!m && raw.has(`mod:${id}`)) schedule(`mod:${id}`, () => undefined);
    if (m && m.id === id && !mods.some((x) => x.id === id)) mods.push(m);
  }

  batch(() => {
    setup.value = read('setup', parseSetup) ?? DEFAULT_SETUP;
    roster.value = read('roster', parseRoster) ?? [];
    builtinPrefs.value = read('builtinPrefs', parseBuiltinPrefs) ?? [];
    history.value = read('history', parseHistory) ?? EMPTY_HISTORY;
    playedBefore.value = history.value.recent.length > 0;
    tips.value = (read('spy:tips', (v) => (Array.isArray(v) ? strArr(v, 50) : null)) ?? []).map((x) => x.slice(0, 40));
    // A first-time player never knew the old flow: the 1.2 note is not news to them.
    if (!playedBefore.value && !tips.value.includes('deal-v2')) tips.value = [...tips.value, 'deal-v2'];
    userModules.value = mods;
    // An expired or invalid game is dropped quietly, not reported as corruption.
    const g = raw.get('game');
    let parsed: Game | null = null;
    try {
      parsed = g ? parseGame(JSON.parse(g)) : null;
    } catch {
      parsed = null;
    }
    game.value = parsed;
  });
  startPersisting();
  ready.value = true;
}

let persisting = false;
let lastWrittenMods = new Map<string, UserModule>();

function startPersisting(): void {
  if (persisting) return;
  persisting = true;
  lastWrittenMods = new Map(userModules.value.map((m) => [m.id, m]));
  effect(() => {
    const v = setup.value;
    schedule('setup', () => v);
  });
  effect(() => {
    const v = roster.value;
    schedule('roster', () => v);
  });
  effect(() => {
    const v = builtinPrefs.value;
    schedule('builtinPrefs', () => v);
  });
  effect(() => {
    const v = history.value;
    schedule('history', () => v);
  });
  effect(() => {
    const v = tips.value;
    schedule('spy:tips', () => (v.length ? v : undefined));
  });
  effect(() => {
    const v = game.value;
    // Immediately: a phone can lock mid-deal at any moment.
    schedule('game', () => v ?? undefined, 0);
  });
  effect(() => {
    // One key per module, so typing in the editor rewrites one module only.
    const mods = userModules.value;
    const next = new Map(mods.map((m) => [m.id, m]));
    for (const m of mods) {
      if (lastWrittenMods.get(m.id) !== m) schedule(`mod:${m.id}`, () => m);
    }
    for (const id of lastWrittenMods.keys()) if (!next.has(id)) schedule(`mod:${id}`, () => undefined);
    const ids = mods.map((m) => m.id);
    schedule('modules', () => ids);
    lastWrittenMods = next;
  });
}

/* ──────────────────────────── Library ──────────────────────────── */

const builtinById = new Map<string, BuiltinModule>(BUILTIN_MODULES.map((m) => [m.id, m]));
const EMPTY_SET: ReadonlySet<string> = new Set();

export const library = computed<LibModule[]>(() => {
  const prefs = new Map(builtinPrefs.value.map((p) => [p.id, p]));
  const out: LibModule[] = [];
  for (const b of BUILTIN_MODULES) {
    const p = prefs.get(b.id);
    if (p?.hidden) continue;
    const disabled = p && p.disabled.length ? new Set(p.disabled) : EMPTY_SET;
    const activeCount = disabled.size ? b.locations.filter((l) => !disabled.has(dedupeKey(l))).length : b.locations.length;
    out.push({ id: b.id, name: b.name, description: b.description, tag: b.tag, builtin: true, locations: b.locations, disabled, activeCount, difficulty: b.difficulty });
  }
  for (const m of userModules.value) {
    out.push({ id: m.id, name: m.name, description: m.description, tag: 'свої', builtin: false, locations: m.locations, disabled: EMPTY_SET, activeCount: m.locations.length, difficulty: m.difficulty });
  }
  return out;
});

export const hiddenBuiltins = computed(() => {
  const hidden = new Set(builtinPrefs.value.filter((p) => p.hidden).map((p) => p.id));
  return BUILTIN_MODULES.filter((m) => hidden.has(m.id));
});

export function getModule(id: string): LibModule | undefined {
  return library.value.find((m) => m.id === id);
}

export function getUserModule(id: string): UserModule | undefined {
  return userModules.value.find((m) => m.id === id);
}

export function builtinOriginal(id: string): BuiltinModule | undefined {
  return builtinById.get(id);
}

export const totalUserLocations = computed(() => userModules.value.reduce((a, m) => a + m.locations.length, 0));

export function createModule(data: ModuleData): string | null {
  if (userModules.value.length >= LIMITS.modules) return null;
  const room = LIMITS.totalLocations - totalUserLocations.value;
  if (room <= 0) return null;
  const id = randomId('u-');
  const now = Date.now();
  const mod: UserModule = {
    id,
    name: uniqueName(cleanLine(data.name, LIMITS.moduleName) || t('spy.logic.names.newModule'), library.value.map((m) => m.name)),
    description: cleanLine(data.description, LIMITS.description),
    locations: cleanList(data.locations).items.slice(0, Math.min(LIMITS.locationsPerModule, room)),
    ...(parseDifficulty(data.difficulty) ? { difficulty: parseDifficulty(data.difficulty) } : {}),
    createdAt: now,
    updatedAt: now,
  };
  userModules.value = [...userModules.value, mod];
  return id;
}

/** Update a user module. Built-ins are read-only (use duplicate). */
export function updateModule(id: string, patch: Partial<ModuleData>): void {
  const cur = getUserModule(id);
  if (!cur) return;
  const others = totalUserLocations.value - cur.locations.length;
  const room = Math.max(0, LIMITS.totalLocations - others);
  const next: UserModule = {
    ...cur,
    name:
      patch.name !== undefined
        ? uniqueName(cleanLine(patch.name, LIMITS.moduleName) || cur.name, library.value.filter((m) => m.id !== id).map((m) => m.name))
        : cur.name,
    description: patch.description !== undefined ? cleanLine(patch.description, LIMITS.description) : cur.description,
    locations:
      patch.locations !== undefined
        ? cleanList(patch.locations).items.slice(0, Math.min(LIMITS.locationsPerModule, room))
        : cur.locations,
    updatedAt: Date.now(),
  };
  // `difficulty: undefined` in the patch clears the rating; a missing key keeps it.
  if ('difficulty' in patch) {
    const d = parseDifficulty(patch.difficulty);
    if (d) next.difficulty = d;
    else delete next.difficulty;
  }
  userModules.value = userModules.value.map((m) => (m.id === id ? next : m));
}

export interface DeletedSnapshot {
  kind: 'user' | 'builtin';
  id: string;
  name: string;
  module: UserModule | null;
  index: number;
  wasSelected: boolean;
}

export function deleteModule(id: string): DeletedSnapshot | null {
  const wasSelected = setup.value.moduleIds.includes(id);
  let snap: DeletedSnapshot | null = null;
  batch(() => {
    if (builtinById.has(id)) {
      setBuiltinPref(id, { hidden: true });
      snap = { kind: 'builtin', id, name: builtinById.get(id)!.name, module: null, index: -1, wasSelected };
    } else {
      const index = userModules.value.findIndex((m) => m.id === id);
      if (index === -1) return;
      const module = userModules.value[index]!;
      userModules.value = userModules.value.filter((m) => m.id !== id);
      snap = { kind: 'user', id, name: module.name, module, index, wasSelected };
    }
    if (wasSelected) setup.value = { ...setup.value, moduleIds: setup.value.moduleIds.filter((m) => m !== id) };
  });
  return snap;
}

export function undoDelete(snap: DeletedSnapshot): void {
  batch(() => {
    if (snap.kind === 'builtin') setBuiltinPref(snap.id, { hidden: false });
    else if (snap.module && !getUserModule(snap.id)) {
      const list = userModules.value.slice();
      list.splice(Math.max(0, Math.min(snap.index, list.length)), 0, snap.module);
      userModules.value = list;
    }
    if (snap.wasSelected && !setup.value.moduleIds.includes(snap.id)) {
      setup.value = { ...setup.value, moduleIds: [...setup.value.moduleIds, snap.id] };
    }
  });
}

function setBuiltinPref(id: string, patch: Partial<Omit<BuiltinPref, 'id'>>): void {
  const list = builtinPrefs.value;
  const cur = list.find((p) => p.id === id) ?? { id, hidden: false, disabled: [] };
  const next = { ...cur, ...patch };
  const rest = list.filter((p) => p.id !== id);
  builtinPrefs.value = next.hidden || next.disabled.length ? [...rest, next] : rest;
}

export function unhideBuiltin(id: string): void {
  setBuiltinPref(id, { hidden: false });
}

/** Switch a single built-in location on or off. */
export function toggleBuiltinLocation(id: string, location: string, on: boolean): void {
  const key = dedupeKey(location);
  const cur = builtinPrefs.value.find((p) => p.id === id)?.disabled ?? [];
  const disabled = on ? cur.filter((k) => k !== key) : cur.includes(key) ? cur : [...cur, key];
  setBuiltinPref(id, { disabled });
}

export function enableAllBuiltinLocations(id: string): void {
  setBuiltinPref(id, { disabled: [] });
}

const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function duplicateModule(id: string): string | null {
  const cur = getModule(id);
  if (!cur) return null;
  const locations = cur.locations.filter((l) => !cur.disabled.has(dedupeKey(l)));
  // "X (копія)", then "X (копія) (2)"… — never "X (копія) (копія)", never cut mid-suffix.
  const suffix = t('spy.logic.names.copySuffix');
  const base = cur.name.replace(new RegExp(`${escapeRegExp(suffix)}( \\(\\d+\\))?$`), '');
  const room = LIMITS.moduleName - suffix.length - 4;
  const name = (Array.from(base).length > room ? Array.from(base).slice(0, room).join('').trimEnd() : base) + suffix;
  return createModule({ name, description: cur.description, locations, ...(cur.difficulty ? { difficulty: cur.difficulty } : {}) });
}

/** Import several modules at once. Returns created ids; `replace` maps a new module index to an existing module id to overwrite. */
export function importModules(list: readonly ModuleData[], replace: ReadonlyMap<number, string> = new Map()): string[] {
  const ids: string[] = [];
  batch(() => {
    list.forEach((m, i) => {
      const target = replace.get(i);
      if (target && getUserModule(target)) {
        updateModule(target, { name: m.name, description: m.description, locations: m.locations, difficulty: m.difficulty });
        ids.push(target);
      } else {
        const id = createModule(m);
        if (id) ids.push(id);
      }
    });
  });
  return ids;
}

/** Remove modules created by an import (undo). */
export function removeModules(ids: readonly string[]): void {
  const set = new Set(ids);
  batch(() => {
    userModules.value = userModules.value.filter((m) => !set.has(m.id));
    setup.value = { ...setup.value, moduleIds: setup.value.moduleIds.filter((m) => !set.has(m)) };
  });
}

/** Put modules back exactly as they were (undo for import-with-replace or editor bulk changes). */
export function restoreModules(snapshot: readonly UserModule[]): void {
  const byId = new Map(snapshot.map((m) => [m.id, m]));
  userModules.value = userModules.value.map((m) => byId.get(m.id) ?? m);
}

export function toggleInGame(id: string, on?: boolean): void {
  const ids = setup.value.moduleIds;
  const has = ids.includes(id);
  const want = on ?? !has;
  if (want === has) return;
  setup.value = { ...setup.value, moduleIds: want ? [...ids, id] : ids.filter((m) => m !== id) };
}

/* ──────────────────────────── Players ──────────────────────────── */

export function defaultName(i: number): string {
  return t('spy.logic.names.player', { n: i + 1 });
}

export function addPerson(name: string): boolean {
  const clean = cleanLine(name, LIMITS.playerName);
  if (!clean || roster.value.length >= MAX_PLAYERS * 2) return false;
  roster.value = [...roster.value, { id: randomId('p-'), name: clean, present: true }];
  return true;
}

export function renamePerson(id: string, name: string): void {
  const clean = cleanLine(name, LIMITS.playerName);
  if (!clean) return;
  roster.value = roster.value.map((p) => (p.id === id ? { ...p, name: clean } : p));
}

export function togglePerson(id: string): void {
  roster.value = roster.value.map((p) => (p.id === id ? { ...p, present: !p.present } : p));
}

export function removePerson(id: string): { person: Person; index: number } | null {
  const index = roster.value.findIndex((p) => p.id === id);
  if (index === -1) return null;
  const person = roster.value[index]!;
  roster.value = roster.value.filter((p) => p.id !== id);
  return { person, index };
}

export function restorePerson(snap: { person: Person; index: number }): void {
  if (roster.value.some((p) => p.id === snap.person.id)) return;
  const list = roster.value.slice();
  list.splice(Math.min(snap.index, list.length), 0, snap.person);
  roster.value = list;
}

export function movePerson(id: string, delta: -1 | 1): void {
  const list = roster.value.slice();
  const i = list.findIndex((p) => p.id === id);
  const j = i + delta;
  if (i === -1 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j]!, list[i]!];
  roster.value = list;
}

/** Labels of tonight's players in seating order; names made unique. */
export const players = computed<string[]>(() => {
  const s = setup.value;
  if (!s.useNames) return Array.from({ length: s.count }, (_, i) => defaultName(i));
  const out: string[] = [];
  const used = new Set<string>();
  const lower = (x: string) => x.toLocaleLowerCase('uk');
  // Real names are reserved, so a suffix never collides with someone's actual name.
  const real = new Set(roster.value.filter((p) => p.present).map((p) => lower(p.name)));
  for (const p of roster.value) {
    if (!p.present) continue;
    let name = p.name;
    if (used.has(lower(name))) {
      let k = 2;
      while (used.has(lower(`${name} ${k}`)) || real.has(lower(`${name} ${k}`))) k++;
      name = `${name} ${k}`;
    }
    used.add(lower(name));
    out.push(name);
    if (out.length >= MAX_PLAYERS) break;
  }
  return out;
});

export const playerCount = computed(() => players.value.length);

export const effectiveSpies = computed(() => {
  const n = Math.max(MIN_PLAYERS, playerCount.value);
  return setup.value.spies === 0 ? autoSpies(n) : clampSpies(setup.value.spies, n);
});

/* ───────────────────────────── Setup ───────────────────────────── */

export function patchSetup(patch: Partial<Setup>): void {
  const next = { ...setup.value, ...patch };
  next.count = Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, Math.round(next.count) || MIN_PLAYERS));
  next.spies = Number.isFinite(next.spies) ? Math.min(MAX_PLAYERS, Math.max(0, Math.round(next.spies))) : 0;
  const t = (v: number) => (v === TIMER_AUTO ? TIMER_AUTO : Math.min(TIMER_MAX_SEC, Math.max(0, Math.round(v) || 0)));
  next.timerWords = t(next.timerWords);
  next.timerQuestions = t(next.timerQuestions);
  setup.value = next;
}

export function patchRules(patch: Partial<Rules>): void {
  setup.value = { ...setup.value, rules: parseRules({ ...setup.value.rules, ...patch }) };
}

/** Selected modules that still exist (stale ids dropped) and still have locations. */
export const activeModules = computed(() => {
  const ids = new Set(setup.value.moduleIds);
  return library.value.filter((m) => ids.has(m.id) && m.activeCount > 0);
});

export const activePool = computed(() =>
  buildPool(activeModules.value.map((m): PoolModule => ({ id: m.id, locations: m.locations, disabled: m.disabled }))),
);

export function timerSecondsFor(s: Setup, n: number): number {
  const v = s.mode === 'words' ? s.timerWords : s.timerQuestions;
  return v === TIMER_AUTO ? autoTimerMinutes(s.mode, n) * 60 : v;
}

/* ──────────────────────────── Game ──────────────────────────── */

/** Start a new game from the current setup. Throws GameError with a message in the UI language. */
export function startGame(): Game {
  const s = setup.value;
  const names = players.value;
  if (names.length < MIN_PLAYERS) throw new GameError(t('spy.logic.errors.tooFewPlayers', { players: tn('core.units.player', MIN_PLAYERS) }));
  const { game: g, history: h } = createGame(
    {
      mode: s.mode,
      players: names,
      spyCount: effectiveSpies.value,
      pool: activePool.value,
      moduleName: (id) => getModule(id)?.name ?? '',
      rules: s.rules,
      timerMs: timerSecondsFor(s, names.length) * 1000,
    },
    history.value,
    Date.now(),
  );
  batch(() => {
    history.value = h;
    game.value = g;
    // Drop ids of modules that no longer exist.
    const alive = new Set(library.value.map((m) => m.id));
    if (s.moduleIds.some((id) => !alive.has(id))) setup.value = { ...s, moduleIds: s.moduleIds.filter((id) => alive.has(id)) };
  });
  flush();
  return g;
}

export function setGame(next: Game | null): void {
  game.value = next;
}

export function endGame(): void {
  game.value = null;
  flush();
}

/* ──────────────────────────── Backup ──────────────────────────── */

export const BACKUP_FORMAT = 'shpyhun-backup';

export function makeBackup(): string {
  return JSON.stringify(
    {
      format: BACKUP_FORMAT,
      v: 1,
      createdAt: new Date().toISOString(),
      settings: settings.value,
      setup: setup.value,
      roster: roster.value,
      builtinPrefs: builtinPrefs.value,
      modules: userModules.value,
    },
    null,
    1,
  );
}

export interface BackupPreview {
  modules: UserModule[];
  roster: Person[];
  settings: Settings | null;
  setup: Setup | null;
  builtinPrefs: BuiltinPref[];
}

export function readBackup(text: string): BackupPreview | null {
  let data: unknown;
  try {
    data = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  } catch {
    return null;
  }
  if (!isObj(data) || own(data, 'format') !== BACKUP_FORMAT) return null;
  const mods = own(data, 'modules');
  const modules = Array.isArray(mods)
    ? mods.slice(0, LIMITS.modules).map(parseUserModule).filter((m): m is UserModule => m !== null)
    : [];
  return {
    modules,
    roster: parseRoster(own(data, 'roster')) ?? [],
    settings: parseSettings(own(data, 'settings')),
    setup: parseSetup(own(data, 'setup')),
    builtinPrefs: parseBuiltinPrefs(own(data, 'builtinPrefs')) ?? [],
  };
}

/** Replace local data with a backup (ids kept unique). */
export function applyBackup(b: BackupPreview): void {
  batch(() => {
    const seen = new Set<string>();
    let budget = LIMITS.totalLocations;
    userModules.value = b.modules
      .filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)))
      .map((m) => {
        const locations = m.locations.slice(0, Math.max(0, budget));
        budget -= locations.length;
        return locations.length === m.locations.length ? m : { ...m, locations };
      })
      .filter((m) => m.locations.length > 0);
    roster.value = b.roster;
    builtinPrefs.value = b.builtinPrefs;
    if (b.settings) settings.value = b.settings;
    if (b.setup) setup.value = b.setup;
  });
  flush();
}

/* ──────────────────────────── Reset ───────────────────────────── */

/** Put the spy game's in-memory state back to defaults (storage is wiped by the caller). */
export function resetSpy(): void {
  batch(() => {
    setup.value = DEFAULT_SETUP;
    roster.value = [];
    userModules.value = [];
    builtinPrefs.value = [];
    history.value = EMPTY_HISTORY;
    game.value = null;
    tips.value = [];
    playedBefore.value = false;
  });
}

/** Wipe all data and reset the app settings and this game (tests; the app uses resetApp in src/boot.ts). */
export async function resetEverything(): Promise<void> {
  resetSettings();
  resetSpy();
  await wipeAll();
  flush();
}
