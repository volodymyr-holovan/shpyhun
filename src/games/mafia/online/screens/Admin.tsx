/** What the admin can do with a running game: the next step, a pause, the end, and one player's phone. */
import { useState } from 'preact/hooks';
import type { MafiaOnline } from '../store';
import type { MafiaView } from '../logic';
import type { Member } from '../../../../core/net/store';
import { Button, Dialog, Sheet } from '../../../../core/ui/components';
import { NextButton } from '../../../../core/ui/deal';
import { CodeBlock } from '../../../../core/screens/online/Shared';
import { t } from '../../../../core/i18n';

/** «Move on now» in the words of the step on screen. */
function nextLabel(v: MafiaView): string {
  switch (v.phase) {
    case 'deal':
      return t('mafia.online.card.start');
    case 'news':
      return v.report === 'vote' ? t('mafia.game.morning.toNight') : t('mafia.online.admin.next');
    case 'kamikaze':
    case 'last':
    case 'defence':
      return t('mafia.online.admin.skip');
    case 'day':
      return t('mafia.game.day.vote');
    case 'vote':
      return t('mafia.online.vote.close');
    default:
      return t('mafia.online.admin.next');
  }
}

export function AdminNext({ m, v, primary }: { m: MafiaOnline; v: MafiaView; primary?: boolean }) {
  return (
    <NextButton key={v.step} kind={primary ? 'primary' : 'secondary'} onTap={() => m.next()}>
      {nextLabel(v)}
    </NextButton>
  );
}

/** The admin's ⋯ in a game. What the screen has a button for is not repeated here. */
export function AdminMenu({ m, v, open, onClose, onPerson, onRoom }: { m: MafiaOnline; v: MafiaView; open: boolean; onClose: () => void; onPerson: (p: Member) => void; onRoom: () => void }) {
  const [endAsk, setEndAsk] = useState(false);
  const tm = v.timer;
  const go = (f: () => void) => () => {
    onClose();
    f();
  };
  const people = m.net.members.value.filter((x) => !x.me);
  return (
    <>
      <Sheet open={open} onClose={onClose} title={t('mafia.online.admin.title')}>
        <CodeBlock shell={m.shell} />
        <div class="menu-list">
          {tm && v.phase !== 'day' && <Button block onClick={go(() => (tm.running ? m.pause() : m.resume()))}>{tm.running ? t('mafia.online.admin.pause') : t('mafia.online.admin.resume')}</Button>}
          {tm && (v.phase === 'last' || v.phase === 'defence') && <Button block onClick={go(() => m.minute())}>{t('mafia.online.admin.minute')}</Button>}
          <Button block onClick={go(onRoom)}>{t('core.online.connTitle')}</Button>
          <Button block onClick={go(() => setEndAsk(true))}>{t('mafia.online.admin.endGame')}</Button>
        </div>
        {people.length > 0 && (
          <section class="mo-menu__people">
            <h3 class="block__title">{t('core.online.players')}</h3>
            <ul class="people">
              {people.map((p) => (
                <li key={p.pid} class={`people__row people__row--${p.presence}`}>
                  <button type="button" class="people__btn" onClick={go(() => onPerson(p))}>
                    <span class="people__name" dir="auto">
                      {m.shell.nameOf(p.pid)}
                    </span>
                    {p.presence !== 'online' && <span class="people__marks">{t(`core.online.presence.${p.presence}`)}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </Sheet>
      <Dialog
        open={endAsk}
        title={t('mafia.online.admin.endConfirm')}
        onClose={() => setEndAsk(false)}
        actions={[
          {
            label: t('mafia.online.admin.endGame'),
            kind: 'danger',
            onClick: () => {
              setEndAsk(false);
              m.endGame();
            },
          },
          { label: t('core.common.cancel'), kind: 'secondary', onClick: () => setEndAsk(false) },
        ]}
      >
        <p>{t('mafia.online.admin.endBody')}</p>
      </Dialog>
    </>
  );
}

/** «Зробити хостом»: while a game runs, only to a phone that holds the roles (concept §2.4.6, §9). */
export function MakeHostButton({ m, v, member, onDone }: { m: MafiaOnline; v: MafiaView; member: Member; onDone: () => void }) {
  if (member.host || v.phase === 'end' || !m.lock.value.holderPids.includes(member.pid)) return null;
  return (
    <Button
      block
      onClick={() => {
        m.net.act('room:host', { to: member.pid });
        onDone();
      }}
    >
      {t('mafia.online.admin.makeHost')}
    </Button>
  );
}

/** A spectator's phone takes the seat of a player who is offline (concept §7). */
export function ReseatButton({ m, v, pid, onDone }: { m: MafiaOnline; v: MafiaView; pid: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const spectator = !v.seats.some((x) => x.pid === pid);
  if (!spectator || v.phase === 'end' || !v.gid) return null;
  const offline = new Set(m.net.members.value.filter((x) => x.presence === 'offline').map((x) => x.pid));
  const free = v.seats.filter((x) => x.alive && (!x.present || offline.has(x.pid)));
  return (
    <>
      <Button block onClick={() => setOpen(true)}>
        {t('mafia.online.admin.reseat')}
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('mafia.online.admin.reseatTitle', { name: m.shell.nameOf(pid) })}>
        <div class="online__actions">
          {free.length === 0 && <p class="note">{t('mafia.online.admin.reseatNone')}</p>}
          {free.map((x) => (
            <Button
              key={x.seat}
              block
              onClick={() => {
                m.reseat(x.seat, pid);
                setOpen(false);
                onDone();
              }}
            >
              {x.name}
            </Button>
          ))}
        </div>
      </Sheet>
    </>
  );
}

/** «Вивести з гри»: the player leaves the game and stays in the room as a spectator (confirmed). */
export function RemoveButton({ m, v, pid, onDone }: { m: MafiaOnline; v: MafiaView; pid: string; onDone: () => void }) {
  const [ask, setAsk] = useState(false);
  const seat = v.seats.find((s) => s.pid === pid);
  if (!seat || !seat.alive || v.phase === 'end') return null;
  return (
    <>
      <Button block onClick={() => setAsk(true)}>
        {t('mafia.online.admin.remove')}
      </Button>
      <Dialog
        open={ask}
        title={t('mafia.online.admin.removeConfirm', { name: seat.name })}
        onClose={() => setAsk(false)}
        actions={[
          {
            label: t('mafia.online.admin.remove'),
            kind: 'danger',
            onClick: () => {
              m.remove(seat.seat);
              setAsk(false);
              onDone();
            },
          },
          { label: t('core.common.cancel'), kind: 'secondary', onClick: () => setAsk(false) },
        ]}
      >
        <p>{t('mafia.online.admin.removeBody')}</p>
      </Dialog>
    </>
  );
}
