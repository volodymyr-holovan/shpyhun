/**
 * The game's menu on the admin's phone, behind the corner of the band: the room's code, what can be done
 * now, the connection, the people. What cannot be taken back is asked first.
 */
import { useState } from 'preact/hooks';
import { Button, Dialog, Sheet } from '../../ui/components';
import type { Member } from '../../net/store';
import { t } from '../../i18n';
import { CodeBlock, PeopleList, type OnlineShell } from './Shared';

export interface AdminItem {
  label: string;
  run: () => void;
  ask?: { title: string; body: string; yes: string };
}

export function AdminMenu<G>({
  shell,
  title,
  items,
  note,
  open,
  onClose,
  onPerson,
  onConn,
}: {
  shell: OnlineShell<G>;
  title: string;
  /** Falsy ones have no place in this scene. */
  items: readonly (AdminItem | false | undefined)[];
  note?: (m: Member) => string;
  open: boolean;
  onClose: () => void;
  onPerson: (m: Member) => void;
  onConn: () => void;
}) {
  const [ask, setAsk] = useState<AdminItem | null>(null);
  const run = (f: () => void) => () => {
    onClose();
    f();
  };
  return (
    <>
      <Sheet open={open} onClose={onClose} title={title}>
        <CodeBlock shell={shell} />
        <div class="menu-list">
          {items.map(
            (x) =>
              x && (
                <Button key={x.label} block onClick={run(() => (x.ask ? setAsk(x) : x.run()))}>
                  {x.label}
                </Button>
              ),
          )}
          <Button block onClick={run(onConn)}>
            {t('core.online.connTitle')}
          </Button>
        </div>
        <PeopleList shell={shell} admin onMe={() => {}} onPerson={(m) => run(() => onPerson(m))()} note={note} />
      </Sheet>
      <Dialog
        open={ask !== null}
        title={ask?.ask?.title ?? ''}
        onClose={() => setAsk(null)}
        actions={[
          {
            label: ask?.ask?.yes ?? '',
            kind: 'primary',
            onClick: () => {
              setAsk(null);
              ask?.run();
            },
          },
          { label: t('core.common.cancel'), kind: 'secondary', onClick: () => setAsk(null) },
        ]}
      >
        <p>{ask?.ask?.body}</p>
      </Dialog>
    </>
  );
}
