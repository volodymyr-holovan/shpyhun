/**
 * «Бункер» setup. The number of players is the only thing asked; the rest is said, one clause to a
 * line, and a line opens its sheet.
 */
import { useEffect, useState } from 'preact/hooks';
import { BottomBar, Button, Choice, Dialog, Say, Screen, Segmented, Sheet, Toggle, TopBar, toast } from '../../../core/ui/components';
import { NextButton } from '../../../core/ui/deal';
import { PeopleCount, PeopleSheet, type PeopleProps } from '../../../core/ui/people';
import { Ways } from '../../../core/ui/ways';
import { navigate, useKept } from '../../../core/ui/nav';
import { t, tn, type TextKey } from '../../../core/i18n';
import { DISCUSSION_OPTIONS, SPEECH_OPTIONS } from '../logic/persist';
import { defaultPlan, isLong, MAX_PLAYERS, MIN_PLAYERS, ROUNDS, type PlanKind } from '../logic/rules';
import {
  activePool,
  loadBuiltins,
  newGame,
  patchSetup,
  planFor,
  playerCount,
  prefs,
  rosterNames,
  setAdult,
  setCount,
  setModuleEnabled,
  setNames,
  setup,
  SetupError,
  shortfalls,
  userModules,
} from '../state/store';

/** «без таймера», «30 с», «2 хв»: on a segment. */
const short = (v: number) => (v === 0 ? t('bunker.setup.off') : v < 60 ? t('bunker.setup.sec', { n: v }) : t('bunker.setup.min', { n: v / 60 }));
/** «45 секунд», «хвилині»: after «по». */
const speechTime = (v: number) => (v === 60 ? t('bunker.setup.oneMinute') : v % 60 === 0 ? tn('core.units.minutes', v / 60) : tn('bunker.setup.seconds', v));
/** «2 хвилини», «90 секунд». */
const talkTime = (v: number) => (v % 60 === 0 ? tn('core.units.minutes', v / 60) : tn('bunker.setup.seconds', v));

/** «Базовий», «16+» та ще 2. */
function listSome(names: readonly string[], show = 2): string {
  const head = names.slice(0, show).join(t('bunker.logic.listSep'));
  return names.length > show ? t('bunker.setup.listMore', { names: head, n: names.length - show }) : head;
}

/** Who plays, for the count, its sheet and the change between games. */
export function usePeople(): PeopleProps {
  return {
    useNames: !!setup.value.names,
    onUseNames: (names) => patchSetup({ names: names || undefined }),
    count: playerCount.value,
    min: MIN_PLAYERS,
    max: MAX_PLAYERS,
    onCount: setCount,
    unnamed: t('bunker.setup.unnamed'),
  };
}

export type SetupSheet = 'names' | 'plan' | 'timers' | 'modules';

/** The game in clauses (offline and online). `onOpen` is left out where nothing can be changed. */
export function GameSaid({ kind, long, speech, discussion, sets, onOpen }: { kind: PlanKind; long?: boolean; speech: number; discussion: number; sets: readonly string[]; onOpen?: (sheet: SetupSheet) => void }) {
  const open = (sheet: SetupSheet) => onOpen && (() => onOpen(sheet));
  return (
    <>
      <Say
        text={t('bunker.setup.sayPlan')}
        value={t(kind === 'quick' ? 'bunker.setup.sayPlanQuick' : 'bunker.setup.sayPlanFull')}
        note={long ? t('bunker.setup.sayPlanLong') : undefined}
        onClick={open('plan')}
      />
      {speech === 0 && discussion === 0 ? (
        <Say text={t('bunker.setup.sayNoTimers')} value={t('bunker.setup.sayNoTimersValue')} onClick={open('timers')} />
      ) : (
        <>
          {speech > 0 && <Say text={t('bunker.setup.saySpeech')} value={t('bunker.setup.saySpeechValue', { time: speechTime(speech) })} onClick={open('timers')} />}
          {discussion > 0 && <Say text={t('bunker.setup.sayDiscussion')} value={talkTime(discussion)} onClick={open('timers')} />}
        </>
      )}
      <Say text={t(sets.length > 1 ? 'bunker.setup.saySets' : 'bunker.setup.saySet')} value={listSome(sets.map((name) => t('bunker.setup.setName', { name })))} onClick={open('modules')} />
    </>
  );
}

/** What stands in the way of a deal, in words, or nothing. */
export function dealBlocker(n: number): string {
  if (n < MIN_PLAYERS) return t('bunker.setup.tooFew', { min: MIN_PLAYERS });
  const lack = shortfalls.value[0];
  return lack ? t('bunker.setup.shortfall', { cat: t(`bunker.cats.${lack.cat}` as TextKey), have: lack.have, need: lack.need }) : '';
}

