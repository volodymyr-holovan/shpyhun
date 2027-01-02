/**
 * The page of games (docs/concepts/17-many-games.md): search, chips and shelves. Behind the magnifier
 * while the menu shows every game at once, and the menu itself when there are more (FIELDS_MAX). A chunk
 * of its own; the words of the search are another one per language (src/i18n/find).
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { gamesHere, playable } from '../../games/registry';
import type { GameDefinition } from '../../games/types';
import { TAGS, type Kind, type Tag } from '../../games/kinds';
import { Button, IconButton, Screen, SearchField, Sheet, Stepper } from '../ui/components';
import { Icon } from '../ui/icons';
import { goBack, navDir, navigate, route } from '../ui/nav';
import { flood } from '../ui/flood';
import { Finder, TEXT_MAX, type FindLanguage, type FindTexts, type Found } from '../logic/find';
import { isFiltered, matches, NO_FILTER, offered, seats, shelves, type Filter, type People } from '../logic/shelf';
import { favourites, lastPlayed, toggleFavourite, wanted } from '../state/games';
import { PEOPLE_MAX, people, rememberPeople } from '../state/table';
import { perLanguage, t, tn } from '../i18n';
import type { GameScreens } from '../ui/lazy-game';
import { ComingField, MenuTools, News, Notices, RoomDoor } from './Menu';
import '../styles/games.css';

/* ─────────────────────────── Search ─────────────────────────── */

const words = signal<{ language: FindLanguage; texts: Readonly<Record<string, FindTexts>> } | null>(null);
const part = perLanguage<typeof import('../../i18n/find/uk')>({ uk: () => import('../../i18n/find/uk'), de: () => import('../../i18n/find/de'), en: () => import('../../i18n/find/en') }, (m) => {
  words.value = m;
});
const NO_TEXTS: FindTexts = { other: '', about: '', look: '', does: '' };

/** Built once per language, in an idle moment after the page has opened, or at the first letter if that comes sooner. */
function useFinder(games: readonly GameDefinition[]): () => Finder | null {
  const from = words.value;
  const built = useRef<{ from: unknown; games: unknown; finder: Finder } | null>(null);
  const get = () => {
    if (!from) return null;
    if (built.current?.from !== from || built.current.games !== games) {
      const all = games.map((g) => ({ id: g.id, name: t(g.titleKey), description: t(g.descriptionKey), kind: g.kind, tags: g.tags, players: g.players, texts: from.texts[g.id] ?? NO_TEXTS }));
      built.current = { from, games, finder: new Finder(all, from.language) };
    }
    return built.current.finder;
  };
  useEffect(() => void part.load().catch(() => {}), []);
  useEffect(() => {
    if (!from) return;
    const id = setTimeout(get, 120);
    return () => clearTimeout(id);
  }, [from, games]);
  return get;
}

/* ─────────────────────────── One game ─────────────────────────── */

/** As many of the words as stand beside the picture on the narrowest screen, the first one in any case. */
const brief = (words: readonly string[]): string => words.reduce((line, w) => (line.length + w.length > 15 ? line : `${line}, ${w}`));

function Field({ g, why }: { g: GameDefinition; why?: readonly string[] }) {
  const art = useMemo(() => g.tile(), [g]);
  const [min, max] = g.players;
  const name = t(g.titleKey);
  const fav = favourites.value.includes(g.id);
  const unfinished = g.hasUnfinished();
  return (
    <li class={`game-tile game-tile--${g.id} game-tile--low`}>
      <button
        type="button"
        class="game-tile__open"
        aria-label={`${name}. ${unfinished ? `${t('core.menu.unfinished')}.` : t(g.descriptionKey)}`}
        onClick={(e) => {
          void flood((e.currentTarget as HTMLElement).parentElement!, async () => g.load(), () => navigate(g.home));
        }}
      >
        <span class="game-tile__art" aria-hidden="true">
          {art}
        </span>
        <span class="game-tile__name" aria-hidden="true">
          {name}
        </span>
        {unfinished ? (
          <span class="game-tile__unfinished" aria-hidden="true">
            {t('core.menu.unfinished')}
          </span>
        ) : (
          <span class="game-tile__players" aria-hidden="true">
            {why?.length ? brief(why) : t('core.menu.playersRange', { min, max, noun: tn('core.units.player', max, { bare: true }) })}
          </span>
        )}
      </button>
      <button type="button" class="game-tile__star" aria-pressed={fav} aria-label={t('core.menu.favourite', { game: name })} onClick={() => toggleFavourite(g.id)}>
        <Icon name="star" />
      </button>
    </li>
  );
}

