/**
 * «Бункер» setup (docs/concepts/09-bunker.md §2.2): the player count is the only required input.
 * Four value rows open one sheet each: names, the plan, timers and modules. «Далі» deals the game
 * and opens the public briefing.
 */
import { useEffect, useState } from 'preact/hooks';
import { BottomBar, Button, Dialog, IconButton, Row, Screen, Segmented, Sheet, Stepper, Toggle, TopBar, toast } from '../../../core/ui/components';
import { Icon } from '../../../core/ui/icons';
import { navigate } from '../../../core/ui/nav';
import { addPerson, removePerson, restorePerson, roster, togglePerson, NAME_MAX, ROSTER_MAX } from '../../../core/state/roster';
import { t, type TextKey } from '../../../core/i18n';
import { DISCUSSION_OPTIONS, SPEECH_OPTIONS, type PlanSetting } from '../logic/persist';
import { MAX_PLAYERS, MIN_PLAYERS, suggestQuick } from '../logic/rules';
import {
  activePool,
  loadBuiltins,
  modulesLine,
  newGame,
  patchSetup,
  planFor,
  planKind,
  playerCount,
  prefs,
  rosterNames,
  setAdult,
  setModuleEnabled,
  setup,
  SetupError,
  shortfalls,
  showQuickHint,
  userModules,
} from '../state/store';

const secLabel = (v: number) => (v === 0 ? t('bunker.setup.off') : v < 60 ? t('bunker.setup.sec', { n: v }) : t('bunker.setup.min', { n: v / 60 }));
const catKey = (c: string) => `bunker.cats.${c}` as TextKey;

/** Both on: the two times alone (the sheet names them); one on: which one it is. */
export function timersValue(speech: number, discussion: number): string {
  if (speech && discussion) return `${secLabel(speech)} · ${secLabel(discussion)}`;
  if (speech) return t('bunker.setup.speechValue', { v: secLabel(speech) });
  return discussion ? t('bunker.setup.discussionValue', { v: secLabel(discussion) }) : t('bunker.setup.timersOff');
}

export function SetupScreen() {
  const s = setup.value;
  const n = playerCount.value;
  const [sheet, setSheet] = useState<null | 'names' | 'plan' | 'timers' | 'modules'>(null);
  useEffect(() => {
    void loadBuiltins();
  }, []);

  const names = rosterNames.value;
  const namesValue = !s.names
    ? t('bunker.setup.namesOff')
    : names.length > 2
      ? t('bunker.setup.namesMore', { names: names.slice(0, 2).join(', '), n: names.length - 2 })
      : names.join(', ') || t('bunker.setup.namesOff');
  const short = shortfalls.value[0];
  let blocker = '';
  if (n < MIN_PLAYERS) blocker = t('bunker.setup.namesTooFew', { n, min: MIN_PLAYERS });
  else if (short) blocker = t('bunker.modules.shortfall', { cat: t(catKey(short.cat)), have: short.have, need: short.need });
  const loading = !activePool.value;

  const next = () => {
    try {
      newGame();
      navigate({ name: 'bunker/game' });
    } catch (e) {
      toast(e instanceof SetupError ? e.message : t('bunker.setup.dealFailed'));
    }
  };

  return (
    <Screen name="bunker-setup" game="bunker" night>
      <TopBar title={t('bunker.setup.title')} />
      <div class="bk-setup">
        <section class="bk-setup__count">
          <p class="bk-field-label" id="bk-count-label">
            {t('bunker.setup.players')}
          </p>
          {s.names ? (
            <p class="bk-setup__count-n" aria-labelledby="bk-count-label">
              <span class="stepper__value">{n}</span>
              <span class="bk-note">{t('bunker.setup.countFromNames')}</span>
            </p>
          ) : (
            <Stepper size="lg" label={t('bunker.setup.playersStepper')} value={s.count} min={MIN_PLAYERS} max={MAX_PLAYERS} onChange={(count) => patchSetup({ count })} />
          )}
        </section>
        <div class="bk-setup__rows">
          <Row label={t('bunker.setup.names')} value={namesValue} onClick={() => setSheet('names')} />
          <Row label={t('bunker.setup.plan')} value={planKind.value === 'quick' ? t('bunker.setup.planValueQuick') : t('bunker.setup.planValueFull')} onClick={() => setSheet('plan')} />
          <Row label={t('bunker.setup.timers')} value={timersValue(s.speech, s.discussion)} onClick={() => setSheet('timers')} />
          <Row label={t('bunker.setup.modules')} value={modulesLine()} onClick={() => setSheet('modules')} />
        </div>
        {showQuickHint.value && <p class="bk-hint">{t('bunker.setup.quickHint')}</p>}
      </div>

      <BottomBar note={blocker || (loading ? t('bunker.setup.loading') : undefined)}>
        <Button kind="primary" size="lg" block disabled={!!blocker || loading} onClick={next}>
          {t('bunker.setup.next')}
        </Button>
      </BottomBar>

      <NamesSheet open={sheet === 'names'} onClose={() => setSheet(null)} />
      <PlanSheet open={sheet === 'plan'} onClose={() => setSheet(null)} />
      <TimersSheet open={sheet === 'timers'} onClose={() => setSheet(null)} />
      <ModulesSheet open={sheet === 'modules'} onClose={() => setSheet(null)} />
    </Screen>
  );
}

