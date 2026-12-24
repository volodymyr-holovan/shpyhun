/**
 * «Шпигун» setup. The number of players is the only thing asked; the rest is said, one clause to a
 * line, and a line opens its sheet. «Роздати ролі» is always one tap away.
 */
import { useState } from 'preact/hooks';
import { roster } from '../../../core/state/roster';
import {
  setup,
  patchSetup,
  patchRules,
  setCount,
  players,
  playerCount,
  effectiveSpies,
  library,
  activeModules,
  activePool,
  toggleInGame,
  startGame,
  GameError,
  timerSecondsFor,
  TIMER_AUTO,
} from '../state/store';
import { autoSpies, autoTimerMinutes, maxSpies, MAX_PLAYERS, MIN_PLAYERS, type Mode, type Rules } from '../logic/engine';
import { poolHealth, searchKey } from '../logic/pool';
import { TAG_LABELS } from '../data/builtin';
import { SetMeta } from './library/SetMeta';
import { Button, BottomBar, Choice, Say, Screen, SearchField, Segmented, Sheet, Stepper, Toggle, TopBar, toast } from '../../../core/ui/components';
import { NextButton } from '../../../core/ui/deal';
import { PeopleCount, PeopleSheet, type PeopleProps } from '../../../core/ui/people';
import { Icon } from '../../../core/ui/icons';
import { navigate } from '../../../core/ui/nav';
import { t, tn, type TextKey } from '../../../core/i18n';

/** Spy count in words up to four, so «один шпигун» and «два шпигуни» read alike. */
const SPY_WORDS: Record<number, TextKey> = { 1: 'spy.setup.spies1', 2: 'spy.setup.spies2', 3: 'spy.setup.spies3', 4: 'spy.setup.spies4' };
export const spiesInWords = (n: number): string => (SPY_WORDS[n] ? t(SPY_WORDS[n]!) : tn('core.units.spy', n));

/** «Класика», «Їжа» та ще 2. */
export function listSome(names: readonly string[], show = 2): string {
  const head = names.slice(0, show).join(t('spy.setup.setsJoin'));
  return names.length > show ? t('spy.setup.setsMore', { names: head, n: names.length - show }) : head;
}

/** Who plays, for the count, its sheet and the change between rounds. */
export function usePeople(): PeopleProps {
  return {
    useNames: setup.value.useNames,
    onUseNames: (useNames) => patchSetup({ useNames }),
    count: playerCount.value,
    min: MIN_PLAYERS,
    max: MAX_PLAYERS,
    onCount: setCount,
  };
}

export type SetupSheet = 'names' | 'mode' | 'spies' | 'timer' | 'modules';

/** The game in clauses. `onOpen` is left out where nothing can be changed. */
export function GameSaid({
  spies,
  mode,
  minutes,
  sets,
  pool,
  rules,
  onOpen,
}: {
  spies: number;
  mode: Mode;
  minutes: number;
  /** Names of the sets in play. */
  sets: readonly string[];
  /** Locations in them; a very short list is remarked on. */
  pool?: number;
  rules: Pick<Rules, 'spyKnowsTheme' | 'spiesKnowEachOther' | 'allowRecheck'>;
  onOpen?: (sheet: SetupSheet) => void;
}) {
  const open = (sheet: SetupSheet) => onOpen && (() => onOpen(sheet));
  const named = sets.map((name) => t('spy.setup.setName', { name }));
  return (
    <>
      <Say text={t('spy.setup.saySpies')} value={spiesInWords(spies)} onClick={open('spies')} />
      {mode === 'near' ? (
        <Say text={t(spies > 1 ? 'spy.setup.sayNearMany' : 'spy.setup.sayNear')} value={t('spy.setup.sayNearValue')} onClick={open('mode')} />
      ) : mode === 'words' ? (
        <Say text={t('spy.setup.sayWords')} value={t('spy.setup.sayWordsValue')} onClick={open('mode')} />
      ) : (
        <Say text={t('spy.setup.sayQuestions')} value={t('spy.setup.sayQuestionsValue')} onClick={open('mode')} />
      )}
      {minutes > 0 ? (
        <Say text={t('spy.setup.sayTimer')} value={tn('core.units.minutes', minutes)} onClick={open('timer')} />
      ) : (
        <Say text={t('spy.setup.sayNoTimer')} value={t('spy.setup.sayNoTimerValue')} onClick={open('timer')} />
      )}
      {mode === 'near' ? null : named.length ? (
        <Say
          text={t(named.length > 1 ? 'spy.setup.saySets' : 'spy.setup.saySet')}
          value={listSome(named)}
          note={pool !== undefined && poolHealth(pool) === 'small' ? t('spy.setup.fewLocations', { locations: tn('core.units.location', pool) }) : undefined}
          onClick={open('modules')}
        />
      ) : (
        <Say text={t('spy.setup.sayNoSets')} value={t('spy.setup.sayNoSetsValue')} onClick={open('modules')} />
      )}
      {mode !== 'near' && rules.spyKnowsTheme && sets.length > 1 && <Say text={t('spy.setup.sayTheme')} value={t('spy.setup.sayThemeValue')} onClick={open('mode')} />}
      {mode !== 'near' && rules.spiesKnowEachOther && spies > 1 && <Say text={t('spy.setup.sayKnow')} value={t('spy.setup.sayKnowValue')} onClick={open('mode')} />}
      {!rules.allowRecheck && <Say text={t(mode === 'near' ? 'spy.setup.sayNoCheckNear' : 'spy.setup.sayNoCheck')} value={t('spy.setup.sayNoCheckValue')} onClick={open('mode')} />}
    </>
  );
}

