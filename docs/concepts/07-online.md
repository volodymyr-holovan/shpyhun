# Concept 07: online play

Status: v2, revised after an independent review (December 2026). Nothing here is built yet. §15 lists what the review changed.

Online play gives every player their own phone: each person sees their own role, votes and makes their night moves on their own screen. People still talk on their own channel (Discord, a call, or the same room). Offline one-phone play stays exactly as it is.

## 1. Goals and non-goals

**Goals**

- Play «Шпигун» and «Мафія» over the internet, one phone per player, with no server of our own.
- A room is created by one device and joined with a short numeric code. The start stays fast: name is optional, the code is the only input.
- The creator's device holds the game (**host**). Bad mobile internet is the normal case: short drops never move the host; a long absence or leaving does.
- Rights (**admin**) are separate from the network role (**host**) and can be handed over.
- Everything sent is end-to-end encrypted with a key that only admitted players hold.
- Offline code paths are untouched. Online is an opt-in mode and is loaded lazily.

**Non-goals (v1)**

- Voice, chat, video, reactions. Players talk elsewhere.
- Bluetooth, local hotspot, LAN discovery.
- Cheat resistance against a player with dev tools (accepted by the owner).
- Accounts, matchmaking, public rooms, rooms that outlive the session.
- Spectators, and joining a Mafia game in progress.

## 2. Transport: an encrypted message bus over Nostr relays

### 2.1 Decision

The game runs over **Nostr relays used as a small encrypted publish/subscribe bus**. There is no WebRTC in v1.

