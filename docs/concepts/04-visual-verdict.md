# 04 — Visual verdict: A «Справа» · B «Нічний плакат» · C «Ризограф»

> Historical design record (written before the code moved to src/core and src/games/spy).

The three directions are A «Справа» (The Case File), B «Нічний плакат» (The Night Poster) and C «Ризограф» (The Risograph).

Reviewed 2026-11-28 by an independent critic. I opened every PNG and cropped the frames at full resolution. I also ran four checks of my own (Playwright and system Chrome, fonts embedded):
- a **squint test**: spy and civilian cards side by side, Gaussian-blurred;
- **pixel sampling** of background colour, grain and mean luminance;
- a **long-word fit test** in each display face at 390 and 320 px («Гірськолижний курорт» (ski resort), «Кам’янець-Подільський» (a city name), «Залізничний вокзал» (railway station), «Центр керування польотами» (mission control));
- a re-render of C at 320 px, because C shipped no 320 shot.

Fonts were weighed from `node_modules`. Tech limits come from `03-product-tech-v2.md`: no container queries, Safari 15 and Chrome 90 targets.

## 1. Scores (1–10)

| # | Criterion | A «Справа» | B «Нічний плакат» | C «Ризограф» |
|---|---|:-:|:-:|:-:|
| 1 | Does NOT look AI-generated / generic | 6 | **8** | 5 |
| 2 | Cool, unusual, memorable | 6 | **8** | **8** |
| 3 | Legible at 1–1.5 m in a dark room | 7 | **8** | 6 |
| 4 | Thumb ergonomics, clear primary action | **8** | **8** | 7 |
| 5 | Secrecy (spy = civilian at a glance) | **8** | 6 | 6 |
| 6 | Scales to dense/boring screens, 320 px, tablet | **8** | 7 | 6 |
| 7 | Implementation cost & performance | 5 | **9** | 6 |
| 8 | Ukrainian typography | 6 | **8** | 6 |
| 9 | Light theme | 7 | **8** | **8** |
| 10 | Emotional fit (fun, tension, warmth) | 7 | **8** | 7 |
| | **Total /100** | **68** | **78** | **65** |

## 2. Evidence behind the numbers

**A «Справа».** It is the most finished and the most product-ready of the three.
- *The concept is the first idea anyone has for "spy app"*: case file, folder tab, «№ 0427» in monospace, a red grunge rubber stamp. The research doc suggested it, so every generator would arrive at it too.
- *It carries two listed AI tells*: tiny, wide-tracked, grey ALL-CAPS labels («РЕЖИМ», «ГРАВЦІ», «ТАЙМЕР, ХВ» — MODE, PLAYERS, TIMER, MIN) and monospace used as "techy" decoration.
- *Science Gothic's Cyrillic causes problems*. Its Л and Д draw as Λ and Δ, and its З is the same shape as the digit 3. «ЗАЛИШИЛОСЯ» (REMAINING) reads "3АΛИШИΛОСЯ", and the counter «3 з 6» (3 of 6) reads as «3 3 6».
- *Fonts weigh 1.34 MB.* Rubik Dirt is 508 KB for a single stamp word, Science Gothic (full axes) 352 KB and Shantell Sans 336 KB.
- *Strengths*:
  - The «прочерк» (blank-line dash) line-fill makes the spy and civilian cards near-identical after blurring.
  - The duplicate in the editor gets a wavy spell-check underline, the clearest error affordance of the three.
  - The Martian Mono timer is the most legible.
  - The editor is calm.

**B «Нічний плакат».** It has the strongest identity for the least weight.
- *Weight*: fonts total 181 KB, of which the Cyrillic subsets are about 73 KB. No images.
- *Identity*: the «ШПИ / ГУН» poster logo (the app name «Шпигун», "Spy", split over two lines) with its snipe, the giant condensed names and the halftone Handjet timer would be recognisable with the logo covered.
- *Fit*: Sofia Sans Extra Condensed packs the most letters per line. Fitting «ГІРСЬКОЛИЖНИЙ» (SKI, as in ski resort) into the 288 px column at 320 px gives caps about **31 px** tall in B, against about 25 px in A (at `wdth` 50) and about 24 px in C.
- *Weaknesses I measured*:
  - **Silhouette leak.** «ТИ / ШПИГУН» (YOU / SPY) covers clearly less area than «ПІДВОДНИЙ / ЧОВЕН» (SUBMARINE). In the blurred squint test the spy card is visibly emptier, and its mean luminance is 51 against 58 (−11 %).
  - **Overflow.** At the mockup's fixed role size (84 px at 390, 69 px at 320), «ГІРСЬКОЛИЖНИЙ» is 1.43× the measure, and «ЗАЛІЗНИЧНИЙ» (RAILWAY) and «ПОДІЛЬСЬКИЙ» (from Kam’yanets-Podilskyi) are 1.19×.
  - **Grain lifts the black.** The night stock renders as ≈`#29251F` with noise σ≈12, not the `#17130F` token. The noise is light-only (its colour matrix offsets grey 0.55 at 0.62 alpha), so it brightens the black and mottles it.
  - **Handjet below about 20 px is mush**: the list indices 01–09 and the chip counts.
  - **Orange carries two meanings.** The duplicate row is a full fluoro bar, which also means "act here".
  - **Two-line uppercase button**: «ВСТАВИТИ / СПИСКОМ» (PASTE / AS LIST).
  - **Container units.** Sizing relies on `cqi` (not allowed by tech v2; Safari 16+).

