// Builds the prototypes of the menu: `node docs/mockups/menu/build.mjs [out folder]` from the repository root.
// Everything goes into one HTML file with the fonts inside, so that it opens from a disk and as an artifact.
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] ?? join(here, 'dist');
mkdirSync(out, { recursive: true });
const RANGE = { cyr: 'U+0301, U+0400-045F, U+0490-0491, U+2116', lat: 'U+0020-007E, U+00A0, U+00AB, U+00B7, U+00BB, U+00D7, U+2013-2014, U+2018-2019, U+201C-201E, U+2026, U+2212' };
const fonts = [500, 800, 900].flatMap((w) => ['cyr', 'lat'].map((s) => {
  const file = readFileSync(join(here, `../../../src/core/assets/fonts/alegreya-sans-${w}-${s}.woff2`)).toString('base64');
  return `@font-face{font-family:'Alegreya Sans';font-weight:${w};font-display:block;src:url(data:font/woff2;base64,${file}) format('woff2');unicode-range:${RANGE[s]}}`;
})).join('\n');
const js = async (entry) => {
  const r = await build({ entryPoints: [join(here, entry)], bundle: true, minify: true, write: false, format: 'iife', target: 'es2020', jsx: 'automatic', jsxImportSource: 'preact', loader: { '.json': 'json' } });
  return r.outputFiles[0].text.replaceAll('</script', '<\\/script');
};
const css = readFileSync(join(here, 'style.css'), 'utf8');
writeFileSync(join(out, 'try.html'), `<!doctype html><html lang="uk"><meta charset="utf-8"><title>try</title><style>body{margin:0}${fonts}\n${css}</style><body><script>${await js('try.tsx')}</script>`);
const page = readFileSync(join(here, 'page.html'), 'utf8');
const script = await js('page.tsx');
writeFileSync(join(out, 'index.html'), page.replace('/*FONTS*/', () => fonts).replace('/*PROTO*/', () => css).replace('<!--REST-->', () => readFileSync(join(here, 'rest.html'), 'utf8')).replace('/*JS*/', () => script));
