/**
 * «Модулі» — the module library: browse, search, create, import, export.
 * No "in game" switches here: modules are picked only in game setup.
 *
 * Class names introduced here (for the stylist):
 *   lib-home              – screen body wrapper
 *   lib-home__search      – wrapper around the shared SearchField
 *   lib-home__section     – one group (Ваші модулі / Місця / Тварини / …)
 *   lib-home__head        – group heading row (title + optional action)
 *   lib-home__title       – group heading text
 *   lib-home__list        – <ul> of module rows in a group
 *   lib-home__empty       – wrapper of the "nothing found" state (shared .empty inside)
 *   lib-home__hidden-link – footer link «Сховані модулі (N)»
 *   lib-item              – <li> around one module row (the shared .row button inside)
 *   lib-item__name        – module name inside .row__label (user text)
 *   lib-item__desc        – one-line description under the name (ellipsis)
 *   lib-item__match       – "Знайдено: Аеропорт, Аптека" when the search hit locations
 *   lib-item__count       – "24 локації" / "20 з 24" (inside .row__value)
 *   lib-item__count--partial – modifier: some built-in locations are switched off
 *   lib-hidden            – <ul> in the «Сховані модулі» sheet
 *   lib-hidden__item      – one hidden module (text + «Повернути»)
 *   lib-hidden__text      – name + count column
 *   lib-hidden__name      – module name
 *   lib-hidden__count     – "24 локації"
 *   lib-hidden__hint      – explanation at the top of that sheet
 */
import { Fragment } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { createModule, hiddenBuiltins, library, unhideBuiltin, userModules, type LibModule } from '../../state/store';
import { BUILTIN_MODULES, TAG_LABELS } from '../../data/builtin';
import { t, tn } from '../../../../core/i18n';
import { DifficultyMark } from './DifficultyMark';
import { searchKey } from '../../logic/pool';
import { BottomBar, Button, Empty, Row, Screen, SearchField, Sheet, TopBar, toast } from '../../../../core/ui/components';
import { navigate } from '../../../../core/ui/nav';
import { ImportSheet } from './ImportSheet';
import { ExportSheet } from './ExportSheet';
import { markFresh, noNewModuleText } from './Editor';

const USER_TAG = 'свої';
/** Your modules first, then built-in groups in the order the content is sorted in. */
const TAG_ORDER: string[] = [USER_TAG, ...new Set(BUILTIN_MODULES.map((m) => m.tag))];
const MAX_HITS = 3;

// Search keys per location list; arrays are replaced (not mutated) on every edit,
// so a WeakMap keyed by the array is an exact cache.
const keyCache = new WeakMap<readonly string[], string[]>();
function locationKeys(list: readonly string[]): string[] {
  let keys = keyCache.get(list);
  if (!keys) {
    keys = list.map(searchKey);
    keyCache.set(list, keys);
  }
  return keys;
}

interface Item {
  m: LibModule;
  /** Locations that matched the search (when the name did not). */
  hits: string[];
  more: number;
}

function countText(m: LibModule): string {
  const total = m.locations.length;
  return m.activeCount < total ? t('spy.library.list.partialCount', { active: m.activeCount, total }) : tn('core.units.location', total);
}

function warnText(m: LibModule): string | undefined {
  if (m.activeCount >= 2) return undefined;
  if (m.activeCount === 1) return t('spy.library.list.warnTooFew');
  return m.builtin ? t('spy.library.list.warnAllOff') : t('spy.library.list.warnEmpty');
}