const Fields = ({ games, why, label }: { games: readonly GameDefinition[]; why?: ReadonlyMap<string, readonly string[]>; label?: string }) => (
  <ul class="fields" aria-label={label}>
    {games.map((g) =>
      playable(g) ? (
        <Field key={g.id} g={g} why={why?.get(g.id)} />
      ) : (
        <li key={g.id}>
          <ComingField g={g} low />
        </li>
      ),
    )}
  </ul>
);

/* ─────────────────────────── The chips and their sheets ─────────────────────────── */

const ofUs = (p: People): string => t(p.min === p.max ? 'core.menu.us' : p.max >= PEOPLE_MAX ? 'core.menu.usFrom' : 'core.menu.usRange', { min: p.min, max: p.max });
const kindName = (k: Kind): string => t(`core.menu.kinds.${k}`);
const tagName = (x: Tag): string => t(`core.menu.tags.${x}`);

function Chip({ on, onClick, children, label, toggle }: { on: boolean; onClick: () => void; children: ComponentChildren; label?: string; toggle?: boolean }) {
  return (
    <button type="button" class={on ? 'chip is-on' : 'chip'} aria-pressed={toggle ? on : undefined} aria-haspopup={toggle ? undefined : 'dialog'} aria-label={label} onClick={onClick}>
      {children}
    </button>
  );
}

function PeopleFilter({ open, onClose, value, onPick }: { open: boolean; onClose: () => void; value: People | null; onPick: (p: People | null) => void }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (open) setN(value?.min ?? people.peek() ?? 5);
  }, [open]);
  const pick = (p: People | null) => {
    onPick(p);
    onClose();
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('core.menu.howMany')}
      footer={
        <>
          <Button
            kind="primary"
            block
            onClick={() => {
              rememberPeople(n);
              pick({ min: n, max: n });
            }}
          >
            {t('core.menu.showForUs')}
          </Button>
          <Button block onClick={() => pick(null)}>
            {t('core.menu.anyNumber')}
          </Button>
        </>
      }
    >
      <div class="people-count">
        <Stepper size="lg" label={t('core.people.countLabel')} value={n || 5} min={2} max={PEOPLE_MAX} onChange={setN} />
        <p class="people-count__unit">{tn('core.people.count', n || 5, { bare: true })}</p>
      </div>
    </Sheet>
  );
}

function KindFilter({ open, onClose, games, filter, onFilter }: { open: boolean; onClose: () => void; games: readonly GameDefinition[]; filter: Filter; onFilter: (f: Filter) => void }) {
  const { kinds, tags } = offered(games, TAGS);
  const n = games.filter((g) => matches(g, filter, favourites.value)).length;
  const flip = (x: Tag) => onFilter({ ...filter, tags: filter.tags.includes(x) ? filter.tags.filter((y) => y !== x) : [...filter.tags, x] });
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('core.menu.which')}
      footer={
        <>
          <Button kind="primary" block disabled={!n} onClick={onClose}>
            {n ? tn('core.menu.show', n) : t('core.menu.noneSuch')}
          </Button>
          <Button block disabled={!filter.kind && !filter.tags.length} onClick={() => onFilter({ ...filter, kind: null, tags: [] })}>
            {t('core.menu.anyKind')}
          </Button>
        </>
      }
    >
      <div class="chips" role="group" aria-label={t('core.menu.which')}>
        {kinds.map((k) => (
          <Chip key={k} toggle on={filter.kind === k} onClick={() => onFilter({ ...filter, kind: filter.kind === k ? null : k })}>
            {kindName(k)}
          </Chip>
        ))}
      </div>
      <div class="chips games-tags" role="group" aria-label={t('core.menu.andAlso')}>
        {tags.map((x) => (
          <Chip key={x} toggle on={filter.tags.includes(x)} onClick={() => flip(x)}>
            {tagName(x)}
          </Chip>
        ))}
      </div>
    </Sheet>
  );
}

/* ─────────────────────────── The page ─────────────────────────── */

