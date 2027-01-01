import { describe, expect, it } from 'vitest';
import { autoMafia, lineup, maxMafia, mafiaFor } from '../../src/games/mafia/logic/setup';
import {
  finishNow,
  abstentions,
  advanceVote,
  dayNumber,
  script,
  shooter,
  applyDawn,
  askFor,
  checkAnswer,
  choose,
  compareAnswer,
  createGame,
  DEFAULT_RULES,
  dealNext,
  eliminateByVote,
  kamikazePick,
  resolveDawn,
  setCount,
  startNight,
  startVote,
  targets,
  winner,
  type MafiaGame,
  type Rules,
} from '../../src/games/mafia/logic/engine';
import { ROLE_IDS, type RoleId } from '../../src/games/mafia/logic/roles';
import { artUrl } from '../../src/games/mafia/art';

/** A game with roles in seat order (no shuffle), already past the deal, on an acting night. */
function table(roles: RoleId[], rules: Partial<Rules> = {}, host: 'host' | 'phone' = 'phone'): MafiaGame {
  const names = roles.map((_, i) => `P${i}`);
  const g = createGame(names, roles, host, { ...DEFAULT_RULES, ...rules }, 0, () => 0);
  // createGame shuffles; put the roles back in the given order for readable tests.
  const players = names.map((name, i) => ({ name, role: roles[i]!, alive: true }));
  return startNight({ ...g, players, phase: 'night', night: 1 }); // night 2: an acting night
}

const kill = (g: MafiaGame, by: number, to: number) => choose(g, { kind: 'kill', role: 'mafia' }, by, to);

describe('the table stops before the end', () => {
  const at = (roles: RoleId[], out: number[] = []) => {
    const g = createGame(roles.map((_, i) => `${i}`), roles, 'phone', DEFAULT_RULES, 0, () => 0);
    return finishNow({ ...g, players: roles.map((role, i) => ({ name: `${i}`, role, alive: !out.includes(i) })), phase: 'day' });
  };
  it('those the town was looking for have won', () => {
    expect(at(['mafia', 'civilian', 'civilian', 'civilian'])).toMatchObject({ phase: 'end', winner: 'mafia' });
    expect(at(['mafia', 'maniac', 'civilian', 'civilian', 'civilian'], [0]).winner).toBe('maniac');
    expect(at(['mafia', 'civilian', 'civilian', 'civilian'], [0]).winner).toBe('town');
  });
});

