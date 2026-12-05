# Concept: Spy redesign — «Нічний архів» (the night archive)

Status: proposal for review (December 2026). Design only; no app code has changed.
Prototype: `E:\Android\spy-redesign\index.html` (static, clickable; open a screen with `#home`, `#setup`, `#cover`, `#card`, `#cardspy`, `#round`, `#timeup`, `#confirm`, `#vote`, `#guess`, `#results`, `#lobby`, `#join`; `#results` shows the online variant). Screenshots: `E:\Android\spy-redesign\shots\`. Overview sheet: `E:\Android\spy-redesign\overview.png`.

## Why

The owner's verdict on 1.3: the interface is scattered and attention goes to the wrong places. It needs to be calmer, more intuitive and clearly *spy*: dark, secretive, a dossier or intelligence mood. The binding decisions:

- The black or cream **redaction bars go entirely**.
- **Every press-and-hold confirmation becomes a plain tap.** The secret deal keeps its other guards: one cover per player, «Передати» hides and hands over in one action, the double-tap guard, and auto-hide on blur.
- **Online play is coming.** Players join a room, see their own role on their own phone and vote on phones. The online architecture is in `07-online.md`, which another author is writing; this document only designs the screens. One-phone offline play stays the default.
- **Mafia keeps its own look** («Місто після опівночі»), but problems that come from shared core components are fixed there too.

---

## 1. Research: what makes a mobile interface calm and focused

Sources read for this concept. Where a page would not render as text, the guidance quoted is the publisher's long-standing published rule, which is noted.

| Source | What it says that applies here |
|---|---|
| NN/g, Visual hierarchy — https://www.nngroup.com/articles/visual-hierarchy-ux-definition/ | Use about three sizes, with no more than two large elements. Use at most three contrast levels. Group with space before borders. Keep warm, bright colour for what matters. |
| NN/g, Progressive disclosure — https://www.nngroup.com/articles/progressive-disclosure/ | Show the few frequently needed options first and defer the rest behind a clearly labelled control. More than two disclosure levels hurts usability. |
| NN/g, Aesthetic and minimalist design — https://www.nngroup.com/articles/aesthetic-minimalist-design/ | "Communicate; don't decorate." Every element, whitespace included, needs a purpose, and clarity beats flourish. |
| NN/g, Minimize cognitive load — https://www.nngroup.com/articles/minimize-cognitive-load/ | Remove visual clutter, build on existing mental models, and offload work with defaults and by redisplaying what was already chosen. |
| NN/g, Touch target size — https://www.nngroup.com/articles/touch-target-size/ | Targets ≥ 1 × 1 cm. Make them bigger for distracted or moving users, which describes a party. |
| Laws of UX: Hick — https://lawsofux.com/hicks-law/ | Every extra option slows a decision. Highlight the recommended option and split complex tasks. |
| Laws of UX: Fitts — https://lawsofux.com/fittss-law/ | Make targets large and put them near where attention and the thumb already are. |
| Laws of UX: Jakob — https://lawsofux.com/jakobs-law/ | People expect familiar patterns: back at the top left, primary action at the bottom, lists with chevrons. |
| Laws of UX: Von Restorff — https://lawsofux.com/von-restorff-effect/ | The one thing that differs is remembered. Use emphasis sparingly so emphasised things don't compete, and don't rely on colour alone. |
| Calm Technology (Amber Case) — https://calmtech.com/ | Require the smallest possible amount of attention, use the periphery, inform without speaking, use the minimum technology needed, and respect social norms. |
| Apple HIG, Layout and Dark Mode — https://developer.apple.com/design/human-interface-guidelines/layout, https://developer.apple.com/design/human-interface-guidelines/dark-mode | Hit targets ≥ 44 × 44 pt. Respect safe areas. In dark mode, raised surfaces are lighter than the base. Contrast ≥ 4.5:1 for text (7:1 preferred for small text). |
| Material 3, Accessibility basics and Dark theme — https://m3.material.io/foundations/accessible-design/accessibility-basics, https://m3.material.io/styles/color/system/overview | Targets ≥ 48 × 48 dp. Use dark grey (not black) surfaces with elevation shown by lighter tone, and desaturated accents on dark. |
| Refactoring UI, Building your colour palette — https://www.refactoringui.com/previews/building-your-color-palette | Fix a small set of greys and shades up front, and expect to need more greys than you think. Emphasise by de-emphasising the rest. |
| Smashing, Inclusive dark mode — https://smashingmagazine.com/2025/04/inclusive-dark-mode-designing-accessible-dark-themes/ | Use off-white text rather than pure white (halation) and avoid large saturated blocks on dark. |
| Jackbox, PP10 art — https://jackboxgames.com/blog/behind-the-scenes-of-pp10-art | Ask what draws the eye first and whether anything competes with it. Show one idea per screen. |
| Pass-and-play role apps (App Store listings: Arthur's Court https://apps.apple.com/app/id6787254675, Mafia: Secret Roles https://apps.apple.com/us/app/-/id6762232337) | Use privacy gates between players. Secrets never linger. Optional QR distribution on several phones (07 defers QR past v1). |
| Our own research — `docs/research/design-human.md`, `docs/research/game-ux.md` | Rules for avoiding the AI look. Leak-proof reveal: the spy and civilian screens are identical. Dark reveal screens. Thumb zone. |

### The rules (22) for «Шпигун»

1. **One hero per screen.** Exactly one display-size element: the role, the name, the timer or the code. At most one more large element, and only on results (NN/g hierarchy, Jackbox).
2. **One primary action per screen, at the bottom, full width.** Everything else is visibly secondary (Fitts, Hick).
3. **The accent appears only when the app needs you.** The signal orange marks "act here" and nothing else: no orange logos, snipes or decorations. During the round the app recedes; the primary action turns orange only when time is up (Calm Tech, Von Restorff).
4. **Three sizes, three contrasts.** Use the type scale in §3.3 and only three text tones: paper, paper-2 and paper-3 (NN/g).
5. **Show defaults as values, not as controls.** A setting you rarely change is a row reading «Таймер — 5 хв · авто ›», not a segmented control on the main screen (progressive disclosure, offload).
6. **Two disclosure levels at most.** Screen → sheet. Never sheet → sheet (NN/g).
7. **No decoration that carries no information.** No fake case numbers, crosshairs, bars or marketing lines. The spy mood comes from structure (folders, field labels, classification markings) and not from ornaments (NN/g minimalism, CLAUDE.md "remove what doesn't help play").
8. **One signature shape: the file folder with a tab.** Folders are used for secret or official content only (role, cover, code, verdict) and nowhere else, so the shape itself means "classified".
9. **Field-label grammar.** Small spaced capitals label a value («ЛОКАЦІЯ» → «АЕРОПОРТ»). They appear only inside folders and on a few form headings, never as section-header decoration.
10. **Sentence-case buttons and titles.** Poster caps are kept for the hero only. Caps everywhere was a large part of the noise.
11. **Familiar skeleton everywhere.** A status band at the top (back or counter on the left, ⋯ or connection on the right), content in the middle, the dock at the bottom (Jakob).
12. **Targets ≥ 48 px. Primary 56 px; 64 px on the deal.** At least 8 px between targets (Material, NN/g).
13. **Contrast AA or better.** Text ≥ 4.5:1 and control borders ≥ 3:1. No information is carried by colour alone.
14. **Dark, not black.** The ground is a graphite near-black and raised surfaces are lighter. Text is off-white and the accent is slightly deepened (Material, Smashing).
15. **Taps, not holds.** A confirmation is a tap followed by a sheet with two clear choices. A hold is never required (owner).
16. **Secrecy is structural.** The spy and civilian cards share the layout, field count and text length. The stack depth is the same for everyone, and hiding is instant (`05-deal-flow-v2.md`).
17. **The secret never meets the camera island.** The top band holds only status, and everything needed in play sits in the dock (CLAUDE.md).
18. **Fit, don't scroll** on the cover, role card, round, vote and results down to 320 × 568. Lists (locations, people) may scroll inside their own region.
19. **Motion explains state changes only.** 120–200 ms, eased, using transform and opacity. Nothing loops or pulses. Reduced motion means no movement (Calm Tech).
20. **Calm status, loud only on failure that blocks play.** Connection is a small dot plus a word. A blocking loss becomes a sheet, never a flashing banner (Calm Tech: "inform and create calm").
21. **Copy is short, specific and in the player's voice.** A screen never explains what is visible anyway.
22. **Every decision passes the "would this be the same in any app?" test.** If yes, change it or remove it (`design-human.md`).

---

## 2. Audit of 1.3 (Spy screens; screenshots in `E:\Android\shots\release-1.3`)

| Screen | Pulls attention wrongly | Redundant | Missing | Rules broken |
|---|---|---|---|---|
| **Game menu** (Spy tile) | The giant «ШПИ/ГУН» logo and the orange «Хтось тут бреше» snipe use the accent for decoration. | The tagline. | — | 3, 7 |
| **Home** | The logo fills ~45% of the screen. The orange snipe competes with the orange «Нова гра». «Як минулого разу» is a second primary-looking button with a ▶ icon. The resume card makes a third. Three poster-caps links are as loud as the action. | «Як минулого разу» (setup already remembers everything). «Усі ігри» duplicates back. | A path to online play. | 1, 2, 3, 10 |
| **Setup** | Selected segmented options are big cream blocks, the brightest things on screen, so they outshine the CTA. Every control is boxed, which makes a dozen frames. | 4/6/8/10/15/20 preset chips next to a stepper. Helper paragraphs under every control. «5 гравців» repeated in the header and the CTA. | Timer and modules are below the fold, so their defaults are invisible without scrolling. | 1, 4, 5, 18 |
| **Sheets** (timer, modules, rules) | Six timer chips plus a stepper plus a mode tab inside the sheet. The «увімк./вимк.» text inside tiny toggles is illegible and odd. | Explanatory paragraphs. | — | 4, 5, 21 |
| **Deal cover** | Grey redaction bars (decoration that mimics content). The huge «ТРИМАЙ» pad with an orange frame, plus the «Почнімо з тебе» lead and the name at poster size, makes two heroes. | The bars. The «1/5» slash typography quirk. | — | 1, 7, 15 |
| **Role card** | **Cream redaction bars are the brightest pixels on the screen**: in a dark room they light faces and pull every eye to the phone. The «Цілком таємно» stamp box and the «Гравець 1 — лише тобі» tag compete with each other. | The bars. «Тема: невідома» shown as a heading. | — | 1, 7, 14 |
| **Ready** | Corner crosshairs. A three-line «Покладіть телефон посеред столу» in poster type. | The codeline «Операція 15:01 · ролі роздано». | — | 7 |
| **Round** | **Two heroes**: the dot-matrix timer and «ГРАВЕЦЬ 1». A ruler with ticks 0–5. A dashed audit box. Three equal outline buttons at the bottom, one of them a **hold** («Утримуйте секунду»), so there is no clear primary. Pause and +1 хв are underlined links. | «Операція 15:01». «До кінця операції». The mode rule paragraph, truncated on every phone, after it was already said on Ready. | A visible change when time is up, other than the digits. | 1, 2, 4, 15 |
| **Re-check («Моя роль»)** | A hold-to-view on a separate cover. | — | — | 15 |
| **Results** | Two equal poster heroes (acceptable). The «Розсекречено» stamp box. | «На головну» as a third action. | Who voted (online). | 2 |
| **Library** | The difficulty icon and count on every row. Import as an outline box next to an orange create button. | The description line on every row. | — | 4 |
| **Built-in module** | 24 identical toggle switches with text inside. | «увімк.» × 24. | A "turn all off/on" control at the top. | 4, 7 |
| **Editor** | The four-option difficulty segmented control clips («Складний» is cut at 390 px). The name field clips. | The counter «40/40» with an underline. | — | 13, 18 |
| **Import sheet** | A dashed disabled button that looks like a drop zone. | — | — | 11 |
| **Settings** | Toggles with text inside. Long paragraphs under each. | — | — | 5, 21 |
| **Leave dialog** | Fine structurally. The primary is orange while the "danger" option is outlined (good). | — | — | — |
| **Tablet** (t768, d1440) | Small content floats in a large field. The card looks lost. | — | — | — |
| **Landscape** (l844) | The round squeezes the timer and three buttons into one column. | — | — | 18 |
| **Light theme** | Home, setup and library turn cream, which breaks the spy mood the owner asked for. | — | — | — |

**Root causes in core** (they also affect Mafia): `HoldButton` and `RevealPad` (hold everywhere). The text-in-switch toggle. The cream-filled segmented control. Poster caps on every button and title. No shared "dock" component, so each screen invents its bottom area. No rule that the accent means only "act".

---

## 3. Visual direction: «Нічний архів»

**Idea.** The game is a night-time briefing. Everything secret lives in **file folders** on a dark desk. Everything else is plain, quiet and familiar. The mood comes from three things only: the **folder with a tab**, **field-label typography** (label above value, like a dossier form), and **classification markings** («Цілком таємно», «Олена — лише тобі», «Справу закрито») written in small spaced capitals on the tab. No bars, stamps, crosshairs, codelines, dot-matrix digits, fedoras, green terminals or glitch.

The "would this be the same in any app?" test: the tabbed folder that *stacks* (the files still to be dealt peek out behind the current one) belongs to this game alone, as does the hand-over label «Олена — лише тобі».

### 3.1 Palette (dark is the Spy stage, always)

| Token | Value | Use | Contrast on `--night` |
|---|---|---|---|
| `--night` | `#101113` | Ground (graphite, not black, not navy) | — |
| `--folder` | `#18191c` | The only raised surface: folders, sheets, selectable rows | 1.1 |
| `--folder-2` | `#212226` | Pressed rows, sheet on sheet | — |
| `--rule` | `#2d2e32` | Decorative hairlines only | 1.5 |
| `--edge` | `#6c6d72` | Control borders (outline buttons, inputs, steppers) | 3.6 ✔ (≥ 3) |
| `--paper` | `#ebe6da` | Primary text, heroes | 15.2 ✔ |
| `--paper-2` | `#aaa69e` | Secondary text, notes, row values | 7.8 ✔ |
| `--paper-3` | `#8c8983` | Metadata and field labels; never a control label | 5.4 ✔ |
| `--signal` | `#f2641f` | **The one accent: act here.** Primary button fill only | — |
| `--signal-press` | `#d6530f` | Pressed primary | — |
| `--on-signal` | `#101113` | Text on signal | 6.0 ✔ |
| `--live` | `#8fb39a` | The connection dot only, always next to a word | — |
| `--unsteady` | `#d9a441` | «Нестабільний зв’язок» dot only, always next to a word | — |

