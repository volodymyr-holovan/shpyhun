# Online for every game

Status: built, December 2026, after 1.7.0. It extends `07-online.md` (rooms, relays, coming back) and follows the way «Бункер» plays online (`09-bunker.md` §3). Three things were for one phone only until then: «Схоже слово» in «Шпигун», «Зайвий художник» and «Alias».

## 1. What the phones change

Several phones are worth it only when each of them does something one phone could not:

| Game | One phone | Several phones |
|---|---|---|
| «Схоже слово» | the phone goes round with the words | everybody reads their own word, votes in secret |
| «Зайвий художник» | the phone goes round with the sheet | everybody sees the drawing grow, and draws on their own screen |
| «Alias» | the explainer holds the phone, nobody else sees the time | the explainer has the word; all the others see the clock, the score and what has been guessed |

The rules of the games do not change. The offline engines run on the host unchanged; what is new is who may do which step, and what each phone may show.

### Common rules

- The room is as in the other games: a code of five characters (longer only when that one is taken, `07-online.md` §4.1), the admin, coming back under the same name, the code in the corner of every screen.
- Every step carries the scene it was made at (`step`), so a double tap or a late resend never acts on the next scene.
- Whoever joins during a game waits for the next round («Зайвий художник» shows them the drawing meanwhile) or, in «Alias», is seated in the smallest team at the next hand-over. The room is not locked: nothing they can see tells a secret.
- Somebody whose phone is gone is not dealt in. A player removed from the room no longer holds anything up.
- Friendly trust, as in online «Шпигун» (`07` §8.2): the state goes to every phone so that any of them can take the room over. The screens get a view with only what this phone may show.
- A room of a game says its rules' version in its tag (`artist-1`, `tlumach-1`); it changes when a room of the last release could not be played on.

## 2. «Схоже слово»

- The mode is one of the three in the lobby. The card shows a word and never says «шпигун»; the button is «Моє слово»; there is no list of locations and nobody can «name the location». After the vote both words are opened together with the names.
- **The version gate.** Version 1.7.0 and older would tell the spy who they are. Every phone therefore says what it can do together with its name (`spy:name {name, v}`), the room keeps it (`apps`), and an older host simply drops it. The mode is dealt only when every phone in the round and the host have said so. Otherwise the lobby names the people whose app has to be updated, and nothing is dealt.
- A room saved by 1.7.0 plays on: the new field is optional.

## 3. «Зайвий художник»

3–12 players. The scenes:

1. **Lobby.** The code, the people, the game in clauses (how many odd ones, lines, themes).
2. **The card.** Everybody opens their own. When all have looked, the drawing begins; the admin can start without somebody.
3. **The drawing.** The phone of whoever draws is the sheet; «Готово» puts the line there for everybody, and on the other phones it draws itself. The others see whose turn it is and can look at their card. The own line is there at once, without waiting for the room. The admin can skip a turn (the button comes to the front when the phone of whoever draws has no connection) and take the last line back.
4. **The talk.** Each phone picks out the lines of one player for itself, as on one phone.
5. **The vote.** The same sheet and the same names: a tap on a name or a line shows that player's lines, and «Голосую: Тарас» under it is the ballot, so looking around is never a vote. It can be changed until everybody has voted or the admin counts. The votes stand on the names as strokes, the way they are counted on paper. In a tie there is one more vote among those who tied; the second tie is an answer too.
6. **The answers.** The admin opens who the odd one is, on every phone at once; the word lies closed beside it. Now the odd one says aloud what was drawn, and the admin opens the word.
7. **The end.** The replay, «Ще раунд», «До кімнати».

**On the wire.** The snapshot carries the whole drawing and has to fit 21 000 bytes. A coordinate takes two characters; a line may keep `min(200, 12000 / lines / 4)` points: 83 of them in the longest game (12 players, three lines each), which is still finer than a finger. The largest room, with the longest names, takes about 19 000 bytes (`tests/unit/artist-online.test.ts`).

If the only odd one is removed from the room, the round has no point: it goes to the end with the answers open.

## 4. «Alias»

4–16 players, everybody with their own phone, 2–6 teams.

