/** The online lobby of «Бункер»: the code, who is here, the game in clauses, «Почати гру» (docs/concepts/09-bunker.md §3.2). */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Member } from '../../../../core/net/store';
import { Button, Choice, Say, Sheet, toast } from '../../../../core/ui/components';
import { Band, CodeBlock, NameSheet, PeopleList, PersonSheet } from '../../../../core/screens/online/Shared';
import { t, type TextKey } from '../../../../core/i18n';
import { defaultPlan, isLong, MIN_PLAYERS } from '../../logic/rules';
import { setup } from '../../state/store';
import { useKept } from '../../../../core/ui/nav';
import { GameSaid, ModulesSheet, PlanSheet, TimersSheet, type SetupSheet } from '../../screens/Setup';
import { ONLINE_MAX, ONLINE_MIN, type BunkerView } from '../logic';
import type { BunkerOnline, VoteMode } from '../store';
import { StepButton } from '../../../../core/screens/online/Step';

export function Lobby({ b, v, onLeave, onConn }: { b: BunkerOnline; v: BunkerView; onLeave: () => void; onConn: () => void }) {
  const net = b.net;
  const admin = net.amAdmin.value;
  const n = net.members.value.length;
  const [sheet, setSheet] = useKept<null | SetupSheet | 'vote'>('sheet', null);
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

  const s = v.settings;
  const table = Math.max(MIN_PLAYERS, n);
  const kind = s ? (s.plan === 'auto' ? defaultPlan(table) : s.plan) : 'quick';
  const lack = b.short.value[0];
  return (
    <div class="play online-lobby">
      <Band shell={b.shell} meta={t('core.online.room')} onBack={onLeave} onConn={onConn} />
      <div class="online__body">
        <CodeBlock shell={b.shell} lobby />
        <PeopleList shell={b.shell} admin={admin} onMe={() => setNameOpen(true)} onPerson={setPerson} />
        {s && (
          <div class="says">
            <GameSaid
              kind={kind}
              long={isLong(table, kind)}
              speech={s.speech}
              discussion={s.discussion}
              sets={s.modules ? s.modules.split(t('bunker.logic.listSep')) : []}
              onOpen={admin ? setSheet : undefined}
            />
            <Say text={t('bunker.online.lobby.sayVote')} value={t(s.vote === 'secret' ? 'bunker.online.lobby.saySecret' : 'bunker.online.lobby.sayOpen')} onClick={admin ? () => setSheet('vote') : undefined} />
          </div>
        )}
      </div>
      <div class="dock">
        {!admin ? (
          <p class="note online__wait">{t('core.online.waitingAdmin')}</p>
        ) : b.canDeal.value ? (
          <StepButton step={v.step} label={t('bunker.setup.start')} run={() => void (b.deal() || toast(t('bunker.setup.dealFailed')))} />
        ) : (
          <p class="note online__wait">
            {lack ? t('bunker.setup.shortfall', { cat: t(`bunker.cats.${lack.cat}` as TextKey), have: lack.have, need: lack.need }) : t('bunker.online.lobby.needPlayers', { min: ONLINE_MIN, max: ONLINE_MAX })}
          </p>
        )}
      </div>

      <PlanSheet open={sheet === 'plan'} onClose={() => setSheet(null)} count={n} />
      <TimersSheet open={sheet === 'timers'} onClose={() => setSheet(null)} />
      <ModulesSheet open={sheet === 'modules'} onClose={() => setSheet(null)} />
      <BallotSheet open={sheet === 'vote'} mode={mode} onPick={(x) => (b.voteMode.value = x)} onClose={() => setSheet(null)} />
      <PersonSheet shell={b.shell} member={person} onClose={() => setPerson(null)} />
      <NameSheet shell={b.shell} open={nameOpen} onClose={() => setNameOpen(false)} doneLabel={t('bunker.setup.done')} />
    </div>
  );
}

function BallotSheet({ open, mode, onPick, onClose }: { open: boolean; mode: VoteMode; onPick: (m: VoteMode) => void; onClose: () => void }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('bunker.online.lobby.ballot')}
      footer={
        <Button kind="primary" block onClick={onClose}>
          {t('bunker.setup.done')}
        </Button>
      }
    >
      <div class="choices" role="radiogroup" aria-label={t('bunker.online.lobby.ballot')}>
        <Choice on={mode === 'secret'} title={t('bunker.online.lobby.secret')} hint={t('bunker.online.lobby.secretHint')} onPick={() => onPick('secret')} />
        <Choice on={mode === 'open'} title={t('bunker.online.lobby.open')} hint={t('bunker.online.lobby.openHint')} onPick={() => onPick('open')} />
      </div>
    </Sheet>
  );
}
