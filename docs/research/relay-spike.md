# Stage-0 relay spike: can public Nostr relays carry online play?

Status: run on 5–6 December 2026 from one home connection (one public IP), Node 22. This is the go/no-go gate of `docs/concepts/07-online.md` §14.

## What was measured

- **`scripts/relay-probe.mjs`**: the probe of the concept's §2.4, run against every relay in parallel. For each relay it checks:
  - **NIP-11 `limitation`**: rejects auth, payment, restricted writes or proof-of-work, and limits below our largest event.
  - **Forwarding**: our ephemeral kind 25913 with an `x` tag, published on one socket and received on another (5 samples).
  - **The largest event**: 32 KB plaintext, which is 44,114 bytes of JSON after base64.
  - **Sustained rate**: 100 events/min over 3 sockets from this one IP for 10 minutes (one event in ten is 6 KB, the rest 600 B).
  - **An idle socket**: subscribed and silent for the whole run, which must still receive an event at the end.
- **`scripts/relay-spike.mjs`**: 16 simulated phones on this one IP, each with a socket to each of the 3 chosen relays, for 60 minutes, running the v2 schedule (§7.1):

  | Message | Schedule | Relays |
  |---|---|---|
  | Host heartbeat | every 15 s without a snapshot | one relay in rotation |
  | Snapshots | after changes (150 ms coalescing) and every 60 s; 4 KB, 8 KB during votes | all 3 |
  | Player heartbeats | every 25 s, to the host's inbox | one relay in rotation |
  | Intents | about 1 per player per 3 min, plus three vote bursts (15 votes within 20 s) | all 3 |
  | Watch mode | 10 minutes with the host silent; every player beats every 8 s on the room topic | one relay in rotation |

  An event counts as delivered when the receiver got it on any of its sockets. Latency is measured from send to receipt inside one process, so there is no clock skew.

Re-run with:

```
node scripts/relay-probe.mjs --sustain=600 --out=probe.json   # exits 1 if fewer than 5 relays pass
node scripts/relay-spike.mjs --relays=wss://relay.nostr.com,wss://nostr.sathoarder.com,wss://soloco.nl --minutes=60 --out=spike.json
```

## Probe results

**Quick pass** (30 s sustained, 28 candidates): 16 passed. The rest failed for these reasons:

| Relay | Why it failed |
|---|---|
| relay.damus.io | `rate-limited: you are noting too much` within seconds, then `banned: too many rate-limit violations`. This is noteguard's per-IP limit, as the review predicted. |
| nostr.azzamo.net | "Rate limit exceeded for free users" (paid tier). |
| relay.primal.net | `invalid: ephemeral event larger than 32768 bytes`. Everything else passed. |
| nostr.bitcoiner.social | Web-of-trust policy: unknown pubkeys rejected. |
| nostr.einundzwanzig.space | NIP-05 verification required. |
| relay.wavlake.com | `restricted_writes`. |
| nostr.mom, offchain.pub | Could not open 5 sockets from one IP. |
| relay.nostr.band, nostr-pub.wellorder.net, nostr.oxtr.dev, relay.nostr.bg | Down (timeout, HTTP 502/503). |

**Full 10-minute probe.** The first 12 rows ran on both 5 and 6 December with identical verdicts (6 December numbers shown). The last 4 rows ran only on 5 December.

| Relay | Software | Delivered | p50 | p95 | Verdict |
|---|---|---:|---:|---:|---|
| relay.nostr.com | strfry | 1000/1000 | 127 ms | 142 ms | **pass** |
| nostr.sathoarder.com | strfry 0.9.6 | 1000/1000 | 127 ms | 143 ms | **pass** |
| soloco.nl | strfry 1.1.3 | 1000/1000 | 143 ms | 157 ms | **pass** |
| relay.ditto.pub | ditto-relay 2.5.2 | 1001/1001 | 181 ms | 201 ms | **pass** |
| bucket.coracle.social | bucket | 1000/1000 | 174 ms | 207 ms | **pass** |
| relay.fundstr.me | strfry 1.0.4 | 1000/1000 | 204 ms | 215 ms | **pass** |
| nostr.liberty.fans | strfry 1.1.3 | 1000/1000 | 270 ms | 403 ms | **pass** |
| relay.angor.io | strfry 1.1.3 | 1000/1000 | 139 ms | 526 ms | **pass** |
| nostr.data.haus | strfry 1.1.3 | 1000/1000 | 136 ms | 1367 ms | **pass** |
| relay.snort.social | memlay 0.2.0 | 1000/1000 | 40 ms | 55 ms | fail: closes idle sockets (NIP-11 `idle_timeout: 10`) |
| relay.minibolt.info | nostr-rs-relay 0.10.0 | 1000/1000 | 76 ms | 94 ms | fail: idle socket closed |
| relay.mostro.network | mostro 0.4.9 | 1000/1000 | 152 ms | 175 ms | fail: idle socket closed |
| nos.lol | strfry | 29.4 % | 33 ms | 83 ms | fail: rate-limited ×707 (passed the 30 s quick probe) |
| relay.nostr.net | — | 5.4 % | 118 ms | 180 ms | fail: rate-limited ×948 |
| relay.nostrhub.fr | — | 14.4 % | 134 ms | 259 ms | fail: rate-limited ×858 |
| yabu.me | — | 99.5 % | 403 ms | 1792 ms | fail: rate-limited ×5 |

