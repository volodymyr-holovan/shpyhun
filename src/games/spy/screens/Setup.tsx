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
  type Setup,
} from '../state/store';
import { autoSpies, autoTimerMinutes, maxSpies, MAX_PLAYERS, MIN_PLAYERS, type ListSize } from '../logic/engine';
import { poolHealth } from '../logic/pool';
import { TAG_LABELS } from '../data/builtin';
import { Button, BottomBar, IconButton, Row, Screen, Segmented, Sheet, Stepper, Toggle, TopBar, toast, SearchField } from '../../../core/ui/components';
import { Icon } from '../../../core/ui/icons';
import { navigate } from '../../../core/ui/nav';
import { t, tn } from '../../../core/i18n';
import { DifficultyMark } from './library/DifficultyMark';
import { LIMITS } from '../logic/modules';
import { searchKey } from '../logic/pool';

const PRESETS = [4, 6, 8, 10, 15, 20];

export function SetupScreen() {
  const s = setup.value;
  const n = playerCount.value;
  const [sheet, setSheet] = useState<null | 'modules' | 'timer' | 'rules'>(null);
  const pool = activePool.value;
  const health = poolHealth(pool.length);
  const mods = activeModules.value;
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
  const rulesOn = [
    s.rules.spyKnowsTheme && t('spy.setup.ruleSpyKnowsTheme'),
    s.rules.spiesKnowEachOther && t('spy.setup.ruleSpiesKnowEachOther'),
    !s.rules.allowRecheck && t('spy.setup.ruleNoRecheck'),
    s.rules.listSize > 0 && t('spy.setup.ruleListSize', { n: s.rules.listSize }),
  ].filter(Boolean);

  return (
    <Screen name="setup">
      <TopBar title={t('spy.setup.title')} />
      <div class="setup">
        {/* Fastest path: the count and «Роздати ролі» dominate; names are an optional row under them. */}
        <section class="block block--players">
          <div class="block__head">
            <h2 class="block__title">{t('spy.setup.playersTitle')}</h2>
            <span class="block__count">{tn('core.units.player', n)}</span>
          </div>
          {s.useNames ? (
            <>
              <Toggle checked={s.useNames} onChange={(useNames) => patchSetup({ useNames })} label={t('spy.setup.useNamesLabel')} hint={t('spy.setup.useNamesHint')} />
              <RosterEditor />
            </>
          ) : (
            <>
              <CountPicker s={s} />
              <Toggle checked={s.useNames} onChange={(useNames) => patchSetup({ useNames })} label={t('spy.setup.useNamesLabel')} hint={t('spy.setup.useNamesHint')} />
            </>
          )}
        </section>

        <section class="block">
          <h2 class="block__title">{t('spy.setup.modeTitle')}</h2>
          <Segmented
            label={t('spy.setup.modeLabel')}
            value={s.mode}
            onChange={(mode) => patchSetup({ mode })}
            options={[
              { value: 'words', label: t('spy.setup.modeWords') },
              { value: 'questions', label: t('spy.setup.modeQuestions') },
            ]}
          />
          <p class="block__hint">
            {s.mode === 'words' ? t('spy.setup.modeWordsHint') : t('spy.setup.modeQuestionsHint')}
          </p>
        </section>

        <section class="block">
          <div class="block__head">
            <h2 class="block__title">{t('spy.setup.spiesTitle')}</h2>
            <span class="block__count">{tn('core.units.spy', effectiveSpies.value)}</span>
          </div>
          <Segmented
            label={t('spy.setup.spiesCountLabel')}
            value={s.spies === 0 ? 'auto' : 'manual'}
            onChange={(v) => patchSetup({ spies: v === 'auto' ? 0 : autoSpies(Math.max(MIN_PLAYERS, n)) })}
            options={[
              { value: 'auto', label: t('spy.setup.spiesAuto', { n: autoSpies(Math.max(MIN_PLAYERS, n)) }) },
              { value: 'manual', label: t('spy.setup.spiesManual') },
            ]}
          />
          {s.spies !== 0 && (
            <div class="block__row">
              <span class="block__label">{t('spy.setup.spiesHowMany')}</span>
              <Stepper label={t('spy.setup.spiesStepperLabel')} value={effectiveSpies.value} min={1} max={maxSpies(Math.max(MIN_PLAYERS, n))} onChange={(spies) => patchSetup({ spies })} />
            </div>
          )}
          <p class="block__hint">
            {maxSpies(Math.max(MIN_PLAYERS, n)) === 1 && n < 7 ? t('spy.setup.spiesTwoNeedPlayers', { n: 7 }) : t('spy.setup.spiesRatio')}
          </p>
        </section>

        <section class="block block--rows">
          <Row
            icon="stack"
            label={t('spy.setup.modulesLabel')}
            value={mods.length ? t('spy.setup.modulesValue', { count: mods.length, locations: tn('core.units.location', pool.length) }) : t('spy.setup.modulesNone')}
            warn={health === 'small' ? t('spy.setup.modulesFewLocations') : health === 'large' && s.rules.listSize === 0 ? t('spy.setup.modulesManyLocations') : undefined}
            onClick={() => setSheet('modules')}
          />
          <Row icon="timer" label={t('spy.setup.timerLabel')} value={timerLabel} onClick={() => setSheet('timer')} />
          <Row icon="dice" label={t('spy.setup.extraRules')} value={rulesOn.length ? t('spy.setup.rulesOnCount', { n: rulesOn.length }) : t('spy.setup.rulesStandard')} onClick={() => setSheet('rules')} />
        </section>
      </div>

      <BottomBar note={blocker || undefined}>
        <Button kind="primary" size="lg" block disabled={!!blocker} onClick={deal}>
          {t('spy.setup.dealButton')}
          {!blocker && n >= MIN_PLAYERS && <span class="btn__count">{t('spy.setup.dealButtonCount', { players: tn('core.units.player', n) })}</span>}
        </Button>
      </BottomBar>

      <ModulesSheet open={sheet === 'modules'} onClose={() => setSheet(null)} />
      <TimerSheet open={sheet === 'timer'} onClose={() => setSheet(null)} />
      <RulesSheet open={sheet === 'rules'} onClose={() => setSheet(null)} />
    </Screen>
  );
}

