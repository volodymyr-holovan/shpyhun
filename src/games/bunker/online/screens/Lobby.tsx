/** The online lobby of «Бункер»: the code, who is here, the admin's settings, «Далі» (docs/concepts/09-bunker.md §3.2). */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Member } from '../../../../core/net/store';
import { Button, Row, Segmented, Sheet, toast } from '../../../../core/ui/components';
import { Icon } from '../../../../core/ui/icons';
import { copyText, shareText } from '../../../../core/platform/platform';
import { Band, NameSheet, PersonSheet, SEP } from '../../../../core/screens/online/Shared';
import { t, tn, type TextKey } from '../../../../core/i18n';
import { defaultPlan, MIN_PLAYERS, type PlanKind } from '../../logic/rules';
import { planFor, setup } from '../../state/store';
import { ModulesSheet, PlanSheet, TimersSheet, timersValue } from '../../screens/Setup';
import { RecordCard, seatNo } from '../../screens/game/parts';
import { ONLINE_MAX, ONLINE_MIN, type BunkerView } from '../logic';
import type { BunkerOnline, VoteMode } from '../store';
import { StepButton } from './common';

const planLabel = (kind: PlanKind) => (kind === 'quick' ? t('bunker.setup.planValueQuick') : t('bunker.setup.planValueFull'));

