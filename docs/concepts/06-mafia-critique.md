# Critique of concept 06: the game menu and «Мафія»

Reviewer: an independent critic, December 2026. Reviewed against `CLAUDE.md`, `docs/research/mafia-rules.md` (R§), `docs/concepts/05-deal-flow-v2.md` and the current code (`src/core/ui/deal.tsx`, `src/core/state/storage.ts`, `src/core/ui/device.ts`, `src/sw.js`, `vite.config.ts`, `src/games/mafia/styles/theme.css`).

The direction is sound. The rules research is careful, the deal reuse is right, and keeping all logic in pure, serialisable functions is right. But the concept is not ready to build. It does not deliver the owner's central wish: a phone that **speaks the commands instead of a host**. Several secrecy properties it claims for «Телефон» mode do not hold. A handful of rule interactions are contradictory or undefined. Those would stall a real game at a party.

Severity: **Blocker** = must change before building. **Major** = must be resolved in the concept, or the first party will hit it. **Minor** = fix during the build.

---

## Blockers

### B1. The owner's "phone instead of the host, really speaking the commands" is not delivered by either mode

> §1: «Optional **phone instead of the host**: it speaks the commands in Ukrainian»
> §10.2: «In «Телефон» mode role calls are never spoken … The voice speaks the phases, the morning, the vote and the end.»

**What breaks.** «Ведучий» speaks the role calls, but it needs a human who sits out, so the phone is not *instead of* the host. «Телефон» replaces the host but speaks only «Настає ніч… передавайте телефон». What the owner pictured is the classic ritual voiced by the phone: «Місто засинає… Прокидається мафія…». As designed, nobody gets that. §10.2 quietly reinterprets the request instead of putting the trade-off to the owner. CLAUDE.md says "when a request conflicts with a rule, follow the request and mention the conflict". The concept does the opposite.

**Fix.** Add a third mode, or redefine «Телефон», as an **eyes-closed narrated mode** («Телефон веде»):

- The phone lies face up in the middle of the table, or with the player whose seat is nearest the middle. It speaks every role call (R§5.3, all H lines) with fixed windows and jitter. Dead roles are still called (R§6.3). A soft constant tick masks the taps; it is not music.
- The woken role opens their eyes, reaches the phone and taps a name. The phone shows big seat numbers, and a hold of about 400 ms confirms the tap so it cannot be accidental. Check results show for about 3 s as a large drawn glyph, then the screen goes black. When the window ends the screen is black whether or not anyone tapped.
- Multiple mafiosi: only the **Don**, or failing that the **first mafioso by seat**, taps. This is marked on the mafia card («Стріляє: ти»). The rest agree by gestures, as in real home play.
- Limit: up to about 12 players around one table. Above that, suggest «Ведучий» or the pass round.
- Be honest with the owner. This mode is as secret as a human host at home: rustles are audible, as they are with a real host. It is less secret than the pass round. It is what was asked for.

Keep the silent pass round as a mode («По колу, без ведучого»). Ship its phase voice as an extra, not as the answer to the request. **Ask the owner** which mode is the default before building. If the owner rejects the eyes-closed mode, rename «Телефон» so it does not promise a narrator it doesn't have.

### B2. Default player names make Mafia unplayable with the fastest start

> §3: «Names (optional, collapsed)» · §5: «Ваша сім’я: Олег (дон), Іра» · §6.2: «Телефон у: Олег»

**What breaks.** With the fastest start (count only), everyone is «Гравець 1…N». In Spy names barely matter. In Mafia every step is by identity:

- the mafia card says «Ваша сім’я: Гравець 3 (дон), Гравець 7»;
- the morning says «Гравець 4 загинув»;
- nominations are tapped by name;
- the pass round says «Телефон у: Гравець 6»;
- the Kamikaze picks a name.

Nobody at the table knows who «Гравець 7» is. The game stalls on the first night.

**Fix.** Use **seat numbers**, as sport mafia does:

