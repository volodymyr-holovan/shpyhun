import { beforeEach, describe, expect, it, vi } from 'vitest';

/** The menu's field grows for a moment before its game opens (src/core/ui/flood.ts). */
describe('the field that grows into a game', () => {
  beforeEach(() => {
    vi.resetModules();
    (globalThis as { window?: unknown }).window = { matchMedia: () => ({ matches: true }), addEventListener() {} };
  });
  const load = async () => {
    const nav = await import('../../src/core/ui/nav');
    const { flood } = await import('../../src/core/ui/flood');
    return { nav, flood };
  };
  it('opens the game once, however often it is tapped', async () => {
    const { flood } = await load();
    const go = vi.fn();
    await Promise.all([flood({} as HTMLElement, async () => {}, go), flood({} as HTMLElement, async () => {}, go)]);
    expect(go).toHaveBeenCalledTimes(1);
  });
  it('leaves whoever has gone somewhere else meanwhile where they are', async () => {
    const { nav, flood } = await load();
    const go = vi.fn();
    let fetched = () => {};
    const growing = flood({} as HTMLElement, () => new Promise((r) => (fetched = r)), go);
    nav.stack.value = [{ name: 'menu' }, { name: 'settings' }];
    fetched();
    await growing;
    expect(go).not.toHaveBeenCalled();
    // The next tap works again.
    await flood({} as HTMLElement, async () => {}, go);
    expect(go).toHaveBeenCalledTimes(1);
  });
});