export function SetupScreen() {
  const s = setup.value;
  const people = usePeople();
  const n = people.count;
  const kind = planFor(n);
  const [sheet, setSheet] = useKept<null | SetupSheet>('sheet', null);
  useEffect(() => {
    void loadBuiltins();
  }, []);
  const blocker = dealBlocker(n);
  const loading = !activePool.value;
  const names = rosterNames.value;

  const start = () => {
    try {
      newGame();
      navigate({ name: 'bunker/game' });
    } catch (e) {
      toast(e instanceof SetupError ? e.message : t('bunker.setup.dealFailed'));
    }
  };

  return (
    <Screen name="setup" game="bunker">
      <TopBar title={t('bunker.setup.title')} />
      <div class="setup">
        <Ways game="bunker" />
        <PeopleCount {...people} />
        <div class="says">
          <GameSaid kind={kind} long={isLong(n, kind)} speech={s.speech} discussion={s.discussion} sets={setNames()} onOpen={setSheet} />
          {s.names ? (
            <Say
              text={n > 0 ? t('bunker.setup.sayNames') : t('bunker.setup.sayNobody')}
              value={n > 0 ? listSome(names) : t('bunker.setup.sayNobodyValue')}
              onClick={() => setSheet('names')}
            />
          ) : (
            <Say text={t('bunker.setup.sayNoNames')} value={t('bunker.setup.sayNoNamesValue')} onClick={() => setSheet('names')} />
          )}
        </div>
      </div>

      <BottomBar note={blocker || (loading ? t('bunker.setup.loading') : undefined)}>
        {/* It comes up under the tap on «Нова гра». */}
        <NextButton quick disabled={!!blocker || loading} onTap={start}>
          {t('bunker.setup.start')}
        </NextButton>
      </BottomBar>

      <PeopleSheet {...people} open={sheet === 'names'} onClose={() => setSheet(null)} />
      <PlanSheet open={sheet === 'plan'} onClose={() => setSheet(null)} count={n} />
      <TimersSheet open={sheet === 'timers'} onClose={() => setSheet(null)} />
      <ModulesSheet open={sheet === 'modules'} onClose={() => setSheet(null)} />
    </Screen>
  );
}

/* ─────────────────────────── Sheets ─────────────────────────── */

const Done = ({ onClose }: { onClose: () => void }) => (
  <Button kind="primary" block onClick={onClose}>
    {t('bunker.setup.done')}
  </Button>
);

/** `count`: the table size (online: the room). */
export function PlanSheet({ open, onClose, count }: { open: boolean; onClose: () => void; count: number }) {
  const plan = setup.value.plan;
  const auto = defaultPlan(Math.max(MIN_PLAYERS, count));
  const hint = (k: PlanKind) => t(k === 'quick' ? 'bunker.setup.planQuickHint' : 'bunker.setup.planFullHint');
  return (
    <Sheet open={open} onClose={onClose} title={t('bunker.setup.planTitle')} footer={<Done onClose={onClose} />}>
      <div class="choices" role="radiogroup" aria-label={t('bunker.setup.planTitle')}>
        <Choice on={plan === 'auto'} title={t('bunker.setup.planAuto', { n: ROUNDS[auto] })} onPick={() => patchSetup({ plan: 'auto' })} />
        <Choice on={plan === 'quick'} title={t('bunker.setup.planQuick')} hint={hint('quick')} onPick={() => patchSetup({ plan: 'quick' })} />
        <Choice on={plan === 'full'} title={t('bunker.setup.planFull')} hint={isLong(count, 'full') ? t('bunker.setup.sayPlanLong') : hint('full')} onPick={() => patchSetup({ plan: 'full' })} />
      </div>
    </Sheet>
  );
}

export function TimersSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = setup.value;
  return (
    <Sheet open={open} onClose={onClose} title={t('bunker.setup.timersTitle')} footer={<Done onClose={onClose} />}>
      <h3 class="block__title">{t('bunker.setup.speech')}</h3>
      <Segmented<number> label={t('bunker.setup.speech')} value={s.speech} onChange={(speech) => patchSetup({ speech })} options={SPEECH_OPTIONS.map((v) => ({ value: v, label: short(v) }))} />
      <h3 class="block__title bk-gap">{t('bunker.setup.discussion')}</h3>
      <Segmented<number>
        label={t('bunker.setup.discussion')}
        value={s.discussion}
        onChange={(discussion) => patchSetup({ discussion })}
        options={DISCUSSION_OPTIONS.map((v) => ({ value: v, label: short(v) }))}
      />
    </Sheet>
  );
}

/** Asks before a 16+ set goes into the game: nobody at the table should meet it by a stray tap. */
export function AdultDialog({ open, onYes, onClose }: { open: boolean; onYes: () => void; onClose: () => void }) {
  return (
    <Dialog
      open={open}
      title={t('bunker.setup.adultTitle')}
      onClose={onClose}
      actions={[
        {
          label: t('bunker.setup.adultYes'),
          kind: 'primary',
          onClick: () => {
            onClose();
            onYes();
          },
        },
        { label: t('core.common.cancel'), kind: 'secondary', onClick: onClose },
      ]}
    >
      <p>{t('bunker.setup.adultBody')}</p>
    </Dialog>
  );
}

export function ModulesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [ask, setAsk] = useState<null | { on: () => void }>(null);
  return (
    <Sheet open={open} onClose={onClose} title={t('bunker.setup.modulesTitle')} keep="sets" footer={<Done onClose={onClose} />}>
      <div class="block block--toggles">
        <Toggle checked disabled onChange={() => {}} label={t('bunker.modules.base')} hint={t('bunker.setup.baseHint')} />
        <Toggle checked={prefs.value.adult} onChange={(on) => (on ? setAsk({ on: () => setAdult(true) }) : setAdult(false))} label={t('bunker.modules.adult')} hint={t('bunker.setup.adultHint')} />
        {userModules.value.map((m) => {
          const name = m.module.name || t('bunker.logic.untitledModule');
          const adult = m.module.rating === '16';
          return (
            <Toggle
              key={m.entry.id}
              checked={m.entry.enabled}
              onChange={(on) => (on && adult ? setAsk({ on: () => setModuleEnabled(m.entry.id, true) }) : setModuleEnabled(m.entry.id, on))}
              label={adult ? t('bunker.library.rating16', { name }) : name}
            />
          );
        })}
      </div>
      <Button
        icon="edit"
        block
        onClick={() => navigate({ name: 'bunker/library' })} // the sheet is still open on the way back
      >
        {t('bunker.setup.manageModules')}
      </Button>
      <AdultDialog open={ask !== null} onYes={() => ask?.on()} onClose={() => setAsk(null)} />
    </Sheet>
  );
}
