import { defineConfig, loadEnv, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cspConnectSrc } from './src/core/net/relays';
import { cleanAddress } from './src/core/platform/link';
import { shell as de } from './src/i18n/de';
import { shell as en } from './src/i18n/en';
import { shell as ru } from './src/i18n/ru';

/** The moment of this build. It orders versions: a page takes over from the copy a browser keeps only when it is newer. */
const BUILD = Date.now();

/**
 * Emits version.json (which build is on the server) and sw.js with a precache list of every built asset and a content hash as
 * the cache version, so each deploy gets a fresh cache and old ones are dropped.
 */
function serviceWorker(): Plugin {
  return {
    name: 'shpyhun-sw',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace('<!--BUILD-->', `<meta name="build" content="${BUILD}" />`);
    },
    // Last of all: Vite drops the empty script of a style that two chunks share, and one missing file would keep
    // the whole offline copy from being made.
    generateBundle: {
      order: 'post',
      handler(_opts, bundle) {
        const files = Object.keys(bundle).filter((f) => !f.endsWith('.map'));
        const assets = ['./', ...files.map((f) => './' + f)];
        const hash = createHash('sha256');
        for (const f of files.sort()) {
          const item = bundle[f]!;
          hash.update(f);
          hash.update(item.type === 'chunk' ? item.code : typeof item.source === 'string' ? item.source : Buffer.from(item.source));
        }
        hash.update(String(BUILD));
        const version = hash.digest('hex').slice(0, 12);
        const template = readFileSync(fileURLToPath(new URL('./src/sw.js', import.meta.url)), 'utf8');
        const code = template.replace('__VERSION__', version).replace('__ASSETS__', JSON.stringify(assets)).replace('__BUILD__', String(BUILD));
        this.emitFile({ type: 'asset', fileName: 'sw.js', source: code });
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: pkg.version, build: BUILD }) });
      },
    },
  };
}

/** Strict CSP for the production build only (dev server needs inline HMR). */
function csp(): Plugin {
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    // Online play: the app and exactly the listed relays (src/core/net/relays.ts; extra ones from
    // VITE_NET_EXTRA_RELAYS at build time). Checked by tests/unit/net-csp.test.ts.
    `connect-src ${cspConnectSrc(process.env.VITE_NET_EXTRA_RELAYS)}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
  return {
    name: 'shpyhun-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace('<!--CSP-->', `<meta http-equiv="Content-Security-Policy" content="${policy}" />`);
    },
  };
}

/**
 * Every game with its name and its line from the menu, for those who read the page without running it. In English, as
 * the whole of index.html: a link goes to people of any language, and the app itself then speaks the one of the browser.
 */
const games = Object.values(en).flatMap((words) => ('title' in words ? [{ title: words.title, description: words.description }] : []));

/** What the app is called on a home screen in the other languages (app.tsx names the file): public/manifest.webmanifest with other words. */
function manifests(): Plugin {
  return {
    name: 'shpyhun-manifests',
    apply: 'build',
    generateBundle() {
      const { description: _ukrainian, ...base } = JSON.parse(readFileSync(fileURLToPath(new URL('./public/manifest.webmanifest', import.meta.url)), 'utf8')) as Record<string, unknown>;
      for (const [lang, words] of Object.entries({ de, en, ru }))
        this.emitFile({ type: 'asset', fileName: `manifest-${lang}.webmanifest`, source: JSON.stringify({ ...base, lang, name: words.core?.menu?.pageTitle, short_name: words.spy?.title }) });
    },
  };
}

/**
 * What other sites read: the list of games in <noscript> and, when the build knows its public address
 * (VITE_PUBLIC_URL, see docs/RELEASING.md; a malformed one stops the build), the preview picture for chats
 * (Open Graph wants absolute URLs) and the same facts for search engines (schema.org). The last one is
 * data, not a script, so the policy above has nothing to say about it.
 */
function publicPage(): Plugin {
  let address: string | null = null;
  return {
    name: 'shpyhun-public-page',
    configResolved(config) {
      const raw = loadEnv(config.mode, config.root, 'VITE_').VITE_PUBLIC_URL;
      address = cleanAddress(raw);
      if (raw && !address) throw new Error(`VITE_PUBLIC_URL is not a usable https address: ${raw}`);
    },
    transformIndexHtml(html) {
      const content = (key: string) => new RegExp(`(?:name|property)="${key}" content="([^"]*)"`).exec(html)![1]!;
      const tags = address
        ? [
            `<link rel="canonical" href="${address}" />`,
            `<meta property="og:url" content="${address}" />`,
            `<meta property="og:image" content="${address}preview-en.jpg" />`,
            '<meta property="og:image:width" content="1200" />',
            '<meta property="og:image:height" content="630" />',
            '<meta name="twitter:card" content="summary_large_image" />',
            `<script type="application/ld+json">${JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'WebApplication',
              name: content('og:title'),
              description: content('description'),
              url: address,
              image: `${address}preview-en.jpg`,
              inLanguage: ['uk', 'de', 'en'], // what the games can be played in
              applicationCategory: 'GameApplication',
              operatingSystem: 'Any',
              isAccessibleForFree: true,
              offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
              hasPart: games.map((g) => ({ '@type': 'Game', name: g.title, description: g.description })),
            }).replace(/</g, '\\u003c')}</script>`,
          ]
        : [];
      const list = games.map((g) => `        <li><strong>${g.title}</strong>. ${g.description}</li>`);
      return html.replace('<!--PUBLIC-->', () => tags.join('\n    ')).replace('<!--GAMES-->', () => `<ul>\n${list.join('\n')}\n      </ul>`);
    },
  };
}

const pkg = JSON.parse(readFileSync(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf8')) as { version: string };

/**
 * `npm run dev:phones` (scripts/dev-phones.mjs): the dev server on the local network over HTTPS with a
 * self-signed certificate, because online play needs WebCrypto, which browsers allow only on HTTPS
 * or localhost. Never used by builds.
 */
const certDir = fileURLToPath(new URL('./.dev-cert/', import.meta.url));
const phones = process.env.DEV_PHONES === '1' && existsSync(`${certDir}key.pem`);
const devServer = phones
  ? { port: 5443, strictPort: true, host: true, https: { key: readFileSync(`${certDir}key.pem`), cert: readFileSync(`${certDir}cert.pem`) } }
  : { port: 5173, strictPort: true };

export default defineConfig({
  // Relative: the same build works at a domain root, in a subfolder (GitHub Pages) and in the apps.
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __REVIEW__: JSON.stringify(process.env.REVIEW === '1') },
  esbuild: { jsx: 'automatic', jsxImportSource: 'preact' },
  build: {
    target: ['es2020', 'safari14', 'chrome87', 'firefox78'],
    cssTarget: ['safari14', 'chrome87'],
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    reportCompressedSize: true,
  },
  plugins: [serviceWorker(), csp(), publicPage(), manifests()],
  // The folders that tests and the native builds write to: watching them reloads the page mid-check and burns the CPU.
  server: { ...devServer, watch: { ignored: ['**/test-results*/**', '**/playwright-report/**', '**/dist/**', '**/android/**', '**/ios/**', '**/.device-shots/**'] } },
  // No `Vary: Origin`: the offline copy would not know its own files again (docs/RELEASING.md, «The web version»).
  preview: { port: 4173, strictPort: true, cors: false },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    setupFiles: ['tests/unit/setup.ts'],
    environment: 'node',
    // The long simulations take a while on a busy machine; none of them hangs.
    testTimeout: 30_000,
  },
} as never);
