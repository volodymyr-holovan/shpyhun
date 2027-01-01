/**
 * Alias setup. The number of teams is the one big number and it has a default; the rest is said, one
 * clause to a line, and a line opens its sheet. Splitting the players is one of those lines, never a step.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { BottomBar, Button, Choice, Say, Screen, Segmented, Sheet, Stepper, Toggle, TopBar } from '../../../core/ui/components';
import { NextButton } from '../../../core/ui/deal';
import { Ways } from '../../../core/ui/ways';
import { navigate } from '../../../core/ui/nav';
import { t, tn, type TextKey } from '../../../core/i18n';
import { LEVELS, type Level } from '../content/lint';
import { HAT_SIZES, LAST_WORDS, MAX_TEAMS, MIN_TEAMS, SECONDS, TARGETS } from '../logic/engine';
import { canRedraw, TEAM_NAME_MAX } from '../logic/names';
import type { TlumachSetup } from '../logic/persist';
import { playable } from '../logic/squads';
import {
  hatFor,
  loadWords,
  maxTeams,
  movePlayer,
  newGame,
  otherNames,
  patchSetup,
  retryWords,
  seatPeople,
  setTeamCount,
  setTeamName,
  setup,
  splitPeople,
  targetFor,
  toggleLevel,
  unsplit,
  wordsState,
} from '../state/store';
import { SquadPeople } from './People';

type RuleSheet = 'mode' | 'words' | 'time' | 'target' | 'penalty' | 'last';
type SetupSheet = RuleSheet | 'teams' | 'people';
/** The ends of the text keys: sayLastAll, lastAll, lastAllHint. */
const LAST_KEYS = { all: 'All', own: 'Own', off: 'Off' } as const;

/** «Їжаки, Комети та ще 2». */
function listSome(names: readonly string[], show = 2): string {
  const head = names.slice(0, show).join(t('tlumach.setup.listJoin'));
  return names.length > show ? t('tlumach.setup.listMore', { names: head, n: names.length - show }) : head;
}

function levelsSaid(on: readonly Level[]): string {
  const [first, second, third] = LEVELS.filter((l) => on.includes(l));
  if (third) return t('tlumach.setup.words.all');
  return t(`tlumach.setup.words.${first}${second ? second[0]!.toUpperCase() + second.slice(1) : ''}` as TextKey);
}

type Rules = Omit<TlumachSetup, 'teams' | 'squads'>;

/** What the game is, a clause to a line; without `onOpen` they are only read. `between`: who plays, after the kind of the game. */
export function RulesSaid({ s, teams, onOpen, between }: { s: Rules; teams: number; onOpen?: (sheet: RuleSheet) => void; between?: ComponentChildren }) {
  const to = (sheet: RuleSheet) => onOpen && (() => onOpen(sheet));
  return (
    <>
      <Say text={t('tlumach.setup.sayMode')} value={t(s.hat ? 'tlumach.setup.sayModeHat' : 'tlumach.setup.sayModeUsual')} onClick={to('mode')} />
      {between}
      <Say text={t('tlumach.setup.sayWords')} value={levelsSaid(s.levels)} onClick={to('words')} />
      <Say text={t('tlumach.setup.sayTime')} value={tn('core.units.second', s.sec)} onClick={to('time')} />
      {s.hat ? (
        <Say text={t('tlumach.setup.sayHat')} value={tn('tlumach.setup.hatWords', hatFor(s, teams))} onClick={to('target')} />
      ) : (
        <Say text={t('tlumach.setup.sayTarget')} value={tn('tlumach.setup.points', targetFor(s, teams))} onClick={to('target')} />
      )}
      <Say text={t('tlumach.setup.sayPenalty')} value={t(s.penalty ? 'tlumach.setup.sayPenaltyOn' : 'tlumach.setup.sayPenaltyOff')} onClick={to('penalty')} />
      {!s.hat && <Say text={t('tlumach.setup.sayLast')} value={t(`tlumach.setup.sayLast${LAST_KEYS[s.lastWord]}`)} onClick={to('last')} />}
    </>
  );
}