export function Lobby({ b, v, onLeave, onConn }: { b: BunkerOnline; v: BunkerView; onLeave: () => void; onConn: () => void }) {
  const net = b.net;
  const code = net.code.value ?? '';
  const admin = net.amAdmin.value;
  const members = net.members.value;
  const n = members.length;
  const [sheet, setSheet] = useState<null | 'plan' | 'timers' | 'vote' | 'modules'>(null);
  const [person, setPerson] = useState<Member | null>(null);
  const [nameOpen, setNameOpen] = useState(false);

  // A reloaded admin phone starts from the room's own ballot, so it never pushes the default over it.
  useEffect(() => {
    const s = net.room.value?.game.settings;
    if (s) b.voteMode.value = s.vote;
  }, []);
  // The admin's Bunker setup is the room's settings: push every change.
  const mode = b.voteMode.value;
  const { plan, speech, discussion } = setup.value;
  const now = JSON.stringify([plan, speech, discussion, mode, b.modules.value]);
  const pushed = useRef('');
  useEffect(() => {
    if (admin && pushed.current && pushed.current !== now) b.pushSettings();
    pushed.current = now;
  }, [now, admin]);

  const share = () => {
    void shareText(t('core.online.share'), t('bunker.online.shareText', { code })).then((r) => {
      if (r === 'copied') toast(t('core.online.copied'));
    });
  };
  const copy = () => {
    void copyText(code).then((ok) => ok && toast(t('core.online.copied')));
  };
  const s = v.settings;
  const short = b.short.value[0];
  const summary = s
    ? [
        planLabel(s.plan === 'auto' ? defaultPlan(Math.max(MIN_PLAYERS, n)) : s.plan),
        s.vote === 'secret' ? t('bunker.online.lobby.secretShort') : t('bunker.online.lobby.openShort'),
        timersValue(s.speech, s.discussion),
        s.modules,
      ].join(SEP)
    : '';

  return (
    <div class="stage online-lobby bko-lobby">
      <Band shell={b.shell} meta={t('bunker.online.lobby.title')} onBack={onLeave} onConn={onConn} />
      <div class="online__body">
        <RecordCard head={t('core.online.codeLabel')} kind="public" class="online-codecard bko-panel">
          <p class="online-code-hero" aria-label={t('core.online.codeLabel')}>
            {code}
          </p>
          <div class="online-codecard__acts">
            <button type="button" class="chip" onClick={copy}>
              <Icon name="copy" />
              {t('core.online.copy')}
            </button>
            <button type="button" class="chip" onClick={share}>
              <Icon name="share" />
              {t('core.online.share')}
            </button>
          </div>
        </RecordCard>

        <p class="field-label online__head">{t('core.online.game')}</p>
        {admin ? (
          <div class="online__rows">
            <Row label={t('bunker.setup.plan')} value={planLabel(planFor(n))} onClick={() => setSheet('plan')} />
            <Row label={t('bunker.online.lobby.ballot')} value={mode === 'secret' ? t('bunker.online.lobby.secret') : t('bunker.online.lobby.open')} onClick={() => setSheet('vote')} />
            <Row label={t('bunker.setup.timers')} value={timersValue(speech, discussion)} onClick={() => setSheet('timers')} />
            <Row label={t('bunker.setup.modules')} value={b.modules.value} onClick={() => setSheet('modules')} />
          </div>
        ) : (
          <p class="online__summary">{summary}</p>
        )}

        <p class="field-label online__head online__head--row">
          <span>{t('core.online.players')}</span>
          <span>{n}</span>
        </p>
        <People b={b} members={members} disabled={(m) => !m.me && !admin} onPick={(m) => (m.me ? setNameOpen(true) : setPerson(m))} />
      </div>
      <div class="dock">
        {!admin ? (
          <p class="note online__wait">{t('core.online.waitingAdmin')}</p>
        ) : b.canDeal.value ? (
          <StepButton v={v} label={t('bunker.setup.next')} run={() => void (b.deal() || toast(t('bunker.setup.dealFailed')))}>
            <span class="btn__count">{tn('core.units.player', n)}</span>
          </StepButton>
        ) : (
          <p class="note online__wait">
            {short ? t('bunker.modules.shortfall', { cat: t(`bunker.cats.${short.cat}` as TextKey), have: short.have, need: short.need }) : t('bunker.online.lobby.needPlayers', { min: ONLINE_MIN, max: ONLINE_MAX })}
          </p>
        )}
      </div>

      <PlanSheet open={sheet === 'plan'} onClose={() => setSheet(null)} count={n} />
      <TimersSheet open={sheet === 'timers'} onClose={() => setSheet(null)} />
      <ModulesSheet open={sheet === 'modules'} onClose={() => setSheet(null)} />
      <Sheet
        open={sheet === 'vote'}
        onClose={() => setSheet(null)}
        title={t('bunker.online.lobby.ballot')}
        footer={
          <Button kind="primary" block onClick={() => setSheet(null)}>
            {t('bunker.setup.done')}
          </Button>
        }
      >
        <Segmented<VoteMode>
          label={t('bunker.online.lobby.ballot')}
          value={mode}
          onChange={(x) => (b.voteMode.value = x)}
          options={[
            { value: 'secret', label: t('bunker.online.lobby.secret') },
            { value: 'open', label: t('bunker.online.lobby.open') },
          ]}
        />
        <p class="bk-note bk-sheet-note">{mode === 'secret' ? t('bunker.online.lobby.secretHint') : t('bunker.online.lobby.openHint')}</p>
      </Sheet>
      <PersonSheet shell={b.shell} member={person} onClose={() => setPerson(null)} />
      <NameSheet shell={b.shell} open={nameOpen} onClose={() => setNameOpen(false)} doneLabel={t('bunker.setup.done')} />
    </div>
  );
}

/** Who is in the room; in a game each with their seat number. */
export function People({ b, members, v, disabled, onPick }: { b: BunkerOnline; members: Member[]; v?: BunkerView; disabled?: (m: Member) => boolean; onPick: (m: Member) => void }) {
  return (
    <ul class="people">
      {members.map((m) => {
        const marks = [m.me && t('core.online.youMark'), m.admin && t('core.online.adminMark'), m.acting && t('core.online.actingMark')].filter(Boolean).join(SEP);
        const seat = v?.seats.find((x) => x.pid === m.pid)?.seat;
        return (
          <li key={m.pid} class={`people__row people__row--${m.presence}`}>
            <button type="button" class="people__btn" disabled={disabled?.(m)} onClick={() => onPick(m)}>
              <span class="people__name" dir="auto">
                {seat === undefined ? b.shell.nameOf(m.pid) : `${seatNo(seat)}${SEP}${b.shell.nameOf(m.pid)}`}
                {marks && <small>{marks}</small>}
              </span>
              <span class="people__presence">{t(`core.online.presence.${m.presence}`)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
