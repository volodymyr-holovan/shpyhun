/** What the app has today for more games than fit the menu (src/core/screens/Games.tsx), to compare with. */
import { useState } from 'preact/hooks';
import { KINDS, PLAYED, type Game, type Kind } from './games';
import { Beast } from './beasts';
import { Icon, IconBtn, paint, people, type Menu } from './kit';

export function Now({ games, open, find }: Menu) {
  const [fav, setFav] = useState<string[]>(PLAYED.slice(0, 3));
  const [only, setOnly] = useState(false);
  const field = (g: Game) => (
    <div class="now__field" key={g.id} style={paint(g)}>
      <button type="button" class="field" onClick={(e) => open(g, e.currentTarget)}>
        <span><b>{g.name}</b><small>{people(g.players)} гравців</small></span>
        <Beast id={g.beast} at="xMaxYMax" />
      </button>
      <button type="button" class={`now__star ${fav.includes(g.id) ? 'is-on' : ''}`} aria-pressed={fav.includes(g.id)} aria-label={`${g.name}: улюблена`} onClick={() => setFav((f) => (f.includes(g.id) ? f.filter((x) => x !== g.id) : [...f, g.id]))}><Icon name="star" /></button>
    </div>
  );
  const yours = games.filter((g) => fav.includes(g.id));
  return (
    <div class="now">
      <div class="now__top"><button type="button" onClick={find}><Icon name="find" />Знайти гру</button><IconBtn name="set" label="Налаштування" /></div>
      <div class="now__chips"><button type="button" onClick={find}>Скільки нас?</button><button type="button" class={only ? 'is-on' : ''} aria-pressed={only} aria-label="Улюблені" onClick={() => setOnly(!only)}><Icon name="star" /></button><button type="button" onClick={find}>Які ігри</button></div>
      {!!yours.length && <><h4>Ваші</h4><div class="now__list">{yours.map(field)}</div></>}
      {!only && (Object.keys(KINDS) as Kind[]).map((k) => [k, games.filter((g) => g.kind === k)] as const).filter(([, l]) => l.length).map(([k, l]) => <div key={k}><h4>{KINDS[k]}</h4><div class="now__list">{l.map(field)}</div></div>)}
    </div>
  );
}
