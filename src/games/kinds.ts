/**
 * What a game is (docs/concepts/17-many-games.md §4): one kind, the shelf it stands on, and any number of
 * tags. Ids only; their names are in core.menu, the words they are searched by in core/i18n/<lang>/find.ts.
 */
export const KINDS = ['roles', 'talk', 'words', 'draw', 'quiz', 'moves', 'cards'] as const;
export type Kind = (typeof KINDS)[number];

/** `hidden`: somebody has a secret. `host`: somebody leads and does not play. */
export const TAGS = ['teams', 'hidden', 'host', 'quiet', 'loud', 'short', 'long', 'kids', 'adult'] as const;
export type Tag = (typeof TAGS)[number];
