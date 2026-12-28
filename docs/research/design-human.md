# Design research: human-made, not AI-styled (Spyfall, one phone, Ukrainian UI)

> Historical design record (written before the code moved to src/core and src/games/spy).

Researched 2026-11-27. These are practitioner opinions (design blogs, lint catalogs, one data study), not formal research. Font coverage was checked against live Google Fonts and Fontsource metadata.

**The core finding.** A design looks AI-made when it keeps the *defaults*: Tailwind indigo, shadcn/ui left unchanged, Inter, Lucide icons, `rounded-2xl shadow-lg p-6`, centered stacks. Any one of these is fine. Several together read as "nobody decided anything." Adrian Krebs scored 1,590 Show HN sites: 22% used 4+ AI patterns and 32% used 2–3. The fix every source gives is to make deliberate, project-specific choices and to apply "one" strong move rather than ten weak ones. The test: *"I chose this because [reason specific to this game]"*.

---

## 1. AI tells to avoid

**Color and effects**
- Indigo/violet primaries: `#6366f1`, `#8b5cf6`, `#7c3aed`, and the "AI default" `linear-gradient(135deg,#667eea,#764ba2)`. Purple CTAs, purple-to-blue or purple-to-pink heroes.
- Gradients on nearly everything: every gradient at 135deg, gradient text on headings or numbers, rainbow and animated borders.
- Dark mode used as the "cool" default with neon accents: cyan-on-black, aurora/radial glow blobs behind content, colored `box-shadow: 0 0 80px rgba(120,80,200,.6)`, neon `text-shadow`.
- Glassmorphism and liquid glass (`backdrop-filter: blur(20px)`) on every panel. Creative Boom's 2026 survey lists it among the trends creatives are most tired of.
- Neon palettes with no priority, where 3+ saturated hues compete at equal volume.
- Pure `#000` backgrounds with mid-grey, low-contrast body text and ALL-CAPS section labels.
- Status dots and colored left or top "side-tab" stripes on cards that encode nothing. Impeccable calls the side-tab the most recognizable tell.

