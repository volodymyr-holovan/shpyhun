/**
 * What everybody sees by day: who is gone, the last words, the talk with its clock. No screen here ever
 * shows a living player's role.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, FitText } from '../../../../core/ui/components';
import { NextButton } from '../../../../core/ui/deal';
import { formatClock, useNow } from '../../../../core/ui/clock';
import { haptic, primeAudio, useClockSounds } from '../../../../core/ui/device';
import { t, tn } from '../../../../core/i18n';
import { alive, dayNumber, isAlive, type MafiaGame } from '../../logic/engine';
import { addMinute, clockWaits, comeBack, goAway, isRunning, pauseClock, runClock, timeLeft } from '../../logic/clock';
import { goOn, openVote, takeAlong } from '../../logic/story';
import { commit, game, setGame } from '../../state/store';
import { artUrl } from '../../art';
import { Town } from '../../drawings';
import { queue, say, setVoiceEnabled, unlockVoice, type VoiceId } from '../../voice';
import { Rechecks } from './Card';
import { PickGrid } from './Picks';

/** The narrator speaks in this game (fixed when it was dealt). */
export const speaks = (): boolean => !!game.value?.voice;

/** Speak lines once per key when the narrator is on. */
export function useLines(ids: readonly VoiceId[], key: string): void {
  useEffect(() => {
    setVoiceEnabled(speaks());
    if (!ids.length || !speaks()) return;
    const ac = new AbortController();
    void queue(ids, ac.signal);
    return () => ac.abort();
  }, [key]);
}

export const update = (fn: (g: MafiaGame, now: number) => MafiaGame): void => {
  const cur = game.value;
  if (cur) setGame(fn(cur, Date.now()));
};
/** A step of the game, always from a tap (which lets the next clock and the narrator sound): it can be undone. */
export const step = (fn: (g: MafiaGame, now: number) => MafiaGame): void => {
  const cur = game.value;
  if (!cur) return;
  haptic(8);
  primeAudio();
  if (cur.voice) unlockVoice();
  commit(fn(cur, Date.now()));
};

/** The spoken warnings of a clock, once each: a minute, ten seconds, the end. */
function useClockVoice(left: number, running: boolean): void {
  const was = useRef(left);
  useEffect(() => {
    const before = was.current;
    was.current = left;
    if (!speaks() || (!running && left > 0) || before - left > 5000 || left >= before) return;
    const line = before > 60_000 && left <= 60_000 ? 'timer_oneMinute' : before > 10_000 && left <= 10_000 && left > 0 ? 'timer_tenSeconds' : before > 0 && left <= 0 ? 'timer_end' : null;
    if (line) void say(line);
  }, [left, running]);
}

/* ─────────────────────────── Half a minute for one player ─────────────────────────── */

const SPEECH_MS = 30_000;

/** The last word, or a defence: it starts with the tap that opened it, and «Далі» ends it at any time. */
export function Speech({ title, name, onDone, tools, day }: { title: string; name: string; onDone: () => void; tools: ComponentChildren; day: string }) {
  const [ends] = useState(() => Date.now() + SPEECH_MS);
  const now = useNow(true);
  const left = Math.max(0, ends - now);
  useClockSounds(left, left > 0);
  useClockVoice(left, left > 0);
  return (
    <div class="play mg-speech">
      <div class="band">
        <span class="band__meta">{day}</span>
        {tools}
      </div>
      <div class="mg-mid">
        <section class="timer" role="timer" aria-live="off">
          <p class="timer__digits">{formatClock(left)}</p>
        </section>
        <div class="mg-speech__who">
          <h1 class="mg-name">
            <FitText text={name} max={72} min={30} />
          </h1>
          <p class="lead">{title}</p>
        </div>
      </div>
      <div class="dock">
        <NextButton onTap={onDone}>{t('mafia.game.morning.next')}</NextButton>
      </div>
    </div>
  );
}

/* ─────────────────────────── Morning / the vote's result ─────────────────────────── */

/** One of those who are gone: the portrait and the role, unless the game keeps it secret. */
export function Gone({ name, role, hidden }: { name: string; role: MafiaGame['players'][number]['role'] | null; hidden?: boolean }) {
  return (
    <li class="mg-gone">
      {!hidden && role && <img class="mg-gone__art" src={artUrl(role)} alt="" />}
      <div class="mg-gone__text">
        <p class="mg-gone__name">
          <FitText text={name} max={56} min={20} />
        </p>
        <p class="mg-gone__role">{hidden || !role ? t('mafia.game.morning.roleHidden') : t(`mafia.roles.${role}.name`)}</p>
      </div>
    </li>
  );
}

