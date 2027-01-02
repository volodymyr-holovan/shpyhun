/**
 * «Бункер» saved state (docs/concepts/09-bunker.md §8.3): the setup, the 16+ preference, the
 * fairness history, the user modules and the offline game. Every stored value is parsed with the
 * stage-1 parsers (logic/persist.ts); unusable values go aside under corrupt:* and are reported.
 * The game (`bunker:game`) is written immediately after every change, never debounced.
 *
 * The built-in modules load lazily (a dynamic import) the first time a Bunker screen asks for them.
 */
import { batch, computed, effect, signal } from '@preact/signals';
import { schedule } from '../../../core/state/storage';
import { isObj, own, type Reader } from '../../../core/state/data';
import { presentNames, roster } from '../../../core/state/roster';
import { playersFor, rememberPeople } from '../../../core/state/table';
import { randomId } from '../../../core/logic/random';
import { inSentence, perLanguage, t, tn } from '../../../core/i18n';
import {
  DEFAULT_SETUP,
  KEYS,
  parseBuiltinPrefs,
  parseHistory,
  parseModuleIndex,
  parseOfflineState,
  parseSetup,
  parseUserModule,
  pushHistory,
  storedModule,
  type BuiltinPrefs,
  type BunkerHistory,
  type BunkerSetup,
  type ModuleIndexEntry,
} from '../logic/persist';
import { buildPool, deal, DealError, shortfall, type BodyFormat, type Pool, type Shortfall } from '../logic/deal';
import { createOffline, resume, type OfflineState } from '../logic/offline';
import { importModule, overLimit, sanitizeModule, totalsOf, type BunkerModule, type ImportResult } from '../logic/content';
import type { BunkerGame } from '../logic/engine';
import { defaultPlan, MAX_PLAYERS, MIN_PLAYERS, type PlanKind } from '../logic/rules';

/* ─────────────────────────── Signals ─────────────────────────── */

export const setup = signal<BunkerSetup>(DEFAULT_SETUP);
export const prefs = signal<BuiltinPrefs>({ adult: false });
export const history = signal<BunkerHistory>({ games: [] });
/** User modules in index order, each with its enabled flag. */
export const userModules = signal<{ entry: ModuleIndexEntry; module: BunkerModule }[]>([]);
/** The built-ins (base, 16+), once loaded. */
export const builtins = signal<BunkerModule[] | null>(null);
/** The offline game in progress. */
export const play = signal<OfflineState | null>(null);

/* ─────────────────────────── Boot ─────────────────────────── */

let persisting = false;

export function bootBunker(_raw: ReadonlyMap<string, string>, read: Reader): void {
  batch(() => {
    setup.value = read(KEYS.setup, parseSetup) ?? DEFAULT_SETUP;
    prefs.value = read(KEYS.builtinPrefs, parseBuiltinPrefs) ?? { adult: false };
    history.value = read(KEYS.history, parseHistory) ?? { games: [] };
    const index = read(KEYS.modules, parseModuleIndex) ?? [];
    const mods: { entry: ModuleIndexEntry; module: BunkerModule }[] = [];
    for (const entry of index) {
      const module = read(KEYS.mod(entry.id), (raw) => parseUserModule(raw, entry.id));
      if (module) mods.push({ entry, module });
    }
    userModules.value = mods;
    const saved = read(KEYS.game, parseOfflineState);
    // §2.14: an open dossier or picker resumes hidden.
    play.value = saved ? resume(saved) : null;
  });
  if (persisting) return;
  persisting = true;
  effect(() => {
    const v = setup.value;
    schedule(KEYS.setup, () => v);
  });
  effect(() => {
    const v = prefs.value;
    schedule(KEYS.builtinPrefs, () => v);
  });
  effect(() => {
    const v = history.value;
    schedule(KEYS.history, () => v);
  });
  effect(() => {
    const v = userModules.value.map((m) => m.entry);
    schedule(KEYS.modules, () => v);
  });
  effect(() => {
    const v = play.value;
    schedule(KEYS.game, () => v ?? undefined, 0); // flush now: a reload must find this exact step
  });
}

export function resetBunker(): void {
  batch(() => {
    setup.value = DEFAULT_SETUP;
    prefs.value = { adult: false };
    history.value = { games: [] };
    userModules.value = [];
    play.value = null;
  });
}

/* ─────────────────────────── Built-in content ─────────────────────────── */