export function GamesScreen() {
  const all = gamesHere();
  const games = useMemo(() => all, [all.length, all[0]]);
  const finder = useFinder(games);
  const { text, filter } = wanted.value;
  const [sheet, setSheet] = useState<'people' | 'kind' | null>(null);
  // Behind the magnifier; the menu itself has nowhere to go back to.
  const inside = route.value.name === 'games';

  // A field was tapped on the menu, so there is a cursor in this one. It goes when a finger moves the page.
  const search = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const input = search.current?.querySelector('input');
    if (inside && navDir.peek() === 'fwd') input?.focus({ preventScroll: true });
    const drop = () => input?.blur();
    window.addEventListener('touchmove', drop, { passive: true });
    return () => window.removeEventListener('touchmove', drop);
  }, []);

  const change = (next: Partial<typeof wanted.value>) => {
    wanted.value = { ...wanted.value, ...next };
    window.scrollTo(0, 0);
  };

  const answer = text.trim() ? (finder()?.find(text) ?? null) : null;
  // What the text says about the number stands above the chip.
  const now: Filter = answer?.people ? { ...filter, people: null } : filter;
  const byId = new Map(games.map((g) => [g.id, g]));
  const found: Found[] = answer?.games ?? [];
  const list = (answer ? found.map((f) => byId.get(f.id)!) : games).filter((g) => matches(g, now, favourites.value));
  const flat = !!answer || isFiltered(filter);
  const us = answer?.people ?? filter.people;
  const kinds = [filter.kind && kindName(filter.kind), ...filter.tags.map(tagName)].filter(Boolean).join(', ');
  const none = !list.length || answer?.missed;

  return (
    <Screen name="games">
      <header class="games-top">
        <div class="games-top__row" ref={search}>
          {inside && <IconButton icon="back" label={t('core.common.back')} onClick={goBack} />}
          <SearchField value={text} max={TEXT_MAX} onInput={(v) => change({ text: v })} placeholder={t('core.menu.find')} />
          {!inside && <MenuTools />}
        </div>
        <div class="chips games-chips">
          <Chip on={!!us} onClick={() => setSheet('people')}>
            {us ? ofUs(us) : t('core.menu.howMany')}
          </Chip>
          {(favourites.value.length > 0 || filter.fav) && (
            <Chip toggle on={filter.fav} label={t('core.menu.favourites')} onClick={() => change({ filter: { ...filter, fav: !filter.fav } })}>
              <Icon name="star" />
            </Chip>
          )}
          <Chip on={!!kinds} onClick={() => setSheet('kind')}>
            <span class="games-chips__long">{kinds || t('core.menu.which')}</span>
          </Chip>
        </div>
      </header>
      {!inside && <News />}
      {!inside && (
        <div class="menu__notices">
          <Notices />
        </div>
      )}
      <p class="visually-hidden" role="status">
        {flat ? (none ? t('core.menu.notFound') : tn('core.menu.found', list.length)) : ''}
      </p>
      {flat ? (
        <>
          {none && (
            <div class="games-none">
              <p class="games-none__say">{t(answer ? 'core.menu.notFound' : 'core.menu.noneSuch')}</p>
              {list.length ? <p>{t('core.menu.butThese')}</p> : isFiltered(filter) && <Button onClick={() => change({ filter: NO_FILTER })}>{t('core.menu.all')}</Button>}
            </div>
          )}
          <Fields games={list} why={answer && !answer.missed ? new Map(found.map((f) => [f.id, f.words])) : undefined} label={t('core.menu.gamesLabel')} />
        </>
      ) : (
        shelves(games, (g) => g.hasUnfinished(), favourites.value, lastPlayed.value).map((s) => (
          <section key={s.id} class="games-shelf">
            <h2 class="games-shelf__name">{s.id === 'yours' ? t('core.menu.yours') : kindName(s.id)}</h2>
            <Fields games={s.games} />
          </section>
        ))
      )}
      {!inside && <RoomDoor />}
      <PeopleFilter open={sheet === 'people'} onClose={() => setSheet(null)} value={us} onPick={(p) => change({ filter: { ...filter, people: p } })} />
      <KindFilter open={sheet === 'kind'} onClose={() => setSheet(null)} games={games.filter((g) => !us || seats(g, us))} filter={filter} onFilter={(f) => change({ filter: f })} />
    </Screen>
  );
}

export const screens: GameScreens = { render: () => <GamesScreen /> };
