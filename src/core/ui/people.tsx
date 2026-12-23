/**
 * Who plays: the big count of a setup screen, and the sheet with the count or the names. One for
 * every game: the list of people belongs to the phone (state/roster.ts), and so does the number of
 * people in the room (state/table.ts).
 */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Button, IconButton, Sheet, Stepper, Toggle, toast } from './components';
import { Icon } from './icons';
import { addPerson, movePerson, NAME_MAX, removePerson, renamePerson, restorePerson, roster, ROSTER_MAX, togglePerson } from '../state/roster';
import { t, tn } from '../i18n';

export interface PeopleProps {
  /** The names are on: the players are the people marked in the list. */
  useNames: boolean;
  onUseNames: (on: boolean) => void;
  /** Players dealt in now (from the list when the names are on). */
  count: number;
  min: number;
  max: number;
  onCount: (n: number) => void;
  /** What the players are called without names, when it is not «Гравець 1». */
  unnamed?: string;
  /** The phone does not go round in the order of the list, so there is no order to change. */
  unordered?: boolean;
}

/** The one required thing on a setup screen: how many play. */
export function PeopleCount({ useNames, count, min, max, onCount }: PeopleProps) {
  return (
    <div class="people-count">
      {useNames ? (
        <p class="people-count__n">{count}</p>
      ) : (
        <Stepper size="lg" label={t('core.people.countLabel')} value={count} min={min} max={max} onChange={onCount} />
      )}
      <p class="people-count__unit">{tn(useNames ? 'core.people.countNamed' : 'core.people.count', count, { bare: true })}</p>
    </div>
  );
}

/**
 * `note`: a line about this game's own seat rules («Ведучого не рахуйте»). `action`: what follows from
 * the change in the middle of a game («Роздати ще раз») instead of «Готово».
 */
export function PeopleSheet({ open, onClose, note, action, ...p }: PeopleProps & { open: boolean; onClose: () => void; note?: ComponentChildren; action?: { label: string; onClick: () => void } }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('core.people.title')}
      footer={
        <Button kind="primary" block disabled={!!action && p.count < p.min} onClick={action?.onClick ?? onClose}>
          {action?.label ?? t('core.people.done')}
        </Button>
      }
    >
      {note && <p class="block__hint">{note}</p>}
      {!p.useNames && <PeopleCount {...p} />}
      <Toggle checked={p.useNames} onChange={p.onUseNames} label={t('core.people.useNames')} hint={p.useNames ? undefined : (p.unnamed ?? t('core.people.useNamesHint'))} />
      {p.useNames && <Names {...p} />}
    </Sheet>
  );
}

function Names({ min, max, unordered }: PeopleProps) {
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [ordering, setOrdering] = useState(false);
  const list = roster.value;
  const present = list.filter((p) => p.present).length;

  const add = () => {
    if (!name.trim()) return;
    if (list.length >= ROSTER_MAX) return toast(t('core.people.full'));
    if (addPerson(name)) setName('');
  };
  const remove = (id: string) => {
    const snap = removePerson(id);
    if (snap) toast(t('core.people.removed', { name: snap.person.name }), { label: t('core.people.undo'), run: () => restorePerson(snap) });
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
          maxLength={NAME_MAX}
          placeholder={t('core.people.namePlaceholder')}
          aria-label={t('core.people.newName')}
          autocomplete="off"
          autocapitalize="words"
          enterKeyHint="done"
          name="shp-new-player"
          onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)}
        />
        <IconButton icon="plus" label={t('core.people.add')} class="icon-btn--tone" onClick={add} />
      </form>
      {!unordered && <p class="block__hint">{list.length === 0 ? t('core.people.empty') : t('core.people.hint')}</p>}
      {list.length > 0 && (
        <ol class="roster__list">
          {list.map((p, i) => (
            <li key={p.id} class={p.present ? 'person' : 'person is-off'}>
              <label class="person__check">
                <input type="checkbox" class="check-input" checked={p.present} onChange={() => togglePerson(p.id)} aria-label={t('core.people.playsToday', { name: p.name })} />
                <span class="checkbox" aria-hidden="true">
                  <Icon name="check" size={18} />
                </span>
              </label>
              {editing === p.id ? (
                <input
                  class="field person__input"
                  value={draft}
                  maxLength={NAME_MAX}
                  autoFocus
                  autocomplete="off"
                  aria-label={t('core.people.rename')}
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
              {ordering ? (
                <>
                  <IconButton icon="up" label={t('core.people.up', { name: p.name })} disabled={i === 0} onClick={() => movePerson(p.id, -1)} />
                  <IconButton icon="down" label={t('core.people.down', { name: p.name })} disabled={i === list.length - 1} onClick={() => movePerson(p.id, 1)} />
                </>
              ) : (
                <IconButton icon="trash" label={t('core.people.remove', { name: p.name })} onClick={() => remove(p.id)} />
              )}
            </li>
          ))}
        </ol>
      )}
      {list.length > 1 && !unordered && (
        <button type="button" class="link roster__order" aria-pressed={ordering} onClick={() => setOrdering(!ordering)}>
          {ordering ? t('core.people.orderDone') : t('core.people.order')}
        </button>
      )}
      {present < min && <p class="block__warn">{t('core.people.tooFew', { n: present, min })}</p>}
      {present > max && <p class="block__warn">{t('core.people.tooMany', { n: present, max })}</p>}
    </div>
  );
}
