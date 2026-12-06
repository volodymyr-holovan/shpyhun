#!/usr/bin/env node
/**
 * Relay probe (docs/concepts/07-online.md §2.4). For every relay, in parallel:
 *   1. NIP-11 `limitation`: reject auth/payment/restricted writes/PoW, and limits below our largest event;
 *   2. forwarding: our ephemeral kind published on one socket is received on another (5 samples → latency);
 *   3. max event size: a 32 KB plaintext (≈ 43 KB base64 + JSON) is accepted and forwarded;
 *   4. sustained rate: ~100 events/min over 3 sockets from this one IP for --sustain seconds;
 *   5. idle hold: a socket subscribed and silent for the whole run still receives an event at the end.
 * Exits 1 when fewer than --need relays pass (CI fails and reports; the list is edited by a human).
 *
 *   node scripts/relay-probe.mjs [--sustain=600] [--rate=100] [--need=5] [--out=file.json] [--relays=wss://a,wss://b]
 */
import { writeFileSync } from 'node:fs';
import { CANDIDATES, KIND, RelayConn, keypair, makeEvent, nip11, randB64, randHex, sleep, percentile, isRateLimit } from './relay-lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, '').split('=');
  return [k, v ?? 'true'];
}));
const SUSTAIN_S = Number(args.sustain ?? 600);
const RATE = Number(args.rate ?? 100);
const NEED = Number(args.need ?? 5);
const relays = args.relays ? args.relays.split(',') : CANDIDATES;
/** Largest event the game sends: 32 KB plaintext, AES-GCM, base64. */
const MAX_PLAIN = 32 * 1024;
const MAX_EVENT_JSON = 44_000;

function nip11Verdict(info) {
  const l = info.limitation;
  const problems = [];
  if (!l) return problems;
  if (l.auth_required) problems.push('auth_required');
  if (l.payment_required) problems.push('payment_required');
  if (l.restricted_writes) problems.push('restricted_writes');
  if ((l.min_pow_difficulty ?? 0) > 0) problems.push(`pow ${l.min_pow_difficulty}`);
  if (l.max_message_length && l.max_message_length < MAX_EVENT_JSON) problems.push(`max_message_length ${l.max_message_length}`);
  if (l.max_content_length && l.max_content_length < MAX_EVENT_JSON - 600) problems.push(`max_content_length ${l.max_content_length}`);
  return problems;
}

