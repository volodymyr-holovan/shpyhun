/**
 * Read-only view of a built-in module: switch single locations off, hide the module,
 * or duplicate it into an editable copy.
 *
 * Class names introduced here (for the stylist):
 *   lib-builtin             – screen body wrapper
 *   lib-builtin__kicker     – small caption above the name ("Вбудований модуль · Місця")
 *   lib-builtin__name       – module name heading
 *   lib-builtin__desc       – description
 *   lib-builtin__hidden     – notice shown when the module is hidden (+ «Повернути»)
 *   lib-builtin__bar        – line with the counter and «Увімкнути всі»
 *   lib-builtin__count      – "20 з 24 у грі"
 *   lib-builtin__warn       – warning when fewer than 2 locations are on
 *   lib-builtin__list       – <ul> of locations, each row is the shared .toggle
 *   lib-builtin__loc        – one <li> (a good place for content-visibility: auto)
 *   lib-builtin__actions    – stack of the bottom actions
 *   lib-builtin__hint       – small explanation under an action
 */
import { useState } from 'preact/hooks';
import {
  builtinOriginal,
  deleteModule,
  duplicateModule,
  enableAllBuiltinLocations,
  getModule,
  getUserModule,
  toggleBuiltinLocation,
  undoDelete,
  unhideBuiltin,
} from '../../state/store';
import { TAG_LABELS } from '../../data/builtin';
import { dedupeKey } from '../../../../core/logic/text';
import { Button, Screen, Toggle, TopBar, toast } from '../../../../core/ui/components';
import { goBack, replace } from '../../../../core/ui/nav';
import { ExportSheet } from './ExportSheet';
import { noNewModuleText } from './Editor';

const NONE: ReadonlySet<string> = new Set();

export function BuiltinView({ id }: { id: string }) {
  const orig = builtinOriginal(id);
  const m = getModule(id); // undefined while the module is hidden
  const [exportOpen, setExportOpen] = useState(false);
  if (!orig) return null;

  const hidden = !m;
  const disabled = m?.disabled ?? NONE;
  const total = orig.locations.length;
  const active = m?.activeCount ?? total;
  const isOn = (loc: string) => !disabled.has(dedupeKey(loc));

  const duplicate = () => {
    const newId = duplicateModule(id);
    if (!newId) {
      toast(noNewModuleText());
      return;
    }
    const copy = getUserModule(newId);
    replace({ name: 'spy/module', id: newId });
    if (copy && copy.locations.length < active) {
      toast(`Скопійовано лише ${copy.locations.length} з ${active}: на решту забракло місця.`);
    } else {
      toast('Готово: це ваша копія, її можна змінювати.');
    }
  };

  const hide = () => {
    const snap = deleteModule(id);
    if (!snap) return;
    toast(`Модуль «${orig.name}» сховано`, { label: 'Скасувати', run: () => undoDelete(snap) });
    goBack();
  };

  const tag = TAG_LABELS[orig.tag] ?? orig.tag;

  return (
    <Screen name="module">
      <TopBar title={orig.name} />
      <div class="lib-builtin">
        <p class="lib-builtin__kicker">Вбудований модуль · {tag}</p>
        <h2 class="lib-builtin__name">{orig.name}</h2>
        {orig.description && <p class="lib-builtin__desc">{orig.description}</p>}

        {hidden ? (
          <div class="lib-builtin__hidden">
            <p>Модуль сховано: його немає ні в бібліотеці, ні в «Новій грі».</p>
            <Button kind="primary" icon="undo" onClick={() => unhideBuiltin(id)}>
              Повернути
            </Button>
          </div>
        ) : (
          <>
            <div class="lib-builtin__bar">
              <p class="lib-builtin__count" aria-live="polite">
                {active === total ? `Усі ${total} у грі` : `${active} з ${total} у грі`}
              </p>
              {active < total && (
                <Button kind="ghost" icon="check" onClick={() => enableAllBuiltinLocations(id)}>
                  Увімкнути всі
                </Button>
              )}
            </div>
            {active === 0 && <p class="lib-builtin__warn">Усі локації вимкнено — у гру цей модуль не потрапить.</p>}
            {active === 1 && <p class="lib-builtin__warn">Увімкнено лише одну локацію — самого цього модуля для гри не вистачить.</p>}
          </>
        )}

        <ul class="lib-builtin__list">
          {orig.locations.map((loc) => (
            <li class="lib-builtin__loc" key={loc}>
              <Toggle checked={isOn(loc)} disabled={hidden} label={loc} onChange={(on) => toggleBuiltinLocation(id, loc, on)} />
            </li>
          ))}
        </ul>

        <div class="lib-builtin__actions">
          <Button kind="primary" block icon="copy" onClick={duplicate}>
            Створити копію
          </Button>
          <p class="lib-builtin__hint">
            Вбудований модуль змінити не можна, а копію — як завгодно.
            {active < total ? ' Вимкнені локації в копію не потраплять.' : ''}
          </p>
          <Button kind="secondary" block icon="share" onClick={() => setExportOpen(true)}>
            Поділитися
          </Button>
          {!hidden && (
            <>
              <Button kind="ghost" block icon="hide" onClick={hide}>
                Сховати модуль
              </Button>
              <p class="lib-builtin__hint">Повернути його можна будь-коли: «Сховані модулі» внизу бібліотеки.</p>
            </>
          )}
        </div>
      </div>

      {exportOpen && (
        <ExportSheet
          modules={[{ name: orig.name, description: orig.description, locations: orig.locations.filter(isOn) }]}
          onClose={() => setExportOpen(false)}
        />
      )}
    </Screen>
  );
}
