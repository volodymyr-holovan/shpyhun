/** Before a game: the number of players is the only thing asked; the time and the names are said, a clause to a line. */
import { useState } from 'preact/hooks';
import { BottomBar, Button, Say, Screen, Segmented, Sheet, TopBar } from '../../../core/ui/components';
import { NextButton } from '../../../core/ui/deal';
import { PeopleCount, PeopleSheet, type PeopleProps } from '../../../core/ui/people';
import { navigate } from '../../../core/ui/nav';
import { roster } from '../../../core/state/roster';
import { t, tn } from '../../../core/i18n';
import { MAX_PLAYERS, MIN_PLAYERS, TIMES, type Task } from '../logic/chain';
import { drawTask, lists } from '../logic/tasks';
import { decksOf, patchSetup, players, setCount, setup, startGame } from '../state/store';

/** A task for this table; `not`: the ones that are on it already. */
export const newTask = (not: readonly Task[] = []): Task => drawTask(lists.value, decksOf(lists.value), not);

/** A new chain, on the same screen or from another one. */
export const begin = (): boolean => startGame(newTask());

/** Who plays, for the count, its sheet and the change between rounds. */
export function usePeople(): PeopleProps {
  return {
    useNames: setup.value.useNames,
    onUseNames: (useNames) => patchSetup({ useNames }),
    count: players.value.length,
    min: MIN_PLAYERS,
    max: MAX_PLAYERS,
    onCount: setCount,
  };
}

/** «Оля, Тарас та ще 2». */
function listSome(names: readonly string[], show = 2): string {
  const head = names.slice(0, show).join(t('telephone.setup.listJoin'));
  return names.length > show ? t('telephone.setup.listMore', { names: head, n: names.length - show }) : head;
}

export const TimeSaid = ({ sec, onOpen }: { sec: number; onOpen?: () => void }) => <Say text={t('telephone.setup.sayTime')} value={sec ? tn('core.units.second', sec) : t('telephone.setup.noLimit')} onClick={onOpen} />;

export function TimeSheet({ open, onClose, sec, onSec }: { open: boolean; onClose: () => void; sec: number; onSec: (sec: number) => void }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('telephone.setup.timeTitle')}
      footer={
        <Button kind="primary" block onClick={onClose}>
          {t('telephone.setup.done')}
        </Button>
      }
    >
      <Segmented<number> label={t('telephone.setup.timeTitle')} value={sec} onChange={onSec} options={TIMES.map((v) => ({ value: v, label: v ? t('telephone.setup.timeSec', { n: v }) : t('telephone.setup.timeOff') }))} />
      <p class="block__hint">{t('telephone.setup.timeHint')}</p>
    </Sheet>
  );
}

export function SetupScreen() {
  const people = usePeople();
  const n = people.count;
  const [sheet, setSheet] = useState<'time' | 'names' | null>(null);
  const close = () => setSheet(null);
  const blocker = n < MIN_PLAYERS ? t(roster.value.length < MIN_PLAYERS ? 'telephone.setup.addNames' : 'telephone.setup.tooFew', { min: MIN_PLAYERS }) : '';
  return (
    <Screen name="telephone-setup" game="telephone">
      <TopBar title={t('telephone.setup.title')} />
      <div class="setup">
        <PeopleCount {...people} />
        <div class="says">
          <TimeSaid sec={setup.value.sec} onOpen={() => setSheet('time')} />
          {people.useNames && n > 0 ? (
            <Say text={t(n === 1 ? 'telephone.setup.sayOneName' : 'telephone.setup.sayNames')} value={listSome(players.value)} onClick={() => setSheet('names')} />
          ) : (
            <Say text={t('telephone.setup.sayNoNames')} value={t('telephone.setup.sayNoNamesValue')} onClick={() => setSheet('names')} />
          )}
        </div>
      </div>
      <BottomBar note={blocker || undefined}>
        {/* It comes up under the tap on «Нова гра». */}
        <NextButton
          quick
          disabled={!!blocker}
          onTap={() => {
            if (begin()) navigate({ name: 'telephone/game' });
          }}
        >
          {t('telephone.setup.start')}
        </NextButton>
      </BottomBar>
      <PeopleSheet {...people} open={sheet === 'names'} onClose={close} />
      <TimeSheet open={sheet === 'time'} onClose={close} sec={setup.value.sec} onSec={(sec) => patchSetup({ sec })} />
    </Screen>
  );
}
