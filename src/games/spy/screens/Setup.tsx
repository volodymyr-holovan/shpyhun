import { useState } from 'preact/hooks';
import {
  setup,
  patchSetup,
  patchRules,
  roster,
  addPerson,
  renamePerson,
  togglePerson,
  removePerson,
  restorePerson,
  movePerson,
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
import { autoSpies, autoTimerMinutes, maxSpies, MAX_PLAYERS, MIN_PLAYERS, type ListSize } from '../logic/engine';
import { poolHealth } from '../logic/pool';
import { TAG_LABELS } from '../data/builtin';
import { Button, BottomBar, IconButton, Row, Screen, Segmented, Sheet, Stepper, Toggle, TopBar, toast, SearchField } from '../../../core/ui/components';
import { Icon } from '../../../core/ui/icons';
import { navigate } from '../../../core/ui/nav';
import { modulesLine } from './Home';
import { t, tn } from '../../../core/i18n';
import { LIMITS } from '../logic/modules';
import { searchKey } from '../logic/pool';

export function SetupScreen() {
  const s = setup.value;
  const n = playerCount.value;
  const [sheet, setSheet] = useState<null | 'names' | 'mode' | 'spies' | 'timer' | 'modules'>(null);
  const pool = activePool.value;
  const health = poolHealth(pool.length);
  const timerSec = timerSecondsFor(s, n);
  const timerRaw = s.mode === 'words' ? s.timerWords : s.timerQuestions;

  let blocker = '';
  if (n < MIN_PLAYERS) blocker = s.useNames ? t('spy.setup.blockerMinPlayers', { min: MIN_PLAYERS }) : '';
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

  const timerLabel = timerSec === 0 ? t('spy.setup.noTimer') : t(timerRaw === TIMER_AUTO ? 'spy.setup.timerMinutesAuto' : 'spy.setup.timerMinutes', { n: Math.round(timerSec / 60) });
  const rulesOn = [s.rules.spyKnowsTheme, s.rules.spiesKnowEachOther, !s.rules.allowRecheck, s.rules.listSize > 0].filter(Boolean).length;
  const mode = s.mode === 'words' ? t('spy.setup.modeWords') : t('spy.setup.modeQuestions');
  const names = players.value;
  const namesValue = !s.useNames
    ? t('spy.setup.namesOff')
    : names.length === 0
      ? t('spy.setup.namesEmpty')
      : names.length > 2
        ? t('spy.setup.namesMore', { names: names.slice(0, 2).join(t('spy.home.summaryNamesSeparator')), n: names.length - 2 })
        : names.join(t('spy.home.summaryNamesSeparator'));

  return (
    <Screen name="setup" night>
      <TopBar title={t('spy.setup.title')} />
      <div class="setup">
        {/* Fastest path: the count and «Роздати ролі»; everything else is a value row with a sheet. */}
        <section class="setup__count">
          <p class="field-label" id="setup-count-label">
            {t('spy.setup.playersTitle')}
          </p>
          {s.useNames ? (
            <p class="setup__count-n" aria-labelledby="setup-count-label">
              <span class="stepper__value">{n}</span>
              <span class="note">{t('spy.setup.countFromNames')}</span>
            </p>
          ) : (
            <Stepper size="lg" label={t('spy.setup.playersStepperLabel')} value={s.count} min={MIN_PLAYERS} max={MAX_PLAYERS} onChange={(count) => patchSetup({ count })} />
          )}
        </section>

        <div class="setup__rows">
          <Row label={t('spy.setup.namesLabel')} value={namesValue} onClick={() => setSheet('names')} />
          <Row label={t('spy.setup.modeTitle')} value={rulesOn ? t('spy.setup.modeWithRules', { mode, n: rulesOn }) : mode} onClick={() => setSheet('mode')} />
          <Row
            label={t('spy.setup.spiesTitle')}
            value={s.spies === 0 ? t('spy.setup.spiesValueAuto', { n: effectiveSpies.value }) : String(effectiveSpies.value)}
            onClick={() => setSheet('spies')}
          />
          <Row label={t('spy.setup.timerLabel')} value={timerLabel} onClick={() => setSheet('timer')} />
          <Row
            label={t('spy.setup.modulesLabel')}
            value={modulesLine()}
            warn={health === 'small' ? t('spy.setup.modulesFewLocations') : health === 'large' && s.rules.listSize === 0 ? t('spy.setup.modulesManyLocations') : undefined}
            onClick={() => setSheet('modules')}
          />
        </div>
      </div>

      <BottomBar note={blocker || undefined}>
        <Button kind="primary" size="lg" block disabled={!!blocker} onClick={deal}>
          {t('spy.setup.dealButton')}
        </Button>
      </BottomBar>

      <NamesSheet open={sheet === 'names'} onClose={() => setSheet(null)} />
      <ModeSheet open={sheet === 'mode'} onClose={() => setSheet(null)} />
      <SpiesSheet open={sheet === 'spies'} onClose={() => setSheet(null)} />
      <TimerSheet open={sheet === 'timer'} onClose={() => setSheet(null)} />
      <ModulesSheet open={sheet === 'modules'} onClose={() => setSheet(null)} />
    </Screen>
  );
}

/* ─────────────────────────── Players ─────────────────────────── */

function NamesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = setup.value;
  return (
    <Sheet open={open} onClose={onClose} title={t('spy.setup.namesLabel')} footer={<Button kind="primary" block onClick={onClose}>{t('spy.setup.done')}</Button>}>
      <Toggle checked={s.useNames} onChange={(useNames) => patchSetup({ useNames })} label={t('spy.setup.useNamesLabel')} hint={t('spy.setup.useNamesHint')} />
      {s.useNames && <RosterEditor />}
    </Sheet>
  );
}

