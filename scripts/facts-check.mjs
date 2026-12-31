/**
 * Checks the facts of «Брехалище» (docs/facts/uk/*.txt): the form of every line, and that its source says so.
 *
 *   node scripts/facts-check.mjs animals            lines that are new or changed since they were last proved
 *   node scripts/facts-check.mjs animals --all      every line again
 *   node scripts/facts-check.mjs --form             the form of every file, no network
 *
 * A line has seven fields, « | » between them:
 *   the fact with ___ | the answer | other ways to say the answer; … | lie; lie; lie; lie | source | proof | who was surprised
 *   source: «en:Title» for an article of any Wikipedia, or an address
 *   proof:  words that stand near each other in the source, in its own language, separated by ;
 * For a line it proves, it prints the passage where those words are nearest. A person has to read it: the words are
 * there, but do they say the same? Pages are kept in node_modules/.cache/facts.
 */
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';

const DIR = 'docs/facts/uk', CACHE = 'node_modules/.cache/facts', LOCK = `${CACHE}/lock`;
const LIMIT = { fact: [25, 150], answer: 32, lies: 4 };
mkdirSync(CACHE, { recursive: true });
const md5 = (s) => createHash('md5').update(s).digest('hex');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** One request at a time to Wikipedia, however many checks run at once. */
async function turn(gap = 150) {
  for (;;) {
    try { closeSync(openSync(LOCK, 'wx')); break; } catch {
      try { if (Date.now() - statSync(LOCK).mtimeMs > 20000) rmSync(LOCK, { force: true }); } catch { /* somebody else did */ }
      await wait(40);
    }
  }
  await wait(gap);
  for (let i = 0; i < 40; i++) try { rmSync(LOCK, { force: true }); return; } catch { await wait(20); }
}
async function get(url, wiki) {
  const file = `${CACHE}/${md5(url)}.txt`;
  if (existsSync(file)) return readFileSync(file, 'utf8');
  let error = '';
  for (let k = 0; k < 4; k++) {
    if (wiki) await turn();
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'facts-check/1.0 (node)' }, signal: AbortSignal.timeout(25000) });
      if (r.ok) { const t = (await r.text()).slice(0, 6e6); writeFileSync(file, t); return t; }
      error = `HTTP ${r.status}`; if (r.status !== 429) break; await wait(4000 * (k + 1));
    } catch (e) { error = String(e.cause?.code ?? e.message).slice(0, 80); await wait(800); }
  }
  throw new Error(error);
}
const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '…' };
const plain = (h) => h.replace(/<(script|style|sup|svg)\b[^>]*>[\s\S]*?<\/\1>/g, '').replace(/<\/(p|li|td|th|tr|h\d|div)>|<br[^>]*>/g, '\n').replace(/<[^>]+>/g, '')
  .replace(/&(#x?[\da-f]+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENTITY[e] ?? m)).replace(/[ \t\u00a0\u2009\u202f]+/g, ' ');
async function textOf(source) {
  const m = /^([a-z]{2,3}|simple):(?!\/\/)(.+)$/.exec(source);
  if (!m) return plain(await get(source, false));
  return plain(await get(`https://${m[1]}.wikipedia.org/wiki/${encodeURIComponent(m[2].split('#')[0].trim().replaceAll(' ', '_'))}`, true));
}
const same = (s) => s.toLowerCase().replace(/[’ʼ‘`]/g, "'").replace(/[–—]/g, '-').replace(/[“”]/g, '"');
const fold = (s) => [...same(s)].map((c) => { const f = c.normalize('NFD').replace(/\p{M}/gu, ''); return f.length === c.length && !/[йї]/.test(c) ? f : c; }).join('');
function evidence(text, proof) {
  const t = fold(text), keys = proof.split(';').map((k) => fold(k.trim())).filter(Boolean), spots = [], missing = [];
  for (const k of keys) { const s = []; for (let i = t.indexOf(k); i >= 0 && s.length < 400; i = t.indexOf(k, i + 1)) s.push(i); s.length ? spots.push(s) : missing.push(k); }
  if (!spots.length) return { missing, gap: Infinity, passage: '' };
  let best = [Infinity, 0, 0]; const rare = spots.reduce((a, b) => (b.length < a.length ? b : a));
  for (const a of rare) {
    const near = spots.map((s) => s.reduce((x, y) => (Math.abs(y - a) < Math.abs(x - a) ? y : x))); const lo = Math.min(...near), hi = Math.max(...near);
    if (hi - lo < best[0]) best = [hi - lo, lo, hi];
  }
  const from = Math.max(0, best[1] - 90), to = Math.min(text.length, best[2] + 130, from + 620);
  return { missing, gap: best[0], passage: text.slice(from, to).replace(/\s+/g, ' ').trim() };
}

const key = (s) => fold(s).replace(/[^\p{L}\p{N}]/gu, '');
export function formOf(line) {
  const f = line.split(' | ').map((x) => x.trim()), wrong = [];
  if (f.length !== 7) return { f, wrong: [`${f.length} fields instead of 7`] };
  const [fact, answer, , list, source, proof, why] = f, lies = list.split(';').map((x) => x.trim()), shown = [fact, answer, ...lies].join(' ');
  if ((fact.match(/_+/g) ?? []).join() !== '___') wrong.push('exactly one ___');
  if (fact.length < LIMIT.fact[0] || fact.length > LIMIT.fact[1]) wrong.push(`the fact has ${fact.length} letters (${LIMIT.fact.join('–')})`);
  if (answer.length < 2 || answer.length > LIMIT.answer) wrong.push(`the answer has ${answer.length} letters (up to ${LIMIT.answer})`);
  if (lies.length !== LIMIT.lies || new Set([answer, ...lies].map(key)).size !== LIMIT.lies + 1) wrong.push(`${LIMIT.lies} different lies`);
  if (lies.some((x) => x.length < 2 || x.length > LIMIT.answer)) wrong.push('a lie is too long or too short');
  if (/["'“”`]|\s-\s| {2}|\.\.\./.test(shown)) wrong.push('’ «» — … and single spaces');
  if (/\p{Script=Latin}\p{Script=Cyrillic}|\p{Script=Cyrillic}\p{Script=Latin}/u.test(shown)) wrong.push('Latin and Cyrillic in one word');
  if (/[ыэъё]/i.test(shown)) wrong.push('a letter Ukrainian has not got');
  if ([answer, ...lies].some((x) => /[.;,:]$/.test(x))) wrong.push('no full stop after an answer');
  for (const x of [answer, ...lies]) if (key(x).length > 3 && key(fact).includes(key(x))) wrong.push(`«${x}» stands in the fact itself`);
  if (proof.split(';').filter((x) => x.trim().length > 2).length < 2) wrong.push('the proof needs at least two words of three letters');
  if (/[.…]$/.test(fact)) wrong.push('no full stop at the end of the fact');
  if (!source || !proof || !why) wrong.push('source, proof and who was surprised are needed');
  return { f, wrong };
}

const args = process.argv.slice(2), every = args.includes('--all'), form = args.includes('--form');
const files = readdirSync(DIR).filter((x) => x.endsWith('.txt')), wanted = args.filter((x) => !x.startsWith('--')).map((x) => `${x.replace(/^.*[\\/]|\.txt$/g, '')}.txt`);
const lines = files.flatMap((file) => readFileSync(`${DIR}/${file}`, 'utf8').split(/\r?\n/).map((text, i) => ({ file, n: i + 1, text })).filter((l) => l.text.trim() && !l.text.startsWith('#')));
const known = new Map();
for (const l of lines) { const f = l.text.split(' | '); if (f.length > 4) { const k = `${key(f[1])} ${f[4].split('#')[0].trim()}`; known.set(k, [...(known.get(k) ?? []), `${l.file}:${l.n}`]); } }
let good = 0, bad = 0;
const mend = (l, what) => { bad++; return `✗ ${l.file}:${l.n} ${what} — ${l.text.slice(0, 70)}…`; };
async function judge(l) {
  const { f, wrong } = formOf(l.text);
  if (f.length > 4) { const twins = known.get(`${key(f[1])} ${f[4].split('#')[0].trim()}`).filter((x) => x !== `${l.file}:${l.n}`); if (twins.length) wrong.push(`the same as ${twins.join(', ')}`); }
  if (wrong.length) return mend(l, wrong.join('; '));
  const proved = `${CACHE}/ok-${md5(l.text)}`;
  if (form || (!every && existsSync(proved))) { good++; return ''; }
  try {
    const { missing, gap, passage } = evidence(await textOf(f[4]), f[5]);
    if (missing.length) return mend(l, `not in the source: ${missing.join(', ')} … ${passage.slice(0, 260)}`);
    if (gap > 600) return mend(l, `the words of the proof are ${gap} letters apart`);
    good++; writeFileSync(proved, ''); return `${l.n}. ${f[0].replace('___', `[${f[1]}]`)}\n     ${passage}`;
  } catch (e) { return mend(l, `source: ${e.message}`); }
}
const queue = lines.filter((l) => !wanted.length || wanted.includes(l.file)), said = [];
await Promise.all(Array.from({ length: 5 }, async (_, w) => { for (let i = w; i < queue.length; i += 5) said[i] = await judge(queue[i]); }));
for (const x of said) if (x) console.log(x);
console.log(`${good} good, ${bad} to mend${wanted.length ? ` in ${wanted.join(', ')}` : ` in ${files.length} files`}`);
process.exitCode = bad ? 1 : 0;
