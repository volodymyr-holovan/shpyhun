/** The web version's static parts: the manifest and its icons, the page's tags, the Pages workflow. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { shell as en } from '../../src/i18n/en';
import { GAMES } from '../../src/games/registry';

const root = new URL('../../', import.meta.url);
const text = (f: string) => readFileSync(new URL(f, root), 'utf8');
/** Width and height from a PNG header. */
const pngSize = (f: string) => {
  const b = readFileSync(new URL(f, root));
  expect(b.subarray(1, 4).toString()).toBe('PNG');
  return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
};

describe('web version', () => {
  it('the manifest is relative and its PNG icons have the sizes it names', () => {
    const m = JSON.parse(text('public/manifest.webmanifest')) as { start_url: string; scope: string; icons: { src: string; sizes: string; type: string; purpose: string }[] };
    expect([m.start_url, m.scope]).toEqual(['./', './']);
    const png = m.icons.filter((i) => i.type === 'image/png');
    expect(png.map((i) => `${i.sizes} ${i.purpose}`).sort()).toEqual(['192x192 any', '192x192 maskable', '512x512 any', '512x512 maskable']);
    for (const i of png) expect(pngSize(`public/${i.src}`)).toBe(i.sizes);
    expect(pngSize('public/icon-180.png')).toBe('180x180');
  });

  it('the page speaks English to chats and search engines, and names every game', () => {
    const page = text('index.html');
    const description = /<meta name="description" content="([^"]*)"/.exec(page)![1]!;
    for (const g of GAMES) expect(description).toContain((en as unknown as Record<string, { title: string }>)[g.id]!.title.replace(/\u00a0/g, ' '));
    expect(page).toContain(`<title>${en.core.menu.pageTitle}</title>`);
    expect(page).toContain(`<meta property="og:title" content="${en.core.menu.pageTitle}" />`);
    expect(page).not.toMatch(/[Ѐ-ӿ]/);
  });

  it('the preview picture is small enough for messengers', () => {
    expect(readFileSync(new URL('public/preview-en.jpg', root)).length).toBeLessThan(200_000);
  });

  it('the Pages workflow pins its actions and only the deploy job may write', () => {
    const y = text('.github/workflows/pages.yml');
    const uses = [...y.matchAll(/uses: (\S+)/g)].map((m) => m[1]!);
    expect(uses.length).toBeGreaterThan(3);
    for (const u of uses) expect(u).toMatch(/@[0-9a-f]{40}$/);
    expect(y.match(/: write/g)).toHaveLength(2);
    expect(y.slice(y.indexOf('  deploy:'))).toMatch(/pages: write[\s\S]*id-token: write/);
    // The same checks as CI.
    const runs = (s: string) => [...s.matchAll(/- run: (.+)/g)].map((m) => m[1]);
    const ci = text('.github/workflows/ci.yml');
    expect(runs(y)).toEqual(runs(ci.slice(0, ci.indexOf('  android:'))));
  });
});