/** The sheets behind those clauses. They change this phone's setup. */
export function RuleSheets({ sheet, teams, onClose }: { sheet: SetupSheet | null; teams: number; onClose: () => void }) {
  return (
    <>
      <ModeSheet open={sheet === 'mode'} onClose={onClose} />
      <WordsSheet open={sheet === 'words'} onClose={onClose} />
      <TimeSheet open={sheet === 'time'} onClose={onClose} />
      <TargetSheet open={sheet === 'target'} teams={teams} onClose={onClose} />
      <PenaltySheet open={sheet === 'penalty'} onClose={onClose} />
      <LastSheet open={sheet === 'last'} onClose={onClose} />
    </>
  );
}

export function SetupScreen() {
  const s = setup.value;
  const [sheet, setSheet] = useState<SetupSheet | null>(null);
  useEffect(() => {
    void loadWords();
  }, []);
  const close = () => setSheet(null);
  const state = wordsState.value;
  const short = !!s.squads && !playable(s.squads);
  const max = maxTeams();
  const next = () => {
    if (newGame()) navigate({ name: 'tlumach/game' });
  };
  return (
    <Screen name="tlumach-setup" game="tlumach" class="screen--setup">
      <TopBar title={t('tlumach.setup.title')} />
      <div class="setup">
        <Ways game="tlumach" />
        <div class="people-count">
          <Stepper size="lg" label={t('tlumach.setup.teamsStepper')} value={s.teams.length} min={MIN_TEAMS} max={max} onChange={setTeamCount} />
          <p class="people-count__unit">{tn('tlumach.setup.teamsUnit', s.teams.length, { bare: true })}</p>
          {max < MAX_TEAMS && s.teams.length === max && <p class="note">{t('tlumach.setup.moreTeams')}</p>}
        </div>
        <div class="says">
          <RulesSaid
            s={s}
            teams={s.teams.length}
            onOpen={setSheet}
            between={
              s.squads ? (
                <>
                  {s.squads.map((people, i) => (
                    <Say key={i} text={t('tlumach.setup.saySquad', { value: '{value}', people: people.join(t('tlumach.setup.listJoin')) })} value={s.teams[i]!} onClick={() => setSheet('teams')} />
                  ))}
                  <Say text={t('tlumach.setup.sayPhone')} value={t('tlumach.setup.sayPhoneValue')} onClick={() => setSheet('people')} />
                </>
              ) : (
                <>
                  <Say text={t('tlumach.setup.sayTeams')} value={listSome(s.teams)} onClick={() => setSheet('teams')} />
                  <Say text={t('tlumach.setup.saySelf')} value={t('tlumach.setup.saySelfValue')} onClick={() => setSheet('people')} />
                </>
              )
            }
          />
        </div>
      </div>

      {state === 'failed' ? (
        <BottomBar note={t('tlumach.words.failed')}>
          <Button kind="primary" block onClick={retryWords}>
            {t('tlumach.words.retry')}
          </Button>
        </BottomBar>
      ) : (
        <BottomBar note={short ? t('tlumach.setup.tooFew') : undefined}>
          <NextButton quick disabled={state !== 'ready' || short} onTap={next}>
            {state === 'ready' ? t('tlumach.setup.next') : t('tlumach.setup.loading')}
          </NextButton>
        </BottomBar>
      )}

      <TeamsSheet open={sheet === 'teams'} onClose={close} />
      <SquadPeople
        open={sheet === 'people'}
        teams={s.teams.length}
        note={t('tlumach.setup.splitNote')}
        action={t(s.squads ? 'tlumach.setup.done' : 'tlumach.setup.split')}
        onAction={() => {
          // Already split: whoever came or left is seated, the teams stay. Otherwise: who is with whom.
          if (setup.value.squads) seatPeople();
          else splitPeople();
          setSheet('teams');
        }}
        onNoNames={() => {
          unsplit();
          close();
        }}
        onClose={() => {
          seatPeople();
          close();
        }}
      />
      <RuleSheets sheet={sheet} teams={s.teams.length} onClose={close} />
    </Screen>
  );
}