- Default labels become seats: «№1…№N», clockwise from the person holding the phone. The deal goes in seat order.
- The first cover says «Сідайте по колу. №1 — у кого телефон, далі за годинниковою стрілкою». Each card shows «Ти — №4» in large type.
- Every list (family, morning, nominees, pickers) shows the number first and the name after it, when names exist.
- Typed names stay optional and are only appended.

This keeps "the player count is the only required input" true and makes the game playable.

### B3. «Ведучий» mode puts the host's secret notebook and the public screens on one phone

> §6.1: «The table: the players, their roles…» · «The morning … the deaths are shown» · §6.3 «The phone holder runs the day» · voice lines `morning.dead.one` «Подивіться на екран», `reveal.role` «Роль гравця — на екрані»

**What breaks.**

- In host mode the phone *is* the notebook with every role on it. The voice tells the room to look at that screen.
- The day timer, the nominees and the vote count are public by nature. The host will turn the phone to the room or pass it around while the role table is one tap away. At any point the phone may be lying on the table showing the roles.
- The idle-hide and blur rules of the deal (`useReveal`, 60 s) are not specified for the notebook.

This violates "Secrecy first".

**Fix.**

- Split host mode into **host-only screens** and **public screens**:
  - Host-only: the table, the night script, check results. These sit behind a hold (`useReveal`, no `persist`), are dark, and go blank after 10 s untouched or on blur.
  - Public: the morning headline, the timer, the vote. These never link to the table without a hold.
- In host mode, use host-mode voice lines that do not say «подивіться на екран». The host reads the names aloud. Add `morning.dead.*.host` variants, or drop the second sentence in host mode.
- Make the public screens never show a role, except the morning reveal of the dead.

### B4. «Телефон» (pass round) screens are not uniform, so time and layout reveal roles

> §6.2: «All screens look the same» · «Mafia also see the teammates' picks so far» · ««Передати» (armed no earlier than 6 s after opening, the same for every role)»

**What breaks.** The secrecy of the pass round rests on every turn looking the same and taking the same time. As specified it does not:

- **The Don** makes two choices: the kill pick, then a commissar check plus reading the result.
- **The Journalist** and **Cupid** pick two names.
- **Mafiosi** read an extra «Спільники обрали…» block.
- **The Sergeant** has a check result to read and no stated pick.
- **The commissar** reads a result and may react.
- **A civilian** taps one name, and the pass button arms at 6.0 s. A civilian passes at about 6 s; the Don passes at 15–20 s. Everyone at the table can count that. The 6 s floor only hides the fastest roles.
- **Lists** differ: the doctor's list lacks his last target and maybe himself, Cupid's list includes himself, and there is a «Пропустити» for some roles and not others. That is a visible difference in row count and shape from a metre away.

**Fix.**

1. **Every turn has the same two steps for every role:** step 1 pick one, step 2 pick one or read. Civilians: «Кого підозрюєш?» then «Кому довіряєш?». Mafioso: kill pick, then a read step showing the teammates' picks. Don: kill, then check. Journalist: name A, name B. Commissar: check, then read the result. Sergeant: cover pick, then read the commissar's last check.
2. **Identical layout.** Every list has all living players, self included, in seat order, plus a final «Нікого» row. Invalid targets are shown **disabled in place** (same row count), never removed. Every screen has a fixed info slot of the same height. For civilians it is filled with neutral text of similar length.
3. **One confirm gesture for every pick** (a short hold), and the pick is locked. Otherwise the commissar could change the target after seeing a result and check twice.
4. **A minimum turn of about 12 s**, not 6, with the pass button filling linearly as a countdown. Tell everyone in the rules: «Передавай, щойно кнопка заповниться». Most people will pass on the fill, which flattens the timing.
5. **No role art on night screens** (see M10).

### B5. The Putana's block contradicts itself for the Don, and her role text promises more than the rules do