- Every device opens WebSockets to the same 3 relays (§2.4).
- It publishes signed, **ephemeral** events. Kinds 20000–29999 are forwarded but "not expected to be stored by relays" ([NIP-01](https://raw.githubusercontent.com/nostr-protocol/nips/master/01.md)). Each event is tagged with a hashed room topic.
- The content is AES-GCM ciphertext. Relays see opaque bytes, a random-looking topic, a per-room public key, timing, size and the device's IP address.

[Trystero](https://github.com/dmotz/trystero), the best-known serverless WebRTC library, uses the same relays and the same ephemeral kinds to carry encrypted WebRTC offers:

- topics map to kinds 20000–29999 with an `x` tag ([protocol.ts](https://raw.githubusercontent.com/dmotz/trystero/main/packages/nostr/src/protocol.ts));
- the default list has about 30 relays, 5 used at a time ([index.ts](https://raw.githubusercontent.com/dmotz/trystero/main/packages/nostr/src/index.ts)).

NIP-46 remote signers use relays in the same way, for encrypted request/response traffic. We carry the game messages themselves instead of WebRTC offers.

**Public relays are not free of limits.**

- damus' policy plugin noteguard rate-limits writes per IP (its example: 8 posts/min) and caps events delivered per connection (example: 5,000) ([noteguard](https://github.com/damus-io/noteguard)).
- strfry, the most common relay, rejects ephemeral events whose `created_at` is more than 60 s old ([strfry.conf](https://raw.githubusercontent.com/hoytech/strfry/master/strfry.conf)).

A whole party on one Wi-Fi, or behind one carrier NAT, shares an IP. The design therefore budgets writes carefully (§7.1). It only uses relays that pass a sustained one-IP probe (§2.4), and a **stage-0 spike is a go/no-go gate** before any product work (§14).

### 2.2 Why not WebRTC (Trystero) for the data

Our traffic is tiny: a few KB per state change, a few changes per minute. WebRTC would buy latency and bandwidth we do not need, at the cost of the reliability we do need.

- **NAT traversal fails often without TURN.**
  - Trystero's guide says roughly 10–15 % of connections cannot hole-punch, and names cellular CGNAT as a cause ([troubleshooting.md](https://raw.githubusercontent.com/dmotz/trystero/main/docs/troubleshooting.md)).
  - Vendors report 15–25 % of sessions relayed ([discuss-webrtc](https://groups.google.com/g/discuss-webrtc/c/5d_EJwM6iJM), [Fora Soft](https://www.forasoft.com/learn/video-streaming/articles-streaming/turn-bandwidth-calculator)).
  - With 8 phones in a star, at least one player failing becomes likely.
- **No free TURN meets rule 1.**
  - Cloudflare TURN has 1,000 GB/month free, but its credentials expire within 48 h and must be minted by a backend holding an API token ([Cloudflare TURN](https://developers.cloudflare.com/realtime/turn/), [FAQ](https://developers.cloudflare.com/realtime/turn/faq/)).
  - Metered's Open Relay needs a sign-up and an API key, and gives 20 GB/month ([Open Relay](https://metered.ca/tools/openrelay/)).
- **Phones drop WebRTC anyway.**
  - Backgrounded web views stop timers and lose ICE freshness ([Mozilla bug 1810514](https://bugzilla.mozilla.org/show_bug.cgi?id=1810514), [discuss-webrtc](https://groups.google.com/g/discuss-webrtc/c/9yxjg86Ixng)).
  - On iOS, once the app is suspended, all low-level networking stops ([Apple forums](https://developer.apple.com/forums/thread/813092)).
  - Each return would need an ICE restart through the signaling relays. The relays are on the critical path either way, so a WebSocket reconnect plus a resync is simpler and as robust.
- **Size.** Trystero with Nostr is about 46 KB brotli ([signaling.md](https://raw.githubusercontent.com/dmotz/trystero/main/docs/signaling.md)), and we would still have to write replication, election and resend ourselves.

A WebRTC **direct lane** remains possible later under the same `Transport` interface (§9), for latency only.

### 2.3 Other media considered

| Medium | Verdict |
|---|---|
| **Nostr public relays** | **Chosen**, subject to the stage-0 gate. Open by design, many independent operators, ephemeral kinds not stored, plain WebSocket, no keys. |
| MQTT public brokers | Rejected as primary. HiveMQ's is "for quick, temporary MQTT testing … not intended for private or production data" ([HiveMQ](https://www.hivemq.com/mqtt/public-mqtt-broker/)). Few operators; larger client (Trystero's MQTT build is about 122 KB). |
| WebTorrent trackers | Carry only announce/offer messages; not a data bus. |
| Firebase / Supabase | Need a project and a key embedded in the app, which can be revoked or abused (rule 1). |
| IPFS pubsub | Not in Trystero's current strategies; unreliable in browsers. |
| Owner's relay (TrueNAS or Cloudflare) | Optional fallback (§2.5); an owner decision. |

### 2.4 Relays and the probe

**Choosing the room's relays**

- The app ships 7 of the 9 relays that passed the stage-0 probe and spike (`src/core/net/relays.ts`, `docs/research/relay-spike.md`), best p95 first. `relay.nostr.com` and `nostr.liberty.fans` stopped answering on 29 December 2026 and left the list:
  1. `wss://nostr.sathoarder.com`
  2. `wss://soloco.nl`
  3. `wss://relay.ditto.pub`
  4. `wss://bucket.coracle.social`
  5. `wss://relay.fundstr.me`
  6. `wss://relay.angor.io`
  7. `wss://nostr.data.haus`
- A room uses the **top 3 by rendezvous hashing** (rank = `SHA-256(roomTopic ‖ url)`) among relays this device can reach. Every device computes the same ranking, so two app versions with slightly different lists still overlap.
- The host's heartbeat names its relays, and members adopt that set.

**Using them**

- Snapshots and intents go to **all** room relays. Heartbeats go to **one** relay in rotation (§7.1).
- Every device subscribes on all room relays and deduplicates by event id (LRU of 2,000 ids).
- Relay feedback:
  - on `OK false`, `NOTICE` or `CLOSED` with `rate-limited:`, back off that relay exponentially (1 s → 60 s) and use the next ranked one;
  - on an `invalid:` reason that mentions `created_at`, show «Перевір час на телефоні» (§6.2).
- Reconnect silently with jittered backoff (0.5 s → 15 s). Reconnect at once on app resume or the `online` event. A socket that has not opened within 10 s is given up and retried (dead mobile networks leave sockets hanging in CONNECTING).
- The pool keeps 3 relays **open**, not 3 connections, preferring the best-ranked ones that work from this network. While fewer are open it adds the next-ranked spares at once (up to 5 connections), and a relay that failed 3 attempts in a row makes room for another; once 3 are open the worst-ranked extras are dropped. Devices on different networks can see different relays fail (found on the emulator: the room's top 3 had two dead relays from one network and different ones from the other); adding spares within seconds gives them a shared relay before the 30 s search gives up.
- When **no** relay is open the device itself is offline, and the set stays as it is. Swapping then would move it to relays the rest of the room does not use, and it would never hear the room again. A device that has not reached any relay since it started is another matter: its first three may all be down, so after 3 s it tries the next two as well, as everybody else in that room does.
- Every 30 s a better-ranked spare is tried; if it opens, the worst-ranked relay is dropped. So devices converge back on the room's top relays after an outage.

**The probe: `scripts/relay-probe.mjs`**

It runs before every release and weekly in CI. It **fails the job and reports**; it never commits list changes. A human edits the list. For each relay it checks:

1. **NIP-11 limits** ([NIP-11](https://github.com/nostr-protocol/nips/blob/master/11.md)): it reads the `limitation` object and rejects relays with `auth_required`, `payment_required`, `restricted_writes` or `min_pow_difficulty > 0`, or with `max_message_length` / `max_content_length` below our maximum event. The protocol caps a whole event at **30 KB** (relay.primal.net rejects ephemeral events over 32,768 bytes); the probe still sends 44 KB to keep headroom visible.
2. **Forwarding.** It publishes our kind (§6.2) at the maximum size on one socket and receives it on another.
3. **Sustained load from one IP.** For 10 minutes it writes about 100 events/min over 3+ sockets and checks that every one is forwarded, with no `rate-limited` replies.
4. **Latency** p50 and p95, and a 10-minute idle hold.

The kind is not in the [NIPs kinds table](https://raw.githubusercontent.com/nostr-protocol/nips/master/README.md). Check it against the [registry of kinds](https://github.com/nostr-protocol/registry-of-kinds) before shipping.

### 2.5 Owner-run fallbacks (owner decision; neither is required)

Both options speak the same small NIP-01 subset, so the client is unchanged: it is one more relay URL. It is added at **build time** (`NET_EXTRA_RELAYS`), always ranked first and listed in the CSP.

| | A. Cloudflare Worker + Durable Object | B. TrueNAS relay |
|---|---|---|
| What | About 100 lines: one Durable Object per topic, using the WebSocket Hibernation API, implementing `EVENT`/`REQ`/`CLOSE` for our kind and `x` tag. Nothing stored. | Stock strfry ([strfry](https://github.com/hoytech/strfry)) or nostr-rs-relay ([image](https://hub.docker.com/r/scsibug/nostr-rs-relay)) as a TrueNAS SCALE custom app. No custom code. |
| Cost / limits | Workers Free plan with SQLite-backed Durable Objects (since April 2025): 100,000 requests/day ([pricing](https://developers.cloudflare.com/durable-objects/platform/pricing), [limits](https://developers.cloudflare.com/durable-objects/platform/limits)). Incoming WebSocket messages bill at a 20:1 ratio (to verify for Free). One 16-player game is about 1 msg/s, a few hundred requests/h. | Free. Bound by home upload and uptime. |
| Reach | Anycast, no home network involved, TLS included. | Needs a public `wss://`: port-forward plus a TLS proxy, or a Cloudflare Tunnel behind CGNAT. Home power and line are single points of failure. |
| Needs | **The owner's Cloudflare account** (not embedded in the app; the Worker has no secrets). | The owner's server and maintenance. |
| Ranking | **Preferred** if the owner accepts the account. | Second. |

coturn is not needed while there is no WebRTC lane.

## 3. Identity

- **Device secret:** 32 random bytes, created on first online use and stored as `net:device`. It is never sent.
- **Per-room key pair:** `sk = HMAC-SHA256(deviceSecret, "room" ‖ roomId)`, reduced to a valid secp256k1 scalar.
  - The x-only public key is the player id (`pid`).
  - The same device keeps its `pid` in a room, so a rejoin after a crash finds its seat.
  - Relays cannot link a device across rooms.
- **Signatures and keys.** Every event is signed with `sk` (Schnorr, `@noble/secp256k1`). The encrypted body repeats `pid`, and a mismatch is dropped. The same key gives ECDH for the room-key delivery (§4.1).
- **Display name:** optional (`net:profile`), the roster's first name offered. Otherwise the host assigns «Гравець N» in join order. Names are cleaned with `core/logic/text`, capped at 24 characters and made unique.
- **Reinstall or lost phone:** a new `pid`. The admin can give an offline seat to a new device («Віддати місце»); the seat keeps its role.

## 4. Rooms

### 4.1 Code, room key, admission

**The code**

- **Five letters and digits**, such as `A7K3M` (`src/core/logic/room-code.ts`; the owner's decision in 1.6.1, until then 12 digits). The letters are the ones drawn alike in Latin and Cyrillic (A B C E K M P T X), so a code is pressed as it is seen on either keyboard. There is always a letter in it and never three in a row, so it spells no word.
- **Nothing in a code passes for something else** (1.13, the owner's wish). O, I, Q and D were never used; 0, 1 and 8, which are read as O, I and B, are no longer given out either. That leaves 680,000 codes of five symbols. A code with them from an older app still opens its room, and a typed O, I or З is still taken for the digit it looks like.
- **The code grows when it has to** (1.13). Nobody hands codes out, so a new room asks on its own join topic whether somebody plays under that code (`knock`, three times in its first seconds); the host of such a room answers `taken`, and the new room, still empty, moves to a code one symbol longer, up to eight (`src/core/net/open.ts`). Six symbols are 9.7 million codes, eight are two billion. With ten thousand rooms at once one new room in seventy meets a taken code, so almost all codes stay at five. Apps before 1.13 do not answer a `knock` and cannot type more than five symbols: they can neither be warned of nor enter a longer one.
- The field takes capitals and small letters, both alphabets, a letter that sounds the same («бе», «ве») and O, I, З for 0, 1, 3; it shows the one spelling. A whole invitation or link can be pasted.
- Old 12-digit codes still open a room, so a phone with 1.6.0 can create one that a newer phone joins. The other way round does not work: 1.6.0 cannot type a letter.
- Read aloud or pasted into Discord. «Поділитися» uses the system share sheet. The code is never put in a URL query; since the web version, a room link carries it in the fragment (`#r=…&g=…`), which is not sent to the host.

**The code only finds the room and protects joining.**

- `PBKDF2-SHA256(code, salt "shpyhun/join/v2/" + UTC day, 300 000 iterations)` (100 000 for an old 12-digit code, whose room uses that many) → HKDF → that day's `topicJoin` and `kJoin`. Devices listen on yesterday's, today's and tomorrow's join topics (clock skew, midnight); a joiner says hello on today's. With the day in the salt, a precomputed table of all codes is good for one day only, and a join topic seen on a relay stops pointing at the room the next day (security review I5).
- The room id (identities, the admin chain) is `HKDF(code)`: it never leaves the devices in clear, so it needs no slow derivation.
- `hello` messages travel on `topicJoin`, encrypted with `kJoin`.
- The code does not protect the game itself; the work factor only slows scanning relays for join topics.
- **What a short code costs.** Somebody who watches a public relay can try all the codes of a day in about a minute on one graphics card and learn which one a join topic belongs to. That gets them to the door, not into the game: in the lobby they stand on everybody's list as one more player, whom the admin can remove; once a game has started the admin must let them in; and the game travels under the random room key, which only admitted phones hold. For a party game that is a fair price for a code that can be shouted across a room.

**The room key carries the game.**

- The creator generates a random 256-bit **room key** `K` with a generation number `kg`.
- `topicRoom`, `topicInbox` and `kEnc` are derived from `K` by HKDF.
- An admitted `pid` receives `K` in a `welcome` message encrypted to it. The scheme is NIP-44-style: secp256k1 ECDH between the host's and the joiner's per-room keys → HKDF → AES-256-GCM ([NIP-44](https://github.com/nostr-protocol/nips/blob/master/44.md) uses ChaCha20; we use AES-GCM because WebCrypto has it).
- **Admission:**
  - in the lobby, the host admits automatically;
  - after a game starts, a new `pid` needs the admin's approval («Олег хоче приєднатися»);
  - known `pid`s are re-admitted silently.
  - a `pid` that left and typed the code again counts its actions on from what the room has acked; anything queued before the first snapshot is numbered then.
- **Rekey on kick.** When a player is removed, the host creates `K′` (`kg+1`) and sends it in `welcome` to every remaining `pid`. Traffic moves to the new topics.
  - A member who was offline during the rekey sends `hello` on `topicJoin` when back and receives the current key.
  - Kicked `pid`s are listed in the room state and ignored.
- **The kicked player still knows the code.** They can only ask to join again. In the lobby the admin can also tap «Новий код», which issues a new code; players already admitted are unaffected.

### 4.2 Create, join, lobby

1. **Create.** On a game's home: «Грати онлайн» → «Створити кімнату».
   - The device generates the code and `K`, becomes host, admin and player 1, and opens the lobby.
   - The room carries the game id; the game is fixed for the room's life.
2. **Join.** The code field and «Приєднатися» stand first on the entry of every online game; «Створити кімнату» is in the dock. Exactly one of the two is yellow: joining as soon as the code is whole.
   - A code of another game's room is no dead end: the app says whose room it is, goes to that game and joins there (`NetStore.strayed`, `openOtherGame` in `src/room-link.ts`).
   - The device derives `topicJoin` and sends `hello`, repeated every 3 s for up to **30 s**, while showing «Шукаємо кімнату…».
   - Failures are told apart:
     - **No relay reachable** («Немає зв’язку з сервером кімнат», with «Ще раз»): no socket opened within 10 s.
     - **No host answered** («Кімнату не знайдено. Перевір код.»): sockets were open, but no `welcome` arrived in 30 s.
     - Also «Онови застосунок», «Кімната заповнена», «Гра вже йде» (Mafia), «Ти зайдеш у наступному раунді» (Spy), and waiting for the admin's approval.
3. **Lobby.** It shows:
   - the code (big; copy, share);
   - players with status dots;
   - the admin's mark;
   - the game settings, which only the admin edits. This reuses the game's setup controls, minus the player count and names.

   «Почати» is admin-only. A player offline for 5 min is removed from the lobby; they can rejoin.

### 4.3 Player limits

| | offline | online (v1) |
|---|---|---|
| Spy | 3–99 | **3–16** |
| Mafia | 5–30 | **5–16** |

Justification:

- **Writes from one IP.** With 16 players behind one IP, the budget in §7.1 peaks at about 80 events/min per relay. That is the probe's 100/min line with a small margin. The stage-0 spike measures this; the cap moves only with measurements.
- **Inbound load per device:** about 3 events/s worst case across 3 relays.
- **The screen.** A vote list of 16 names already needs a two-column grid to fit 320 × 568 without scrolling.
- **The table.** A 16-person voice call is the practical limit of the game itself.

The limits are constants in each game's online adapter.

## 5. Host and admin

### 5.1 Host

- **The host** is the network role: one device per **epoch**.
  - It holds the authoritative state, applies intents through the game's pure engine, and publishes snapshots and heartbeats.
  - It answers `hello`s and sends `welcome`s.
  - It is visible only in the connection sheet («Гру тримає: Олег») and in the host-change notice.
- **Who deals.** The **admin's device** runs `createGame` with its own module library and setup, exactly as offline, and sends the game as a `deal` intent. Spy's fairness history is room history in `RoomState` (§8.2). The host validates the game with the game's parser and installs it.

### 5.2 Admin: a verifiable chain

The admin has the rights: settings, start and end, kick, «Віддати місце», approve joins, «Передати права», «Зробити хостом». In Mafia the admin also has the hosting duties: start the night and the day, close nominations and votes, extend timers.

- **Genesis.** The room state carries `adminChain`. Entry 0 names the creator's `pid`, signed by the creator.
- **Transfer.** Each later entry `{n, to}` is signed by the key of the admin named in entry `n−1`.
- **Checks.** Every device verifies the chain on every snapshot and rejects a snapshot with a broken chain. Admin-only intents are accepted only when signed by the chain's head, or by the acting admin (below).
- **A host cannot assign admin rights.** It can only append entries signed by the admin.
- **The creator keeps admin rights** across rejoins: admin is a `pid`, and the creator's device derives the same `pid`.

### 5.3 Acting admin

- **When.** The admin has not been heard for ≥ 120 s according to the host's presence table.
- **Who.** The first `pid` in the host's `succ` (§7.2): online members, admin first, then join order; the host itself is not in it. A member whose age is missing counts as unknown, not away.
- **Honest limit (security review I4).** A current member that holds the room key could send a snapshot of a higher epoch and so become host while the host is alive, and then change the room state (kicks, the lobby lock, the game). Requiring evidence first (a seen claim, another member's report) left a lone stale host and the real one each holding their side forever in the chaos simulation, so the newer epoch wins, as in Raft. Kicked players cannot do this: the room is rekeyed and they no longer hold the key. Members already see every role under the friendly trust model.
- **Honest limit.** Presence comes from the host's view. A dishonest host could report the admin as away and so pick who acts; it still cannot extend the signed chain. The friendly trust model accepts this.
- **Limits.** An acting admin cannot append to the chain (cannot transfer admin rights).
- **Ends** as soon as the admin is heard again.

### 5.4 The creator is host and admin, and their phone dies

1. At 90 s + stagger, the first device in `succ` takes over as host (§7.3).
2. The takeover itself shows that the old host, who is the admin, was silent for ≥ 90 s. The new host therefore computes the acting admin **at the moment of takeover** from the inherited presence; there is no extra 120 s wait.
3. When the creator returns:
   - their device is a player (no automatic host return);
   - it is admin again at once (chain head);
   - it can move the host back with «Зробити хостом».

## 6. Replication and the message protocol

### 6.1 State and intents

- **One authoritative state** `RoomState = { room, game }`, versioned by `(epoch, rev)`.
- **The host publishes the full state** (`snap`) after each change. The first change after a quiet second goes out at once, the ones right behind it are gathered for 150 ms. It never sends diffs. A device draws a state the moment it arrives, and the own choice (a nomination, a ballot) from the tap itself, before the room has confirmed it.
  - Typically ≤ 8 KB; hard cap **21 KB of plaintext**, so the sealed, base64-encoded, signed event stays under **30 KB**.
  - Any later snapshot replaces every earlier one.
- **The full secret state goes to every member** (owner's rule 4), so any member can take over. The UI renders only the viewer's own secrets, and other players' roles never enter the DOM.
- **Intents** (`ready`, `vote`, `pick`, `deal`, `kick`, …):
  - each device numbers them `seq = 1, 2, 3…`;
  - one is in flight at a time;
  - resent at 3 s, then 5 s, then every 10 s.
- **Idempotency.**
  - The host applies an intent only if `seq === acks[pid] + 1`. It acks `seq ≤ acks[pid]` without reapplying.
  - `acks` is replicated, so a new host inherits it.
  - Out-of-phase intents are acked and change nothing.
- **Durability across host changes.**
  - A device **keeps every intent until its ack is durable**: the ack is in a snapshot of the current host at a revision that **every member** (online or not, kicked ones excepted) has reported in its heartbeats (`view.stable`). Only then can no future host start from a state without it. A member that seems to have left still counts, because it may come back and be elected with its old state; memory is bounded instead (500 intents, acked ones dropped first).
  - If a newer-epoch snapshot shows `acks[pid]` lower than the old one did (the new host started from an older state), the device re-sends the intents above it, in order.
  - `seq` and the unconfirmed intents are persisted in `net:session`. After a restart, the next `seq` is `max(local, snap.acks[pid]) + 1`.
  - **Write-ahead:** the state is persisted before each snapshot or intent leaves the device (`onPersist`). A restarted host continues at **epoch + 1** from that copy, so members accept it even if its revision is behind what they saw.
- **The host's own intents** go through the same queue.
  - They are confirmed only when some **member's** heartbeat reports `rev ≥ n`, where `n` is the snapshot that applied them.
  - A relay's `OK true` proves nothing for an ephemeral event: it may have been forwarded to nobody.
  - Until confirmed, they stay pending, so a demoted host re-sends them.

### 6.2 Envelope

- **Kind:** one fixed ephemeral kind. `25913` is proposed; it is not in the NIPs table. Confirm it in the registry and forward-test it in the probe.
- **Tags:** `[["x", topic]]`.
- **Content:** base64 of `kg(1) ‖ iv(12) ‖ AES-GCM(kEnc, body, aad = topic ‖ pubkey)`. `hello` and `welcome` use `kJoin` and ECDH instead (§4.1).
- **`created_at`:** the local clock plus the room-time offset once known (§6.3). strfry rejects ephemeral events more than 60 s old.
- **Subscriptions:** `{kinds:[K], "#x":[topics]}` **without `since`**. Ephemeral events are not stored, so there is nothing old to filter, and a `since` would drop live events from phones whose clocks are behind.
- **Clock errors:** an `OK false` whose reason mentions `created_at` (too old or too new) shows «Перевір час на телефоні» once, and the device retries with the corrected offset.
- **Body:** JSON, ≤ 21 KB after decryption (whole event ≤ 30 KB). It is parsed defensively: unknown fields dropped, sizes capped, invalid bodies discarded.

```
{ p: 1, t: <type>, from: <pid>, ep: <epoch>, … }
```

| type | from → topic | payload | when |
|---|---|---|---|
| `hello` | anyone → join | name, app version, `p`, last `(ep, rev)` | join, resume, reconnect, missing key |
| `knock` | a new room's host → join | — | in the first 10 s of a room, until somebody has come in: is this code free? |
| `taken` | host → join | `to` | the answer of a room that has the code |
| `welcome` | host → join | ECDH-encrypted `K`, `kg` for one `pid` | admission, rekey, re-admission |
| `phb` | player → inbox (+ room in watch mode), **one relay in rotation**; all relays when reporting in | `(ep, rev)`, foreground flag, `seen` (ms since it last heard the host) | §7.1; at once after a gap, a resume or a demotion |
| `intent` | player → inbox, all relays | `seq`, kind, data, signature | on action; resend 3/5/10 s |
| `need` | player → inbox | own `(ep, rev)` | a heartbeat shows a newer `rev`; after resume |
| `snap` | host → room, all relays | `ep, rev, hostNow, relays, state` | after changes; on `need` (≤ 1 per 2 s); every 60 s |
| `hb` | host → room, one relay in rotation | `ep, rev, hostNow, relays, presence, succ` | 15 s without a `snap` |
| `claim` | candidate → room | new `ep`, `rev`, rank | takeover (§7.3) |
| `veto` | anyone → room | the `ep` of the host just heard | a claim while the host is alive |
| `handover` | host → room | `to`, new `ep` | planned move |
| `bye` | any → inbox/room | — | «Вийти з кімнати» |

- **Versioning.** `p` is the protocol version. A joiner with `p` below the room's `minP` gets «Онови застосунок». Each game also has a `logicV` that must match across the room.
- **Ordering.** A device accepts `snap`/`hb` only if `(ep, rev)` is greater than its own (lexicographic) and the sender is the host of that `ep`.

### 6.3 Room time

- Every `hb` and `snap` carries `hostNow`.
- Each device keeps `offset = hostNow − localNow`, using the smallest of the last 5 samples.
- **Room time** (`localNow + offset`) drives timers and `created_at`. A new host carries room time on with its own offset, so timers continue across a host change.

## 7. Presence, timeouts and host election

### 7.1 Numbers and the write budget

| What | Value | Why |
|---|---|---|
| Host heartbeat | every **15 s** without a `snap`, to one relay in rotation | A snapshot counts as a heartbeat. |
| Player heartbeat (`phb`) | every **25 s**, to one relay in rotation | Any intent counts as one. |
| Watch-mode `phb` | every **8 s**, to the room topic, one relay in rotation | Only while the host is silent. |
| «Нестабільний зв’язок» (amber) | host silent 35 s; player silent 55 s | Two missed beats plus slack. |
| «Офлайн» | host 50 s; player 80 s | Rides out app switches and short tunnels. |
| Own chip «Немає зв’язку» | after 15 s with no event from any relay | Reconnects are silent before that. |
| Watch mode | host silent 35 s | Players start room-topic heartbeats so candidates can see who is alive. Screen: «Чекаємо на хоста…». |
| Host takeover | **90 s** silent + 10 s × rank | Silence counts from the last heartbeat a member heard, so the **safe outage bound is about 65 s** (90 s − one 15 s beat − the 5 s listen − slack); tested at 62 s. That covers an iPhone host reading Discord for a minute, a metro stop or a Wi-Fi switch. A real loss costs about 1.5–2 min. |
| A burst | the first **16** snapshots of a host (actions of a player) as they come, then one per **2 s**; after **6** within **20 s** the next ones go to one relay in rotation; an action that is not answered is said again on all of them, and so is the last snapshot once it is calm | A finger that never stops tapping must not use up the budget of the whole party. What waits is gathered into the next snapshot, and an unsent choice (`GameRules.lastWins`: a name, the settings, a ballot) gives way to the newer one. The same thing said again before the host has answered (a card looked at once more) is not sent at all: it would cost a snapshot for everybody. Ordinary play never reaches it. |
| Returns | one question and one report per **2 s** | A phone put away and called back again and again (`needMinGap`). |
| Snapshot request | host silent 30 s (two missed beats), before watch mode, every 10 s | One lost heartbeat must not add up to a takeover: `need` goes to all relays. |
| Claim window | 5 s | Time for vetoes and better claims. |
| Early takeover by the admin | host silent ≥ 50 s | A non-host admin sees «Хост не на зв’язку · Призначити новий». Same claim rules, rank 0. |
| Acting admin | admin silent ≥ 120 s (at once if the admin was the lost host) | §5.3–5.4. |
| Seat of an offline player | whole game | Roles are personal; the admin decides. |
| Lobby removal | 5 min offline | |
| Session resume | 6 h | `net:session` holds the code, `K`, `pid`, `seq`, pending intents and the last snapshot. |

**Write budget per relay from one IP** (16 players on one Wi-Fi, 3 relays):

| Source | Events/min per relay |
|---|---|
| host `hb` | ≈ 1.3 |
| `snap` | ≈ 10 during a vote |
| `phb` | 16 × 2.4 / 3 ≈ 13 |
| watch mode instead of normal `phb` | 16 × 7.5 / 3 ≈ 40 |
| intents (vote bursts, all relays) | ≈ 16 |
| **Worst case** | **≈ 70–80** |

That is below the probe's 100/min requirement. Relays with stricter limits (such as noteguard's example of 8/min) fail the probe and are not listed. All numbers live in one `NET_TIMING` constant; tests inject small values. `tests/unit/online-stress.test.ts` keeps a stormy party under it: ten taps a second for minutes, phones put away and called back, doors opened and shut at once; `scripts/monkey-online.mjs` does it with real pages, everybody tapping at once, and counts what they write.

### 7.2 Succession

- The host's `hb` and `snap` carry `succ`: the online members except the host, with the admin first, then in join order.
- Every device keeps the last `succ` it saw.
- The order is predictable ("if Олег drops, Іра takes over") and avoids connection-quality metrics that flap.

### 7.3 Takeover (Raft-lite with PreVote and fencing)

This borrows Raft terms and PreVote/leader stickiness ([raft.github.io](https://raft.github.io/)) and fencing tokens ([Kleppmann](https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html)). There is no majority quorum, because most phones may be offline and the trust model is friendly.

1. **Watch mode.** After 35 s of host silence, members send room-topic heartbeats every 8 s. Each carries `seen`, how long ago the sender last heard the host; a candidate counts silence from the **freshest** contact any member reports, so one device's lost heartbeats never trigger a takeover.
2. **Eligibility.** A device may claim only if:
   - it is in the last `succ`;
   - it is **healthy**: it heard **another member** (not its own echo) within the last 20 s, which is more than two watch-mode intervals. A phone in a tunnel never elects itself.
3. **Timing.** Its rank `r` is its position in `succ`, skipping members not heard in watch mode within 20 s. At silence = 90 s + 10 s × r, with no newer epoch seen, it publishes `claim {ep+1, rev, r}`.
4. **Stickiness (PreVote).** Every device ignores a claim:
   - if it heard the current host within the last **60 s**; it then publishes `veto` with that epoch;
   - if the claimant is not in its last `succ`.

   A live host that sees a claim publishes an immediate `hb`. The claimant aborts on any `veto` or any `hb` of the current epoch.
5. **Becoming host.** After a quiet **5 s** window, the claimant publishes `snap` with the new `ep` from its latest state.
6. **Conflicting claims at the same epoch.** Highest `rev` wins, then the lowest rank, then the lowest `pid`. The loser yields.
7. **Epoch fencing.**
   - Devices accept snapshots and heartbeats only from the host of the highest known `ep`.
   - A device that thinks it is host demotes itself on a **verified snapshot** of a higher `ep` (a heartbeat alone carries no state or chain, so it only triggers a `need`). It shows «Тепер гру тримає Іра», reports in on all relays and re-sends its unconfirmed intents (§6.1).
   - Within one epoch a snapshot may only extend the admin chain. Across epochs the newer state wins even with a shorter or forked chain; a transfer made on the losing side of a partition is still a pending intent of its admin and is applied again by the new host.
   - A live host answers a claim for an epoch it already holds with its snapshot, so a claimant that missed a takeover catches up instead of creating a second host.
   - Intents are not fenced; `acks` make that safe.
8. **A returning host probes.**
   - A **gap** means no event received from any relay for ≥ 20 s.
   - After a gap, the host first listens for 5 s and **publishes nothing**: no `hb` or `snap`, and no intents applied. Only then does it resume.
   - The same applies to any device on app resume, so a stale host never fires a heartbeat at the old epoch.
9. **No automatic return.** The old host comes back as a player. Only the admin moves the host back.

**What a takeover can lose:** nothing that a member sent. Intents stay with their senders until a snapshot at the newest epoch acks them (§6.1). The only loss is a state transition the old host made on a timer (for example a night cap firing) that nobody received; the new host's `tick` re-derives it.

### 7.4 Planned handover

On «Вийти з кімнати» by the host, or «Зробити хостом» by the admin:

1. The host publishes `snap`, then `handover {to, ep+1}`.
2. The target publishes `snap` at `ep+1`.
3. If the target does not do so within 10 s, the next device in `succ` is tried.

### 7.5 App lifecycle

- **Online screens** force keep-awake (the existing wake lock) regardless of the setting.
- **On `pause` or hidden:** send `phb {fg: false}` (others show «вийшов із застосунку»), then flush storage.
- **On `resume`, visible or `online`:**
  1. reconnect all sockets at once;
  2. listen for 5 s (§7.3 step 8);
  3. send `hello` if needed, and `need`.
- **Behaviour by platform:**
  - iOS suspends us within seconds, and we come back with a resync.
  - Android usually keeps the WebView alive for a while, but battery savers vary. Measure it in stage 0.
- **Advice in the lobby:** with an iPhone host, the admin may move the host to an Android phone. Advice only.

## 8. Games online

### 8.1 Secret screens

- **Own role:** cover «Твоя роль» → **«Показати»** (a tap; rule 6) → the card → **«Сховати»**.
- **Hiding:** the card hides on blur, pagehide, `pause`, screen capture (iOS) and after 60 s untouched. It reuses the `role-open` mechanism of `core/ui/deal.tsx` without the pass chain.
- **Screenshots:** all online game routes are declared in `isSecret`, so `FLAG_SECURE` and the iOS cover apply.
- **No public re-check counter:** everyone holds their own phone.
- **Equal screens:** every screen a secret could shape has the same layout, colours, timing and haptics for every role.

### 8.2 «Шпигун»

**Deal.**

1. The admin taps «Роздати». The admin's device runs `createGame` with the room's players in join order and the **room's history**, and sends a `deal` intent.
   - The history lives in `RoomState.spyHistory` and is updated on every deal.
   - The offline `history` key is **never** written by online games.
2. Each phone shows its own cover. After a player has opened and hidden the card, their phone sends `ready`.
3. A public board shows «Ролі подивилися: 5/7».
4. The round starts when all online players are ready, or when the admin taps «Почати раунд».

**Round.**

- A synced timer (room time); the admin can pause, add a minute or end.
- On every phone: «Моя роль» and the public location list.

**Spy's guess (optional, on by default; «Шпигун може вгадувати локацію»).**

- «Я знаю локацію» sits inside the spy's own card, which only the spy sees.
- The spy picks from the public list and confirms with a tap. The round ends: «Шпигун Олег назвав: Театр — вгадав / не вгадав», then the reveal.
- With 2+ spies, the first guess counts.
- This is the one place where the app compares two strings from a fixed list.

**Vote «Хто шпигун?»**

- **Opening.** The admin taps «Голосування» at any time, or it opens when the timer ends.
- **Voting.** Each player picks one other player and can change the pick until the vote closes. Only the count is public («Проголосували 5/7»).
- **Closing.** The vote closes when all online players have voted plus 5 s, or by the admin's «Закрити». If someone has not voted, the admin confirms: «2 не проголосували (офлайн). Закрити?».
- **Result.** The tally with names. The app shows who got the most votes and does not judge further. «Відкрити ролі» shows the reveal.

**Next round.** «Ще раунд» deals again in the same room.

**Drops and rejoins.**

| Phase | Effect |
|---|---|
| Deal | An offline player keeps their role. The admin may start without them. |
| Round | Unaffected. |
| Vote | The offline player does not vote. |
| Spy leaves | The admin taps «Завершити раунд». |

A new device joining mid-round waits for the next deal.

**State** (`games/spy/logic/online.ts`, pure). The existing `Game` and its transitions are reused unchanged.

```
SpyOnline = { game: Game, seats: pid[], ready: pid[],
              vote: { open, ballots: Record<pid, pid> } | null,
              guess: { by, text, ok } | null, round }
```

### 8.3 «Мафія»

> **Superseded by `10-mafia-online.md`**, which is built (stages M0–M4). The roles are not replicated in plain text: a game's private part is sealed by the **vault** (`src/core/net/vault.ts`, opt-in through `GameRules.secret`) so that only the host and one standby can read it; every phone opens only its own slice. The core gained, for games that use it: holder-first takeover ranking, a locked state while the host cannot read the game, `GameCtx.locked` and `GameCtx.vault.durable`, and, while a game is in a `quiet` step (`GameRules.quiet`), recovery requests after host silence (`need`, the report after a gap) on one relay in rotation instead of all. Spy uses none of these, so its behaviour is unchanged. The sketch below is kept for history.

Everyone has a phone, so the night is **simultaneous**. It uses the equal-screen pass-around design of `06-mafia.md` §6.2, with each player on their own phone.

`askFor(g, seat)`, `targets`, `choose`, `checkAnswer`, `compareAnswer`, `mafiaTarget`, `resolveDawn` and `applyDawn` already work per seat and are reused.

**Deal.**

- As in Spy. `createGame` runs with `seats = false`.
- The cards show the family, the sergeant or the commissar as offline.

**Night (and every other secret step).**

1. The admin taps «Ніч». **Every living player** gets the same screen: one list of names and one question from `askFor`.
   - Civilians get the cover question «Кого ти підозрюєш?».
   - Checks show their result after the same 3 s pause for every role.
2. **The Cupid night and the Kamikaze's pick work the same way.** The acting role gets the real question. Everyone else who is living gets the cover screen at the same moment. The Kamikaze is the one dead player who gets a screen; all screens look alike, so «Закрита гра» leaks nothing.
3. **The mafia's kill** follows the engine's `mafiaTarget`: the Don's pick, otherwise the family's unanimous pick, otherwise no kill. Mafia members see their teammates' picks live, as offline. There is no «стріляєш ти» shooter confirmation.
4. **No progress at night.**
   - No "submitted N/M" and no per-player status.
   - Presence dots are hidden during secret steps (connection problems show only on one's own chip).
   - Every phone shows «Ніч…» until the night ends.
5. **The night ends** when every online living player has submitted, or after 90 s. A missing actor counts as «Пропустити».
6. **Order.** Picks are fed to `choose()` per actor in wake order, so the dawn equals the offline engine's.
7. **Dead players** see «Ніч. Ти поза грою».

**Morning.**

- The newspaper screen («Ранковий випуск») on every phone, from `applyDawn`.
- A synced last-word timer.

**Day.**

- A synced discussion timer, if enabled.
- **Nominations:** each living player can tap «Висунути» for one player. The admin taps «До голосування».
- **Vote:** a secret ballot of a nominee or «Нікого» (two-column grid). It closes when all online living players have voted, or by the admin.
  - Players who are offline count as «Нікого» (the existing `living − Σ votes` rule). The admin must confirm this at «Закрити»: «2 не проголосували (офлайн) — рахуємо як «Нікого». Закрити?».
  - Who voted for whom is shown after closing.
  - `voteOutcome`, ties, «Підйом усіх» and the alibi stay engine rules.

**Narrator.**

- Off by default. «Голос на телефоні адміна» is for one-room groups: phase lines only, no role calls.
- Text lines show on every phone.

**Drops and rejoins.**

| Phase | Effect |
|---|---|
| Night | An offline actor skips. A pick that arrives after the night is acked and ignored. |
| Day vote | As above. |
| Gone for good | The admin taps «Вилучити з гри». This needs a new `Cause` `'left'`: the player is out, their role is revealed unless «Закрита гра», then cascades and the win check run. The room is rekeyed (§4.1). |

A new device cannot join a running Mafia game. It can take an offline seat with the admin's approval.

**State** (`games/mafia/logic/online.ts`, pure):

```
MafiaOnline = { game: MafiaGame, seats: pid[], ready: pid[],
                night: Record<seat, pick | 'skip'>, noms: seat[],
                ballots: Record<seat, seat | 0> | null }
```

## 9. Code architecture

```
src/core/net/
  crypto.ts      WebCrypto: PBKDF2, HKDF, AES-GCM; ECDH via @noble/secp256k1; base64
  identity.ts    device secret, per-room key pair, signing
  nostr.ts       minimal NIP-01 client: EVENT/REQ/CLOSE, OK/NOTICE/CLOSED, backoff, clock errors
  relays.ts      curated list (+ build-time extra), rendezvous ranking, health, rotation
  transport.ts   interface Transport { publish(topic, bytes, fanout: 'all' | 'one'); subscribe; status }
                 RelayTransport (real) · MemoryTransport (tests: latency, loss, partitions, clocks)
  protocol.ts    message types, version, parse + validate with size caps
  room.ts        PURE: room state, admin chain, presence, succession, election, acks, rekey
  node.ts        the loop around room.ts: host and player roles, timers, resend, lifecycle
  session.ts     UI signals (room, me, status, notices); net:* persistence
  screens/       Join, Lobby, ConnectionSheet, AdminSheet, notices
```

**How games plug in.** `GameDefinition` gets an optional, lazily loaded adapter:

```ts
online?: () => Promise<OnlineGame<unknown, unknown>>;

interface OnlineGame<S, I> {
  players: readonly [min: number, max: number];
  settings(): ComponentChildren;                        // admin's lobby controls
  deal(seats: Seat[], room: RoomState): S;              // on the admin's device
  parse(raw: unknown): S | null;                        // validates snapshots and 'deal'
  parseIntent(raw: unknown): I | null;
  apply(s: S, i: I, from: Seat, now: number): S;        // PURE, on the host
  tick?(s: S, now: number): S;                          // night cap, vote close
  seatLeft(s: S, seat: Seat): S;
  render(s: S, me: Seat, act: (i: I) => void): ComponentChildren;
}
```

**Routes:** `spy/online` and `mafia/online` (secret), plus core `online/join` and `online/lobby`.

**Offline untouched.** The online files are separate. They reuse the engines without changing their signatures; the one engine change is Mafia's `'left'` cause. Online games never write `game`, `history` or `mafia:game`.

**Lazy loading.** `core/net` and the adapters load on «Грати онлайн» or «Приєднатися». Budget: **≤ 20 KB gzipped for `core/net` plus both adapters** (including `@noble/secp256k1`); the online screens get a separate ≤ 15 KB. The offline bundle does not change.

**CSP.** `connect-src 'self'` becomes `connect-src 'self' wss://<each curated relay> wss://<extra relay>`, generated in `vite.config.ts` from `relays.ts`.

- No runtime-entered relays: they would need a wide `wss:`.
- e2e builds add `ws://localhost:*`.

## 10. Privacy and the product-rule change

CLAUDE.md rule 5 changes. Proposed text:

> Works offline; online play is opt-in. The game never needs the network unless the players choose «Грати онлайн». Then encrypted game messages go through Nostr relays (public ones or the owner's); nothing else. Updates as before. No accounts, no ads, no analytics.

What leaves the device during online play:

- **Readable only by admitted room members** (AES-256-GCM, random room key delivered by ECDH): display name, game state including roles, votes and picks, app version, foreground flag.
- **Visible to relay operators:** IP address, timing and sizes, a per-room public key, random-looking topics.
- **Never sent:** the device secret, the code (only derived topics), the roster, module libraries (only the frozen location list of the round), offline history, settings.

The settings screen and the online entry each need one line about this.

## 11. Test plan

### 11.1 Unit tests (Vitest)

- **`crypto`, `code`, `identity`:** known vectors; digit extraction from pasted text; stable and unlinkable `pid`s; ECDH welcome round trip.
- **`protocol`:** every type round-trips. Oversize, malformed, wrong-`p`, forged-`from`, broken admin chains and wrong-`kg` input is rejected (fuzzed).
- **`room.ts`** in a **deterministic simulator** on `MemoryTransport`:
  - seeded RNG and virtual clock;
  - per-link latency 50–2,000 ms, loss 0–40 %, duplication and reordering;
  - partitions;
  - device sleeps;
  - clock skew ±90 s.

  Properties over 10,000 seeds:
  1. At most one accepted host per epoch, and convergence within 20 s after healing.
  2. No host change for any host outage up to the safe bound (about 65 s; tested at 62 s).
  3. No takeover while any member hears the host (stickiness).
  4. A claim from a `pid` not in `succ` is ignored.
  5. A takeover after a long outage; the returning host demotes itself and never comes back by itself.
  6. **Every intent applied exactly once**, including across a partition where the old host acked votes that the new host never saw.
  7. All devices converge on the same `(ep, rev, state)`.
  8. The admin chain cannot be extended by a non-admin. The acting admin is computed identically on every device. The creator-is-host-and-admin loss gives an acting admin at takeover.
  9. Room time stays continuous within 1 s across a host change.
  10. After a rekey, a kicked `pid` cannot decrypt new traffic, and a member who was offline gets the key on `hello`.
  11. The write budget per relay per IP stays ≤ 80/min for 16 players in every phase, including watch mode.
- **Game adapters:** `apply` for each intent and phase; stale intents are no-ops. The same night picks give the same dawn as the offline engine (`mafia.test.ts` tables). Cupid and Kamikaze steps give every living player a screen.

### 11.2 Web e2e (Playwright)

- **Setup.** Several browser contexts (separate identities) against a **local test relay** (`tests/e2e/relay.mjs`, about 150 lines of NIP-01 subset).
- **Partitions are made in the relay** (drop or delay per `pid` or per socket) or with `page.routeWebSocket`. `context.setOffline` may not close open WebSockets.
- **Scenarios:**
  - create and join with 4 players;
  - Spy with a vote and a guess;
  - Mafia to a win with 6 players;
  - a reload mid-night;
  - host partitioned for 30 s (no change) and for 120 s (takeover, then demotion);
  - admin transfer;
  - kick with rekey;
  - seat replacement;
  - a skewed clock (`created_at` rejected → the clock notice);
  - DOM checks that other players' roles are never rendered and that no night progress is shown.
- **Visual checks.** The layout sweep and fit-check cover the online screens at 320 × 568 up to tablets, both orientations and both themes. Vote grids for 16 names fit without scrolling.

### 11.3 Devices

- **Android emulator plus a second client** (Chromium or a second emulator):
  - screen off for 10 s, 60 s and 3 min;
  - Doze (`adb shell dumpsys deviceidle force-idle`);
  - app switches;
  - airplane mode for 20 s and 2 min.
- **The release smoke test** gains «online create, join, deal» against the local relay.
- **iOS** is untested on hardware until a device is available; say so in release notes.

### 11.4 Manual bad-network checklist

Run on two Ukrainian operators and with 8+ phones on one home Wi-Fi:

- [ ] Join by a code read aloud.
- [ ] Wi-Fi to LTE switch on the host: no host change.
- [ ] Host locked for 1 min: no change.
- [ ] Host off for 3 min: takeover and notice; the old host returns as a player.
- [ ] The creator (host and admin) loses the phone: new host plus acting admin; on return, admin again.
- [ ] A player in a lift during a vote: the «не проголосували (офлайн)» confirm.
- [ ] Throttled 3G with 400 ms and 10 % loss: actions land within 3 s.
- [ ] Data and battery per hour, for a player and for the host.
- [ ] A phone with its clock 3 min off: the clock notice.
- [ ] One relay blocked: no visible effect. All public relays blocked with an owner relay built in: the game works.

## 12. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| **Relay write limits per IP** (one Wi-Fi, carrier NAT) | Lost or delayed messages | Budget ≤ 80/min per relay; heartbeats to one relay in rotation; a probe with a sustained 100/min test; the stage-0 gate; the owner's relay. |
| **Public relays change policy or vanish** | Rooms fail | 3 relays per room from ~8; weekly probe that fails CI; owner fallback (§2.5). |
| **Phone clocks wrong** | Events rejected as too old | Room-time `created_at`; no `since`; the clock notice. |
| **iOS suspends** when switching to Discord | The player goes offline | Long thresholds; fast resync; advise an Android host. |
| **False takeover or hijack** | Two hosts, lost state | PreVote stickiness and vetoes; claims only from `succ`; health means hearing another member; epoch fencing; a 5 s listen after gaps. |
| **Partition after acks** | Lost votes | Intents kept until acked at the newest epoch and re-sent (§6.1). The only loss is an undelivered host-side timer transition, which `tick` re-derives. |
| **Latency** 0.2–1 s per hop | Slight delay | Own pick shown at once, marked «надсилаємо…». |
| **Data and battery** | ~3–6 MB/h for the host | Measured in stage 0; the host can be moved. |
| **Cheating by reading memory** | Roles visible to a tech-savvy player | Accepted (owner's rule 4). |
| **A kicked player keeps the code** | Rejoin attempts | Rekey; ban list; approval after start; «Новий код». |
| **Rule versions differ** | Diverging rules | `p`, `minP` and per-game `logicV` checks in `hello`. |

## 13. Open questions (owner decisions)

1. **Owner relay.** Cloudflare Worker (needs the owner's Cloudflare account; preferred) or TrueNAS, or none.
2. **QR and tap-to-join links.** A camera scanner in the WebView; an `https` landing page on GitHub Pages that opens `shpyhun://join#CODE`. After stage 3?
3. **A non-playing human narrator in online Mafia** (the admin sees the notebook)?
4. **Relay-stored snapshot** (an addressable event with a NIP-40 expiry), so a room survives everyone being offline at once?
5. **Spy vote:** should a majority end the round automatically?
6. **A WebRTC direct lane**, only if latency hurts in the field.

## 14. Staged implementation

### Stage 0: spike, the go/no-go gate (about 2–3 days)

- **Scope:**
  - `nostr.ts`, `relays.ts` and the probe;
  - a headless script with **16 clients from one IP** running the real message schedule of §7.1 (including 10 min of watch mode and vote bursts) on the real public relays for **1 hour**;
  - one Android phone on mobile data and one iPhone if available, for background behaviour.
- **Go:**
  - ≥ 5 listed relays pass the probe;
  - in the 1 h run, ≥ 99.5 % of events reach all clients within 2 s, with no rate-limit closures on the 3 chosen relays;
  - Android background behaviour is measured and recorded.
- **No-go:** the owner decides on the Cloudflare or TrueNAS relay (§2.5) as the **primary**, then re-run the spike on it.

### Stage 1: rooms and the online deal

- **Scope:**
  - `core/net` complete except election;
  - join with retries and errors, lobby, admission and rekey, the connection chip and sheet;
  - Spy and Mafia online deal and role screens; Spy's synced timer;
  - the CSP change, the local test relay, and the rule-change text in CLAUDE.md and README.
- **Acceptance:**
  - 4 contexts plus an Android emulator join by code; each sees only its own role.
  - A killed app resumes its role within 5 s of restart.
  - A host offline for 60 s causes no loss.
  - The clock notice works.
  - Unit, e2e and layout checks pass. The offline bundle is unchanged; the online chunks are within budget.

### Stage 2: votes and actions

- **Scope:**
  - Spy vote, guess, results, next round;
  - Mafia simultaneous night (Cupid and Kamikaze with cover screens), morning, nominations, ballots, cascades, end;
  - kick, «Вилучити з гри», «Віддати місце», join approval; optional narrator.
- **Acceptance:**
  - Full games in e2e with 20 % loss injected by the relay.
  - The offline-equivalent dawn tables pass.
  - Exactly-once intents hold in the simulator.
  - Equal night screens and no night progress (DOM and timing tests).
  - `FLAG_SECURE` is on in the online routes.

### Stage 3: host migration and admin transfer

- **Scope:** watch mode, succession, claims with PreVote and vetoes, fencing, gap probing, planned handover, the admin chain, acting admin, notices.
- **Acceptance:**
  - All §11.1 properties over 10,000 seeds.
  - The e2e partition scenarios.
  - The manual checklist on two operators and one shared Wi-Fi.
  - Release notes state what was tested on real devices and what was not.

## 15. Review changes (v1 → v2)

- **C1, relay write limits.**
  - Heartbeats cut: host 15 s, and a snapshot counts as one; players 25 s to one relay in rotation; watch mode 8 s.
  - The write budget is computed (≤ 80/min per relay per IP).
  - The probe now reads NIP-11 `limitation`, runs a 10-min 100/min one-IP test, and checks kind forwarding and 43 KB events. It fails CI instead of editing the list.
  - A stage-0 spike is the go/no-go gate.
  - The Cloudflare Durable Object relay is added and ranked above TrueNAS, as an owner decision. *Why:* public relays rate-limit per IP, and parties share IPs.
- **C2, clock skew.** No `since`; `created_at` in room time; clock-error detection with «Перевір час на телефоні». *Why:* strfry rejects ephemeral events more than 60 s old.
- **C3, election safety.**
  - PreVote stickiness with vetoes; claims only from `succ`.
  - Health means hearing another member; the claim window is 5 s.
  - A gap means no event from any relay; publishing is blocked for 5 s after a gap.
  - Admin is a signed chain that hosts cannot forge; the acting admin is computed deterministically.

  *Why:* to prevent false takeovers and admin hijack.
- **C4, durability.** Intents are kept until acked at the newest epoch, re-sent when a newer host shows a lower ack, and `seq` is persisted. Host self-confirmation uses member heartbeats, not relay `OK`. The risk text is corrected. *Why:* acked votes could be lost in a partition.
- **I1.** The code only finds the inbox and protects `hello`. A random room key is delivered by ECDH and rotated on kick. PBKDF2 drops to 100k.
- **I2.** A lazy `online?: () => Promise<OnlineGame>`; a 20 KB budget for net plus adapters.
- **I3.** The case where the creator is both host and admin is spelled out (acting admin at takeover).
- **I4.** Mafia secrecy:
  - Cupid and Kamikaze steps show cover screens to everyone;
  - no night progress or presence dots;
  - the engine's `mafiaTarget` rule;
  - offline voters counted as «Нікого» only after the admin confirms.
- **I5.** A 12-digit numeric code with `inputmode=numeric`; pasted text accepted. (Since 1.6.1 five letters and digits, §4.1.)
- **I6.** «Шукаємо кімнату…» for 30 s; "no relay" and "no host" are told apart.
- **I7.** The 16 cap is tied to the write budget and stage-0 measurements; 16-name vote lists use a two-column grid.
- **Minor.**
  - The kind is checked against the registry (25913 is not in the NIPs table).
  - Spy history is room state, and the offline history is never written.
  - e2e partitions use the test relay or `routeWebSocket`.
  - Reconnects are silent until 15 s.

## 16. Changes after stage 0 and the logic review (v2 → v2.1)

- **Relays:** the 9 relays that passed the probe and the 60-minute spike are listed in §2.4.
- **Event size:** whole events ≤ 30 KB, plaintext ≤ 21 KB (relay.primal.net rejects ephemeral events over 32,768 bytes).
- **Takeover bound:** host outages up to about 65 s are safe, not 90 s, because members count silence from the last heartbeat they heard.
- **New behaviours found by 10,000-seed simulation:**
  - a member that missed two host heartbeats asks for a snapshot on all relays;
  - watch-mode heartbeats carry `seen`, and takeover waits for the group's freshest host contact;
  - after a gap, a resume or a demotion a device reports in on all relays;
  - a host answers a stale claim with its snapshot.
- **Intent retention:** an intent is dropped only when every member reported a revision that contains its ack; memory is bounded at 500.
- **Logic review fixes:**
  - write-ahead persistence, and a restarted host resumes at epoch + 1;
  - the last view and the clock offset are persisted, and a fresh host seeds presence from the last view;
  - succession falls back to the member list;
  - newer epochs win over shorter admin chains;
  - demotion only on a verified snapshot;
  - acting admin from `succ`;
  - no transfers to kicked members.

## 17. Security review of the transport (December 2026)

- **C1, room keys:**
  - a welcome is accepted only from the current host once a device has a key, and only for a newer generation;
  - never by a host, never from a kicked member;
  - on the first join, the key is dropped again if the first snapshot comes from someone other than the welcomer;
  - a removed device is told by a host-signed `gone` on the join topic.
- **I1, CSP:** `connect-src` is generated from `allRelays()` and tested.
- **I2, hostile relays:**
  - the topic is checked before the signature;
  - ids that failed verification are remembered;
  - a relay that sends more than 50 events/s (burst 100) is dropped and replaced;
  - session work is bounded at 200 jobs.
- **I3, floods:** a host admits at most 16 members, and the welcome bookkeeping is bounded.
- **I4:** documented limit (§5.3).
- **I5, join salt:** the join salt carries the UTC day. Since 1.6.1 codes are short and the join key takes 300 000 iterations; §4.1 says what that does and does not protect.
- **Minor:**
  - M1: events more than 10 minutes off are dropped;
  - M2: reconnect backoff resets only after 10 s open or a message;
  - M3: one resubscribe timer per subscription;
  - M4: a restored key is checked against the room's generation;
  - M5: the room key is deleted on leave, kick or a failed join, and never backed up;
  - M6: admin signatures carry a fixed domain tag.

## 18. Coming back to a room (1.8)

People who tried version 1.7 online asked for four things: to see the code while a game runs, to get back in after their phone lost the room, to be reminded of the room they fell out of, and not to type their name again. This section says how; the protocol stays version 1, and older apps in the same room ignore what they do not know.

### 18.1 The same person, the same device

The device's key for a room comes from its device secret and the room id (§3), so the same browser or app gets the same `pid` however it returns: by the hint, by the link or by typing the code. It is a member already; the host welcomes it and nothing else happens. What was slow is now quick:

- a returning device asks for the state at once (`need`, also while it only listens), and it stops listening as soon as its host has spoken: seconds become one round trip;
- a socket that died in the background still says it is open. After a resume, after the `online` event and after 50 s of silence every relay is asked something it must answer (a repeated `REQ`, answered by `EOSE`); no answer in 5 s drops the socket and connects again.

### 18.2 The same person, another device: nickname and code

A device with an unknown key says its name in `hello` (as before). The host compares it with the names in the game:

The names compared are the ones everybody sees, without capitals and punctuation; whom the room called «Тарас 2» because it had a Тарас already comes back as «Тарас» too, once the first one is found to be here. The first one always goes first: while it is not clear whether that player is away, the seat of a «Тарас 2» is not given either (it may be what an earlier try to come back has left behind).

1. **No such member**: as before (in while the room is open, the admin's «Пустити» while a game runs).
2. **A member of that name is away**: the new device takes the seat. The member list keeps its order, the new `pid` stands where the old one stood, so everything that counts by index (seats, votes, roles) goes on; games that keep `pid`s rewrite them (`GameRules.moveSeat`). Sealed parts are sealed again for the new key. Everyone sees «{name} повертається з іншого пристрою»: nobody can take a seat in silence, which is what §1.3 of the product rules asks of any second look at a role.
3. **A member of that name is here**: not let into the seat. The device is a newcomer like any other (rule 1).
4. **A guest who came too early**: the old phone or browser tab still answered, so the player was let in as a newcomer and has no card. When they come in once more (the code and the name, or «Повернутися»), the host looks again: once the member of that name is away, the guest and that member change places in the list, and everyone sees the same notice. When the old phone was the host, the guest says the name again to the one who hosts next. Only for a guest without a place in the running game (`GameRules.plays`): whoever plays keeps their own seat, whatever they type.

**Away** means: unheard for 60 s; or said goodbye (`bye`) 10 s ago and not heard since; or does not answer: the host sends `ping`, and 8 s without a word from a member unheard for 30 s settles it. A live app answers a ping at once, so two people called «Олег» are told apart in a second. Every newcomer is a question of its own: what the member answered for somebody else, a moment before their battery died, does not count. While the host is finding out, it answers `wait` with `why: 'seat'`, and the phone says «Повертаємо тебе в гру…».

`RoomState.moved` remembers old key → new key. The old device, when it wakes up, sees that its seat is elsewhere, says so and forgets the room; the same name and code bring it back once the other device is gone. The admin's rights: the signed chain cannot name the new key, so the holder of the admin's seat acts as the admin (§5.3) and cannot hand the rights on.

When the member who left was the host itself, nobody answers `hello` until the takeover. The first member in the succession then answers `wait` with `why: 'host'`, so the phone keeps waiting instead of saying that there is no such room.

### 18.3 Goodbye

`bye` goes to the room when a page closes (`pagehide`) and when someone leaves with the button. A closing page has no time to encrypt, so the session keeps a sealed one ready (renewed every 40 s). It is a hint, never a proof:

- the member counts as unheard for 50 s, so after 10 more they are away; a reload is back long before;
- after the host's `bye` the others wait 15 s instead of 90 s and then elect (§7.3): the epochs keep a returning host harmless, as always;
- `left` (the button) counts at once.

A host whose app goes to the background does not wait to be missed: it hands the room to a member heard within the last heartbeat (`stepAside`), one that can open the sealed part when there is one. It keeps running while the system lets it, so a player with another window in front stays in the room as a player. A session whose timer stood still for 5 s was asleep and comes back as after any pause: it asks and listens before it speaks.

### 18.4 The hint

`net:session` also keeps where the game stood (`stage`: lobby, game or over) and whether the player left with the button. When the app opens, the menu reads only those fields (no online code) and offers «{game}: кімната {code}» with «Повернутися». It is not offered when the game was over, when the admin removed the player, when the seat went to another device, after 6 h, or once closed. Leaving a running game with the button keeps the offer: a wrong tap must not cost the game.

### 18.5 The code

The room's code is in the corner of every screen of a room, for everybody, all the time (the owner's request of 26 December): also while the connection is lost, when the band says what is wrong and the corner only changes its colour. Beside a running clock in «Бункер» it stands over the dots. In the lobby it appears there as soon as the large code has scrolled away. Behind it, at the top of the room's sheet and of the admin's menu, the code is large, with «Поділитися» and «Скопіювати код».
