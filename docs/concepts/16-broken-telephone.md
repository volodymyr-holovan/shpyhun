# «Зіпсований телефон»: draw it, say what it is, draw that

Status: v2, 28 December 2026. The game id, folder and storage prefix are `telephone`.

## 0. What it is

The first player gets a task and draws it. The next one sees only the drawing and writes what it is. The one after sees only those words and draws them. At the end the table looks at the whole chain: what was asked, and what became of it.

On one phone it is one chain that goes round the table. In a room everybody draws and describes at the same time, so there are as many chains as players. That is the owner's rule (28 December 2026).

The mechanic is an old parlour game; there are board games and web games built on it. The tasks, the texts, the look and the flow here are ours.

## 1. Rules

- **Players: 3–12**, on one phone and in a room.
- **A link** is a drawing or a line of text. Whoever gets words draws, whoever gets a drawing writes. Everybody sees only the link before theirs.
- **One phone**: one chain, everybody once, in the order of the table. The next round starts with the next player, so nobody always draws. Three play too: task → drawing → words → drawing.
- **A room**: every player starts a chain with their own task. After every step all chains move on by one seat. The number of steps: as many as there are players, at most eight, and an even number from four players on, so a chain ends in words: words are what one compares with the task. Nobody gets the same chain twice.
- **A skipped turn** leaves no link: the next player gets the last one that is there. So the order drawing – words is kept by what is seen, not by counting.
- **Nobody wins.** The chain is the reward. The app does not judge and does not count.
- **Time** is off at first; 60, 90 or 120 seconds per turn can be set.

## 2. One phone

| Screen | What is there |
|---|---|
| Home | the elephant, «Нова гра», «Правила», a chain to continue |
| Setup | the number of players; clauses: the time, the names |
| Cover | whose turn; how far the chain is; «Відкрити» |
| Drawing | the words on a slip, the sheet, the pencils, «Скасувати», «Передати» |
| Describing | the drawing, a line to write in, «Передати» |
| The table | «Покладіть телефон так, щоб бачили всі», «Показати» |
| The show | link by link; at the end «Було» and «Стало», «Ще раунд» |

- The task and the sheet are on one screen: reading first and drawing on the next would cost a tap and a glance back.
- The first player may ask for another task («Інша») until the first line is drawn.
- **Secrecy** is Spy's (rule 3): the work opens with a tap on the cover, «Передати» hides it and hands over in one action, the next cover ignores taps for a moment. When the app loses focus the cover comes back and the unfinished work waits under it; after a minute untouched as well. Screenshots are blocked until the show.
- An empty sheet cannot be passed on; ⋯ has «Пропустити чергу».
- With a clock: at zero the pencil stops and the text field closes; what is there goes on. An empty link counts as skipped.
- ⋯: «Почати малюнок спочатку», «Пропустити чергу», «Нове завдання для всіх», «Змінити гравців», «Вийти з гри».

## 3. Drawing

