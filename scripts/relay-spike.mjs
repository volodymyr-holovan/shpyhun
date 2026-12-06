#!/usr/bin/env node
/**
 * Stage-0 relay spike (docs/concepts/07-online.md §14): 16 simulated phones on this one IP, each with
 * a socket to each of the 3 room relays, sending the real v2 message schedule (§7.1) for an hour:
 *   host  hb   every 15 s without a snap, one relay in rotation, room topic
 *   host  snap after each intent (coalesced 150 ms) and every 60 s, all relays, ~4 KB (8 KB in votes)
 *   player phb every 25 s, one relay in rotation, inbox topic (host only)
 *   player intent ~1 per 3 min, all relays, inbox topic; vote bursts (all players within 20 s)
 *   watch mode (host silent) for 10 minutes: players phb every 8 s on the room topic, one relay
 * Logs delivery (receiver got it on any socket), latency p50/p95, disconnects, OK false and
 * rate-limit notices per relay.
 *
 *   node scripts/relay-spike.mjs --relays=wss://a,wss://b,wss://c [--minutes=60] [--clients=16] [--out=file.json]
 */
import { writeFileSync } from 'node:fs';
import { KIND, RelayConn, keypair, makeEvent, randB64, randHex, sleep, percentile, isRateLimit } from './relay-lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, '').split('=');
  return [k, v ?? 'true'];
}));
const MINUTES = Number(args.minutes ?? 60);
const N = Number(args.clients ?? 16);
const RELAYS = (args.relays ?? '').split(',').filter(Boolean);
if (RELAYS.length === 0) {
  console.error('--relays=wss://a,wss://b,wss://c is required');
  process.exit(2);
}
const DURATION = MINUTES * 60_000;
/** Watch mode window (host silent), as fractions of the run: minutes 20–30 of 60. */
const WATCH = [DURATION / 3, DURATION / 2];
const VOTES = [DURATION / 6, (DURATION * 7) / 12, (DURATION * 5) / 6];

const roomTopic = randHex(16);
const inboxTopic = randHex(16);
const t0 = performance.now();
const now = () => performance.now() - t0;

/** id → record */
const records = new Map();
const relayStats = RELAYS.map((url) => ({ url, sent: 0, expected: 0, got: 0, okFalse: [], notices: [], closed: [], disconnects: 0 }));
const lat = [];

function onEvent(client, relayIdx, ev) {
  const r = records.get(ev.id);
  if (!r || !r.expected.has(client)) return;
  const via = r.via[relayIdx];
  if (via && !via.has(client)) {
    via.add(client);
    relayStats[relayIdx].got++;
  }
  if (r.got.has(client)) return;
  r.got.set(client, now() - r.at);
  lat.push(now() - r.at);
}

const clients = Array.from({ length: N }, (_, c) => {
  const kp = keypair();
  const conns = RELAYS.map((url, ri) => {
    const conn = new RelayConn(url, { onEvent: (ev) => onEvent(c, ri, ev) });
    conn.autoReconnect = true;
    return conn;
  });
  return { c, kp, conns, rot: c % RELAYS.length };
});

console.log(`connecting ${N} clients × ${RELAYS.length} relays …`);
await Promise.all(clients.flatMap((cl) => cl.conns.map((k) => k.connect(10_000))));
for (const cl of clients) {
  for (const k of cl.conns) {
    k.subscribe('room', { kinds: [KIND], '#x': [roomTopic] });
    if (cl.c === 0) k.subscribe('inbox', { kinds: [KIND], '#x': [inboxTopic] });
  }
}
await sleep(2000);
const runStart = now();

/** Send an event from client `cl` on `topic` to all relays or one in rotation. */
async function send(cl, type, topic, plainBytes, fanout, expected) {
  const ev = await makeEvent(cl.kp, topic, randB64(plainBytes + 28));
  const targets = fanout === 'all' ? RELAYS.map((_, i) => i) : [cl.rot++ % RELAYS.length];
  const rec = { type, at: now(), expected: new Set(expected), got: new Map(), via: {} };
  for (const i of targets) rec.via[i] = new Set();
  records.set(ev.id, rec);
  for (const i of targets) {
    // Only events that actually left on an open socket count as sent (a closed socket is a disconnect).
    if (!cl.conns[i].open) {
      relayStats[i].notSent = (relayStats[i].notSent ?? 0) + 1;
      rec.via[i]?.clear();
      delete rec.via[i];
      continue;
    }
    relayStats[i].sent++;
    relayStats[i].expected += expected.length;
    void cl.conns[i].publish(ev).then((o) => { if (!o.ok) relayStats[i].okFalse.push(o.msg); });
  }
  if (Object.keys(rec.via).length === 0) records.delete(ev.id);
}

const host = clients[0];
const players = clients.slice(1);
const allBut = (c) => clients.map((x) => x.c).filter((x) => x !== c);
const inWatch = () => { const t = now() - runStart; return t >= WATCH[0] && t < WATCH[1]; };
const inVote = () => VOTES.some((v) => { const t = now() - runStart; return t >= v && t < v + 60_000; });