export function SetupScreen() {
  const s = setup.value;
  const people = usePeople();
  const n = people.count;
  const [sheet, setSheet] = useState<null | SetupSheet>(null);
  const pool = activePool.value.length;
  const health = poolHealth(pool);

  let blocker = '';
  if (n < MIN_PLAYERS) blocker = t(roster.value.length < MIN_PLAYERS ? 'spy.setup.blockerAddNames' : 'spy.setup.blockerMinPlayers', { min: MIN_PLAYERS });
  else if (s.mode === 'near') blocker = '';
  else if (health === 'empty') blocker = t('spy.setup.blockerNoModules');
  else if (health === 'tooSmall') blocker = t('spy.setup.blockerTooFewLocations');

  const deal = () => {
    try {
      startGame();
      navigate({ name: 'spy/game' });
    } catch (e) {
      toast(e instanceof GameError ? e.message : t('spy.setup.dealFailed'));
    }
  };

  return (
    <Screen name="setup" game="spy">
      <TopBar title={t('spy.setup.title')} />
      <div class="setup">
        <PeopleCount {...people} />
        <div class="says">
          <GameSaid
            spies={effectiveSpies.value}
            mode={s.mode}
            minutes={Math.round(timerSecondsFor(s, n) / 60)}
            sets={activeModules.value.map((m) => m.name)}
            pool={pool}
            rules={s.rules}
            onOpen={setSheet}
          />
          {s.useNames && n > 0 ? (
            <Say text={t(n === 1 ? 'spy.setup.sayOneName' : 'spy.setup.sayNames')} value={listSome(players.value)} onClick={() => setSheet('names')} />
          ) : (
            <Say text={t('spy.setup.sayNoNames')} value={t('spy.setup.sayNoNamesValue')} onClick={() => setSheet('names')} />
          )}
        </div>
      </div>

      <BottomBar note={blocker || undefined}>
        {/* It comes up under the tap on «Нова гра». */}
        <NextButton quick disabled={!!blocker} onTap={deal}>
          {t(s.mode === 'near' ? 'spy.setup.dealButtonNear' : 'spy.setup.dealButton')}
        </NextButton>
      </BottomBar>

      <PeopleSheet {...people} open={sheet === 'names'} onClose={() => setSheet(null)} />
      <ModeSheet near open={sheet === 'mode'} onClose={() => setSheet(null)} />
      <SpiesSheet open={sheet === 'spies'} onClose={() => setSheet(null)} />
      <TimerSheet open={sheet === 'timer'} onClose={() => setSheet(null)} />
      <ModulesSheet open={sheet === 'modules'} onClose={() => setSheet(null)} />
    </Screen>
  );
}

/* ─────────────────────────── Sheets ─────────────────────────── */

