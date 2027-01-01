/** Before a game: the number of players is the only thing asked; how often everybody chooses and the names are said, a clause to a line. */
import { useState } from 'preact/hooks';
import { BottomBar, Button, Say, Screen, Segmented, Sheet, TopBar } from '../../../core/ui/components';
import { NextButton } from '../../../core/ui/deal';
import { PeopleCount, PeopleSheet } from '../../../core/ui/people';
import { PeopleSaid, tooFew } from '../../../core/ui/turn';
import { Ways } from '../../../core/ui/ways';
import { navigate } from '../../../core/ui/nav';
import { t, tn } from '../../../core/i18n';
import { CIRCLES, circlesFor } from '../logic/game';
import { kit, party, setup, startGame } from '../state/store';

const times = (circles: number) => t(circles === 1 ? 'fibs.setup.once' : circles === 2 ? 'fibs.setup.twice' : 'fibs.setup.thrice');

export const CirclesSaid = ({ circles, onOpen }: { circles: number; onOpen?: () => void }) => <Say text={t('fibs.setup.sayCircles')} value={times(circles)} onClick={onOpen} />;

/** `n`: how many play, as far as one knows. */
export function CirclesSheet({ open, onClose, circles, n, onCircles }: { open: boolean; onClose: () => void; circles: number; n: number; onCircles: (circles: number) => void }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('fibs.setup.circlesTitle')}
      footer={
        <Button kind="primary" block onClick={onClose}>
          {t('fibs.setup.done')}
        </Button>
      }
    >
      <Segmented<number> label={t('fibs.setup.circlesTitle')} value={circles} onChange={onCircles} options={CIRCLES.map((v) => ({ value: v, label: times(v) }))} />
      <p class="block__hint">{t('fibs.setup.circlesHint', { facts: tn('fibs.setup.facts', circles * n) })}</p>
    </Sheet>
  );
}

export function SetupScreen() {
  const people = party.props();
  const [sheet, setSheet] = useState<'circles' | 'names' | null>(null);
  const close = () => setSheet(null);
  const blocker = tooFew(people);
  const n = party.players.value.length;
  const circles = circlesFor(n, setup.value.circles);
  return (
    <Screen name="fibs-setup" game="fibs">
      <TopBar title={t('fibs.setup.title')} />
      <div class="setup">
        <Ways game="fibs" />
        <PeopleCount {...people} />
        <div class="says">
          <CirclesSaid circles={circles} onOpen={() => setSheet('circles')} />
          <PeopleSaid people={people} players={party.players.value} onOpen={() => setSheet('names')} />
        </div>
      </div>
      <BottomBar note={blocker || undefined}>
        {/* It comes up under the tap on «Нова гра». */}
        <NextButton
          quick
          disabled={!!blocker}
          onTap={() => {
            if (startGame()) navigate({ name: 'fibs/game' });
          }}
        >
          {t('fibs.setup.start')}
        </NextButton>
      </BottomBar>
      <PeopleSheet {...people} open={sheet === 'names'} onClose={close} />
      <CirclesSheet open={sheet === 'circles'} onClose={close} circles={circles} n={n} onCircles={(x) => kit.patchSetup({ circles: x })} />
    </Screen>
  );
}
