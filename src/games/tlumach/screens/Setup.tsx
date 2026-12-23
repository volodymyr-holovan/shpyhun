/**
 * «Тлумач» setup (docs/concepts/11-tlumach.md §2.2): everything has a default, so «Далі» works at
 * once. The number of teams is the one big number; the word levels are right here, because they decide
 * whether children can play.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { BottomBar, Button, Row, Screen, Segmented, Sheet, Stepper, Toggle, TopBar } from '../../../core/ui/components';
import { navigate } from '../../../core/ui/nav';
import { t } from '../../../core/i18n';
import { LEVELS } from '../content/lint';
import { MAX_TEAMS, MIN_TEAMS, SECONDS, TARGETS } from '../logic/engine';
import { TEAM_NAME_MAX } from '../logic/names';
import { loadWords, newGame, patchSetup, retryWords, setTeamCount, setTeamName, setup, shuffleNames, targetFor, toggleLevel, wordsState } from '../state/store';

const HINTS = { easy: 'tlumach.levels.easyHint', normal: undefined, hard: 'tlumach.levels.hardHint' } as const;

export function SetupScreen() {
  const s = setup.value;
  const [sheet, setSheet] = useState(false);
  const [rename, setRename] = useState<number | null>(null);
  useEffect(() => {
    void loadWords();
  }, []);
  const state = wordsState.value;
  const next = () => {
    newGame();
    navigate({ name: 'tlumach/game' });
  };
  return (
    <Screen name="tlumach-setup" game="tlumach" night>
      <TopBar title={t('tlumach.setup.title')} />
      <div class="tl-setup">
        <section class="tl-setup__count">
          <p class="tl-label">{t('tlumach.setup.teams')}</p>
          <Stepper size="lg" label={t('tlumach.setup.teamsStepper')} value={s.teams.length} min={MIN_TEAMS} max={MAX_TEAMS} onChange={setTeamCount} />
          <div class="tl-names">
            {s.teams.map((name, i) => (
              <button type="button" class="tl-names__one" key={i} aria-label={t('tlumach.setup.rename', { name })} onClick={() => setRename(i)}>
                <span dir="auto">{name}</span>
              </button>
            ))}
          </div>
          <button type="button" class="tl-link" onClick={shuffleNames}>
            {t('tlumach.setup.shuffle')}
          </button>
        </section>
        <section class="tl-setup__words">
          <p class="tl-label">{t('tlumach.setup.words')}</p>
          {LEVELS.map((l) => (
            <Toggle
              key={l}
              checked={s.levels.includes(l)}
              // The last level stays on: a game needs words.
              disabled={s.levels.length === 1 && s.levels[0] === l}
              onChange={(on) => toggleLevel(l, on)}
              label={t(`tlumach.levels.${l}`)}
              hint={HINTS[l] ? t(HINTS[l]) : undefined}
            />
          ))}
        </section>
        <div class="tl-setup__rows">
          <Row label={t('tlumach.setup.score')} value={t('tlumach.setup.scoreValue', { sec: t('tlumach.setup.sec', { n: s.sec }), n: targetFor(s) })} onClick={() => setSheet(true)} />
        </div>
      </div>

      {state === 'failed' ? (
        <BottomBar note={t('tlumach.words.failed')}>
          <Button kind="primary" size="lg" block onClick={retryWords}>
            {t('tlumach.words.retry')}
          </Button>
        </BottomBar>
      ) : (
        <BottomBar>
          <Button kind="primary" size="lg" block disabled={state !== 'ready'} onClick={next}>
            {state === 'ready' ? t('tlumach.setup.next') : t('tlumach.setup.loading')}
          </Button>
        </BottomBar>
      )}

      {rename !== null && <RenameSheet i={rename} key={rename} onClose={() => setRename(null)} />}
      <ScoreSheet open={sheet} onClose={() => setSheet(false)} />
    </Screen>
  );
}

function RenameSheet({ i, onClose }: { i: number; onClose: () => void }) {
  const current = setup.value.teams[i] ?? '';
  const [name, setName] = useState(current);
  // The sheet has put the focus here; the old name is selected, so typing replaces it. (Selecting in the
  // focus event itself does not hold in Safari.)
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => field.current?.select(), []);
  const save = () => {
    if (name !== current) setTeamName(i, name);
    onClose();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title={t('tlumach.setup.renameTitle')}
      footer={
        <Button kind="primary" block onClick={save}>
          {t('tlumach.setup.done')}
        </Button>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <input
          ref={field}
          class="field"
          data-autofocus=""
          value={name}
          maxLength={TEAM_NAME_MAX}
          placeholder={current}
          aria-label={t('tlumach.setup.renameTitle')}
          autocomplete="off"
          autocapitalize="sentences"
          enterKeyHint="done"
          onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)}
        />
      </form>
    </Sheet>
  );
}

function ScoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = setup.value;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('tlumach.setup.score')}
      footer={
        <Button kind="primary" block onClick={onClose}>
          {t('tlumach.setup.done')}
        </Button>
      }
    >
      <div>
        <p class="tl-label">{t('tlumach.setup.time')}</p>
        <Segmented<number> label={t('tlumach.setup.time')} value={s.sec} onChange={(sec) => patchSetup({ sec })} options={SECONDS.map((v) => ({ value: v, label: t('tlumach.setup.sec', { n: v }) }))} />
      </div>
      <div>
        <p class="tl-label">{t('tlumach.setup.target')}</p>
        <Segmented<number | 'auto'>
          label={t('tlumach.setup.target')}
          value={s.target}
          onChange={(target) => patchSetup({ target })}
          options={[{ value: 'auto', label: t('tlumach.setup.targetAuto') }, ...TARGETS.map((v) => ({ value: v, label: String(v) }))]}
        />
        {s.target === 'auto' && <p class="tl-note">{t('tlumach.setup.targetHint', { n: targetFor(s) })}</p>}
      </div>
      <Toggle checked={s.lastForAll} onChange={(lastForAll) => patchSetup({ lastForAll })} label={t('tlumach.setup.lastForAll')} hint={t('tlumach.setup.lastForAllHint')} />
      <Toggle checked={s.penalty} onChange={(penalty) => patchSetup({ penalty })} label={t('tlumach.setup.penalty')} />
    </Sheet>
  );
}
