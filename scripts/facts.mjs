// «Брехалище»: what the game carries of docs/facts/ (the sources and the proofs stay there).
// Usage: npm run facts
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const HEAD = '# From docs/facts, written by `npm run facts`. Do not edit here.\n';

/** One apostrophe for all, and no answer said twice. */
const clean = (field) => [...new Set(field.replace(/(\p{L})['`´ʹʼ‘′](?=\p{L})/gu, '$1’').split('; '))].join('; ');
/** The game's file for a file of docs/facts: the first four fields of every line. */
export const forGame = (text) =>
  HEAD +
  text
    .split(/\r?\n/)
    .filter((l) => l.trim() && !l.startsWith('#'))
    .map((l) => l.split(' | ').slice(0, 4).map(clean).join(' | ') + '\n')
    .join('');

export const LANGUAGES = ['uk'];
export const sourceOf = (lang) => new URL(`../docs/facts/${lang}/`, import.meta.url);
export const targetOf = (lang) => new URL(`../src/games/fibs/content/${lang}/`, import.meta.url);

if (process.argv[1]?.endsWith('facts.mjs')) {
  for (const lang of LANGUAGES) {
    mkdirSync(targetOf(lang), { recursive: true });
    let n = 0;
    for (const f of readdirSync(sourceOf(lang)).filter((f) => f.endsWith('.txt'))) {
      const out = forGame(readFileSync(new URL(f, sourceOf(lang)), 'utf8'));
      writeFileSync(new URL(f, targetOf(lang)), out);
      n += out.split('\n').length - 2;
    }
    console.log(`${lang}: ${n} facts`);
  }
}