export function ModulesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('');
  const selected = new Set(setup.value.moduleIds);
  const key = searchKey(q);
  const mods = library.value.filter((m) => !key || searchKey(m.name).includes(key) || m.locations.some((l) => searchKey(l).includes(key)));
  const groups = new Map<string, typeof mods>();
  for (const m of mods) {
    const g = groups.get(m.tag) ?? [];
    g.push(m);
    groups.set(m.tag, g);
  }
  const order = ['свої', ...Object.keys(TAG_LABELS).filter((tag) => tag !== 'свої')];
  const pool = activePool.value.length;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('spy.setup.modulesSheetTitle')}
      wide
      footer={
        <div class="sheet-total">
          <span>
            {selected.size
              ? t('spy.setup.modulesTotal', { modules: tn('core.units.module', activeModules.value.length), locations: tn('core.units.location', pool) })
              : t('spy.setup.nothingSelected')}
          </span>
          <Button kind="primary" onClick={onClose}>
            {t('spy.setup.done')}
          </Button>
        </div>
      }
    >
      <SearchField value={q} onInput={setQ} placeholder={t('spy.setup.searchPlaceholder')} />
      {order
        .filter((tag) => groups.has(tag))
        .map((tag) => {
          const list = groups.get(tag)!;
          const allOn = list.every((m) => selected.has(m.id));
          return (
            <section class="pick-group" key={tag}>
              <div class="pick-group__head">
                <h3>{TAG_LABELS[tag] ?? tag}</h3>
                <button type="button" class="link" onClick={() => list.forEach((m) => toggleInGame(m.id, !allOn))}>
                  {allOn ? t('spy.setup.deselectAll') : t('spy.setup.selectAll')}
                </button>
              </div>
              {list.map((m) => (
                <label class={['mod-pick', selected.has(m.id) && 'is-on'].filter(Boolean).join(' ')} key={m.id}>
                  <input type="checkbox" class="check-input" checked={selected.has(m.id)} onChange={() => toggleInGame(m.id)} />
                  <span class="checkbox" aria-hidden="true">
                    <Icon name="check" size={18} />
                  </span>
                  <span class="mod-pick__text">
                    <span class="mod-pick__name" dir="auto">
                      {m.name}
                    </span>
                  </span>
                  <span class="mod-pick__meta">
                    <SetMeta m={m} />
                  </span>
                </label>
              ))}
            </section>
          );
        })}
      {mods.length === 0 && <p class="muted">{t('spy.setup.nothingFound')}</p>}
      <Button
        icon="edit"
        block
        onClick={() => {
          onClose();
          navigate({ name: 'spy/library' });
        }}
      >
        {t('spy.setup.manageModules')}
      </Button>
    </Sheet>
  );
}

/** `near`: «Схоже слово» may be chosen (one phone only, docs/concepts/14-near-word.md §6). */
export function ModeSheet({ open, onClose, near = false }: { open: boolean; onClose: () => void; near?: boolean }) {
  const s = setup.value;
  const r = s.rules;
  const mode = near || s.mode !== 'near' ? s.mode : 'words';
  const multi = activeModules.value.length >= 2;
  const spies = effectiveSpies.value;
  return (
    <Sheet open={open} onClose={onClose} title={t('spy.setup.modeSheetTitle')} footer={<Button kind="primary" block onClick={onClose}>{t('spy.setup.done')}</Button>}>
      <div class="choices" role="radiogroup" aria-label={t('spy.setup.modeLabel')}>
        <Choice on={mode === 'words'} title={t('spy.setup.modeWords')} hint={t('spy.setup.modeWordsHint')} onPick={() => patchSetup({ mode: 'words' })} />
        <Choice on={mode === 'questions'} title={t('spy.setup.modeQuestions')} hint={t('spy.setup.modeQuestionsHint')} onPick={() => patchSetup({ mode: 'questions' })} />
        {near && <Choice on={mode === 'near'} title={t('spy.setup.modeNear')} hint={t('spy.setup.modeNearHint')} onPick={() => patchSetup({ mode: 'near' })} />}
      </div>
      <div class="block block--toggles">
        <h3 class="block__title">{t('spy.setup.extraRules')}</h3>
        {/* What a spy knows means nothing when nobody knows who the spy is. */}
        {mode !== 'near' && (
          <>
            <Toggle
              checked={r.spyKnowsTheme}
              onChange={(v) => patchRules({ spyKnowsTheme: v })}
              label={t('spy.setup.spyKnowsThemeLabel')}
              hint={multi ? t('spy.setup.spyKnowsThemeHint') : t('spy.setup.spyKnowsThemeNeedsModules')}
            />
            <Toggle
              checked={r.spiesKnowEachOther}
              onChange={(v) => patchRules({ spiesKnowEachOther: v })}
              label={t('spy.setup.spiesKnowEachOtherLabel')}
              hint={spies >= 2 ? t('spy.setup.spiesKnowEachOtherHint') : t('spy.setup.spiesKnowEachOtherNeedsSpies')}
            />
          </>
        )}
        <Toggle checked={r.allowRecheck} onChange={(v) => patchRules({ allowRecheck: v })} label={t(mode === 'near' ? 'spy.setup.allowRecheckLabelNear' : 'spy.setup.allowRecheckLabel')} hint={t('spy.setup.allowRecheckHint')} />
      </div>
    </Sheet>
  );
}

