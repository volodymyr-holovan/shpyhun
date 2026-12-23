/** What everybody in the room sees after the night: the news, the last words, the day, the vote, the end. */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { MafiaOnline } from '../store';
import { NOBODY, NOT_VOTING, NO_BALLOT, OFFLINE, type ClosedVote, type MafiaSlice, type MafiaView } from '../logic';
import { Button, Dialog, FitText } from '../../../../core/ui/components';
import { GuardedButton, NextButton, RevealPad } from '../../../../core/ui/deal';
import { formatClock } from '../../../../core/ui/clock';
import { useClockSounds } from '../../../../core/ui/device';
import { t, tn } from '../../../../core/i18n';
import { Town, Winners } from '../../drawings';
import { RoleCover } from '../../screens/game/Card';
import { Gone, LONG_MS } from '../../screens/game/Day';
import { PersonRow } from '../../screens/game/Table';
import { AdminNext } from './Admin';
import { hideArmsAt, useOwnReveal } from './Own';
import { resultLines, seatName } from './said';

export interface StepProps {
  m: MafiaOnline;
  v: MafiaView;
  slice: MafiaSlice | null;
  band: ComponentChildren;
}

export const lights = (v: MafiaView): boolean[] => v.seats.map((s) => s.alive);

/** The step's clock in room time, the same on every phone. By day the admin has its buttons beside it. */
export function Clock({ v, m }: { v: MafiaView; m?: MafiaOnline }) {
  const tm = v.timer;
  if (!tm) return null;
  const over = tm.left <= 0;
  return (
    <section class={['timer', !tm.running && !over && 'is-paused', tm.left >= LONG_MS && 'timer--long'].filter(Boolean).join(' ')} role="timer" aria-live="off">
      <p class="timer__digits">{formatClock(tm.left)}</p>
      {m && (
        <div class="timer__controls">
          {!over && (
            <button type="button" class="chip" onClick={() => (tm.running ? m.pause() : m.resume())}>
              {tm.running ? t('mafia.game.day.pause') : t('mafia.game.day.resume')}
            </button>
          )}
          <button type="button" class="chip" aria-label={t('mafia.game.day.addMinuteAria')} onClick={() => m.minute()}>
            {t('mafia.game.day.addMinute')}
          </button>
        </div>
      )}
    </section>
  );
}

/** Who voted for whom: every ballot of a closed vote is public, like a raised hand. */
function Ballots({ v, last }: { v: MafiaView; last: ClosedVote }) {
  const by = new Map<number, number[]>();
  const away: number[] = [];
  last.ballots.forEach((b, seat) => {
    if (b === NOT_VOTING) return;
    if (b === OFFLINE) away.push(seat);
    else {
      const to = b === NO_BALLOT ? NOBODY : b;
      by.set(to, [...(by.get(to) ?? []), seat]);
    }
  });
  const names = (seats: readonly number[]) => seats.map((s) => seatName(v, s)).join(', ');
  const rows = [...by].sort((a, b) => Number(a[0] === NOBODY) - Number(b[0] === NOBODY) || b[1].length - a[1].length);
  return (
    <section class="mo-ballots">
      <h2>{t('mafia.online.vote.ballots')}</h2>
      <ul>
        {rows.map(([to, from]) => (
          <li key={to}>
            <b dir="auto">{to === NOBODY ? t('mafia.game.vote.nobody') : seatName(v, to)}</b>
            <b>{from.length}</b>
            <span dir="auto">{names(from)}</span>
          </li>
        ))}
      </ul>
      {away.length > 0 && <p class="note">{t('mafia.online.vote.offline', { names: names(away) })}</p>}
    </section>
  );
}

/** The seconds a step has left, when the next one comes by itself. */
const Wait = ({ v }: { v: MafiaView }) =>
  v.timer && <p class="note online__wait">{v.timer.running ? t('mafia.online.morning.toNight', { n: Math.ceil(v.timer.left / 1000) }) : t('mafia.online.paused')}</p>;

/**
 * The morning opens with what the own night has shown: the same cover for the same seconds on every living
 * phone, because everybody has just lowered theirs. Whoever misses it finds a check on the own card.
 */
function Result({ v, slice, band }: { v: MafiaView; slice: MafiaSlice; band: ComponentChildren }) {
  const r = useOwnReveal();
  return (
    <div class="play mo-night">
      {band}
      {r.shown ? (
        <section class="role-card mo-form mo-form--result">
          <h1 class="mg-ask mo-result" dir="auto">
            {resultLines(v, slice).join('\n')}
          </h1>
          <p class="note mg-pad">{t('mafia.online.result.lead')}</p>
        </section>
      ) : (
        <div class="deal__stage">
          <RoleCover who={t('mafia.online.result.cover')} hint={t('mafia.online.card.hint')} lit={lights(v)} />
        </div>
      )}
      <div class="deal__controls">
        {r.shown ? (
          <GuardedButton armAt={hideArmsAt(r)} class="btn btn--primary btn--block" onTap={r.hide}>
            {t('mafia.game.recheck.hide')}
          </GuardedButton>
        ) : (
          <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} word={t('mafia.online.result.open')} />
        )}
      </div>
    </div>
  );
}

