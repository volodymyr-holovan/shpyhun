import { cleanLine, dedupeKey, truncate } from '../../../core/logic/text';
import { t, tn } from '../../../core/i18n';

export const LIMITS = {
  moduleName: 40,
  description: 120,
  location: 40,
  locationsPerModule: 1000,
  totalLocations: 20_000,
  modules: 300,
  importChars: 1_000_000,
  playerName: 24,
} as const;

/** How well-known a module's words are: 1 easy (everyone, kids too), 2 medium, 3 hard. */
export type Difficulty = 1 | 2 | 3;

export const DIFFICULTIES: readonly Difficulty[] = [1, 2, 3];

/** A valid difficulty or undefined (unrated). */
export function parseDifficulty(v: unknown): Difficulty | undefined {
  return v === 1 || v === 2 || v === 3 ? v : undefined;
}

export interface ModuleData {
  name: string;
  description: string;
  locations: string[];
  /** Optional: user modules may be unrated. Travels in JSON exports, not in the text format. */
  difficulty?: Difficulty;
}

export interface ParsedList {
  items: string[];
  /** Entries dropped because they repeated an earlier one (or an existing item). */
  duplicates: number;
  /** Entries dropped because the module hit the size cap. */
  overflow: number;
  /** Empty entries between items: blank lines, a lone "1." or "—", punctuation only. */
  blanks: number;
  /** Items that had to be shortened to LIMITS.location. */
  tooLong: number;
}

export type Separator = 'line' | 'comma' | 'semicolon';

/*
 * List markers, matched on already-cleaned text: "1. ", "2)", "• ", "* ", "— ".
 * Not markers: "1.5 км", "1-й поверх", "7:40", "-20 градусів", "🏥 Лікарня".
 * Also "(3)" / "[3]" numbering, and Markdown "# " / "> " so a location can never be
 * read back as a heading or description of the text export format.
 */
const LIST_MARKER = /^\s*(?:\d{1,3}[.)](?!\d)\s*|[([]\d{1,3}[)\]]\s*|[•·▪●◦*►]\s*|[-–—]\s+|#{1,6}\s+|>\s+)/;
// Linear (a `[…]+$` regex backtracks quadratically on long runs that are not at the end).
const trimTrailingPunct = (s: string): string =>
  s.replace(/[\s.,;:]+/g, (m: string, off: number, str: string) => (off + m.length === str.length ? '' : m));
const QUOTE_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['«', '»'],
  ['“', '”'],
  ['„', '“'],
  ['"', '"'],
  ["'", "'"],
  ['‘', '’'],
  ['’', '’'],
];
const APOSTROPHES = new Set(["'", '’']);
const isLetter = (ch: string | undefined): boolean => ch !== undefined && /\p{L}/u.test(ch);

/** «Кав’ярня» → Кав’ярня, but «Кафе» і «Бар» stays as it is. */
function unquote(s: string): string {
  for (const [open, close] of QUOTE_PAIRS) {
    if (s.length < 2 || !s.startsWith(open) || !s.endsWith(close)) continue;
    const inner = s.slice(open.length, s.length - close.length);
    let balanced = true;
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i]!;
      if (ch !== open && ch !== close) continue;
      if (APOSTROPHES.has(ch) && isLetter(inner[i - 1]) && isLetter(inner[i + 1])) continue; // Кав’ярня
      balanced = false;
      break;
    }
    if (balanced) return inner.trim();
  }
  return s;
}

/** Strip markers, surrounding quotes and trailing . , ; : until nothing changes (idempotent). */
function tidy(s: string): string {
  let prev: string;
  do {
    prev = s;
    s = unquote(trimTrailingPunct(s.replace(LIST_MARKER, '')));
  } while (s !== prev);
  return s;
}

/** Clean one location: invisibles first, then markers/quotes/punctuation, then the length cap. */
function cleanItem(raw: string): { text: string; cut: boolean } {
  // Bound all regex work: a location is ≤ 40 chars, so 256 raw chars is plenty and keeps "tooLong" meaningful.
  const full = tidy(cleanLine(raw.slice(0, 256), Number.MAX_SAFE_INTEGER));
  if (full.length <= LIMITS.location || Array.from(full).length <= LIMITS.location) return { text: full, cut: false };
  return { text: tidy(cleanLine(truncate(full, LIMITS.location), LIMITS.location)), cut: true };
}

/** Lines of pasted text; a spreadsheet paste (most lines contain a TAB) keeps its first column. */
function splitLines(text: string): string[] {
  const lines = text.split(/\r\n|\r|\n/);
  const nonBlank = lines.filter((l) => l.trim() !== '');
  const tabbed = nonBlank.filter((l) => l.trim().includes('\t')).length;
  if (nonBlank.length > 0 && tabbed * 2 > nonBlank.length) return lines.map((l) => l.trimStart().split('\t')[0]!);
  return lines;
}