/* ─────────────────────────── Names ─────────────────────────── */

function NamesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = setup.value;
  const [name, setName] = useState('');
  const list = roster.value;
  const present = list.filter((p) => p.present).length;
  const add = () => {
    if (!name.trim()) return;
    if (list.length >= ROSTER_MAX) return;
    if (addPerson(name)) setName('');
  };
  const remove = (id: string) => {
    const snap = removePerson(id);
    if (snap) toast(t('bunker.setup.nameRemove', { name: snap.person.name }), { label: t('bunker.library.undo'), run: () => restorePerson(snap) });
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('bunker.setup.names')}
      footer={
        <Button kind="primary" block onClick={onClose}>
          {t('bunker.setup.done')}
        </Button>
      }
    >
      <Toggle checked={!!s.names} onChange={(on) => patchSetup(on ? { names: true } : { names: undefined })} label={t('bunker.setup.namesToggle')} hint={t('bunker.setup.namesHint')} />
      {s.names && (
        <div class="bk-roster">
          <form
            class="bk-roster__add"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <input
              class="field"
              value={name}
              maxLength={NAME_MAX}
              placeholder={t('bunker.setup.namePlaceholder')}
              aria-label={t('bunker.setup.nameAdd')}
              autocomplete="off"
              autocapitalize="words"
              enterKeyHint="done"
              onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)}
            />
            <IconButton icon="plus" label={t('bunker.setup.nameAdd')} onClick={add} />
          </form>
          {list.length === 0 && <p class="bk-note">{t('bunker.setup.namesEmpty')}</p>}
          <ol class="bk-roster__list">
            {list.map((p) => (
              <li key={p.id} class={p.present ? 'bk-person' : 'bk-person is-off'}>
                <label class="bk-person__check">
                  <input type="checkbox" checked={p.present} onChange={() => togglePerson(p.id)} aria-label={t('bunker.setup.namePlays', { name: p.name })} />
                  <span class="bk-person__box" aria-hidden="true">
                    <Icon name="check" size={16} />
                  </span>
                  <span class="bk-person__name" dir="auto">
                    {p.name}
                  </span>
                </label>
                <IconButton icon="trash" label={t('bunker.setup.nameRemove', { name: p.name })} onClick={() => remove(p.id)} />
              </li>
            ))}
          </ol>
          {present > MAX_PLAYERS && <p class="bk-note">{t('bunker.setup.namesTooMany', { max: MAX_PLAYERS })}</p>}
          {present < MIN_PLAYERS && list.length > 0 && <p class="bk-note bk-note--warn">{t('bunker.setup.namesTooFew', { n: present, min: MIN_PLAYERS })}</p>}
        </div>
      )}
    </Sheet>
  );
}

/* ─────────────────────────── Plan, timers ─────────────────────────── */

