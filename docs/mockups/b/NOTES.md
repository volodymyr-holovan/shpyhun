# b — «Нічний плакат» (Night poster)

> Historical design record (written before the code moved to src/core and src/games/spy).

## Concept
The app is a poster pasted on a wall at night, screen-printed in two inks on a single paper stock. Typography does the work that icons and cards usually do: giant condensed words name every screen and action, rules and a strict margin hold the listing together, and numbers are set big in halftone dots. The night theme is cream ink on black stock. The day theme is black ink on cream stock. Fluorescent orange is the one spot ink, and it always means "act here" or "look here".

## Tokens (named after the print process)
| token | night | day | role |
|---|---|---|---|
| `--stock` | `#17130F` | `#ECE5D3` | paper / wall, the ground |
| `--ink` | `#EAE2CF` | `#1A1611` | main printing ink (14.3:1 / 15:1) |
| `--ink-half` | `#A89E8C` | `#5B5247` | half-tone ink for secondary text (7:1 / 6:1) |
| `--hairline` | `#3E372E` | `#C3B9A4` | thin rules, decorative only |
| `--fluoro` | `#FF5B14` | `#FF5B14` | the spot ink: primary action, progress, duplicate warning, the snipe |
| `--on-fluoro` | `#17130F` | `#1A1611` | type overprinted on fluoro (5.9:1) |
| `--grain` | static SVG noise | static SVG noise | plaster or paper tooth, baked alpha, no blend mode |
| `--text-wght` | 450 | 400 | text is heavier at night |
| `--face-poster` / `--face-text` / `--face-dots` | | | the three faces |
| `--pad`, `--rule` | 20px (16px under 360px), 1px | | margin and hairline |

Screen-local: `--logo` (logo size), `--p` (hold progress), `--left` (time left on the ruler).

**Why orange, not yellow:** `#FF5B14` reaches 5.9:1 both as text on the black stock and as a fill under black ink, so one ink works in both themes. Signal yellow would vanish on cream (1.2:1) and is about twice as luminous, which is more glow in a dark room. Orange is also the classic riso and fly-poster fluoro, and it carries no flag connotation. In the day theme orange is never used for text (2.5:1 on cream). It only appears as a fill with an ink outline.

## Fonts
- **Sofia Sans Extra Condensed Variable**, wght 850–1000, tracking −0.005 to −0.012em, uppercase. Used for every big word: logo, titles, buttons, names, location. It is condensed enough that «НАЛАШТУВАННЯ» and «ПІДВОДНИЙ» fit at 320px. Sizes use `cqi` so they fit the phone width.
- **Geologica Variable**, `SHRP 0` for running text (16–18px), `SHRP 100` at 700 weight for the small sentence-case field headers. This replaces the usual tiny all-caps labels.
- **Handjet Variable**, `ELSH 8` (round elements), `ELGR 1`, wght 600–700. Used for every number: counters, steppers, chip counts, list indices and the timer. ELSH 16 draws hearts and ELSH 13 draws stars, so both were rejected.
- Smoke test passed: і ї є ґ ’ « » № all render in all three faces. No fallback glyphs were seen in the screenshots.

## The one grid break
On «Головна» (Home), a torn fluoro **snipe** reading «Хтось тут бреше» is pasted at −6° across the foot of «ГУН» and runs off the right edge, like a "sold out" strip on a gig poster. Everything else sits on the 20px margin and the rules.

## Signature element
The **halftone timer**: «06:42» set in Handjet round dots, filling the width (about 135px digits at 390px), with two orange colon dots and a minute ruler underneath (0–8, the remaining time as a fluoro bar). It reads from across a table. In the build, each element's weight should drain from 700 to 450 as the round runs down, so the print "fades". In the last minute the ruler starts to blink once per second, and that is the only motion on the screen.

## Reveal screens (3–5)
They stay on the night stock in both themes. Hold-to-reveal uses a 212px pad with a progress fill. Screens 4 and 5 come from one template. The label «Тільки для Олени · 3 з 6», «Твоя картка», the two-line word at the same size, «Модуль «Пригоди»», a two-line hint and an outline button are identical on both. Neither screen uses a fluoro fill, so neither glows.

## 320px check
Open `index.html#w320`: a `:target` rule narrows every frame to 320px. A Playwright script checked every text box against its frame and found no overflow at either width (`shot-320.png`).

## Known weaknesses
- The role word has a fixed size here. The real app has to pick one size per location, by its longest word, and give the spy text that same size. Even then «Ти шпигун» has fewer letters than most locations. The fixed two-line block hides the difference but does not remove it.
- «Підготовка» (Setup) fills all 844px. On short phones (320×568) the timer row scrolls under the sticky «Роздати ролі».
- «Завершити раунд» is loud fluoro and needs a confirm step or a hold to avoid ending a round by accident.
- The hold pad's progress edge cuts through «ТРИМАЙ». This is intentional, but some people may find it busy.
- The Handjet dot texture goes muddy below about 17px, so it is not used for numbers smaller than that.
- The dev server at :5173 went down during the last iterations. The final screenshots came from system Chrome via Playwright, with the same files served to the page by request routing. The page only needs the server root to reach `/node_modules/@fontsource…` fonts.
