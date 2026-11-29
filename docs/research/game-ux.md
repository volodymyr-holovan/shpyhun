# Game-UX brief: «Шпигун» one-phone party app

> Historical design record (written before the code moved to src/core and src/games/spy).

Researched 2026-11-27. Covers how both modes are actually played, competitor complaints, one-phone reveal UX, and what to build.

**Method and limits.** I read about 100 visible App Store and RuStore reviews across 13 listings (US, RU and UA storefronts). I also read the rulebooks (EN Spyfall, RU «Находка для шпиона», Spyfall 2, The Chameleon), community threads (tesera.ru, dtf.ru, a Ukrainian forum game) and developer PRs and issues. Reddit is blocked for the crawler, and Google Play loads its reviews client-side, so neither contributed any review text. The counts below are indicative, not statistical, because store pages surface mostly positive reviews. No written UA or RU source codifies «Шпигун на асоціації». That section rebuilds it from the closest published one-word games (The Chameleon, Imposter, Undercover/Mr White, Word Wolf), set inside the Spy location frame.

## Rules: association mode

How it is played (consensus of sources):
1. **Deal.** Everyone except the spy (or spies) sees the location. The spy sees "Ти шпигун", sometimes with the category. In The Chameleon the spy sees the topic card with 16 candidate words, so there "the spy knows the category" is the default, not a variant.
2. **Order.** The dealer or a random player starts, then play goes clockwise. In Chameleon the dealer goes first and the caught or escaped chameleon deals the next round. imposter.app picks a random starter. The start position rotates every round.
3. **One word each, said without hesitation.** A word that is too obvious hands the spy the location. A word that is too vague makes you look like the spy. The spy should pick a word that fits several candidates, or echo the earlier words.
4. **Circles.** Most groups play 1–2 circles of words before discussion (imposter.app); Chameleon plays one. Elimination play (Undercover, impostergame.net) repeats the cycle (words, discussion, vote one player out) until one side wins. Eliminated players do not vote.
5. **Discussion** is short and free-form. People pick apart wording, hesitation, repeated ideas and speaking order.
6. **Vote** by pointing at the same time. Chameleon does this, and imposter.app recommends it because sequential votes make people follow the first voice. The player with the most votes is out. Tie rules vary:
   - the dealer picks (Chameleon);
   - a runoff, or a tie counts as a spy win (imposter.app);
   - nobody is out and a new circle starts (impostergame.net).
7. **The spy's last chance.** A caught spy gets one guess at the location or word, and a correct guess still wins (Chameleon; Mr White in Undercover; some Imposter versions). Chameleon tweaks this by group size: with 3 players the spy gets 2 guesses; with 7–8 the topic card is hidden before the guess.
8. **Scoring** (optional).
   - Chameleon: if the spy escapes, spy 2 and others 0. If caught but the guess is right, spy 1 and others 0. If caught and wrong, spy 0 and every other player 2. First to 5 wins.
   - Undercover pays the winners: Civilian 2, Mr White 6, Undercover 10.
9. **Pace.** A local round takes 5–10 min; online play uses 20 s per clue (imposter.app). toz suggests about 1 min per player plus a short vote. A session is usually 3–5 rounds (20–45 min).

**Recommended app defaults (our synthesis):**
- 2 circles (setting: 1–3).
- Optional 15 s per-word timer, off by default.
- 60–90 s discussion, then a 3‑2‑1 simultaneous vote.
- A caught spy picks the location from a list (see Differentiators).
- If an innocent player is voted out, the spy wins. Elimination play is a setting.
- House rules shown in the rules screen: no repeating a word already said; no saying the location or its root. I found no source for these, but they keep words judgeable.
- **Do not add "the spy never speaks first".** It publicly clears the first speaker, which is a big leak at 3–6 players. Soften the first-speaker handicap with the category hint instead (guides agree going first means "zero reference"), and start circle 2 from a new random player.

## Rules: question mode

