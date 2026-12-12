# Research: where the app should grow next

Researched 11–12 December 2026, at version 1.4.0 (commit `4a484a7`). This document recommends; nothing in it is decided.

**The answer in one paragraph.** The app is ahead of its distribution. Four releases have 2–3 APK downloads each, there is no public web address, and about a third of Ukrainian phones (iPhones) cannot run it at all. Every new game multiplies a number close to zero. So the next step is to open the door: **publish the web version that already exists, with invite links for online rooms**; then get a **verified Android identity and a Google Play listing** before Google's 2027 rules make the current APK hard to install; then add **one new game, a team word-explaining game**, the format with the clearest evidence of Ukrainian demand.

## 1. Where the app stands

| | State on 12 December 2026 |
|---|---|
| «Шпигун» | Offline and online, released (1.4.0) |
| «Мафія» | Offline with the recorded narrator, released. Online is built and hidden by a build flag (`VITE_MAFIA_ONLINE`) until device checks |
| «Бункер» | Offline built on `main`, not in a release yet. Online in progress |
| Android | APK through GitHub Releases, self-updating |
| iOS | Project compiles in CI; never run on real hardware |
| Web / PWA | Works, tested in Playwright on WebKit and Chrome, **published nowhere** (GitHub Pages is off for the repository) |
| APK downloads | 1.1.0: 2, 1.2.0: 3, 1.3.0: 3, 1.4.0: 2 (GitHub's public counters; they include the owner's own phones and self-updates) |
| Repository | 0 stars, no issues, no outside feedback channel visible |

Findings from the code that shape the options:

- The online join is **code only**. There is share text with the room code, but no link that opens the room, so every guest must first find and install an APK.
- The build already uses relative paths (`base: './'`), a strict CSP in a meta tag and a service worker with a safe update banner. It can be served from a subfolder of any static host unchanged.
- `index.html` and the manifest still describe a one-game app («Шпигун»).
- An extra relay is already a build-time setting (`VITE_NET_EXTRA_RELAYS`).
- No game keeps scores across rounds.
- Backups contain only Spy's data.

**Limits of this research.** Nobody publishes reliable numbers on what Ukrainian groups play, and the searches found none. Evidence below is store listings, editorial lists and community sizes. Google Play review text was not readable, and Reddit was not used. Review samples are small. Store figures are a snapshot of one day.

## 2. What the research says

### 2.1 What groups play