The hue continues the brand orange (Jakob: the app icon and habit), deepened slightly from `#ff5b14` to calm it on dark. Orange never appears as text or decoration.

**Themes.** The owner asked for a dark, secretive Spy, so all Spy screens are on the night stage. Light theme still applies to core screens (game menu, Settings) and, by choice, to the module **library, editor and import** (long editing sessions), using the same structure on a paper stock. *This changes the CLAUDE.md "light and dark themes" rule for Spy play screens; it follows the owner's request.*

### 3.2 Type

Two faces only, both already shipped. The dot-matrix Handjet face is dropped (saves a font file and removes the most "gadget" element).

| Role | Face | Size | Notes |
|---|---|---|---|
| Hero (role, location, name on cover) | Sofia Sans Extra Condensed 900, caps | `clamp(52px, 17vw, 88px)` / 0.9, one line, fit down to 28 px | One per screen |
| Timer | Sofia 900, tabular | `clamp(96px, 34vw, 176px)` | Readable from 1.5 m |
| Room code | Sofia 900, tabular, +0.04em | `clamp(60px, 20vw, 88px)` | — |
| Title (vote, results, «Хто брехав?») | Sofia 850, caps | `clamp(36px, 11vw, 48px)` | Never together with a hero, except on results |
| Sub-hero (starter name) | Sofia 850, caps | 40px | Round only |
| Band title | Geologica 600 | 17px | Sentence case |
| Body | Geologica 450 | 17px / 1.45 | — |
| Note | Geologica 450 | 15px / 1.4, `--paper-2` | — |
| Button | Geologica 650 | 18px | Sentence case |
| Field label / tab marking | Geologica 600 caps, +0.1em | 12px, `--paper-3` (tab: `--paper-2`) | Inside folders and form headings only |