This is classic Spyfall / «Находка для шпиона» (EN rules from ultraboardgames and rulespal; RU edition PDF by Hobby World).
- **Questions.** The dealer asks a named player one question. The answerer then asks anyone except the player who just asked them (no asking back). No follow-ups; answers can take any form. In casual RU play each person is asked once per circle (dtf).
- **Timer.** EN default is 8 min, or 12–15 min for first-timers. The RU edition and Spyfall 2 give a table: 3–4 players 6 min; 5–6 → 7; 7–8 → 8; 9–10 → 9; 11–12 → 10. A first session is 5 rounds (about 1 h), and the next dealer is the previous spy.
- **Stopping the clock.** Each player may stop the clock once per round and name a suspect. Conviction needs everyone except the suspect (unanimous); otherwise the clock resumes. Players should not argue during the vote, because arguments leak the location.
- **Spy reveal.** The spy may reveal at any time while the clock runs, but not during a vote, then looks at the location list and names one. In the RU edition a spy whose vote failed and play resumed gets the right to reveal back.
- **Time out.** Starting with the dealer, each player in turn accuses someone. The first unanimous conviction ends the round. If nobody is convicted, the spy wins.
- **Scoring.**
   - EN: spy gets 2 (no conviction), 4 (an innocent convicted) or 4 (correct guess). Non-spies get 1 each, and the player who started the accusation gets 2.
   - RU and Spyfall 2: spy gets 2, +2 for stopping and guessing right, +2 if an innocent was unanimously accused. Non-spies get 1, +1 for the accuser.
- **Roles per location** are optional. The rules recommend them only after the first few sessions, and one RU reviewer complained «Непонятные профессии!».
- **Spyfall 2, two spies.**
   - Up to 6 players: 1 spy. 9 or more: 2 spies. A 12-player game must have 2.
   - The spies don't know each other. Optional "Old pals" variant: they do.
   - A conviction needs all votes except two.
   - If one spy is caught, the other scores as a non-spy.
   - If one spy reveals, the other must also name a location, and the spies win if either is right.
- **Casual and forum practice.** After everyone has answered there is about 3 min of discussion, then a vote. An early vote needs a majority (dtf). The UA forum game used 5 rounds, a new spy each round, locations that never repeat, and one accusation per player per round.
- **House rules seen (tesera.ru):**
   - 5–15 locations for beginners;
   - pausing the timer during votes (the official rules are unclear on this);
   - −1 point for a wrong early accusation;
   - 2 spies above 8 players.

   Commenters there called scoring "too complicated for a party game". The accuser bonus made some players refuse to back other people's accusations.

## Common variants & settings

| Variant | How it works | Seen in | Our call |
|---|---|---|---|
| Multiple spies | 2+ spies; Spyfall 2 rules above | Spyfall 2; most apps (Awaytix 1–7) | Core; auto-suggest by group size (table below) |
| Spies know each other | Spies are shown to each other | Spyfall 2 "Old pals"; App Store request ("other spy games show this") | Setting, off by default |
| Spy knows category | Spy sees the pack or category name | Chameleon topic card; imposter.app hint; impostor PR | Setting; default on in association mode at ≤6 players |
| Similar word | Spy gets a near-miss location ("Undercover") | Undercover; Word Wolf «Похожее слово»; toz Hint mode (on by default) | Phase 2; needs curated pairs |
| Chaos | Hidden, random spy count, "sometimes everyone" | Awaytix Chaos; Spy (1566706783) random spy count | Setting «Хаос», rare odds, count hidden |
| Double agent | A civilian knows the spy and must not show it | Awaytix; Telegram bot "Кто шпион?" | Later |
| Spy helpers | Hint, answer timer, last-chance guess | Awaytix | Last-chance guess is core; the rest are settings |
| Timer off | Round ends after everyone has been asked once, then a vote | SavMax Android app | Supported |
| Location list for all, cross-out | Everyone sees the list; tap to strike out | Spyfall Social Deduction app ("cross out" praised); tesera players want printed lists | In-round helper; setting for the spy |
| Host picks location | Non-playing host chooses | Request (St.Vic); Spy 1566706783 has a host option | Setting |
| Series and scoring | 1/3/5 rounds; scoring off by default on one phone | Spyfall generator site | Optional scoreboard |
| Sudden death vs elimination | One vote decides, or repeated vote-outs | impostergame.net; Undercover | Setting |
| Kids / 18+ packs | Simple locations without roles / adult packs | Awaytix, HS Games | Pack flags |

