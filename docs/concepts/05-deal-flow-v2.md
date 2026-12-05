# Concept: deal flow v2 — the role stays until it is passed on

> **Update 1.4:** the owner replaced every press-and-hold with a tap. The pad now opens the card on a deliberate tap (a swipe or a long rest opens nothing); a quick re-check opens on a tap and hides on a second tap or after 8 s. Every other guard below is unchanged.

Status: proposal for review (December 2026), based on player feedback after 1.1.0.

## Problem

Today, on the deal screen:

1. The player holds the pad at the bottom; the role card shows while the finger is down.
2. Releasing hides the card.
3. To hand over, the player must press a small «Далі: <name>» button in the **top-right corner** (placed there on purpose, far from the pad, so a double tap can't open the next card).

Players report that they forget step 3: they release, hand the phone on, and the **next player holds the pad and sees the previous player's role**. The "next" control is also out of thumb reach on tall phones, near the camera island.

## Proposal

Per player *i* the screen has three states.

### A — Hand-over (not seen yet)

- Big name: «ГРАВЕЦЬ 3», lead «Передай телефон» / «Почнімо з тебе», «Решта — не підглядайте», redaction bars.
- The hold pad at the bottom, in the thumb zone: «ТРИМАЙ · щоб побачити роль».
- Hand-over guard: input ignored for 450 ms after the state appears (unchanged).
- A deliberate press (200 ms, the pad fills smoothly) opens the role → **B**. In *tap* mode a single tap opens it.

### B — Role open

- The role card (same slab design) **stays after the finger lifts**.
- In the same thumb zone where the pad was: one big fluoro button
  «Сховати й передати → Тарас» (last player: «Сховати · ролі роздано»).
- The button cannot be triggered by the finger that opened the card: it reacts only to a **new press that starts on the button**, and only after the card has been visible for 600 ms. Keyboard activation (Enter/Space) is allowed after 600 ms.
- Pressing it hides the card synchronously, advances to player *i+1* and shows their **A** with the hand-over guard. A double tap on «передати» therefore lands on the next player's pad, which ignores input for 450 ms and needs a hold anyway.
- The open count is recorded on each opening (public audit at round start, unchanged).

### A′ — Seen, but hidden

Reached when the app loses focus, the screen turns off, the back button opens the leave dialog, or the app restarts mid-deal while the card was open.

- Cover lead «Роль сховано», the same name.
- Bottom: the pass button (primary, the expected action) and above it a compact hold strip «Тримай — глянути ще раз» (opening again counts as a re-open in the public audit).

## Settings

«Як відкривати роль: Утриманням / Дотиком» — only *how the card opens* differs; in both modes it stays until passed. The old 8-second auto-hide of tap mode goes away.

## Unchanged

- Re-checking a role during the round («Моя роль») keeps hold-to-view (the phone isn't being passed along a chain there).
- Roles hide immediately on blur, pagehide, visibility change, freeze and the native pause event; FLAG_SECURE on game screens.
- The deal and the open card fit without scrolling on 320×515 phones.

## Considered and rejected

- **Auto-hide an open card after N seconds**: it would reintroduce the original bug (the card hides, the phone is passed, the next player opens the previous role). The open card is the cue to pass; leaving the app hides it anyway.
- **Pass by swiping the card away**: discoverability is poor for a party of first-time players; a labelled button is clearer.
- **Hold-to-confirm on the pass button**: slower for every player, every round; the "fresh press" rule already rules out accidental passes from the opening hold.

## Risks

- A player opens the card and puts the phone on the table face-up: the card stays visible. Mitigation: the dark stage, small secondary text, and the hide-on-screen-off rule; it is also the visible, explicit state players asked for.
- Muscle memory from 1.1.0 (release to hide): the button label says what happens; the rules screen and the hint under the card are updated.

## Revised after critique (accepted, December 2026)

An independent review accepted the direction and changed the details; the build follows this section where it differs from the text above.

1. **Arming rule instead of "fresh press + 600 ms".** The pass button is a separate element and stays disarmed (ink outline, `aria-disabled`) until the opening finger or key has been released, the card has been visible for 600 ms and 200 ms have passed since the release. Once armed it fills fluoro (≈150 ms) and accepts a keyboard or screen-reader click (`detail === 0`, never a key repeat) or a clean tap: a press that starts after arming, lasts under 700 ms and moves under 12 px. A resting thumb or the release of the opening hold can never pass.
2. **Open-card hand-over is the remaining risk and is designed against:** the last player's button reads «СХОВАТИ · усі ролі роздано»; an open card hides itself after 60 s into **A′** (whose main action is passing, so the original bug does not return); players who played 1.1.0 get a one-off note on their first deal («Нове: роль лишається, доки не натиснеш «Передати»»); the rules describe the new hand-over for host mode. *Release = pass* is the documented fallback if field tests show cards being handed over open.
3. **One fixed-height bottom zone** shared by A, B and A′ (`clamp(120px, 20vh, 168px)`), so the card never re-measures and controls never move: A — the hold pad fills it; B — the pass button at its bottom; A′ — a 48 px hold strip above the pass button.
4. **A′ entry guard:** the pass button ignores input for 450 ms after A′ appears *and* after any dialog closes (a double tap on «Продовжити гру» cannot pass).
5. **Screen capture** starting while a card is open hides it (iOS).
6. **The «Дотиком» setting is removed.** With the card staying open, tap-to-open saves 200 ms and re-opens the brushing leak during the hand-over. Keyboard and screen-reader activation open the card directly.
7. **Wording:** «ПЕРЕДАТИ · далі: {name}» (no dative of names), «СХОВАТИ · усі ролі роздано», A′ «Роль сховано» / «Ще один погляд побачать усі.» / strip «Тримай — глянути ще раз». The «Далі» button, «До гри» and the "press Далі" hints go away. The «Моя роль» re-check keeps hold-to-view with its own strings.
8. **Top band:** only the counter and ⋯ (hard to reach on purpose); nothing needed during the deal sits near the camera.
9. **Motion:** the card fades in (120 ms), hiding is instant, the next player's cover slides in (180 ms) so the change of player is visible; haptics 18 ms on open, 8 ms on pass, the same for spy and civilian. No motion under `prefers-reduced-motion`.
