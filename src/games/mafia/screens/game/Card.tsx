/**
 * The one card of the deal, for one phone and for a room: its face (the portrait, the role, what this
 * player knows) and its back (the town at night, with a lit window for everybody who has a role).
 */
import type { ComponentChildren } from 'preact';
import { t } from '../../../../core/i18n';
import { FitText } from '../../../../core/ui/components';
import { artUrl } from '../../art';
import { Town } from '../../drawings';
import { isMafia, type RoleId } from '../../logic/roles';
import { seatOf, shooter, type MafiaGame } from '../../logic/engine';

/** Whom this player knows: the family (with the Don marked), the commissar or the sergeant, and later the other lover. */
export function knownTo(g: MafiaGame, seat: number): string | null {
  const own = ofRole(g, seat);
  const love = g.lovers?.find((_, i, both) => both[1 - i] === seat);
  const pair = love === undefined ? null : t('mafia.game.card.loverIs', { name: g.players[love]!.name });
  return own && pair ? `${own} ${pair}` : (own ?? pair);
}

function ofRole(g: MafiaGame, seat: number): string | null {
  const me = g.players[seat]!;
  if (isMafia(me.role)) {
    const others = g.players.flatMap((p, i) => (i !== seat && isMafia(p.role) ? [p.role === 'don' ? t('mafia.game.card.donMark', { name: p.name }) : p.name] : []));
    if (!others.length) return t('mafia.game.card.familyAlone');
    const fam = t('mafia.game.card.family', { names: others.join(', ') });
    // Who shows the family's target at night: the Don, else the first mafioso by seat (concept §11).
    const sh = shooter(g);
    if (sh === -1) return fam;
    return `${fam} ${sh === seat ? t('mafia.game.card.shooterYou') : t('mafia.game.card.shooterIs', { name: g.players[sh]!.name })}`;
  }
  const pair = me.role === 'sergeant' ? 'commissar' : me.role === 'commissar' ? 'sergeant' : null;
  const other = pair ? seatOf(g, pair) : -1;
  if (other === -1) return null;
  return t(pair === 'commissar' ? 'mafia.game.card.commissarIs' : 'mafia.game.card.sergeantIs', { name: g.players[other]!.name });
}

export function RoleFace({ who, role, known, children }: { who: string; role: RoleId; known: string | null; children?: ComponentChildren }) {
  const name = t(`mafia.roles.${role}.name`);
  return (
    <article class="role-card mg-card" aria-label={name}>
      <img class="mg-card__art" src={artUrl(role)} alt="" decoding="sync" draggable={false} />
      <div class="mg-card__text">
        <p class="role-card__who" dir="auto">
          {t('mafia.game.card.forYou', { name: who })}
        </p>
        <h2 class="mg-card__name role-card__title">
          <FitText text={name} max={56} min={22} />
        </h2>
        <p class="role-card__note">{t(`mafia.roles.${role}.short`)}</p>
        {known && (
          <p class="mg-card__known" dir="auto">
            {known}
          </p>
        )}
        {children}
      </div>
    </article>
  );
}

export function RoleCover({ who, hint, lit, children }: { who: string; hint: string; lit: readonly boolean[]; children?: ComponentChildren }) {
  return (
    <div class="role-card role-card--cover mg-back">
      <div class="mg-back__text">
        <div class="cover__name">
          <FitText text={who} max={88} min={34} />
        </div>
        <p class="cover__hint" dir="auto">
          {hint}
        </p>
        {children}
      </div>
      <Town lit={lit} />
    </div>
  );
}

/** The public re-check counter (CLAUDE.md rule 3): who opened their card more than once. */
export function Rechecks({ g }: { g: MafiaGame }) {
  const extra = g.players.flatMap((p, i) => ((g.opens[i] ?? 0) > 1 ? [t('mafia.game.deal.recheckOne', { name: p.name, n: (g.opens[i] ?? 0) - 1 })] : []));
  if (!extra.length) return null;
  return <p class="note mg-rechecks">{t('mafia.game.deal.rechecks', { list: extra.join(', ') })}</p>;
}
