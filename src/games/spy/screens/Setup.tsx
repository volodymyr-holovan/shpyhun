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
import { countLabel, FORMS } from '../../../core/logic/text';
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
  if (n < MIN_PLAYERS) blocker = s.useNames ? `Позначте щонайменше ${MIN_PLAYERS} гравців, які грають сьогодні.` : '';
  else if (health === 'empty') blocker = 'Виберіть хоча б один модуль з локаціями.';
  else if (health === 'tooSmall') blocker = 'Потрібно щонайменше дві локації — додайте ще модуль.';

  const deal = () => {
    try {
      startGame();
      navigate({ name: 'spy/game' });
    } catch (e) {
      toast(e instanceof GameError ? e.message : 'Не вдалося роздати ролі.');
    }
  };

  const timerLabel = timerSec === 0 ? 'Без таймера' : `${Math.round(timerSec / 60)} хв${timerRaw === TIMER_AUTO ? ' · авто' : ''}`;
  const rulesOn = [s.rules.spyKnowsTheme && 'тема для шпигуна', s.rules.spiesKnowEachOther && 'шпигуни знайомі', !s.rules.allowRecheck && 'без перевірки ролі', s.rules.listSize > 0 && `${s.rules.listSize} у списку`].filter(Boolean);

  return (
    <Screen name="setup">
      <TopBar title="Нова гра" />
      <div class="setup">
        {/* Fastest path: the count and «Роздати ролі» dominate; names are an optional row under them. */}
        <section class="block block--players">
          <div class="block__head">
            <h2 class="block__title">Гравці</h2>
            <span class="block__count">{countLabel(n, FORMS.player)}</span>
          </div>
          {s.useNames ? (
            <>
              <Toggle checked={s.useNames} onChange={(useNames) => patchSetup({ useNames })} label="Грати з іменами" hint="Без імен на екрані буде «Гравець 1», «Гравець 2»…" />
              <RosterEditor />
            </>
          ) : (
            <>
              <CountPicker s={s} />
              <Toggle checked={s.useNames} onChange={(useNames) => patchSetup({ useNames })} label="Грати з іменами" hint="Без імен на екрані буде «Гравець 1», «Гравець 2»…" />
            </>
          )}
        </section>

        <section class="block">
          <h2 class="block__title">Режим</h2>
          <Segmented
            label="Режим гри"
            value={s.mode}
            onChange={(mode) => patchSetup({ mode })}
            options={[
              { value: 'words', label: 'Асоціації' },
              { value: 'questions', label: 'Питання' },
            ]}
          />
          <p class="block__hint">
            {s.mode === 'words' ? 'По колу кожен каже одне слово, пов’язане з локацією.' : 'Гравці ставлять одне одному питання про локацію.'}
          </p>
        </section>

        <section class="block">
          <div class="block__head">
            <h2 class="block__title">Шпигуни</h2>
            <span class="block__count">{countLabel(effectiveSpies.value, FORMS.spy)}</span>
          </div>
          <Segmented
            label="Кількість шпигунів"
            value={s.spies === 0 ? 'auto' : 'manual'}
            onChange={(v) => patchSetup({ spies: v === 'auto' ? 0 : autoSpies(Math.max(MIN_PLAYERS, n)) })}
            options={[
              { value: 'auto', label: `Авто · ${autoSpies(Math.max(MIN_PLAYERS, n))}` },
              { value: 'manual', label: 'Вручну' },
            ]}
          />
          {s.spies !== 0 && (
            <div class="block__row">
              <span class="block__label">Скільки</span>
              <Stepper label="шпигуни" value={effectiveSpies.value} min={1} max={maxSpies(Math.max(MIN_PLAYERS, n))} onChange={(spies) => patchSetup({ spies })} />
            </div>
          )}
          <p class="block__hint">
            {maxSpies(Math.max(MIN_PLAYERS, n)) === 1 && n < 7 ? 'Щоб грати з двома шпигунами, потрібно щонайменше 7 гравців.' : 'Мирних завжди щонайменше вдвічі більше, ніж шпигунів.'}
          </p>
        </section>

        <section class="block block--rows">
          <Row
            icon="stack"
            label="Модулі"
            value={mods.length ? `${mods.length} · ${countLabel(pool.length, FORMS.location)}` : 'не вибрано'}
            warn={health === 'small' ? 'Мало локацій — шпигуну буде легко' : health === 'large' && s.rules.listSize === 0 ? 'Багато локацій — шпигуну буде важко' : undefined}
            onClick={() => setSheet('modules')}
          />
          <Row icon="timer" label="Таймер" value={timerLabel} onClick={() => setSheet('timer')} />
          <Row icon="dice" label="Додаткові правила" value={rulesOn.length ? `увімкнено ${rulesOn.length}` : 'стандартні'} onClick={() => setSheet('rules')} />
        </section>
      </div>

      <BottomBar note={blocker || undefined}>
        <Button kind="primary" size="lg" block disabled={!!blocker} onClick={deal}>
          Роздати ролі
          {!blocker && n >= MIN_PLAYERS && <span class="btn__count"> · {countLabel(n, FORMS.player)}</span>}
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
        <Stepper label="гравці" value={s.count} min={MIN_PLAYERS} max={MAX_PLAYERS} onChange={(count) => patchSetup({ count })} />
      </div>
      <p class="block__hint block__hint--range">
        Від {MIN_PLAYERS} до {MAX_PLAYERS}. Імена — за бажанням.
      </p>
      <div class="chips" role="group" aria-label="Швидкий вибір">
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
      toast('Список задовгий. Видаліть тих, хто вже не грає.');
      return;
    }
    if (addPerson(name)) setName('');
  };
  const remove = (id: string) => {
    const snap = removePerson(id);
    if (snap) toast(`${snap.person.name}: видалено зі списку`, { label: 'Скасувати', run: () => restorePerson(snap) });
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
          placeholder="Ім’я гравця"
          aria-label="Ім’я нового гравця"
          autocomplete="off"
          autocapitalize="words"
          enterKeyHint="done"
          name="shp-new-player"
          onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)}
        />
        <IconButton icon="plus" label="Додати гравця" onClick={add} />
      </form>
      {list.length === 0 ? (
        <p class="block__hint">Додайте імена по черзі, як ви сидите за столом, — у тому ж порядку передаватимете телефон.</p>
      ) : (
        <>
          <p class="block__hint">Порядок списку — порядок передачі телефона. Зніміть позначку з тих, хто сьогодні не грає.</p>
          <ol class="roster__list">
            {list.map((p, i) => (
              <li key={p.id} class={['person', !p.present && 'is-off'].filter(Boolean).join(' ')}>
                <label class="person__check">
                  <input type="checkbox" checked={p.present} onChange={() => togglePerson(p.id)} aria-label={`${p.name} грає сьогодні`} />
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
                    aria-label="Нове ім’я"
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
                      <IconButton icon="up" label={`${p.name}: вище`} disabled={i === 0} onClick={() => movePerson(p.id, -1)} />
                      <IconButton icon="down" label={`${p.name}: нижче`} disabled={i === list.length - 1} onClick={() => movePerson(p.id, 1)} />
                    </>
                  ) : (
                    <IconButton icon="trash" label={`${p.name}: видалити`} onClick={() => remove(p.id)} />
                  )}
                </div>
              </li>
            ))}
          </ol>
          {list.length > 1 && (
            <button type="button" class="link roster__order" aria-pressed={ordering} onClick={() => setOrdering(!ordering)}>
              {ordering ? 'Готово з порядком' : 'Змінити порядок'}
            </button>
          )}
          {present < MIN_PLAYERS && <p class="block__warn">У грі: {countLabel(present, FORMS.player)} — потрібно щонайменше {MIN_PLAYERS}.</p>}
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
  const order = ['свої', ...Object.keys(TAG_LABELS).filter((t) => t !== 'свої')];
  const pool = activePool.value.length;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Модулі для гри"
      wide
      footer={
        <div class="sheet-total">
          <span>
            {selected.size ? `${countLabel(activeModules.value.length, FORMS.module)} · ${countLabel(pool, FORMS.location)}` : 'Нічого не вибрано'}
          </span>
          <Button kind="primary" onClick={onClose}>
            Готово
          </Button>
        </div>
      }
    >
      <SearchField value={q} onInput={setQ} placeholder="Пошук модуля або локації" />
      {order
        .filter((t) => groups.has(t))
        .map((t) => {
          const list = groups.get(t)!;
          const allOn = list.every((m) => selected.has(m.id));
          return (
            <section class="pick-group" key={t}>
              <div class="pick-group__head">
                <h3>{TAG_LABELS[t] ?? t}</h3>
                <button type="button" class="link" onClick={() => list.forEach((m) => toggleInGame(m.id, !allOn))}>
                  {allOn ? 'Зняти всі' : 'Вибрати всі'}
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
                      {m.description || countLabel(m.activeCount, FORMS.location)}
                    </span>
                  </span>
                  <span class="mod-pick__count">{m.activeCount}</span>
                </label>
              ))}
            </section>
          );
        })}
      {mods.length === 0 && <p class="muted">Нічого не знайшлося.</p>}
      <Button
        kind="ghost"
        icon="edit"
        block
        onClick={() => {
          onClose();
          navigate({ name: 'spy/library' });
        }}
      >
        Керувати модулями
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
    <Sheet open={open} onClose={onClose} title={`Таймер · ${s.mode === 'words' ? 'Асоціації' : 'Питання'}`} footer={<Button kind="primary" block onClick={onClose}>Готово</Button>}>
      <div class="chips chips--wrap" role="radiogroup" aria-label="Тривалість раунду">
        {TIMER_OPTS.map((o) => {
          const on = preset === o;
          const label = o === 0 ? 'Без таймера' : o === TIMER_AUTO ? `Авто · ${autoTimerMinutes(s.mode, n)} хв` : `${o} хв`;
          return (
            <button key={o} type="button" role="radio" aria-checked={on} class={['chip', on && 'is-on'].filter(Boolean).join(' ')} onClick={() => set(o <= 0 ? o : o * 60)}>
              {label}
            </button>
          );
        })}
      </div>
      <div class="block__row">
        <span class="block__label">Свій час, хв</span>
        <Stepper label="хвилини" value={minutes} min={1} max={60} onChange={(m) => set(m * 60)} />
      </div>
      <p class="block__hint">
        {s.mode === 'words'
          ? 'В асоціаціях таймер не обов’язковий: кола йдуть швидко.'
          : 'Авто: 6 хвилин на чотирьох і ще хвилина на кожних двох гравців — до 20.'}{' '}
        Таймер запам’ятовується окремо для кожного режиму.
      </p>
    </Sheet>
  );
}

function RulesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const r = setup.value.rules;
  const multi = activeModules.value.length >= 2;
  const spies = effectiveSpies.value;
  return (
    <Sheet open={open} onClose={onClose} title="Додаткові правила" footer={<Button kind="primary" block onClick={onClose}>Готово</Button>}>
      <Toggle
        checked={r.spyKnowsTheme}
        onChange={(v) => patchRules({ spyKnowsTheme: v })}
        label="Шпигун знає тему"
        hint={multi ? 'Шпигун бачить, з якого модуля локація.' : 'Діє, коли вибрано два модулі або більше.'}
      />
      <Toggle
        checked={r.spiesKnowEachOther}
        onChange={(v) => patchRules({ spiesKnowEachOther: v })}
        label="Шпигуни знають одне одного"
        hint={spies >= 2 ? 'Кожен шпигун бачить імена інших.' : 'Діє, коли шпигунів двоє або більше.'}
      />
      <Toggle
        checked={r.allowRecheck}
        onChange={(v) => patchRules({ allowRecheck: v })}
        label="Можна перевірити свою роль"
        hint="Під час раунду. Кожну перевірку бачать усі."
      />
      <div class="block">
        <h3 class="block__title">Локацій у списку для шпигуна</h3>
        <Segmented<ListSize>
          label="Розмір списку"
          value={r.listSize}
          onChange={(listSize) => patchRules({ listSize })}
          options={[
            { value: 0, label: 'Усі' },
            { value: 20, label: '20' },
            { value: 30, label: '30' },
          ]}
        />
        <p class="block__hint">Коли локацій сотні, шпигун не вгадає. Тоді в раунд потрапляє випадкова двадцятка чи тридцятка, і серед неї — справжня.</p>
      </div>
    </Sheet>
  );
}