describe('setup', () => {
  it('recommends the research table', () => {
    expect([5, 6, 7, 9, 10, 11, 12, 13, 16, 17, 20, 21, 24, 25, 29, 30].map(autoMafia)).toEqual([1, 1, 2, 2, 3, 3, 3, 4, 4, 5, 5, 6, 6, 7, 8, 8]);
  });
  it('clamps manual mafia to a third of the rest', () => {
    expect(maxMafia(5)).toBe(1);
    expect(maxMafia(10)).toBe(3);
    expect(mafiaFor(5, 9)).toBe(1);
    expect(mafiaFor(10, 0)).toBe(3);
    for (let n = 5; n <= 30; n++) expect(autoMafia(n)).toBeLessThanOrEqual(maxMafia(n));
  });
  it('builds the default table: mafia, doctor, commissar, civilians', () => {
    const l = lineup(5, new Set<RoleId>(['doctor', 'commissar']), 0);
    expect(l.roles.sort()).toEqual(['civilian', 'civilian', 'commissar', 'doctor', 'mafia']);
    expect(l.skipped).toEqual([]);
  });
  it('the Don is one of the mafia, not extra', () => {
    const l = lineup(10, new Set<RoleId>(['don']), 0);
    expect(l.roles.filter((r) => r === 'mafia' || r === 'don')).toHaveLength(3);
    expect(l.roles).toContain('don');
  });
  it('the Maniac takes a mafia seat', () => {
    const l = lineup(12, new Set<RoleId>(['maniac']), 0);
    expect(l.roles.filter((r) => r === 'mafia')).toHaveLength(2);
    expect(l.roles).toContain('maniac');
    expect(l.roles).toHaveLength(12);
  });
  it('reports roles that do not fit instead of dropping them silently', () => {
    const l = lineup(6, new Set<RoleId>(['doctor', 'commissar', 'don', 'bodyguard']), 0);
    expect(l.skipped.map((s) => s.role).sort()).toEqual(['bodyguard', 'don']);
    expect(l.skipped.find((s) => s.role === 'bodyguard')!.why).toEqual({ why: 'players', min: 10 });
  });
  it('keeps at least half of the town plain civilians', () => {
    const all = new Set<RoleId>(['doctor', 'commissar', 'courtesan', 'suicide', 'cupid', 'kamikaze']);
    const l = lineup(8, all, 0);
    const town = l.roles.filter((r) => r !== 'mafia' && r !== 'don' && r !== 'maniac');
    expect(town.filter((r) => r === 'civilian').length * 2).toBeGreaterThanOrEqual(town.length);
    expect(l.skipped.some((s) => s.why.why === 'tooMany')).toBe(true);
  });
  it('the sergeant needs the commissar', () => {
    const l = lineup(14, new Set<RoleId>(['sergeant']), 0);
    expect(l.skipped).toEqual([{ role: 'sergeant', why: { why: 'needsCommissar' } }]);
  });
  it('always seats exactly n players', () => {
    for (let n = 5; n <= 30; n++) {
      const l = lineup(n, new Set<RoleId>(['doctor', 'commissar', 'don', 'courtesan', 'maniac', 'suicide', 'cupid', 'bodyguard', 'kamikaze', 'sergeant', 'journalist']), 0);
      expect(l.roles).toHaveLength(n);
    }
  });
});

describe('deal', () => {
  it('deals every role once to the given names', () => {
    const roles: RoleId[] = ['mafia', 'doctor', 'commissar', 'civilian', 'civilian'];
    const g = createGame(['a', 'b', 'c', 'd', 'e'], roles, 'phone', DEFAULT_RULES);
    expect(g.players.map((p) => p.role).sort()).toEqual([...roles].sort());
  });
  it('phone mode without Cupid starts with Day 1 after the deal', () => {
    let g = createGame(['a', 'b', 'c', 'd', 'e'], ['mafia', 'doctor', 'commissar', 'civilian', 'civilian'], 'phone', DEFAULT_RULES);
    for (let i = 0; i < 5; i++) g = dealNext(g);
    expect(g.phase).toBe('day');
    expect(dayNumber(g)).toBe(1);
  });
  it('Cupid gets the acquaintance night before Day 1; the first acting night is Night 1', () => {
    let g = createGame(['a', 'b', 'c', 'd', 'e', 'f', 'g'], ['mafia', 'mafia', 'cupid', 'doctor', 'commissar', 'civilian', 'civilian'], 'phone', DEFAULT_RULES);
    for (let i = 0; i < 7; i++) g = dealNext(g);
    expect(g.phase).toBe('night');
    expect(g.night).toBe(0);
    expect(script(g).map((s) => s.kind)).toEqual(['cupid', 'lovers']);
    g = startNight(applyDawn(g));
    expect(g.night).toBe(1);
    expect(script(g).map((s) => s.role)).toEqual(['mafia', 'doctor', 'commissar']);
  });
  it('host mode hands the phone to the host after the deal', () => {
    let g = createGame(['a', 'b', 'c', 'd', 'e'], ['mafia', 'doctor', 'commissar', 'civilian', 'civilian'], 'host', DEFAULT_RULES);
    for (let i = 0; i < 5; i++) g = dealNext(g);
    expect(g.phase).toBe('handoff');
  });
});