The step ratio is ≥ 1.25 everywhere. Use the ’ apostrophe (U+2019), «» quotes and the em dash —.

### 3.3 Spacing, shape, elevation

- A **4-pt grid**: 4 · 8 · 12 · 16 · 24 · 32 · 48. Screen margin 20 px (16 px under 360 px wide; 32 px on tablets).
- Status band 56 px (48 px on screens under 640 px high). Dock: 12 px above, max(16 px, safe-b) below, with 8 px between buttons.
- **Radius 3 px** for everything cut from paper (folders, buttons, inputs) and **12 px** only for the top corners of sheets.
- **Elevation is tone, not shadow**: `--night` → `--folder` → `--folder-2`. The only "shadow" is the **stack**: up to three offset folder edges (5 px right, 5 px up each, a darker tone each step) behind a folder on the deal. The depth equals players still to come, capped at 3, so it is identical for spy and civilian.
- Folder grain: a static SVG noise at 5% on folders only. The ground stays flat, so the contrast tokens measure true.

### 3.4 Iconography

A custom set of 14 icons drawn on a 24-px grid with a 1.75-px stroke, square caps and mitred joins. No fills, no emoji, no icon library look: back, more (⋯), settings, minus, plus, pause, eye (role / re-checked), list (locations), two phones (several phones), check, search, scan, arrow, chevron. Icons always appear with a word, except in back, ⋯ and settings, which carry an `aria-label`.

