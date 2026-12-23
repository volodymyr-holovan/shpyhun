/** The room before a game: the code, who is here, the game said in clauses. The admin's setup is the room's. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { MafiaOnline } from '../store';
import { NIGHT_SECONDS, ONLINE_MIN, type MafiaView, type VoiceWhere } from '../logic';
import type { Member } from '../../../../core/net/store';
import { Choice, Say, Segmented, Sheet } from '../../../../core/ui/components';
import { NextButton } from '../../../../core/ui/deal';
import { t, tn } from '../../../../core/i18n';
import { Band, CodeBlock, NameSheet, PeopleList, PersonSheet } from '../../../../core/screens/online/Shared';
import { setup } from '../../state/store';
import { Done, MafiaSheet, mafiaInWords, roleList, RolesSheet, TimerSheet, VariantsSheet } from '../../screens/Setup';

const VOICE_WHERE: readonly VoiceWhere[] = ['all', 'admin', 'off'];
const VOICE_SAID = { all: 'mafia.online.voice.saidAll', admin: 'mafia.online.voice.saidAdmin', off: 'mafia.online.voice.saidOff' } as const;
/** Everybody in the room reads the roles here, so all of them are named. */
const ALL = 99;

type LobbySheet = 'mafia' | 'roles' | 'timer' | 'rules' | 'night' | 'voice';

