/**
 * The public screens: the morning (or the vote's result), the day with its timer, the vote and
 * the end. None of them shows a living player's role (critique B3).
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Stepper } from '../../../../core/ui/components';
import { haptic } from '../../../../core/ui/device';
import { navigate, resetTo } from '../../../../core/ui/nav';
import { t, tn } from '../../../../core/i18n';
import {
  abstentions,
  advanceVote,
  alive,
  dayNumber,
  kamikazePick,
  setCount,
  startDay,
  startNight,
  startVote,
  voteOutcome,
  type MafiaGame,
} from '../../logic/engine';
import { commit, game, setGame, startGame, clearUndo } from '../../state/store';
import { artUrl } from '../../art';
import { Rechecks } from './MafiaCard';
import { queue, say, setVoiceEnabled, unlockVoice, type VoiceId } from '../../voice';

/** The narrator speaks in this game (fixed when it was dealt). */
const speaks = () => !!game.value?.voice;

/** Speak lines once per mount when the narrator is on. */
function useLines(ids: readonly VoiceId[] | null, key: string): void {
  useEffect(() => {
    if (!ids || !ids.length) return;
    const ac = new AbortController();
    setVoiceEnabled(speaks());
    if (speaks()) void queue(ids, ac.signal);
    return () => ac.abort();
  }, [key]);
}

function RoleTag({ g, seat }: { g: MafiaGame; seat: number }) {
  const p = g.players[seat]!;
  const hidden = g.rules.closed && g.phase !== 'end';
  return (
    <li class="mg-dead">
      {!hidden && artUrl(p.role, true) && <img class="mg-dead__art" src={artUrl(p.role, true)} alt="" />}
      <span class="mg-dead__name">{p.name}</span>
      <span class="mg-dead__role">{hidden ? t('mafia.game.morning.roleHidden') : t(`mafia.roles.${p.role}.name`)}</span>
    </li>
  );
}

/* ─────────────────────────── Countdown ─────────────────────────── */

