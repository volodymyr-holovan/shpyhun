/**
 * «Мафія» setup. The number of players is the only thing asked; the rest is said, one clause to a
 * line, and a line opens its sheet. «Роздати ролі» is always one tap away.
 */
import { useState } from 'preact/hooks';
import { BottomBar, Button, Choice, Say, Screen, Segmented, Sheet, Stepper, Toggle, TopBar, toast } from '../../../core/ui/components';
import { NextButton } from '../../../core/ui/deal';
import { PeopleCount, PeopleSheet, type PeopleProps } from '../../../core/ui/people';
import { Ways } from '../../../core/ui/ways';
import { navigate } from '../../../core/ui/nav';
import { inSentence, t, tn, type TextKey } from '../../../core/i18n';
import { daySecondsFor, patchSetup, players, setCount, setHost, setup, SetupError, startGame, table, TIMER_AUTO, toggleRole, type MafiaSetup } from '../state/store';
import { autoDayMinutes, COMFORT_PLAYERS, lineup, mafiaFor, maxMafia, MAX_PLAYERS, MIN_PLAYERS, type Unavailable } from '../logic/setup';
import { OPTIONAL_ROLES, type RoleId } from '../logic/roles';
import { artUrl } from '../art';

/** Above this many players a person leads better than a phone in the middle. */
const PHONE_COMFORT = 12;

const MAFIA_WORDS: Record<number, TextKey> = { 1: 'mafia.setup.mafia1', 2: 'mafia.setup.mafia2', 3: 'mafia.setup.mafia3', 4: 'mafia.setup.mafia4' };
/** «двоє мафіозі», «троє мафіозі і маніяк». */
export function mafiaInWords(n: number, maniac: boolean): string {
  const mafia = MAFIA_WORDS[n] ? t(MAFIA_WORDS[n]!) : t('mafia.setup.mafiaMany', { n });
  return maniac ? t('mafia.setup.andManiac', { mafia }) : mafia;
}

/** Role or player names: a few of them, and how many more. */
export function listSome(names: readonly string[], show: number): string {
  // One more name is as long as «та ще 1».
  const cut = names.length > show + 1;
  const head = (cut ? names.slice(0, show) : names).join(t('mafia.setup.listJoin'));
  return cut ? t('mafia.setup.listMore', { names: head, n: names.length - show }) : head;
}

export const roleList = (roles: readonly RoleId[], show = 3): string => listSome(roles.map((r) => inSentence(t(`mafia.roles.${r}.name`))), show);

export function whyText(w: Unavailable, n: number): string {
  switch (w.why) {
    case 'players':
      return t('mafia.setup.why.players', { min: w.min });
    case 'tooMany':
      return t('mafia.setup.why.tooMany', { n });
    default:
      return t(`mafia.setup.why.${w.why}`);
  }
}

function peopleProps(): PeopleProps {
  return {
    useNames: setup.value.useNames,
    onUseNames: (useNames) => patchSetup({ useNames }),
    count: players.value.length,
    min: MIN_PLAYERS,
    max: MAX_PLAYERS,
    onCount: setCount,
  };
}

/** Who plays: for the setup, the ⋯ menu and the ending. */
export function PlayersSheet({ open, onClose, action }: { open: boolean; onClose: () => void; action?: { label: string; onClick: () => void } }) {
  return <PeopleSheet {...peopleProps()} open={open} onClose={onClose} action={action} note={setup.value.host === 'host' ? t('mafia.setup.hostNotCounted') : undefined} />;
}

type SetupSheet = 'names' | 'mafia' | 'roles' | 'host' | 'timer' | 'rules';