### 3.5 Motion

| Moment | Motion | Duration |
|---|---|---|
| Cover → role | The folder content cross-fades. The tab text changes from «Цілком таємно» to «Олена — лише тобі» | 140 ms ease-out |
| «Передати» | The card hides **instantly** (synchronous, as today). The next folder slides up 12 px from the stack and the stack loses one edge | 180 ms |
| Sheet | Slides up 24 px with a fade; the scrim fades | 180 ms |
| Primary arming (pass button) | Edge outline → signal fill | 150 ms |
| Time up | The digits dim to `--paper-2`; the primary fades from outline to signal | 200 ms |
| Press | `translateY(1px)` and the pressed tone | 120 ms |

Nothing loops. With `prefers-reduced-motion`, all of the above become instant state changes.

---

## 4. Screen by screen (offline, one phone)

The common skeleton (rule 11): **band** (status) / **body** / **dock** (one primary at the bottom, at most one secondary above it).

### 4.1 Game menu (as it affects Spy)
The Spy tile gets the folder treatment: a tab reading «Цілком таємно» and the wordmark «ШПИГУН» in the folder. The orange snipe goes. «3–99 гравців» stays as a note. The Mafia tile keeps its art.

### 4.2 Home (`#home`)
- Band: ‹ «Ігри» · settings icon.
- Body: one folder (tab «Цілком таємно»), with the wordmark and **one functional line**, «Минулого разу: 6 гравців, асоціації, 5 хв» (hidden on first launch). Lower down, two quiet rows: «Модулі — Класика, Місто зблизька ›» and «Правила ›».
- Dock: secondary «Грати онлайн» (outline, phones icon) and primary **«Нова гра»**.
- **Unfinished round:** the primary becomes «Продовжити · роздача 3/6» (or «Продовжити раунд · 2:14»), and the secondary becomes the text button «Скинути» (tap → sheet «Скинути незавершений раунд?» → «Скинути» / «Ні, залишити»).
- Removed: the snipe, «Як минулого разу», «Усі ігри» (it duplicates back), and the poster-caps links.

### 4.3 Setup (`#setup`)
- Band: ‹ · «Нова гра».
- Body: the field label «Гравців», then a **stepper** with 64-px −/+ and the number as the hero. The stepper repeats when you keep a finger on it (an accelerator, not a confirmation). Tapping the number opens the numeric keyboard. Below it are five **value rows**, each opening one sheet:
  «Імена — Гравець 1, 2, 3… ›» · «Режим — Асоціації ›» · «Шпигуни — 1 · авто ›» · «Таймер — 5 хв · авто ›» · «Модулі — Класика, Місто зблизька ›».
