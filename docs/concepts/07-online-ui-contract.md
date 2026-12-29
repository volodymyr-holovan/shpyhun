# Online «Шпигун»: the contract for the screens

Status: stage 1–2, December 2026. Since online Mafia M0 the game-agnostic screens (entry, search, band, connection sheet, name and person sheets, leave dialog, late-join prompt) live in `src/core/screens/online/Shared.tsx`; the net store also has `asking`, `slice`, `admit`, `deny`, `setOpen`, the errors `denied` and `wrong-game` and the notice `too-big`. This is what the online screens may rely on. Since every game has rooms, the frame is shared too: `Room.tsx` (`RoomScreen`: door, search, sheets, leaving), `Deal.tsx`, `OwnCard.tsx`, `Step.tsx`, `AdminMenu.tsx`, `core/net/shell.ts` and `core/ui/online-flag.ts` (docs/ADDING-A-GAME.md, «Online»). The logic is in `src/core/net/` (any game) and `src/games/spy/online/` (Spy); the concept is `07-online.md`. Screens live in `src/games/spy/online/screens/` and `src/core/screens/` (the UI agent's files).

## Loading

Online code is never part of the offline bundle. Load it on the player's choice:

```ts
const { openSpyOnline } = await import('../online/store');
const spy = await openSpyOnline(); // one instance per app run
```

Nothing in the offline path may import `src/core/net/**` or `src/games/spy/online/**` statically. The chunk is about 19 KB gzipped (net) plus the Spy rules.

## The store

`spy.net` is the game-agnostic part (`NetStore<SpyRoom>`, from `src/core/net/store.ts`).

| Signal | Type | Meaning |
|---|---|---|
| `net.phase` | `'idle' \| 'searching' \| 'joined' \| 'failed'` | No room; joining (up to 30 s); in the room; stopped with `error`. |
| `net.error` | `'no-relay' \| 'not-found' \| 'kicked' \| 'denied' \| 'full' \| 'moved' \| null` | Why `failed`. `full`: the room has as many players as the game takes; its host says so at once (from 1.10 on). `moved`: this device's seat went on with another device of the same name (`07-online.md` §18.2). |
| `net.strayed` | `{ game, code } \| null` | The code is of another game's room: the entry goes there and clears it. |
| `net.code` | `string \| null` | The code as shown: «A7K3M»; an old one «4821-0937-5512». |
| `net.me` | `Pid \| null` | This phone's player id. |
| `net.members` | `Member[]` | Players in join order. Each member has: `pid`; `presence` (`'online' \| 'unstable' \| 'offline'`); `host`; `admin` (holds the rights); `acting` (acts for an absent admin); `me`. Names come from `spy.view.players`. |
| `net.amHost` | `boolean` | This phone holds the game. It shows only in the connection sheet. |
| `net.amAdmin` | `boolean` | This phone may use admin actions now: it is the admin, or acting for one. |
| `net.canTransfer` | `boolean` | This phone may hand the admin's rights on: only the head of the signed chain can. |
| `net.returning` | `boolean` | While `searching`: going back to a seat of this player, not looking for a room. |
| `net.status` | `ConnStatus` | Connection details (below). |
| `net.notices` | `NetNotice[]` | One-off messages; show each once, then call `net.dismiss(n)`. |
| `net.profileName` | `string` | Optional name of this device (saved). |
| `net.resumable` | `{ game, code, savedAt } \| null` | A room this phone can rejoin (6 h): the app was killed, or «Вийти» was tapped during a game. The menu offers the same room from `core/state/dropped.ts` without loading any online code. |

`ConnStatus` has these fields:

- `open` / `total`: relays connected / in use.
- `lost`: no relay for 15 s («Немає зв’язку»).
- `host`: `'waiting'` when the host has been silent for 35 s («Чекаємо на хоста…»).
- `clockIssue`: «Перевір час на пристрої».

`spy.view` is a `SpyView | null`, this phone's view of the game. It holds only its own card: never another player's card, the location (except as its own card), or the spies before the reveal.

| Field | Meaning |
|---|---|
| `phase` | `'lobby' \| 'deal' \| 'round' \| 'vote' \| 'results' \| 'reveal'` |
| `round` | 1, 2, … |
| `settings` | The admin's settings: mode, spies (0 = auto), timer (s; −1 auto; 0 off), module names, rules, `allowGuess`. |
| `seated` | This phone is dealt in. When false outside `lobby`, show «Ти в наступному раунді». |
| `card` | This phone's card: `{ title, note, spy }`. Show it behind «Показати» / «Сховати», as offline. Null when not seated. |
| `canGuess` | True only on a spy's own phone, while a guess is allowed. «Я знаю локацію» belongs inside the open card. |
| `players` | One entry per player: `pid`, `name`, `seated`, `ready` (has looked at the card), `checks` (public re-check count), `voted` (has a ballot; not for whom), `me`. |
| `starter` | Who asks first (from `round` on). |
| `timer` | `{ total, left, running }` in ms, or null. `left` follows `spy.now` (room time, ticks every second). |
| `locations` | The public list of the round. |
| `vote` | `{ open, mine, voted, total, tally, missing }`. `tally` is `[{ pid, name, votes }]`, most first, **only after the vote closed**. `missing` = seated players without a ballot. |
| `guess` | The spy's guess `{ by, text, ok }` after it was made. |
| `reveal` | `{ location, spies, theme }` in the `reveal` phase only. |

`spy.canDeal` is true when the admin can deal: 3–16 players, in the lobby or after a reveal.

## Actions

All of them are taps. Confirm the destructive ones (kick, transfer, guess, closing a vote with missing ballots) with a dialog, never with a hold.

| Action | Who | When |
|---|---|---|
| `spy.createRoom()` → code | anyone | no room |
| `spy.joinRoom(text)` → false if the text holds no code | anyone | no room |
| `spy.net.resume()` | anyone | `resumable` set |
| `spy.setName(name)` | anyone | any time (optional; default «Гравець N») |
| `spy.net.leave()` | anyone | in a room; a host hands the room to the next player first |
| `spy.pushSettings()` | admin | lobby, reveal (sends this phone's Spy setup) |
| `spy.deal()` → false if not possible | admin | `canDeal` (first round and «Ще раунд») |
| `spy.ready()` | seated | `deal`, after the card was shown and hidden once |
| `spy.startRound()` | admin | `deal` (without waiting for everyone) |
| `spy.recheck()` | seated | `round`/`vote`/`results`, each time «Моя роль» opens (counted publicly) |
| `spy.pauseTimer()`, `spy.resumeTimer()`, `spy.addMinute()` | admin | `round` |
| `spy.openVote()` | admin | `round` (also opens by itself when the timer ends) |
| `spy.vote(pid)` | seated | `vote`; may change until the vote closes; never oneself |
| `spy.closeVote()` | admin | `vote` (closes by itself when everyone voted) |
| `spy.continueRound()` | admin | `results` (the table plays on; the timer resumes) |
| `spy.guess(location)` | the spy | `canGuess`; one guess per round; ends the round |
| `spy.reveal()` | admin | `deal`/`round`/`vote`/`results` |
| `spy.net.kick(pid)` | admin | any time (not the host or the admin) |
| `spy.net.transferAdmin(pid)` | the admin itself (not an acting admin) | any time |
| `spy.net.appPaused()` / `spy.net.appResumed()` | the app shell | native pause/resume and `visibilitychange` |

The app never decides who the spy is: the tally is shown and the table decides. The only comparison is the spy's guess against the round's location.

## Phases and what to show

| Phase | Everyone | Admin | The spy |
|---|---|---|---|
| `lobby` | Code (copy; share: code and room link), players with presence and marks, settings summary | «Роздати» (`canDeal`), settings from Spy setup, kick, transfer | — |
| `deal` | Own cover → card → hide → `ready()`; «Ролі подивилися: x/y» | «Почати раунд» | — |
| `round` | Timer, «Моя роль» (`recheck()`), location list, starter, public re-check counts | pause, +1 хв, «Голосування» | «Я знаю локацію» inside the card |
| `vote` | «Хто шпигун?»: choose a player (two-column grid at 320 px), «Проголосували x/y» | «Закрити голосування» | as above |
| `results` | Tally (most first), «Не проголосували» if `missing` | «Грати далі», «Відкрити ролі» | as above |
| `reveal` | Location, spies, the guess if any | «Ще раунд» | — |

Secret screens (cover, card, guess picker) are routes declared in `isSecret`, so screenshots are blocked. Cards hide on blur and after 60 s, as offline (`core/ui/deal.tsx`).

Every online screen loads through `keepInRoom(net)` (`Shared.tsx`): behind another window (`appPaused`: a host hands the room on), back again or online again (`appResumed`), closing (`appClosing`: goodbye). The corner of every band of a room is `ConnBadge`: the room's code and ⋯, always; what is wrong with the line is said by `Trouble` in the place of the band's own words. Behind the corner `ConnSheet` (or the admin's menu) starts with `CodeBlock`.

## Errors and notices (Ukrainian text in i18n)

| State | Key | Text |
|---|---|---|
| `error = 'no-relay'` | `core.online.errors.noRelay` | «Немає зв’язку з сервером кімнат. Перевір інтернет.» + «Ще раз» (`core.online.retry`) |
| `error = 'not-found'` | `core.online.errors.notFound` | «Кімнату не знайдено. Перевір код.» + «Ще раз» |
| `error = 'kicked'` | `core.online.errors.kicked` | «Адмін вилучив тебе з кімнати.» |
| `joinRoom` returned false | `core.online.errors.badCode` | «У коді має бути 5 літер і цифр.» |
| `status.clockIssue` / notice `clock` | `core.online.errors.clock` | «Перевір час на пристрої: він помітно відстає або поспішає.» |
| `phase = 'searching'` | `core.online.searching` | «Шукаємо кімнату…» |
| `status.host = 'waiting'` | `core.online.waitingHost` | «Чекаємо на хоста…» |
| `status.lost` | `core.online.lost` | «Немає зв’язку» |
| `phase = 'searching'`, `returning` | `core.online.returning` | «Повертаємо тебе в гру…» |
| `error = 'moved'` | `core.online.errors.moved` | «Твоє місце тепер на іншому пристрої…» |
| notice `returned` | `core.online.notices.returned` | «{name} повертається з іншого пристрою» |
| notice `acting-admin` | `core.online.notices.actingAdmin` | «{name} діє замість адміна» |
| notice `admin-back` | `core.online.notices.adminBack` | «{name} знову адмін» |

The other online strings are in `core.online.*` (entry, code field, share, presence, marks, admin dialogs, the privacy line) and `spy.online.*` (phases, deal, card, timer, vote, guess, reveal, plurals `rechecked` and `notVoted`). The privacy line (`core.online.privacy`) is shown once at the online entry.

## What is stored

| Key | Content | Notes |
|---|---|---|
| `net:device` | 32 random bytes (base64) | Never sent. |
| `net:profile` | `{ name }` | Optional. |
| `net:session` | The room code, the node's saved state and the room key | Written before anything leaves the phone. Deleted on leave, kick or a failed join. Never part of a backup. |

Every value is validated when read; an unreadable one is kept aside under `corrupt:*`, as for every key.

## What is replicated, and why

Every member's phone holds the whole room state, including the location and who the spies are. This is the owner's trust model: any phone can take over as host without a server. Secrecy on screen comes from `spy.view`, which never exposes another player's card. A player who reads the app's memory with developer tools could cheat; that is accepted for friendly games.
