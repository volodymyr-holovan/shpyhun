# Concept 10: online «Мафія»

> The screens and texts were replaced by the redesign (`12-redesign.md`); the rules, the protocol and the vault below are unchanged.

Status: v2, revised after two independent critiques (logic/security and game/UX), December 2026. Stages M0–M4 are built (`src/games/mafia/online/`, `src/core/net/vault.ts`); online Mafia is open since 1.5.0, after the security review of the vault and a device check with six phones on the public relays (a build with `VITE_MAFIA_ONLINE=0` turns it off). §18 lists what the review changed.

M2 notes (what the build settled):

- **Taken early from M3's core list (§11.4):** `GameRules.privateKinds` (later resends; nothing private goes into a host silent for 20 s, and a resend goes only after the host spoke without acking) and `GameRules.quiet` (1 s coalescing at night and in the vote). `GameCtx.hostSince` carries the grace of §5.3. Spy does not use them, so its behaviour is unchanged.
- **Slots on the plain adapter:** an unacked form intent is brought up to date in place, so its resend carries the current picks (the stand-in for sealing at send time).
- **Results:** one or more lines per phone, joined in one paragraph (the shape is the same for every role); checks name the player («Тарас — мафія»), and the journalist's pair is read from the newest note.
- **The covered form:** a quiet panel with the night's name; «Торкнись, щоб відкрити» is the tap pad in the thumb zone, as the card's.
- **After the Kamikaze's pick** the paper is shown again with whom he took, then last words.
- **Write budget, measured on the simulator (16 phones, 10 % loss):** a normal night about 55 events per minute per relay; every minute from a host loss on at most about 70. A minute that still holds the slot bursts before the loss and the core's snapshot requests and re-announce after it peaks at about 83 on the worst seed: the core's need/announce policy, not the game, decides that one.

M3 notes (the vault, as built):