let lastSnap = 0;
let snapTimer = null;
function scheduleSnap() {
  if (snapTimer || inWatch()) return;
  snapTimer = setTimeout(() => {
    snapTimer = null;
    lastSnap = now();
    void send(host, 'snap', roomTopic, inVote() ? 8192 : 4096, 'all', allBut(0));
  }, 150);
}

const timers = [];
const loops = [];
/** A repeating timer: one live handle per loop (no growing list of spent handles). */
const every = (ms, fn) => {
  const loop = { handle: null };
  const tick = () => {
    fn();
    loop.handle = setTimeout(tick, ms);
  };
  loop.handle = setTimeout(tick, Math.random() * ms);
  loops.push(loop);
};

// Host heartbeat and periodic snapshot.
every(1000, () => {
  if (inWatch()) return;
  const since = now() - lastSnap;
  if (since >= 60_000) scheduleSnap();
  else if (since >= 15_000 && (host.lastHb ?? 0) < now() - 15_000) {
    host.lastHb = now();
    void send(host, 'hb', roomTopic, 400, 'one', allBut(0));
  }
});

// Players: heartbeats, occasional intents.
for (const p of players) {
  p.lastPhb = 0;
  every(1000, () => {
    const watch = inWatch();
    const period = watch ? 8000 : 25_000;
    if (now() - p.lastPhb >= period) {
      p.lastPhb = now();
      if (watch) void send(p, 'phb-watch', roomTopic, 120, 'one', allBut(p.c));
      else void send(p, 'phb', inboxTopic, 120, 'one', [0]);
    }
    // ~1 intent per 3 min outside watch mode.
    if (!watch && Math.random() < 1 / 180) {
      p.lastPhb = now();
      void send(p, 'intent', inboxTopic, 200, 'all', [0]).then(scheduleSnap);
    }
  });
}

// Vote bursts: every player votes within 20 s.
for (const v of VOTES) {
  timers.push(setTimeout(() => {
    for (const p of players) {
      timers.push(setTimeout(() => {
        p.lastPhb = now();
        void send(p, 'vote', inboxTopic, 200, 'all', [0]).then(scheduleSnap);
      }, Math.random() * 20_000));
    }
  }, v));
}

function summary(final) {
  const cutoff = now() - 10_000;
  let expected = 0;
  let got = 0;
  const byType = {};
  for (const r of records.values()) {
    if (!final && r.at > cutoff) continue;
    const t = (byType[r.type] ??= { events: 0, expected: 0, got: 0 });
    t.events++;
    t.expected += r.expected.size;
    t.got += r.got.size;
    expected += r.expected.size;
    got += r.got.size;
  }
  for (const [i, s] of relayStats.entries()) {
    s.disconnects = clients.reduce((a, cl) => a + cl.conns[i].disconnects, 0);
    s.notices = clients.flatMap((cl) => cl.conns[i].notices);
    s.closed = clients.flatMap((cl) => cl.conns[i].closedSubs);
  }
  const minutes = (now() - runStart) / 60_000;
  return {
    minutes: Math.round(minutes * 10) / 10,
    clients: N,
    relays: RELAYS,
    delivery: expected ? got / expected : 1,
    expected,
    got,
    p50: percentile(lat, 50),
    p95: percentile(lat, 95),
    p99: percentile(lat, 99),
    within2s: lat.length ? lat.filter((x) => x <= 2000).length / expected : 1,
    byType,
    perRelay: relayStats.map((s) => ({
      url: s.url,
      eventsPerMinFromThisIp: Math.round((s.sent / Math.max(minutes, 0.1)) * 10) / 10,
      sent: s.sent,
      viaDelivery: s.expected ? Math.round((s.got / s.expected) * 10000) / 100 : null,
      okFalse: s.okFalse.length,
      okFalseSample: [...new Set(s.okFalse)].slice(0, 3),
      rateLimit: [...s.okFalse, ...s.notices, ...s.closed].filter(isRateLimit).length,
      noticeSample: [...new Set(s.notices)].slice(0, 3),
      disconnects: s.disconnects,
    })),
  };
}

const progress = setInterval(() => {
  const s = summary(false);
  console.log(`[${s.minutes} min] delivery ${(s.delivery * 100).toFixed(2)}% p50 ${s.p50} p95 ${s.p95} | ` +
    s.perRelay.map((r) => `${r.url.replace('wss://', '')}: ${r.eventsPerMinFromThisIp}/min disc ${r.disconnects} rl ${r.rateLimit} okF ${r.okFalse}`).join(' | '));
  if (args.out) writeFileSync(args.out, JSON.stringify(s, null, 2));
}, 60_000);

await sleep(DURATION);
for (const t of timers) clearTimeout(t);
for (const l of loops) clearTimeout(l.handle);
clearInterval(progress);
await sleep(10_000);
const s = summary(true);
console.log(JSON.stringify(s, null, 2));
if (args.out) writeFileSync(args.out, JSON.stringify(s, null, 2));
for (const cl of clients) for (const k of cl.conns) k.close();
process.exit(0);