export function News({ m, v, slice, band }: StepProps) {
  if (v.report === 'dawn' && v.panelUntil !== null && m.now.value < v.panelUntil && v.meAlive && slice?.res?.length) return <Result v={v} slice={slice} band={band} />;
  const vote = v.report === 'vote';
  const dead = v.dead;
  const ballots = vote && v.last;
  const head = dead.length === 0 ? t(vote ? 'mafia.game.morning.nobodyOut' : 'mafia.game.morning.nobodyDied') : !vote ? t(dead.length > 1 ? 'mafia.game.morning.diedMany' : 'mafia.game.morning.died') : t(dead.length > 1 ? 'mafia.game.morning.outMany' : 'mafia.game.morning.out');
  return (
    <div class={['play mg-morning mo-news', dead.length === 0 ? !ballots && 'mg-morning--none' : dead.length === 1 && !ballots ? 'mg-morning--one' : 'mg-morning--some'].filter(Boolean).join(' ')}>
      {band}
      <div class="mg-body">
        <h1 class="big">{head}</h1>
        {dead.length > 0 && (
          <ul class={dead.length === 1 && !ballots ? 'mg-gones mg-gones--one' : 'mg-gones'}>
            {dead.map((s) => (
              <Gone key={s} name={seatName(v, s)} role={v.seats[s]?.role ?? null} />
            ))}
          </ul>
        )}
        {vote && v.suicideWon !== null && dead.includes(v.suicideWon) && (
          <p class="note mg-pad">
            {t('mafia.game.morning.suicideWon')} {t('mafia.game.morning.goesOn')}
          </p>
        )}
        {ballots && <Ballots v={v} last={ballots} />}
      </div>
      {dead.length !== 1 && !ballots && <Town lit={lights(v)} />}
      <div class="dock">
        {vote && <Wait v={v} />}
        {m.net.amAdmin.value && <AdminNext m={m} v={v} />}
      </div>
    </div>
  );
}

export function Kamikaze({ m, v, band }: StepProps) {
  const mine = v.kamikaze === v.mySeat;
  const [sel, setSel] = useState<number | null>(null);
  const title = mine ? t('mafia.online.morning.kamikazeMine') : t('mafia.online.morning.kamikazeOther', { name: seatName(v, v.kamikaze) });
  return (
    <div class="play mg-day">
      {band}
      <div class="mg-body">
        <Clock v={v} />
        <h1 class="big">{title}</h1>
        {mine && (
          <div class="mg-picks" role="radiogroup" aria-label={title}>
            {v.seats
              .filter((s) => s.alive)
              .map((s) => (
                <button key={s.seat} type="button" role="radio" aria-checked={sel === s.seat} class={sel === s.seat ? 'pick is-on' : 'pick'} onClick={() => setSel(s.seat)} dir="auto">
                  {s.name}
                </button>
              ))}
          </div>
        )}
      </div>
      <div class="dock">
        {m.net.amAdmin.value && <AdminNext m={m} v={v} />}
        {mine && (
          <Button kind="primary" size="lg" block disabled={sel === null} onClick={() => sel !== null && m.kamikaze(sel)}>
            {sel === null ? t('mafia.game.morning.kamikazeConfirm') : t('mafia.game.morning.kamikazeTake', { name: seatName(v, sel) })}
          </Button>
        )}
      </div>
    </div>
  );
}

/** Half a minute for one player: the last word, or a defence between two votes. */
export function Speech({ m, v, band }: StepProps) {
  const defence = v.phase === 'defence';
  return (
    <div class="play mg-speech">
      {band}
      <div class={defence ? 'mg-body' : 'mg-mid'}>
        <Clock v={v} />
        <div class="mg-speech__who">
          {v.speaking ? (
            <h1 class="big">{t(defence ? 'mafia.online.defenceMine' : 'mafia.online.lastWordMine')}</h1>
          ) : (
            <>
              <h1 class="mg-name">
                <FitText text={seatName(v, v.speaker)} max={defence ? 48 : 72} min={30} />
              </h1>
              <p class="lead">{t(defence ? 'mafia.game.vote.defence' : 'mafia.game.morning.lastWord')}</p>
            </>
          )}
        </div>
        {defence && v.last && <Ballots v={v} last={v.last} />}
      </div>
      <div class="dock">
        {v.speaking ? (
          <NextButton key={v.step} onTap={() => m.next()}>
            {t('mafia.game.morning.next')}
          </NextButton>
        ) : (
          m.net.amAdmin.value && <AdminNext m={m} v={v} />
        )}
      </div>
    </div>
  );
}

