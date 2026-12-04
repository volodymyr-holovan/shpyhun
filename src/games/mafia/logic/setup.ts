/**
 * Who sits at the table: the mafia count, which extra roles fit, and the full role list for a
 * deal. Pure functions (research §2).
 */
import { OPTIONAL_ROLES, ROLES, type RoleId } from './roles';

export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 30;
/** Below this the game works but is better with more people (a hint, not a block). */
export const COMFORT_PLAYERS = 6;

/** Recommended mafia, the Don included (research §2.2). */
export function autoMafia(n: number): number {
  if (n <= 6) return 1;
  if (n <= 9) return 2;
  if (n <= 11) return 3;
  return Math.ceil(n / 4);
}

/** At most a third of the rest: more would reach parity after one wrong vote (critique M1). */
export function maxMafia(n: number): number {
  return Math.max(1, Math.floor((n - 1) / 3));
}

/** 0 = automatic; anything else is clamped to the legal range. */
export function mafiaFor(n: number, setting: number): number {
  const m = setting > 0 ? setting : autoMafia(n);
  return Math.min(maxMafia(n), Math.max(1, m));
}

export type Unavailable =
  /** Not enough players for this role. */
  | { why: 'players'; min: number }
  /** The Don needs at least two in the family. */
  | { why: 'family' }
  /** The Maniac needs a mafia seat to take while leaving one mafioso. */
  | { why: 'maniacSeat' }
  /** The sergeant needs a commissar. */
  | { why: 'needsCommissar' }
  /** At least half the town must stay plain civilians. */
  | { why: 'tooMany' };

export interface Lineup {
  /** Every card, unordered: what gets shuffled and dealt. */
  roles: RoleId[];
  /** Enabled extra roles that are in. */
  active: RoleId[];
  /** Enabled extra roles that cannot be in at this count, with the reason. */
  skipped: { role: RoleId; why: Unavailable }[];
  /** Seats of the family (the Don included; the Maniac not). */
  mafia: number;
}

/**
 * The full table for n players. Enabled roles are seated in the setup order; one that does
 * not fit is reported in `skipped`, never silently dropped.
 */
export function lineup(n: number, enabled: ReadonlySet<RoleId>, mafiaSetting: number): Lineup {
  const seatsMafia = mafiaFor(n, mafiaSetting);
  const skipped: Lineup['skipped'] = [];
  const active: RoleId[] = [];

  const wantsManiac = enabled.has('maniac');
  let maniac = false;
  if (wantsManiac) {
    if (n < ROLES.maniac.minPlayers) skipped.push({ role: 'maniac', why: { why: 'players', min: ROLES.maniac.minPlayers } });
    else if (seatsMafia < 2) skipped.push({ role: 'maniac', why: { why: 'maniacSeat' } });
    else maniac = true;
  }
  // The Maniac takes one of the mafia seats (research §2.2).
  const family = maniac ? seatsMafia - 1 : seatsMafia;
  const townSeats = n - seatsMafia;
  const maxSpecials = townSeats - Math.ceil(townSeats / 2); // at least half stay civilians
  let specials = 0;

  for (const r of OPTIONAL_ROLES) {
    if (!enabled.has(r)) continue;
    if (r === 'maniac') {
      if (maniac) active.push(r);
      continue;
    }
    const d = ROLES[r];
    if (n < d.minPlayers) {
      skipped.push({ role: r, why: { why: 'players', min: d.minPlayers } });
      continue;
    }
    if (r === 'don') {
      if (family < 2) skipped.push({ role: r, why: { why: 'family' } });
      else active.push(r);
      continue;
    }
    if (r === 'sergeant' && !active.includes('commissar')) {
      skipped.push({ role: r, why: { why: 'needsCommissar' } });
      continue;
    }
    if (specials >= maxSpecials) {
      skipped.push({ role: r, why: { why: 'tooMany' } });
      continue;
    }
    specials++;
    active.push(r);
  }

  const roles: RoleId[] = [];
  const don = active.includes('don');
  for (let i = 0; i < family - (don ? 1 : 0); i++) roles.push('mafia');
  if (don) roles.push('don');
  if (maniac) roles.push('maniac');
  for (const r of active) if (ROLES[r].slot === 'town') roles.push(r);
  while (roles.length < n) roles.push('civilian');
  return { roles, active, skipped, mafia: family };
}

/** Recommended day discussion in minutes by table size (research §1.4). */
export function autoDayMinutes(n: number): number {
  if (n <= 7) return 3;
  if (n <= 12) return 5;
  if (n <= 20) return 7;
  return 10;
}
