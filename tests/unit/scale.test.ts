import { describe, expect, it } from 'vitest';
import { scaleFor } from '../../src/core/ui/scale';

describe('tablet scale', () => {
  it('keeps phones, landscape phones and split-screen halves at 1:1', () => {
    expect(scaleFor(360, 640)).toBe(1);
    expect(scaleFor(412, 915)).toBe(1);
    expect(scaleFor(915, 412)).toBe(1);
    expect(scaleFor(599, 1280)).toBe(1);
  });
  it('scales tablets by their shorter side, the same in both orientations', () => {
    expect(scaleFor(600, 960)).toBe(1.15);
    expect(scaleFor(800, 1280)).toBe(1.25);
    expect(scaleFor(1280, 800)).toBe(1.25);
    expect(scaleFor(1024, 1366)).toBe(1.35);
  });
  it('never scales on nonsense input', () => {
    expect(scaleFor(0, 0)).toBe(1);
    expect(scaleFor(Number.NaN, 800)).toBe(1);
  });
});