- **The release gate's verdict: ship the vault.** All eight simulator properties of §14.1 hold over 2,000 seeds each (`VAULT_SEEDS=2000 npx vitest run tests/unit/mafia-online-sim.test.ts`; the default `npm test` runs 12), with loss, latency, duplicates, partitions and restarts; the real-crypto tests (`net-vault.test.ts`) and the storage-secrecy e2e pass on android-chrome, desktop-chrome and iphone-webkit. The §16 fallback is not needed.
- **A synchronous AEAD instead of WebCrypto AES-GCM.** WebCrypto is async only, and the vault must seal inside the node's synchronous steps (before every snapshot and every write-ahead copy, so the stored room and the stored box always match) and open on adoption with no gap. `crypto.ts` has `sealSync`/`openSync`: encrypt-then-MAC with an HMAC-SHA256 counter-mode keystream and an HMAC-SHA256 tag over the associated data, the 16-byte nonce and the ciphertext, separate keys from HKDF. No new dependency. Room traffic keeps AES-GCM.
- **The vault runs inside `RoomNode`** (`NodeConfig.vault`): `persist()` strips the private part, `save()` and `snapOut()` reseal first, `adopt()` opens, the constructor reopens a restored box before anything runs (the "async reopen before the node" of §2.4.3, synchronous here). The simulator runs the same `Vault` class with a fast fake cipher (`FakeCipher` in `sim.ts`): that is `SimVault`.
- **The header is self-authenticating (security review, December 2026).** A member that holds the room key can still force a higher epoch (I4); without this it could publish a header of its own (the same deal, the next generation, its own key, itself as the only holder) and every phone would seal its night choices to it. Now the holder-host signs the whole header (Schnorr with the game key: every field, the box included); each rotation's new key is signed by the key before it (`rot`); every phone pins the deal's first key (`gpk0`) from the first header it sees for a deal and stores the pin. A header that does not verify along that chain is foreign: the phone treats the game as locked, seals nothing to it, accepts no slices for it, never ranks its holders, and a key holder takes the game back at once. `tests/unit/mafia-online-vault-attack.test.ts` runs exactly that attack. Residual: a phone that sees its first header for a deal from a hijacker pins the hijacker's key (trust on first use); the hijacker cannot read anyone's existing roles, but could deal a game of its own.
- **Slices come from the host only**, never more than 4 revisions ahead of the trusted header, never below the revision this phone stored (the pin keeps it across a restart). A standby has the key and could seal real slices: they are refused.
- **A deaf host steps down.** A vault game's host that hears nothing for 30 s (its own echoes included: subscriptions that died while publishing works) asks the transport to resubscribe; after 60 s it stops publishing so a key holder can take over, and follows again as soon as it hears anything.
- **Storage:** the phone's own private intents are stored as empty markers (kind and sequence only); after a restart the empty intent is a no-op and the state-based resend brings the choice back. The game keys and the pin are deleted when the game returns to the lobby (abandoned or «Ще раз»).
- **Followers never keep the secret in the room.** A standby keeps its latest full game (public part and secret of one box) aside and continues from it only when it becomes host (a takeover, a handover, or taking a locked game back). The room's own names and versions win (`GameSecret.merge`).
- **A vault game's host in a gap does not advance the game.** A host that hears no relay for 20 s stops `tick`: otherwise a cut-off holder resolved the night alone, and that private progress later won over what the room saw (the simulator found it).
- **The locked-game reclaim** (§2.4.6, I4) waits 2 s after the holder first hears a non-holder host. The holder flag of a claim comes from the public header, not from the claim's `h`.
- **Durable:** a standby joins `holders` only after a `vack` for a box (so it has the deal); members report their revision at once on a new deal (a `phb` to every relay), so the cards open within a second or two.
- **Padding:** slices 384 B, intent data 128 B, the box in 2 KB buckets by table size (16 players: 6 KB; the worst secret measured is about 4 KB). Worst case (16 players, 24-character Cyrillic names, a 15-entry admin chain, maximum notes): snapshot 18,514 B (with the header's signature), slices 9,474 B, both under 19,000 B; each key rotation (a kicked holder) adds about 200 B to the snapshot, still under `MAX_BODY_BYTES` (21,000).
- **Clients are state-based** (forms and ballots): a phone sends its state again when its acked choice is missing from the host's echo, compared only with a slice of exactly the header's `srev`, never while locked, 6 s after the ack.
- **Write budget, simulator, 16 phones, 10 % loss:** a normal night 64 events per minute per relay, every minute around a host loss (including the one that straddles it) at most 68, the vote 40. What brought the straddling minute from about 83 to 68: in a `quiet` step the core's `need` after two missed heartbeats and the report after a gap go to one relay in rotation; slices go out at most every 2.5 s; a member asks for missing slices only after the host spoke without sending them. Spy has no quiet step: its behaviour and tests are unchanged.
- **Version gate:** `MAFIA_ONLINE_V` is 2 (an M2 app would compute slices from a secret that is no longer there).
- **Not done in M3:** the Android device run of §14.3 (no emulator in this round), the TalkBack night, the layout sweep of the new lock and «Роздаємо ролі…» states.

M4 notes (voice and admin extras):

- **The narrator** (`narration()` in `logic.ts`): phase lines from the public view only, from the §8 allow-list; no `vote_start`, `vote_candidate`, `vote_allOut`, role calls, `cupid_*`, `lovers_*`; `kamikaze_trigger` only in an open game; the day timer's one minute, ten seconds and end. Each line plays once per deal and phase counter; the keys are kept on the phone, so a resent snapshot, a host change or a reload never repeats one. `morning_lovers` is allow-listed but not played: the cause of a death is never public.
- **Placement:** «Вимкнено» (the default until the device test), «На кожному телефоні», «Лише на телефоні адміна» (the admin's or the acting admin's phone). The lobby line «Голос: … · змінити» (the admin changes it); «Звук на цьому телефоні» in the connection sheet mutes one phone. The first tap on the online screen unlocks audio.
- **Admin extras:** «Віддати місце» (a spectator's person sheet: an offline seat moves to that phone, `mafia:reseat`), «Зробити хостом» (holders only while a game runs; the core refuses a move to a non-holder too), «Завершити гру без розкриття ролей» on the lock screen (`mafia:abandon`), «Ролі роздали заново — подивись свою роль» after the documented double fault.
- **Not done in M4:** the device test with a call running (§14.3), so the voice default stays «Вимкнено»; release notes.

Builds on:

- `06-mafia.md`: the offline game, roles, the engine and the narrator;
- `07-online.md` and `07-online-ui-contract.md`: rooms, relays, host and admin, intents, `GameRules<G>`;
- the online Spy as the reference: `src/games/spy/online/{logic,store}.ts` and `src/games/spy/online/screens/Online.tsx`.

It replaces the short Mafia sketch in `07-online.md` §8.3 where they differ.

## 1. Decisions in brief

From the owner and the lead:

- Online play is internet only.
- Each player sees their own role and makes their own moves on their own phone.
- The admin's device hosts the game.
- The narrator's voice is optional; its default is decided after a device test with a call running (§8).
- Players talk in their own call, or sit together.
- **The host and one standby may be able to read the roles: accepted for friendly groups.**
- The night lasts 60 s by default and the admin can change it.
- A non-playing online host is a later option (M5).

Taken here, each argued below:

1. **Roles are sealed (§2).** The replicated room carries the private state encrypted. Only the **key holders** can read it: the host and one standby. Every other phone opens only its own **slice**: its card, its night questions, its results. Spy keeps friendly trust.
2. **The night is simultaneous and fixed-length (§5).**
   - Every living player gets the same form for the same `T` seconds.
   - Choices travel as state in fixed slots, so timing, intent counts and sizes do not show who acts.
3. **The whole offline role set runs on the unchanged engine (§3).** All 13 roles from `roles.ts` go through `engine.ts`. The family's kill follows the offline **shooter rule**: the Don, otherwise the shooter, decides. Dawn results equal those of offline play for the same picks.
4. **The day runs by itself on synced timers (§4).** The admin's buttons are overrides. Ballots are secret until the vote closes, then everyone sees who voted for whom, like raised hands. The engine's `voteOutcome` decides.
5. **The narrator says phase lines from a fixed allow-list (§8).** It never calls a role. It plays on every phone (a call) or only on the admin's phone (one room).
6. **Dead players and late joiners watch the public state only (§7).** There is no ghost view.

## 2. Trust model: who can read the roles

### 2.1 The problem

`07-online.md` §6.1 replicates the full `RoomState` to every member, so that any device can take over as host. Spy accepts that ("friendly trust"). For Mafia it is too weak:

- **It is a one-minute cheat in a browser.** `net:session` keeps the last snapshot as plain JSON in `localStorage` (`parseStoredSession` in `src/core/net/store.ts`). F12 shows every role.
- **Mafia is hidden information for 30–60 minutes.** One peek spoils the evening unnoticed.
- **The night would be in the state too.** That means the doctor's heal, the checks and the family's target.
- **The packaged apps are much safer than the web build.** Release Android and iOS WebViews are not inspectable without root or jailbreak; web builds, including `npm run dev:phones`, are.

### 2.2 Options

| | What it is | Who can read the roles | Cost | Verdict |
|---|---|---|---|---|
| A. Friendly trust (as Spy) | Full plaintext state on every phone | Every member | None | Fallback only (§16) |
| B. **Sealed state, key holders** | Private state encrypted under a per-game key held by the host and one standby; per-player slices | The host and the standby | Medium to high: a `vault` layer in `core/net` (§2.4), padding (§2.5), ranking and persistence changes | **Chosen**, behind a release gate (§16) |
| C. Sealed to the host only | B without a standby | The host | As B, minus rewrap | Rejected: a lost host locks the game; mobile networks make that common (`07` §5) |
| D. Cryptographic dealing (mental poker, MPC) | Nobody holds all roles | Nobody | Very high: every night becomes a multi-party protocol over relays | Rejected: out of proportion |
| E. A non-playing online host | The admin's device sits out and shows the notebook, as offline «Ведучий» | One person who does not play | Low on top of B | Later (M5), by the lead's decision |

### 2.3 Decision: B, "the host reads"

The host is a player's phone and must resolve the night, so some device has to know everything. Offline, that device is the phone in «Телефон» mode, or the human host. B keeps that knowledge to **two devices**:

- the **host** (by default the admin's own phone);
- one **standby**, so that losing the host does not lose the game.

**Residual risk.**

- A holder could read roles with dev tools: on the release apps that needs root or jailbreak, on a web build F12.
- The app never shows another player's role on any screen.
- Non-holders hold ciphertext only, in memory and in storage.

**Hijack: the takeover still exists, but brings no key.** `07` §5.3 I4 still lets any member that holds the room key force a higher epoch and become host (`node.ts`). B makes that useless for reading:

- **Wrap only to holders.** Holders never wrap the game key to a host that is not already in `vault.holders` (§2.4.4).
- **The deal comes from the host.** The host deals itself (§2.4.7), so no dealer ever seals to a non-holder.
- **No read, no night.** A hijacking member gets no key. It cannot read roles and cannot run the night.

**The honest limit: any member can lock the game.** By hijacking the host, any member can lock the game (§2.4.6). That is a denial of service, not a leak. It ends when a holder takes the host back (§2.4.6), and the admin can kick the member; a kick rekeys the room, so they cannot repeat it. In a friendly group this is acceptable, and it is written down rather than hidden.

### 2.4 The vault

It lives in `core/net`:

- a new `src/core/net/vault.ts`;
- hooks in `session.ts`, `node.ts` and `protocol.ts`.

It is game-agnostic; only Mafia uses it. It needs nothing new: secp256k1 ECDH, `derive` (HKDF) and AES-GCM `seal`/`open` from `crypto.ts`. `wrapKey` gains a **purpose** argument (`'welcome' | 'vault'`), so room-key and game-key wraps never share a derived key.

#### 2.4.1 Keys

| Key | What | Who has it |
|---|---|---|
| Room key `K` (existing) | All room traffic | Every admitted member |
| **Game key pair** `gsk`/`gpk`, generation `gk` | Fresh per dealt game (`gid`); rotated when a holder is kicked (§2.4.9) | `gsk`: holders only. `gpk`: public, in the vault header |
| Box key `HKDF(gsk, "box/" + gid + "/" + gk)` | Encrypts the private state | Holders |
| Slice key `K_s = HKDF(ECDH(gsk, pid_s), "slice/" + roomId + "/" + gid + "/" + gk + "/" + s)` for seat `s` | One per seat | The seat's player computes it as `ECDH(sk, gpk)`; every holder can compute it too |

One symmetric key per seat covers both directions: slices to the player, and private intents to the holders.

#### 2.4.2 What travels, and the vault's own revisions

**Header in the snapshot.** `RoomState` gets an **optional** field, so the protocol stays `p = 1`. `isRoomState` already tolerates extra fields.

```ts
vault?: {
  gid: string; gk: number;
  gpk: string;          // x-only hex
  holders: Pid[];       // confirmed holders (vack received), host first
  vrev: number;         // the box's own monotonic revision
  box: string;          // AES-GCM(boxKey, pad(secret), aad = roomId|gid|gk|vrev)
  srev: number;         // revision of the latest slices message
} | null
```

**Slices travel in their own message**, because they do not fit in the snapshot (§2.6):

```ts
{ t: 'slices', from, gid, gk, srev, s: string[] }
// one entry per seat: AES-GCM(K_s, pad(slice), aad = roomId|gid|gk|srev|s)
```

It is sent when the slice content changes and on `need`.

**Three new messages, and old apps.** The new message types are `vkey` (wrap), `vack` and `slices`. An old app drops them, because `parseMsg` rejects an unknown `t`. Mafia rooms still need new apps, and the game gate in §2.4.10 ensures that.

**Why the vault has its own revisions (`vrev`, `srev`), not the room's `rev`.** The room's `rev` changes for reasons unrelated to the secret:

- `becomeHost`;
- admissions;
- names;
- a restarted host at epoch + 1.

An AAD bound to `rev` would make every such box unreadable.

**Rules for the revisions:**

- **Only a holder changes the vault.** A holder-host reseals the box with `vrev + 1` only when the secret actually changed (session-side identity check), and the slices with `srev + 1` only when a slice changed.
- **Non-holder hosts carry `vault` verbatim,** never touching or dropping it.
- **Holders reject an older box.** For the same `gid`/`gk`, a holder ignores a box with a lower `vrev`.
- **Holders keep their secret.** A holder never replaces a good secret with `null`: a snapshot without a readable box keeps the held secret.
- **Members ignore older slices.** A member ignores slices with a lower `srev`.
- **`need` brings both.** A member whose `srev` is behind the header asks with `need`, and the host answers with the snapshot and the slices.

#### 2.4.3 Holders, the node and persistence

**In memory.**

- On holders, the node's game value carries the plaintext `secret`.
- Before a snapshot goes out, the session (which already seals asynchronously in `sendRoom`) strips `secret` and attaches the current vault header.
- When a snapshot comes in, a holder opens the box (async) and restores the secret before `node.receive`; a non-holder never sees one.

**In storage.**

- **The write-ahead copy never holds the plaintext secret.** `onPersist` runs synchronously before the async seal. So the session's persist handler strips `secret` and stores the copy together with a box sealed **from the same secret**; the outgoing snapshot waits for that seal. The stored room and the stored box always match.
- Holders also persist `{gid, gk, gsk}` in `net:session`.
- **On restore,** the session opens the stored box asynchronously **before** constructing `RoomNode`.
- **A corrupt `net:session` is dropped, not kept aside.** That is an exception to the "keep corrupt data aside" rule, because the copy may contain `gsk`.

#### 2.4.4 The standby and wrapping

**Who is the standby.**

- **Random:** a living, online, seated member, chosen at random with crypto randomness.
- **When none is living:** an online seated member.
- **Never:** spectators, or members by what they say about themselves (no app or platform hints).

**Handing over the key.**

- The host sends `vkey {to, gid, gk, wrapped}` with `wrapKey(hostSk, to, roomId, …, 'vault')`. It sends again every 5 s until a `vack {gid, gk, vrev}` arrives.
- The receiver checks that the unwrapped `gsk` matches `gpk`. That check is self-authenticating.
- `holders` in the header lists confirmed holders only.

**Replacing the standby.**

- A standby that is «Офлайн» (80 s) is replaced.
- At most **3 standbys per game.** After that the host keeps going alone, and the rules text says a lost host may lock the game.
- A replaced standby still knows the secret up to then. `holders` lists every device that has ever held the key.

**The rule that closes the hijack:**

- a holder wraps `gsk` **only** to a pid already in the last verified `holders`, or to a standby it picked itself as host;
- **nothing ever wraps to a host that is not a holder.**

#### 2.4.5 Takeover ranking

- **`View.succ` is not modified.** The acting admin is still computed from the plain admin-first order (`admin.ts`, `actingAdmin`).
- **Holders rank before non-holders in every comparison:**
  - in `playerTick`'s candidate sort, holders first, then fresher `(ep, rev)`, then the succession index;
  - in `better()`;
  - in claim comparison (claims get an optional `h: boolean`);
  - in `fallbackSucc()`.

  Freshness still decides within each group.
- **The flag comes from public data.** The holder flag comes from `vault.holders`. A non-holder that lies about it gains nothing: it gets no key.

#### 2.4.6 Locked: the host cannot open the box

If the host is not a holder (both holders gone, or a hijack), the game is **locked**.

**How the session flags it.** The session tells the node through `NodeConfig.locked?: () => boolean`, and the node passes `GameCtx.locked`.

**What `apply` does while locked:**

- it **acks game intents as no-ops,** with no deferral, because deferring would stall the per-device `seq` chain (`apply` accepts only `seq === ack + 1`);
- `mafia:abandon` and `mafia:name` still apply;
- the core's `room:*` intents (kick, host move) always pass.

`tick` does nothing.

**Clients are state-based.** After the unlock, each phone compares its local form or ballot with the echo in its slice and sends the current state again if they differ (§5.4).

**Leaving the lock:**

1. A holder that hears a non-holder host **claims the host** at a higher epoch (the I4 path, used legitimately), from its own latest state. It then announces the vault; or
2. the admin taps «Зробити хостом», which in a locked game offers holders only.

**On every phone:** «Чекаємо, поки повернеться: Олег або Іра» and «Попросіть їх відкрити застосунок». The admin also gets «Завершити гру без розкриття ролей».

#### 2.4.7 The deal happens on the host

Why the host, and why the cards wait:

- `mafia:deal {round}` from the admin carries no secret: only the round number. The settings are already in the room.
- The **host** deals inside `apply` with `GameCtx.random`, a new core field: crypto randomness on a real host, seeded in the simulator. The host's session then creates `gsk`/`gpk` for the new `gid`.
- **No plaintext deal ever sits in another device's `node.pending` or `net:session`.**
- A deal is not idempotent: applied twice, it gives different roles. So the **cards stay closed until the deal is durable.** «Показати» is enabled only when:
  - the standby has confirmed `gsk` for this `gid` with `vack`, at a `vrev` that contains the deal; and
  - every **online** member has reported a `rev` that contains the deal.
- The core gives games `GameCtx.vault = { durable: boolean }` for this.
- `view.stable` alone counts offline members too and could block the deal forever, so it is not used.

**The residual case.** Both holders are lost before an offline member returns, and that member, which never saw the deal, becomes host. It would apply the admin's resent `mafia:deal` again. Phones that see a new `gid` for the same round show «Ролі роздали заново — подивись свою роль». This needs a double fault and is documented, not prevented.

#### 2.4.8 Private intents

- The private kinds are `mafia:form`, `mafia:ballot` and `mafia:kamikaze`. Their `data` goes out as `{ s: AES-GCM(K_s, pad(data), aad = gid|gk|seat|seq) }`.
- The host's session opens it before `node.receive`, so `GameRules.apply` stays synchronous and pure.
- **Sealing happens at send time,** and the session fills in the form's **current** content then (state-based, §5.4).
- **Resend schedule:** private kinds start at 6 s (not 3 s), then 10 s, then 20 s.
- **No resend in watch mode:** private kinds are not sent at all while the host is silent; the new host's snapshot triggers the resend (`07` §6.1).

#### 2.4.9 Kicks and rotation

- **Kicking a seated player** also applies `removePlayer(seat, 'left')` (§7).
- **Kicking a holder** rotates the game key:
  1. a new pair, `gk + 1`;
  2. the box and the slices are resealed;
  3. the new key is wrapped to the remaining holders;
  4. a new standby is picked if needed.

The kicked device keeps what it already knew.

#### 2.4.10 Version gate

The protocol stays `p = 1`, and Mafia is gated at game level:

- `mafia:name {name, v}` carries `MAFIA_ONLINE_V`.
- The lobby disables «Роздати ролі» while any member's `v` differs, and says «Онови застосунок: Олег».

### 2.5 Leaks other than content

| Channel | Leak | Countermeasure |
|---|---|---|
| Intent count (`acks` is public) | Mafia changing picks would send more intents | **State-based slots** (§5.4): at most one form intent per slot, carrying the current state |
| Intent timing | The first tap after «Ніч» | Fixed slot times + random 0–2 s per device |
| Sizes | A commissar's notes grow; mafia slices carry tags | Compact encoding (seat indices, one-letter role codes, bitmasks for valid seats); padding of slices to **384 B**, intent data to **128 B**, the box to **2 KB** buckets fixed for the game. **Fail closed:** content that overflows its pad is never sent; the host shows a notice, and the worst-case tests (§14) keep it from happening |
| Snapshot rate | A snapshot per pick | `GameRules.quiet(g)`: during the night and pick steps the node coalesces changes into one snapshot per **1 s** (not 150 ms). Snapshots then follow slot bursts, not picks |
| Night length | Ends when all are done | Fixed `T` (§5.3) |
| Question count | Two-pick roles | The same `q` for every living player, from public data per night (§5.1) |
| The target list | Self or last target greyed out | Every list shows every living player, self included; nothing is greyed out. Every role has at least one refused choice (self); a refusal shows the same line and leaves the selection unchanged (§5.2) |
| Votes (`acks`) | Who has voted or changed a ballot (not for whom) | **Accepted and documented.** A real table sees hands go up too, and every ballot is public at close |
| Presence, progress | «Зробили вибір 5/8» | None at night (`07` §8.3) |
| Screen, haptics | Red for mafia, vibration | One layout and colour for every role, no vibration (`06` §8, §12) |
| Sitting together | Someone sees your screen | Mitigated, not solved (§5.2): the form opens on a tap, the family's line is small and low-contrast, and the intro line asks people to keep their screen to themselves. **A shared room is weaker than a call;** the rules say so |

### 2.6 Size budget

The v1 estimate (18 KB) was wrong. A real 16-player snapshot with v1's layout is about **26–28 KB**, above `MAX_BODY_BYTES` (21,000), because:

- pids are 64 hex characters;
- admin-chain signatures are long;
- names, apps, seats and slices were keyed by pid.

`encodeMsg` returns `null` past the cap and the session drops it silently. `snapOut` has already cleared `dirtyAt`, so the change would never be retried.

v2 layout, worst case (16 players, 24-character Cyrillic names, a 15-entry admin chain):

| Part | Size |
|---|---|
| Room header: members, acks, kicked, admin chain (15 × about 210 B) | about 5.5 KB |
| View (`succ`, `ages`) | about 2.3 KB |
| Game public part: names as an array aligned with `room.members`, seats as member indices, the public state | about 2.5 KB |
| Vault header + box (2 KB padded, base64) | about 3 KB |
| **Snapshot total** | **about 13.5 KB** |
| `slices` message: 16 × 384 B padded → base64 | about 9.5 KB |

What made it fit:

- `apps` is gone;
- slices are keyed by seat and sent separately;
- names are not repeated in the box.

**Encode failure is loud:**

- the session raises a `too-big` notice;
- it logs the message type and size;
- it marks the node dirty again;
- a unit test builds the worst case above and asserts that both messages are ≤ 19 KB.

### 2.7 Cost

- **Code:**
  - `vault.ts`: about 300 lines;
  - session: about 180 lines (seal and open, persistence, `vkey`/`vack`/`slices`, the private resend policy);
  - node: about 100 lines (holder ranking, `quiet`, `locked`, `GameCtx` fields).
- **Bundle:** about 2–3 KB gzipped in the online chunk; the offline bundle is unchanged.
- **CPU:** at most 17 AES-GCM seals per change and one cached ECDH per seat.
- **Risk:** this touches election, persistence and the protocol, the hardest-tested part of `core/net`. It ships only behind the gate in §16.

### 2.8 What players are told

- **The rules page («Онлайн»):** one paragraph saying that during the game the roles are stored on the phone that holds the game and on one standby; the app shows them to nobody, but technically they are there.
- **The lobby:** one line, «Під час гри ролі зберігаються на телефоні хоста й ще на одному».
- **In game:** nothing on the connection sheet. The holders are named only on the locked screen, where people need the names.

## 3. Roles and rules online

- **The role set.** All 13 roles of `roles.ts`, with `lineup()` from `setup.ts`. The table is 5–16 players (`07` §4.3).
- **The engine is reused:** `createGame` (`host: 'phone'`, `seats: false`), `startFirst`, `startNight`, `askFor`, `targets`, `choose`, `checkAnswer`, `compareAnswer`, `mafiaTarget`, `shooter`, `resolveDawn`, `applyDawn`, `kamikazePick`, `startVote`, `setCount`, `voteOutcome`, `advanceVote`, `eliminateByVote`, `startDay`, `winner`, `dayNumber` and `cupidPending`.
- **Two small engine changes; offline behaviour is unchanged:**
  1. `Cause` `'left'` and `removePlayer(g, seat)`, with cascades and the win check (`07` §8.3).
  2. An optional `vote.voters` count. When it is set, `abstentions` and `voteOutcome` (including round 3's majority) use it instead of `alive(g).length`. Offline never sets it.
- **The shooter rule** (offline «Телефон» mode, `06` §11 B1).
  - The family's kill is the **Don's** pick; with no living Don it is the **shooter's** (`shooter(g)`: the first living mafioso by seat). Online, only that seat's pick is fed to `choose()`. Other mafiosi's picks are suggestions their teammates see.
  - The mafia card says «Ціль обираєш ти» or «Ціль обирає {name}», updated when the shooter changes.
  - Mafia cannot pick themselves online (one refusal per role, §5.2). That is a stricter subset of the engine's `targets()`, so the dawn still equals the engine's.
- **Cupid** is asked to link only on Cupid's night (night 0, or night 1 with «Вбивство в першу ніч»), as offline host mode's `script()` does. If he misses it, there is no second chance. This keeps `q` public (§5.1).
- **Variants:** the offline `Rules` (first-night kill, closed game, last word, «Підйом усіх», «Самогубець завершує гру», day timer).
- **Online-only settings:**
  - «Тривалість ночі»: 45 / **60** / 90 s. 45 s is disabled when `q = 2` and more than 12 players, so TalkBack users have time;
  - «Голос ведучого»: «Вимкнено» / «На кожному телефоні» / «Лише на телефоні адміна» (§8).
- **Dawn order.** At dawn, choices go to `choose()` per actor in `WAKE_ORDER`, so the dawn equals the offline engine's for the same picks.
- **Ballot encoding:**
  - a seat index ≥ 0, or **−1 for «Нікого»** (seat 0 exists);
  - round 3 («Чи залишають гру всі ці кандидати?»): 1 = yes, 0 = no.

## 4. Phases

```
lobby → deal → [night 0 (Cupid) | night 1 (first-night kill)] → morning → day → nominations → vote
      → (tie: defence → re-vote → round 3) → elimination → last word → night → … → end → lobby
```

The game **advances by itself** on room-time deadlines driven by the host's `tick`. The admin's buttons are overrides, and every automatic step can be stopped with «Пауза».

| Phase | What happens | Moves on |
|---|---|---|
| **Lobby** | Code, players, and the lineup for the current member count from `lineup()`: the roles in play, plus «Не в грі: від 12 гравців» for skipped ones. A settings summary. The admin's settings come from their offline `mafia:setup` and `mafia:onlineSetup`. «Роздати ролі» (admin) at 5–16. Nothing else is required (rule 1). | Admin |
| **Deal** | Each phone: the cover «Твоя роль» → «Показати» (enabled once the deal is durable, §2.4.7) → the card → «Сховати» (`07` §8.1, tap only). Public: «Ролі подивилися: 5/8». | When every online seated player has looked, or the admin's «Почати» |
| **Night** | §5. | Fixed `T` (plus a grace after a host change, §5.3) |
| **Morning** | The private result panel (§5.5), then «Ранковий випуск»: the dead with roles or «роль таємна» (as `Day.tsx`), «Цієї ночі ніхто не загинув». Then the Kamikaze step (§5.7), then last words. | Automatic |
| **Last word** | A synced 30 s per eliminated player, in order of death. The speaker sees «Твоє останнє слово» and «Далі»; the others see «Останнє слово: {name}». Off with the variant «Останнє слово» switched off. | Timer, the speaker's «Далі», or the admin |
| **Day** | The discussion timer (off / auto by `autoDayMinutes` / manual). Without a timer, the admin's «До голосування» ends it. | Timer → nominations close → vote |
| **Nominations** | During the discussion. A living player taps another living player in the compact grid → a small sheet «Висунути» / «Зняти». Nominees show on one chip line, in order. The nominator is **not** shown (it is said aloud anyway). You cannot nominate yourself; the Putana's client can be nominated (offline rule). | With the discussion. No nominees → «Сьогодні ніхто не залишає гру» → night after 10 s |
| **Vote** | A secret ballot (nominees and «Нікого»), two-column grid. The alibi nominee is shown disabled: «Алібі — сьогодні не можна вигнати». Public: «Проголосували 5/7». | All online living players voted + 5 s, or the admin's «Закрити голосування» |
| **Vote result** | All ballots are public. Players offline at close are **left out of the base** (`vote.voters`) and marked «без голосу (офлайн)»; the admin's confirm says so. Then `setCount` per nominee, then `advanceVote`. | Automatic |
| **Tie** | «Виправдання: {name}», 30 s each; the speaker may tap «Далі». Then the re-vote among the tied. On a repeated tie with «Підйом усіх»: «Чи залишають гру всі ці кандидати?» (yes/no ballot). | Timers |
| **Elimination** | `eliminateByVote`: the role per policy, cascades, the Kamikaze step, last word, the win check. | Night after 10 s («Пауза» stops it) |
| **End** | The winner as offline, every role, who voted for whom on the last day. «Ще раз» (admin) returns to the lobby with the same members; «Вийти з кімнати». | Admin |

**The first day** follows `startFirst`:

- with «Вбивство в першу ніч», Night 1 comes first;
- with Cupid, night 0 runs;
- otherwise Day 1 starts right after the deal.

**Pause** (admin, any phase) freezes every deadline in room time. At night the forms turn read-only with «Пауза», and the slot schedule shifts by the pause.

## 5. The night

### 5.1 Questions

- **The same number for everyone.** Every living player answers `q` questions, one after another.
- **`q` comes from public data, per night:**
  - `q = 2` if the dealt roles include the Don or the journalist;
  - or, on Cupid's night, if Cupid was dealt;
  - otherwise `q = 1`.

  Dealt roles are public (the lobby lineup), so `q` leaks nothing.
- **What each role is asked.** The texts come from `mafia.game.night.ask.*` where they exist:

  | Role | Question 1 | Question 2 (when `q = 2`) |
  |---|---|---|
  | Mafia, Don | «Кого вбиваєте?» (the shooter decides) | Don: «Кого перевіряєш?»; mafia: cover |
  | Journalist | «Кого порівнюєш?» | «З ким?» (the first pick is refused) |
  | Cupid (his night) | «Кого закохуєш?» | «А з ким?» |
  | Maniac | «Кого вбиваєш?» | cover |
  | Doctor | «Кого лікуєш?» | cover |
  | Bodyguard | «Кого охороняєш?» | cover |
  | Putana | «До кого йдеш?» | cover |
  | Commissar, or the promoted sergeant | «Кого перевіряєш?» | cover |
  | Everyone else | «Кого підозрюєш?» | «А кому довіряєш?» |

- **Pairs.** The answers to pair asks (`compare`, `link`) are joined into one `choose()` call at dawn.

### 5.2 The form (identical for every living player)

- **Covered until tapped.** It opens covered: «Ніч 2 · Торкнись, щоб відкрити», using the same `role-open` mechanics as the card. The question text is not visible until then.
- **Intro line,** at the top of every form: «Тримайте екран до себе, поки не з’явиться „Вибір зафіксовано“».
- **The list:** every living player, self included, in seat order, in a two-column grid that fits 320 × 568 with 16 names. Nothing is greyed out.
  - A tap on a choice the role may not make shows «Цього гравця обрати не можна» in the same place for every role (also in `aria-live="polite"`), and the selection stays as it was.
  - Valid seats come from the slice as a bitmask, computed by the host with `targets()`. Every role has at least one refusal: self, except the doctor's one self-heal.
- **After each pick** the question collapses to «Твій вибір: Тарас · змінити». With `q = 2` it shows «Твій вибір: Тарас, Іра · змінити». There is no «Готово». In reading order, your own pick comes first.
- **The shared line** under the grid, small and low-contrast, exists on every form. For everyone it shows the countdown «Ще 40 с»; for the family it adds the suggestions, «· Іра → Тарас», and «Ціль: Тарас» or «Ціль ще не обрано» (the shooter's pick). The extra text is short and dim. It is a residual for groups sitting together, accepted (§2.5).
- **Accessibility:** a visible countdown, with a polite `aria-live` announcement at 20 s and 10 s («Ще 20 с», key `mafia.game.night.left`).

### 5.3 Timeline

Let `T` be «Тривалість ночі», 60 s by default.

| Room time | What happens |
|---|---|
| 0 | The forms open on every living phone. |
| Slots | §5.4 |
| T − 8 s | Every form locks: «Вибір зафіксовано». |
| T | The host's `tick` resolves the dawn. |

- **Grace after a host change.** If the host became host (`becomeHost`) or resumed after a gap less than 15 s before `T`, it waits until 15 s after that moment. This gives phones whose slots went to the old host time to resend them to the new one.
- The night is never shortened by "everyone is done".

### 5.4 Slots (state-based)

- **Slot times:** `T − 8 s − 15 s × k` for k = 0, 1, 2…, never earlier than 10 s. For `T = 60` that is 22, 37 and 52 s.
- **Sending:**
  - At each slot (+ a random 0–2 s), a living, online phone enqueues one `mafia:form {gid, night, slot}` **if none is in flight**.
  - If one is still unacked, it is not duplicated: the session seals the **current** form into whatever it sends next.
  - Without loss, every player sends exactly one intent per slot.
- **On the host:**
  - **Slots are judged by their index, not by arrival time.** The host keeps, per seat, the content of the highest slot index ≤ the last slot of that night.
  - Anything for another `gid` or night, or with a higher index, is acked and ignored.
  - So a slot that arrives late after a host change still counts, if it arrives before the dawn resolves.
- **After an unlock or a host change:** a phone whose local form differs from the echo `mine` in its slice sends its state again.
- **The family's suggestions** reach teammates in the next `slices` message, about 1–2 s after each slot. That is two rounds before the lock.

### 5.5 Results

- **Frozen with the dawn.** Results are computed when the dawn resolves, from **exactly** the picks the dawn uses, and travel in the dawn's `slices` message.
- **Every living phone opens the morning** with a private panel for 4 s, «Результат ночі», then the newspaper. The phone waits for the dawn snapshot and its slices (at most 3 s, showing «…»).
- **What each role sees.** One font and one place for all:

  | Who | Result line |
  |---|---|
  | Commissar | «Мафія» / «Не мафія» |
  | Don | «Це комісар» / «Не комісар» |
  | Journalist | «Одна команда» / «Різні команди» |
  | Cupid | «Закоханих обрано» |
  | The lovers (on Cupid's night) | «Твоя пара: {name}» |
  | The sergeant | «Перевірка комісара: {name} — мафія» / «… — не мафія» |
  | Mafia, if the shooter picked nobody | «Ціль не обрано — ніхто не загине» |
  | Everyone else | «Прийнято» |

  These lines are part of the slice and count in the size and shape tests.
- **Notes.** The slice keeps the check history (at most 15 entries) as «Мої нотатки» inside the own role card.

### 5.6 Who sees what

- **Living players:** the form.
- **Dead players:** «Ти поза грою — мовчи до кінця гри» with the same countdown, and their own card on request.
- **Spectators:** «Ти глядач — зайдеш у наступній грі».
- **Nobody** sees progress or presence dots.
- **On blur, `pause` or 60 s untouched,** the form covers itself. «Показати» reopens it with its state kept, and slots send the kept state even while it is covered.

### 5.7 The Kamikaze

**A public step, in both open and closed games, as offline does** (`Day.tsx`, `KamikazePick`).

**Why not hide it.** In a closed game the pick reveals the Kamikaze anyway: a second player leaves the moment he does. The alternative, an equal-screen pick step after every death, would add 20 s to every death for nothing.

**The step:**

- the Kamikaze's own phone asks «Кого забираєш із собою?»;
- the others see «{name} обирає, кого забрати з собою»;
- the result goes through `kamikazePick`.

**In a closed game:**

- the screen does not name the role;
- `kamikaze_trigger` is **never** played (§8);
- the second death shows «роль таємна».

## 6. Public vs secret

Public = the plaintext game part. Slice = only that seat's phone. Box = holders only.

| Phase | Public | Slice (own seat) | Box |
|---|---|---|---|
| Lobby | Members, names, versions, settings, the lineup | — | — |
| Deal | Seats, phase, who has looked, `durable` | Role; family with the Don marked; shooter; the commissar ↔ sergeant partner | All roles; `gsk` on holders |
| Night | Phase, night, `q`, start, `T`, pause | Questions, valid-seat masks, own form echo, the family's suggestions and target | All forms, `Choices`, memory (`doctorLast`…) |
| Morning | The dead in order; roles per policy; the lovers' grief line; the Kamikaze step (public) | Result line, lover partner, notes | Causes, the alibi until the vote |
| Day | Timers, nominees in order, the alive list | Card, notes | — |
| Vote | Nominees, round, the alibi nominee (disabled), ballots cast count | Own ballot echo | Open ballots |
| Vote closed | Every ballot, who was offline, the outcome | — | — |
| End | Winner, every role, the Suicide's personal win | — | — |

- Causes (mafia vs maniac) are never public, as offline.
- **Dead players' slices** keep only role and notes: no family suggestions, questions or results.

## 7. Dead players, spectators, late joiners, removal

- **Dead players** watch the public view and keep their own card and notes. They do not nominate or vote, and see no other roles than the policy shows everyone. A dead admin keeps the admin controls.
- **Re-checking a card (rule 3).** Online there is **no public re-check counter.** The counter exists to catch someone looking at another player's card on a shared phone; online only your own card is on your phone. A counter would instead announce who keeps opening their card, for example the commissar reading his notes.
- **Late joiners.** After the deal, a new device asks to join, and the admin sees «{name} хоче приєднатися» with «Пустити» / «Ні». This is **new core work:** today `node.ts` silently ignores unknown `hello`s when the room is closed (`!room.open && !msg.known`), and the joiner sees «Кімнату не знайдено». An admitted joiner is a **spectator**: it has no slice and is seated at «Ще раз».
- **«Віддати місце»** (admin): `mafia:reseat {seat, to}` moves an offline seat to a spectator device. The next `slices` message seals that seat to the new pid's `K_s`, and the old pid becomes a spectator.
- **«Вивести з гри»** (admin, someone gone for good): `removePlayer(seat, 'left')`. The role is shown unless the game is closed; cascades and the win check follow. The device stays in the room as a spectator. The confirm explains: «{name} вибуває з гри й лишається в кімнаті глядачем. Щоб прибрати телефон із кімнати, обери «Вилучити з кімнати».»
- **The room kick** («Вилучити з кімнати», core): it implies «Вивести з гри» for a seated player and rekeys the room. For a holder it also rotates the game key (§2.4.9).

## 8. The narrator's voice

**Allow-list** (ids from `i18n/uk/voice.ts`; everything else is never played online):

- `night_start`, `night_first_start` (only on Cupid's night 0), `day_start`, `night_soon`;
- `morning_dead_one`, `morning_dead_many`, `morning_dead_none`, `morning_lovers`;
- `kamikaze_trigger`, **only in an open game**;
- `reveal_role`, `reveal_hidden`, `lastWord_start`, `lastWord_end`;
- `discussion_start`, `timer_oneMinute`, `timer_tenSeconds`, `timer_end`;
- `vote_nominate`, `vote_none_nominees`, `vote_alibi`, `vote_tie`, `vote_defense`, `vote_revote`, `vote_out_one`, `vote_out_many`, `vote_out_none`;
- `win_*`, `end_roles`.

**Excluded:**

- every role call;
- `night_closeEyes` and `night_pass_*`;
- `cupid_*` and `lovers_*`;
- **`vote_start`, `vote_candidate` and `vote_allOut`** (they ask for raised hands; online uses ballots).

**The one exception to "phase lines only":** `morning_dead_*` say how many died. That number is public on every screen at the same moment.

**No names in audio** (`06` §7). No new recordings are needed.

**Deduplication.** Each line is keyed by `gid` + phase counter, as offline `useLines` keys lines. A resent snapshot, a resume or a host change never repeats a line.

**Where it plays:**

| Setting | For | Behaviour |
|---|---|---|
| «На кожному телефоні» | A call | Each phone plays when the phase's snapshot arrives; a lag of 0.2–1 s between phones does not matter in a call |
| «Лише на телефоні адміна» | One room | Only the admin's phone (or the acting admin's) speaks |
| «Вимкнено» | | Text lines only |

- **The default** is decided after the device test in §14.3 (a call app on the same phone may duck or mute our audio). Until then the code default is «Вимкнено».
- The lobby shows one line: «Голос: на кожному телефоні · змінити».
- **«Звук на цьому телефоні»** is a device-local mute in the menu, not room state.
- **Unlocking:** the first tap on the online screen calls `unlockVoice()`. A failed line never blocks.

## 9. Disconnects, host change, admin

| Situation | Effect |
|---|---|
| A player drops at night | No new slots. The host uses their highest slot received, or none (= «Пропустити»). Back before the lock, the phone sends its current form. |
| A player is offline when the vote closes | Left out of the base and marked «без голосу (офлайн)» (§4). |
| A player drops during their last word or defence | The timer runs out as usual. |
| The host drops (≤ 65 s) | Nothing changes (`07` §7.1); deadlines are in room time. Private intents wait instead of being resent into a silent inbox (§2.4.8). |
| The host is lost | The standby (a holder, ranked first) takes over at 90 s, has the latest box, picks a new standby, and holds deadlines for the grace (§5.3). Phones resend their current forms and ballots, sealed to `K_s`. |
| The host and the standby are lost | Locked (§2.4.6) until a holder claims the host, or the admin ends the game without the reveal. |
| A hijack | Locked; a holder claims back; the admin can kick (§2.3). |
| The admin drops | Acting admin after 120 s (`07` §5.3, plain succession order). Timers advance on their own. |
| A restart | `net:session` restores: holders reopen the stored box before the node starts, others ask with `need` for the snapshot and the slices. |

**Admin controls** (the admin sheet; never secret; destructive ones behind a confirm dialog, never a hold — rule 6):

- «Пауза» / «Продовжити»;
- «+1 хв»;
- «Пропустити» (last word, defence);
- «До голосування»;
- «Закрити голосування»;
- «Ніч» (skips the 10 s countdown);
- «Почати»;
- «Вивести з гри»;
- «Віддати місце»;
- «Пустити» (late join);
- «Завершити гру» (reveals the roles);
- «Ще раз»;
- the core ones: «Передати права», «Зробити хостом» (holders only while a game is locked), «Вилучити з кімнати», «Новий код».

## 10. Screens

Route `mafia/online`. It is secret (`isSecret`, `FLAG_SECURE`) whenever the own card, a night form or the result panel can show, through a flag like Spy's `onlineSecret`.

**Look and layout.**

- The lobby uses the newsprint day theme; from the deal on, everything is night («Місто після опівночі», `06` §8).
- Actions sit in the thumb zone; the top band has the status and «Моя роль», «Ролі в грі» and «Правила».
- Safe-area tokens `--safe-*`.
- Every game screen fits 320 × 568 without scrolling.

**Shared parts.** Spy's `Entry`, `Searching`, `ConnBadge`, `ConnSheet`, `NameSheet` and `PersonSheet` move from `Online.tsx` to `src/core/screens/online/`, themed by `<Screen game>`. Spy's look and e2e must not change.

| Screen | Shows |
|---|---|
| Entry / Searching | As Spy, plus the late-join wait «Чекаємо, поки адмін пустить». |
| Lobby | The code; players; the lineup with skipped roles; settings summary; the voice line; the holders line (§2.8); «Роздати ролі». |
| Deal | Cover → card (art, name, short line, family, «Ціль обираєш ти / обирає {name}», partner) → «Сховати»; «Ролі подивилися: 5/8». |
| Own card (sheet) | The card plus «Мої нотатки». Hides on blur or after 60 s. |
| Night form | §5.2. |
| Night, out | Dead: «Ти поза грою — мовчи до кінця гри». Spectator: «Ти глядач — зайдеш у наступній грі». Both with the countdown. |
| Result panel | §5.5. |
| Morning | «Ранковий випуск», the dead, the Kamikaze step, last words. |
| Day | Discussion timer; players as a compact two-column grid (tap → «Висунути» / «Зняти»); the nominee chip line; admin overrides. |
| Vote | Ballot grid, «Нікого», the disabled alibi row, «Проголосували 5/7»; after closing, every voter → target and the offline marks. |
| Tie / round 3 | «Виправдання: {name}» timers, the re-vote grid, «Чи залишають гру всі ці кандидати?». |
| Elimination | Who leaves, the role per policy, cascades, a 10 s countdown to the night. |
| End | Winner, every role, «Ще раз», «Вийти з кімнати». |
| Locked | «Чекаємо, поки повернеться: Олег або Іра», «Попросіть їх відкрити застосунок», and the admin's exit. |

## 11. State and code

### 11.1 Files

```
src/core/net/vault.ts                   keys, box/slices/intent seal-open, padding, rewrap, rotation
src/core/net/{session,node,types,protocol,store,crypto}.ts   hooks listed in §11.4
src/core/screens/online/*               shared online screens
src/games/mafia/online/logic.ts         MafiaRoom, mafiaRules, parse, viewFor, sliceFor (pure)
src/games/mafia/online/store.ts         openMafiaOnline() (like spy/online/store.ts)
src/games/mafia/online/screens/Online.tsx, online.css
src/games/mafia/i18n/uk/online.ts       mafia.online.*
src/games/mafia/logic/engine.ts         + 'left' / removePlayer, + optional vote.voters
```

Nothing offline imports these (lazy `await import`). Online never writes `mafia:game`.

### 11.2 Types (sketch)

```ts
interface MafiaOnlineSettings { mafia: number; roles: RoleId[]; rules: Rules; nightSec: 45 | 60 | 90; voice: 'off' | 'all' | 'admin' }

interface MafiaRoom {                 // public part
  v: 1;
  settings: MafiaOnlineSettings | null;
  names: string[];                    // aligned with room.members ('' = «Гравець N»)
  vers: number[];                     // MAFIA_ONLINE_V per member, aligned likewise
  round: number;
  seats: number[];                    // member indices; seat i ↔ room.members[seats[i]]
  gid: string | null;
  pub: MafiaPublic | null;            // phase, counters {night, slot, day, voteRound, speaker},
                                      // deadlines, pause, alive bits, revealed roles, dead, noms,
                                      // vote {round, tied, cast, ballots|null, offline}, kamikaze, winner
  secret?: MafiaSecret;               // HOLDERS ONLY, never on the wire or in storage
}
interface MafiaSecret { game: MafiaGame /* names stripped */; forms: Record<number, [slot: number, a: number, b: number]>;
                        ballots: Record<number, number>; notes: Record<number, number[]> }
interface MafiaSlice  { srev: number; seat: number; role: string /* 1-letter code */; fam?: number[]; shooter?: number;
                        partner?: number; asks?: [kind: string, validMask: string][]; mine?: number[];
                        sugg?: number[]; res?: number /* result id */; resSeat?: number; notes: number[] }
```

### 11.3 Intents

Every game intent carries `gid` and the relevant **phase counter**:

- `night`, `slot`, `day`, `voteRound` or `speaker`;
- `mafia:name` and `mafia:settings` carry `round`.

`apply` returns the state unchanged on any mismatch.

| Kind | Who | Private | Counter |
|---|---|---|---|
| `mafia:name {name, v}` | anyone | no | — |
| `mafia:settings` | admin | no | round |
| `mafia:deal {round}` | admin | no (the host deals) | round |
| `mafia:seen` | seated | no | gid |
| `mafia:start` / `mafia:night` / `mafia:pause` / `mafia:resume` / `mafia:minute` / `mafia:skip` / `mafia:next` | admin (`skip` also the speaker) | no | the phase's |
| `mafia:form {night, slot}` + sealed content | living | yes | night, slot |
| `mafia:kamikaze {seat}` | the Kamikaze | yes | day/night |
| `mafia:nominate {seat}` / `mafia:withdraw` | living | no | day |
| `mafia:vote-close` | admin | no | voteRound |
| `mafia:ballot` + sealed content | living | yes | voteRound |
| `mafia:remove` / `mafia:reseat` / `mafia:end` / `mafia:abandon` | admin | no | gid |

`tick` moves every deadline-driven step (§4), with the grace of §5.3, and lets kicked members stop holding up «seen» or the vote.

### 11.4 Core changes

1. `RoomState.vault?` (optional), new messages `vkey`, `vack` and `slices` (unknown to old apps, dropped), `p` stays 1.
2. `GameRules` hooks:
   - `secret?: { strip(g), restore(g, s), slices(g): unknown[], privateKinds }`;
   - `quiet?(g)`.
3. `GameCtx` and the `tick` ctx gain:
   - `online: Pid[]` (members the host's view counts as online);
   - `random: () => number`;
   - `locked: boolean`;
   - `vault: { durable: boolean }`.
4. `NodeConfig.locked?: () => boolean`. While locked, game intents are acked as no-ops.
5. Holder-first takeover ranking in `playerTick`, `better()`, claims (`h`) and `fallbackSucc()`. `View.succ` is unchanged.
6. Persistence:
   - the session strips the secret in `onPersist` and stores the matching box;
   - the async reopen runs before `RoomNode` is constructed;
   - a corrupt `net:session` is dropped.
7. A resend policy per kind: private kinds start at 6 s and are not sent in watch mode. A `quiet` coalescing of 1 s.
8. `wrapKey(..., purpose)`.
9. **Late-join approval:** pending joiners on the host, `room:admit` / `room:deny`, and the admin prompt. This does not exist today.
10. A loud encode failure: a notice, a log and re-dirtying.
11. `NetStore.slice: Signal<unknown | null>`.
12. The shared online screens move to `src/core/screens/online/`.

## 12. Write budget

Per relay, 16 players, one IP, `T = 60`, 10 % loss (the `07` §7.1 line is 80/min).

| Source | Normal night | Night with host loss |
|---|---|---|
| Slot intents (16 × 3) | 48 | 0 while the host is silent (watch mode) |
| Resends of private kinds (first at 6 s) | about 5 | 0 in watch mode |
| Snapshots (1 s coalescing, about 3 per slot burst) | about 9 | — |
| `slices` messages | about 4 | — |
| `phb` (dead players and spectators only; intents count as heartbeats) | about 3 | — |
| Watch-mode `phb` (16 × 7.5 / 3) | — | 40 |
| Claims, vetoes, `vkey` | — | about 5 |
| Burst after the takeover (16 forms + snapshot + slices, spread over the following minute) | — | about 20 |
| **Total** | **about 69** | **about 65** |

- v1's 55 ignored resends; with 3 s resends and a host loss the critique measured about 136/min.
- The day vote stays as `07` §7.1 (ballots use the 6 s first resend).
- A simulator property checks ≤ 80/min per relay in both columns (§14.1).

## 13. i18n

New `src/games/mafia/i18n/uk/online.ts` (`mafia.online.*`), registered in `i18n/uk/index.ts`.

- **Reused from `mafia.game.*`:** `night.title`, `night.ask.*`, `night.accepted`, `night.isMafia`, `night.notMafia`, `night.isCommissar`, `night.notCommissar`, `night.sameTeam`, `night.diffTeam`, `night.left`, `morning.nobodyDied`, `morning.roleHidden`, `morning.lastWord`, `morning.lastWordDone` («Далі»), `vote.defence`, `vote.allOutTitle`, `end.*` («Ще раз»).
- **Reused from the setup:** the toggle labels («Останнє слово»).
- **Shared with Spy:** generic online strings move to core `online.*` with the shared screens.

New keys:

- **`lobby`:**
  - «Роздати ролі»;
  - «Не в грі: від {n} гравців»;
  - «Тривалість ночі»;
  - «Голос: {where} · змінити»;
  - «Вимкнено», «На кожному телефоні», «Лише на телефоні адміна»;
  - «Онови застосунок: {name}»;
  - «Під час гри ролі зберігаються на телефоні хоста й ще на одному».
- **`card`:** «Моя роль», «Мої нотатки», «Ціль обираєш ти», «Ціль обирає {name}», «Ролі роздали заново — подивись свою роль».
- **`night`:**
  - «Торкнись, щоб відкрити»;
  - «Тримайте екран до себе, поки не з’явиться „Вибір зафіксовано“»;
  - «Кого порівнюєш?», «З ким?», «А з ким?»;
  - «А кому довіряєш?»;
  - «Цього гравця обрати не можна»;
  - «Твій вибір: {names} · змінити»;
  - «Вибір зафіксовано»;
  - «Ціль: {name}», «Ціль ще не обрано»;
  - «Ти поза грою — мовчи до кінця гри»;
  - «Пауза».
- **`result`:**
  - «Результат ночі»;
  - «Закоханих обрано»;
  - «Твоя пара: {name}»;
  - «Перевірка комісара: {name} — мафія» / «— не мафія»;
  - «Ціль не обрано — ніхто не загине».
- **`morning`:** «Кого забираєш із собою?», «{name} обирає, кого забрати з собою».
- **`lastWord`:** «Твоє останнє слово».
- **`day`:** «Висунути», «Зняти».
- **`vote`:**
  - «Нікого»;
  - «Алібі — сьогодні не можна вигнати»;
  - «Проголосували {n}/{total}»;
  - «без голосу (офлайн)»;
  - «{n} не проголосували (офлайн) — їх не враховуємо. Закрити?» (`tn`).
- **`spectator`:** «Ти глядач — зайдеш у наступній грі».
- **`admin`:** the §9 controls, plus «{name} хоче приєднатися», «Пустити», «Ні», and the «Вивести з гри» confirm (§7).
- **`lock`:** «Чекаємо, поки повернеться: {names}», «Попросіть їх відкрити застосунок», «Завершити гру без розкриття ролей».
- **`rules.online`:** the paragraph from §2.8.

**Text checks.**

- **Every `{name}` stands in the nominative, never declined.** Lists come after a colon; verbs are in the present tense. «вибуває» and «обирає» are gender-neutral.
- **«не голосував» is masculine:** confirm it with the copy critic, or use «без голосу (офлайн)».
- **Typography:** ’ U+2019, «» outside and „“ inside, em dash —.
- **No truncation at 320 px.**

## 14. Tests

### 14.1 Unit and simulator (Vitest)

**`tests/unit/net-vault.test.ts`:**

- round trips of box, slices and intents;
- a non-holder cannot open;
- a wrong `vrev`, `srev`, `gk` or seat in the AAD fails;
- a rewrapped key is accepted only if it matches `gpk`;
- `wrapKey` purposes differ;
- **identical ciphertext lengths** for every role, night and result;
- overflow fails closed;
- the **worst-case size test** (§2.6): 16 players, 24-character Cyrillic names, a 15-entry admin chain, maximum notes → snapshot and slices ≤ 19 KB each;
- the persist handler stores no plaintext secret;
- restore reopens the box before the node starts;
- a corrupt session is dropped.

**`tests/unit/mafia-online-logic.test.ts`:**

- `apply` for every intent and phase;
- `gid` and counter mismatches are no-ops;
- slot index wins over arrival order;
- **dawn equality** with the offline engine under the shooter rule, using the `mafia.test.ts` tables;
- ballots → `setCount` → `advanceVote`, with ties, «Нікого» = −1, alibi, round 3 and offline voters outside the base;
- the Kamikaze in open and closed games (no `kamikaze_trigger` when closed);
- `'left'`, `reseat`, kick → remove;
- Cupid asked only on his night;
- `q` computed from public data only.

**View properties over 1,000 random games:**

- `viewFor`/`sliceFor` never contain another seat's role beyond the policy;
- the stripped public part contains no living player's role;
- every living seat has the same `q` and list length;
- dead slices have no questions, suggestions or results.

**`tests/unit/mafia-online-sim.test.ts`** on `Sim` (`src/core/net/sim.ts`), with a synchronous `SimVault` wire hook. It strips the secret for non-holders and restores it only on holder devices, and it models `vkey`/`vack`, holder ranking and the lock. Properties over 2,000 seeds with loss, latency and partitions:

1. Equal `acks` deltas per night for online living players without loss.
2. A host loss mid-night: the standby takes over and the dawn equals the fault-free run, including slots that went to the old host.
3. Host and standby lost: locked, every game intent acked as a no-op, no state change. A holder returns, claims the host, and the game resumes with the clients' states resent.
4. A hijack: the hijacker never receives `gsk`.
5. Exactly-once for slots and ballots across a takeover.
6. A host change between the deal and `durable`: no phone ever showed two different roles, except in the documented double fault.
7. Holders always outrank non-holders. The acting admin equals the computation with unmodified `succ`.
8. **Write budget** ≤ 80/min per relay at night, with and without a host loss, and during the vote.

### 14.2 Web e2e (`tests/e2e/mafia-online.spec.ts`, local relay `tests/e2e/relay.ts`)

- **A full game:** 6 contexts. The test reads each page's own card from its DOM and scripts picks and ballots to a win, then «Ще раз».
- **Equal screens:** at night, a normalised DOM skeleton (tags, classes, counts, `aria-live` text after a refused tap) is identical on every living page. There is no progress text.
- **Storage secrecy:** non-holder pages' `localStorage` and test-exposed state contain no other player's role. **Holder pages' storage contains no plaintext secret** either, only `gsk` and ciphertext.
- **Interruptions:** a reload mid-night keeps the form state; slots still land.
- **Host loss:** `relay.mute(host)` for 120 s mid-night → takeover, dawn, the grace honoured. Mute host and standby → locked → unmute → a holder claims the host → resume.
- **People:** late-join approval → spectator → seated at «Ще раз»; «Вивести з гри»; a kick with rekey; «Віддати місце»; the vote with one context offline at close.
- **Voice:** «Лише на телефоні адміна» calls `HTMLMediaElement.play` only on the admin page; no line repeats after a reload; excluded ids never play.
- **Visual checks:** `scripts/layout-sweep.mjs` and `scripts/fit-check.mjs` for the lobby (lineup), deal, night form (16 names, `q = 2`), result panel, morning, day grid, vote (16), tie and end, from 320 × 568 to tablets, both orientations.

### 14.3 Android

`node scripts/android-e2e.mjs mafia-online`, following `online()`:

- the app creates a room on the public relays and writes `online-code.txt`;
- `p2…p5.localhost` join;
- the app deals;
- `FLAG_SECURE` is on only while the card, a form or the result panel can show;
- the app is backgrounded for 30 s mid-night and returns with its picks kept;
- the narrator plays;
- no crash.

**Manual:**

- **the voice-default test:** a Telegram or Discord call running on the same phone, then both settings;
- 6 phones in one room;
- TalkBack through a night with `q = 2`;
- the `07` §11.4 checklist with a night in progress.

Release notes say what was not tested (iPhone hardware).

## 15. Staging

| Stage | Scope | Acceptance |
|---|---|---|
| **M0. Prep** | Shared online screens to core (Spy unchanged); engine `'left'` and `vote.voters`; `GameCtx.online`/`random`; late-join approval; loud encode failure | Spy unit, e2e, layout sweep and Android online unchanged; offline Mafia tests pass |
| **M1. Game logic and day** | `MafiaRoom`, rules, views and slices on a **plain slice adapter** (slices computed locally from a plaintext secret: friendly trust, internal builds only); lobby with lineup, deal, card, day, nominations, vote, tie, elimination, end | Logic tests; e2e lobby → vote |
| **M2. Night** | Form, slots, results, the shooter line, morning, Kamikaze, last words, auto-advance, pause | Dawn equality, equal-screen DOM, full-game e2e |
| **M3. Vault** | §2.4 complete, `SimVault`, holder ranking, lock, rotation, persistence | `net-vault`, simulator properties 1–8, storage-secrecy e2e. **Release gate for online Mafia** |
| **M4. Voice and admin extras** | Allow-list, placement, the device test, local mute, «Віддати місце», «Вивести з гри» | Voice e2e, the manual tests, release notes |
| **M5. Later** | A non-playing online host (option E) | — |

## 16. Vault or friendly trust: an honest comparison

After the review the vault touches:

- election ranking;
- persistence;
- three new messages;
- padding;
- a game version gate.

That is a real cost on the most delicate path of `core/net`.

| | Vault (B) | Friendly trust (A) + native apps |
|---|---|---|
| Who can read the roles | The host and the standby, with root/jailbreak (apps) or F12 (web) | Every member: with root/jailbreak in the apps, with F12 on the web |
| Work | M3, about 600 lines + tests | None beyond M1 |
| Failure modes | Lock (rare; a hijack DoS), size and pad overflow, more takeover cases | Those of Spy only |
| Web build | Safe for non-holders | Must not offer online Mafia, or must warn |

**Recommendation.**

- **Build M1–M2 on the plain slice adapter.** The screens read only views and slices, so the vault drops in without screen changes.
- **Make M3 the release gate.** Online Mafia ships with the vault, which the lead accepted.
- **The fallback, if M3 fails its simulator properties or stalls:** ship friendly trust **in the native apps only**, disable online Mafia in the web build, and say in the rules that a modified app could read roles. That is a small, honest step back. It is still clearly better than shipping a vault that loses games.

## 17. Open questions

The lead decided the earlier ones (holders acceptable, a 60 s night, voice after the device test, a non-playing host later). Left for the owner:

1. **Nominations.** You cannot nominate yourself, and the nominator is not shown. Do you agree?

## 18. Changes after review (v1 → v2)

**Logic and security**

- **Hijack:** wraps go only to existing holders; the deal comes from the host; leaving the lock needs a holder's claim or a holders-only «Зробити хостом»; the denial of service is documented (§2.3, §2.4.4, §2.4.6).
- **Revisions:** `vrev`/`srev` replace the room `rev` in the AAD; non-holder hosts carry the vault verbatim; holders reject an older box and never drop a good secret (§2.4.2).
- **Size:** about 13.5 KB snapshot and about 9.5 KB `slices`, keyed by seat; `apps` removed; names and seats as arrays; a loud encode failure and a worst-case test (§2.6).
- **Locked state:** game intents are acked as no-ops, not deferred; clients are state-based; the admin's exits always pass (§2.4.6).
- **Takeover ranking:** holders strictly first in `playerTick`, `better()`, claims and `fallbackSucc`; `View.succ` and the acting admin are unchanged (§2.4.5).
- **Night deadline:** slots are judged by index; a 15 s grace after a host change or a resume (§5.3, §5.4).
- **The deal** happens on the host; cards open when the deal is durable; no plaintext deal elsewhere; the old §9 sentence is fixed (§2.4.7).
- **The standby** is random among living, online seated members, confirmed by `vack`, re-wrapped until confirmed, at most 3 per game (§2.4.4).
- **The Kamikaze** is a public step as offline, with the reasoning; no `kamikaze_trigger` in a closed game (§5.7).
- **Counters:** every game intent carries `gid` and a phase counter (§11.3).
- **Write budget:** resends and host loss counted; 6 s first resend for private kinds; 1 s coalescing; no private sends in watch mode; a simulator property (§12).
- **Padding:** compact encodings, fail closed, worst-case tests (§2.5).
- **Protocol:** stays `p = 1` with an optional field; a game-level version gate (§2.4.10).
- **Persistence:** the secret is stripped in `onPersist`, the matching box stored, an async reopen before the node, a corrupt session dropped (§2.4.3).
- **Cupid and `q`:** Cupid is asked only on his night; `q` comes from public data per night (§3, §5.1).
- **«Нікого»** is −1 (§3).
- **Results** are frozen with the dawn and shown in the morning panel (§5.5).
- **The core change list** is complete: `online`, `random`, `locked`, `vault.durable`, the late-join flow, the `wrapKey` purpose (§11.4).
- **A kick** implies removal from the game; kicking a holder rotates the key (§2.4.9, §7).
- **The acting admin** is computed from the unmodified succession (§2.4.5).
- **Dead slices** are reduced, and the standby prefers living players (§6, §2.4.4).
- **Votes:** the `acks` leak during votes is documented; narrator lines are deduped (§2.5, §8).

**Game and UX**

- **The shooter rule** replaces unanimity, with the card lines (§3).
- **Sitting together:**
  - the form opens on a tap;
  - the family's line is small and low-contrast;
  - «Готово» is cut in favour of an auto-collapse;
  - mafia have a self-refusal, with the shared refusal copy;
  - the intro line asks people to keep the screen to themselves;
  - a shared room is stated as weaker (§5.2, §2.5).
- **The sergeant and the lovers** get their information through the result pipeline (§5.5).
- **Voice:** an allow-list, the exclusions, the `morning_dead_*` exception, deduplication, the lobby line (§8).
- **Auto-advance,** with the admin as override (§4).
- **Offline voters:** one rule, outside the base and marked (§4, engine `vote.voters`).
- **The alibi row** is disabled with its text (§4).
- **Fit:** a compact grid with a sheet, and nominees on one chip line (§4, §10).
- **Rule 3:** no public re-check counter online, with the reason (§7).
- **Names:** never declined; the locked-screen copy is fixed (§2.4.6, §13).
- **Wording:** offline terms and keys reused (§13).
- **The lobby** shows the lineup; the band has «Ролі в грі» and «Правила» (§4, §10).
- **Copy:**
  - «Кого порівнюєш?» / «З ким?», «Кого закохуєш?» / «А з ким?», «Закоханих обрано»;
  - «Далі» for the speaker, who can also end their own defence;
  - «Вивести з гри» with a confirm;
  - no nominator shown; no self-nomination; the alibi player can be nominated.
- **The rest:**
  - pause freezes forms and slots;
  - the dead see «Ти поза грою — мовчи до кінця гри»;
  - polite `aria` countdowns;
  - 45 s is not allowed with `q = 2` and more than 12 players;
  - your own pick comes first in reading order;
  - the holders line is in the rules and the lobby, not in the in-game connection sheet.

**Disagreements, with reasons**

- **A7, "cards when `view.stable` ≥ the deal's rev":** not used as written. `view.stable` counts offline members (`07` §6.1), so one absent phone would block the deal forever. Instead: a durable `vack` from the standby plus every **online** member's `rev`. The remaining double-fault re-deal is documented (§2.4.7).
- **A15, "`q = 2` on any night where `cupidPending(g)`":** `cupidPending` depends on secret state (did Cupid link?), so it would leak through `q`. Cupid is instead asked only on his public night, as offline host mode's `script()` does, which gives the same `q` from public data.
- **B13, «Сім’я не дійшла згоди»:** under the shooter rule (B1) the family no longer has to agree, so the line is replaced by «Ціль: {name}» / «Ціль ще не обрано», and «Ціль не обрано — ніхто не загине» after the lock.
- **A22, ballots:** the `acks` leak (who voted or changed, not for whom) is documented rather than fixed with a sealed intent at close. A single close-time intent from every phone would need a synchronous send window during the day, and every ballot becomes public at close anyway.