function RosterEditor() {
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [ordering, setOrdering] = useState(false);
  const list = roster.value;
  const present = players.value.length;

  const add = () => {
    if (!name.trim()) return;
    if (list.length >= MAX_PLAYERS * 2) {
      toast(t('spy.setup.rosterTooLong'));
      return;
    }
    if (addPerson(name)) setName('');
  };
  const remove = (id: string) => {
    const snap = removePerson(id);
    if (snap) toast(t('spy.setup.personRemoved', { name: snap.person.name }), { label: t('spy.setup.undo'), run: () => restorePerson(snap) });
  };
  const commit = (id: string) => {
    if (draft.trim()) renamePerson(id, draft);
    setEditing(null);
  };

  return (
    <div class="roster">
      <form
        class="roster__add"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input
          class="field"
          value={name}
          maxLength={LIMITS.playerName}
          placeholder={t('spy.setup.namePlaceholder')}
          aria-label={t('spy.setup.newNameLabel')}
          autocomplete="off"
          autocapitalize="words"
          enterKeyHint="done"
          name="shp-new-player"
          onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)}
        />
        <IconButton icon="plus" label={t('spy.setup.addPlayer')} onClick={add} />
      </form>
      {list.length === 0 ? (
        <p class="block__hint">{t('spy.setup.rosterEmptyHint')}</p>
      ) : (
        <>
          <p class="block__hint">{t('spy.setup.rosterHint')}</p>
          <ol class="roster__list">
            {list.map((p, i) => (
              <li key={p.id} class={['person', !p.present && 'is-off'].filter(Boolean).join(' ')}>
                <label class="person__check">
                  <input type="checkbox" checked={p.present} onChange={() => togglePerson(p.id)} aria-label={t('spy.setup.personPlaysToday', { name: p.name })} />
                  <span class="person__box" aria-hidden="true">
                    <Icon name="check" size={16} />
                  </span>
                </label>
                {editing === p.id ? (
                  <input
                    class="field person__input"
                    value={draft}
                    maxLength={LIMITS.playerName}
                    autoFocus
                    autocomplete="off"
                    aria-label={t('spy.setup.renameLabel')}
                    enterKeyHint="done"
                    onInput={(e) => setDraft((e.currentTarget as HTMLInputElement).value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commit(p.id);
                      if (e.key === 'Escape') setEditing(null);
                    }}
                    onBlur={() => commit(p.id)}
                  />
                ) : (
                  <button
                    type="button"
                    class="person__name"
                    dir="auto"
                    onClick={() => {
                      setDraft(p.name);
                      setEditing(p.id);
                    }}
                  >
                    {p.name}
                  </button>
                )}
                <div class="person__tools">
                  {ordering ? (
                    <>
                      <IconButton icon="up" label={t('spy.setup.personUp', { name: p.name })} disabled={i === 0} onClick={() => movePerson(p.id, -1)} />
                      <IconButton icon="down" label={t('spy.setup.personDown', { name: p.name })} disabled={i === list.length - 1} onClick={() => movePerson(p.id, 1)} />
                    </>
                  ) : (
                    <IconButton icon="trash" label={t('spy.setup.personRemove', { name: p.name })} onClick={() => remove(p.id)} />
                  )}
                </div>
              </li>
            ))}
          </ol>
          {list.length > 1 && (
            <button type="button" class="link roster__order" aria-pressed={ordering} onClick={() => setOrdering(!ordering)}>
              {ordering ? t('spy.setup.orderDone') : t('spy.setup.orderChange')}
            </button>
          )}
          {present < MIN_PLAYERS && <p class="block__warn">{t('spy.setup.presentTooFew', { players: tn('core.units.player', present), min: MIN_PLAYERS })}</p>}
        </>
      )}
    </div>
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
                  <input type="checkbox" checked={selected.has(m.id)} onChange={() => toggleInGame(m.id)} />
                  <span class="mod-pick__box" aria-hidden="true">
                    <Icon name="check" size={16} />
                  </span>
                  <span class="mod-pick__text">
                    <span class="mod-pick__name" dir="auto">
                      {m.name}
                    </span>
                    <span class="mod-pick__desc" dir="auto">
                      {m.description || tn('core.units.location', m.activeCount)}
                    </span>
                  </span>
                  <span class="mod-pick__meta">
                    <span class="mod-pick__count">{m.activeCount}</span>
                  </span>
                </label>
              ))}
            </section>
          );
        })}
      {mods.length === 0 && <p class="muted">{t('spy.setup.nothingFound')}</p>}
      <Button
        kind="ghost"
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