- Dock: **«Роздати ролі»**.
- Sheets (one level): *Імена* (the list with reorder and a ‘playing today’ check, unchanged in function). *Режим* (two large radio rows, each with a one-line description). *Шпигуни* (Авто / a 1–N stepper). *Таймер* (Без таймера / Авто / a stepper, with no preset chips). *Модулі* (the existing list). *Додаткові правила* is a sixth row, shown only when a non-default rule is on, otherwise reached from the Режим sheet.
- Removed: preset chips, helper paragraphs, cream-filled segmented controls, the duplicate count.
- Fits 320 × 568 without scrolling (verified in the prototype).

### 4.4 Deal: cover A (`#cover`)
- Band: «1 з 6» · ⋯ (leave, redeal). The ⋯ is deliberately far from the thumb.
- Body: the folder, anchored low (stack edges behind it). Tab «Цілком таємно», lead «Почнімо з тебе» / «Тепер черга», the **name as the hero**, and the note «Решта — не дивіться.».
- Dock: primary **«Відкрити роль»**, 64 px, a plain **tap**. The guards are unchanged: input is ignored for 450 ms after the cover appears and after any dialog closes. Keyboard and screen-reader activation open it directly.
- Removed: redaction bars, the «ТРИМАЙ» pad, the hold.

### 4.5 Role card B (`#card`, `#cardspy`)
- The same folder, opened in place. The tab reads «{name} — лише тобі».
- **Civilian**: «ЛОКАЦІЯ» → hero «АЕРОПОРТ»; rule; «МОДУЛЬ» → «Класика»; note «Говори натяками: свої зрозуміють, шпигун — ні.»
- **Spy**: «ТВОЯ РОЛЬ» → hero «ШПИГУН»; rule; «МОДУЛЬ» → «невідомий» (or the module name with «Шпигун знає тему»); note «Слухай уважно, не видай себе — і вгадай локацію.»
- Leak-proofing: same fields, same line count (±1), same brightness. No colour or icon difference.
- Dock: **«Передати · далі: Тарас»**; for the last player, «Сховати · усі ролі роздано». The arming rule from `05` is unchanged: the button stays outline (`--edge`) until the opening finger has lifted, the card has been visible ≥ 600 ms and 200 ms have passed since release. It then fills signal and takes a clean tap. Pressing it hides the card synchronously and slides in the next cover.
- **A′ (seen, hidden)**: the folder shows «Роль сховано» / «Ще один погляд побачать усі.». The dock holds the primary «Передати · далі: …» and, above it, the text button «Глянути ще раз» (a tap; counted publicly, as today). The 60-s auto-hide stays.

### 4.6 Ready
- Body: hero-less. Title «Покладіть телефон на стіл» plus one line of the mode rule.
- Dock: **«Почати раунд»**, with the side label «таймер 5:00» when there is a timer.
- Removed: crosshairs, codeline.

### 4.7 Round (`#round`) and time up (`#timeup`)
- Band: «Асоціації · 1 шпигун» · ⋯.
- Body: label «До кінця раунду», **the timer as the hero**, a 3-px progress line (no ruler), and two 48-px chips: «Пауза» and «+ 1 хв». Below: «ПОЧИНАЄ» → «ОЛЕНА» (the 40-px sub-hero) and the note «Далі — по колу, як ішов телефон.» At the bottom of the body sits the **public audit** line: eye icon + «Перевіряли роль: Тарас ×1» in `--paper`, without a dashed box. It is the only body text in full paper colour besides the timer, so it is noticed (Von Restorff) without shouting.
- Dock: text buttons «Локації» and «Моя роль» side by side, and the primary **«Завершити й розкрити»** in **quiet outline** while time runs. The app stays in the periphery.
- **Time up**: the label becomes «Час вийшов», the digits dim to `--paper-2`, Pause disappears, and the body says «Хто брехав?» / «Обговоріть і проголосуйте — підніміть руки.». The primary now **turns signal**. A sound and a short vibration accompany it (as today).
- **Confirm (tap replaces hold)** (`#confirm`): «Завершити й розкрити» → sheet «Розкрити локацію і шпигуна?» / «Раунд закінчиться для всіх.» → «Ще ні» (outline) | **«Розкрити»**. The sheet's buttons ignore input for 300 ms after it opens, so a double tap can't reveal.
- Without a timer: the timer block is replaced by «Без таймера» and the note «Голосуйте, коли будете готові.». The primary stays quiet.
- Removed: «Операція 15:01», the dot-matrix digits, the ruler, the truncated rule paragraph, the hold.

### 4.8 Re-check «Моя роль»
Tap → sheet «Чия роль?» (list of names) → that player's **cover** (same folder, lead «Перевірка ролі», note «Ще один погляд побачать усі.»). «Відкрити роль» is a tap, and the card shows with the primary «Сховати». The count appears on the audit line. Hold-to-view goes away.

### 4.9 Results (`#results`, offline variant)
- Band: «Раунд 1 · розсекречено» · ⋯.
- Body: no verdict title (the app never judges). A folder with the tab «Справу закрито»: «ЛОКАЦІЯ» → «АЕРОПОРТ», «ШПИГУН» → «ТАРАС» (both 36–52 px, the one allowed pair of large elements). Online adds «ГОЛОСИ» and the guess line (§5.10).
- Dock: text «Змінити налаштування» + primary **«Ще раунд»**. «На головну» moves to ⋯ (back also goes home).