describe('night resolution (research §4.4)', () => {
  // seats: 0 mafia, 1 mafia, 2 doctor, 3 commissar, 4 courtesan, 5 bodyguard, 6 civilian, 7 civilian, 8 maniac, 9 don
  const roles: RoleId[] = ['mafia', 'mafia', 'doctor', 'commissar', 'courtesan', 'bodyguard', 'civilian', 'civilian', 'maniac', 'don'];

  it('the mafia kill their target', () => {
    let g = table(roles);
    g = kill(g, 0, 6);
    g = kill(g, 1, 6);
    expect(resolveDawn(g).dead).toEqual([6]);
  });
  it('a heal on the target: nobody dies', () => {
    let g = kill(kill(table(roles), 0, 6), 1, 6);
    g = choose(g, { kind: 'heal' }, 2, 6);
    expect(resolveDawn(g).dead).toEqual([]);
  });
  it('the Don decides when the family disagrees; without a Don a disagreement misses', () => {
    let g = kill(kill(table(roles), 0, 6), 1, 7);
    expect(resolveDawn(g).dead).toEqual([]);
    g = kill(g, 9, 7);
    expect(resolveDawn(g).dead).toEqual([7]);
  });
  it('mafia and maniac on the same player, one heal saves him', () => {
    let g = kill(table(roles), 9, 6);
    g = choose(g, { kind: 'kill', role: 'maniac' }, 8, 6);
    g = choose(g, { kind: 'heal' }, 2, 6);
    expect(resolveDawn(g).dead).toEqual([]);
  });
  it('mafia and maniac on different players, a heal saves only one', () => {
    let g = kill(table(roles), 9, 6);
    g = choose(g, { kind: 'kill', role: 'maniac' }, 8, 7);
    g = choose(g, { kind: 'heal' }, 2, 6);
    expect(resolveDawn(g).dead).toEqual([7]);
  });
  it('the Putana visits the doctor: no heal', () => {
    let g = kill(table(roles), 9, 6);
    g = choose(g, { kind: 'heal' }, 2, 6);
    g = choose(g, { kind: 'visit' }, 4, 2);
    expect(resolveDawn(g).dead).toEqual([6]);
  });
  it('the Putana visits the target: not at home, and an alibi', () => {
    let g = kill(table(roles), 9, 6);
    g = choose(g, { kind: 'visit' }, 4, 6);
    const d = resolveDawn(g);
    expect(d.dead).toEqual([]);
    expect(applyDawn(g, d).alibi).toBe(6);
  });
  it('the Putana visits a mafioso: the family misses', () => {
    let g = kill(table(roles), 9, 6);
    g = choose(g, { kind: 'visit' }, 4, 0);
    expect(resolveDawn(g).dead).toEqual([]);
  });
  it('the Putana is shot: her client dies with her, unless she is healed', () => {
    let g = kill(table(roles), 9, 4);
    g = choose(g, { kind: 'visit' }, 4, 7);
    expect(resolveDawn(g).dead).toEqual([4, 7]);
    g = choose(g, { kind: 'heal' }, 2, 4);
    expect(resolveDawn(g).dead).toEqual([]);
  });
  it('the bodyguard dies instead of his ward; a heal on the bodyguard saves both', () => {
    let g = kill(table(roles), 9, 6);
    g = choose(g, { kind: 'guard' }, 5, 6);
    expect(resolveDawn(g).dead).toEqual([5]);
    g = choose(g, { kind: 'heal' }, 2, 5);
    expect(resolveDawn(g).dead).toEqual([]);
  });
  it('a heal on the ward does not save the bodyguard (redirect first)', () => {
    let g = kill(table(roles), 9, 6);
    g = choose(g, { kind: 'guard' }, 5, 6);
    g = choose(g, { kind: 'heal' }, 2, 6);
    expect(resolveDawn(g).dead).toEqual([5]);
  });
  it('the mafia may shoot one of their own', () => {
    const g = kill(table(roles), 9, 0);
    expect(resolveDawn(g).dead).toEqual([0]);
  });
  it('checks: the Don is mafia, the Maniac is not; the Don finds the commissar', () => {
    const g = table(roles);
    expect(checkAnswer(g, 'commissar', 9)).toBe(true);
    expect(checkAnswer(g, 'commissar', 8)).toBe(false);
    expect(checkAnswer(g, 'don', 3)).toBe(true);
    expect(checkAnswer(g, 'don', 2)).toBe(false);
  });
  it('the doctor never heals the same player twice in a row, and himself once', () => {
    let g = choose(table(roles), { kind: 'heal' }, 2, 2);
    g = applyDawn(g);
    g = startNight({ ...g, phase: 'day' });
    const t = targets(g, { kind: 'heal' }, 2);
    expect(t).not.toContain(2);
    g = choose(g, { kind: 'heal' }, 2, 6);
    g = startNight(applyDawn(g));
    expect(targets(g, { kind: 'heal' }, 2)).not.toContain(6);
    expect(targets(g, { kind: 'heal' }, 2)).not.toContain(2);
  });
});