async function probe(url) {
  const r = { url, nip11: null, nip11Problems: [], connectMs: null, forward: { sent: 0, got: 0, ms: [] }, maxSize: null, sustained: null, idle: null, notices: [], okFalse: [], pass: false, reasons: [] };
  r.nip11 = await nip11(url);
  r.nip11Problems = nip11Verdict(r.nip11);

  const topic = randHex(16);
  const idleTopic = randHex(16);
  const arrivals = new Map(); // event id → receive time
  const sub = new RelayConn(url, { onEvent: (ev) => { if (!arrivals.has(ev.id)) arrivals.set(ev.id, performance.now()); } });
  let idleGot = false;
  const idle = new RelayConn(url, { onEvent: () => { idleGot = true; } });
  const pubs = [new RelayConn(url), new RelayConn(url), new RelayConn(url)];
  const all = [sub, idle, ...pubs];

  const c = await sub.connect();
  r.connectMs = c.ms;
  if (!c.ok) {
    r.reasons.push(`connect: ${c.err}`);
    return r;
  }
  const others = await Promise.all([idle.connect(), ...pubs.map((p) => p.connect())]);
  if (others.some((o) => !o.ok)) r.reasons.push('could not open 5 sockets');
  sub.subscribe('s', { kinds: [KIND], '#x': [topic] });
  idle.subscribe('i', { kinds: [KIND], '#x': [idleTopic] });
  await sleep(1000);
  const kp = keypair();

  const waitFor = async (id, ms) => {
    const end = performance.now() + ms;
    while (performance.now() < end) {
      if (arrivals.has(id)) return true;
      await sleep(25);
    }
    return false;
  };

  // 2. Forwarding and latency.
  for (let i = 0; i < 5; i++) {
    const ev = await makeEvent(kp, topic, randB64(300));
    const t0 = performance.now();
    r.forward.sent++;
    const ok = await pubs[0].publish(ev);
    if (!ok.ok) r.okFalse.push(ok.msg);
    if (await waitFor(ev.id, 5000)) {
      r.forward.got++;
      r.forward.ms.push(arrivals.get(ev.id) - t0);
    }
  }

  // 3. Max size.
  {
    const ev = await makeEvent(kp, topic, randB64(MAX_PLAIN + 28));
    const ok = await pubs[1].publish(ev);
    const got = await waitFor(ev.id, 8000);
    r.maxSize = { bytes: JSON.stringify(ev).length, ok: ok.ok, msg: ok.msg, got };
  }

  // 4. Sustained rate from this IP over 3 sockets.
  const sent = [];
  const okFalseSustain = [];
  const interval = 60_000 / RATE;
  const t0 = performance.now();
  let n = 0;
  while (performance.now() - t0 < SUSTAIN_S * 1000) {
    const size = n % 10 === 9 ? 6000 : 600;
    const ev = await makeEvent(kp, topic, randB64(size));
    const p = pubs[n % 3];
    const at = performance.now();
    sent.push({ id: ev.id, at });
    void p.publish(ev).then((o) => { if (!o.ok) okFalseSustain.push(o.msg); });
    n++;
    const next = t0 + n * interval;
    await sleep(Math.max(0, next - performance.now()));
  }
  await sleep(8000);
  const lat = sent.filter((s) => arrivals.has(s.id)).map((s) => arrivals.get(s.id) - s.at);
  r.sustained = {
    seconds: SUSTAIN_S,
    sent: sent.length,
    got: lat.length,
    rate: sent.length ? lat.length / sent.length : 0,
    p50: percentile(lat, 50),
    p95: percentile(lat, 95),
    okFalse: okFalseSustain.length,
    okFalseSample: [...new Set(okFalseSustain)].slice(0, 3),
  };

  // 5. Idle hold.
  {
    const ev = await makeEvent(kp, idleTopic, randB64(200));
    await pubs[2].publish(ev);
    const end = performance.now() + 5000;
    while (!idleGot && performance.now() < end) await sleep(50);
    r.idle = { open: idle.open, got: idleGot };
  }

  for (const s of all) {
    r.notices.push(...s.notices);
    r.okFalse.push(...s.okFalse);
  }
  r.disconnects = all.reduce((a, s) => a + s.disconnects, 0);
  r.closed = all.flatMap((s) => s.closedSubs);
  for (const s of all) s.close();

  // Verdict.
  if (r.nip11Problems.length) r.reasons.push(`nip11: ${r.nip11Problems.join(', ')}`);
  if (r.forward.got < 4) r.reasons.push(`forwarded ${r.forward.got}/5`);
  if (!r.maxSize.got) r.reasons.push(`max size not forwarded (${r.maxSize.msg || 'no OK'})`);
  if (r.sustained.rate < 0.99) r.reasons.push(`sustained delivery ${(r.sustained.rate * 100).toFixed(1)} %`);
  const rl = [...r.notices, ...r.okFalse, ...r.closed].filter(isRateLimit);
  if (rl.length) r.reasons.push(`rate-limited ×${rl.length}`);
  if (!r.idle.got) r.reasons.push('idle socket lost');
  r.pass = r.reasons.length === 0;
  r.forward.p50 = percentile(r.forward.ms, 50);
  delete r.forward.ms;
  return r;
}

const started = new Date().toISOString();
console.log(`probing ${relays.length} relays, sustain ${SUSTAIN_S}s at ${RATE}/min …`);
const results = await Promise.all(relays.map((u) => probe(u).catch((e) => ({ url: u, pass: false, reasons: [`crash: ${e?.message ?? e}`] }))));
results.sort((a, b) => Number(b.pass) - Number(a.pass) || (a.sustained?.p95 ?? 1e9) - (b.sustained?.p95 ?? 1e9));

for (const r of results) {
  const s = r.sustained;
  console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.url.padEnd(36)} ${s ? `deliv ${(s.rate * 100).toFixed(1)}% p50 ${s.p50}ms p95 ${s.p95}ms` : ''}  ${r.reasons.join('; ')}`);
}
const passed = results.filter((r) => r.pass);
console.log(`\n${passed.length} passed (need ${NEED})`);
if (args.out) writeFileSync(args.out, JSON.stringify({ started, sustainSeconds: SUSTAIN_S, ratePerMin: RATE, results }, null, 2));
process.exit(passed.length >= NEED ? 0 : 1);
