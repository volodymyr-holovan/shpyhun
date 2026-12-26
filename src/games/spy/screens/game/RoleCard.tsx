/** Spy's card: its words and its crow on the shared card (core/ui/role-card.tsx). Used on one phone and online. */
import { type Card } from '../../logic/engine';
import { t } from '../../../../core/i18n';
import type { CardFace } from '../../../../core/ui/role-card';
import { Crow } from '../../drawings';

/** The role word in place of a location: «Шпигун» for every spy. */
export const spyWord = (): string => t('spy.logic.card.spyRole');

export const faceOf = (card: Card, near = false): CardFace => ({
  word: card.spy ? spyWord() : card.title,
  note: card.note,
  hint: t(near ? 'spy.game.card.hintNear' : card.spy ? 'spy.game.card.hintSpy' : 'spy.game.card.hintCivilian'),
});

/**
 * When the spies know one another, a spy's card says more than a civilian's. This is the longest line it
 * may need in this game, made of what everybody knows (the names, the sets, the number of spies): every
 * card and cover keeps room for it, so no card has a shape of its own.
 */
export function noteRoom(players: readonly string[], spies: number, sets: readonly string[]): string {
  const long = (a: string, b: string) => b.length - a.length;
  const names = [...players].sort(long).slice(0, spies - 1).join(', ');
  const set = [t('spy.logic.card.themeUnknown'), ...sets.map((theme) => t('spy.logic.card.theme', { theme }))].sort(long)[0]!;
  return `${set}. ${t(spies > 2 ? 'spy.logic.card.otherSpies' : 'spy.logic.card.anotherSpy', { names })}`;
}

/** The crow cut out of the back of the card: the ground shows through it. */
export const CoverCrow = () => (
  <svg class="role-card__crow" viewBox="-112 -112 200 113" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
    <Crow x={0} y={0} ink="var(--ground)" ground="var(--card-back)" />
  </svg>
);
