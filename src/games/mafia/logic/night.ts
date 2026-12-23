/**
 * The night as a timeline: for each step of `script(g)`, the narrator's lines, the length of the
 * window in which the woken role chooses, and who chooses. A blocked role, and in a closed game a
 * dead one, gets the same lines and window, so the night's length tells nothing (research §6.3).
 */
import type { VoiceId } from '../voice';
import { checker, isAlive, seatOf, shooter, type Ask, type MafiaGame, type Step } from './engine';
import type { RoleId } from './roles';

export interface StepPlan {
  step: Step;
  /** Said before the window: the role wakes and is asked. */
  before: VoiceId[];
  /** Said after the window: the role falls asleep. */
  after: VoiceId[];
  /** Base window in ms (the runner adds 0–3 s of jitter). */
  windowMs: number;
  /** What the woken role is asked, if anything. */
  ask: Ask | null;
  /** The seat that answers (−1: nobody alive holds the role; the window still runs). */
  actor: number;
}

const ACT: Partial<Record<RoleId, { ask: Ask; ms: number }>> = {
  mafia: { ask: { kind: 'kill', role: 'mafia' }, ms: 20_000 },
  don: { ask: { kind: 'check', role: 'don' }, ms: 12_000 },
  maniac: { ask: { kind: 'kill', role: 'maniac' }, ms: 12_000 },
  doctor: { ask: { kind: 'heal' }, ms: 12_000 },
  bodyguard: { ask: { kind: 'guard' }, ms: 12_000 },
  courtesan: { ask: { kind: 'visit' }, ms: 12_000 },
  commissar: { ask: { kind: 'check', role: 'commissar' }, ms: 12_000 },
  journalist: { ask: { kind: 'compare' }, ms: 14_000 },
};

function actorFor(g: MafiaGame, role: RoleId): number {
  if (role === 'mafia') return shooter(g);
  if (role === 'commissar') return checker(g);
  const s = seatOf(g, role);
  return s !== -1 && isAlive(g, s) ? s : -1;
}

export function planStep(g: MafiaGame, step: Step): StepPlan {
  const phone = g.host === 'phone';
  if (step.kind === 'cupid') {
    const s = seatOf(g, 'cupid');
    return {
      step,
      before: ['cupid_wake', 'cupid_choose'],
      after: phone ? ['cupid_touch', 'cupid_sleep'] : ['cupid_sleep'],
      windowMs: 15_000,
      ask: { kind: 'link' },
      actor: s !== -1 && isAlive(g, s) ? s : -1,
    };
  }
  if (step.kind === 'lovers') {
    return { step, before: [phone ? 'lovers_wake_phone' : 'lovers_wake'], after: ['lovers_sleep'], windowMs: 8_000, ask: null, actor: -1 };
  }
  const role = step.role;
  const a = ACT[role];
  // The sergeant wakes with the commissar (research §4.2), while the table has to think he may.
  const sergeant = seatOf(g, 'sergeant');
  if (role === 'commissar' && sergeant !== -1 && (g.rules.closed || isAlive(g, sergeant))) {
    return { step, before: ['commissarSergeant_wake', 'commissar_choose'], after: ['commissarSergeant_sleep'], windowMs: 12_000, ask: a!.ask, actor: actorFor(g, role) };
  }
  const id = role as 'mafia' | 'don' | 'maniac' | 'doctor' | 'bodyguard' | 'courtesan' | 'commissar' | 'journalist';
  return {
    step,
    before: [`${id}_wake` as VoiceId, `${id}_choose` as VoiceId],
    after: [`${id}_sleep` as VoiceId],
    windowMs: a?.ms ?? 12_000,
    ask: a?.ask ?? null,
    actor: actorFor(g, role),
  };
}

/** A random extra 0–3 s per window, so equal windows are not a metronome to count against. */
export function jitter(rand: () => number = Math.random): number {
  return Math.round(rand() * 3000);
}