export function Lobby({ m, v, onLeave, onConn }: { m: MafiaOnline; v: MafiaView; onLeave: () => void; onConn: () => void }) {
  const net = m.net;
  const admin = net.amAdmin.value;
  const n = net.members.value.length;
  const table = Math.max(ONLINE_MIN, n);
  const [person, setPerson] = useState<Member | null>(null);
  const [nameOpen, setNameOpen] = useState(false);
  const [sheet, setSheet] = useState<null | LobbySheet>(null);
  const open = (x: LobbySheet) => (admin ? () => setSheet(x) : undefined);
  const close = () => setSheet(null);

  // The admin's own Mafia setup is the room's settings: every change is pushed.
  const s = setup.value;
  const night = m.nightSec.value;
  const voice = m.voice.value;
  // A reloaded admin phone starts from the room's own choices, so it never pushes defaults over them.
  useEffect(() => {
    const st = net.room.value?.game.settings;
    if (st) {
      m.voice.value = st.voice;
      m.nightSec.value = st.nightSec;
    }
  }, []);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (admin) m.pushSettings();
  }, [s, night, voice, admin, n]);

  const st = v.settings;
  const l = v.lineup;
  // Two questions a night at a big table: 45 s is too short (TalkBack users; concept §3).
  const tooShort = n > 12 && !!l && l.roles.some((r) => r === 'don' || r === 'journalist' || r === 'cupid');
  useEffect(() => {
    if (tooShort && night === 45) m.nightSec.value = 60;
  }, [tooShort, night]);
  const extra = l?.active.filter((r) => r !== 'maniac') ?? [];
  const minutes = st ? Math.round(st.rules.daySeconds / 60) : 0;
  const usual = !!st && !st.rules.firstNightKill && !st.rules.closed && st.rules.lastWord;

  return (
    <div class="play online-lobby">
      <Band shell={m.shell} meta={t('core.online.room')} onBack={onLeave} onConn={onConn} />
      <div class="online__body">
        <CodeBlock shell={m.shell} game="mafia" invite={t('mafia.online.shareText', { code: net.code.value ?? '' })} />
        <PeopleList shell={m.shell} admin={admin} onMe={() => setNameOpen(true)} onPerson={setPerson} />
        {st && l && (
          <div class="says">
            <Say text={t('mafia.setup.sayMafia')} value={mafiaInWords(l.mafia, l.active.includes('maniac'))} onClick={open('mafia')} />
            <Say
              text={t('mafia.setup.sayRoles')}
              value={extra.length ? roleList(extra, ALL) : t('mafia.setup.sayNoRolesValue')}
              note={l.skipped.length ? t('mafia.setup.skipped', { names: roleList(l.skipped.map((x) => x.role), ALL) }) : undefined}
              onClick={open('roles')}
            />
            <Say text={t('mafia.setup.sayTimer')} value={minutes > 0 ? tn('core.units.minutes', minutes) : t('mafia.setup.sayNoTimerValue')} onClick={open('timer')} />
            <Say text={t('mafia.online.lobby.sayNight')} value={t('mafia.online.lobby.nightSeconds', { n: st.nightSec })} onClick={open('night')} />
            <Say text={t(st.voice === 'off' ? 'mafia.online.lobby.sayNoVoice' : 'mafia.online.lobby.sayVoice')} value={t(VOICE_SAID[st.voice])} onClick={open('voice')} />
            {st.rules.firstNightKill && <Say text={t('mafia.setup.sayFirstNight')} value={t('mafia.setup.sayFirstNightValue')} onClick={open('rules')} />}
            {st.rules.closed && <Say text={t('mafia.setup.sayClosed')} value={t('mafia.setup.sayClosedValue')} onClick={open('rules')} />}
            {!st.rules.lastWord && <Say text={t('mafia.setup.sayNoLastWord')} value={t('mafia.setup.sayNoLastWordValue')} onClick={open('rules')} />}
            {usual && <Say text={t('mafia.setup.sayRules')} value={t('mafia.setup.sayRulesValue')} onClick={open('rules')} />}
          </div>
        )}
        <p class="note mo-holders">{t('mafia.online.lobby.holders')}</p>
      </div>
      <div class="dock">
        {v.outdated.length > 0 ? (
          <p class="note online__wait">{t('mafia.online.lobby.outdated', { names: v.outdated.join(', ') })}</p>
        ) : !admin ? (
          <p class="note online__wait">{t('core.online.waitingAdmin')}</p>
        ) : m.canDeal.value ? (
          // Where «Ще гра» was a moment ago.
          <NextButton onTap={() => m.deal()}>{t('mafia.setup.deal')}</NextButton>
        ) : (
          <p class="note online__wait">{n < ONLINE_MIN ? t('mafia.online.lobby.needPlayers', { min: ONLINE_MIN }) : t('mafia.online.lobby.connecting')}</p>
        )}
      </div>

      <MafiaSheet s={s} n={table} open={sheet === 'mafia'} onClose={close} />
      <RolesSheet s={s} n={table} open={sheet === 'roles'} onClose={close} />
      <TimerSheet s={s} n={table} open={sheet === 'timer'} onClose={close} />
      <VariantsSheet s={s} open={sheet === 'rules'} onClose={close} />
      <Sheet open={sheet === 'night'} onClose={close} title={t('mafia.online.lobby.nightTitle')} footer={<Done onClose={close} />}>
        <Segmented
          label={t('mafia.online.lobby.nightTitle')}
          value={night}
          onChange={(sec) => (m.nightSec.value = sec)}
          options={NIGHT_SECONDS.filter((sec) => !(sec === 45 && tooShort)).map((sec) => ({ value: sec, label: t('mafia.online.lobby.nightShort', { n: sec }) }))}
        />
        <p class="block__hint">{t('mafia.online.lobby.nightHint')}</p>
      </Sheet>
      <Sheet open={sheet === 'voice'} onClose={close} title={t('mafia.online.voice.title')} footer={<Done onClose={close} />}>
        <div class="choices" role="radiogroup" aria-label={t('mafia.online.voice.title')}>
          {VOICE_WHERE.map((w) => (
            <Choice key={w} on={voice === w} title={t(`mafia.online.voice.${w}`)} onPick={() => (m.voice.value = w)} />
          ))}
        </div>
      </Sheet>
      <PersonSheet shell={m.shell} member={person} onClose={() => setPerson(null)} />
      <NameSheet shell={m.shell} open={nameOpen} onClose={() => setNameOpen(false)} doneLabel={t('mafia.setup.done')} />
    </div>
  );
}