/* ─────────────────────────── Players ─────────────────────────── */

function CountPicker({ s }: { s: Setup }) {
  return (
    <>
      <div class="block__row block__row--count">
        <Stepper label={t('spy.setup.playersStepperLabel')} value={s.count} min={MIN_PLAYERS} max={MAX_PLAYERS} onChange={(count) => patchSetup({ count })} />
      </div>
      <p class="block__hint block__hint--range">
        {t('spy.setup.countRange', { min: MIN_PLAYERS, max: MAX_PLAYERS })}
      </p>
      <div class="chips" role="group" aria-label={t('spy.setup.quickPickLabel')}>
        {PRESETS.map((p) => (
          <button key={p} type="button" class={['chip', s.count === p && 'is-on'].filter(Boolean).join(' ')} aria-pressed={s.count === p} onClick={() => patchSetup({ count: p })}>
            {p}
          </button>
        ))}
      </div>
    </>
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

function ModulesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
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
                    <DifficultyMark level={m.difficulty} />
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

const TIMER_OPTS = [0, TIMER_AUTO, 3, 5, 8, 10, 15] as const;

function TimerSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = setup.value;
  const n = Math.max(MIN_PLAYERS, playerCount.value);
  const raw = s.mode === 'words' ? s.timerWords : s.timerQuestions;
  const set = (v: number) => patchSetup(s.mode === 'words' ? { timerWords: v } : { timerQuestions: v });
  const preset = raw === 0 || raw === TIMER_AUTO ? raw : TIMER_OPTS.includes((raw / 60) as never) && raw % 60 === 0 ? raw / 60 : 'custom';
  const minutes = raw > 0 ? Math.round(raw / 60) : autoTimerMinutes(s.mode, n);
  return (
    <Sheet open={open} onClose={onClose} title={t('spy.setup.timerSheetTitle', { mode: s.mode === 'words' ? t('spy.setup.modeWords') : t('spy.setup.modeQuestions') })} footer={<Button kind="primary" block onClick={onClose}>{t('spy.setup.done')}</Button>}>
      <div class="chips chips--wrap" role="radiogroup" aria-label={t('spy.setup.timerDurationLabel')}>
        {TIMER_OPTS.map((o) => {
          const on = preset === o;
          const label = o === 0 ? t('spy.setup.noTimer') : o === TIMER_AUTO ? t('spy.setup.timerAuto', { n: autoTimerMinutes(s.mode, n) }) : t('spy.setup.timerMinutes', { n: o });
          return (
            <button key={o} type="button" role="radio" aria-checked={on} class={['chip', on && 'is-on'].filter(Boolean).join(' ')} onClick={() => set(o <= 0 ? o : o * 60)}>
              {label}
            </button>
          );
        })}
      </div>
      <div class="block__row">
        <span class="block__label">{t('spy.setup.timerCustom')}</span>
        <Stepper label={t('spy.setup.minutesStepperLabel')} value={minutes} min={1} max={60} onChange={(m) => set(m * 60)} />
      </div>
      <p class="block__hint">{s.mode === 'words' ? t('spy.setup.timerHintWords') : t('spy.setup.timerHintQuestions')}</p>
    </Sheet>
  );
}

function RulesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const r = setup.value.rules;
  const multi = activeModules.value.length >= 2;
  const spies = effectiveSpies.value;
  return (
    <Sheet open={open} onClose={onClose} title={t('spy.setup.extraRules')} footer={<Button kind="primary" block onClick={onClose}>{t('spy.setup.done')}</Button>}>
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
      <Toggle
        checked={r.allowRecheck}
        onChange={(v) => patchRules({ allowRecheck: v })}
        label={t('spy.setup.allowRecheckLabel')}
        hint={t('spy.setup.allowRecheckHint')}
      />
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
