# Direction a — «Справа» (The case file)

> Historical design record (written before the code moved to src/core and src/games/spy).

## Concept
A case file lies on a kitchen table at night: the table is dark (warm ink), and everything on it is paper: a folder with a tab, cards, one red stamp, pencil marks and names written by hand. Whatever is selected or primary always lands as a paper card, secondary things stay cardboard, and red means only "spy / error". The role is shown on a dark carbon-copy card: it is not the screen that glows, only the letters, which is why screens 03–05 are the same in both themes.

## Tokens (named after materials)
Raw materials: `--ink-night #15120F` (table), `--ink-carbon #1C1814` (carbon copy), `--ink-board #221D18` / `--ink-board-edge #3B342C` (folder cardboard), `--paper #EAE3D2`, `--paper-dim #CFC7B4` (correction-tape strip), `--graphite #A39C8F` / `--graphite-deep #5C564C` (pencil), `--stamp-hot #E8432A` / `--stamp-deep #B3341D` (rubber stamp).
Role tokens (`[data-theme]`): `--table`, `--board`, `--board-edge`, `--print` (text), `--pencil` (secondary), `--rule`, `--card` / `--card-print` (paper card: the primary action or the selection), `--stamp`, `--well`, `--grain-o`. For `.is-night` (screens 03–05), `--carbon`, `--carbon-edge`, `--tape`, `--tape-print` are added.
The light theme is the same case file under a lamp: the table becomes paper, the card becomes a black strip with paper letters, and the stamp darkens to `#B3341D` so that small error text has AA contrast (4.9:1).
Contrast: pencil on the table 6.6:1, stamp on the table 4.7:1, pencil on light 5.4:1.

## Fonts
- **Science Gothic Variable**: headings and labels in wide "agency" small caps (`wdth` 125–200). In the secret, the same face works both narrow (`wdth` 50) and wide (`wdth` 124), so a single axis both lets long Ukrainian words fit and gives the lines equal length.
- **Arsenal**: text, 16–19 px. A warm humanist grotesque by a Ukrainian designer; it reads well in the dark.
- **Martian Mono Variable**: the timer (`wdth` 75, 124 px ≈ 32vw), case numbers, counters.
- **Shantell Sans Variable**: player names (`INFM` 55–60, `BNCE` 35–40), because names should look written in by hand.
- **Rubik Dirt**: only the single «ШПИГУН» (SPY) stamp on Home.
All fonts are local: woff2 Cyrillic + Latin. Checked with the string «Ґанок, їжак, єнот, Іван, пам’ять — «№7»»; there is no fallback font anywhere.

## Grid break (one)
The red «ШПИГУН» stamp on the cover is rotated −4.5° and runs past the right edge of the folder. Everything else is left-aligned with 16/20 px margins.

## Signature element
**The correction strip and the blank line.** On the hand-over screen, the hold button is a strip of paper correction tape. While you hold your finger down, it is erased from left to right with a torn edge, and the label changes colour exactly at the erase line.
On the role card, the secret always occupies the same two-line rectangle. Each line is stretched to the full width with the `wdth` axis, and if a word is too short even at `wdth` 125, the rest of the line is filled with a **blank line**, as on paper forms («ТИ ———— / ШПИГУН»).
So the silhouettes of a civilian and the spy are identical: the same shape, brightness and colour, with no red.
Rule for production: choose the font size for the longest line at `wdth` 50, fit the other lines within 50–125, and fill any remainder over 0.6 em with the blank line.

## Why 03–05 are dark in both themes
In a dark room a white card lights up the face and is visible from the side. So the reveal is always carbon copy: a dark background with only the letters and the button outline light, and no solid light areas.

## Known weaknesses
- The Cyrillic «з» in «3 з 6» (3 of 6) looks like the digit 3. It is separated by size, weight and colour, but it is better to test the format «Олена · 3/6» or «третя з шести» (third of six).
- The line fitting of the secret was tuned by hand in the mockup; the app needs a small JS measurement (measure the line width once per deal). Names of three or more words may need a third line, and then the spy needs three lines too.
- The Rubik Dirt texture on the stamp is on the edge of "fake vintage". It stays only because it is the single textured object.
- The light theme is warm and papery, so it risks sliding into the "cream editorial" template. The heavy black cards and wide grotesques save it, but the palette should be checked on a real screen in daylight.
- At 320 px the modules wrap to a third line, and the timer on setup goes under the dock (the screen scrolls). The «Завершити раунд» (End round) and «Сховати і передати далі» (Hide and pass on) buttons wrap to two lines within 64 px.
- The large names on the hand-over screen scale with width (`30cqi`). Very long names («Олександра-Марія») need a separate shrink rule.

## Files
`index.html` is the single static file. `shot.png`: both themes, 390 px. `shot-dark.png` / `shot-light.png`: the themes separately. `shot-320.png`: the 320 px width check, no overflow.
