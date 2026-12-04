/**
 * The role card illustrations (drawn in VectorCraft; requirements in docs/research/mafia-art.md).
 * Every role has `<id>.webp` (900 × 1350) and `<id>-sm.webp` (240 × 360); `back` is the card back
 * and the game's poster. A missing file falls back to the back, so a new role never shows a hole.
 */
import type { RoleId } from './logic/roles';

const files = import.meta.glob<string>('./assets/cards/*.webp', { eager: true, query: '?url', import: 'default' });

function url(name: string): string | undefined {
  return files[`./assets/cards/${name}.webp`];
}

export type ArtId = RoleId | 'back';

export function artUrl(id: ArtId, small = false): string {
  return url(small ? `${id}-sm` : id) ?? url(id) ?? url(small ? 'back-sm' : 'back') ?? '';
}
