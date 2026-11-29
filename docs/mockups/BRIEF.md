# Mockup brief (shared by the three direction designers)

> Historical design record (written before the code moved to src/core and src/games/spy).

Product: "Шпигун" — a pass-and-play party game app on ONE phone (Ukrainian UI). Everyone except the spy sees the same secret location; the spy sees "Ти шпигун". Two modes: «Асоціації» (each player names one word) and «Питання» (players ask each other questions). The app hands out roles, has settings, a module library (themed location lists) and a module editor. Played at night, in groups of 3–60, phone held at arm's length and passed hand to hand.

Read first: `docs/research/design-human.md` (rules on avoiding AI-looking design, fonts with verified Ukrainian coverage, party-game ergonomics) and `docs/concepts/01-product-tech-v1.md` (screens and flow).

## Deliverable
`docs/mockups/<letter>/index.html` — ONE static HTML file, CSS inline in a `<style>` block, no JS frameworks, no external network requests. Fonts via `@font-face` pointing to the woff2 files already installed in `/node_modules/@fontsource…/files/` (absolute paths from the server root, e.g. `/node_modules/@fontsource-variable/science-gothic/files/science-gothic-cyrillic-wght-normal.woff2`; check the real file names with `ls`). Load the cyrillic AND latin subsets.

The page shows 7 phone frames (each exactly 390×844 CSS px, `overflow:hidden`, with a small caption under each) in a wrapping row, first in the DARK theme, then a second row in the LIGHT theme (use `[data-theme]` on a wrapper so both rows share one stylesheet):
1. «Головна» (Home) — app name/logo treatment, «Нова гра», «Як минулого разу» (summary: «6 гравців · 1 шпигун · Класика, Місто»), links to «Модулі», «Налаштування», «Правила».
2. «Підготовка» (Setup) — mode switch («Асоціації» / «Питання» + one-line hint), players stepper (6) + «Імена» toggle with 3 visible names, spies stepper (1), module chips (some selected, with counts), timer choice, big «Роздати ролі» at the bottom.
3. «Передача» (Hand-over) — «Передай телефон» + huge player name «Олена» + «3 з 6», hold-to-reveal control with a progress state mid-way, hint «Решта — не підглядайте».
4. «Роль: мирний» (Role: civilian) — location «Підводний човен», module «Пригоди», button «Сховати і передати далі».
5. «Роль: шпигун» (Role: spy) — «Ти шпигун», hint line (e.g. «Слухай уважно і вгадай локацію»), SAME layout, size, brightness and colours as screen 4 (critical: a neighbour glancing at the screen must not tell them apart by colour or shape).
6. «Раунд» (Round) («Питання» mode) — huge timer 06:42 readable from 1.5 m, «Перше питання ставить: Ігор», buttons «Список локацій», «Перевірити роль», «Завершити раунд».
7. «Редактор модуля» (Module editor) — module name «Космос», description, list of ~10 locations with edit/delete affordances, «Додати», «Вставити списком», counter «24 локації», one duplicate highlighted.

## Hard rules
- Mobile ergonomics: primary actions full-width 56–64px tall in the bottom third, tap targets ≥ 48px, safe-area-aware padding, body text ≥ 16px.
- Contrast WCAG AA in both themes. Dark theme: tinted near-black (never #000), off-white text (never #fff), bolder weights.
- Reveal screens (3–5) stay dark even in the light theme (screen glow in a dark room gives players away) — or argue explicitly why not.
- No AI tells: no purple/indigo/cyan, no gradient text, no glassmorphism/backdrop blur, no neon glow, no emoji, no identical soft-shadow rounded cards everywhere, no centered-hero-with-pill-badge, no Inter/Roboto/Poppins/Space Grotesk/Syne/Fraunces. Icons, if any: a few simple inline SVGs drawn for this app with a consistent stroke.
- One concept, committed to; tokens named after the concept. Break the grid once, on purpose. Texture (if any) as static inline SVG noise at low opacity.
- Real Ukrainian copy with a voice (sly, warm, brief) on low-stakes screens; plain on rules/errors. Use the typographic apostrophe ’ (U+2019). Flawless Ukrainian spelling.
- Must also work at 320px width (long Ukrainian words!) — check that nothing would overflow.
- Performance-conscious: no heavy filters/blend modes on large areas, no animated grain.

## Self-check
Take screenshots with headless system Chrome via Playwright (the dev server is already running on http://localhost:5173 — do not start another one):
`npx playwright screenshot --channel=chrome --viewport-size=1800,1900 --full-page "http://localhost:5173/docs/mockups/<letter>/index.html" docs/mockups/<letter>/shot.png`
(adjust the viewport so all frames fit; you may also produce per-theme shots). Open the PNG with the Read tool and LOOK at it. Iterate at least twice: fix whatever looks generic, cramped, misaligned, unreadable, or broken (missing glyphs = fallback font = broken; check і ї є ґ ’ «»). Do not reason from CSS — judge the pixels.

Write a short `docs/mockups/<letter>/NOTES.md`: the concept in 3 sentences, token list, font choices and why, the one grid-break, the signature element, known weaknesses.