/** Who is gone, whom the Kamikaze takes, the last words; then the day, the night, or the winner. */
export function Morning({ g, tools }: { g: MafiaGame; tools: ComponentChildren }) {
  const vote = g.report === 'vote';
  const dead = g.dead;
  const over = g.phase === 'end';
  const day = t('mafia.game.day.title', { n: dayNumber(g) });
  const [speaker, setSpeaker] = useState<number | null>(null);
  // In a closed game no role is named before the end.
  const suicide = vote && !g.rules.closed && g.suicideWon !== null && dead.includes(g.suicideWon);
  const goesOn = !over && g.kamikaze === null;

  const lines: VoiceId[] = vote
    ? [dead.length === 0 ? 'vote_out_none' : dead.length === 1 ? 'vote_out_one' : 'vote_out_many']
    : [dead.length === 0 ? 'morning_dead_none' : dead.length === 1 ? 'morning_dead_one' : 'morning_dead_many'];
  if (g.host === 'host' && !vote) lines.unshift('day_start');
  if (dead.some((s) => g.players[s]!.out?.cause === 'lover')) lines.push('morning_lovers');
  // Recorded with «Гра триває» in it: said only when it does.
  if (suicide && goesOn) lines.push('win_suicide');
  useLines(lines, `${g.id}-${g.night}-${g.report}-${dead.join(',')}-${g.kamikaze ?? ''}`);

  if (speaker !== null && speaker < dead.length)
    return (
      <Speech
        key={speaker}
        day={day}
        title={t('mafia.game.morning.lastWord')}
        name={g.players[dead[speaker]!]!.name}
        tools={tools}
        onDone={() => (speaker + 1 < dead.length ? setSpeaker(speaker + 1) : step(goOn))}
      />
    );
  if (g.kamikaze !== null) return <Kamikaze g={g} seat={g.kamikaze} day={day} tools={tools} />;

  const words = g.rules.lastWord && dead.length > 0 && !over;
  const head = dead.length === 0 ? t(vote ? 'mafia.game.morning.nobodyOut' : 'mafia.game.morning.nobodyDied') : !vote ? t(dead.length > 1 ? 'mafia.game.morning.diedMany' : 'mafia.game.morning.died') : t(dead.length > 1 ? 'mafia.game.morning.outMany' : 'mafia.game.morning.out');
  return (
    <div class={dead.length === 0 ? 'play mg-morning mg-morning--none' : dead.length === 1 ? 'play mg-morning mg-morning--one' : 'play mg-morning mg-morning--some'}>
      <div class="band">
        <span class="band__meta">{day}</span>
        {tools}
      </div>
      <div class="mg-body">
        <h1 class="big">{head}</h1>
        {dead.length > 0 && (
          <ul class={dead.length === 1 ? 'mg-gones mg-gones--one' : 'mg-gones'}>
            {dead.map((s) => (
              <Gone key={s} name={g.players[s]!.name} role={g.players[s]!.role} hidden={g.rules.closed} />
            ))}
          </ul>
        )}
        {dead.some((s) => g.players[s]!.out?.cause === 'lover') && <p class="note mg-pad">{t('mafia.game.morning.lovers')}</p>}
        {suicide && (
          <p class="note mg-pad">
            {t('mafia.game.morning.suicideWon')} {goesOn && t('mafia.game.morning.goesOn')}
          </p>
        )}
      </div>
      {dead.length !== 1 && <Town lit={g.players.map((p) => p.alive)} label={tn('mafia.game.day.living', alive(g).length)} />}
      <div class="dock">
        <NextButton
          onTap={() => {
            if (!words) return step(goOn);
            primeAudio();
            if (speaks()) void queue(['lastWord_start']);
            setSpeaker(0);
          }}
        >
          {over ? t('mafia.game.morning.toWinner') : words ? t('mafia.game.morning.lastWord') : vote ? t('mafia.game.morning.toNight') : t('mafia.game.morning.toDay')}
        </NextButton>
      </div>
    </div>
  );
}