/**
 * Turn pasted text into a clean list: one item per line, or comma/semicolon
 * separated when everything is on one line. Strips list markers, quotes, blank
 * lines, invisible characters and duplicates.
 */
export function parseLocationList(text: string, existing: readonly string[] = []): ParsedList {
  const lines = splitLines(text);
  const nonBlank = lines.filter((l) => l.trim() !== '');
  let raw: string[] = lines;
  if (nonBlank.length === 1 && /[,;]/.test(nonBlank[0]!)) raw = nonBlank[0]!.split(/[,;]/);
  else if (nonBlank.length > 1 && nonBlank.every((l) => l.includes(';'))) raw = lines.flatMap((l) => l.split(';'));
  return cleanList(raw, existing);
}

/** Editor paste preview with an explicit separator (lines are always separators too). */
export function parseListPreview(text: string, existing: readonly string[] = [], separator: Separator = 'line'): ParsedList {
  const lines = splitLines(text);
  const raw = separator === 'line' ? lines : lines.flatMap((l) => l.split(separator === 'comma' ? ',' : ';'));
  return cleanList(raw, existing);
}

/**
 * Clean items that are already separated (e.g. a JSON array): no comma/semicolon
 * splitting, otherwise the same cleaning, de-duplication and cap as parseLocationList.
 */
export function cleanList(raw: readonly string[], existing: readonly string[] = []): ParsedList {
  const seen = new Set(existing.map(dedupeKey));
  const cleaned = raw.map((r) => cleanItem(typeof r === 'string' ? r : ''));
  const keys = cleaned.map((c) => dedupeKey(c.text));
  // Empty entries before the first / after the last item (e.g. a final newline) are not worth reporting.
  const first = keys.findIndex((k) => k !== '');
  let last = -1;
  for (let i = keys.length - 1; i >= 0; i--) {
    if (keys[i] !== '') {
      last = i;
      break;
    }
  }
  const items: string[] = [];
  let duplicates = 0;
  let overflow = 0;
  let blanks = 0;
  let tooLong = 0;
  keys.forEach((key, i) => {
    if (!key) {
      if (i > first && i < last) blanks++;
      return;
    }
    if (seen.has(key)) {
      duplicates++;
      return;
    }
    if (existing.length + items.length >= LIMITS.locationsPerModule) {
      overflow++;
      return;
    }
    seen.add(key);
    items.push(cleaned[i]!.text);
    if (cleaned[i]!.cut) tooLong++;
  });
  return { items, duplicates, overflow, blanks, tooLong };
}