> R§4.3 step 1: «if client is Don: don.check := void» · R§4.3: «Commissar, Sergeant, Journalist checks are NOT blocked; they were answered live» · §6.2 step 3: «a check result … appears» · R§3.4 Putana full: «Його нічна дія зривається»

**What breaks.**

- In the pass round, the Don's check is answered live, like the commissar's. Voiding it at dawn is impossible: he has already seen a true answer. Removing the result from his screen creates a unique "blocked" screen, which is a tell.
- The player-facing text says *any* night action is blocked, yet checks are not. The commissar visited by the Putana believes his result is void.

**Fix.**

- One rule for both modes: **the Putana blocks only actions resolved at dawn** (kill, heal, guard, Maniac). She never blocks a check, the Don's included. Remove `don.check := void`.
- Rewrite her text: «Його постріл, лікування чи охорона цієї ночі не спрацюють (перевірки — спрацюють).»
- Add these cases to the test table.

---

## Major

### M1. Mafia count, Don and Maniac availability contradict each other

> §3: «clamped to 1 … ⌊(N−1)/2⌋. The Don counts as one of the mafia. The Maniac takes one mafia slot.» · §4: Don min 7, Maniac min 9.

**What breaks.**

- At 9 players: auto gives 2 slots. With the Maniac on that leaves 1 mafioso, but the Don needs mafia ≥ 2. Both toggles are "available at 9" by the table, so the concept does not say which one loses.
- The user can set mafia = 1 with the Maniac on, which leaves 0 mafia.
- The upper clamp ⌊(N−1)/2⌋ allows 2 mafia at 5 players. After the day-1 vote removes a civilian it is 2 v 2, and the mafia win on day 1 without acting. At 7 it allows 3, with the same collapse.

**Fix.**

- Availability is computed from the **resolved composition**, not N. The Don needs at least 2 mafiosi *after* the Maniac's slot. The Maniac needs at least 2 slots, so 1 mafioso remains.
- Show the stepper as «Мафія 2 · маніяк забирає одне місце → 1 + маніяк», or move the Maniac's slot to the town side. That is simpler to explain and keeps the stepper honest.
- Clamp mafia to `M ≤ ⌊(N−1)/3⌋`, with a minimum of 1. Above the recommendation, show a one-line warning rather than a block.
- Unit-test the whole availability table from 5 to 30 with every toggle combination.

### M2. Night numbering: «from night 2» is wrong in the pass round and confusing everywhere

> §6.2: «with no Cupid and no first-night kill there is no night pass at all» · role texts: «Щоночі, починаючи з другої…» · `night.first.start` «ніч знайомства» · §10.3 «there is no acquaintance night»

**What breaks.**

- In the pass round the first night players ever see is internally "night 2". Every role text says «починаючи з другої», so players wait a night for nothing.
- In host mode the concept never says whether night 1 (acquaintance) runs. R§4.2 has it, §10.3 removes it, and the voice line still announces it.
- The Sergeant's text says he meets the commissar «у першу ніч», but in the pass round that never happens.
- The commissar is never told who the sergeant is. The sergeant's card names the commissar; the commissar's card names nobody.

**Fix.**

- Define one model for both modes. **Acquaintance happens on the cards.** The game starts with **День 1**. «Ніч 1» is the first night after Day 1, where everyone acts.
- An optional «Ніч знайомства» runs only for Cupid (see M3). With «Вбивство в першу ніч», Night 1 comes before Day 1.
- Rewrite every role text as «щоночі», with no ordinals. Rewrite the Sergeant's text as «Ім’я комісара — на твоїй картці».
- Show the sergeant's name on the commissar's card, or decide explicitly that the commissar doesn't know, and say so in the rules.
- Make texts **mode-neutral**: not «ведучий кивне» or «великий палець угору», but «дізнаєшся: мафія чи ні». Thumbs and nods belong only in host-mode notes.

### M3. Cupid in the pass round leaves lovers knowing each other asymmetrically

> R§6.4: «lovers learn it on their **next** private screen, which is still night 1 if they come later in the order, otherwise night 2»

