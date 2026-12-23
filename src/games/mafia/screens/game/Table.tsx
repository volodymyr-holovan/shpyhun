/** «Стіл»: every role, for the host's eyes. It opens after a question, and closes by itself. */
import { useEffect } from 'preact/hooks';
import { Dialog, Sheet } from '../../../../core/ui/components';
import { t } from '../../../../core/i18n';
import type { MafiaGame } from '../../logic/engine';
import type { RoleId } from '../../logic/roles';
import { artUrl } from '../../art';

/** Left alone this long, or put away, the list closes. */
const IDLE_MS = 15_000;

/** Calls `onIdle` when nobody has touched the screen for `ms`, or at once when the app loses the screen. */
export function useIdle(active: boolean, ms: number, onIdle: () => void): void {
  useEffect(() => {
    if (!active) return;
    let tm = setTimeout(onIdle, ms);
    const touch = () => {
      clearTimeout(tm);
      tm = setTimeout(onIdle, ms);
    };
    const onVis = () => document.visibilityState !== 'visible' && onIdle();
    window.addEventListener('pointerdown', touch, true);
    window.addEventListener('keydown', touch, true);
    window.addEventListener('blur', onIdle);
    window.addEventListener('pagehide', onIdle);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearTimeout(tm);
      window.removeEventListener('pointerdown', touch, true);
      window.removeEventListener('keydown', touch, true);
      window.removeEventListener('blur', onIdle);
      window.removeEventListener('pagehide', onIdle);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [active, ms]);
}

/** `open`: 'ask' first, unless the person has just taken the phone over ('show'). */
export function HostTable({ g, open, onOpen }: { g: MafiaGame; open: false | 'ask' | 'show'; onOpen: (v: false | 'show') => void }) {
  useIdle(open === 'show', IDLE_MS, () => onOpen(false));
  return (
    <>
      <Dialog
        open={open === 'ask'}
        title={t('mafia.game.table.ask')}
        onClose={() => onOpen(false)}
        actions={[
          { label: t('mafia.game.table.show'), kind: 'primary', onClick: () => onOpen('show') },
          { label: t('mafia.game.more.no'), kind: 'secondary', onClick: () => onOpen(false) },
        ]}
      >
        <p>{t('mafia.game.table.askBody')}</p>
      </Dialog>
      <Sheet open={open === 'show'} title={t('mafia.game.table.title')} onClose={() => onOpen(false)}>
        <People g={g} marks />
      </Sheet>
    </>
  );
}

/** Everybody with their role; whoever is out is struck through. `marks`: what else the host should remember. */
export function People({ g, marks }: { g: MafiaGame; marks?: boolean }) {
  return (
    <ul class={g.players.length > 6 ? 'mg-people mg-people--two' : 'mg-people'}>
      {g.players.map((p, i) => (
        <PersonRow key={i} {...p} more={marks ? [g.lovers?.includes(i) && t('mafia.game.table.lover'), g.alibi === i && t('mafia.game.table.alibi')] : []} />
      ))}
    </ul>
  );
}

export function PersonRow({ name, role, alive, more = [] }: { name: string; role: RoleId | null; alive: boolean; more?: (string | false | undefined)[] }) {
  return (
    <li class={alive ? undefined : 'is-out'}>
      {role && <img class="mg-people__art" src={artUrl(role, true)} alt="" />}
      <span class="mg-people__name" dir="auto">
        {name}
      </span>
      <span class="mg-people__role">{[role ? t(`mafia.roles.${role}.name`) : t('mafia.game.morning.roleHidden'), ...more].filter(Boolean).join(', ')}</span>
    </li>
  );
}
