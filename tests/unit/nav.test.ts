import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Screens under a finger that taps faster than they change (src/core/ui/nav.ts). */
describe('the stack of screens', () => {
  beforeEach(() => {
    vi.resetModules();
    const g = globalThis as Record<string, unknown>;
    g.window = { addEventListener() {} };
    g.document = { readyState: 'complete' };
    g.history = { pushState() {}, back() {} };
  });
  it('a second tap on the same door does not open it twice', async () => {
    const { navigate, stack } = await import('../../src/core/ui/nav');
    navigate({ name: 'settings' });
    navigate({ name: 'settings' });
    expect(stack.value.map((r) => r.name)).toEqual(['menu', 'settings']);
  });
  it('the same screen about something else is another screen', async () => {
    const { navigate, stack } = await import('../../src/core/ui/nav');
    navigate({ name: 'spy/module', id: 'a' } as never);
    navigate({ name: 'spy/module', id: 'b' } as never);
    expect(stack.value).toHaveLength(3);
  });
});