1. **Lobby.** Two teams by default, with their people under them. A newcomer joins the smallest one; «Ти в команді …» opens the choice of another. The admin can move anybody, mix everybody, and change the number and the names of the teams. Nobody is moved by themselves here, or a swap made by hand would be undone; only a new number of teams balances them.
2. **The hand-over.** The score, the team, who explains. The explainer has «Почати хід»; a teammate can take the turn («Пояснюватиму я»), the admin can call anybody of the team, and has the button for it at hand when the explainer's phone is offline.
3. **The turn.** The explainer's phone runs it exactly as on one phone, clock, sounds and all. The other phones show the time, who explains, and the words already guessed. **Nobody else sees the word on screen**, also not the other teams: with a shared last word, or with the hat, they will be guessing it themselves.
4. **The last word and the list.** As on one phone, on the explainer's screen; the list is seen by everybody, and the explainer and the admin can correct it. A correction says what the word has become, not «turn it over», so a message that is sent twice changes nothing.
5. **The end.** The race and the winner on every phone.

### 4.1 The turn belongs to the explainer's phone

A turn has a word every two or three seconds, and a message to the host and back takes up to one. So the turn never waits for the network:

- The explainer's phone holds the running turn: the engine and the clock of the game on one phone, the same code (`state/table.ts`).
- It sends the **whole state of the turn**, not the taps: at most once in 2.5 s, at once when it starts, pauses or ends, and only when the last message has been confirmed. Any message may be lost: the next one says it all again. This also keeps the room far below the relays' 80 events a minute.
- `ends` says in room time when the clock runs out, so the other phones count by themselves.
- If the explainer's phone loses the network, the turn is played to its end and delivered when the network is back.
- If its page is reloaded, the turn comes back from the room, covered, with the time that was left.
- If the phone is gone for good, the admin ends the turn; the words it had sent count.
- One turn has at most 100 words, twice what anybody can say; the list before it is kept to be reopened only up to 50, so that the room fits one message.
- A turn is known by the hand-over it began at (`from`). If somebody else took the turn at the same moment, the host refuses the late one and that phone says so.

### 4.2 Words

The explainer's phone draws the words from its own lists and its own memory of played ones, and sends their text. Every phone marks the words of a finished turn as played, so the next explainer does not draw them again; two phones choosing among 20 000 words on their own would repeat one about once in a game. The words of the hat are drawn by the admin's phone and lie in the room.

### 4.3 People come and go

Between turns the teams follow the room (`squads.reseat`): whoever has left is gone, a newcomer joins the smallest team, a team left with one person takes somebody from the largest. When there are fewer than two people for each team, the hand-over says so and waits; the admin takes the room back to the lobby, where the teams can be made anew. If the explainer is removed in the middle of a turn, it ends with what was guessed.

## 5. Critique, and what it changed

- *«Show the word to the other teams, they watch the forbidden words.»* Dropped: it gives them the shared last word and the words of the hat, and a phone lying on the table shows it to everybody. The list after the turn is the place for objections.
- *Taps as messages.* Dropped: twenty intents in a turn, each waiting for the one before; one slow second and the explainer is waiting for the phone. The cumulative state replaced them.
- *One vote screen as in «Шпигун».* Changed: a list of names without the drawing is useless here. The sheet stays, and the names under it are the ballot.
- *Lock the room during a game, as in «Мафія».* Not needed: there is no private part. A late guest is a spectator.
- *The odd one's guess typed on the phone.* Dropped: it is said aloud, that is the joke of the ending; the admin opens the word after it.
- *A skipped turn when the drawer is offline, by itself.* Dropped: a phone that slept for ten seconds would lose its line. The admin decides, and it can be taken back.
- *Alias for three people, everybody for themselves.* Another game; not now.

## 6. How it is checked

- Unit: the rules of each room (who may do what, at which scene, twice, too late), packing of lines, the size of the largest snapshot, parsers against damaged and foreign data, the version gate with an old host.
- Simulator (`net/sim.ts`): whole games with lost, doubled and late messages, the host lost in the middle of a turn, a line or a vote.
- Browser: each game with three or four pages over a local relay, with a reload in the middle.
- Every scene in the layout sweep, 320 px to tablets, portrait and landscape.