**Spies by group size** (sources disagree, so these are our defaults; cap below half the table):

| Players | What sources say | Default |
|---|---|---|
| 3–5 | 1 everywhere | 1 |
| 6–8 | 1 (Spyfall 2 ≤6, imposter.app ≤6, toz 5–8); 2 (impostergame.net 6–8) | 1 |
| 9–12 | 2 (Spyfall 2, toz 9–14, imposter.app 7+); 3 (impostergame.net 9–12) | 2 |
| 13–20 | 3–5 (toz 15–20) | 3 |
| 21–30+ | no source; extrapolate ~1 per 6–7 players | 4–5 |

**Voting at scale.** Unanimity was designed for 3–8 players; Spyfall 2 already relaxes it to "all but two". Offer «Одностайно / Більшість» and default to majority above 8 players.

**Question-mode timer at scale.** Extrapolating Spyfall 2: about 6 + (N−4)/2 min, clamped to 6–20 min. At 20+ players, a "who hasn't been asked yet" tracker matters more than the clock. Awaytix ships a question queue.

## Competitor pain points

Counts are taken from about 100 visible reviews across 13 listings, plus listing and changelog evidence.

| # | Complaint | Count | Concrete evidence |
|---|---|---|---|
| 1 | Intrusive ads | 5 reviews (Spy by Kavtorov, 10K ratings) | Ads when changing player count, choosing the spy and pressing start. A 1:30 ad followed by an 18 s ad. An ad on every ~3rd menu tap. Swiping a banner started a paid subscription. Market signals: "Remove Ads" IAPs ($5.99), "Ad-Free" clones, mod-APK sites selling «без рекламы, все локации» |
| 2 | Unclear rules, bad translation, confusing roles | 6 | "Rules hard to understand", "grammar", a broken how-to page (3 in one app); Persian mistranslation; a user who read the rules as unwinnable; «Непонятные профессии» |
| 3 | Crashes, won't start with many players | 6 | Won't start with 10 players but works with 6; "couldn't start the game" ×2; won't open after an update; crashes/kicks ×2 |
| 4 | Same person keeps being the spy | 3 reviews, 3 apps | "Always the third player is the spy"; «импостор постоянно Саша»; "same person every time". Competitors now advertise "spy rotates" |
| 5 | Too few locations, repetition | 3 + 1 GitHub issue | "Small selection repeated over and over"; «мало слів»; "add more options". Competitors advertise no repeats until a pack is used up (Awaytix) or a 9-deal cooldown (Guess the Place) |
| 6 | Can't set spy count or spy knowledge | 3 | "One spy is too few for a big group"; "let us choose the number of impostors"; "spies should see each other" |
| 7 | Paywalls, lost purchases | 2 reviews + listings | "Bought all locations forever, now locked"; app won't open after buying. Weekly subscriptions ($1.99/wk; 499₽/wk). Free tier capped at 6 players (Tillo, Guess the Place), which blocks big groups |
| 8 | Pass-the-phone leaks | 2 + 1 changelog | "How do I pass it without the next player seeing my role?"; "hide the word list from the person holding the phone"; a "quick double tap during passing" bug fixed in v1.2 |
| 9 | Missing endgame | 3 | "There's no voting"; "spy can't pick the location"; "a correct guess should end the game" |
| 10 | Timer broken | 2 (one app) | Timer stuck at 1:00 whatever the setting |
| 11 | No custom content or host choice | 2 | "Let me add custom words"; "let the host choose the location". Custom sets are usually paywalled (Awaytix Pass; Shhh! $2.99) |
| 12 | No player names | 1 + changelog | "Cards show Player 1, Player 2". A RuStore app made "saves the player list" its headline update |
| 13 | Single mentions | 1 each | Text animation too slow; language setting hard to find; "imposter almost never wins"; a word appeared from a pack the group didn't select |