describe('lovers, kamikaze, suicide, sergeant', () => {
  it('a lover dies → the other dies, and the doctor cannot stop it', () => {
    let g = table(['mafia', 'cupid', 'doctor', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian']);
    g = { ...g, lovers: [3, 4] };
    g = kill(g, 0, 3);
    g = choose(g, { kind: 'heal' }, 2, 4);
    expect(resolveDawn(g).dead).toEqual([3, 4]);
  });
  it('a lover voted out takes the other along', () => {
    let g = table(['mafia', 'cupid', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian']);
    g = { ...g, lovers: [2, 5] };
    g = eliminateByVote(g, [2]);
    expect(g.players[5]!.alive).toBe(false);
    expect(g.players[5]!.out?.cause).toBe('lover');
  });
  it('the Kamikaze picks after he leaves; the win waits for his pick', () => {
    let g = table(['mafia', 'kamikaze', 'civilian', 'civilian', 'civilian']);
    g = eliminateByVote(g, [1]);
    expect(g.kamikaze).toBe(1);
    expect(g.phase).not.toBe('end');
    g = kamikazePick(g, 0);
    expect(g.phase).toBe('end');
    expect(g.winner).toBe('town');
  });
  it('the Suicide voted out: a personal win, the game goes on', () => {
    let g = table(['mafia', 'suicide', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian']);
    g = eliminateByVote(g, [1]);
    expect(g.suicideWon).toBe(1);
    expect(g.phase).toBe('morning');
  });
  it('the sergeant takes over when the commissar dies', () => {
    let g = table(['mafia', 'mafia', 'commissar', 'sergeant', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian']);
    g = kill(kill(g, 0, 2), 1, 2);
    g = applyDawn(g);
    expect(g.sergeantPromoted).toBe(true);
    g = startNight({ ...g, phase: 'day' });
    expect(askFor(g, 3)).toEqual([{ kind: 'check', role: 'commissar' }]);
  });
  it('the journalist compares sides', () => {
    const g = table(['mafia', 'don', 'maniac', 'journalist', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian']);
    expect(compareAnswer(g, 0, 1)).toBe(true);
    expect(compareAnswer(g, 0, 4)).toBe(false);
    expect(compareAnswer(g, 2, 4)).toBe(true);
  });
});

describe('vote', () => {
  const roles: RoleId[] = ['mafia', 'mafia', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian'];
  it('the most votes leaves', () => {
    let g = startVote(table(roles), [0, 2]);
    g = setCount(setCount(g, 0, 5), 2, 1);
    g = advanceVote(g);
    expect(g.players[0]!.alive).toBe(false);
  });
  it('a tie → re-vote among the tied; the same tie again → nobody leaves', () => {
    let g = startVote(table(roles), [0, 2, 3]);
    g = setCount(setCount(setCount(g, 0, 3), 2, 3), 3, 0);
    g = advanceVote(g);
    expect(g.vote?.round).toBe(2);
    expect(g.vote?.tied).toEqual([0, 2]);
    g = setCount(setCount(g, 0, 3), 2, 3);
    g = advanceVote(g);
    expect(g.vote).toBeNull();
    expect(g.players.every((p) => p.alive)).toBe(true);
  });
  it("the Putana's client may be nominated but his alibi keeps him in", () => {
    let g = startVote({ ...table(roles), alibi: 2 }, [2, 3]);
    expect(g.vote?.nominees).toEqual([2, 3]);
    g = setCount(setCount(g, 2, 6), 3, 1);
    g = advanceVote(g);
    expect(g.players[2]!.alive).toBe(true);
  });
  it('the Maniac never targets himself; the journalist compares two others, alive', () => {
    const g = table(['mafia', 'maniac', 'journalist', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian']);
    expect(targets(g, { kind: 'kill', role: 'maniac' }, 1)).not.toContain(1);
    expect(choose(g, { kind: 'compare' }, 2, [2, 0]).choices.journalist).toBeUndefined();
    const dead = { ...g, players: g.players.map((p, i) => (i === 4 ? { ...p, alive: false } : p)) };
    expect(choose(dead, { kind: 'compare' }, 2, [4, 0]).choices.journalist).toBeUndefined();
    expect(choose(g, { kind: 'compare' }, 2, [3, 0]).choices.journalist).toEqual([3, 0]);
  });
  it('a doctor blocked by the Putana keeps his self-heal and his last target', () => {
    let g = table(['mafia', 'doctor', 'courtesan', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian']);
    g = choose(g, { kind: 'heal' }, 1, 1);
    g = choose(g, { kind: 'visit' }, 2, 1);
    g = applyDawn(g);
    expect(g.doctorSelfUsed).toBe(false);
    expect(g.doctorLast).toBeNull();
  });
  it('a Kamikaze with nobody left alive ends the game instead of waiting for a pick', () => {
    let g = table(['mafia', 'maniac', 'kamikaze', 'civilian', 'civilian']);
    g = { ...g, players: g.players.map((p, i) => (i >= 3 ? { ...p, alive: false } : p)), lovers: [1, 2] };
    g = kill(g, 0, 2);
    g = choose(g, { kind: 'kill', role: 'maniac' }, 1, 0);
    g = applyDawn(g);
    expect(g.kamikaze).toBeNull();
    expect(g.phase).toBe('end');
    expect(g.winner).toBe('draw');
  });
  it('abstentions count as «Нікого»: one hand out of seven removes nobody', () => {
    let g = startVote(table(roles), [0]);
    g = setCount(g, 0, 1);
    expect(abstentions(g)).toBe(6);
    expect(advanceVote(g).players[0]!.alive).toBe(true);
  });
  it('the Don shoots for the family, else the first living mafioso', () => {
    const g = table(['mafia', 'civilian', 'don', 'mafia', 'civilian', 'civilian', 'civilian']);
    expect(shooter(g)).toBe(2);
    expect(shooter({ ...g, players: g.players.map((p, i) => (i === 2 ? { ...p, alive: false } : p)) })).toBe(0);
  });
  it('a hand count above the living is clamped', () => {
    const g = setCount(startVote(table(roles), [0]), 0, 99);
    expect(g.vote?.counts[0]).toBe(7);
  });
});

describe('win (research §1.9)', () => {
  const w = (roles: RoleId[], dead: number[] = []) => {
    const g = table(roles);
    return winner({ ...g, players: g.players.map((p, i) => (dead.includes(i) ? { ...p, alive: false } : p)) });
  };
  it('town: no mafia and no maniac', () => expect(w(['mafia', 'civilian', 'civilian'], [0])).toBe('town'));
  it('mafia: parity with everyone else', () => expect(w(['mafia', 'mafia', 'civilian', 'civilian'])).toBe('mafia'));
  it('the mafia must still deal with a living maniac', () => expect(w(['mafia', 'mafia', 'maniac', 'civilian'])).toBe(null));
  it('maniac: he and at most one other', () => expect(w(['mafia', 'maniac', 'civilian'], [2])).toBe('maniac'));
  it('draw when nobody is left', () => expect(w(['mafia', 'civilian'], [0, 1])).toBe('draw'));
  it('play on otherwise', () => expect(w(['mafia', 'civilian', 'civilian', 'civilian'])).toBe(null));
});

describe('night plan', () => {
  const acts = (g: MafiaGame) => script(g).map((s) => s.role);
  const without = (g: MafiaGame, seat: number, out?: { at: number; day: boolean }): MafiaGame => ({
    ...g,
    players: g.players.map((p, i) => (i === seat ? { ...p, alive: false, ...(out ? { out: { ...out, cause: 'mafia' as const } } : {}) } : p)),
  });
  it('an open game does not call a role that is out', () => {
    const g = table(['mafia', 'doctor', 'commissar', 'civilian', 'civilian']);
    expect(acts(g)).toEqual(['mafia', 'doctor', 'commissar']);
    expect(acts(without(g, 1, { at: 1, day: true }))).toEqual(['mafia', 'commissar']);
  });
  it('the mafia are called while the Don is alive, the commissar while the sergeant is', () => {
    const g = table(['mafia', 'don', 'commissar', 'sergeant', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian']);
    expect(acts(without(without(g, 0), 2))).toEqual(['mafia', 'don', 'commissar']);
  });
  it('somebody who leaves in the middle of a night is called until dawn, so the steps keep their places', () => {
    const g = table(['mafia', 'doctor', 'commissar', 'civilian', 'civilian']);
    expect(acts(without(g, 1, { at: g.night, day: false }))).toEqual(acts(g));
  });
  it('a closed game calls a dead role with the same lines and window, and nobody answers', async () => {
    const { planStep } = await import('../../src/games/mafia/logic/night');
    let g = table(['mafia', 'doctor', 'commissar', 'civilian', 'civilian'], { closed: true });
    const live = planStep(g, { kind: 'act', role: 'doctor' });
    const before = acts(g);
    g = without(g, 1, { at: 1, day: true });
    const dead = planStep(g, { kind: 'act', role: 'doctor' });
    expect(acts(g)).toEqual(before);
    expect(dead.before).toEqual(live.before);
    expect(dead.after).toEqual(live.after);
    expect(dead.windowMs).toBe(live.windowMs);
    expect(live.actor).toBe(1);
    expect(dead.actor).toBe(-1);
  });
  it('the commissar wakes with the sergeant when he is in play', async () => {
    const { planStep } = await import('../../src/games/mafia/logic/night');
    const g = table(['mafia', 'mafia', 'commissar', 'sergeant', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian']);
    expect(planStep(g, { kind: 'act', role: 'commissar' }).before[0]).toBe('commissarSergeant_wake');
  });
  it('every planned line has a text', async () => {
    const { planStep } = await import('../../src/games/mafia/logic/night');
    const { voice } = await import('../../src/games/mafia/i18n/uk/voice');
    const roles: RoleId[] = ['mafia', 'don', 'doctor', 'commissar', 'courtesan', 'maniac', 'cupid', 'bodyguard', 'sergeant', 'journalist', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian'];
    for (const host of ['host', 'phone'] as const) {
      const g = { ...table(roles, {}, host), night: 0 };
      for (const night of [0, 1]) {
        const steps = script({ ...g, night });
        for (const st of steps) {
          const p = planStep({ ...g, night }, st);
          for (const id of [...p.before, ...p.after]) expect(voice, id).toHaveProperty(id);
        }
      }
    }
  });
});

describe('portraits', () => {
  it('every role has its two pictures', () => {
    for (const id of ROLE_IDS) for (const small of [false, true]) expect(artUrl(id, small), id).toMatch(new RegExp(`/${id}${small ? '-sm' : ''}\\.webp$`));
  });
});
