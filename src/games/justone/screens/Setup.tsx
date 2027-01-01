/** Before a game: the number of players is the only thing asked; how many words and the names are said, a clause to a line. */
import { useState } from 'preact/hooks';
import { BottomBar, Button, Say, Screen, Segmented, Sheet, TopBar } from '../../../core/ui/components';
import { NextButton } from '../../../core/ui/deal';
import { PeopleCount, PeopleSheet } from '../../../core/ui/people';
import { PeopleSaid, tooFew } from '../../../core/ui/turn';
import { Ways } from '../../../core/ui/ways';
import { navigate } from '../../../core/ui/nav';
import { t, tn } from '../../../core/i18n';
import { LENGTHS } from '../logic/game';
import { drawPack, words } from '../logic/words';
import { kit, party, setup, startGame } from '../state/store';

export const newPack = () => drawPack(words.value, kit.deck('words', words.value.length), setup.value.total);
/** A new game, on the same screen or from another one. */
export const begin = (): boolean => startGame(newPack());

export const TotalSaid = ({ total, onOpen }: { total: number; onOpen?: () => void }) => <Say text={t('justone.setup.sayTotal')} value={tn('justone.setup.words', total)} onClick={onOpen} />;

export function TotalSheet({ open, onClose, total, onTotal }: { open: boolean; onClose: () => void; total: number; onTotal: (total: number) => void }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('justone.setup.totalTitle')}
      footer={
        <Button kind="primary" block onClick={onClose}>
          {t('justone.setup.done')}
        </Button>
      }
    >
      <Segmented<number> label={t('justone.setup.totalTitle')} value={total} onChange={onTotal} options={LENGTHS.map((v) => ({ value: v, label: String(v) }))} />
      <p class="block__hint">{t('justone.setup.totalHint')}</p>
    </Sheet>
  );
}

export function SetupScreen() {
  const people = party.props();
  const [sheet, setSheet] = useState<'total' | 'names' | null>(null);
  const close = () => setSheet(null);
  const blocker = tooFew(people);
  return (
    <Screen name="justone-setup" game="justone" class="screen--setup">
      <TopBar title={t('justone.setup.title')} />
      <div class="setup">
        <Ways game="justone" />
        <PeopleCount {...people} />
        <div class="says">
          <TotalSaid total={setup.value.total} onOpen={() => setSheet('total')} />
          <PeopleSaid people={people} players={party.players.value} onOpen={() => setSheet('names')} />
        </div>
      </div>
      <BottomBar note={blocker || undefined}>
        {/* It comes up under the tap on «Нова гра». */}
        <NextButton
          quick
          disabled={!!blocker}
          onTap={() => {
            if (begin()) navigate({ name: 'justone/game' });
          }}
        >
          {t('justone.setup.start')}
        </NextButton>
      </BottomBar>
      <PeopleSheet {...people} open={sheet === 'names'} onClose={close} />
      <TotalSheet open={sheet === 'total'} onClose={close} total={setup.value.total} onTotal={(total) => kit.patchSetup({ total })} />
    </Screen>
  );
}
