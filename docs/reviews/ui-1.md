# UI review 1 — «Нічний плакат» (Night poster) build

> Historical review record (written before the code moved to src/core and src/games/spy).

Reviewed 2026-11-28 against the production build (`vite build` + `vite preview :4180`). I drove the app with Playwright in system Chrome and WebKit, starting from cleared localStorage.

**Matrix:**
- 320×640, 390×844 (isMobile/hasTouch), 768×1024 and 1366×768, in dark and light theme.
- WebKit at 390 dark.
- Landscape 844×390 (deal, ready, round), dark and light.
- About 45 states per run.

Each state got an automated DOM audit for horizontal overflow, clipped or ellipsised text and tap targets under 44 px. The time-over state used `page.clock.fastForward`.

**Scope:** at the coordinator's request I judged layout and visuals only. Copy is mentioned only where it breaks layout.

Raw screenshots: scratchpad `out/<config>/NN-state.png`. The 12 key ones are in `docs/reviews/ui-1/`.

## What already works
- **No theme flash.** The first paint has the right background in every theme/OS combination: I sampled every frame from navigation start. Light menus cut cleanly to the dark game screens, with no white frame (checked in a video contact sheet).
- **Width at portrait sizes.** No horizontal overflow at any portrait size or theme.
- **Card template.** The spy and civilian cards share one template, the same box and the same bar-fill rhythm (05 vs 06). They are hard to tell apart at a glance, which is good.
- **Identity.** The poster logo with its snipe, the condensed display face, the hand-over screen and the halftone timer have a strong, non-generic identity.
- **Light theme.** The light theme of the menus is clean.
- **WebKit.** WebKit renders the same as Chrome. Its console shows CSP "refused stylesheet" errors, but they come from Playwright's injected screenshot style, not from the app.

## Blocker

**B1. Landscape phone: the reveal pad is off-screen, and holding it scrolls the role out of view.** Evidence: 01, 02.
- **What:** at 844×390 the deal screen is 659 px tall. The pad starts at y=485, below the fold. The player has to scroll down to reach «ТРИМАЙ». While they hold, the role word is scrolled off the top: only the bottom half of «СТАДІОН» was visible. «Далі» is back at the top, so they have to scroll up again. The ready, round and home screens also need scrolling for their main action.
- **Fix:** add `@media (orientation: landscape) and (max-height: 500px)` with a two-column deal layout: role/hand-over text on the left, pad on the right, `height: 100dvh`, no page scroll. Scale the hand-over name with height (`min(…, 22vh)`), not width. Do the same for the round: timer on the left, name and actions on the right; the 1366 layout already does this and can be reused.

## Major

**M1. On a 320×640 phone, «Нова гра» is below the fold on Home.** Evidence: 03.
- **What:** the logo takes about 300 px, and «Як минулого разу» is cut off. The fastest path starts with a scroll.
- **Fix:** cap the logo by height (`font-size: min(…cqi, 15vh)`) or tie it to the viewport height. Alternatively, pin `.home__main` as a sticky bottom bar like the Setup CTA.

**M2. Desktop and tablet are a stretched phone column.** Evidence: 10.
- **What, 1366:** Home is a 480 px strip with large dead areas on both sides, and the «Нова гра» CTA is cut off by the bottom edge.
- **What, 768:** Home has a 150 px empty gap between the tagline and the links.
- **What, game screens:** they use a different, wider panel (about 1040 px with hairline sides), so the width jumps between menu and game.
- **Fix:** on ≥900 px wide, use a poster spread: logo and snipe on the left half, links and CTAs on the right. Make sure the CTA fits in 768 px of height. Use one container width system for both menus and game.

**M3. Names are cut with an ellipsis in the roster.** Evidence: 04.
- **What:** «Марі…» at 320 px and «Святослав В…» at 390 px. The ↑ ↓ 🗑 buttons take about 130 px of every row, and the names are what players need to read.
- **Fix:** let `.person__name` wrap to two lines. Collapse ↑/↓ into a single drag handle, or show reorder/delete only in an "edit order" mode.

**M4. The reveal is the weakest screen.** Evidence: 07.
- **What:** the spy's name is set small (about 36 px) under a big location. About 400 px of empty space sits between it and the buttons. This is the payoff moment of the game.
- **Fix:** set the spy name in the slab size, with the location secondary or the same size. Stage it top-to-bottom to fill the screen. A fluoro snipe over the spy name would mirror the Home motif.

**M5. A round without a timer is a half-empty screen.** Evidence: 08.
- **What:** one line of grey text, then a void of about 330 px. Shown on the table, it looks broken.
- **Fix:** keep the halftone numerals as an elapsed count-up, or a large «ПИТАЄ: ГРАВЕЦЬ 3» slab. Move the actions up, or centre the content vertically.

