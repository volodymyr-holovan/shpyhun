/**
 * The frame of a game's online route: the door, the search, then the room itself, with the room's sheet
 * and the question before leaving. What is in the room is the game's own (`children`).
 */
import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { signal } from '@preact/signals';
import { Screen } from '../../ui/components';
import { useWakeLock } from '../../ui/device';
import { onlineBack, onlineSecret } from '../../ui/online-flag';
import { AskPrompt, ConnSheet, Entry, LeaveDialog, Searching, useNotices, type OnlineShell } from './Shared';

/** The privacy line at the entry: once per app run. */
const privacySeen = signal(false);

export interface RoomDoors {
  /** Opens the room's sheet. */
  onConn: () => void;
  /** Asks before leaving. */
  onLeave: () => void;
}

export function RoomScreen<G>({
  shell,
  ready,
  stage = false,
  secret = false,
  awake = false,
  bright = false,
  class: cls,
  privacy = { show: !privacySeen.value, seen: () => (privacySeen.value = true) },
  device,
  children,
}: {
  shell: OnlineShell<G>;
  /** The room's state is here. */
  ready: boolean;
  /** A game is on (not the lobby). */
  stage?: boolean;
  /** This phone may show a secret now. */
  secret?: boolean;
  awake?: boolean;
  bright?: boolean;
  class?: string;
  /** Whether the privacy line was read; by default it comes once per app run. */
  privacy?: { show: boolean; seen: () => void };
  /** This device's own switches, in the room's sheet. */
  device?: ComponentChildren;
  children: (doors: RoomDoors) => ComponentChildren;
}) {
  const net = shell.net;
  const phase = net.phase.value;
  const joined = phase === 'joined' && ready;
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [connOpen, setConnOpen] = useState(false);

  useEffect(() => {
    onlineSecret.value = joined && secret;
  }, [joined && secret]);
  useEffect(
    () => () => {
      onlineSecret.value = false;
      onlineBack.handle = null;
    },
    [],
  );
  // The system back button: in a room it asks before leaving.
  onlineBack.handle = () => {
    if (phase !== 'joined' && phase !== 'searching') return true;
    document.documentElement.classList.remove('role-open');
    window.dispatchEvent(new Event('blur')); // hides an open card, covers a word
    setLeaveAsk(true);
    return false;
  };
  useNotices(shell);
  useWakeLock(joined && awake);

  const doors: RoomDoors = { onConn: () => setConnOpen(true), onLeave: () => setLeaveAsk(true) };
  return (
    <Screen name="online" game={shell.game} stage={joined && stage} bright={joined && bright} class={joined ? cls : undefined}>
      {phase === 'idle' || phase === 'failed' ? (
        <Entry shell={shell} privacy={privacy.show} onPrivacySeen={privacy.seen} />
      ) : !joined ? (
        <Searching shell={shell} onLeave={doors.onLeave} />
      ) : (
        children(doors)
      )}
      <ConnSheet shell={shell} open={connOpen} onClose={() => setConnOpen(false)} onLeave={doors.onLeave}>
        {device}
      </ConnSheet>
      <LeaveDialog
        open={leaveAsk}
        onClose={() => setLeaveAsk(false)}
        onLeave={() => {
          setLeaveAsk(false);
          void net.leave();
        }}
      />
      <AskPrompt shell={shell} />
    </Screen>
  );
}
