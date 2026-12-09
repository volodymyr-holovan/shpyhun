/** Shared fixtures for the «Бункер» unit tests. */
import baseJson from '../../src/games/bunker/content/uk/base.json';
import adultJson from '../../src/games/bunker/content/uk/adult.json';
import { sanitizeModule, type BunkerModule } from '../../src/games/bunker/logic/content';
import type { BodyFormat } from '../../src/games/bunker/logic/deal';

/** Deterministic uint32 source (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
}

export const body: BodyFormat = (sex, age, detail) => `${sex === 'm' ? 'Чоловік' : 'Жінка'} · ${age} · ${detail.charAt(0).toLocaleLowerCase('uk')}${detail.slice(1)}`;

export const BASE: BunkerModule = sanitizeModule(baseJson, { id: 'base' })!.module;
export const ADULT: BunkerModule = sanitizeModule(adultJson, { id: 'adult' })!.module;
