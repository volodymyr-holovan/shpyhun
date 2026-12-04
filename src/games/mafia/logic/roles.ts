/**
 * The roles of «Мафія» as data: team, which slot they take, when they become available and
 * whether they act at night. Mechanics: docs/research/mafia-rules.md §3.3; wake order: §4.2.
 */

export const ROLE_IDS = [
  'civilian',
  'mafia',
  'don',
  'doctor',
  'commissar',
  'courtesan',
  'maniac',
  'suicide',
  'cupid',
  'bodyguard',
  'kamikaze',
  'sergeant',
  'journalist',
] as const;
export type RoleId = (typeof ROLE_IDS)[number];

/** town plays for the city, mafia for the family, alone for itself (Maniac, Suicide). */
export type Team = 'town' | 'mafia' | 'alone';

export interface RoleDef {
  id: RoleId;
  team: Team;
  /** Which pool the role takes its seat from: a mafia seat or a town (civilian) seat. */
  slot: 'mafia' | 'town';
  /** Can be switched on in the setup (civilian and mafia are always in). */
  optional: boolean;
  /** On in a fresh setup. */
  defaultOn: boolean;
  /** Smallest table at which the role makes sense (research §3.2). */
  minPlayers: number;
  /** Acts at night after the first (wakes in the night script). */
  acts: boolean;
}

const def = (id: RoleId, team: Team, slot: 'mafia' | 'town', optional: boolean, defaultOn: boolean, minPlayers: number, acts: boolean): RoleDef => ({
  id,
  team,
  slot,
  optional,
  defaultOn,
  minPlayers,
  acts,
});

export const ROLES: Readonly<Record<RoleId, RoleDef>> = {
  civilian: def('civilian', 'town', 'town', false, true, 5, false),
  mafia: def('mafia', 'mafia', 'mafia', false, true, 5, true),
  doctor: def('doctor', 'town', 'town', true, true, 5, true),
  commissar: def('commissar', 'town', 'town', true, true, 5, true),
  don: def('don', 'mafia', 'mafia', true, false, 7, true),
  courtesan: def('courtesan', 'town', 'town', true, false, 8, true),
  maniac: def('maniac', 'alone', 'mafia', true, false, 9, true),
  suicide: def('suicide', 'alone', 'town', true, false, 8, false),
  cupid: def('cupid', 'town', 'town', true, false, 7, false),
  bodyguard: def('bodyguard', 'town', 'town', true, false, 10, true),
  kamikaze: def('kamikaze', 'town', 'town', true, false, 8, false),
  sergeant: def('sergeant', 'town', 'town', true, false, 12, true),
  journalist: def('journalist', 'town', 'town', true, false, 12, true),
};

/** The optional roles in the order the setup lists them (and the order specials are seated in). */
export const OPTIONAL_ROLES: readonly RoleId[] = ['doctor', 'commissar', 'don', 'courtesan', 'maniac', 'suicide', 'cupid', 'bodyguard', 'kamikaze', 'sergeant', 'journalist'];

/** Night roles in wake order from night 2 (research §4.2). The sergeant wakes with the commissar. */
export const WAKE_ORDER: readonly RoleId[] = ['courtesan', 'mafia', 'don', 'maniac', 'doctor', 'bodyguard', 'commissar', 'journalist'];

/** True for the family (the Don included): what the commissar's check reports as «мафія». */
export function isMafia(r: RoleId): boolean {
  return ROLES[r].team === 'mafia';
}

/** Roles that are a single card (everything but civilians and ordinary mafia). */
export function isUnique(r: RoleId): boolean {
  return r !== 'civilian' && r !== 'mafia';
}