function useCountdown(total: number, onWarn?: (left: number) => void) {
  const [endAt, setEndAt] = useState<number | null>(null);
  const [pausedLeft, setPausedLeft] = useState(total);
  const [, tick] = useState(0);
  const warned = useRef(new Set<number>());
  useEffect(() => {
    if (endAt === null) return;
    const id = setInterval(() => {
      tick((x) => x + 1);
      const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      for (const w of [60, 10, 0])
        if (left <= w && !warned.current.has(w) && total > w) {
          warned.current.add(w);
          onWarn?.(w);
        }
      if (left <= 0) {
        setEndAt(null);
        setPausedLeft(0);
      }
    }, 250);
    return () => clearInterval(id);
  }, [endAt]);
  const left = endAt === null ? pausedLeft : Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
  return {
    left,
    running: endAt !== null,
    start: () => setEndAt(Date.now() + pausedLeft * 1000),
    pause: () => {
      setPausedLeft(left);
      setEndAt(null);
    },
    reset: (s = total) => {
      warned.current.clear();
      setEndAt(null);
      setPausedLeft(s);
    },
  };
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function Timer({ seconds, label }: { seconds: number; label?: string }) {
  const c = useCountdown(seconds, (w) => {
    if (!speaks()) return;
    void say(w === 60 ? 'timer_oneMinute' : w === 10 ? 'timer_tenSeconds' : 'timer_end');
  });
  return (
    <div class={['mg-timer', c.left === 0 && 'is-over'].filter(Boolean).join(' ')}>
      {label && <p class="mg-timer__label">{label}</p>}
      <p class="mg-timer__time" aria-live="off">
        {mmss(c.left)}
      </p>
      <div class="mg-timer__actions">
        {c.left > 0 && (
          <Button kind="secondary" icon={c.running ? 'pause' : 'play'} onClick={() => (unlockVoice(), c.running ? c.pause() : c.start())}>
            {c.running ? t('mafia.game.day.pause') : t('mafia.game.day.start')}
          </Button>
        )}
        <Button kind="ghost" icon="refresh" onClick={() => c.reset()}>
          {t('mafia.game.day.reset')}
        </Button>
      </div>
    </div>
  );
}

/* ─────────────────────────── Morning / the vote's result ─────────────────────────── */

export function Morning({ g }: { g: MafiaGame }) {
  const vote = g.report === 'vote';
  const dead = g.dead;
  const [lastIdx, setLastIdx] = useState(0);
  const phone = g.host === 'phone';
  const lines: VoiceId[] = vote
    ? [dead.length === 0 ? 'vote_out_none' : dead.length === 1 ? 'vote_out_one' : 'vote_out_many']
    : [dead.length === 0 ? 'morning_dead_none' : phone ? (dead.length === 1 ? 'morning_dead_one' : 'morning_dead_many') : 'day_start'];
  if (g.suicideWon !== null && vote && dead.includes(g.suicideWon)) lines.push('win_suicide');
  if (dead.some((s) => g.players[s]!.out?.cause === 'lover')) lines.push('morning_lovers');
  useLines(lines, `${g.id}-${g.night}-${g.report}-${dead.join(',')}`);

  const kam = g.kamikaze;
  const lastWords = g.rules.lastWord && dead.length > 0;
  const proceed = () => {
    haptic(8);
    const cur = game.value;
    if (!cur) return;
    if (cur.report === 'vote') commit(startNight(cur));
    else commit(startDay(cur));
  };

  return (
    <div class="mg-stage mg-morning">
      <header class="mg-paper">
        <p class="mg-paper__kicker">{vote ? t('mafia.game.morning.verdictKicker', { n: dayNumber(g) }) : t('mafia.game.morning.kicker', { n: dayNumber(g) })}</p>
        <h2 class="mg-paper__head">
          {dead.length === 0 ? (vote ? t('mafia.game.morning.nobodyOut') : t('mafia.game.morning.nobodyDied')) : vote ? t('mafia.game.morning.out') : t('mafia.game.morning.died')}
        </h2>
      </header>
      {dead.length > 0 && (
        <ul class="mg-deadlist">
          {dead.map((s) => (
            <RoleTag key={s} g={g} seat={s} />
          ))}
        </ul>
      )}
      {g.suicideWon !== null && vote && dead.includes(g.suicideWon) && <p class="mg-note mg-note--strong">{t('mafia.game.morning.suicideWon', { name: g.players[g.suicideWon]!.name })}</p>}

      {kam !== null ? (
        <KamikazePick g={g} seat={kam} />
      ) : lastWords && lastIdx < dead.length ? (
        <div class="mg-lastword">
          <Timer key={lastIdx} seconds={30} label={t('mafia.game.morning.lastWord', { name: g.players[dead[lastIdx]!]!.name })} />
          <Button kind="secondary" block onClick={() => setLastIdx((i) => i + 1)}>
            {t('mafia.game.morning.lastWordDone')}
          </Button>
        </div>
      ) : (
        <div class="mg-actions">
          <Button kind="primary" size="lg" block onClick={proceed}>
            {vote ? t('mafia.game.morning.toNight') : t('mafia.game.morning.toDay')}
          </Button>
        </div>
      )}
    </div>
  );
}

function KamikazePick({ g, seat }: { g: MafiaGame; seat: number }) {
  useLines(['kamikaze_trigger'], `kam-${g.id}-${seat}`);
  const [sel, setSel] = useState<number | null>(null);
  return (
    <div class="mg-kamikaze">
      <p class="mg-lead">{t('mafia.game.morning.kamikaze', { name: g.players[seat]!.name })}</p>
      <ul class="mg-picker__list">
        {alive(g).map((s) => (
          <li key={s}>
            <button type="button" class={['mg-pick', sel === s && 'is-on'].filter(Boolean).join(' ')} onClick={() => setSel(s)}>
              {g.players[s]!.name}
            </button>
          </li>
        ))}
      </ul>
      <Button kind="primary" block disabled={sel === null} onClick={() => sel !== null && commit(kamikazePick(g, sel))}>
        {t('mafia.game.morning.kamikazeConfirm')}
      </Button>
    </div>
  );
}

/* ─────────────────────────── Day ─────────────────────────── */

export function DayView({ g }: { g: MafiaGame }) {
  useLines(['discussion_start'], `day-${g.id}-${g.night}`);
  const [nominating, setNominating] = useState(false);
  const [noms, setNoms] = useState<number[]>([]);
  if (!nominating) {
    return (
      <div class="mg-stage mg-day">
        <p class="mg-kicker">{t('mafia.game.day.title', { n: dayNumber(g) })}</p>
        <p class="mg-count">{tn('core.units.player', alive(g).length)}</p>
        {dayNumber(g) === 1 && <Rechecks g={g} />}
        {g.rules.daySeconds > 0 ? <Timer seconds={g.rules.daySeconds} /> : <p class="mg-lead">{t('mafia.game.day.discuss')}</p>}
        <div class="mg-actions">
          <Button
            kind="primary"
            size="lg"
            block
            onClick={() => {
              setNominating(true);
              if (speaks()) void say('vote_nominate');
            }}
          >
            {t('mafia.game.day.toVote')}
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div class="mg-stage mg-day">
      <p class="mg-kicker">{t('mafia.game.vote.nominateTitle')}</p>
      <p class="mg-lead">{t('mafia.game.vote.nominateHint')}</p>
      <ul class="mg-picker__list">
        {g.players.map((p, i) =>
          p.alive ? (
            <li key={i}>
              <button
                type="button"
                class={['mg-pick', noms.includes(i) && 'is-on'].filter(Boolean).join(' ')}
                aria-pressed={noms.includes(i)}
                onClick={() => setNoms((c) => (c.includes(i) ? c.filter((x) => x !== i) : [...c, i]))}
              >
                {p.name}
                {noms.includes(i) && <span class="mg-pick__tag">№{noms.indexOf(i) + 1}</span>}
              </button>
            </li>
          ) : null,
        )}
      </ul>
      <div class="mg-actions">
        <Button
          kind="primary"
          size="lg"
          block
          onClick={() => {
            if (!noms.length && speaks()) void say('vote_none_nominees');
            if (speaks() && noms.length) void say('vote_start');
            commit(noms.length ? startVote(g, noms) : { ...g, phase: 'morning', report: 'vote', dead: [], vote: null });
          }}
        >
          {noms.length ? t('mafia.game.vote.begin', { n: noms.length }) : t('mafia.game.vote.noNominees')}
        </Button>
        <Button kind="ghost" block onClick={() => setNominating(false)}>
          {t('mafia.game.vote.backToDay')}
        </Button>
      </div>
    </div>
  );
}

/* ─────────────────────────── Vote ─────────────────────────── */

export function Vote({ g }: { g: MafiaGame }) {
  const v = g.vote!;
  const pool = v.round === 1 ? v.nominees : v.tied;
  const [i, setI] = useState(0);
  const [defence, setDefence] = useState(0);
  const living = alive(g).length;
  useEffect(() => {
    setI(0);
    setDefence(0);
    if (v.round === 2 && speaks()) void queue(['vote_tie', 'vote_defense']);
    if (v.round === 3 && speaks()) void say('vote_allOut');
  }, [v.round, v.tied.join(',')]);

  if (v.round === 2 && defence < pool.length) {
    return (
      <div class="mg-stage mg-vote">
        <p class="mg-kicker">{t('mafia.game.vote.tie')}</p>
        <Timer key={defence} seconds={30} label={t('mafia.game.vote.defence', { name: g.players[pool[defence]!]!.name })} />
        <div class="mg-actions">
          <Button kind="primary" block onClick={() => setDefence((d) => d + 1)}>
            {defence + 1 < pool.length ? t('mafia.game.vote.nextDefence') : t('mafia.game.vote.revote')}
          </Button>
        </div>
      </div>
    );
  }

  if (v.round === 3) {
    const yes = v.counts[-1] ?? 0;
    return (
      <div class="mg-stage mg-vote">
        <p class="mg-kicker">{t('mafia.game.vote.allOutTitle')}</p>
        <p class="mg-lead">{pool.map((s) => g.players[s]!.name).join(', ')}</p>
        <Stepper value={yes} min={0} max={living} onChange={(n: number) => setGame(setCount(g, -1, n))} label={t('mafia.game.vote.hands')} />
        <div class="mg-actions">
          <Button kind="primary" size="lg" block onClick={() => commit(advanceVote(g))}>
            {t('mafia.game.vote.count')}
          </Button>
        </div>
      </div>
    );
  }

  if (i < pool.length) {
    const s = pool[i]!;
    // One hand per living player: a count never exceeds what the other candidates left.
    const used = pool.reduce((a, x) => (x === s ? a : a + (v.counts[x] ?? 0)), 0);
    if (s === g.alibi) {
      return (
        <div class="mg-stage mg-vote">
          <p class="mg-kicker">{t('mafia.game.vote.candidate', { i: i + 1, n: pool.length })}</p>
          <h2 class="mg-vote__name">{g.players[s]!.name}</h2>
          <AlibiLine />
          <p class="mg-lead">{t('mafia.voice.vote_alibi')}</p>
          <div class="mg-actions">
            <Button kind="primary" size="lg" block onClick={() => setI(i + 1)}>
              {i + 1 < pool.length ? t('mafia.game.vote.nextCandidate') : t('mafia.game.vote.toResult')}
            </Button>
          </div>
        </div>
      );
    }
    return (
      <div class="mg-stage mg-vote">
        <p class="mg-kicker">{t('mafia.game.vote.candidate', { i: i + 1, n: pool.length })}</p>
        <h2 class="mg-vote__name">{g.players[s]!.name}</h2>
        <p class="mg-lead">{t('mafia.game.vote.whoFor')}</p>
        <Stepper value={v.counts[s] ?? 0} min={0} max={Math.max(0, living - used)} onChange={(n: number) => setGame(setCount(g, s, n))} label={t('mafia.game.vote.hands')} />
        <div class="mg-actions">
          <Button kind="primary" size="lg" block onClick={() => setI(i + 1)}>
            {i + 1 < pool.length ? t('mafia.game.vote.nextCandidate') : t('mafia.game.vote.toResult')}
          </Button>
          {i > 0 && (
            <Button kind="ghost" block onClick={() => setI(i - 1)}>
              {t('mafia.game.vote.prevCandidate')}
            </Button>
          )}
        </div>
      </div>
    );
  }

  const o = voteOutcome(g);
  return (
    <div class="mg-stage mg-vote">
      <p class="mg-kicker">{t('mafia.game.vote.summary')}</p>
      <ul class="mg-tally">
        {pool.map((s) => (
          <li key={s}>
            <span>{g.players[s]!.name}</span>
            <b>{v.counts[s] ?? 0}</b>
          </li>
        ))}
        <li class="mg-tally__nobody">
          <span>{t('mafia.game.vote.nobody')}</span>
          <b>{abstentions(g)}</b>
        </li>
      </ul>
      <p class="mg-lead">
        {o.kind === 'out'
          ? t('mafia.game.vote.resultOut', { names: o.seats.map((s) => g.players[s]!.name).join(', ') })
          : o.kind === 'tie'
            ? t('mafia.game.vote.resultTie')
            : o.kind === 'askAll'
              ? t('mafia.game.vote.resultAskAll')
              : t('mafia.game.vote.resultNone')}
      </p>
      <div class="mg-actions">
        <Button kind="primary" size="lg" block onClick={() => commit(advanceVote(g))}>
          {t('mafia.game.vote.apply')}
        </Button>
        <Button kind="ghost" block onClick={() => setI(pool.length - 1)}>
          {t('mafia.game.vote.prevCandidate')}
        </Button>
      </div>
    </div>
  );
}

function AlibiLine() {
  useEffect(() => {
    if (speaks()) void queue(['vote_alibi']);
  }, []);
  return <p class="mg-kicker">{t('mafia.game.vote.alibi')}</p>;
}

/* ─────────────────────────── End ─────────────────────────── */

export function End({ g }: { g: MafiaGame }) {
  const w = g.winner ?? 'draw';
  useLines([`win_${w === 'suicide' ? 'suicide' : w}` as VoiceId, 'end_roles'], `end-${g.id}`);
  const again = () => {
    clearUndo();
    try {
      startGame();
    } catch {
      navigate({ name: 'mafia/setup' });
    }
  };
  return (
    <div class="mg-stage mg-end">
      <header class="mg-paper">
        <p class="mg-paper__kicker">{t('mafia.game.end.kicker')}</p>
        <h2 class="mg-paper__head">{t(`mafia.game.end.${w}`)}</h2>
      </header>
      {g.suicideWon !== null && w !== 'suicide' && <p class="mg-note">{t('mafia.game.end.suicideToo', { name: g.players[g.suicideWon]!.name })}</p>}
      <ul class="mg-deadlist mg-deadlist--all">
        {g.players.map((p, i) => (
          <li key={i} class={['mg-dead', !p.alive && 'is-out'].filter(Boolean).join(' ')}>
            {artUrl(p.role, true) && <img class="mg-dead__art" src={artUrl(p.role, true)} alt="" />}
            <span class="mg-dead__name">{p.name}</span>
            <span class="mg-dead__role">{t(`mafia.roles.${p.role}.name`)}</span>
          </li>
        ))}
      </ul>
      <div class="mg-actions">
        <Button kind="primary" size="lg" block onClick={again}>
          {t('mafia.game.end.again')}
        </Button>
        <Button kind="ghost" block onClick={() => resetTo({ name: 'mafia/home' })}>
          {t('mafia.game.end.home')}
        </Button>
      </div>
    </div>
  );
}