export function SetupScreen() {
  const s = setup.value;
  const present = players.value.length;
  const n = Math.max(MIN_PLAYERS, present);
  const l = table.value;
  const [sheet, setSheet] = useState<null | SetupSheet>(null);
  const open = (x: SetupSheet) => () => setSheet(x);
  const close = () => setSheet(null);

  const extra = l.active.filter((r) => r !== 'maniac');
  const maniac = l.active.includes('maniac');
  const minutes = Math.round(daySecondsFor(s, n) / 60);
  const r = s.rules;
  const usual = !r.firstNightKill && !r.closed && r.lastWord;
  const blocker = present < MIN_PLAYERS ? t('mafia.setup.blockerFew', { n: MIN_PLAYERS }) : '';

  const deal = () => {
    try {
      startGame();
      navigate({ name: 'mafia/game' });
    } catch (e) {
      toast(e instanceof SetupError ? e.message : t('mafia.setup.startFailed'));
    }
  };

  return (
    <Screen name="setup" game="mafia">
      <TopBar title={t('mafia.setup.title')} />
      <div class="setup">
        <Ways game="mafia" />
        <PeopleCount {...peopleProps()} />
        <div class="says">
          <Say text={t('mafia.setup.sayMafia')} value={mafiaInWords(l.mafia, maniac)} note={n < COMFORT_PLAYERS ? t('mafia.setup.comfort') : undefined} onClick={open('mafia')} />
          <Say
            text={t('mafia.setup.sayRoles')}
            value={extra.length ? roleList(extra) : t('mafia.setup.sayNoRolesValue')}
            note={l.skipped.length ? t('mafia.setup.skipped', { names: roleList(l.skipped.map((x) => x.role)) }) : undefined}
            onClick={open('roles')}
          />
          {s.host === 'host' ? (
            <Say text={t('mafia.setup.sayHost')} value={t('mafia.setup.sayHostValue')} note={s.voiceHost ? t('mafia.setup.sayHostVoice') : undefined} onClick={open('host')} />
          ) : (
            <Say text={t('mafia.setup.sayPhone')} value={t('mafia.setup.sayPhoneValue')} note={n > PHONE_COMFORT ? t('mafia.setup.bigGroup') : undefined} onClick={open('host')} />
          )}
          <Say text={t('mafia.setup.sayTimer')} value={minutes > 0 ? tn('core.units.minutes', minutes) : t('mafia.setup.sayNoTimerValue')} onClick={open('timer')} />
          {r.firstNightKill && <Say text={t('mafia.setup.sayFirstNight')} value={t('mafia.setup.sayFirstNightValue')} onClick={open('rules')} />}
          {r.closed && <Say text={t('mafia.setup.sayClosed')} value={t('mafia.setup.sayClosedValue')} onClick={open('rules')} />}
          {!r.lastWord && <Say text={t('mafia.setup.sayNoLastWord')} value={t('mafia.setup.sayNoLastWordValue')} onClick={open('rules')} />}
          {usual && <Say text={t('mafia.setup.sayRules')} value={t('mafia.setup.sayRulesValue')} onClick={open('rules')} />}
          {s.useNames && present > 0 ? (
            <Say text={t('mafia.setup.sayNames')} value={listSome(players.value, 2)} onClick={open('names')} />
          ) : (
            <Say text={t('mafia.setup.sayNoNames')} value={t('mafia.setup.sayNoNamesValue')} onClick={open('names')} />
          )}
        </div>
      </div>
      <BottomBar note={blocker || undefined}>
        {/* Where «Нова гра» was a moment ago. */}
        <NextButton quick disabled={!!blocker} onTap={deal}>
          {t('mafia.setup.deal')}
        </NextButton>
      </BottomBar>

      <PlayersSheet open={sheet === 'names'} onClose={close} />
      <MafiaSheet s={s} n={n} open={sheet === 'mafia'} onClose={close} />
      <RolesSheet s={s} n={n} open={sheet === 'roles'} onClose={close} />
      <HostSheet s={s} open={sheet === 'host'} onClose={close} />
      <TimerSheet s={s} n={n} open={sheet === 'timer'} onClose={close} />
      <VariantsSheet s={s} open={sheet === 'rules'} onClose={close} />
    </Screen>
  );
}

/* ─────────────────────────── Sheets ─────────────────────────── */

export const Done = ({ onClose }: { onClose: () => void }) => (
  <Button kind="primary" block onClick={onClose}>
    {t('mafia.setup.done')}
  </Button>
);

export type SheetProps = { s: MafiaSetup; n: number; open: boolean; onClose: () => void };

export function MafiaSheet({ s, n, open, onClose }: SheetProps) {
  const seats = mafiaFor(n, s.mafia);
  const auto = mafiaFor(n, 0);
  const max = maxMafia(n);
  const maniac = lineup(n, new Set(s.roles), s.mafia).active.includes('maniac');
  return (
    <Sheet open={open} onClose={onClose} title={t('mafia.setup.mafiaTitle')} footer={<Done onClose={onClose} />}>
      <Segmented
        label={t('mafia.setup.mafiaTitle')}
        value={s.mafia === 0 ? 'auto' : 'manual'}
        onChange={(v) => patchSetup({ mafia: v === 'auto' ? 0 : auto })}
        options={[
          { value: 'auto', label: t('mafia.setup.mafiaAuto', { n: auto }) },
          { value: 'manual', label: t('mafia.setup.mafiaManual') },
        ]}
      />
      {s.mafia !== 0 && (
        <div class="block__stepper">
          <Stepper label={t('mafia.setup.mafiaStepper')} value={seats} min={1} max={max} onChange={(mafia) => patchSetup({ mafia })} />
        </div>
      )}
      {maniac ? <p class="block__hint">{t('mafia.setup.maniacSeat')}</p> : s.mafia !== 0 && seats === max && <p class="block__hint">{t('mafia.setup.mafiaMost')}</p>}
    </Sheet>
  );
}

