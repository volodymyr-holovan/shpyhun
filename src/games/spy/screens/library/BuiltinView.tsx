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
import { Button, Screen, TopBar, toast } from '../../../../core/ui/components';
import { Icon } from '../../../../core/ui/icons';
import { goBack, replace } from '../../../../core/ui/nav';
import { t } from '../../../../core/i18n';
import { DifficultyMark } from './DifficultyMark';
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
      toast(t('spy.library.builtin.copyPartial', { copied: copy.locations.length, total: active }));
    } else {
      toast(t('spy.library.builtin.copyDone'));
    }
  };

  const hide = () => {
    const snap = deleteModule(id);
    if (!snap) return;
    toast(t('spy.library.builtin.hiddenToast', { name: orig.name }), { label: t('core.common.cancel'), run: () => undoDelete(snap) });
    goBack();
  };

  const tag = TAG_LABELS[orig.tag] ?? orig.tag;

  return (
    <Screen name="module">
      <TopBar title={orig.name} />
      <div class="lib-builtin">
        <p class="lib-builtin__kicker">{t('spy.library.builtin.kicker', { tag })}</p>
        <p class="lib-builtin__difficulty">
          <span>{t('spy.library.difficulty.label')}:</span> <DifficultyMark level={orig.difficulty} word />
        </p>
        <h2 class="lib-builtin__name">{orig.name}</h2>
        {orig.description && <p class="lib-builtin__desc">{orig.description}</p>}

        {hidden ? (
          <div class="lib-builtin__hidden">
            <p>{t('spy.library.builtin.hiddenNotice')}</p>
            <Button kind="primary" icon="undo" onClick={() => unhideBuiltin(id)}>
              {t('spy.library.builtin.restore')}
            </Button>
          </div>
        ) : (
          <>
            <div class="lib-builtin__bar">
              <p class="lib-builtin__count" aria-live="polite">
                {active === total ? t('spy.library.builtin.allInGame', { total }) : t('spy.library.builtin.someInGame', { active, total })}
              </p>
              {active < total && (
                <Button kind="ghost" icon="check" onClick={() => enableAllBuiltinLocations(id)}>
                  {t('spy.library.builtin.enableAll')}
                </Button>
              )}
            </div>
            {active === 0 && <p class="lib-builtin__warn">{t('spy.library.builtin.warnNone')}</p>}
            {active === 1 && <p class="lib-builtin__warn">{t('spy.library.builtin.warnOne')}</p>}
          </>
        )}

        <ul class="lib-builtin__list">
          {orig.locations.map((loc) => (
            <li class="lib-builtin__loc" key={loc}>
              <label class={['mod-pick', 'lib-builtin__check', isOn(loc) && 'is-on'].filter(Boolean).join(' ')}>
                <input type="checkbox" checked={isOn(loc)} disabled={hidden} onChange={(e) => toggleBuiltinLocation(id, loc, (e.currentTarget as HTMLInputElement).checked)} />
                <span class="mod-pick__box" aria-hidden="true">
                  <Icon name="check" size={16} />
                </span>
                <span class="mod-pick__name" dir="auto">
                  {loc}
                </span>
              </label>
            </li>
          ))}
        </ul>

        <div class="lib-builtin__actions">
          <Button kind="primary" block icon="copy" onClick={duplicate}>
            {t('spy.library.builtin.duplicate')}
          </Button>
          <p class="lib-builtin__hint">
            {active < total ? t('spy.library.builtin.duplicateHintPartial') : t('spy.library.builtin.duplicateHint')}
          </p>
          <Button kind="secondary" block icon="share" onClick={() => setExportOpen(true)}>
            {t('spy.library.builtin.share')}
          </Button>
          {!hidden && (
            <>
              <Button kind="ghost" block icon="hide" onClick={hide}>
                {t('spy.library.builtin.hide')}
              </Button>
              <p class="lib-builtin__hint">{t('spy.library.builtin.hideHint')}</p>
            </>
          )}
        </div>
      </div>

      {exportOpen && (
        <ExportSheet
          modules={[{ name: orig.name, description: orig.description, difficulty: orig.difficulty, locations: orig.locations.filter(isOn) }]}
          onClose={() => setExportOpen(false)}
        />
      )}
    </Screen>
  );
}