**C «Ризограф».** It has the best single inventions and the noisiest system.
- *Inventions*: the peel sticker and the melting Climate Crisis timer are the most original ideas here.
- *AI-look problems*:
  - On black stock the hot pink `#F4509F` fills and outlines read as neon-on-black.
  - A pink offset "misregistration" shadow sits on every display word, an effect applied everywhere and a cousin of the glitch cliché.
  - Riso pink with green is a Dribbble trend.
  - «Нова гра» (New game, pink) and «Як минулого разу» (Same as last time, green) are two equal full-width CTAs.
- *Secrecy*: «Ти» (You) is short, the same leak as B. Both role cards also end in a large pink button, so the brightest thing in the dark room is the reveal screen.
- *Fit*: Dela Gothic is wide, so «Гірськолижний» is 1.36× the measure even in sentence case.
- *Timer*: stacking 06 / 42 breaks how people read a clock. The melt reduces legibility exactly when tension peaks.
- *Weight*: the halftones are 330 KB of inline SVG circles.
- *Light theme*: it is the most authentic riso.

**Shared by all three.** All three rely on JS fit-to-width that is not built yet.
- The rotated thing over the logo (stamp, snipe, sticker) is the same move three times.
- No direction showed tablet or desktop, a sheet, a dialog, a toast or a 100-row list.
- All three put names into grammatical cases: «Тільки для Олени» (For Olena only) and «Олено, не відпускай» (Olena, don't let go) in B, «Карта для Олени» (Card for Olena) in C. Applied to arbitrary user names («Ігор», «Марко», «Гравець 7» — Player 7) that will produce wrong forms.

## 3. Decision

**Winner: B «Нічний плакат», kept pure, plus two grafts from A redrawn in B's own material (ink rules).** No other hybrid.

1. B is the only direction whose look comes from the job itself. Huge condensed words exist because Ukrainian location names are long and the phone is read at arm's length, and one spot ink exists because there is one thing to do on each screen. That reasoning is what makes it read as designed by people, not generated.
2. It wins or ties on 8 of 10 criteria. It is the cheapest to build and the lightest to ship, which matters for "fast, light, all devices".
3. Its two real failures, the silhouette leak and the overflow, are fixed by one measured layout rule (improvements 1–2). A's «прочерк» is a rule line, and rules are already B's structural element, so the graft stays inside the concept.
4. A loses on originality and weight. C loses on noise, glow and secrecy. Neither failure can be fixed without becoming a different direction.
5. *Explicitly rejected*: «B system + A handwritten names». A second voice (marker handwriting) and 336 KB more fonts would make B's strongest element, the giant name, smaller and less legible.

## 4. Improvements B needs before implementation

1. **One slab template for both roles.**
   - Compute one size per deal from the location's longest word, and set «ТИ ШПИГУН» (YOU'RE THE SPY) at that same size and line count.
   - Fill the rest of any line with an ink rule (`--ink`, 0.14 em thick, vertically centred on the cap height) when more than 0.5 em is left. A line with no word becomes a full-width rule.
   - The hint below is always exactly 2 lines for both roles, padded with `min-height`.
   - **Acceptance test**: Playwright renders the card for every built-in location plus the spy card. The text-block bounding box must match within ±4 px and the mean luminance within ±5 %.
2. **Fit-to-width without container queries.**
   - `base = min(92px, 0.216 × columnWidth)`; `size = min(base, measure / widestWord × base)`, with the widest word found by `canvas.measureText` after `document.fonts.load('1000 80px "Sofia Sans Extra Condensed Variable"')`.
   - Floor 44 px. When the floor is hit, allow 3 lines.
   - Break only at spaces and real hyphens («Кам’янець-» / «Подільський»). `overflow-wrap:anywhere` only for user strings longer than 18 characters without a space.
   - For reference, «ГІРСЬКОЛИЖНИЙ» lands at about 59 px at 390 and about 48 px at 320.
   - Replace every `cqi` in the mockup with JS-set px or `clamp(…vw…)`.