/** One choice of a few, each with a line that says what it means (the mode sheet). */
function Choice({ on, title, hint, onPick }: { on: boolean; title: string; hint?: string; onPick: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={on} class={['choice', on && 'is-on'].filter(Boolean).join(' ')} onClick={onPick}>
      <span class="choice__text">
        <span class="choice__title">{title}</span>
        {hint && <span class="choice__hint">{hint}</span>}
      </span>
      {on && <Icon name="check" />}
    </button>
  );
}

export function ModeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = setup.value;
  const r = s.rules;
  const multi = activeModules.value.length >= 2;
  const spies = effectiveSpies.value;
  return (
    <Sheet open={open} onClose={onClose} title={t('spy.setup.modeSheetTitle')} footer={<Button kind="primary" block onClick={onClose}>{t('spy.setup.done')}</Button>}>
      <div class="choices" role="radiogroup" aria-label={t('spy.setup.modeLabel')}>
        <Choice on={s.mode === 'words'} title={t('spy.setup.modeWords')} hint={t('spy.setup.modeWordsHint')} onPick={() => patchSetup({ mode: 'words' })} />
        <Choice on={s.mode === 'questions'} title={t('spy.setup.modeQuestions')} hint={t('spy.setup.modeQuestionsHint')} onPick={() => patchSetup({ mode: 'questions' })} />
      </div>
      <div class="block">
        <h3 class="block__title">{t('spy.setup.extraRules')}</h3>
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
        <Toggle checked={r.allowRecheck} onChange={(v) => patchRules({ allowRecheck: v })} label={t('spy.setup.allowRecheckLabel')} hint={t('spy.setup.allowRecheckHint')} />
      </div>
      <div class="block">
        <h3 class="block__title">{t('spy.setup.listSizeTitle')}</h3>
        <Segmented<ListSize>
          label={t('spy.setup.listSizeLabel')}
          value={r.listSize}
          onChange={(listSize) => patchRules({ listSize })}
          options={[
            { value: 0, label: t('spy.setup.listSizeAll') },
            { value: 20, label: '20' },
            { value: 30, label: '30' },
          ]}
        />
        <p class="block__hint">{t('spy.setup.listSizeHint')}</p>
      </div>
    </Sheet>
  );
}