- **The impostor wave is the same game as ours.** One pass-the-phone impostor app holds 4.6 from 7,600 ratings on the US App Store and has 18 extra languages, none of them Ukrainian ([listing](https://apps.apple.com/app/id6748455155)). A third-party roundup credits another one with over 10 million Android installs ([roundup](https://www.lilachbullock.com/free-spy-games/); not verified). In Poland, impostor and forehead-guessing apps sit in the party charts ([Polish chart](https://apps.apple.com/pl/iphone/charts/7019), [example](https://sourceforge.net/app/impostor-po-polsku/android/)).
- **The niche is open but closing.** A newer app already offers location, near-word and drawing modes in Ukrainian for 3–20 players on one phone, with ads and a weekly subscription, and has 4 ratings so far ([listing](https://apps.apple.com/app/id6792732486)).
- **Explaining words in teams is proven in Ukrainian.** Several separate developers ship Ukrainian versions: one with 13,500 words, ads and a subscription ([listing](https://apps.apple.com/ua/app/%D0%B5%D0%BB%D1%96%D0%B0%D1%81-%D1%83%D0%BA%D1%80%D0%B0%D1%97%D0%BD%D1%81%D1%8C%D0%BA%D0%BE%D1%8E/id6745406565?l=uk)), one for iPad ([listing](https://apps.apple.com/lc/app/%D0%B0%D0%BB%D1%96%D0%B0%D1%81-%D1%83%D0%BA%D1%80%D0%B0%D1%97%D0%BD%D1%81%D1%8C%D0%BA%D0%BE%D1%8E/id1596642752)), and one by a Ukrainian developer with a military vocabulary ([dev.ua](https://dev.ua/news/alias-1785751821)). The search found none with online rooms.
- **Ukrainian editorial lists** name Mafia, pantomime and word explaining for groups ([tsn.ua](https://tsn.ua/ukrayina/top-10-nastilnih-igor-populyarni-nastilki-v-ukrayini-2158420.html), [fair.org.ua](https://www.fair.org.ua/ihry-dlia-kompanii-za-stolom-shcho-peretvoriuiut-zustrichi-na-iaskravi-spohady/)), and Ukrainian-made editions of a spectrum-guessing game and a team code-breaking game ([vikna.tv](https://vikna.tv/styl-zhyttya/podorozhi/nastilni-igry-dlya-kompaniyi-u-shho-pograty-z-druzyamy-pid-chas-zustrichej/)).
- **Bunker and Mafia have a large online scene, served in Russian.** The Discord server of one bunker site lists about 79,000 members and plays Bunker and Mafia among others ([Discord](https://discord.com/servers/bunker-or-onlajn-igry-725334064751706114)). We found no comparable Ukrainian-language place. This supports finishing both online games.
- **Online party games win by link.** The two best-known browser party games need no account and no download: you send a link and play ([official word-grid site](https://www.codenamesgame.com/play-online), [overview](https://www.thegamer.com/best-free-web-browser-party-games/)).

### 2.2 What users ask for and complain about

`game-ux.md` already covers about 100 reviews: ads, unclear rules, crashes with many players, the same spy again, repetition, paywalls. The new look adds:

- a request for play without internet, and complaints about bots in public rooms and a player not getting the word online ([listing](https://apps.apple.com/app/id6748455155));
- subscription prices of $3.49–6.99 a week as the norm, which makes "free, no ads, no account" a real difference;
- voice-over, points, seasonal packs and chaos modes in competitors' change logs;
- fatigue when packs are sold separately and repeat ([TWiT on party apps](https://twit.tv/posts/tech/best-ios-party-game-apps-2026)).

### 2.3 Distribution facts

| Fact | Meaning for us |
|---|---|
| Ukraine's phones: 64.2 % Android, 35.7 % iOS in August 2026; the split moves by several points a month ([StatCounter](https://gs.statcounter.com/os-market-share/mobile/ukraine)) | In a party of 8, expect about 3 iPhones. Online play is blocked for mixed groups today |
| Google requires apps on certified Android devices to come from a verified developer. First four countries since 30 September 2026, **worldwide in 2027** ([Android blog](https://android-developers.googleblog.com/2026/06/android-developer-verification.html)) | Our only channel, the APK, gets much harder to install unless the owner verifies |
| Unverified apps stay installable through an "advanced flow", reported as developer mode, a restart and a 24-hour wait ([Help Net Security](https://www.helpnetsecurity.com/2026/06/19/android-developer-verification-rollout-markets/), [The Hacker News](https://thehackernews.com/2026/06/google-sets-sept-30-deadline-for.html)) | Nobody does this at a party |
| A full account costs $25 and needs identity verification. A free limited account needs no ID but allows few devices: Google's blog says 20, its help page 50 ([help](https://support.google.com/android-developer-console/answer/16561738?hl=en)) | The limited account is too small for public releases |
| New personal Play accounts need a closed test with 12 testers opted in for 14 days in a row ([Play help](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)) | Two weeks plus finding 12 people |
| Play's install-permission policy exists to stop apps updating themselves outside Play ([policy](https://support.google.com/googleplay/android-developer/answer/12085295?hl=en)) | The Play build must drop the updater and `REQUEST_INSTALL_PACKAGES` |
| F-Droid needs a free-software licence and builds from source; self-updates must be opt-in; non-commercial assets are accepted if they may be redistributed ([policy](https://f-droid.org/en/docs/Inclusion_Policy/)) | Our "All rights reserved" licence rules it out |
| F-Droid has a party-game category with impostor, Mafia and word-guessing apps ([category](https://f-droid.org/en/categories/party-game/)) | An ad-free rival is already there: [Impostor MX](https://apt.izzysoft.de/fdroid/index/apk/com.impostormx.org?repo=main), GPL, offline, several languages |
| Apple's programme costs $99 a year ([Apple](https://developer.apple.com/programs/whats-included/)) | Plus a Mac and a real iPhone for testing |
| Safari deletes a site's storage after 7 days without a visit; apps added to the home screen are exempt ([WebKit](https://webkit.org/tracking-prevention/)) | Fine for guests; people with their own modules need the home-screen install or a backup |
| GitHub Pages: 1 GB site, soft 100 GB a month ([limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)) | Our build is 3.3 MB, so roughly 30,000 full first loads a month, free |

**Word of mouth.** Telegram is the main news source for 62 % of Ukrainians in an Ipsos survey of November 2025 ([dev.ua](https://dev.ua/en/news/telegram-became-the-main-source-of-news-for-ukrainians-in-2025-ipsos-study)). A link that opens the game in two seconds travels through chats. An APK with an "allow unknown sources" step does not.

### 2.4 Languages

- **Ukrainian abroad comes first.** 4.41 million people from Ukraine were under temporary protection in the EU on 30 June 2026 ([fakty.com.ua](https://fakty.com.ua/ua/svit/20260811-u-yes-kilkist-ukrayintsiv-pid-tymchasovym-zahystom-zrosla-do-4-41-mln/)), most of them in Germany, Poland and Czechia. They need no translation, only a way to get the app. Online play suits them especially.
- **Ukrainian is under-served.** 41 of the 100 most popular apps in Ukraine had no Ukrainian version in a 2024 count ([dev.ua](https://dev.ua/en/news/zastosunky-1735820075)).
- **English and Polish put us in a crowded field**, against apps with thousands of ratings. They help mixed groups (a Ukrainian host with foreign friends) more than they win strangers.
- **Party content must be rewritten, not translated.** Even Jackbox localised gradually, starting with four languages where demand already existed, and wrote new prompts for each ([Jackbox](https://www.jackboxgames.com/blog/how-were-bringing-jackbox-games-to-countries-around-the-world)). For us this means 480 locations, the Bunker cards and the Mafia voice.

## 3. Candidate directions

Effort is for one developer with AI agents: **S** up to a few days, **M** one to three weeks, **L** a month or more. "Fit" is fit with the rules in `CLAUDE.md`.

### 3.1 Overview

| Direction | Value | Effort | Risk | Fit | Prerequisites |
|---|---|:-:|---|---|---|
| **Public web version + invite links** | Very high: iPhones, no install, online by link | S–M | Low–medium | Full | Owner's yes to a public address |
| **Android verification** | High: protects the only channel | S | Low; high if ignored | Full (the owner's identity, not the players') | Owner's ID, $25 |
| **Google Play** | High: trust, search, updates | M | Medium: review, testers, tax and contact data | Good, with a separate build | Account, 12 testers, privacy policy, age rating |
| **New game: explain the word, in teams** | High: proven local demand | M | Low: no secret deal, crowded field | Full | Own name; a checked word list |
| **Finish online Mafia and Bunker** | High | M (in progress) | Medium: network cases on real phones | Full | Device checks |
| Near-word mode for Spy | Medium–high | S–M | Low | Full | 150+ good word pairs |
| Module sharing by link / QR | Medium | S | Low | Full | Public web address |
| Own extra relay | Medium: insurance | S | Low | Allowed by concept 07 §2.5 | Owner's Cloudflare account or public `wss://` at home |
| Accessibility | Medium: high for the few who need it | M | Low | Full | A decision on spoken secrets |
| Score across rounds | Medium | S | Low | Full if optional | — |
| Second screen / streamer view | Medium | M | Medium: leaks | Good if public data only | Online Bunker and Mafia released |
| English interface | Medium | L with content | Medium: upkeep doubles | Rules allow it | Store or web presence |
| iOS App Store | Medium once the web version exists | M + $99/year | Medium | Full | Mac or macOS CI signing, iPhone |
| Voice for more games | Low–medium | S–M per game | Licence | Good | — |
| Tablet table mode | Low | M | Low | Good | — |
| F-Droid | Low in Ukraine | M | Licence change is permanent | Good | Free licence |

### 3.2 Notes on each

**Public web version.**
- Serves iPhones without Apple's fee, and lets anyone join a room from a chat.
- One address also becomes the "share" target, the landing page and the proof for store listings.
- *Risks.* Web players can open dev tools. Online Spy already accepts that; online Mafia should stay off the web until its vault passes the device checks, as concept 10 asks. Browsers cannot block screenshots or guarantee wake lock. `frame-ancestors` does not work in a meta CSP, so a small anti-framing check is needed. A GitHub project page shares its origin, and therefore its storage, with every other page of the same account; a custom domain avoids this.
- *Privacy.* The host sees visitors' IP addresses, as GitHub already does for downloads. The rules and the settings text need one honest line about it.

**Android verification and Google Play.**
- Verification is worth doing even without Play, because it keeps the GitHub APK installable in 2027.
- Play adds search and trust. It needs a build flavour without the updater, an AAB, the content rating (Bunker has a 16+ module), a data-safety form that correctly describes relay traffic, and a decision about signing: enrol with the **existing** key, or a Play install and a GitHub install cannot update each other.
- The narrator is CC BY-NC. A free app without ads is probably non-commercial, but this is not legal advice. Any paid feature would require re-recording it.

**iOS.** The web version covers most of the need. Revisit it when people ask for it or when a Mac and an iPhone are at hand. Guideline risk is low because the app has real native behaviour.

**F-Droid.** It requires giving the code a free licence, which cannot be withdrawn from released versions and would allow clones. Its Ukrainian audience is small. Not now. Its future under Google's verification is also unclear.

**English.** The message catalog makes the interface an M job. Content, rules and voice turn it into an L, and every later feature then costs more. A good first step, after the web version, is **interface + Spy content only**, hidden for games without English content. Polish should wait for a native speaker who volunteers.

**Content tools.** Modules already export as text. With a public address, a module can travel inside a link (`#m=…`), with nothing uploaded. 24 locations fit in a link; a QR code fits too, though scanning needs no camera code of ours because the phone's own camera opens it. Imported links must pass the same parser and caps as files, and need a confirmation before saving. A public module catalogue would need moderation: avoid it, and collect good modules through GitHub or Telegram by hand.

**Second screen / streamer view.** A read-only page that joins an online room and shows only public state: the Bunker board, the Mafia vote, the timer. It must receive no secret even in encrypted form, because a browser on a TV is easy to inspect. Online Mafia's vault makes that possible; online Spy's trust model does not. It turns a stream into promotion, but only after the online games are public.

**Scores.** An optional running table («Рахунок вечора») per roster, off by default, shown only after a round. It should not ask who won unless the group turned it on. The team word game needs team scores anyway, so build the shared piece there. Tournaments need accounts or a server to mean anything: no.

**Accessibility.** The app already uses live regions and respects reduced motion. Missing: a TalkBack and VoiceOver pass, large system fonts, and the main conflict: a screen reader would **speak the secret role aloud**. A role should be announced only after a separate action, with a hint to use an earphone. Make one audit milestone and then keep it in the checklist.

**Own relay.** Nine public relays passed the probe, but seven run the same software and the test came from one home line. The Cloudflare Worker from concept 07 is the better option; the TrueNAS box depends on home power and upload. Do it when real players arrive, or at the first relay outage, and run the planned test from a Ukrainian mobile network before that.

**Voice.** A short spoken intro and vote countdown would suit Bunker. Mafia needs the voice because eyes are closed; the other games do not. Audio also grows the bundle.

**Table mode.** Bunker already has a public board readable from the middle of the table. Extend that per game when a tablet is actually in use, not as a project.

## 4. New games: six mechanics

Mechanics only. Each needs its own name, rules text, content and look. Several familiar names are trademarks and must not appear in the app or the store text.

| # | Mechanic | One phone | Online by room code | Effort | Verdict |
|---|---|---|---|:-:|---|
| 1 | **Explain the word in teams**: make your team say it without using it or its root, against the clock | Excellent. The speaker holds the phone, taps «Вгадали» / «Далі», hands over at the end of the turn | Good later: the word goes only to the speaker, the opposing team sees it to catch mistakes | M | **Build next** |
| 2 | **Near-word spy**: everyone has a word, one person has a similar one and does not know it | Excellent: the current deal and association round | Good: the current online Spy | S–M | **Second**, as a Spy mode |
| 3 | **Guess the point on a scale**: one player sees a target between two opposites and gives a clue, the team turns the dial | Very good: one secret look, then a public dial | Good: tiny state | M | Third; small content, calm, 2+ players |
| 4 | **Word grid with two captains**: clue several of your words at once | Weak: two people need the secret key while everyone needs the board | Very good | M–L | Only as an online game |
| 5 | **Invent a false definition**: mix your fake answer with the true one and vote | Slow: everyone types in turn | Very good | M–L | Later; needs 300+ checked rare words |
| 6 | **Draw and guess in a chain** | Fair for 4–8 players, long waits | Best format, but drawings press on the 21 KB message cap | L | Later; largest change to the protocol |

**Why number 1 wins.**
- It fills a gap. All three current games are about lying and voting, and they need at least 3–5 people and some nerve. This one works for families, children and newcomers, and starts at 4 players (or 2–3 in a "guess together" variant).
- The fast start holds: two teams, one tap, go. Names stay optional.
- It needs no secret deal. The only secret is the current word, seen by the person who holds the phone, plus a cover between turns.
- It is the cheapest game to test: pure logic, one timer, one list.
- *The real cost is content:* at least 1,500 common Ukrainian words in three difficulty levels, checked for spelling, duplicates, war-sensitive and hyper-local words. Rivals advertise 13,500, but a group uses about 100–150 an evening, so quality matters more than the count.
- *Our difference:* no ads or paid packs, own word sets, the app's look, and later online rooms, which we did not see in Ukrainian rivals.

**Why number 2 is close behind.** It is the cheapest new experience, because the engine, deal and online rooms exist. It is a variation, though, so it does not widen the audience. Note one rule conflict: the screen must not call the player a spy, and the app must say clearly before the deal that anybody may be the odd one out.

## 5. Ranked recommendation

Baseline, not ranked: **finish what is started.** Release offline Bunker, run the device checks for online Mafia, complete online Bunker. The web work below barely touches those files and can run in parallel.

### 1. The open door: a public web version with invite links

Almost all of the work is done and invisible to the world. Publishing it costs nothing, opens the app to the third of Ukrainian phones that are iPhones and to Ukrainians abroad, and removes the installation that now blocks every online guest. It is also the only direction that makes the others worth more: new games, modules, languages and a second screen can all be shared by link. Everything stays inside the rules: static files, no server of ours, no accounts, no analytics. The price of being wrong is small, because the page can be taken down.

### 2. A verified Android app, then Google Play

This is the one direction with a deadline. When Google's rule goes worldwide in 2027, an unverified APK will need a procedure no party guest will follow, and today's whole distribution and update path depends on that APK. Verify first (the owner, $25, an ID), keep GitHub Releases, then add Play as a second channel with its own build flavour. Find the 12 testers through the web version. That is one reason it comes second, the other being that only the owner can start it.

### 3. The fourth game: explain the word, in teams

The clearest Ukrainian demand we found, a good fit for one phone, and the first game here that is not about deception, so it reaches families and smaller groups. It is also a fair test of whether a fourth game can be added in one to three weeks by following `ADDING-A-GAME.md`. Its team score becomes the shared score component. Start it after the web version is live, so that its first players can arrive by link.

**Next in line:** the near-word Spy mode, module links, the extra relay, an accessibility audit, then English for the interface and Spy.

**Not now:** F-Droid, tournaments, a public module catalogue, Polish, a native iOS release, drawing games.

## 6. First milestone for number 1: «Відчинені двері»

**Goal.** Someone gets a link in Telegram, taps it on any phone, and is in the game or the room with no installation.

Until the owner approves the public address, everything except step 1's final switch can be built and tested locally.

### Scope

1. **Publishing.** A workflow that builds and deploys `dist/` to GitHub Pages **on release tags only**, after the same checks as CI. Pages is switched on by the owner.
2. **Room links.** `…/#r=482109375512&g=spy`. The code sits in the fragment, so it never reaches the web host. The app reads it at boot, validates it with `normaliseCode`, removes it from the address bar and history, and opens the join screen with the code filled in. The player confirms with one tap; a link never joins by itself and never interrupts an unfinished round without asking.
3. **Sharing.** «Поділитися» in the lobby (today it sends only the code) sends the link and the readable code. A share action in the game menu sends the plain address.
4. **First impression.** Title, description and manifest for a collection of games, PNG icons at 192 and 512, a static preview image for chats.
5. **Home-screen hint.** One quiet line in Settings on how to keep the app on the phone, and on iPhone a warning in the module library that Safari may delete modules after 7 days. No pop-up, nothing before the first deal.
6. **Web hardening.** Refuse to run inside a frame. Keep online Mafia off in this build. Leave the Android updater untouched.

**Out of scope:** opening links inside the Android app (verified links need a file at the domain root, so decide the domain first), module links, custom domain, English.

### Files and areas

| Area | Change |
|---|---|
| `.github/workflows/pages.yml` | New: build and deploy on `v*` tags, pinned actions, least permissions |
| `src/core/net/code.ts` or a small `src/core/platform/link.ts` | Build and parse the link: pure, length-capped, unit-tested, kept out of the lazy net chunk |
| `src/main.tsx`, `src/boot.ts` | Read the fragment once after boot and route to the join screen |
| `src/core/screens/online/Shared.tsx` | Pre-filled code; share with a link |
| `src/core/i18n/uk/online.ts`, the games' `online.ts`, `settings` | Text |
| `index.html`, `public/` | Metadata, icons, preview image |
| `src/core/ui/sw-register.ts` | Verify updates on a subfolder address |
| `tests/unit/`, `tests/e2e/online.spec.ts` | Link parsing; opening a link, bad links, a link during a round |
| `README.md`, `SECURITY.md`, `docs/RELEASING.md`, `CLAUDE.md` rule 5 | The address, hosting privacy line, release step |

The link must also say **which game** the room plays, because joining from the wrong game ends in «Це код кімнати іншої гри.» Use `#r=<code>&g=spy`, check the id against the registry, and show the normal join error for a game this build does not offer online.

### Done means

- [ ] A fresh iPhone (Safari) and a fresh Android phone (Chrome) open the address and deal a Spy round in under 15 seconds, then again in flight mode.
- [ ] A link sent in Telegram takes a second phone into a running lobby with one confirming tap, including from Telegram's built-in browser.
- [ ] A 4-phone online Spy round works with web and APK players mixed, one of them on a Ukrainian mobile network.
- [ ] Malformed, oversized and expired links show the normal join error; unit and e2e tests cover them.
- [ ] The host receives requests for static files only: checked in the network panel that no code, name or game data is in any request.
- [ ] A second release updates the site without breaking a running round.
- [ ] Layout sweep passes at 320 px with Safari's bars visible.
- [ ] README and the security notes describe the web version.

**Estimate:** about a week, plus an evening with real phones. A real iPhone is needed; Playwright's WebKit is not a substitute.

### How we will know it helped, without analytics

GitHub's own release download counters and repository traffic, the number of people who write to a feedback address or Telegram chat, and what friends say after a party. If after two months nobody outside the owner's circle plays, revisit the order before building a fifth game.

## 7. Decisions for the owner

1. Is a public web address acceptable, and should it be `volodymyr-holovan.github.io/shpyhun` or a custom domain? A domain (a small yearly cost) avoids shared storage and allows Android links later. Changing the address afterwards loses players' saved modules.
2. Will you verify as an Android developer with your own identity and $25? Check the current conditions before paying; the published device limits for free accounts already disagree.
3. Is the team word game the right fourth game, and what is it called?
4. May the app have a public contact (Telegram or e-mail) for feedback?
