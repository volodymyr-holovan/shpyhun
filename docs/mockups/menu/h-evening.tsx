/** «Програма вечора»: the menu proposes, a game to warm up, a long one and one before leaving; any can be swapped. */
import { useMemo, useState } from 'preact/hooks';
import type { Game } from './games';
import { Beast } from './beasts';
import { Icon, IconBtn, Tools, paint, short, type Menu } from './kit';

type Act = 0 | 1 | 2;
const SUITS: Array<(g: Game) => boolean> = [(g) => g.min <= 15, (g) => g.min >= 25, (g) => g.min >= 15 && g.min <= 20];
const SAID = ['Для початку', 'Головна', 'Наостанок'];

const hours = (m: number) => {
  const h = Math.floor(m / 60);
  const rest = m % 60;
  const tail = rest ? ` ${rest} хв` : '';
  return h ? `${h === 1 ? 'годину' : `${h} години`}${tail}` : `${m} хв`;
};

export function Evening({ games, open, find }: Menu) {
  const [who, setWho] = useState(6);
  const [turns, setTurns] = useState<[number, number, number]>([0, 0, 0]);
  const fit = useMemo(() => games.filter((g) => g.players[0] <= who && who <= g.players[1]), [games, who]);
  const acts = useMemo(() => {
    const taken = new Set<string>();
    return SUITS.map((suits, k) => {
      const list = fit.filter((g) => suits(g) && !taken.has(g.id));
      const from = list.length ? list : fit.filter((g) => !taken.has(g.id));
      // Another start for each part, so that the first evening is not the first three of the list.
      const g = from[(turns[k]! * 1 + [2, 1, 3][k]!) % Math.max(1, from.length)];
      if (g) taken.add(g.id);
      return g;
    });
  }, [fit, turns]);
  const swap = (k: Act) => setTurns((t) => t.map((n, i) => (i === k ? n + 1 : n)) as [number, number, number]);
  const all = acts.reduce((s, g) => s + (g?.min ?? 0), 0);
  const chosen = new Set(acts.map((g) => g?.id));
  return (
    <div class="eve">
      <div class="eve__scroll">
        <div class="eve__top">
          <h4>Вечір на {hours(all)}</h4>
          <Tools find={find} />
        </div>
        <div class="eve__acts">
          {acts.map((g, k) => g && (
            <div key={k} class="act" style={{ ...paint(g), flexGrow: g.min + 14 }}>
              <button type="button" class="act__open" aria-label={g.name} onClick={(e) => open(g, (e.currentTarget as Element).parentElement)} />
              <Beast key={g.id} id={g.beast} at="xMaxYMax" />
              <b>{g.name}</b>
              <small>{SAID[k]}, {g.min} хв</small>
              <button type="button" class="act__swap" aria-label={`Інша гра замість «${g.name}»`} onClick={() => swap(k as Act)}><Icon name="swap" /></button>
            </div>
          ))}
        </div>
        <div class="eve__rest">
          {fit.filter((g) => !chosen.has(g.id)).map((g) => (
            <button type="button" class="field" key={g.id} style={paint(g)} onClick={(e) => open(g, e.currentTarget)}>
              <span><b>{g.name}</b><small>{short(g)}</small></span>
              <Beast id={g.beast} at="xMaxYMax" />
            </button>
          ))}
        </div>
      </div>
      <div class="eve__bar">
        <span>Нас {who}</span>
        <IconBtn name="minus" label="Менше гравців" onClick={() => setWho(Math.max(3, who - 1))} />
        <IconBtn name="plus" label="Більше гравців" onClick={() => setWho(Math.min(99, who + 1))} />
        <button type="button" class="k-room">До кімнати</button>
      </div>
    </div>
  );
}