3. **Kill «3 з 6».**
   - In every tested display face the Cyrillic з next to a digit reads as 3. Use «3/6» in Handjet at ≥ 24 px, with `aria-label="третій із шести"` ("third of six").
   - Drop the duplicate segment bar.
   - Above 12 players, use one continuous ruler with a tick every 5 (the timer ruler's language) instead of 60 slivers.
4. **Names always in the nominative.**
   - «Олена — тільки тобі» (Olena — for you only) instead of «Тільки для Олени».
   - «Не відпускай» (Don't let go) instead of «Олено, не відпускай».
   - «Далі: Ігор» (Next: Ihor) instead of «Далі — Ігорю» (the same with the name declined).
   - Declension of arbitrary names only if a library under 15 KB gzip passes the default roster; otherwise never.
5. **Reveal mechanics per tech v2.**
   - The pad is full width and 200–220 px tall, with its bottom edge 24 px plus `env(safe-area-inset-bottom)` above the home indicator. «ТРИМАЙ» (HOLD) is set at 96 px.
   - Ignore input for 400 ms after the cover appears; holding ≥ 150 ms shows the card.
   - While held, the card fills the upper 60 % and the pad stays under the thumb, relabelled «ВІДПУСТИ — СХОВАЄТЬСЯ» (LET GO TO HIDE). Release hides it instantly.
   - «Далі: Ігор» then appears **elsewhere and smaller**: a 48 px outline button top-right. The mockup's «СХОВАТИ І ПЕРЕДАТИ» (HIDE AND PASS) goes.
   - Drop the «0,3 с» (0.3 s) readout.
6. **Quieter progress fill.** Draw the pad's progress as fluoro *halftone*, a CSS `radial-gradient` dot pattern (6 px cell, about 50 % coverage) on a pseudo-element animated with `transform:scaleX`. It is on concept, about half the luminance of a solid orange block (less face glow) and costs nothing.
7. **Grain done cheaply and darkly.**
   - Replace the feTurbulence data-URI with a pre-rendered 128 px zero-mean noise PNG (≤ 5 KB, inline).
   - Use one `body::after` fixed layer with no blend mode, tuned to σ ≈ 3–4 levels and a mean shift ≤ 2/255. The night stock must measure ≤ `#1C1814`.
   - **No grain at all on screens 3–5.**
8. **Orange discipline.** At most one fluoro element per viewport, and fluoro means "act here" only.
   - Duplicates get A's wavy underline in fluoro under the word, plus «Повтор: уже є під №02» (Duplicate: already at No. 02) in ink at 15 px. Never a full orange row.
   - «Завершити раунд» (End round) becomes an ink-outline button with a 1 s hold that fills it in fluoro halftone (tech v2 requires the hold).
   - Toasts are ink-reversed slabs. «Скасувати» (Undo) is fluoro text at night and underlined ink by day, because fluoro on cream is 2.47:1.
9. **Number faces.**
   - Handjet only at ≥ 24 px, and subset it to `0–9 : / №` (about 3 KB).
   - List indices, chip counts and other small numerals use Geologica 500 with `tabular-nums`.
   - Timer weight never drops below 650. Do **not** drain the digits from 700 to 450; let the ruler drain.
   - In the last 60 s the ruler blinks at 1 Hz. Under reduced motion it turns hatched instead.
10. **A quiet print mode for dense screens** («Модулі» (Modules), «Редактор» (Editor), «Налаштування» (Settings), «Правила» (Rules), sheets, dialogs):
    - one condensed display word per screen (the title, ≤ 56 px);
    - rows in Geologica 17 px/450 at night and 400 by day, min 56 px tall, 1 px hairline separators, no boxes or cards;
    - section headers in Geologica `SHRP 100`, 700, 15 px, sentence case;
    - a sticky header with «24 локації» (24 locations) and a sticky dock, with the list padded by the dock height so nothing hides under it;
    - lists over 200 rows windowed (modules hold up to 1000).
11. **Button labels always on one line.**
    - Condensed caps at 22–24 px in 60 px buttons.
    - Two buttons share a row only if both labels are ≤ 10 characters at 320 px; otherwise stack them or demote one.
    - Editor dock: «+ ДОДАТИ» (+ ADD) as the fluoro primary, «Вставити списком» (Paste as list) as an ink-outline secondary in sentence-case Geologica 17 px (or move it to the «⋯» menu).
    - Boxes such as «Як минулого разу» grow in height. At 320 px its second line touches the border.
12. **States.**
    - *Focus-visible*: a 3 px outline, offset 2 px. Fluoro at night; **ink** by day, because fluoro on cream fails the 3:1 non-text rule.
    - *Pressed*: `translateY(2px)` and fill `#E24A08`.
    - *Disabled*: no fill, a 2 px dashed `--ink-half` border, `--ink-half` text and a reason line («Потрібно щонайменше 3 гравці» — At least 3 players needed). Never a 40 %-opacity orange smear.
    - *Errors*: always text plus underline, never colour alone.
    - *Toggles* carry «увімк./вимк.» (on/off) text.
13. **Theme seams.**
    - Reveal screens stay night stock in both themes.
    - Going from day stock into the reveal, cross-fade for 120 ms through the night stock, with no white flash, and switch the `theme-color` meta to the night stock.
    - The `--hairline` token (1.58:1) is decoration only. Control borders use `--ink` or `--ink-half`.
14. **Device sizes.**
    - App column `max-width: 480px`, centred on the grain "wall". Use `100dvh` with a `100vh` fallback.
    - Timer size `min(0.9 × column, 34vh)` so landscape phones and tablets keep it on screen.
    - On desktop the round screen may sit side by side (timer | actions) at ≥ 900 px. Everything else stays one column.
    - Hover styles only under `@media (hover:hover)`.
15. **Font loading.** Budget ≤ 120 KB total.
    - Ship Cyrillic plus a minimal Latin subset (digits and punctuation).
    - Preload the Sofia Sans Extra Condensed and Geologica Cyrillic files.
    - `font-display: block` for the display face on the reveal screens. A fallback-font frame would change the silhouette and the fit, so the fit runs only after the fonts have loaded.
16. **Spy copy parity.** The spy's small line matches the civilian's in length and structure: «Модуль «Пригоди»» (Module "Adventures") plus a 2-line hint. For example: «Тема: Пригоди» (Theme: Adventures) / «Слухай уважно, не видай себе — і вгадай локацію.» (Listen closely, don't give yourself away, and guess the location.)

## 5. What to steal (max 3) and what must NOT be stolen

**Steal**
1. **A's «прочерк» line-fill** on the role card, redrawn as B's ink rule (improvement 1).
2. **A's wavy "spell-check" underline** for duplicates and validation errors (improvement 8).
3. **Two microcopy patterns from C**:
   - the next-player preview «Далі: Ігор»;
   - range and limit hints in setup («від 3 до 60» — from 3 to 60, «на шістьох — до двох шпигунів» — with six players, up to two spies), plus the count in the deal button («Роздати ролі · 6 карт» — Deal roles · 6 cards).

**Must NOT steal**
- A's Rubik Dirt grunge stamp, folder tabs, «№ 0427» case numbers or Science Gothic (Λ/Δ Cyrillic, З≈3).
- A's handwritten Shantell names.
- A's tiny wide-tracked grey caps labels and its decorative monospace.
- C's pink and green, its misregistration shadow on every word, the peel sticker, and the melting or stacked timer. Each is a second signature that would compete with the halftone timer and the giant words.
- C's twin full-width CTAs.

## 6. Risks

- **Shouting fatigue.** Condensed caps and orange can wear people out over a 3-hour evening. Improvement 10 (quiet print mode) is not optional. Test a full 10-round session on a real phone at 20 % brightness.
- **Becoming a template.** "Brutalist poster + orange" is a known 2024–26 web trend. B stays human only through its specific choices: the halftone timer, the hand-set snipe and real Ukrainian copy. If any of those is cut, it turns generic.
- **Handjet at a distance.** The dot digits are untested on a real screen at 1.5 m. Check «11:11», «08:08» and «01:00» on two phones. If they fail, the fallback is Sofia Sans Extra Condensed 1000 with tabular figures, keeping the ruler.
- **Silhouette equalisation is new code.** It needs the automated luminance and bounding-box test in improvement 1, including 3-line locations and user-entered nonsense strings.
- **Orange glow.** `#FF5B14` fills on menu screens are bright in a dark room. They are banned on screens 3–5, and the hold fill is halftone only.
- **Unproven screens.** The direction has not been shown on sheets, dialogs, toasts, settings, rules, a 100-row editor, tablet or desktop. Before coding, run one more mockup round for B with exactly those screens at 320, 390 and 1280 px, in both themes, applying improvements 1–16.