Board-game community pains (tesera.ru): memorizing a 30-location list is a barrier; a spy staring at the list gives themselves away; scoring is too fiddly for a party; the 8-player cap is too low.

## Pass-and-play reveal best practices

1. **Cover → hold → release.** A full-screen cover shows the next name in large type, the seat number and progress («Передай: Олег · 3/12»).
   - The role shows only while the finger is down, and releasing hides it.
   - The phone therefore cannot be handed over with a role visible. That is the decisive advantage over tap-to-reveal and tap-to-hide.
   - After release, show «Далі» (one tap) and «Показати ще раз» (hold again).
2. **Never render the secret under the cover.** Build the role view only when the hold starts. A weak cover that you dismiss with "tap when ready" flashes the previous screen as it closes. If fast taps can reveal anything, the design has failed (culi.app; DuelBox issue: "no frame of the other seat's state renders during the transition").
3. **Debounce every handoff.** Ignore input for about 400 ms after a cover appears, and start a reveal only after a ~250 ms hold. This stops the previous player's extra tap from advancing or revealing (Guess the Place shipped a fix for exactly this).
4. **Spy and civilian screens must look, read and feel the same.**
   - Same layout, colours and card art; no red spy screen.
   - Similar text length. Give the spy a second line (category or tip) so reading time is not a tell; a spy who releases faster is a giveaway.
   - Identical haptic and sound. Both competitors that do this well call it out: "cards look alike, so a side glance reveals nothing" and "identical face-down".
5. **Auto-hide** on release, on app backgrounding or `visibilitychange`, on screen-off, and after 3–5 s of continuous hold (the impostor PR uses 3 s).
   - Put a blank cover in the OS app-switcher snapshot.
   - On Android native, use `FLAG_SECURE` on reveal screens.
6. **Names and seat order.** Make names optional («Гравець 7» by default) but remember the roster, and allow drag-to-reorder into seating order. The phone then travels clockwise, and the cover names the right person (Guess the Place numbers its card backs).
7. **Speed for 20+ players.**
   - At most 2 interactions per player and no animations over 250 ms (one complaint was about slow text).
   - Target about 3 s per handoff, so 30 players take about 1.5 min.
   - Show the role in the same spot every time; no scrolling.