/** The cards, written anew for each language. */
const cards = perLanguage(
  {
    uk: () => Promise.all([import('../content/uk/base.json'), import('../content/uk/adult.json')]).then(([b, a]): unknown[] => [b.default, a.default]),
    de: () => Promise.all([import('../content/de/base.json'), import('../content/de/adult.json')]).then(([b, a]): unknown[] => [b.default, a.default]),
    en: () => Promise.all([import('../content/en/base.json'), import('../content/en/adult.json')]).then(([b, a]): unknown[] => [b.default, a.default]),
  },
  ([b, a]) => {
    const base = sanitizeModule(b, { id: 'base' })?.module;
    const adult = sanitizeModule(a, { id: 'adult' })?.module;
    if (!base || !adult) return;
    builtins.value = [base, adult];
    void activePool.value; // sorted now, while the start screen is being read, and not under the tap on «Нова гра»
  },
  'bunker',
);

/** Load the built-in modules once (a separate chunk). */
export const loadBuiltins = (): Promise<void> => cards.load().catch(() => {});

/* ─────────────────────────── Setup ─────────────────────────── */

export function patchSetup(patch: Partial<BunkerSetup>): void {
  const next = { ...setup.value, ...patch };
  if (!next.names) delete next.names;
  setup.value = next;
}

/** Somebody says how many play: the other games start from the same number. */
export function setCount(count: number): void {
  patchSetup({ count: Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, Math.round(count))) });
  rememberPeople(setup.value.count);
}

/** A new game takes the number of people already in the room. */
export function seatTable(): void {
  const n = playersFor(MIN_PLAYERS, MAX_PLAYERS);
  if (n !== null && n !== setup.value.count) patchSetup({ count: n });
}

export function setAdult(adult: boolean): void {
  prefs.value = { ...prefs.value, adult };
}

/** Names of the present people when names are on (at most 16), else none. */
export const rosterNames = computed<string[]>(() => (setup.value.names ? presentNames(roster.value, MAX_PLAYERS) : []));

/** Players in the next game: the stepper, or the present names when names are on. */
export const playerCount = computed<number>(() => (setup.value.names ? rosterNames.value.length : setup.value.count));

/** The plan for a table of `n`: the chosen one, or by the table size. */
export const planFor = (n: number): PlanKind => {
  const p = setup.value.plan;
  return p === 'auto' ? defaultPlan(Math.max(MIN_PLAYERS, n)) : p;
};

export const planKind = computed<PlanKind>(() => planFor(playerCount.value));

/** Active modules: the base, 16+ when on, and the enabled user modules. Null until the built-ins load. */
export const activeModules = computed<BunkerModule[] | null>(() => {
  const b = builtins.value;
  if (!b) return null;
  const [base, adult] = b;
  return [base!, ...(prefs.value.adult ? [adult!] : []), ...userModules.value.filter((m) => m.entry.enabled).map((m) => m.module)];
});

export const activePool = computed<Pool | null>(() => (activeModules.value ? buildPool(activeModules.value) : null));

export const shortfalls = computed<Shortfall[]>(() => {
  const p = activePool.value;
  const n = playerCount.value;
  return p && n >= MIN_PLAYERS ? shortfall(p, Math.min(MAX_PLAYERS, n)) : [];
});

/** The sets in play by name, the built-ins first: 16+ is always said and never cut off the end of a list. */
export function setNames(): string[] {
  const names = [t('bunker.modules.base')];
  if (prefs.value.adult) names.push(t('bunker.modules.adult'));
  for (const m of userModules.value) if (m.entry.enabled) names.push(m.module.name || t('bunker.logic.untitledModule'));
  return names;
}

/* ─────────────────────────── Game ─────────────────────────── */

/** «Жінка, 34 роки, лівша». */
export const bodyFormat: BodyFormat = (sex, age, detail) =>
  t('bunker.logic.body', { sex: sex === 'm' ? t('bunker.logic.sexM') : t('bunker.logic.sexF'), age: tn('bunker.logic.age', age), detail: inSentence(detail) });

export class SetupError extends Error {}

/** Deal a new game from the current setup (briefing first). Same players and settings for «Ще гра». */
export function newGame(now = Date.now()): OfflineState {
  const pool = activePool.value;
  const n = playerCount.value;
  if (!pool) throw new SetupError(t('bunker.setup.loading'));
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) throw new SetupError(t('bunker.setup.tooFew', { min: MIN_PLAYERS }));
  try {
    const res = deal({ n, kind: planKind.value, pool, body: bodyFormat, recent: history.value.games });
    const s = createOffline(res.game, rosterNames.value.slice(0, n), now);
    batch(() => {
      history.value = pushHistory(history.value, res.keys);
      play.value = s;
    });
    return s;
  } catch (e) {
    if (e instanceof DealError) throw new SetupError(t('bunker.setup.dealFailed'));
    throw e;
  }
}

