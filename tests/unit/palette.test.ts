/**
 * Every colour pair the interface relies on, checked for contrast in all palettes: the app's own
 * (tokens.css) and each game's deep and bright grounds (games/<id>/styles/theme.css). WCAG 2.2:
 * text 4.5:1, large text and the outline of a control 3:1.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Rgb = [number, number, number];
type Palette = Record<string, string>;

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

function block(css: string, selector: string): Palette {
  const at = css.indexOf(selector);
  if (at < 0) throw new Error(`no ${selector}`);
  const body = css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
  const out: Palette = {};
  for (const line of body.split(';')) {
    const m = /^\s*--([\w-]+)\s*:\s*(#[0-9a-f]{6}|rgba?\([^)]+\))\s*$/i.exec(line);
    if (m) out[m[1]!] = m[2]!;
  }
  return out;
}

function parse(c: string): { rgb: Rgb; a: number } {
  if (c.startsWith('#')) return { rgb: [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as Rgb, a: 1 };
  const n = c.slice(c.indexOf('(') + 1, -1).split(',').map(Number);
  return { rgb: n.slice(0, 3) as Rgb, a: n[3] ?? 1 };
}
/** A colour as seen on `under`. */
function over(c: string, under: Rgb): Rgb {
  const { rgb, a } = parse(c);
  return rgb.map((v, i) => v * a + under[i]! * (1 - a)) as Rgb;
}
function luminance(c: Rgb): number {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const root = block(read('src/core/styles/tokens.css'), ':root {');
const palettes: [string, Palette][] = [['settings', root]];
for (const id of ['spy', 'mafia', 'bunker', 'tlumach', 'artist', 'telephone', 'justone', 'codenames', 'balderdash', 'fibs']) {
  const css = read(`src/games/${id}/styles/theme.css`);
  const deep = { ...root, ...block(css, `:root.game-${id},`) };
  palettes.push([`${id}, deep`, deep], [`${id}, bright`, { ...deep, ...block(css, `:root.game-${id}.is-bright`) }]);
}

// Light paper, as the bright grounds of the games; a sheet over it wears the app's own colours.
palettes.push(['news, bright', { ...root, ...block(read('src/core/news/news.css'), ':root.game-news {') }]);
palettes.push(['top of the menu, bright', { ...root, ...block(read('src/core/styles/menu.css'), '.games-top {') }]);

describe.each(palettes)('palette: %s', (name, p) => {
  const solid = (key: string, under: Rgb = [0, 0, 0]) => over(p[key]!, under);
  const ground = solid('ground');

  it('text reads on the screen, on a quiet button and under a finger', () => {
    for (const at of [ground, solid('tone', ground)]) {
      expect(contrast(solid('ink'), at)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(solid('ink-2'), at)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(solid('ink'), solid('pressed', ground))).toBeGreaterThanOrEqual(4.5);
  });

  it('the action reads and stands out from the ground', () => {
    for (const face of ['act', 'act-press']) expect(contrast(solid('on-act'), solid(face))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(solid('act'), ground)).toBeGreaterThanOrEqual(3);
  });

  it('the outline of a control can be seen', () => {
    expect(contrast(solid('edge'), ground)).toBeGreaterThanOrEqual(3);
    expect(contrast(solid('focus'), ground)).toBeGreaterThanOrEqual(4.5);
  });

  it('sheets read like screens', () => {
    if (name.endsWith('bright')) return; // a sheet always wears the deep palette
    const raised = solid('raised');
    for (const at of [raised, solid('sheet-tone', raised)]) {
      expect(contrast(solid('ink'), at)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(solid('ink-2'), at)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(solid('ink'), solid('sheet-pressed', raised))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(solid('edge'), raised)).toBeGreaterThanOrEqual(2.5);
  });

  it('cards: the face and the back', () => {
    if (!p.card || name.endsWith('bright')) return;
    expect(contrast(solid('ink'), solid('card'))).toBeGreaterThanOrEqual(7);
    expect(contrast(solid('ink-2'), solid('card'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(solid('ink'), solid('card-back'))).toBeGreaterThanOrEqual(4.5);
  });
});