**What breaks.** On Day 1 one lover knows and the other doesn't. The "don't vote against your partner" rule is unenforceable for the one who doesn't know. Also, the only reason night 1 runs is Cupid. Ten players pass the phone (about 2 min) so one person can tap twice.

**Fix.** Pick one:

- (a) **Two laps on Night 0:** lap 1, Cupid picks and everyone else picks a cover; lap 2 is a short «Новини» lap where lovers see their partner and everyone else sees «Для тебе новин немає», with the same timing.
- (b) **Cupid picks during the deal.** His card has a picker. Then one extra «Новини» lap runs right after the deal.
- (c) **Cupid is host-mode only in v1.**

Option (b) is fastest. Whichever you pick, state that the link exists from the moment of choice, and what happens if a lover is killed on a first-night-kill night before learning of the link.

### M4. The morning and the cascade order are undefined, so a real table will argue

> §6.3.5: «Cascades: lovers, the Kamikaze's pick, the Suicide's personal win. Then the win check.» · R§4.3 step 7–8

**What breaks.** These are undefined:

- the order of the **announcements** (primary deaths, reveals, the Kamikaze's pick, grief deaths, last words);
- whether **last words** come before or after the Kamikaze picks;
- whether **grief** beats «не вдома» (the Putana's client) and the **alibi**;
- whether the Kamikaze's **day pick** can hit an alibied player;
- whether a Suicide who dies **of grief by day** wins;
- whether the **doctor's heal on the Putana's client** prevents the "died at her place" cascade. R§4.4 says yes, while step 7 says "none of these can be healed", which contradicts it;
- what happens to everyone else when **«Самогубець завершує гру»** ends the game.

**Fix.** Add a **cascade table** to the concept and make it the test table:

1. All primary deaths are announced together, then each role is revealed.
2. Kamikaze picks, in seat order if several.
3. Grief deaths follow, repeated until stable.
4. The win check runs.
5. If the game continues, last words are given in order of death.

Rules for the table:

- Grief and the Kamikaze's pick override «не вдома», the alibi and every heal.
- The Putana-client cascade is the one healable exception: a heal on the Putana prevents it. Write this rule down once.
- Only a vote counts as "voted out" for the Suicide.
- With «Самогубець завершує гру», the Suicide alone wins and everyone else loses.

### M5. Relative majority with abstentions lets one vote eliminate a player

> §6.3.4: «The most votes leaves, with at least one vote.»

**What breaks.** On Day 1 with a single nominee, 1 hand out of 12 removes him while 11 abstain. At a party this reads as a bug, and the room will override the app every time.

**Fix.** Add an implicit candidate **«Нікого не виганяти»**, voted last. Its count is entered too, or derived as living − sum, which is cheaper. The nominee leaves only with strictly more votes than «Нікого» and than every other nominee. This also makes the "second tie means nobody" rule easier to understand.

Also define a re-vote that produces a **different, smaller** tie. Recommended: nobody leaves; say it in one line on the screen.

### M6. No undo and no correction anywhere

**What breaks.** The holder will:

- enter 4 hands instead of 5;
- add the wrong nominee;
- tap the wrong target as host.

The concept only lets the flow move forward. Pure transitions make undo cheap, yet it isn't offered. At a party one mis-tap either forces a new game or makes the room ignore the app.

**Fix.**

- Public steps (nominations, vote counts, «вибуває») get **one-step undo** until the next phase starts.
- Elimination needs a confirming hold.
- Host-mode night taps can be changed until dawn.
- Pass-round picks are locked by design (see B4.3), and the rules say so.

### M7. Host-mode voice timing is coupled to the host's taps, which leaks dead roles and stalls

> §6.1: «The next step does not open before the line ends plus a minimum window»

**What breaks.** The window is a *minimum*. If the host is slow, say because the mafia are arguing by gestures, the step lasts longer for live roles than for dead ones. A dead role's call is exactly the minimum, so length now carries information. If the host never taps, the night waits forever with eyes closed.

**Fix.**

- **Decouple the audio timeline from input.** Each step runs wake line → fixed window + jitter → sleep line, whatever the host does.
- The host's choice stays editable until dawn.
- The host's «+5 с» adds time to every remaining step that night (R§6.3).
- The timeline uses timestamps, not `setTimeout` chains, so a throttled WebView does not drift.

### M8. Reload and persistence risks in the pass round

> §4: «a reload resumes at the same step (as in Spy)»

**What breaks.**

- `storage.ts` writes are **debounced**. A crash just after a mafioso confirms a pick can lose it, so the night resolves without his pick.
- On resume, the private screen of the current holder must not open by itself.
- A resumed host-mode voice line restarts mid-window.
- An OS kill during the host notebook must not reopen the table.

**Fix.**

- `flush()` synchronously on every pick confirmation, pass and phase change.
- Resume always lands on a **cover** (pass round: «Телефон у: №6») or on a host-only hold screen.
- A host-mode resume restarts the current step from its wake line.
- `mafia:game` carries a schema version and is validated on boot. Corrupt data is set aside and reported, as for Spy.
- e2e test: kill the app between a pick and the pass.

### M9. Phone audio: the iOS silent switch, autoplay and playback from the service-worker cache

> §7: «one `HTMLAudioElement`, unlocked by the first tap of the game (iOS)»

**What breaks.**

1. On iOS, WKWebView audio follows the ring/silent switch under the default `AVAudioSession` category. A party iPhone on silent plays **no voice at all**.
2. In Safari (iOS PWA), media elements fetched through a service worker need range (206) responses. `sw.js` answers from `caches.match` with full 200 responses, so voice playback from the precache fails or is flaky offline.
3. Android WebView's media-gesture rule must be checked in Capacitor 8.
4. A global `settings.sound = false` and the per-game «Голос ведучого» interact; the concept doesn't say how.
5. `keepAwake` is a user setting. With it off, a 2–3-minute voiced night lets the screen sleep, which throttles timers and stops audio.

**Fix.**

- Play lines through the **existing Web Audio context** (`core/ui/device.ts`): fetch → `decodeAudioData` → `AudioBuffer`. This avoids the range-request problem, gives one unlock, and gives exact durations for the timeline.
- Add `setAudioSession({ playback: true })` to `DevicePlugin` on iOS (category `.playback`) with a no-op on Android, keeping the APIs identical.
- Force keep-awake while a voiced night runs, whatever the setting.
- Define: the voice plays only if both the global sound setting and «Голос ведучого» are on. The text is always shown.
- Test on a real iPhone with the mute switch on, and report honestly if that was not done.

### M10. Distinct role art is a secrecy risk at the deal

> §5: «The Mafia card is a full-bleed illustration» · §1: «one unique image per role»

**What breaks.** Spy's cards are text, unreadable from two metres. A full-bleed, colour-distinct illustration is recognisable from across the room after one game: "the red one with the gun is mafia". The deal leaks to anyone who glances.

**Fix.**

- Write the art brief (the referenced `docs/research/mafia-art.md` **does not exist** yet) with a **secrecy constraint**: one shared duotone palette (steel plus sodium), the same average luminance and the same composition grid (figure, horizon, light source) for every role. No role-coloured dominant hue. The subject is distinguishable only up close.
- Never show role art on night screens or in the pass round.
- Show the art only on the open card and in the gallery and setup, which are not secret.

### M11. Scope: v1 is about 3 times Spy's size; cut, but keep what the owner named

**What breaks.** v1 currently includes:

- the menu;
- 13 roles, of which 4 add lists, picks or lines to every mode;
- two (now three, see B1) host modes;
- 71 voice lines ×2 takes;
- 14 illustrations;
- the gallery, the rules and 5 variants.

Every role multiplies the edge-case table, the pass-round uniformity work, the voice lines and the art. The Sergeant and the Journalist need 12+ players, which few home parties have.

**Fix.**

- **v1:** Мафія, Мирний, Лікар, Комісар, Дон, Путана, Самогубець, Купідон (all named by the owner), and the Маніяк (well known, simple).
- **v1.1:** Охоронець, Камікадзе, Сержант, Журналіст.
- **Variants in v1:** first-night kill, closed game, no last word. Defer «Підйом усіх» and «Самогубець завершує гру».
- **Do not cut:**
  - the menu;
  - the deal secrecy;
  - the narrated mode (B1);
  - short and full descriptions;
  - the full rules;
  - art for every shipped role;
  - undo (M6);
  - the cascade table (M4).

### M12. The pass round at 16–30 players is slow, and the concept dropped the research's warning

**What breaks.**

- Each turn is about 12 s (B4) plus about 4 s to hand over across a room. That is about 2.7 min per night at 10 players, 5.3 min at 20 and 8 min at 30.
- A 20-player game has about 7 nights, so about 35 minutes of passing.
- R§2.2 recommended host mode from 16. The concept says nothing.

**Fix.**

- At 16 or more players, «Хто веде» shows one inline line: «Для 16+ гравців швидше з ведучим». No dialog and no block.
- Dead players are skipped (already planned).
- Keep the 5–30 range.

### M13. Setup becomes a wall at 320 px, and the composition is never shown to the table

> §3: «One scroll … the player count, the names, the mafia count, the roles, «Хто веде» and the day timer»

**What breaks.**

- 13 toggle rows with art and a short line (the Putana's line is 86 characters), plus 4 more groups, plus 5 variants, comes to about 1,400 px at 320 px.
- The guard «at least half of the town plain civilians» blocks toggles. At 8 players it allows **one** extra role beyond Doctor and Commissar, and the user has to discover that by tapping.
- The research's "open setup" (everyone knows the composition) has no screen: neither the table nor the morning shows «3 мафії, лікар, комісар…».

**Fix.**

- At the top, show **one live composition line**: «№10 · 3 мафії (дон) · лікар · комісар · 5 мирних». The same line is shown **publicly on the first deal cover** and in the day screen's ⋯ menu.
- Default roles appear as chips. Optional roles open in a sheet with compact rows: name plus a ≤ 32-character **toggle tag** (a third text tier, for example «блокує і дає алібі»). The full text stays one tap away.
- The guard counts specials out of the town. Define whether neutrals and Cupid count; recommended: neutrals do not count as town.
- When the guard blocks, the row says which role to turn off: «Вимкніть одну з ролей вище».
- Consider making the guard a warning rather than a block, so the app doesn't overrule the group. The owner asked to choose roles.

### M14. Player count with a host is ambiguous

> §5: «With «Ведучий», the host does not play and is not dealt a card.»

**What breaks.** People will type the number of people in the room. The host then gets a card, or the composition is wrong.

**Fix.**

- When «Ведучий» is selected, the stepper label reads «Гравців (без ведучого)».
- The deal's first cover names №1 as the player to the host's left.
- «Як минулого разу» keeps the mode, so the label must be visible there too.

### M15. Role re-check during the game is unspecified

**What breaks.** People forget their role and their teammates in a 40-minute game. Spy has «Моя роль» with a public counter. Mafia says nothing.

**Fix.**

- In the pass round, the top of every private screen shows the player's own role in small type, with the same slot for every role.
- In host and narrated modes, add «Моя роль» to the day ⋯ menu, with hold-to-view and the public re-check counter. The mafia's teammate list and the sergeant's commissar name are included.

---

## Minor

1. **The act colour fails non-text contrast.** `#b01423` on stock `#0b0f14` is **2.72:1**, and the pressed state `#8f0f1c` is 2.06:1, both under WCAG 1.4.11's 3:1. The armed «Передати» and the act button are therefore less visible than Spy's. Raise it to about `#c8202f`, or add a 1 px cream inner hairline on red fills. The light-theme comment says 6.6:1; the measured value is 6.08:1.
2. **Noir cliché risk.** Blood red, a black field and a high-contrast serif is the default look of most Mafia apps on the Play Store. Keep red to the act button and the morning's death rule only. No bullet holes, blood spatter, fedoras, cigars, Tommy guns or the «Хрещений батько» puppet hand, in the art or the UI. Make the morning "newspaper" purely typographic. Let sodium light and wet-asphalt texture carry the noir, not red. Have a design critic check the result against `docs/research/design-human.md`.
3. **Playfair on buttons.** `theme.css` sets letter-spaced Playfair 700 caps at 17 px on buttons. Hairlines thin out on low-dpi Android at night. Use Geologica for button labels and keep Playfair for names, titles and the headline.
4. **Emoji.** §6.1 writes «👍/👎». CLAUDE.md forbids emoji icons, so draw them as SVG glyphs.
5. **The mafia card at 30 players** lists up to 8 names, which will not fit 320 × 568 with full-bleed art. Show numbers first (B2), wrap to two lines and give the art a fixed proportion of the card height. Add this state to `fit-check`.
6. **Images: decode and memory.** 14 full cards decoded for the setup list and the host table is about 40 MB of bitmaps on an old phone. Ship **thumbnails** (about 160 px, or one sprite) for lists and full images only for the card and the gallery. Use `decoding="async"`.
7. **The service worker re-downloads everything on each release.** `sw.js` names the cache by build hash and runs `cache.addAll` with `cache: 'reload'`. Every PWA update re-fetches all the voice and art (about 3–4 MB, against today's 404 KB build). Copy unchanged hashed files from the previous cache during `install`, or keep a separate immutable media cache.
8. **The voice source.** "Cloned from a public-domain reference" still clones a real person's voice. Prefer a stock model voice or a recording by a consenting person, and write the consent down in `mafia-voice.md`. Have a native speaker check the stress in «Купідоне», «Маніяче», «Путано», «Журналісте» and «залишає». Keep the wake/choose/sleep lengths within ±0.3 s (R§5.3), and test that in the build.
9. **Voice line set.** Missing or mismatched lines:
   - host-mode morning lines (B3);
   - the narrated mode's per-role "tap the phone" wording (B1);
   - «Нікого не виганяти» (M5);
   - «Новини» for Cupid (M3).

   Update the count. Don't keep "71" as a fixed number.
10. **Art and copy for «Самогубець»** must not depict self-harm. Store policies, and taste, apply. Use a figure raising a hand to volunteer, or a theatre mask. Do the same check for «Путана»: suggestive, not sexualised (a door left ajar, lipstick on a glass).
11. **«Підйом усіх»** is club jargon. If kept, call it «Нічия вдруге — голосувати, щоб вийшли всі».
12. **«Кого ти підозрюєш?»** Civilians will ask what happens to their answer. The rules should say «Відповіді мирних ніхто не бачить — це прикриття».
13. **Thumb zone.** The pass round's list of up to 30 names scrolls. Keep «Нікого» and the confirm control in the fixed bottom zone (deal v2's `clamp(120px, 20vh, 168px)`), never at the end of the list.
14. **The game screens are always dark, but Day happens on them.** That is fine by CLAUDE.md. Give Day a clearly different header («Ранковий випуск», the double rule) so players can tell night screens from day screens at a glance.
15. **Light theme.** «Ранкова газета» at `#ebe6da` with red `#a81220` passes (6.08:1). The switch from the light setup to the dark deal must be a quick fade (≤ 200 ms), not a white flash on a dark-adapted room.

---

## What is good and should stay

- Pure, serialisable game logic with the R§4.4 edge-case table as unit tests.
- Reusing deal v2 (`useReveal`, `PassButton`, the guards) without forking it.
- The mafia knowing each other from their cards instead of an acquaintance night: fastest start.
- Calling dead roles with equal timing in voiced modes.
- The app records what the room decided and never decides a vote.
- Scoping the look under `:root.game-mafia` so Spy is untouched.