/** Indices of items that duplicate an earlier item (for highlighting in the editor). */
export function duplicateIndices(items: readonly string[]): Set<number> {
  const seen = new Map<string, number>();
  const dups = new Set<number>();
  items.forEach((it, i) => {
    const k = dedupeKey(it);
    if (!k) return;
    if (seen.has(k)) dups.add(i);
    else seen.set(k, i);
  });
  return dups;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Accept an unknown value and return clean module data, or null if unusable. */
export function sanitizeModule(raw: unknown, fallbackName = t('spy.logic.names.untitledModule')): ModuleData | null {
  if (!isPlainObject(raw)) return null;
  // Only read own, known fields — never spread or merge foreign objects.
  const get = (k: string): unknown => (Object.prototype.hasOwnProperty.call(raw, k) ? raw[k] : undefined);
  const list = get('locations') ?? get('items') ?? get('words');
  if (!Array.isArray(list)) return null;
  const strings = list.filter((x): x is string => typeof x === 'string').slice(0, LIMITS.locationsPerModule * 2);
  // Items are already separated: a lone "Вашингтон, округ Колумбія" must stay one location.
  const { items } = cleanList(strings);
  if (items.length === 0) return null;
  const difficulty = parseDifficulty(get('difficulty'));
  return {
    name: cleanLine(get('name') ?? get('title'), LIMITS.moduleName) || nameOr(fallbackName),
    description: cleanLine(get('description'), LIMITS.description),
    locations: items,
    ...(difficulty ? { difficulty } : {}),
  };
}

const nameOr = (fallbackName: string): string => cleanLine(fallbackName, LIMITS.moduleName) || t('spy.logic.names.untitledModule');

export interface ImportResult {
  modules: ModuleData[];
  /** Human-readable problems, in the UI language. */
  errors: string[];
}

/*
 * File-format tokens. EXPORT_FORMAT, the legacy header and its "Назва:" / "Опис:" labels,
 * and the "# " / "> " markers of the text format are part of the data format, not UI text:
 * they stay code constants (not catalog messages), so files exported in any UI language
 * read back in any other, and old Ukrainian exports always import.
 */
export const EXPORT_FORMAT = 'shpyhun-modules';
/** First line of the legacy text export (format token). */
const LEGACY_HEADER = 'Шпигун · модуль';
/** Legacy "Назва: …" / "Опис: …" lines (format tokens). */
const LEGACY_NAME = /^назва\s*:\s*(.*)$/i;
const LEGACY_DESCRIPTION = /^опис\s*:\s*(.*)$/i;
const noLocations = (): string => t('spy.logic.import.noLocations');
const truncated = (): string => t('spy.logic.import.truncated', { modules: tn('core.units.module', LIMITS.modules) });
/** Starts like JSON for real ('{"', '[{', '["', '[[', '{}' …) — then a parse failure is a broken file, not a list. */
const JSON_LIKE = /^[[{]\s*["{[\]}]/;

/** Parse a file or pasted text: our JSON, a bare module/array, or plain text. */
export function parseImport(input: string, fallbackName = t('spy.logic.names.importedModule')): ImportResult {
  if (input.length > LIMITS.importChars) {
    return { modules: [], errors: [t('spy.logic.import.tooLarge')] };
  }
  const text = (input.charCodeAt(0) === 0xfeff ? input.slice(1) : input).trim();
  if (!text) return { modules: [], errors: [t('spy.logic.import.empty')] };

  if (text.startsWith('{') || text.startsWith('[')) {
    let data: unknown;
    let parsed = true;
    try {
      data = JSON.parse(text);
    } catch {
      parsed = false;
    }
    if (parsed) return importJSON(data, fallbackName);
    if (JSON_LIKE.test(text)) {
      return { modules: [], errors: [t('spy.logic.import.brokenJson')] };
    }
    // "[1] Аеропорт", "{Банк}" … is just text that happens to start with a bracket.
  }
  return importText(text, fallbackName);
}

function importJSON(data: unknown, fallbackName: string): ImportResult {
  if (Array.isArray(data) && data.length > 0 && data.every((x) => typeof x === 'string')) {
    // A bare list of locations: one module.
    const { items } = cleanList((data as string[]).slice(0, LIMITS.locationsPerModule * 2));
    if (items.length === 0) return { modules: [], errors: [noLocations()] };
    return { modules: [{ name: nameOr(fallbackName), description: '', locations: items }], errors: [] };
  }
  let rawList: unknown[];
  if (Array.isArray(data)) rawList = data;
  else if (isPlainObject(data) && Array.isArray(data['modules'])) rawList = data['modules'] as unknown[];
  else rawList = [data];

  const modules: ModuleData[] = [];
  let skipped = 0;
  for (const raw of rawList.slice(0, LIMITS.modules)) {
    const m = sanitizeModule(raw, fallbackName);
    if (m) modules.push(m);
    else skipped++;
  }
  const errors: string[] = [];
  if (rawList.length > LIMITS.modules) errors.push(truncated());
  if (skipped > 0) errors.push(t('spy.logic.import.skipped', { count: skipped }));
  if (modules.length === 0) errors.unshift(t('spy.logic.import.noModules'));
  return { modules, errors };
}

function importText(text: string, fallbackName: string): ImportResult {
  const lines = text.split(/\r\n|\r|\n/);
  const first = lines[0]!.trim(); // `text` is trimmed, so this is the first non-blank line
  if (first === LEGACY_HEADER || LEGACY_NAME.test(first)) return importLegacyText(lines, fallbackName);
  return importSections(lines, fallbackName);
}

/** "# Назва", "## Назва", or a bare "#" (unnamed → fallback name). "#хештег" is a location. */
const HEADING = /^#{1,3}(?:\s+(.*))?$/;
const DESCRIPTION = /^>\s?(.*)$/;

/**
 * The text format:
 *   # Назва модуля
 *   > необов’язковий опис
 *   Аеропорт
 *   Банк
 * Several modules follow each other, each starting with "# ". Lines before the
 * first heading (or text without any heading) form a module with the fallback name.
 */
const MAX_ERRORS = 12;

function importSections(lines: readonly string[], fallbackName: string): ImportResult {
  interface Section {
    name: string;
    headed: boolean;
    description: string[];
    body: string[];
    /** Tracked instead of re-scanning body on every line (that was quadratic). */
    hasText: boolean;
  }
  const sections: Section[] = [{ name: '', headed: false, description: [], body: [], hasText: false }];
  // A file of nothing but headings must not build 100 000 sections: stop well past the module limit.
  const maxSections = LIMITS.modules * 2 + 1;
  let cut = false;
  for (const line of lines) {
    const t = line.trim();
    const h = HEADING.exec(t);
    if (h) {
      if (sections.length >= maxSections) {
        cut = true;
        break;
      }
      sections.push({ name: h[1] ?? '', headed: true, description: [], body: [], hasText: false });
      continue;
    }
    const cur = sections[sections.length - 1]!;
    const d = DESCRIPTION.exec(t);
    if (d && !cur.hasText) {
      cur.description.push(d[1]!);
      continue;
    }
    cur.body.push(line);
    if (t !== '') cur.hasText = true;
  }

  const modules: ModuleData[] = [];
  const errors: string[] = [];
  for (const s of sections) {
    const { items } = parseLocationList(s.body.join('\n'));
    const name = cleanLine(s.name, LIMITS.moduleName) || nameOr(fallbackName);
    if (items.length === 0) {
      if (s.headed) errors.push(t('spy.logic.import.emptyModule', { name }));
      continue;
    }
    modules.push({ name, description: cleanLine(s.description.join(' '), LIMITS.description), locations: items });
  }
  if (modules.length === 0) return { modules: [], errors: [noLocations()] };
  if (modules.length > LIMITS.modules || cut) errors.push(truncated());
  // Keep the message list readable (a file of empty headings would list each one).
  const shown = errors.length > MAX_ERRORS ? [...errors.slice(0, MAX_ERRORS - 1), errors[errors.length - 1]!] : errors;
  return { modules: modules.slice(0, LIMITS.modules), errors: shown };
}

/** Legacy export: "Шпигун · модуль" / "Назва:" / "Опис:" / "---", then one location per line. */
function importLegacyText(lines: readonly string[], fallbackName: string): ImportResult {
  let name = '';
  let description = '';
  let start = 0;
  for (let i = 0; i < Math.min(lines.length, 6); i++) {
    const l = lines[i]!.trim();
    if (l === LEGACY_HEADER) {
      start = i + 1;
      continue;
    }
    const nm = LEGACY_NAME.exec(l);
    if (nm) {
      name = nm[1]!;
      start = i + 1;
      continue;
    }
    const ds = LEGACY_DESCRIPTION.exec(l);
    if (ds) {
      description = ds[1]!;
      start = i + 1;
      continue;
    }
    if (/^[-–—=_*]{2,}$/.test(l) || l === '—') {
      start = i + 1;
      break;
    }
    if (l !== '') break;
  }
  const { items } = parseLocationList(lines.slice(start).join('\n'));
  if (items.length === 0) return { modules: [], errors: [noLocations()] };
  return {
    modules: [{ name: cleanLine(name, LIMITS.moduleName) || nameOr(fallbackName), description: cleanLine(description, LIMITS.description), locations: items }],
    errors: [],
  };
}

export function exportJSON(modules: readonly ModuleData[]): string {
  return JSON.stringify(
    {
      format: EXPORT_FORMAT,
      version: 1,
      // difficulty is optional: older versions ignore it, so the format version stays 1.
      modules: modules.map((m) => ({ name: m.name, description: m.description, ...(m.difficulty ? { difficulty: m.difficulty } : {}), locations: m.locations })),
    },
    null,
    2,
  );
}

/** Human-readable text ("# Назва", "> опис", one location per line) that parses back with parseImport. */
export function exportText(input: ModuleData | readonly ModuleData[]): string {
  const list: readonly ModuleData[] = Array.isArray(input) ? (input as readonly ModuleData[]) : [input as ModuleData];
  return list
    .map((m) => [`# ${m.name || t('spy.logic.names.untitledModule')}`, ...(m.description ? [`> ${m.description}`] : []), ...m.locations].join('\n'))
    .join('\n\n');
}

/**
 * "Космос" → "Космос (2)" if taken. The base is shortened so the result stays within
 * `max` code points (otherwise a reload re-truncates it back into a duplicate).
 */
export function uniqueName(name: string, taken: Iterable<string>, max: number = LIMITS.moduleName): string {
  const set = new Set(Array.from(taken, (n) => n.toLocaleLowerCase('uk')));
  if (!set.has(name.toLocaleLowerCase('uk'))) return name;
  const base = name.replace(/\s\(\d+\)$/, '');
  for (let i = 2; i < 1000; i++) {
    const suffix = ` (${i})`;
    const candidate = truncate(base, Math.max(1, max - suffix.length)).trimEnd() + suffix;
    if (!set.has(candidate.toLocaleLowerCase('uk'))) return candidate;
  }
  return `${base} (${Date.now()})`;
}

/** Safe file name for downloads: keeps letters (incl. Cyrillic), digits, dashes. "Об’єкти" → "обєкти". */
export function fileNameFor(name: string): string {
  const base = cleanLine(name, 40)
    .replace(/['`´ʹʼ‘’′]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .toLocaleLowerCase('uk');
  return `${base || 'module'}.shpyhun.json`;
}