8. **Re-checking a role later.** Add «Моя роль» on the round screen: pick your name, hold to peek, release to hide (a Spyfall PR adds press-and-hold re-check during discussion for the same reason). Never show a roles list. Show a public counter («Олег переглянув роль ×2») so peeking at someone else's name is socially visible.
9. **End-of-round reveal also needs a hold.** Show the location and the spies' names. Show «Завершити» only after the reveal (Guess the Place: "needs a hold so a stray touch can't give the game away"), then offer a one-tap «Ще раунд, ті ж гравці».
10. **Fair randomness.**
    - Use a shuffle-bag for spies so nobody gets more than 2 spy turns in a row and counts even out over the session (complaint #4).
    - Locations do not repeat until the selected packs run out, or at least not within the last 10 deals.
    - Persist this across app restarts.
11. **Haptics.** A light tick on reveal, the same for every role, and a strong pattern plus sound when the timer ends. The web Vibration API works on Android Chrome but not on iOS Safari (any version), so a web build needs a visual or sound fallback on iPhone.
12. **Keep the screen awake** during rounds and the timer (Screen Wake Lock; iOS supports it in installed PWAs since 18.4).
13. **Accessibility.**
    - Press-and-hold is an acceptable single-pointer action under WCAG 2.5.1, but add a «Торкнутись, щоб показати/сховати» setting for players with motor or tremor difficulties.
    - Make the location text at least 32 pt and respect system font size.
    - Use high contrast and don't rely on colour alone.
    - Reduce-motion turns off card flips.
    - With a screen reader on, a role is spoken aloud. Detect this and suggest headphones, or offer a "spoken quietly" warning before the reveal.

## Differentiators worth building

1. **Free with no ads, no player cap and fully offline, built Ukrainian-first.** These address complaints #1 and #7 and the 6-player free tiers. Monetise later, if ever, with one-time packs only; never subscriptions or interstitials.
2. **Original Ukrainian location set** with everyday local places (e.g. «плацкартний вагон» (open-plan sleeper car), «сільське весілля» (village wedding), «черга в ЦНАП» (queue at the public services office), «маршрутка» (minibus)). Size it so a weekly group goes months without repeats: 150+ locations, in packs, with an optional role per location. Don't reuse any commercial list. A pack/difficulty flag ("easy" pack of 15 for beginners) follows the tesera house rule.
3. **Mode-specific table helpers on the "phone on the table" screen.**
   - Association: a speaking-order strip with "now speaking" (tap to advance), a circle counter and a word-timer option.
   - Question: an "asked / not yet asked" tracker and the no-ask-back reminder, with one «Стоп! Звинувачую» token per player, greyed out after use.
4. **The spy guesses from a list, not from memory.** Use the active pack's list, searchable, or N=10–12 candidates (the impostor PR uses 10). This ends synonym arguments («кафе» vs «ресторан») and the "memorize 30 locations" barrier. A correct pick ends the round automatically (complaint #9).
5. **Voting helper.** A 3‑2‑1 countdown for simultaneous pointing, a unanimous/majority switch (auto by group size) and a tie rule setting. Scoring is optional and simple (Chameleon-style 2/1/0), off by default.
6. **Auto-tuned settings by headcount.** Spy count, timer and vote rule all adjust to the group size, with a single «Рекомендовано» badge; nobody needs to read rules to get a balanced game (complaint #2).
7. **Custom packs, free and offline.** Create, edit and turn packs on or off. Share by QR or text code with no account. Offer «Ведучий обирає локацію» (complaint #11).
8. **One-screen Ukrainian rules per mode,** with examples of good and bad words or questions, reachable from every screen. Keep Ukrainian copy native (complaint #2 is mostly translation and clarity).
9. **Robustness at 30+ players.** Test dealing and voting at 3, 12, 30 and 50 players. Keep state so a crash or call mid-deal resumes where it stopped (complaint #3).
10. **Optional modes, all off by default:** «Хаос» (hidden spy count, occasionally 0 or all), «Шпигуни знають один одного», «Шпигун знає категорію» and «Подвійний агент». They add replay value without cluttering setup: one «Додатково» section.

## Sources

URLs I actually read. Notes in parentheses say what each one gave.

Rules and variants:
- https://ultraboardgames.com/spyfall/game-rules.php
- https://rulespal.com/spyfall/rulebook
- https://rulespal.com/spyfall-2/rulebook
- https://www.dover.nh.gov/Assets/government/city-operations/library/borrow/library-of-things/SPYFALL2_Rulebook.pdf (text extracted)
- https://hobbygames.ru/download/rules/SPY_rules_new-web.pdf (RU edition, text extracted)
- https://en.wikipedia.org/wiki/Spyfall_(card_game)
- https://geekyhobbies.com/the-chameleon-2017-rules
- https://imposter.app/how-to-play-imposter-game/
- https://imposter.app/imposter-game-tips/
- https://toz-app.com/en/games/imposter
- https://impostergame.net/ru/imposter-game-rules
- https://yanstarstudio.com/undercover-how-to-play
- https://dtf.ru/1404942-boltun-nahodka-dlya-shpiona-spyfall
- https://www.harrypotter.com.ua/index.php?showtopic=71467 (UA forum Spy game rules)
- https://tesera.ru/game/spyfall/comments/all/
- https://tesera.ru/user/SavMax/journal/1758943/
- https://vc.ru/id5960901/2919918-telegram-bot-kto-shpion
- https://imposter-game-eep.pages.dev/spyfall

Store listings and reviews:
- https://apps.apple.com/us/app/spy/id1436433223?see-all=reviews
- https://apps.apple.com/ru/app/spy/id1436433223?see-all=reviews
- https://apps.apple.com/ua/app/spy-party-game/id1543731186?see-all=reviews
- https://apps.apple.com/us/app/spy-party-game/id1543731186?see-all=reviews
- https://apps.apple.com/ru/app/id1566706783?see-all=reviews
- https://apps.apple.com/ua/app/%D1%88%D0%BF%D0%B8%D0%B3%D1%83%D0%BD-%D0%B3%D1%80%D0%B0-%D0%B4%D0%BB%D1%8F-%D0%BA%D0%BE%D0%BC%D0%BF%D0%B0%D0%BD%D1%96%D1%97/id1566706783?l=uk&see-all=reviews
- https://apps.apple.com/ua/app/%D1%88%D0%BF%D0%B8%D0%B3%D1%83%D0%BD-%D0%B3%D1%80%D0%B0-%D0%B4%D0%BB%D1%8F-%D0%BA%D0%BE%D0%BC%D0%BF%D0%B0%D0%BD%D1%96%D0%B9-spy/id1547627152?l=uk&see-all=reviews
- https://apps.apple.com/us/app/id1392332956?see-all=reviews
- https://apps.apple.com/us/app/-/id1562982547?see-all=reviews
- https://apps.apple.com/us/app/-/id6748970148?see-all=reviews
- https://apps.apple.com/app/id6806655023 (Spy: Guess the Place, anti-peek features)
- https://apps.apple.com/app/id1563967736
- https://apps.apple.com/us/app/%D1%88%D0%BF%D0%B8%D0%BE%D0%BD-%D0%B8%D0%B3%D1%80%D0%B0-%D0%B4%D0%BB%D1%8F-%D0%B2%D0%B5%D1%87%D0%B5%D1%80%D0%B8%D0%BD%D0%BA%D0%B8/id1598877409?l=ru
- https://apps.apple.com/us/app/%D1%81%D0%BB%D0%BE%D0%B2%D0%BE-%D1%88%D0%BF%D0%B8%D0%BE%D0%BD-%D0%B8%D0%B3%D1%80%D0%B0-%D0%B4%D0%BB%D1%8F-%D0%BA%D0%BE%D0%BC%D0%BF%D0%B0%D0%BD%D0%B8%D0%B8/id1222278363?l=ru&see-all=reviews
- https://apkpure.net/ru/%D1%88%D0%BF%D0%B8%D0%BE%D0%BD-%D0%B8%D0%B3%D1%80%D0%B0-%D0%B4%D0%BB%D1%8F-%D0%BA%D0%BE%D0%BC%D0%BF%D0%B0%D0%BD%D0%B8%D0%B8/com.awaytix.spy (Awaytix feature list)
- https://www.rustore.ru/catalog/app/com.AlexKuz.Shpion
- https://www.rustore.ru/catalog/app/net.partycat.spygame

Pass-and-play UX and accessibility:
- https://culi.app/resources/best-one-phone-games-for-two-players/
- https://github.com/DuelBox/DuelBox-Web/issues/134
- https://github.com/saharcohen27/spyfall/pull/4
- https://github.com/FrankGuglielmo/personal-website-v2/pull/11
- https://www.w3.org/WAI/WCAG22/Understanding/pointer-gestures

Facts taken only from search-result summaries (pages not opened):
- iOS Safari has no Vibration API: caniuse.com/vibration and the W3C implementation report.
- Screen Wake Lock works in iOS PWAs from 18.4: caniuse.com/wake-lock and the Safari 18.4 release notes.
- Spy (Kavtorov) "same person every time" review: App Store snippet.