/** `players`: the group size to size the choice for (online: the room; offline: the setup). */
export function SpiesSheet({ open, onClose, players: count }: { open: boolean; onClose: () => void; players?: number }) {
  const s = setup.value;
  const n = Math.max(MIN_PLAYERS, count ?? playerCount.value);
  return (
    <Sheet open={open} onClose={onClose} title={t('spy.setup.spiesTitle')} footer={<Button kind="primary" block onClick={onClose}>{t('spy.setup.done')}</Button>}>
      <Segmented
        label={t('spy.setup.spiesCountLabel')}
        value={s.spies === 0 ? 'auto' : 'manual'}
        onChange={(v) => patchSetup({ spies: v === 'auto' ? 0 : autoSpies(n) })}
        options={[
          { value: 'auto', label: t('spy.setup.spiesAuto', { n: autoSpies(n) }) },
          { value: 'manual', label: t('spy.setup.spiesManual') },
        ]}
      />
      {s.spies !== 0 && (
        <div class="block__row">
          <span class="block__label">{t('spy.setup.spiesHowMany')}</span>
          <Stepper label={t('spy.setup.spiesStepperLabel')} value={Math.min(maxSpies(n), s.spies || autoSpies(n))} min={1} max={maxSpies(n)} onChange={(spies) => patchSetup({ spies })} />
        </div>
      )}
      <p class="block__hint">{maxSpies(n) === 1 && n < 7 ? t('spy.setup.spiesTwoNeedPlayers', { n: 7 }) : t('spy.setup.spiesRatio')}</p>
    </Sheet>
  );
}

export function TimerSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = setup.value;
  const n = Math.max(MIN_PLAYERS, playerCount.value);
  const raw = s.mode === 'words' ? s.timerWords : s.timerQuestions;
  const set = (v: number) => patchSetup(s.mode === 'words' ? { timerWords: v } : { timerQuestions: v });
  const kind = raw === 0 ? 'off' : raw === TIMER_AUTO ? 'auto' : 'custom';
  const auto = autoTimerMinutes(s.mode, n);
  const minutes = raw > 0 ? Math.round(raw / 60) : auto;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('spy.setup.timerSheetTitle', { mode: s.mode === 'words' ? t('spy.setup.modeWords') : t('spy.setup.modeQuestions') })}
      footer={<Button kind="primary" block onClick={onClose}>{t('spy.setup.done')}</Button>}
    >
      <Segmented
        label={t('spy.setup.timerDurationLabel')}
        value={kind}
        onChange={(k) => set(k === 'off' ? 0 : k === 'auto' ? TIMER_AUTO : minutes * 60)}
        options={[
          { value: 'off', label: t('spy.setup.noTimer') },
          { value: 'auto', label: t('spy.setup.timerAuto', { n: auto }) },
          { value: 'custom', label: t('spy.setup.timerOwn') },
        ]}
      />
      {kind === 'custom' && (
        <div class="block__row">
          <span class="block__label">{t('spy.setup.timerCustom')}</span>
          <Stepper label={t('spy.setup.minutesStepperLabel')} value={minutes} min={1} max={60} onChange={(m) => set(m * 60)} />
        </div>
      )}
      <p class="block__hint">{s.mode === 'words' ? t('spy.setup.timerHintWords') : t('spy.setup.timerHintQuestions')}</p>
    </Sheet>
  );
}