function Kamikaze({ g, seat, day, tools }: { g: MafiaGame; seat: number; day: string; tools: ComponentChildren }) {
  // The line names the role: never in a closed game.
  useLines(g.rules.closed ? [] : ['kamikaze_trigger'], `kam-${g.id}-${seat}`);
  const [sel, setSel] = useState<number | null>(null);
  const title = t('mafia.game.morning.kamikaze', { name: g.players[seat]!.name });
  return (
    <div class="play">
      <div class="band">
        <span class="band__meta">{day}</span>
        {tools}
      </div>
      <div class="mg-body">
        <h1 class="big">{title}</h1>
        <ul class="mg-gones">
          {g.dead.map((s) => (
            <Gone key={s} name={g.players[s]!.name} role={g.players[s]!.role} hidden={g.rules.closed} />
          ))}
        </ul>
        <PickGrid g={g} sel={sel === null ? [] : [sel]} label={title} onPick={setSel} />
      </div>
      <div class="dock">
        <Button kind="primary" size="lg" block disabled={sel === null} onClick={() => sel !== null && isAlive(g, sel) && step((x) => takeAlong(x, sel))}>
          {sel === null ? t('mafia.game.morning.kamikazeConfirm') : t('mafia.game.morning.kamikazeTake', { name: g.players[sel]!.name })}
        </Button>
      </div>
    </div>
  );
}

/* ─────────────────────────── The day ─────────────────────────── */

/** The app is put away and comes back: the clock must not run out for an empty table. */
function useAway(): void {
  useEffect(() => {
    const vis = () => update(document.visibilityState === 'visible' ? comeBack : goAway);
    const hide = () => update(goAway);
    vis();
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('pagehide', hide);
    return () => {
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('pagehide', hide);
      // Left for another screen of the app. A vote has already stopped the clock itself.
      if (game.value?.phase === 'day') hide();
    };
  }, []);
}

/** From ten minutes on the clock has a digit more. */
export const LONG_MS = 600_000;

export function DayView({ g, tools }: { g: MafiaGame; tools: ComponentChildren }) {
  useLines(['discussion_start'], `day-${g.id}-${g.night}`);
  useAway();
  const c = g.clock;
  const running = isRunning(c);
  const now = useNow(running);
  const left = c ? timeLeft(c, now) : 0;
  const waits = clockWaits(g);
  const over = !!c && left <= 0;
  useClockSounds(left, running);
  useClockVoice(left, running);
  const start = () => {
    primeAudio();
    if (g.voice) unlockVoice();
    update(runClock);
  };
  return (
    <div class={['play mg-day', over && 'is-over', !c && 'mg-day--still'].filter(Boolean).join(' ')}>
      <div class="band">
        <span class="band__meta">{t('mafia.game.day.title', { n: dayNumber(g) })}</span>
        {tools}
      </div>
      <div class="mg-mid">
        {c && (
          <section class={['timer', !running && !over && 'is-paused', left >= LONG_MS && 'timer--long'].filter(Boolean).join(' ')} role="timer" aria-live="off" aria-label={t('mafia.game.day.clockLabel')}>
            <p class="timer__digits">{formatClock(left)}</p>
            {!waits && (
              <div class="timer__controls">
                {!over && (
                  <button type="button" class="chip" onClick={() => (running ? update(pauseClock) : start())}>
                    {running ? t('mafia.game.day.pause') : t('mafia.game.day.resume')}
                  </button>
                )}
                <button type="button" class="chip" aria-label={t('mafia.game.day.addMinuteAria')} onClick={() => update(addMinute)}>
                  {t('mafia.game.day.addMinute')}
                </button>
              </div>
            )}
          </section>
        )}
        <h1 class="big">{over ? t('mafia.game.day.over') : t('mafia.game.day.question')}</h1>
        <Rechecks g={g} />
      </div>
      <Town lit={g.players.map((p) => p.alive)} label={tn('mafia.game.day.living', alive(g).length)} />
      <div class="dock">
        <NextButton
          key={waits ? 'start' : 'vote'}
          onTap={() => {
            if (waits) return start();
            if (speaks()) void queue(['vote_nominate']);
            step(openVote);
          }}
        >
          {waits ? t('mafia.game.day.start') : t('mafia.game.day.vote')}
        </NextButton>
      </div>
    </div>
  );
}