export function RolesSheet({ s, n, open, onClose }: SheetProps) {
  const enabled = new Set(s.roles);
  const skipped = new Map(lineup(n, enabled, s.mafia).skipped.map((x) => [x.role, x.why] as const));
  return (
    <Sheet open={open} onClose={onClose} title={t('mafia.setup.rolesTitle')} footer={<Done onClose={onClose} />} wide>
      <ul class="mg-roles">
        {OPTIONAL_ROLES.map((r) => {
          const on = enabled.has(r);
          // A role that would not fit says so before it is switched on, too.
          const why = on ? skipped.get(r) : lineup(n, new Set([...s.roles, r]), s.mafia).skipped.find((x) => x.role === r)?.why;
          return (
            <li key={r} data-role={r} class={why ? 'is-waiting' : undefined}>
              <img class="mg-roles__art" src={artUrl(r, true)} alt="" loading="lazy" decoding="async" />
              <Toggle
                checked={on}
                onChange={(v) => toggleRole(r, v)}
                label={t(`mafia.roles.${r}.name`)}
                hint={why ? t('mafia.setup.notNow', { why: whyText(why, n) }) : t(`mafia.roles.${r}.short`)}
              />
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}

function HostSheet({ s, open, onClose }: Omit<SheetProps, 'n'>) {
  return (
    <Sheet open={open} onClose={onClose} title={t('mafia.setup.hostTitle')} footer={<Done onClose={onClose} />}>
      <div class="choices" role="radiogroup" aria-label={t('mafia.setup.hostTitle')}>
        <Choice on={s.host === 'host'} title={t('mafia.setup.hostHost')} hint={t('mafia.setup.hostHostHint')} onPick={() => setHost('host')} />
        <Choice on={s.host === 'phone'} title={t('mafia.setup.hostPhone')} hint={t('mafia.setup.hostPhoneHint')} onPick={() => setHost('phone')} />
      </div>
      {/* The phone alone always speaks: everybody's eyes are closed. */}
      {s.host === 'host' && <Toggle checked={s.voiceHost} onChange={(v) => patchSetup({ voiceHost: v })} label={t('mafia.setup.voice')} hint={t('mafia.setup.voiceHint')} />}
    </Sheet>
  );
}

export function TimerSheet({ s, n, open, onClose }: SheetProps) {
  const auto = autoDayMinutes(n);
  const mode = s.timer === 0 ? 'off' : s.timer === TIMER_AUTO ? 'auto' : 'manual';
  const minutes = s.timer > 0 ? Math.max(1, Math.round(s.timer / 60)) : auto;
  return (
    <Sheet open={open} onClose={onClose} title={t('mafia.setup.timerTitle')} footer={<Done onClose={onClose} />}>
      <Segmented
        label={t('mafia.setup.timerTitle')}
        value={mode}
        onChange={(v) => patchSetup({ timer: v === 'off' ? 0 : v === 'auto' ? TIMER_AUTO : minutes * 60 })}
        options={[
          { value: 'off', label: t('mafia.setup.timerOff') },
          { value: 'auto', label: t('mafia.setup.timerAuto', { n: auto }) },
          { value: 'manual', label: t('mafia.setup.timerManual') },
        ]}
      />
      {mode === 'manual' && (
        <div class="block__stepper">
          <Stepper label={t('mafia.setup.timerStepper')} value={minutes} min={1} max={30} onChange={(m) => patchSetup({ timer: m * 60 })} />
        </div>
      )}
    </Sheet>
  );
}

const VARIANTS = ['firstNightKill', 'closed', 'lastWord'] as const;

export function VariantsSheet({ s, open, onClose }: Omit<SheetProps, 'n'>) {
  return (
    <Sheet open={open} onClose={onClose} title={t('mafia.setup.rulesTitle')} footer={<Done onClose={onClose} />}>
      <div class="block--toggles">
        {VARIANTS.map((k) => (
          <Toggle key={k} checked={s.rules[k]} onChange={(v) => patchSetup({ rules: { ...s.rules, [k]: v } })} label={t(`mafia.setup.${k}`)} hint={t(`mafia.setup.${k}Hint`)} />
        ))}
      </div>
    </Sheet>
  );
}