/** `count`: the table size when it does not come from this setup (online: the room). */
export function PlanSheet({ open, onClose, count = playerCount.value }: { open: boolean; onClose: () => void; count?: number }) {
  const s = setup.value;
  const kind = planFor(count);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('bunker.setup.plan')}
      footer={
        <Button kind="primary" block onClick={onClose}>
          {t('bunker.setup.done')}
        </Button>
      }
    >
      <Segmented<PlanSetting>
        label={t('bunker.setup.plan')}
        value={s.plan}
        onChange={(plan) => patchSetup({ plan })}
        options={[
          { value: 'auto', label: t('bunker.setup.planAuto') },
          { value: 'quick', label: t('bunker.setup.planQuick') },
          { value: 'full', label: t('bunker.setup.planFull') },
        ]}
      />
      <p class="bk-note bk-sheet-note">{kind === 'quick' ? t('bunker.setup.planQuickHint') : t('bunker.setup.planFullHint')}</p>
      {suggestQuick(count, kind) && <p class="bk-hint">{t('bunker.setup.quickHint')}</p>}
    </Sheet>
  );
}

export function TimersSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = setup.value;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('bunker.setup.timers')}
      footer={
        <Button kind="primary" block onClick={onClose}>
          {t('bunker.setup.done')}
        </Button>
      }
    >
      <p class="bk-field-label">{t('bunker.setup.speech')}</p>
      <Segmented<number> label={t('bunker.setup.speech')} value={s.speech} onChange={(speech) => patchSetup({ speech })} options={SPEECH_OPTIONS.map((v) => ({ value: v, label: secLabel(v) }))} />
      <p class="bk-field-label bk-sheet-gap">{t('bunker.setup.discussion')}</p>
      <Segmented<number>
        label={t('bunker.setup.discussion')}
        value={s.discussion}
        onChange={(discussion) => patchSetup({ discussion })}
        options={DISCUSSION_OPTIONS.map((v) => ({ value: v, label: secLabel(v) }))}
      />
    </Sheet>
  );
}

/* ─────────────────────────── Modules ─────────────────────────── */

export function ModulesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [ask, setAsk] = useState<null | 'adult' | string>(null);
  const confirm16 = (id: 'adult' | string) => setAsk(id);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('bunker.setup.modules')}
      footer={
        <Button kind="primary" block onClick={onClose}>
          {t('bunker.setup.done')}
        </Button>
      }
    >
      <Toggle checked disabled onChange={() => {}} label={t('bunker.modules.base')} hint={t('bunker.setup.baseOn')} />
      <Toggle checked={prefs.value.adult} onChange={setAdult} label={t('bunker.modules.adultToggle')} />
      {userModules.value.map((m) => (
        <Toggle
          key={m.entry.id}
          checked={m.entry.enabled}
          onChange={(on) => (on && m.module.rating === '16' ? confirm16(m.entry.id) : setModuleEnabled(m.entry.id, on))}
          label={
            <>
              {m.module.name || t('bunker.logic.untitledModule')}
              {m.module.rating === '16' && <span class="bk-16"> {t('bunker.library.rating16')}</span>}
            </>
          }
        />
      ))}
      <button
        type="button"
        class="bk-link"
        onClick={() => {
          onClose();
          navigate({ name: 'bunker/library' });
        }}
      >
        {t('bunker.setup.library')} ›
      </button>
      <Dialog
        open={ask !== null}
        title={t('bunker.setup.adultConfirmTitle')}
        onClose={() => setAsk(null)}
        actions={[
          {
            label: t('bunker.setup.adultConfirmYes'),
            kind: 'primary',
            onClick: () => {
              if (ask === 'adult') setAdult(true);
              else if (ask) setModuleEnabled(ask, true);
              setAsk(null);
            },
          },
          { label: t('bunker.setup.adultConfirmNo'), kind: 'secondary', onClick: () => setAsk(null) },
        ]}
      >
        <p>{t('bunker.setup.adultConfirmBody')}</p>
      </Dialog>
    </Sheet>
  );
}