### 4.10 Library
- Band: ‹ · «Модулі» · ⋯ (Імпорт, Експорт усіх).
- Body: search; groups (Місця, Тварини, …, Ваші). A row is the name plus the count on the right; the description line goes. Difficulty appears inside the module, not on every row. Checkboxes for "use in game" sit on the left (48-px hit area).
- Dock: primary **«Створити модуль»**. Import moves to ⋯ (rare).

### 4.11 Built-in module
- A header folder (tab «Вбудований модуль»), with name, difficulty word and description. Then the list of locations with **checkmarks** (not switches) and one «Увімкнути всі / Вимкнути всі» text action at the top of the list.

### 4.12 Module editor
- Fields: «Назва» (input, counter appears only within 10 characters of the limit), «Опис», «Складність» as a **value row** → sheet with four radio rows (fixes the clipping at 320–390 px).
- Locations: an add field with a + button (48 px), a list with delete icons (48-px target), and «Вставити списком» in ⋯.
- Dock: primary **«Готово»**, enabled when ≥ 1 location exists, with the note «Поки менше восьми — шпигуну буде легко.» shown only below 8.

### 4.13 Import
A sheet with primary «Вибрати файл», then «або вставте текст» with a text area. After parsing, a preview row («Космос · 12 локацій») and the primary «Імпортувати». No dashed disabled button: the primary exists only when there is something to import.

### 4.14 Settings (core, affects Spy)
Plain rows with real switches (no text inside the thumb; the state is read by screen readers and shown by position plus fill). One-line notes only where a setting has a consequence. «Резервна копія» stays as two outline buttons. «Почати з чистого аркуша» gets a confirm sheet (a tap, not a hold).

---

## 5. Online screens (new; mechanics per `07-online.md`)

These screens follow `docs/concepts/07-online.md`: the room code is 8 characters (Crockford base32, shown `KQ4M-7PXT`), there is no QR in v1, rights belong to the **admin** (not the network host, which is invisible in the UI), Spy online is limited to 3–16 players, and **the app does not decide the winner of a vote**. **The network is still never needed for one-phone play.**

### 5.1 Entry
- Spy home: secondary «Грати онлайн» → sheet with primary **«Створити кімнату»** and outline «Приєднатися».
- Game menu: «Приєднатися», as 07 specifies.
- The player's name is remembered (`net:profile`).

### 5.2 Join (`#join`)
- Band: ‹ · «Приєднатися».
- Body:
  - «КОД КІМНАТИ» above eight character cells in two groups of four with a dash (one real input underneath; paste fills all cells; case-insensitive; O→0, I/L→1).
  - The note «Код — у того, хто створив кімнату.»
  - «ТВОЄ ІМ’Я» above an input (optional, prefilled).
- Dock: **«Увійти»**, enabled when the code is complete. While the keys are derived (0.3–0.8 s) and the room answers (up to 10 s), the button reads «Шукаємо кімнату…».
- Errors from 07 appear inline under the cells, not as toasts: «Кімнату не знайдено» (with the button «Ще раз»), «Онови застосунок», «Кімната заповнена», «Ти зайдеш у наступному раунді».

### 5.3 Lobby, admin (`#lobby`)
- Band: ‹ (leave room, confirm sheet) · «Кімната» · connection («● на зв’язку»).
- Body:
  - A folder with the tab «Код кімнати»: **the code as the hero** and two chips, «Копіювати» and «Поділитися» (system share sheet).
  - The value row «Гра — Асоціації · 1 шпигун · 5 хв ›». It opens the same setup sheets without the player count and names, which come from the room.
  - «АГЕНТИ · N» above the people list, which scrolls inside its own region. Each person has a status word: «адмін», «тут», «○ офлайн».
  - Row ⋯ (admin only): «Вилучити», «Зробити адміном».
- Dock: **«Роздати ролі · N гравців»**, enabled for 3–16 players. Outside that range it is disabled and a note gives the limit.
- Landscape: the code folder on the left, the list on the right (verified).

### 5.4 Lobby, player
The same layout without the primary. The body says «Чекаємо, поки адмін почне.». The dock has an outline «Вийти з кімнати».

### 5.5 Role on your own phone
- The same folder as offline. The cover lead is «Твоя роль» and the primary is **«Показати»** (a tap, 07 §8.1).
- The card's primary is **«Сховати»**.
- On the **spy's card only**, there is an extra text button «Я знаю локацію» inside the folder. Only the spy ever sees that card, so it leaks nothing. Civilians get the same text slot reading «Локації», so the cards stay the same shape.
- There is no public re-check counter online.

### 5.6 Waiting for others
- A folder showing «Ролі подивилися: 5/7» and «Чекаємо: Тарас, Іван». The list shrinks live.
- The round starts when everyone is ready, or when the admin taps «Почати раунд» (primary, admin only).
- Players see a text button «Моя роль».

### 5.7 Round, online
- The same as §4.7 on every phone, with the synced room timer.
- «Пауза» and «+ 1 хв» appear only for the admin.
- The admin's dock primary is **«Голосування»**: quiet while time runs, signal when time is up.
- Everyone has «Локації» and «Моя роль».