- Many strokes, unlike «Зайвий художник»; a dot is a stroke as well. Six pencils (black, red, orange, green, blue, brown), a rubber, and two widths.
- The pencils stand on the lower edge of the sheet, the chosen one taller: the same as in «Зайвий художник», so the two games teach each other.
- «Скасувати» takes back one stroke; there is no «redo», nobody looks for it.
- **A drawing is a string.** Points on a grid of 250 × 250 (steps of 4 of the sheet's 1000). A stroke is: its pen, its first point, then steps; a usual step takes two characters. A child's drawing is 1–2 KB, a careful one 3–4. The limit is 6,000 characters; near it lines are thinned more, and at the end the sheet says «Аркуш уже повний». Everything else (storage, a room, the show) handles only the string.
- The line under the finger is written straight to the page once per frame, as in «Зайвий художник»; that code moves to the core (`core/logic/line.ts`, `core/ui/pen.tsx`) and both games use it.

## 4. Describing

One line, up to 60 characters. The field is at the bottom of the screen and the drawing takes what is left above it, so with the keyboard open on a 320 × 568 phone both are visible. No hints, no choice of answers.

## 5. The show

A page with three places that never scrolls: what was asked, the drawing, what somebody saw in it. The drawing draws itself, whole in under three seconds. «Далі» moves on: the words from below go up and become what the next one was asked. So the page is always one step of the chain, and the joke lands in the lower line.

At the end: «Було» and «Стало», both sentences large, and all drawings of the chain small beside them; a tap opens one. This is the screen people photograph.

Whose link it is stands beside it: a name is half of the fun.

## 6. The room

- The host sets the time and starts. Everybody gets a private task: the same words on a slip.
- The bottom of the screen says how many are ready («Готово 3 з 5») after one's own work is given; until then nothing distracts.
- A step ends when everybody is ready, or with the clock. Without a clock the host has «Не чекати» once more than half are ready. Whoever is late or away is skipped in that chain; their own next work waits for them.
- The host can stop after any step: «Показати, що вийшло».
- The show is led by the host on all phones at once, chain by chain. After the last one everybody may leaf through all chains on their own.
- Who comes in the middle watches the counter and joins the next round.

### 6.1 Drawings do not fit into the state

A room sends its whole state every time it changes, at most 21 KB. Twelve chains of four drawings are 150 KB. So the state names a drawing by its fingerprint, and the drawing itself travels once, on a **shelf** beside the state (`core/net`):

- a player's message may carry one file; the host checks its size, gives it its fingerprint and puts it on the shelf; the rules of the game only see the fingerprint;
- the host sends new files to the room just before the state that names them, several in one message;
- a phone that misses a file asks for it by its fingerprint: the host first, then others in turn, so the shelf survives the loss of the host;
- every phone checks the fingerprint, and forgets files that the state no longer names;
- the shelf is stored apart from the state, so that a phone that reloads does not fetch everything again.

It is a part of the core, not of this game: photographs, recordings and longer texts of later games would go the same way.

## 7. The look

- **The saying: «робити з мухи слона»**, to make an elephant out of a fly: exactly what the chain does. The picture: a white paper elephant with the wings of a fly. No telephone anywhere: a receiver with a curly wire is a cliché.
- **The colour**: pink, the one large family no other game has. It stands beside the pistachio of the other drawing game.
- **State, not decoration**: on the covers a row of slips shows the chain: done ones are paper, the present one stands out, the rest are a tone.
- Words are slips of paper, drawings are sheets of the same paper.

## 8. Tasks

A task is somebody and what they do: «Пінгвін смажить яєчню». Two lists, somebody (about 150) and doing (about 200), give 30,000 tasks. All present tense, so nobody's gender matters. Everything can be drawn in a minute by somebody who cannot draw: no abstractions, brands, war, politics, nothing local. A pair that repeats itself is skipped («Кухар варить» is fine, «Рибалка рибалить» is not in the list at all). Each list has the memory of `core/logic/deck.ts`: nothing comes back before the others have had their turn.

In another language the lists are written anew (`18-languages.md`); a language may also bring whole sentences instead of two lists, the game asks only for «a task».

## 9. State

| Key | What |
|---|---|
| `telephone:setup` | number of players, names on or off, seconds per turn |
| `telephone:game` | the chain in progress, written at once on every step |
| `telephone:draft` | the unfinished work of the one who holds the phone |
| `telephone:room` | the same for one's own work in a room, so that a reload does not lose it |
| `telephone:seen` | tasks played (installed app only) |

## 10. Not doing now

Votes for the best chain, a gallery, writing one's own first sentence, changing a link after it was given. Own sentences are the likeliest next: one more clause in the setup.

## 11. What the reading of v1 changed

| Problem | Answer |
|---|---|
| v1 fixed drawing or writing by the number of the step; one skipped turn and somebody described words | what one gets decides what one does |
| v1 let a chain in a room come back to its author | the number of steps never exceeds the players |
| v1 sent drawings inside the state | the shelf: the state must stay small on a bad network |
| v1 showed the chain as a page to scroll | everybody reads ahead and the joke is gone; one step at a time |
| v1 had a screen «read your task» before the sheet | one screen |
| v1 let «Не чекати» be pressed at any time | only when more than half are ready: otherwise an impatient host cuts drawings |
| v1 hid the work after a hand-over but lost it when the phone rang | the draft is stored under the cover |
| v1 used sixteen colours and a fill | nobody can hit sixteen on 320 px; six and a rubber are enough for an elephant |