/* ─────────────────────────── Sheets ─────────────────────────── */

export const Done = ({ onClick }: { onClick: () => void }) => (
  <Button kind="primary" block onClick={onClick}>
    {t('tlumach.setup.done')}
  </Button>
);

/** The usual game, or the hat: the same words three times. */
function ModeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { hat } = setup.value;
  return (
    <Sheet open={open} onClose={onClose} title={t('tlumach.setup.modeTitle')} footer={<Done onClick={onClose} />}>
      <div class="choices" role="radiogroup" aria-label={t('tlumach.setup.modeTitle')}>
        <Choice on={!hat} title={t('tlumach.setup.modeUsual')} hint={t('tlumach.setup.modeUsualHint')} onPick={() => patchSetup({ hat: false })} />
        <Choice on={hat} title={t('tlumach.setup.modeHat')} hint={t('tlumach.setup.modeHatHint')} onPick={() => patchSetup({ hat: true })} />
      </div>
    </Sheet>
  );
}

/** The teams: a tap on a name writes another; when the players are split, everybody is under their team. */
function TeamsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { teams, squads } = setup.value;
  const [editing, setEditing] = useState<number | null>(null);
  const short = !!squads && !playable(squads);
  const close = () => {
    setEditing(null);
    onClose();
  };
  return (
    <Sheet open={open} onClose={close} title={t('tlumach.setup.teamsTitle')} footer={<Done onClick={close} />}>
      <ul class={squads ? 'squads squads--split' : 'squads'}>
        {teams.map((name, i) => (
          <li class="squad" key={i}>
            {editing === i ? (
              <NameField key={`edit-${i}`} name={name} onSave={(v) => setTeamName(i, v)} onDone={() => setEditing(null)} />
            ) : (
              <button type="button" class="squad__name" aria-label={t('tlumach.setup.rename', { name })} onClick={() => setEditing(i)}>
                <span dir="auto">{name}</span>
              </button>
            )}
            {squads && (
              <div class="chips">
                {squads[i]!.map((p) => (
                  <button type="button" class="chip" key={p} aria-label={t('tlumach.setup.move', { name: p })} disabled={squads[i]!.length < 2} onClick={() => movePlayer(p)}>
                    <span dir="auto">{p}</span>
                  </button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
      {squads && <p class={short ? 'block__warn' : 'block__hint'}>{t(short ? 'tlumach.setup.tooFew' : 'tlumach.setup.moveHint')}</p>}
      <div class="pair">
        {canRedraw(teams) && <Button onClick={otherNames}>{t('tlumach.setup.otherNames')}</Button>}
        {squads && <Button onClick={splitPeople}>{t('tlumach.setup.reshuffle')}</Button>}
      </div>
    </Sheet>
  );
}

export function NameField({ name, onSave, onDone }: { name: string; onSave: (v: string) => void; onDone: () => void }) {
  const [draft, setDraft] = useState(name);
  const field = useRef<HTMLInputElement>(null);
  // The old name is selected, so typing replaces it. Before the paint: a quick first letter would be selected too.
  useLayoutEffect(() => {
    field.current?.focus({ preventScroll: true });
    field.current?.select();
  }, []);
  const save = () => {
    if (draft !== name) onSave(draft);
    onDone();
  };
  return (
    <input
      ref={field}
      class="field"
      value={draft}
      maxLength={TEAM_NAME_MAX}
      placeholder={name}
      aria-label={t('tlumach.setup.renameField')}
      autocomplete="off"
      autocapitalize="sentences"
      enterKeyHint="done"
      onInput={(e) => setDraft((e.currentTarget as HTMLInputElement).value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
      }}
    />
  );
}

function WordsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const on = setup.value.levels;
  return (
    <Sheet open={open} onClose={onClose} title={t('tlumach.setup.wordsTitle')} footer={<Done onClick={onClose} />}>
      <div>
        {LEVELS.map((l) => {
          const only = on.length === 1 && on[0] === l;
          return (
            <Toggle
              key={l}
              checked={on.includes(l)}
              // The last level stays on, and the line under it says why.
              disabled={only}
              onChange={(v) => toggleLevel(l, v)}
              label={t(`tlumach.levels.${l}`)}
              hint={t(only ? 'tlumach.levels.lastOn' : `tlumach.levels.${l}Hint`)}
            />
          );
        })}
      </div>
    </Sheet>
  );
}

function TimeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title={t('tlumach.setup.timeTitle')} footer={<Done onClick={onClose} />}>
      <Segmented<number>
        label={t('tlumach.setup.timeTitle')}
        value={setup.value.sec}
        onChange={(sec) => patchSetup({ sec })}
        options={SECONDS.map((v) => ({ value: v, label: t('tlumach.setup.sec', { n: v }) }))}
      />
    </Sheet>
  );
}

function TargetSheet({ open, teams, onClose }: { open: boolean; teams: number; onClose: () => void }) {
  const s = setup.value;
  if (s.hat) {
    return (
      <Sheet open={open} onClose={onClose} title={t('tlumach.setup.hatTitle')} footer={<Done onClick={onClose} />}>
        <Segmented<number | 'auto'>
          label={t('tlumach.setup.hatTitle')}
          value={s.hatSize}
          onChange={(hatSize) => patchSetup({ hatSize })}
          options={[{ value: 'auto', label: t('tlumach.setup.targetAuto', { n: hatFor({ ...s, hatSize: 'auto' }, teams) }) }, ...HAT_SIZES.map((v) => ({ value: v, label: String(v) }))]}
        />
      </Sheet>
    );
  }
  return (
    <Sheet open={open} onClose={onClose} title={t('tlumach.setup.targetTitle')} footer={<Done onClick={onClose} />}>
      <Segmented<number | 'auto'>
        label={t('tlumach.setup.targetTitle')}
        value={s.target}
        onChange={(target) => patchSetup({ target })}
        options={[{ value: 'auto', label: t('tlumach.setup.targetAuto', { n: targetFor({ ...s, target: 'auto' }, teams) }) }, ...TARGETS.map((v) => ({ value: v, label: String(v) }))]}
      />
      {s.target === 'auto' && <p class="block__hint">{t('tlumach.setup.targetHint')}</p>}
    </Sheet>
  );
}

/** What «Пропуск» costs. */
function PenaltySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { penalty } = setup.value;
  return (
    <Sheet open={open} onClose={onClose} title={t('tlumach.setup.penaltyTitle')} footer={<Done onClick={onClose} />}>
      <div class="choices" role="radiogroup" aria-label={t('tlumach.setup.penaltyTitle')}>
        <Choice on={penalty} title={t('tlumach.setup.penaltyOn')} hint={t('tlumach.setup.penaltyOnHint')} onPick={() => patchSetup({ penalty: true })} />
        <Choice on={!penalty} title={t('tlumach.setup.penaltyOff')} hint={t('tlumach.setup.penaltyOffHint')} onPick={() => patchSetup({ penalty: false })} />
      </div>
    </Sheet>
  );
}

/** Who guesses the word that is on screen when the time runs out. */
function LastSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { lastWord } = setup.value;
  return (
    <Sheet open={open} onClose={onClose} title={t('tlumach.setup.lastTitle')} footer={<Done onClick={onClose} />}>
      <div class="choices" role="radiogroup" aria-label={t('tlumach.setup.lastTitle')}>
        {LAST_WORDS.map((v) => (
          <Choice key={v} on={v === lastWord} title={t(`tlumach.setup.last${LAST_KEYS[v]}`)} hint={t(`tlumach.setup.last${LAST_KEYS[v]}Hint`)} onPick={() => patchSetup({ lastWord: v })} />
        ))}
      </div>
    </Sheet>
  );
}
