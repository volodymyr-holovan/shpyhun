/** Who plays, when the phone splits the table into teams: the shared list of people, with this game's own words. */
import { PeopleSheet } from '../../../core/ui/people';
import { MAX_PEOPLE, MIN_SQUAD } from '../logic/squads';
import { presentCount } from '../state/store';

export function SquadPeople({
  open,
  teams,
  note,
  action,
  onAction,
  onNoNames,
  onClose,
}: {
  open: boolean;
  teams: number;
  note: string;
  action: string;
  onAction: () => void;
  /** The names are switched off: the table splits by itself. */
  onNoNames: () => void;
  onClose: () => void;
}) {
  return (
    <PeopleSheet
      open={open}
      onClose={onClose}
      useNames
      onUseNames={onNoNames}
      count={presentCount()}
      min={teams * MIN_SQUAD}
      max={MAX_PEOPLE}
      onCount={() => {}}
      unordered
      note={note}
      action={{ label: action, onClick: onAction }}
    />
  );
}
