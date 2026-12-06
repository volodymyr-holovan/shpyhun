/** The production CSP lets the app reach exactly the relays online play uses (security review I1). */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { allRelays, cspConnectSrc, RELAYS } from '../../src/core/net/relays';

describe('CSP connect-src', () => {
  it('lists the app and every relay, and nothing else', () => {
    const parts = cspConnectSrc().split(' ');
    expect(parts[0]).toBe("'self'");
    for (const url of allRelays()) expect(parts).toContain(url);
    expect(parts.slice(1).sort()).toEqual([...allRelays()].sort());
    expect(parts.every((p) => p === "'self'" || p.startsWith('wss://'))).toBe(true);
  });

  it('adds build-time extra relays and ignores malformed ones', () => {
    const parts = cspConnectSrc('wss://relay.example.org, http://evil.example, wss://x y').split(' ');
    expect(parts).toContain('wss://relay.example.org');
    expect(parts.some((p) => p.includes('evil') || p === 'wss://x')).toBe(false);
    expect(parts.length).toBe(RELAYS.length + 2);
  });

  it('is what vite.config.ts puts into the policy', () => {
    const cfg = readFileSync(new URL('../../vite.config.ts', import.meta.url), 'utf8');
    expect(cfg).toMatch(/connect-src \$\{cspConnectSrc\(process\.env\.VITE_NET_EXTRA_RELAYS\)\}/);
    expect(cfg).not.toMatch(/"connect-src 'self'"/);
  });
});