**Typography**
- Inter everywhere, or Roboto, Open Sans, Lato, Montserrat, Arial, Geist. One font for everything.
- The newer "AI-distinctive" picks are now tells too: **Space Grotesk, Instrument Serif, Geist, Syne, Fraunces** (Krebs lists the first three as common LLM pairings; Gigazine's summary of his data puts this font group at 15.8% of sites). Syne is singled out as the most overused "distinctive" display face.
- A serif italic or recolored "accent word" inside an otherwise sans hero.
- The "calm editorial" autopilot: cream background, huge serif, terracotta/olive accents, airy spacing.
- Monospace used as "techy" shorthand. Flat hierarchy where sizes are too close (keep at least a 1.25 ratio between steps). Everything at weight 400–500. Wide tracking on body text. Title Case everywhere.

**Layout and components**
- A centered hero stack with an eyebrow pill badge above the H1 and two equal CTAs.
- Three or six identical cards, each with a rounded-square icon tile on top. Bento grids, which Creative Boom says are now a cliché.
- Cards nested inside cards, a card wrapped around everything, and one radius (12px) and one padding value everywhere ("monotonous spacing").
- Numbered "1-2-3" step rows, stat banners ("10,000+ users"), `<hr>` between every section, everything centered.
- Emoji used as icons (navigation, bullets, headers). Sparkle, rocket and fire emoji. Mixed icon styles. Raw Lucide straight from shadcn.
- Abstract shape-assembled illustrations, blob heroes, stock people.

**Motion**
- A fade-up on every element with identical timing, or nothing moves at all.
- Endlessly pulsing dots, marquees, blinking cursors, parallax everywhere. 600ms routine transitions. Animating width or height.

**Copy**
- Copy that would fit any product: "Unlock / Empower / Transform your…", throat-clearing intros, round fake numbers, "John Doe".
- Em-dash overuse and aphoristic cadence ("Not X. Y.").

**Spy-genre clichés (my synthesis, same logic):** the 🕵️ emoji or a fedora-and-trenchcoat silhouette as the logo, Matrix-green terminal text, glitch effects on every heading, dark navy and gold "luxury", or an Among Us look-alike.

---

## 2. Human-made techniques, each with a how-to for this app

Pick **one concept and commit to it**. A suggested direction is *"a case file on a kitchen table at night"*: paper cards, a rubber stamp, a typewritten line, redaction bars and handwritten player names. Name every token after the concept (`--ink`, `--paper`, `--stamp`, `--pencil`), not after a color.

- **Typography with an opinion.** Use one expressive display face, one sober text face, and one mono or tabular face for numbers. *How:* make the location name or role 56–96px (`clamp()`) against 17–18px body text. Use tight tracking (−0.01 to −0.03em) on big display text and +0.06em on small-caps labels only. Use at least three distinct weights.
- **Limited, non-default palette.** Use one dominant color, one sharp accent and neutrals derived from the dominant. *How:* warm tinted ink (≈`#15120F`), paper off-white (≈`#EAE3D2`) and a single stamp red-orange (≈`#E8432A`) or signal yellow. No purple, indigo or cyan. Every semantic color must mean one thing (for example, red = spy or danger only).
- **Break the grid once, on purpose.** *How:* left-align headings. Rotate the "ЦІЛКОМ ТАЄМНО" stamp −4° so it overlaps a card edge. Give each player card a seeded rotation of ±1.5° so cards look dealt. Keep the rest aligned so the one break reads as intent.
- **Vary shape by role.** *How:* paper cards get 2–4px radius, buttons 10px or pill, sheets 20px+. Use hard offset shadows (`4px 4px 0 var(--ink)`) or none. Avoid blurry soft shadows on everything.
- **Texture and grain, subtle.** *How:* a static SVG `feTurbulence` noise layer (`fractalNoise`, baseFrequency ≈0.65–0.9, numOctaves 3, `stitchTiles='stitch'`) as a fixed `::before` overlay at 3–8% opacity with `pointer-events:none`. Put paper texture on cards only. Don't animate the grain, because it costs battery and blend modes render differently in WebKit and Blink.
- **Hand-drawn marks.** NN/g lists variable line weight, shapes that don't quite close, slight misalignment and imperfect fills as human signals. *How:* draw a few SVG circles, underlines, arrows and cross-outs with uneven strokes. Draw them on with `stroke-dashoffset` when the vote result appears, for example circling the accused player's name.
- **Real, specific content.** This is the strongest human signal across sources. *How:* locations a Ukrainian group recognizes ("Нічний потяг Інтерсіті", "Привоз", "Колиба в Карпатах", "Маршрутка"), each with its own small illustration in one consistent style. No stock images, no emoji.
- **Microcopy with voice.** Define three adjectives (say: лукавий / теплий / короткий, i.e. sly, warm, brief). Be playful at low-stakes moments (handoff, results, empty states) and plain at rules and errors (CareerFoundry: "don't mistake charm for effectiveness"). *How:* "Передай телефон Олі. Решта — відверніться." / "Тримай, щоб підглянути" / "Час вийшов. Хто брехав?". Use the ’ (U+2019) apostrophe: "пам’ять", "з’ясуйте".
- **Imperfection with restraint.** *How:* keep it to one hand-made layer (stamp, scribble or handwritten names). Everything functional stays crisp and aligned. NN/g warns that fake warmth erodes trust if execution is sloppy.
- **Motion with personality, only at key beats.** *How:* routine motion at 120–200ms ease-out. Spring overshoot only for the stamp slam, the card flip on reveal and the result. Deal cards with a 40ms stagger. Animate `transform` and `opacity` only, and honor `prefers-reduced-motion`. Sources disagree on bounce: Impeccable calls elastic easing dated, while others allow it for playful success moments. So use it at 1–2 moments, never globally.
- **Tactile, physical metaphors.** *How:* press-and-hold to "lift the card" with a fill progress ring. On press, buttons sink (`translateY(2px)` and the shadow shrinks). Use short sound effects (paper slide, stamp thud, timer tick). Swiping the folder closed hides the role.
- **One memorable element.** Refero recommends one signature detail over many effects. *How:* candidates are a timer whose digits melt as time runs out (Climate Crisis `YEAR` axis), or a redaction bar that wipes off the secret word.
- **Litmus tests before shipping.** Cover the logo: could this screen belong to any app? Would it work for a coffee shop? Does cutting 30% of the copy improve it? If the answer is yes, it is still generic.

---

## 3. Party-game mobile specifics

**Pass-and-play flow**
- **Handoff screen.** Show it between every reveal: the next player's name huge ("Передай: МАРКО"). The secret must never be on screen while the phone is in transit. Auto-advance after viewing (as on imposter-games.pages.dev).
- **Hold-to-reveal.** Imposter Land uses it to prevent accidental taps. Use a 400–700ms hold with visible progress. Hide the secret on release. Disable the iOS long-press callout and selection on that element: `-webkit-touch-callout:none; user-select:none; touch-action:manipulation`.
- **Leak-proof reveal (critical).** The spy and civilian screens must look identical at a glance: same layout, background, brightness, text length and timing. A red flash or a different screen glow tells neighbors who the spy is. The imposter guide notes that an unusually long look is itself a tell.
- **Keep reveal screens dark.** In a dark room a bright white card lights up the player's face and is visible from the side. Put the light in the text, not the surface.

**Touch and ergonomics**
- **Target size.** Make targets at least 1×1cm physical (NN/g; fingertip 1.6–2cm, thumb ≈2.5cm), with at least 2mm between targets. Make them bigger when people are moving or distracted, which is the case at a party. In practice, primary buttons are full-width and 56–64px tall. Never put a critical action as a lone top-corner icon.
- **One-handed use.** Primary actions sit in the bottom third (the thumb zone). Leave room above the home indicator with `env(safe-area-inset-bottom)`. Use `100dvh`, not `100vh`. Stay portrait only. Keep swipe gestures away from screen edges, where they conflict with the iOS back swipe.

**Readability**
- **Arm's length and table distance.** Shared screens (timer, voting, results) should read from 1–1.5m. Make timer digits ≥25–30vw with tabular figures and heavy weight. Show one idea per screen, following Jackbox's art team, who ask which element draws the eye first and whether anything competes.
- **Dark room.**
  - Background: use a tinted near-black (≈`#121212` or a warm equivalent), not `#000`. Pure black makes shadows invisible and smears on OLED.
  - Text: off-white or ≈90% white rather than pure white, which causes halation (worse with astigmatism).
  - Accents: keep the hue but deepen or slightly desaturate them, and avoid large blocks of bright color.
  - Type: use bolder weights in dark mode and no thin weights. Keep at least 4.5:1 contrast for text and controls.

**Speed and device behavior**
- **Quick setup.** Use a stepper for player count instead of the keyboard. Remember player names and the last settings in `localStorage`. Default to the standard round length and allow one-tap "Ще раунд". Going from launch to first reveal should take three taps or fewer.
- **Device APIs.**
  - Screen Wake Lock (`navigator.wakeLock`) keeps the screen on during the timer. It is supported on iOS Safari 16.4+ and Android Chrome.
  - The Vibration API is **not supported on iOS Safari**. Never rely on haptics alone; pair them with sound and a visual cue.
- **Ukrainian text.**
  - Set `<html lang="uk">` so localized glyph forms and hyphenation apply.
  - Ukrainian words run long ("Голосування", "Перезапустити"). Budget button widths, or use a condensed display face, and test at 320px width.

---

## 4. Font candidates (Cyrillic verified)

**How this was verified.** I read each family's Google Fonts metadata (`fonts.google.com/metadata/fonts/<Family>`), which lists actual codepoint coverage and the language list. Every font marked ✅ has `uk_Cyrl` support and contains Ґ ґ Є є І і Ї ї plus ’ « » №. Fontsource lists `cyrillic` for each and its license as OFL-1.1, and the npm packages exist (v5.3.x).

**Warning: a "cyrillic" subset does not guarantee Ukrainian.**
- **Jost** has a `cyrillic` subset but **no і ї є ґ**.
- **Pixelify Sans** has no capital **І**.
- **Alumni Sans** has no **Ґ ґ**.
- **Train One** and **Rampart One** have no Ukrainian letters.
- Many fonts lack U+02BC ʼ (Manrope, Wix Madefor, Rubik Mono One, Neucha, Days One, Kelly Slab, Forum, Anonymous Pro). Use ’ U+2019 in strings.
- **No Cyrillic at all** (don't use): Space Grotesk, Fraunces, Syne, Bricolage Grotesque, Instrument Serif, Bungee, Bebas Neue, Anton, Archivo Black, Lilita One, Host Grotesk, Kode Mono, Grandstander, Space Mono, Azeret Mono, Special Elite, Courier Prime, Cutive Mono, Mozilla Headline.

### Display

| Font | npm | Character / use | Notes |
|---|---|---|---|
| **Science Gothic** ✅ | `@fontsource-variable/science-gothic` | Bank-Gothic lineage, wide "agency" caps. Axes: `wdth` 50–200, `CTRS` contrast 0–85, `slnt`, `wght` 100–900 | Added to Google Fonts in 2025, so still fresh. Strong spy or dossier headers |
| **Sofia Sans Extra Condensed** ✅ | `@fontsource-variable/sofia-sans-extra-condensed` | Tall, condensed, `wght` 1–1000. Cyrillic by Bulgarian studio Lettersoup | Fits long Ukrainian words at huge sizes (location and role names) |
| **Tektur** ✅ | `@fontsource-variable/tektur` | Angular, gadget/HUD feel without glitch clichés. `wdth` 75–100, `wght` 400–900 | Good for headings and buttons |
| **Dela Gothic One** ✅ | `@fontsource/dela-gothic-one` | Heavy blocky gothic, single weight 400 | Punchy titles and the logo |
| **Oi** ✅ | `@fontsource/oi` | Ultra-fat, comic, single weight | Logo or a single word only |
| **Climate Crisis** ✅ | `@fontsource-variable/climate-crisis` | `YEAR` axis 1979–2050 makes letters melt | Signature element: animate the timer or "Час вийшов" from 1979 toward 2050 |
| **Rubik Dirt / Burned / Marker Hatch / Spray Paint** ✅ | `@fontsource/rubik-dirt` and the others | Texture built into the glyphs | The "ШПИГУН" or "ТАЄМНО" stamp only, never body text |
| **Handjet** ✅ | `@fontsource-variable/handjet` | Modular dot-matrix. `ELSH` element shape 0–16, `ELGR` grid 1–2, `wght` | Timer, codes, scoreboard |
| **Unbounded** ✅ | `@fontsource-variable/unbounded` | Wide, rounded geometric, `wght` 200–900 | Fine, but already popular (GF popularity rank ≈167) and common on UA/crypto landing pages. Pick it only with a strong concept |

### Text and UI

| Font | npm | Character / use | Notes |
|---|---|---|---|
| **Arsenal** ✅ | `@fontsource/arsenal` | Warm humanist sans by Ukrainian designer Andrij Shevchenko. 400/700 plus italics | Static. Load only `cyrillic-400.css`, `cyrillic-700.css` and the latin equivalents |
| **Geologica** ✅ | `@fontsource-variable/geologica` | Grotesk with `SHRP` sharpness 0–100 and `CRSV` cursive axes | One family covers both text (SHRP 0) and display (SHRP 100) |
| **Commissioner** ✅ | `@fontsource-variable/commissioner` | `FLAR` flare 0–100 and `VOLM` volume axes | Plain at small sizes, flared at large sizes |
| **Ysabeau / Ysabeau Office** ✅ | `@fontsource-variable/ysabeau-office` | Garamond-flavoured humanist sans | Rules text with a literary tone |
| **Piazzolla** ✅ | `@fontsource-variable/piazzolla` | Compact serif with personality, `opsz` 8–30 | "Dossier" body text and rules. Literata is the safer alternative |
| **Martian Mono** ✅ | `@fontsource-variable/martian-mono` | Mono, `wdth` 75–112.5 | Timer digits and case numbers ("СПРАВА №07") |
| **Shantell Sans** ✅ | `@fontsource-variable/shantell-sans` | Marker handwriting. Axes `INFM` informality, `BNCE` bounce, `SPAC`. Cyrillic by Anya Danilova | Handwritten player names and notes. Better than the overused Caveat (rank ≈87) |

**Avoid as defaults:** Golos Text and PT Mono/Sans/Serif are from ParaType, a Moscow foundry, which a Ukrainian audience may notice. Onest and Manrope are fine but generic, and Manrope is very common (rank ≈27).

**Distinctive pairings**
1. **"Case file"** *(recommended)*: Science Gothic (wide caps headers) + Arsenal (text) + Martian Mono (timer/numbers) + Rubik Dirt (one stamp) + Shantell Sans (handwritten names).
2. **"Street poster"**: Sofia Sans Extra Condensed 900 (giant words) + Geologica (text, SHRP 0) + Handjet (timer). Loud and high contrast, which suits a dark room.
3. **"Comic night"**: Dela Gothic One or Oi (logo and titles) + Commissioner (text, FLAR up on headings) + Climate Crisis (melting timer only).

**Fontsource usage**
- Variable packages expose the family as `"<Name> Variable"`, for example `font-family: "Geologica Variable"`.
- Custom axes need `import '@fontsource-variable/geologica/full.css'` (or the per-axis `shrp.css`) plus `font-variation-settings: "SHRP" 60`.
- Use one import per font; mixing several axis files isn't supported.
- With static packages, import only the subsets you need (`@fontsource/arsenal/cyrillic-400.css`).
- Smoke-test every face with "Ґанок, їжак, єнот, Іван, пам’ять — «№7»".

---

## Checked again, 2026-12-28

Read after the redesign (concept 12): supercharge.design «60+ signs of AI slop in UI design», Kosta Canatselis «Spot the slop», the pixelslop pattern catalogue 0.3.8. Again opinions of practitioners. What they add to §1, and how the app of 1.8 stands:

| Sign | The app |
|---|---|
| Cream or beige ground under everything, now as common as the indigo gradient | no: a colour of its own fills each game |
| A thick coloured stripe on one side of a card («the most recognizable») | none |
| Decorative pills, dots and badges that say nothing | none: who is away is said in words; the one small dot marks a warning under a field |
| Bouncy easing on buttons and switches | the switch in the settings did it: it now slides plainly. The slight overshoot stays where a card or a bird lands |
| The same fade on everything, things that move while nothing happens | no idle animation; motion follows a tap or a change of the game |
| An arrow on every button, a row of equal buttons without a main one | no arrows; one yolk-yellow button a screen |
| A heading and a line under it that says the same | none left after 1.6 |
| «Not X, but Y», a dash in every sentence, words that fit any product | no slogans at all; dashes only where Ukrainian grammar wants one («Дон — один із мафії») |
| Only the happy path is designed | no network, a lost room, a wrong code, damaged data, no space, an empty library: each has its screen, and the layout sweep draws them |
| One screen that shows every control at once | the setup is said in clauses, each opens its own sheet |

Rule for later work: a new screen is read against this table and §1 before it is shown.

## 5. Sources (read)

- Fountain Institute, 7 signs of vibe-coded UI: https://www.thefountaininstitute.com/blog/signs-vibe-coded-ui
- Laith0003 ux-skill, Anti-AI-slop ban list: https://github.com/Laith0003/ux-skill/wiki/Anti-AI-slop-ban-list
- Refero skill, anti-AI-slop reference: https://raw.githubusercontent.com/referodesign/refero_skill/f78b4eccf112d7a179b92afeafdd7e8684560ac2/references/anti-ai-slop.md
- Impeccable (pbakaus) anti-patterns catalog: https://2cd2d50e.impeccable-2rv.pages.dev/anti-patterns
- Botmonster, Impeccable's 59 tells: https://botmonster.com/web-dev/impeccable-design-detector-rules-59-ai-design-tells/
- Adrian Krebs, scoring Show HN for AI design patterns: https://adriankrebs.ch/blog/design-slop/
- Gigazine summary of Krebs (percentages per pattern): https://gigazine.net/gsc_news/en/20260423-design-slop
- Kosta Canatselis, Spot the slop: https://world.hey.com/kostac/spot-the-slop-a-ui-designer-s-guide-to-fixing-ai-defaults-4c448c9c
- 21st.dev, website not look AI-generated: https://21st.dev/blog/website-not-look-ai-generated
- NN/g, handmade designs: https://www.nngroup.com/articles/handmade-designs/
- Creative Boom, 10 trends creatives are over in 2026: https://creativeboom.com/insight/10-trends-creatives-are-so-over-in-2026/
- CareerFoundry, microcopy: https://careerfoundry.com/en/blog/ux-design/what-is-microcopy-ux
- CSS-Tricks, grainy gradients: https://css-tricks.com/grainy-gradients/
- NN/g, touch target size: https://www.nngroup.com/articles/touch-target-size/
- Imposter one-phone guide: https://imposter-games.pages.dev/one-phone
- Imposter Land (hold-to-reveal): https://highvid.github.io/imposter-land/
- Jackbox, PP10 art behind the scenes: https://jackboxgames.com/blog/behind-the-scenes-of-pp10-art
- Smashing, inclusive dark mode (2025): https://smashingmagazine.com/2025/04/inclusive-dark-mode-designing-accessible-dark-themes/
- Superhuman, delightful dark themes: https://blog.superhuman.com/how-to-design-delightful-dark-themes-7b3da644ff1f
- caniuse, Vibration API: https://caniuse.com/vibration
- caniuse, Screen Wake Lock: https://caniuse.com/wake-lock
- Fontsource, variable fonts docs: https://fontsource.org/docs/getting-started/variable
- Data checked: `https://api.fontsource.org/v1/fonts/<id>`, `https://api.fontsource.org/v1/variable/<id>`, `https://fonts.google.com/metadata/fonts/<Family>` (coverage and `uk_Cyrl`), `https://registry.npmjs.org/<pkg>/latest`
