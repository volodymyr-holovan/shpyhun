import type { ComponentChildren } from 'preact';
import { t } from '../../../../core/i18n';
import { artUrl } from '../../art';
import { isMafia } from '../../logic/roles';
import { seatOf, shooter, type MafiaGame } from '../../logic/engine';

/** Who else this player knows from the start: the family (with the Don marked), or the commissar for the sergeant. */
export function knownTo(g: MafiaGame, seat: number): string | null {
  const me = g.players[seat]!;
  if (isMafia(me.role)) {
    const others = g.players.flatMap((p, i) => (i !== seat && isMafia(p.role) ? [p.role === 'don' ? t('mafia.game.card.donMark', { name: p.name }) : p.name] : []));
    const fam = others.length ? t('mafia.game.card.family', { names: others.join(', ') }) : t('mafia.game.card.familyAlone');
    // Who shows the family's target at night: the Don, else the first mafioso by seat (concept §11).
    const sh = shooter(g);
    if (others.length === 0 || sh === -1) return fam;
    return `${fam} ${sh === seat ? t('mafia.game.card.shooterYou') : t('mafia.game.card.shooterIs', { name: g.players[sh]!.name })}`;
  }
  if (me.role === 'sergeant') {
    const c = seatOf(g, 'commissar');
    return c !== -1 ? t('mafia.game.card.commissarIs', { name: g.players[c]!.name }) : null;
  }
  if (me.role === 'commissar') {
    const s = seatOf(g, 'sergeant');
    return s !== -1 ? t('mafia.game.card.sergeantIs', { name: g.players[s]!.name }) : null;
  }
  return null;
}

/** The open role card: the illustration full-bleed, the name and the short line set over its dark foot. */
export function MafiaCard({ g, seat }: { g: MafiaGame; seat: number }) {
  const p = g.players[seat]!;
  const known = knownTo(g, seat);
  return (
    <article class="mcard" aria-label={t(`mafia.roles.${p.role}.name`)}>
      {artUrl(p.role) && <img class="mcard__art" src={artUrl(p.role)} alt="" decoding="sync" draggable={false} />}
      <div class="mcard__text">
        <p class="mcard__who">{p.name}</p>
        <h2 class="mcard__name">{t(`mafia.roles.${p.role}.name`)}</h2>
        <p class="mcard__short">{t(`mafia.roles.${p.role}.short`)}</p>
        {known && <p class="mcard__known">{known}</p>}
      </div>
    </article>
  );
}

/** The cover of the deal (and of every private screen): the card back with whose turn it is. */
export function MafiaCover({ children }: { children?: ComponentChildren }) {
  return (
    <div class="mcard mcard--cover">
      {artUrl('back') && <img class="mcard__art" src={artUrl('back')} alt="" decoding="async" draggable={false} />}
      <div class="mcard__text">{children}</div>
    </div>
  );
}

/** The public re-check counter (CLAUDE.md rule 3): who opened their card more than once. */
export function Rechecks({ g }: { g: MafiaGame }) {
  const extra = g.players.flatMap((p, i) => ((g.opens[i] ?? 0) > 1 ? [t('mafia.game.deal.recheckOne', { name: p.name, n: (g.opens[i] ?? 0) - 1 })] : []));
  if (!extra.length) return null;
  return <p class="mg-note">{t('mafia.game.deal.rechecks', { list: extra.join(', ') })}</p>;
}
