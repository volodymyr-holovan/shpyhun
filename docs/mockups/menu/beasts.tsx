/** One animal per game, fitted into its own box: the app's drawings and those made for the prototypes. */
import type { ComponentChildren, FunctionComponent } from 'preact';
import type { Place } from '../../../src/core/ui/papercut';
import { Crow } from '../../../src/games/spy/drawings';
import { Sheep, Wolf } from '../../../src/games/mafia/drawings';
import { Hamster } from '../../../src/games/bunker/drawings';
import { Parrot } from '../../../src/games/tlumach/drawings';
import { Hen } from '../../../src/games/artist/drawings';
import { Elephant } from '../../../src/games/telephone/drawings';
import { Goat } from '../../../src/games/justone/drawings';
import { Hare } from '../../../src/games/codenames/drawings';
import { Decoy } from '../../../src/games/balderdash/drawings';
import { Cat, Dachshund, Hound } from '../../../src/games/fibs/drawings';
import { BEASTS_A } from './beasts-a';
import { BEASTS_B } from './beasts-b';
import boxes from './boxes.json';

const O: Place = { x: 0, y: 0 };
const more = { ...BEASTS_A, ...BEASTS_B } as Record<string, FunctionComponent<Place>>;

const DRAWN: Record<string, () => ComponentChildren> = {
  crow: () => <Crow {...O} ink="var(--paper)" />,
  sheep: () => <Sheep {...O} />,
  wolf: () => <Wolf {...O} />,
  hamster: () => <Hamster {...O} cut="var(--shade)" />,
  parrot: () => <Parrot {...O} />,
  hen: () => <Hen {...O} />,
  elephant: () => <Elephant {...O} />,
  goat: () => <Goat {...O} bell />,
  hares: () => <Hare {...O} side={0} />,
  hare: () => <g style={{ '--blue': '#fbf5e6', '--paper': 'var(--ground)' }}><Hare {...O} side={0} /></g>,
  duck: () => <Decoy {...O} />,
  hound: () => <Hound {...O} />,
  cat: () => <Cat {...O} />,
  dachshund: () => <Dachshund {...O} />,
};
for (const [k, C] of Object.entries(more)) DRAWN[k] = () => <C {...O} />;
export const IDS = Object.keys(DRAWN);

const BOXES = boxes as unknown as Record<string, [number, number, number, number]>;
export const ratio = (id: string) => (BOXES[id] ? BOXES[id][2] / BOXES[id][3] : 1);

/** `flat`: for places too small for the slits. `at`: where in its frame it stands. */
export function Beast({ id, class: cls = '', flip, at = 'xMidYMax', style }: { id: string; class?: string; flip?: boolean; at?: string; style?: Record<string, string> }) {
  const b = BOXES[id] ?? [-100, -150, 200, 150];
  return (
    <svg class={`beast ${cls}`} viewBox={b.join(' ')} preserveAspectRatio={`${at} meet`} aria-hidden="true" style={style}>
      <g data-beast={id} transform={flip ? `translate(${2 * b[0] + b[2]} 0) scale(-1 1)` : undefined}>{DRAWN[id]?.()}</g>
    </svg>
  );
}