/** The talk. A tap puts somebody up for the vote, another tap takes it back; who did it is never shown. */
export function Day({ m, v, slice, band }: StepProps) {
  const admin = m.net.amAdmin.value;
  const mine = slice?.mine?.[0];
  useClockSounds(v.timer?.left ?? 1, !!v.timer?.running);
  return (
    <div class="play mg-day mo-day">
      {band}
      <div class="mg-body">
        <Clock v={v} m={admin ? m : undefined} />
        <div>
          <h1 class="big">{v.meAlive ? t('mafia.online.day.title') : t('mafia.game.day.question')}</h1>
          <p class="lead" dir="auto">
            {v.meAlive ? t('mafia.online.day.lead') : v.noms.length ? t('mafia.online.day.nominees', { names: v.noms.map((s) => seatName(v, s)).join(', ') }) : t('mafia.online.day.noNominees')}
          </p>
        </div>
        {v.meAlive && (
          <div class="mg-picks" role="group" aria-label={t('mafia.online.day.title')}>
            {v.seats
              .filter((s) => s.alive)
              .map((s) => (
                <button
                  key={s.seat}
                  type="button"
                  aria-pressed={mine === s.seat}
                  class={mine === s.seat ? 'pick is-on' : 'pick'}
                  disabled={s.me}
                  onClick={() => (mine === s.seat ? m.withdraw() : m.nominate(s.seat))}
                  dir="auto"
                >
                  {s.name}
                  {v.noms.includes(s.seat) && <small>{t('mafia.online.day.named')}</small>}
                </button>
              ))}
          </div>
        )}
      </div>
      {!v.meAlive && <Town lit={lights(v)} />}
      <div class="dock">
        {admin && <AdminNext m={m} v={v} primary />}
      </div>
    </div>
  );
}

export function VoteStep({ m, v, slice, band }: StepProps) {
  const vote = v.vote!;
  const mine = slice?.mine?.[0];
  const [ask, setAsk] = useState(false);
  const offline = v.seats.filter((s) => s.alive && m.net.members.value.find((x) => x.pid === s.pid)?.presence === 'offline').length;
  const title = t(vote.round === 2 ? 'mafia.game.vote.revote' : 'mafia.game.vote.title');
  const pick = (to: number, label: string, alibi = false) => (
    <button key={to} type="button" role="radio" aria-checked={mine === to} disabled={alibi || !v.meAlive} class={mine === to ? 'pick is-on' : 'pick'} onClick={() => m.ballot(to)} dir="auto">
      {label}
      {alibi && <small>{t('mafia.game.vote.alibiMark')}</small>}
    </button>
  );
  return (
    <div class="play mo-vote">
      {band}
      <div class="mg-body">
        <h1 class="big">{title}</h1>
        <div class="mg-picks" role="radiogroup" aria-label={title}>
          {vote.pool.map((s) => pick(s, seatName(v, s), s === vote.alibi))}
          {pick(NOBODY, t('mafia.game.vote.nobody'))}
        </div>
        <div class="mg-pad">
          <p class="mo-vote__count" aria-live="polite">
            {t('mafia.online.vote.cast', { n: vote.cast, total: vote.total })}
          </p>
          {v.meAlive && <p class="note">{t('mafia.online.vote.change')}</p>}
        </div>
      </div>
      <div class="dock">
        {m.net.amAdmin.value && (
          <NextButton key={v.step} kind={vote.cast >= vote.total - offline ? 'primary' : 'secondary'} onTap={() => (offline > 0 ? setAsk(true) : m.closeVote())}>
            {t('mafia.online.vote.close')}
          </NextButton>
        )}
      </div>
      <Dialog
        open={ask}
        title={t('mafia.online.vote.closeMissingTitle')}
        onClose={() => setAsk(false)}
        actions={[
          {
            label: t('mafia.online.vote.close'),
            kind: 'primary',
            onClick: () => {
              setAsk(false);
              m.closeVote();
            },
          },
          { label: t('core.common.cancel'), kind: 'secondary', onClick: () => setAsk(false) },
        ]}
      >
        <p>{tn('mafia.online.vote.closeMissing', offline)}</p>
      </Dialog>
    </div>
  );
}

export function End({ m, v, band, onLeave }: StepProps & { onLeave: () => void }) {
  const w = v.winner;
  return (
    <div class="play mg-end">
      {band}
      <div class="mg-end__scroll">
        <h1 class="big mg-end__title">{w ? t(`mafia.game.end.${w}`) : t('mafia.online.stopped')}</h1>
        <Winners who={w ?? 'draw'} />
        <div class="mg-end__roles">
          {v.suicideWon !== null && <p class="mg-end__also">{t('mafia.game.end.suicideToo', { name: seatName(v, v.suicideWon) })}</p>}
          <ul class={v.seats.length > 6 ? 'mg-people mg-people--two' : 'mg-people'}>
            {v.seats.map((s) => (
              <PersonRow key={s.seat} name={s.name} role={s.role} alive={s.alive} />
            ))}
          </ul>
          {v.last && <Ballots v={v} last={v.last} />}
        </div>
      </div>
      <div class="dock">
        {!m.net.amAdmin.value && <p class="note online__wait">{t('core.online.waitingAdmin')}</p>}
        <Button block onClick={onLeave}>
          {t('core.online.leave')}
        </Button>
        {m.net.amAdmin.value && <NextButton onTap={() => m.again()}>{t('mafia.game.end.again')}</NextButton>}
      </div>
    </div>
  );
}