**M6. The hold-to-release pad on the open card is a full fluoro halftone fill.** Evidence: 05, 06.
- **What:** it is the brightest object on screen while a role is open. In a dark room it signals "someone is looking now" across the table. NOTES says the reveal screens should not glow.
- **Fix:** use ink outline/halftone on the stock while the card is open, and keep fluoro only for the hold progress itself.

**M7. The role word is smaller than the instruction.** Evidence: 05, 06.
- **What:** «УНІВЕРСИТЕТ» is about 40 px cap height, while «ВІДПУСТИ» is about 70 px and the hand-over name about 100 px. The hierarchy is inverted, and there is about 120 px of empty space above the card.
- **Fix:** move the card up and size the slab to the space you have. Set it in two lines, at the largest size that fits the pool's longest word in two lines. Shrink «ВІДПУСТИ» to a secondary label.

**M8. The «Зберегти копію» button in Settings is cut to «ЗБЕРЕГТИ …» at 390 px.** Evidence: 09.
- **Fix:** stack the two backup buttons full width under 420 px, or use a shorter label.

## Minor

**m1. The ready-screen CTA flashes "disabled" on every arrival.** Evidence: 12.
- **What:** for about 450 ms the primary button is dashed and grey. One frame was captured as an empty orange outline with no label.
- **Fix:** keep the enabled look and only ignore taps during the guard, or fade in from 0 opacity.

**m2. The game menu «···» (deal, round) is three dots about 2 px each, in half-tone ink.** It is nearly invisible (see the zoom in the scratchpad, `z-handover-top.png`). It is the only visible way out besides system back.
- **Fix:** use a 20 px icon in full ink, or a text label «Меню».

**m3. The toast floats over content and sheets.**
- **What:** in the editor it covers list rows mid-screen, with no bottom bar under it (11). After the paste sheet closes, it sits over the Export preview for 8 s.
- **Fix:** anchor it to the safe bottom when there is no BottomBar. Dismiss it when a sheet opens, or put it under the sheet's z-index.

**m4. Ready screen: the bottom registration crosshairs overlap the bottom corners of the CTA border.** Evidence: 12.
- **Fix:** inset the marks or add bottom padding.

**m5. The Handjet digit font loads late.**
- **What:** on the first Home→Setup navigation, the stepper and chips render without digits for about 4 frames (FOIT, seen in the video).
- **Fix:** `<link rel=preload>` handjet-digits.woff2, which is only 1.4 KB.

**m6. Built-in module view.**
- The top bar title and the H1 both say «КЛАСИКА».
- 24 identical cream toggle pills, each with tiny «увімк.» text, form a heavy wall.
- **Fix:** drop the H1 or the top bar title. Use a lighter checkbox column, or show only the off-state as emphasised.

**m7. Editor tools wrap raggedly.**
- At 390 px: «Вставити списком», «А–Я» on one line and «Поділитися» alone on the next.
- Share also appears in the top bar.
- **Fix:** remove the duplicate share, then fit the tools on one line.

**m8. Timer sheet: the duration chips wrap 3+4 with uneven widths, so they don't sit on a grid.**
- **Fix:** use a 4-column grid with equal chip widths.

**m9. «Усі / Зняти всі» link buttons in the modules sheet are 30 px wide.** Their height is fine.
- **Fix:** add `min-width: 44px` and padding.

**m10. Editor field labels (Назва/Опис) are 19 px tall labels.** They are not real tap targets, because the inputs are, so this is flagged only by the audit. No action needed.

**m11. Time-over state.**
- It is the dramatic beat but has no fluoro accent.
- The stale «Перше питання ставить …» block stays.
- **Fix:** add a fluoro snipe for «ЧАС ВИЙШОВ», and hide the "first asks" block after time-over.

**m12. Focus ring.** The orange ring on the top-bar back button overlaps the first letter of the title.
- **Fix:** add `outline-offset: 2px` and a gap between the back button and the title.

**m13. Rules screen.** It is a plain text wall with no poster element.
- **Fix:** use numbered section heads in the display face, with Handjet numerals, to tie it to the rest.

## Spy theme check
- **Right amount:** the operation codeline, the crosshair registration marks, «РОЗСЕКРЕЧЕНО» and the bar redactions.
- **Cliché:** the «ЦІЛКОМ ТАЄМНО» rubber-stamp box on every card is the one "spy app" cliché. It is small, so it is acceptable. If you want to remove it, the redaction bars already do the job.
- **Under-themed:** Library, Editor, Settings and Rules. These are fine as calm utility screens.
