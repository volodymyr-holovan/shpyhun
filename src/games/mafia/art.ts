/**
 * The role portraits (drawn in VectorCraft; requirements in docs/research/mafia-art.md).
 * Every role has `<id>.webp` (900 × 1350) and `<id>-sm.webp` (240 × 360): checked by tests/unit/mafia.test.ts.
 */
import type { RoleId } from './logic/roles';

const files = import.meta.glob<string>('./assets/cards/*.webp', { eager: true, query: '?url', import: 'default' });

export const artUrl = (id: RoleId, small = false): string => files[`./assets/cards/${id}${small ? '-sm' : ''}.webp`] ?? '';