### 5.8 Vote (`#vote`)
- Opens when the admin taps «Голосування» or when the timer runs out.
- Band: «Голосування» · connection.
- Body:
  - The title «Хто шпигун?» and the note «Голос можна змінити, доки не проголосують усі.».
  - **Large radio rows** (52 px, folder tone; selected = 2-px paper outline plus a check). Your own name is excluded. Up to 16 players fit at 320 px in two columns of short rows when there are more than 8.
  - Only the count is public: «Проголосували 4 з 6».
- Dock: **«Голосувати · проти: Тарас»**. After voting it becomes the outline «Змінити голос». The admin also sees the text button «Закрити голосування».

### 5.9 Spy's location guess (`#guess`)
- Opened from «Я знаю локацію» on the spy's card.
- Band: ‹ · «Я знаю локацію» · connection.
- Body: the note «Одна спроба. Вгадаєш — шпигун перемагає.», search, and a two-column grid of the frozen public list (48-px cells; selected = paper outline).
- Dock: **«Це остаточно · Аеропорт»** → confirm sheet («Назвати «Аеропорт»?» → «Ще подумаю» | **«Назвати»**).
- The round then ends for everyone with «Шпигун Тарас назвав: Аеропорт — вгадав / не вгадав», and the reveal follows.
- If the admin has switched guessing off, the button does not exist.

### 5.10 Results (`#results`)
- **No winner verdict**: the app shows facts and the table decides.
- The «Справу закрито» folder holds:
  - «ЛОКАЦІЯ» → «АЕРОПОРТ»;
  - «ШПИГУН» → «ТАРАС»;
  - «ГОЛОСИ», with the leader in paper weight 600, the rest in `--paper-2`, and «не голосували — N» when it applies;
  - one line about the guess («Шпигун не вгадував локацію.» / «Шпигун назвав: Театр — не вгадав.»).
- The admin's dock has **«Ще раунд»** and the text button «Змінити налаштування».
- Players see «Чекаємо на адміна…» and an outline «Вийти».

### 5.11 Connection status (07 §7.1)
- **On the connection**: a dot plus a word in the band («● на зв’язку», or the vote count on the vote screen). No toasts.
- **15 s silent**: an amber dot (`#d9a441`, the only other colour, always with a word) and «нестабільний зв’язок». Play continues.
- **30 s silent**: a hollow dot and «офлайн». In lists, the person's status reads «○ офлайн».
- **Host silent 20 s**: a non-blocking sheet «Чекаємо на хоста…» with the outline «Вийти». The admin also sees «Хост не на зв’язку · Призначити новий» after 30 s. A role is never shown while the sheet is up.
- Tapping the band status opens the connection sheet («Гру тримає: Олег»).
- Colour is never the only signal.

---

## 6. What is removed

- Redaction bars, everywhere (cover, card, results, and the `--redact` token).
- Every press-and-hold: the deal pad, «Завершити й розкрити», «Моя роль», resets, the A′ «Тримай — глянути ще раз» strip, and the core `HoldButton`.
- The «Хтось тут бреше» snipe, the giant two-line logo, «Як минулого разу», and «Усі ігри» on Home.
- Codelines («Операція 15:01»), corner crosshairs, «Розсекречено» and «Цілком таємно» stamp boxes (the marking moves to the folder tab), the dashed audit box, the timer ruler, and the dot-matrix Handjet font.
- Preset chips beside the player stepper, the timer chip row, cream-filled segmented controls, text inside switches, and helper paragraphs under every control.
- The description line on library rows and the difficulty icon on every row.
- Poster caps on buttons, band titles and section headers.

---

## 7. Accessibility

- **Contrast**: every text token is ≥ 5.4:1 on `--night` and ≥ 5.0:1 on `--folder`. Control borders are 3.7:1 (3.4:1 on `--folder`). Text on signal is 6.0:1. A dark Spy stage needs no orange focus: the focus ring is a 2-px `--paper` outline with 2-px offset (15:1), not orange, so it never reads as "act here".
- **Targets**: ≥ 48 × 48 px for every control, with icon-only band buttons getting a 48 × 48 hit area. Primary 56 px, deal 64 px, at least 8 px apart. The prototype checks found no control under 44 px.
- **Screen readers**: a folder is an `article` labelled by its tab. The card announces «Олена — лише тобі. Локація: Аеропорт.» (identical sentence structure for the spy). Radio groups use `role=radiogroup`. Live regions announce the vote tally and connection changes, but politely.
- **No colour-only meaning**: the selected state has outline plus check; connection has dot plus word; time up has digits plus label plus primary.
- **Reduced motion**: no transforms; state changes are instant.
- **Ukrainian text**: long words («Перепід’єднання», «Марія-Анастасія») were checked at 320 px. Heroes are fitted to one line, down to 28 px.

## 8. Sizes, orientation, safe areas