All 12 relays in the second run accepted and forwarded the 44 KB event. None of the passing relays returned `OK false`, a `NOTICE` or a `CLOSED`.

## Spike results (60 minutes, 16 clients, one IP)

Relays: `relay.nostr.com`, `nostr.sathoarder.com`, `soloco.nl`, the three best by p95 in the probe.

| Measure | Result | Gate |
|---|---|---|
| Deliveries (event × receiver) | **24,511 / 24,511 (100 %)** | |
| Within 2 s | **99.76 %** | ≥ 99.5 % ✔ |
| Latency p50 / p95 / p99 | **126 / 157 / 343 ms** | |
| Rate-limit replies, `OK false`, `NOTICE`, `CLOSED` | **0** on every relay | none ✔ |
| Socket disconnects (48 sockets × 60 min) | **0** | |
| Writes per relay from this IP | **25.4 events/min** average | ≤ 80/min (§7.1) ✔ |

Every message type reached every expected receiver:

| Type | Events sent | Deliveries |
|---|---:|---:|
| snapshots | 287 | 4,305 |
| host heartbeats | 96 | 1,440 |
| player heartbeats (inbox) | 1,630 | 1,630 |
| watch-mode heartbeats (10 min) | 1,123 | 16,845 |
| intents | 246 | 246 |
| votes (3 bursts) | 45 | 45 |

The running average peaked at 27.6 events/min per relay during the watch-mode window. The busiest minute is therefore below 40/min, half of the budget.

## Verdict: **GO**

Public Nostr relays carry the v2 schedule for a 16-phone party on one IP with zero loss, sub-200 ms p95 and no rate limiting. **9 relays pass the full probe** (the gate asks for 5).

### Relays to use

Curated list for `src/core/net/relays.ts`, best first:

1. `wss://relay.nostr.com`
2. `wss://nostr.sathoarder.com`
3. `wss://soloco.nl`
4. `wss://relay.ditto.pub`
5. `wss://bucket.coracle.social`
6. `wss://relay.fundstr.me`
7. `wss://relay.angor.io`
8. `wss://nostr.liberty.fans`
9. `wss://nostr.data.haus` (p95 1.4 s; last resort)

**29 December 2026:** `relay.nostr.com` and `nostr.liberty.fans` no longer answer (connections time out), so the app's list has the other seven; all seven pass the quick probe.

Rooms pick their 3 by rendezvous hashing over this list (§2.4). Never list relay.damus.io, nos.lol, relay.nostr.net, relay.nostrhub.fr or yabu.me: their per-IP write limits fail the sustained probe, and damus bans the IP.

### Conditions and caveats

- **One vantage point.** The run was from one fixed home line. Ukrainian mobile networks behind carrier NAT were not tested. Before release, run the probe (or a 16-client spike for 10 minutes) from a Ukrainian mobile connection.
- **Phones were not tested.** The spike used Node clients, not phones. Background behaviour on Android and iOS (§7.5) was **not measured** in this stage. It belongs to the stage-1 device tests.
- **Mostly one software stack.** 7 of the 9 passing relays run strfry. A strfry-wide policy change (for example a smaller ephemeral size cap) would hit most of the list at once.
- **Cap the event size at 32 KB.** relay.primal.net (strfry) rejects ephemeral events over 32,768 bytes. Every passing relay accepted 44 KB today, but the protocol should cap the **whole event at ≤ 30 KB**, that is ≤ 21 KB of plaintext. Snapshots are ≤ 8 KB in practice, so this costs nothing. (Concept §6.1 says 32 KB plaintext; lower it.)
- **Some relays close idle sockets** (relay.snort.social `idle_timeout: 10`, minibolt, mostro). The client must reconnect silently and resubscribe, as `relay-lib.mjs` does. Those relays are left out of the list.
- **Operators can change policy at any time.** The weekly probe in CI (exit code 1 when fewer than 5 relays pass) is the early warning. The owner-run relay (§2.5) remains the fallback.