/** `players`: the group size to size the choice for (online: the room; offline: the setup). */
/** The smallest table that may have two spies. */
const twoSpiesFrom = [...Array(MAX_PLAYERS + 1).keys()].find((k) => k >= MIN_PLAYERS && maxSpies(k) > 1)!;

export function SpiesSheet({ open, onClose, players: count }: { open: boolean; onClose: () => void; players?: number }) {
  const s = setup.value;
  const n = Math.max(MIN_PLAYERS, count ?? playerCount.value);
  return (
    <Sheet open={open} onClose={onClose} title={t('spy.setup.spiesTitle')} footer={<Button kind="primary" block onClick={onClose}>{t('spy.setup.done')}</Button>}>
      {/* A small table has nothing to choose from. */}
      {maxSpies(n) > 1 && (
        <Segmented
          label={t('spy.setup.spiesTitle')}
          value={s.spies === 0 ? 'auto' : 'manual'}
          onChange={(v) => patchSetup({ spies: v === 'auto' ? 0 : autoSpies(n) })}
          options={[
            { value: 'auto', label: t('spy.setup.spiesAuto', { n: autoSpies(n) }) },
            { value: 'manual', label: t('spy.setup.spiesManual') },
          ]}
        />
      )}
      {maxSpies(n) > 1 && s.spies !== 0 && (
        <div class="block__stepper">
          <Stepper label={t('spy.setup.spiesStepperLabel')} value={Math.min(maxSpies(n), s.spies || autoSpies(n))} min={1} max={maxSpies(n)} onChange={(spies) => patchSetup({ spies })} />
        </div>
      )}
      <p class="block__hint">{maxSpies(n) === 1 ? t('spy.setup.spiesTwoNeedPlayers', { n: twoSpiesFrom }) : t('spy.setup.spiesRatio')}</p>
    </Sheet>
  );
}

export function TimerSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = setup.value;
  const n = Math.max(MIN_PLAYERS, playerCount.value);
  const asking = s.mode === 'questions';
  const raw = asking ? s.timerQuestions : s.timerWords;
  const set = (v: number) => patchSetup(asking ? { timerQuestions: v } : { timerWords: v });
  const kind = raw === 0 ? 'off' : raw === TIMER_AUTO ? 'auto' : 'custom';
  const auto = autoTimerMinutes(s.mode, n);
  const minutes = raw > 0 ? Math.round(raw / 60) : auto;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t(asking ? 'spy.setup.timerTitleQuestions' : 'spy.setup.timerTitleWords')}
      footer={<Button kind="primary" block onClick={onClose}>{t('spy.setup.done')}</Button>}
    >
      <Segmented
        label={t('spy.setup.timerLabel')}
        value={kind}
        onChange={(k) => set(k === 'off' ? 0 : k === 'auto' ? TIMER_AUTO : minutes * 60)}
        options={[
          { value: 'off', label: t('spy.setup.noTimer') },
          { value: 'auto', label: t('spy.setup.timerAuto', { n: auto }) },
          { value: 'custom', label: t('spy.setup.timerOwn') },
        ]}
      />
      {kind === 'custom' && (
        <div class="block__stepper">
          <Stepper label={t('spy.setup.minutesStepperLabel')} value={minutes} min={1} max={60} onChange={(m) => set(m * 60)} />
        </div>
      )}
      <p class="block__hint">{t(asking ? 'spy.setup.timerHintQuestions' : 'spy.setup.timerHintWords')}</p>
    </Sheet>
  );
}