- **Phones 320–430 px, portrait**: the single column. Short phones (height ≤ 640) tighten the band (48 px), folder padding and rows (48 px). The prototype fits cover, card, round, time up, vote, results, join and setup at 320 × 568 without scrolling. Lobby and guess scroll only their lists.
- **Landscape phones (height ≤ 520)**: band on top, then **body on the left and dock on the right** (`minmax(240px, 36%)`), so the primary is under the right thumb. Round: timer and starter side by side, with the audit line underneath. Lobby: code on the left, list on the right. Verified at 844 × 390.
- **Tablets**: keep `core/ui/scale.ts` (a layout viewport of ≈ 480–600 px, scaled up), so a tablet shows the phone layout larger rather than a small column in a void. Without scaling, the column is capped at 600 px with a 32-px margin and 19-px body text. The deal folder is centred vertically on tablets (the thumb zone matters less with two hands).
- **Safe areas**: only the `--safe-t/b/l/r` tokens. The band starts below `--safe-t`, the dock ends above `max(16px, --safe-b)`, and side padding adds `--safe-l/r` (landscape cutouts). Nothing readable or tappable goes into the band area beside a camera island except the counter, ⋯ and back, which sit at the band's ends with 48-px hit areas inside the safe area.

---

## 9. Shared core changes (they calm Mafia too)

| Core piece | Change | Effect in Mafia |
|---|---|---|
| `HoldButton` | Replace with `Button` + `ConfirmSheet` (two-choice sheet, 300-ms entry guard) | «Я ведучий — почати» and the destructive actions in Mafia become taps with a sheet |
| `deal.tsx` `RevealPad` | Replace with `OpenButton` (tap, 450-ms hand-over guard). `PassButton` keeps its arming rule | The Mafia deal loses «Утримуйте» |
| New `Dock` component | One primary plus an optional secondary, fixed height, safe-area aware, landscape column | Mafia screens stop inventing bottom areas |
| New `Band` component | Left slot (back / counter / meta), optional title, right slot (⋯ / connection) | The same status band in both games |
| `Toggle` | A real switch, no text inside, 48-px hit area | Mafia setup «Імена» |
| `Segmented` | Selected = paper outline plus a bold label, not a cream fill. Use only for 2–3 short options; otherwise a value row plus sheet | Mafia «Авто / Вручну» stops glowing |
| `ValueRow` (new) | «Label — value ›» → sheet | Mafia setup can adopt it later |
| Type tokens | Buttons and band titles in the text face, sentence case. A per-game display face via a token (`--face-display`: Sofia for Spy, Playfair for Mafia) | Mafia keeps Playfair for heroes, with calmer buttons |
| Accent rule | Document "the accent marks the primary action only" as a core rule; the per-game accent token stays (`--signal` orange / Mafia red) | Mafia's red is no longer used for small labels («ROLI РОЗДАНО», «НІЧ 1» eyebrows) |
| Connection status (new) | `ConnectionBadge` and `ConnectionSheet` in core, used by both games online (07 §8.3 covers Mafia) | Same calm status in online Mafia |
| `--redact` token | Remove | — |

Mafia's palette, art and «always night» stage are untouched.

---

## 10. Prototype and self-critique

Built as static HTML/CSS with the app's own subset fonts. Screenshots at 390 × 844 and 320 × 568 (13 screens each) and landscape 844 × 390 (4 screens), with automatic checks for page scrolling, horizontal overflow and targets under 44 px.

- **Iteration 1.** Calm, but generic. It read as a dark settings app with too little spy mood. The home had a fake «Справа № 014» line (decoration, which breaks rule 7). Small spaced capitals were everywhere (an AI tell). The results title collided with the folder tab. The placeholder QR looked broken.
- **Iteration 2.** Moved the wordmark into a folder with a functional "last time" line. Changed the tab marking to «Цілком таємно» (the counter was duplicated in the tab). Added static grain to folders only. Added the **stack of files** behind the deal folder. Fixed results spacing and the QR. Found: stack edges invisible (too close in tone); «5 хв» orphaned on a line; at 320 the home's secondary label wrapped; the lobby hid its settings row under the list.
- **Iteration 3.** The stack became offset edges (visible, reads as a pile of folders) and the tab notch was removed (it looked like a rendering glitch). The secondary label was shortened (now «Грати онлайн», the wording in 07). The lobby got its settings row above a self-scrolling list. Added the **time-up state** (the accent appears only now) and the **confirm sheet** that replaces the hold. Landscape: the round's audit line overlapped the timer, so it moved to a grid; the lobby went to two columns.
- **Remaining honest gaps.** The cover leaves a large empty area above the folder on tall phones. It is deliberate (thumb zone, calm), but some may read it as unfinished, so test with players. The tablet shots were taken without `scale.ts`, so they show a small column, which the app itself would not. The prototype is static: it has no real arming animation, no reduced-motion test and no screen-reader pass. Not tested on a real phone or a real iPhone notch. The online screens were aligned with `07-online.md` after it appeared (8-character code with copy and share instead of the QR placeholder, the admin role, «Показати», the guess inside the spy's card, no winner verdict, amber «нестабільний зв’язок»). The results screen first had a verdict title, then a «Найбільше голосів — Тарас» line. Both were removed: the first contradicts 07, and the second duplicated the tally and broke the 320 px fit.

## 11. Open questions for the owner

1. Light theme: should the library and editor follow the theme (proposed), or should all of Spy be dark?
2. Spy's guess offline: on a shared phone it would expose the spy, so it is proposed for online play only. Agree?
3. Should the cover keep its low anchoring on tall phones (thumb zone), or be centred? Test with players.
