# c · «Ризограф» (Risograph)

> Historical design record (written before the code moved to src/core and src/games/spy).

## Concept
The app is a party zine run off a risograph in two spot inks: fluorescent pink and riso green. Printed things are transparent and overprint. Where the two drums overlap they make a near-black, and that overprint is the ink the text is set in. Stuck-on things (the cover sticker, the peel-to-reveal sticker) are opaque paper with a hard shadow, and the second pass is always slightly off-register.

**Why green instead of riso blue.** Pink over blue overprints to violet, and with pink beside it that becomes the purple-to-pink "AI" palette. Pink and green are complements, so their overlap goes close to neutral (an olive-black on cream, an umber on black stock). That makes the overlap usable as a legible text ink instead of decoration, so the whole UI really is "two drums." Green on cream fails AA for small text (2.6:1), so green is used only for fills, dots and large display type. Text on both inks is always the dark `--on-drum`, at 5:1 or better.

## Tokens (`[data-theme]` on each row; `.insert` forces black stock)
| token | light | dark / insert | role |
|---|---|---|---|
| `--paper` | #F2EADA | #1C1A19 | paper stock |
| `--paper-shade` | #E6DBC4 | #292624 | shaded stock: name tags, role card, sticker liner |
| `--paper-lift` | #FBF6EC | #EDE4D1 | sticker paper (opaque) |
| `--drum-pink` | #FF48B0 | #F4509F | ink 1: action, selection, the slipped second pass |
| `--drum-green` | #00A95C | #1DAA67 | ink 2: reference (counts, halftone fields, «Як минулого разу») |
| `--overprint` | #2C302A | #4A3A2C | pink∩green; on light paper it is also `--key` |
| `--key` / `--key-soft` | overprint / #535A51 | white ink #E7DDC8 / #B5AD9D | type |
| `--on-drum` | #1E231E | #1A1715 | type printed on an ink block |
| `--sticker-shadow`, `--rule`, `--grain`, `--grain-o` | | | hard shadow, hairlines, static feTurbulence paper |
| `--misreg-x/-y` | 2px / −2px | same | how far the second pass slipped |
| `--cut-a/b/c` | | | uneven elliptical radii for the hand-cut look |
| `--melt-year` | 2014 | same | Climate Crisis `YEAR` for the timer |

## Fonts
- **Dela Gothic One** sets everything that is "poster": the logo, the player's name, the secret (location or «Ти шпигун»), «Ігор», stepper numbers and screen titles. Every Dela word gets the pink second pass (`text-shadow` offset), so the misregistration is one consistent rule rather than random decoration.
- **Commissioner Variable** (full axis files) is the text face: weight 460 on light paper, 520 on dark, with `FLAR` 60–100 on labels, buttons and the tagline. Flared terminals at size give a cut-paper edge, and the face stays plain at 16–17px.
- **Climate Crisis Variable** is used only for the timer digits. The display font is very wide, so minutes and seconds are stacked (06 / 42) to get digits ~110px tall (≈28vw) inside 390px.
- All three load the cyrillic and latin subsets. і ї є ’ « » № — were checked in the screenshots, with no fallback glyphs.

## The one grid break
On the cover, a round paper sticker «хтось із вас бреше» is slapped over the corner of «ГУН», rotated −12°, and hangs off the right edge of the screen, where the frame clips it. Everything else sits on the 20px gutter, and buttons and lists are never rotated.

## Signature elements
1. **Melting timer.** Climate Crisis `YEAR` is driven by elapsed time: `YEAR = 1979 + 61·√(elapsed/total)`, capped at 2040 because 2050 is too thin to read across a table. The square root front-loads the change so the table notices the melt early. The mock shows a 10-minute round at 06:42, which is YEAR 2014, mid-melt. The digits drip into a pink halftone puddle (real dot-size halftone in SVG).
2. **Peel-to-reveal.** The hold control is a pink sticker whose bottom-right corner peels back as you hold. The flap is the reflection of the cut-off corner across the fold line, computed exactly; it shows the cream back of the sticker with halftone shading at the curl and a hard shadow. The progress state is 56%. Underneath is only the dark liner with «ще трохи…», never the role. The element has `touch-callout:none; user-select:none; touch-action:manipulation`.

## Reveal screens
Screens 3–5 are a black-stock insert in both themes. On screens 4 and 5 the label, card, line count, line lengths (16/16 and 32/31 characters) and pink amount are identical. There are no per-role illustrations, because their shape would be a tell. The light is in the white-ink type, not in the surface.

## Known weaknesses
- Dela Gothic is wide. «Підводний» just fits at `calc(16cqw − 13px)` (≈50px at 390, 38px at 320). Longer names («Залізничний вокзал», «Колиба в Карпатах») need a JS fit-to-width step, or a line per word plus `overflow-wrap:anywhere`. Chrome's Ukrainian hyphenation can't be relied on.
- The handoff sticker is a large pink area on a dark screen. It is identical for every player, so it leaks nothing, but it is the brightest thing on the reveal screens. It could print as a 60% halftone if testing shows face-glow is a problem.
- The dark-theme overprint (umber) is stylised. Real riso inks barely show on black stock without a white underlay.
- The halftones are inline SVG circles (~330 KB of markup across both rows). In the app they should be one shared SVG `<pattern>`, or generated once into a cached image.
- At 320px, setup scrolls (the CTA stays pinned) and two-button docks wrap to two rows. No horizontal overflow was found, apart from the intentional sticker.
- The Dela «3» next to «з» read as «З з 6», so the counters use Commissioner. Watch for that pairing anywhere else Dela sets numerals next to Cyrillic.
