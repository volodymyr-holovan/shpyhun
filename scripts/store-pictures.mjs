// The pictures of the Google Play page (docs/PLAY-MARKET.md), taken from the running app: icon, feature graphic and
// screenshots of phone and tablet in both languages. Games with somebody else's trademark for a name are left out.
// Usage: dev server running, then: node scripts/store-pictures.mjs [base=http://localhost:5173/]
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { allStates } from './sweep/states.mjs';

const BASE = process.argv.find((a) => a.startsWith('base='))?.slice(5) ?? 'http://localhost:5173/';
const OUT = 'store/play/graphics';
const LANGS = [['uk', 'uk-UA'], ['de', 'de-DE']];
/** What Play shows first comes first. */
const PHONE = ['home', 'card', 'mafia-card', 'bk-dossier', 'art-draw', 'tel-show-said', 'ba-open-real', 'online-lobby'];
const TABLET = ['home', 'mafia-roles', 'art-draw', 'bk-dossier'];
const SIZES = [
  ['phone', PHONE, { width: 400, height: 800 }, 2.7],
  ['tablet-7', TABLET, { width: 720, height: 1280 }, 1.5],
  ['tablet-10', TABLET, { width: 810, height: 1440 }, 2],
];

const { STATES } = await allStates();
const browser = await chromium.launch({ channel: 'chrome' });
const open = async (viewport, deviceScaleFactor) => {
  const p = await (await browser.newContext({ viewport, deviceScaleFactor, hasTouch: true, isMobile: true, locale: 'uk-UA', reducedMotion: 'reduce' })).newPage();
  await p.goto(BASE);
  await p.waitForFunction(() => window.__shpyhun, null, { timeout: 60_000 });
  return p;
};
/** In the German pictures Germans play: what the states have written in Ukrainian by hand. */
const IN_GERMAN = {
  'Олена': 'Lena', 'Тарас': 'Ben', 'Оля': 'Mia', 'Ліза': 'Lea', 'Максим': 'Paul', 'Соломія': 'Emma', 'Іван': 'Jonas', 'Петро': 'Felix', 'Марія-Анастасія Довгоіменна': 'Anna-Sophie', 'Марія-Анастасія': 'Anna-Sophie', 'Богдан': 'Noah',
  'Пінгвін смажить яєчню': 'Pinguin brät ein Ei', 'Офіціант несе фрукти': 'Ein Kellner trägt Obst', 'Веретільниця': 'Hagestolz', 'Ящірка без ніг, яку плутають зі змією': 'Älterer Mann, der nie geheiratet hat', 'Тварини': 'Tiere', 'Класика': 'Klassiker', 'Місто зблизька': 'Stadt von nah',
};
const translate = (p) =>
  p.evaluate((map) => {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const keys = Object.keys(map).sort((a, b) => b.length - a.length);
    const left = new Set();
    while (walk.nextNode()) {
      const n = walk.currentNode;
      let s = n.data.replace(/\u00a0/g, ' ');
      for (const k of keys) if (s.includes(k)) s = s.split(k).join(map[k]);
      if (s !== n.data.replace(/\u00a0/g, ' ')) n.data = s;
      if (/[а-яіїєґ]/i.test(s) && n.parentElement?.offsetParent && !n.parentElement.closest('.visually-hidden')) left.add(s.trim());
    }
    return [...left];
  }, IN_GERMAN);
const speak = (p, lang) => p.evaluate((l) => import('/src/core/i18n/index.ts').then((m) => m.setLanguage(l)), lang);

await Promise.all([
  ...SIZES.map(async ([name, ids, viewport, scale]) => {
    const p = await open(viewport, scale);
    for (const [i, id] of ids.entries()) {
      const st = STATES.find((s) => s.id === id);
      for (const [lang, folder] of LANGS) {
        // These states open without a tap on a named button, so the words come in the language of the picture.
        await speak(p, lang);
        await st.go(p);
        await p.waitForTimeout(700);
        const left = lang === 'de' ? await translate(p) : [];
        if (left.length) console.log(`${name} ${id}: still Ukrainian: ${left.join(' | ')}`);
        mkdirSync(`${OUT}/${folder}`, { recursive: true });
        await p.screenshot({ path: `${OUT}/${folder}/${name}-${i + 1}-${id}.png` });
        await st.after?.(p);
      }
    }
  }),
  (async () => {
    // Six animals of the menu without a word: the same picture for every language.
    const p = await open({ width: 1024, height: 500 }, 1);
    await p.addStyleTag({
      content: `.games-top,.menu__notices,.news-strip,.game-tile__name,.game-tile__players,.game-tile__unfinished,.game-tile--tlumach,.game-tile--justone,.game-tile--codenames,.game-tile--fibs{display:none!important}
        .menu__games{display:grid!important;grid-template:250px 250px/1.35fr 1fr 1fr!important;height:500px!important}.game-tile{grid-area:auto!important;min-height:0!important;height:250px!important}
        .game-tile__art{transform:scale(1.55);transform-origin:100% 100%}.game-tile--spy .game-tile__art{transform:scale(1.3)}`,
    });
    await p.waitForTimeout(600);
    await p.screenshot({ path: `${OUT}/feature-1024x500.png`, omitBackground: false });
    await p.setViewportSize({ width: 512, height: 512 });
    const svg = readFileSync('public/icon-maskable.svg', 'utf8');
    await p.setContent(`<style>body{margin:0}svg{display:block;width:512px;height:512px}</style>${svg}`);
    await p.screenshot({ path: `${OUT}/icon-512.png` });
  })(),
]);
await browser.close();
console.log(`pictures in ${OUT}`);