export function LibraryScreen() {
  const lib = library.value;
  const hidden = hiddenBuiltins.value;
  const mine = userModules.value;
  const [query, setQuery] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [hiddenOpen, setHiddenOpen] = useState(false);

  useEffect(() => {
    if (hidden.length === 0) setHiddenOpen(false);
  }, [hidden.length]);

  const q = searchKey(query);

  const sections = useMemo(() => {
    const groups = new Map<string, Item[]>();
    for (const m of lib) {
      let item: Item | null = null;
      if (!q || searchKey(m.name).includes(q)) {
        item = { m, hits: [], more: 0 };
      } else {
        const keys = locationKeys(m.locations);
        const hits: string[] = [];
        let count = 0;
        keys.forEach((k, i) => {
          if (!k.includes(q)) return;
          count++;
          if (hits.length < MAX_HITS) hits.push(m.locations[i]!);
        });
        if (count > 0) item = { m, hits, more: count - hits.length };
      }
      if (!item) continue;
      const list = groups.get(m.tag);
      if (list) list.push(item);
      else groups.set(m.tag, [item]);
    }
    const order = [...TAG_ORDER, ...[...groups.keys()].filter((t) => !TAG_ORDER.includes(t))];
    return order.filter((t) => groups.has(t)).map((tag) => ({ tag, items: groups.get(tag)! }));
  }, [lib, q]);

  const create = () => {
    const id = createModule({ name: t('spy.library.list.newModuleName'), description: '', locations: [] });
    if (!id) {
      toast(noNewModuleText());
      return;
    }
    markFresh(id);
    navigate({ name: 'spy/module', id });
  };

  return (
    <Screen name="library">
      <TopBar title={t('spy.library.list.title')} />
      <div class="lib-home">
        <div class="lib-home__search">
          <SearchField value={query} onInput={setQuery} placeholder={t('spy.library.list.searchPlaceholder')} />
        </div>

        {sections.length === 0 ? (
          <div class="lib-home__empty">
            <Empty title={t('spy.library.list.emptyTitle')}>
              <p>{t('spy.library.list.emptyText')}</p>
            </Empty>
          </div>
        ) : (
          sections.map((s) => (
            <section class="lib-home__section" key={s.tag} aria-label={TAG_LABELS[s.tag] ?? s.tag}>
              <div class="lib-home__head">
                <h2 class="lib-home__title">{TAG_LABELS[s.tag] ?? s.tag}</h2>
                {s.tag === USER_TAG && mine.length > 0 && (
                  <Button kind="ghost" icon="share" onClick={() => setExportOpen(true)}>
                    {t('spy.library.list.exportMine')}
                  </Button>
                )}
              </div>
              <ul class="lib-home__list">
                {s.items.map(({ m, hits, more }) => (
                  <li class="lib-item" key={m.id}>
                    <Row
                      onClick={() => navigate({ name: 'spy/module', id: m.id })}
                      warn={warnText(m)}
                      label={
                        <>
                          <span class="lib-item__name" dir="auto">
                            {m.name}
                          </span>
                          {m.description && (
                            <span class="lib-item__desc" dir="auto">
                              {m.description}
                            </span>
                          )}
                          {hits.length > 0 && (
                            <span class="lib-item__match">
                              {t('spy.library.list.matchPrefix')}{' '}
                              {hits.map((h, i) => (
                                <Fragment key={h}>
                                  {i > 0 && ', '}
                                  <bdi>{h}</bdi>
                                </Fragment>
                              ))}
                              {more > 0 && t('spy.library.list.matchMore', { count: more })}
                            </span>
                          )}
                        </>
                      }
                      value={
                        <span class="lib-item__meta">
                          <DifficultyMark level={m.difficulty} />
                          <span class={m.activeCount < m.locations.length ? 'lib-item__count lib-item__count--partial' : 'lib-item__count'}>
                            {countText(m)}
                          </span>
                        </span>
                      }
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}

        {hidden.length > 0 && (
          <button type="button" class="lib-home__hidden-link" onClick={() => setHiddenOpen(true)}>
            {t('spy.library.list.hiddenLink', { count: hidden.length })}
          </button>
        )}
      </div>

      <BottomBar>
        <Button kind="secondary" icon="download" onClick={() => setImportOpen(true)}>
          {t('spy.library.list.import')}
        </Button>
        <Button kind="primary" icon="plus" onClick={create}>
          {t('spy.library.list.create')}
        </Button>
      </BottomBar>

      {importOpen && <ImportSheet onClose={() => setImportOpen(false)} />}
      {exportOpen && mine.length > 0 && <ExportSheet modules={mine} onClose={() => setExportOpen(false)} />}
      {hiddenOpen && hidden.length > 0 && (
        <Sheet open onClose={() => setHiddenOpen(false)} title={t('spy.library.list.hiddenTitle')}>
          <p class="lib-hidden__hint">{t('spy.library.list.hiddenHint')}</p>
          <ul class="lib-hidden">
            {hidden.map((b) => (
              <li class="lib-hidden__item" key={b.id}>
                <span class="lib-hidden__text">
                  <span class="lib-hidden__name">{b.name}</span>
                  <span class="lib-hidden__count">{tn('core.units.location', b.locations.length)}</span>
                </span>
                <Button
                  kind="secondary"
                  icon="undo"
                  onClick={() => {
                    unhideBuiltin(b.id);
                    toast(t('spy.library.list.restored', { name: b.name }));
                  }}
                >
                  {t('spy.library.list.restore')}
                </Button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </Screen>
  );
}
