/**
 * The page on which a native speaker plays and corrects the German version (docs/concepts/24-german.md):
 * the whole app and everything else in one HTML file that opens without a server.
 *
 *   node scripts/build-review.mjs            → review-dist/Spion-auf-Deutsch/
 *   node scripts/build-review.mjs page       only the page itself anew, the app as it was built last
 */
process.env.REVIEW = '1';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = resolve(ROOT, 'review-dist');
const FOLDER = resolve(OUT, 'Spion-auf-Deutsch');
mkdirSync(FOLDER, { recursive: true });
const { version } = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'));

/** What the German version never opens: recorded Ukrainian voices, and the Ukrainian contents. */
const without = {
  name: 'review-without',
  enforce: 'pre',
  /** A list that is still being written does not stop the page. */
  resolveId(source, from) {
    const file = resolve(from ?? '.', '..', source.replace(/\?.*/, ''));
    if (!/\/content\/de\//.test(source) || existsSync(file) || existsSync(`${file}.ts`)) return null;
    console.warn(`missing: ${source}`);
    return `\0missing:${source}`;
  },
  load(id) {
    if (id.startsWith('\0missing:')) return 'export default ""';
    const path = id.replaceAll('\\', '/');
    if (/\.m4a/.test(path)) return 'export default ""';
    if (/\/games\/\w+\/content\/uk\/[^?]*\.txt/.test(path)) return 'export default ""';
    // The sets of «Шпигун» are read at the start, whatever the language.
    if (/\/games\/(?!spy)\w+\/content\/uk\/[^?]*\.json/.test(path)) return '{}';
  },
};

/** One script and one stylesheet, pictures and fonts inside. */
const bundle = (entry, name, extra = {}) =>
  build({
    configFile: false,
    root: ROOT,
    logLevel: 'warn',
    define: { __APP_VERSION__: JSON.stringify(version), __VERSION__: JSON.stringify(version), __REVIEW__: 'true', 'process.env.NODE_ENV': '"production"' },
    esbuild: { jsx: 'automatic', jsxImportSource: 'preact', legalComments: 'none' },
    publicDir: false,
    build: {
      target: 'es2022',
      outDir: resolve(OUT, 'parts'),
      emptyOutDir: false,
      minify: true,
      cssCodeSplit: false,
      reportCompressedSize: false,
      chunkSizeWarningLimit: 1e6,
      lib: { entry: resolve(ROOT, entry), formats: ['iife'], name: `__all_${name}`, fileName: () => `${name}.js`, cssFileName: name },
      rollupOptions: { output: { inlineDynamicImports: true } },
    },
    ...extra,
  });

const part = (f) => resolve(OUT, 'parts', f);
if (!process.argv.includes('page') || !existsSync(part('app.js'))) await bundle('src/main.tsx', 'app', { plugins: [without] });
await bundle('review/page.tsx', 'page');

const read = (p) => readFileSync(p, 'utf8');
const packed = (id, text) => `<script type="text/plain" id="${id}">${gzipSync(text, { level: 9 }).toString('base64')}</script>`;
/** A script in a page must not end it. */
const inline = (js) => js.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
const places = resolve(ROOT, 'review/places.json');
const html = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>Spion auf Deutsch: Übersetzung prüfen</title>
<style>${read(part('page.css'))}</style>
</head>
<body>
<div id="page"></div>
<noscript>Diese Seite braucht JavaScript.</noscript>
${packed('app-js', read(part('app.js')))}
${packed('app-css', read(part('app.css')))}
${packed('places', existsSync(places) ? read(places) : '{"screens":[],"svg":[]}')}
${packed('dictionary', read(resolve(ROOT, 'review/dictionary.txt')))}
<script>${inline(read(part('page.js')))}</script>
</body>
</html>
`;
writeFileSync(resolve(FOLDER, 'Spion-auf-Deutsch.html'), html);
console.log(`Spion-auf-Deutsch.html ${(html.length / 1048576).toFixed(1)} MB, app ${(read(part('app.js')).length / 1048576).toFixed(1)} MB, page ${(read(part('page.js')).length / 1048576).toFixed(1)} MB`);