export function endGame(): void {
  play.value = null;
}

/** Apply a step to the offline state; nothing is written when the step changes nothing. */
export function act(fn: (s: OfflineState) => OfflineState): void {
  const s = play.value;
  if (!s) return;
  const next = fn(s);
  if (next !== s) play.value = { ...next, saved: Date.now() };
}

/** Apply an engine transition to the shared game. */
export function actGame(fn: (g: BunkerGame) => BunkerGame): void {
  act((s) => {
    const game = fn(s.game);
    return game === s.game ? s : { ...s, game };
  });
}

/** Hide anything private before leaving the game screen (the reload table applies to leaving too). */
export function hidePrivate(): void {
  const s = play.value;
  if (!s) return;
  const next = resume(s);
  if (next !== s) play.value = next;
}

/* ─────────────────────────── User modules ─────────────────────────── */

export function setModuleEnabled(id: string, enabled: boolean): void {
  userModules.value = userModules.value.map((m) => (m.entry.id === id ? { ...m, entry: { ...m.entry, enabled } } : m));
}

export function importModuleText(text: string): ImportResult {
  const mods = userModules.value;
  const res = importModule(text, {
    existingIds: mods.map((m) => m.entry.id),
    totals: totalsOf(mods.map((m) => m.module)),
    make: () => randomId('m-'),
    fallbackName: t('bunker.logic.untitledModule'),
  });
  if (res.ok) {
    const id = res.module.id;
    const module = res.module;
    schedule(KEYS.mod(id), () => storedModule(module));
    // A 16+ import starts off: enabling it asks first.
    userModules.value = [...mods, { entry: { id, enabled: module.rating !== '16' }, module }];
  }
  return res;
}

export function removeModule(id: string): { entry: ModuleIndexEntry; module: BunkerModule; index: number } | null {
  const index = userModules.value.findIndex((m) => m.entry.id === id);
  if (index < 0) return null;
  const item = userModules.value[index]!;
  userModules.value = userModules.value.filter((m) => m.entry.id !== id);
  schedule(KEYS.mod(id), () => undefined);
  return { ...item, index };
}

export function restoreModule(snap: { entry: ModuleIndexEntry; module: BunkerModule; index: number }): void {
  if (userModules.value.some((m) => m.entry.id === snap.entry.id)) return;
  const list = userModules.value.slice();
  list.splice(Math.min(snap.index, list.length), 0, { entry: snap.entry, module: snap.module });
  schedule(KEYS.mod(snap.entry.id), () => storedModule(snap.module));
  userModules.value = list;
}

/* ─────────────────────────── The backup file (src/backup.ts) ─────────────────────────── */

/** The setup and the own sets. Never a game in progress: it holds everybody's dossiers. */
export function backupBunker(): unknown {
  return {
    setup: setup.value,
    prefs: prefs.value,
    modules: userModules.value.map((m) => ({ id: m.entry.id, enabled: m.entry.enabled, module: storedModule(m.module) })),
  };
}

/** Replace the setup and the own sets with a backup's. Parsed exactly like stored data; what cannot be read is left out. */
export function restoreBunker(raw: unknown): void {
  if (!isObj(raw)) return;
  const nextSetup = parseSetup(own(raw, 'setup'));
  const nextPrefs = parseBuiltinPrefs(own(raw, 'prefs'));
  const list = own(raw, 'modules');
  const index = parseModuleIndex(list);
  batch(() => {
    if (nextSetup) setup.value = nextSetup;
    if (nextPrefs) prefs.value = nextPrefs;
    if (!index || !Array.isArray(list)) return;
    const mods: { entry: ModuleIndexEntry; module: BunkerModule }[] = [];
    let totals = totalsOf([]);
    for (const entry of index) {
      const item: unknown = list.find((x) => isObj(x) && own(x, 'id') === entry.id);
      const module = parseUserModule(isObj(item) ? own(item, 'module') : null, entry.id);
      if (!module) continue;
      if (overLimit(totals, module)) break;
      const one = totalsOf([module]);
      totals = { modules: totals.modules + 1, items: totals.items + one.items, chars: totals.chars + one.chars };
      mods.push({ entry, module });
    }
    const kept = new Set(mods.map((m) => m.entry.id));
    for (const m of userModules.value) if (!kept.has(m.entry.id)) schedule(KEYS.mod(m.entry.id), () => undefined);
    for (const m of mods) schedule(KEYS.mod(m.entry.id), () => storedModule(m.module));
    userModules.value = mods;
  });
}

/** A game that waits to be continued (marked on the menu). */
export const hasUnfinished = (): boolean => !!play.value && play.value.game.phase !== 'finale';
