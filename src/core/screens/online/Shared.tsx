/**
 * Online screens shared by every game (concept 10 §10, contract docs/concepts/07-online-ui-contract.md):
 * the entry (create or join), the search, the status band with the connection badge and sheet, the
 * name and person sheets, the leave dialog and the late-join prompt. Each game wraps them in its own
 * `<Screen game>`, so they wear the game's look. Loaded only with a game's online chunk.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { signal } from '@preact/signals';
import type { Member, NetNotice, NetStore } from '../../net/store';
import type { Pid } from '../../net/types';
import { Button, Dialog, IconButton, Sheet, toast } from '../../ui/components';
import { Course, type CourseOf } from '../../ui/course';
import { Icon } from '../../ui/icons';
import { goBack } from '../../ui/nav';
import { copyText, phoneBrowser, shareText } from '../../platform/platform';
import { shareAddress } from '../../platform/address';
import { appIntent, roomLink } from '../../platform/link';
import { CODE_MAX, formatCode, isRoomCode, readCode, typedCode } from '../../logic/room-code';
import { joinCode } from '../../state/join';
import { joinError, openOtherGame } from '../../../room-link';
import { RulesLink } from '../../ui/rules-link';
import { t, tn } from '../../i18n';
import { Ways } from '../../ui/ways';
import './code-field.css';
import './online.css';
import { FeedbackItem } from '../../ui/feedback';

/** What the shared screens need from a game's online store. */
export interface OnlineShell<G = unknown> {
  net: NetStore<G>;
  /** The game's id, for the room link. */
  game: string;
  /** The line that goes before the link in an invitation: «Код кімнати «Бункера»: A7K3M». */
  invite(): string;
  /** The display name of a member (the game knows the names). */
  nameOf(pid: Pid): string;
  setName(name: string): void;
  createRoom(): Promise<string>;
  joinRoom(code: string): Promise<boolean>;
}

/** A late-join prompt put off with back or Escape comes again after this long. */
const ASK_LATER_MS = 20_000;

/**
 * «Поділитися» in a lobby: the line with the readable code, then the link that opens the room on any
 * phone. The code comes first, so a whole pasted message still fills the code field.
 */
export function shareRoom(game: string, text: string, code: string): void {
  const link = roomLink(shareAddress(), game, readCode(code) ?? '');
  void shareText(t('core.online.shareTitle'), link ? `${text}\n${link}` : text).then((r) => {
    if (r === 'copied') toast(link ? t('core.online.inviteCopied') : t('core.online.copied'));
  });
}

export { formatClock } from '../../ui/clock';

export function noticeText(n: NetNotice, nameOf: (pid: Pid) => string): string {
  switch (n.kind) {
    case 'returned':
      return t('core.online.notices.returned', { name: nameOf(n.pid) });
    case 'acting-admin':
      return t('core.online.notices.actingAdmin', { name: nameOf(n.pid) });
    case 'admin-back':
      return t('core.online.notices.adminBack', { name: nameOf(n.pid) });
    case 'clock':
      return t('core.online.errors.clock');
    case 'too-big':
      return t('core.online.notices.tooBig');
  }
}

const wired = new WeakSet<object>();
/**
 * What the room must hear about this page (concept 07 §7.5, §18.3): behind another window, back again,
 * the network is back, closing. Once per game, when its online chunk loads.
 */
export function keepInRoom<G>(net: NetStore<G>): void {
  if (wired.has(net)) return;
  wired.add(net);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') net.appPaused();
    else net.appResumed();
  });
  // Reconnect now rather than after the backoff.
  window.addEventListener('online', () => net.appResumed());
  window.addEventListener('pagehide', () => net.appClosing());
  window.addEventListener('pageshow', (e) => e.persisted && net.appResumed());
}

/** One-off notices: each shown once as a toast, then dismissed. */
export function useNotices<G>(shell: OnlineShell<G>): void {
  const notices = shell.net.notices.value;
  useEffect(() => {
    for (const n of notices) {
      toast(noticeText(n, shell.nameOf));
      shell.net.dismiss(n);
    }
  }, [notices]);
}

/* ─────────────────────────── Band and connection ─────────────────────────── */

/** The room's code stands large on the page right now (the lobby, not scrolled). */
const codeInSight = signal(false);

export function Band<G>({ meta, course, onConn, menu, onBack, shell, children }: { meta: ComponentChildren; /** In the place of `meta`: the course of the game. */ course?: CourseOf; onConn?: () => void; /** What the corner opens, when it is more than the room's sheet. */ menu?: string; onBack?: () => void; shell: OnlineShell<G>; children?: ComponentChildren }) {
  const trouble = onConn ? troubleWith(shell.net as NetStore<unknown>) : '';
  return (
    <div class="band">
      {onBack && <IconButton icon="back" label={t('core.common.back')} class="band__start" onClick={onBack} />}
      {trouble ? <Trouble shell={shell} /> : course ? <Course of={course} said={meta} /> : <span class="band__meta">{meta}</span>}
      {children}
      {onConn && <ConnBadge shell={shell} onClick={onConn} menu={menu} />}
    </div>
  );
}

/** What is wrong with the line, or '' while everything works. */
export function troubleWith(net: Pick<NetStore<unknown>, 'status'>): string {
  const st = net.status.value;
  return st.lost ? t('core.online.lost') : st.host === 'waiting' ? t('core.online.waitingShort') : st.clockIssue ? t('core.online.errors.clock') : '';
}

/** Said in the place of the band's own words, so that nothing moves and the code stays in its corner. */
export function Trouble<G>({ shell }: { shell: OnlineShell<G> }) {
  const said = troubleWith(shell.net as NetStore<unknown>);
  return said ? (
    <span class="band__meta conn-trouble" role="status">
      {said}
    </span>
  ) : null;
}

/**
 * The corner of every screen of a room: its code, to be read to whoever lost the game (§18.5), and the
 * way to the room's sheet. It is always there; only a code standing large on the same screen takes its place.
 */
export function ConnBadge<G>({ shell, onClick, menu }: { shell: OnlineShell<G>; onClick: () => void; menu?: string }) {
  const trouble = troubleWith(shell.net as NetStore<unknown>);
  const code = shell.net.code.value ?? '';
  // The long codes of old rooms are in the sheet.
  const short = isRoomCode(code) && code.length <= CODE_MAX;
  const label = `${menu ? `${menu}. ` : ''}${t('core.online.room')}${code ? ` ${code}` : ''}: ${trouble || t('core.online.presence.online')}`;
  return (
    <button type="button" class={trouble ? 'conn conn--trouble' : 'conn conn--ok'} onClick={onClick} aria-label={label}>
      {short && <span class={codeInSight.value ? 'conn__code is-away' : code.length > 6 ? 'conn__code conn__code--long' : 'conn__code'}>{code}</span>}
      <Icon name="more" />
    </button>
  );
}

export function ConnSheet<G>({ shell, open, onClose, onLeave, children }: { shell: OnlineShell<G>; open: boolean; onClose: () => void; onLeave: () => void; children?: ComponentChildren }) {
  const net = shell.net;
  const st = net.status.value;
  const host = net.members.value.find((m) => m.host);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('core.online.room')}
      footer={
        <Button
          kind="secondary"
          block
          onClick={() => {
            onClose();
            onLeave();
          }}
        >
          {t('core.online.leave')}
        </Button>
      }
    >
      <CodeBlock shell={shell} />
      <ul class="conn-list">
        <li>{st.lost ? t('core.online.lost') : t('core.online.relays', { open: st.open, total: st.total })}</li>
        {host && <li>{host.me ? t('core.online.hostIsMe') : t('core.online.hostIs', { name: shell.nameOf(host.pid) })}</li>}
        {st.host === 'waiting' && <li>{t('core.online.waitingHost')}</li>}
        {st.clockIssue && <li>{t('core.online.errors.clock')}</li>}
      </ul>
      {/* A game's own device settings (Mafia: «Звук на цьому телефоні»); Spy has none. */}
      {/* A game's own device settings (Mafia: «Звук на цьому телефоні»); Spy has none. */}
      {children}
      <FeedbackItem game="room" onClose={onClose} />
    </Sheet>
  );
}

/** «Вийти з кімнати?»: stay, or leave (a host hands the room on first). */
export function LeaveDialog({ open, onClose, onLeave }: { open: boolean; onClose: () => void; onLeave: () => void }) {
  return (
    <Dialog
      open={open}
      title={t('core.online.leaveConfirm')}
      onClose={onClose}
      actions={[
        { label: t('core.online.stay'), kind: 'primary', onClick: onClose },
        { label: t('core.online.leave'), kind: 'secondary', onClick: onLeave },
      ]}
    >
      <p>{t('core.online.leaveBody')}</p>
    </Dialog>
  );
}

/* ─────────────────────────── Entry: create or join ─────────────────────────── */

export function Entry<G>({ shell, privacy, onPrivacySeen }: { shell: OnlineShell<G>; privacy: boolean; onPrivacySeen: () => void }) {
  const net = shell.net;
  const game = shell.game;
  const linked = joinCode.value;
  const field = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState(() => (linked ? (linked.code ?? '') : (readCode(net.code.value ?? '') ?? '')));
  const [name, setName] = useState(net.profileName.value);
  const [bad, setBad] = useState(linked?.code === null);
  const [busy, setBusy] = useState(false);
  /** Opened by a link in an Android browser: the installed app may take it from here. */
  const [toApp, setToApp] = useState(false);
  const err = net.phase.value === 'failed' ? net.error.value : null;
  const strayed = net.strayed.value;
  const resumable = net.resumable.value;
  const complete = isRoomCode(code);

  // A room link: its code is filled in and «Приєднатися» waits for the tap.
  useEffect(() => {
    if (!linked) return;
    setCode(linked.code ?? '');
    setBad(!linked.code);
    setToApp(!!linked.code && !linked.go && phoneBrowser() === 'android');
    joinCode.value = null;
    if (!linked.go || !linked.code) return;
    // «Повернутися» on the menu: the saved room if it is still here, else in through the door.
    if (readCode(resumable?.code ?? '') === linked.code) void net.resume();
    else void join(linked.code);
  }, [linked]);

  // The code is of another game: its room is not lost, the app goes there.
  useEffect(() => {
    if (!strayed) return;
    net.strayed.value = null;
    if (!openOtherGame(strayed.game, strayed.code)) return;
    net.phase.value = 'idle';
    net.error.value = null;
  }, [strayed]);

  const before = () => {
    if (name !== net.profileName.value) shell.setName(name);
    if (privacy) onPrivacySeen();
  };
  const create = async () => {
    if (busy) return;
    setBusy(true);
    before();
    try {
      await shell.createRoom();
    } finally {
      setBusy(false);
    }
  };
  const join = async (c = code) => {
    if (busy) return;
    if (!isRoomCode(c)) {
      // The button is always there; without a code it leads to the field.
      setBad(c !== '');
      field.current?.focus();
      return;
    }
    setBusy(true);
    before();
    try {
      setBad(!(await shell.joinRoom(c)));
    } finally {
      setBusy(false);
    }
  };

  let error = '';
  if (bad) error = t('core.online.errors.badCode');
  else if (strayed) error = '';
  else if (err) error = t(joinError(err));

  return (
    <div class="play online-entry">
      <Band shell={shell} meta={t('core.online.title')} onBack={goBack} />
      <div class="online__body">
        <Ways game={game} rooms />
        {resumable && (
          <Button kind={complete ? 'secondary' : 'primary'} size="lg" block disabled={busy} onClick={() => void net.resume()}>
            {t('core.online.resume', { code: resumable.code })}
          </Button>
        )}
        <label class="field-label" for="online-code">
          {t('core.online.codeLabel')}
        </label>
        <div class="online-join">
          <input
            id="online-code"
            ref={field}
            class={code.length > 6 ? 'field online-code online-code--old' : 'field online-code'}
            autocomplete="off"
            autocapitalize="characters"
            autocorrect="off"
            enterKeyHint="go"
            spellcheck={false}
            placeholder={t('core.online.codeHint')}
            value={formatCode(code)}
            onInput={(e) => {
              const el = e.currentTarget as HTMLInputElement;
              const c = readCode(el.value) ?? typedCode(el.value);
              setCode(c);
              setBad(false);
              if (el.value !== formatCode(c)) el.value = formatCode(c);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void join();
            }}
          />
          <Button kind={complete ? 'primary' : 'secondary'} size="lg" disabled={busy} onClick={() => void join()}>
            {t('core.online.join')}
          </Button>
        </div>
        {error && (
          <p class="online__error" role="alert">
            {error}
          </p>
        )}
        <label class="field-label" for="online-name">
          {t('core.online.nameLabel')}
        </label>
        <input
          id="online-name"
          class="field"
          maxLength={24}
          autocomplete="off"
          autocapitalize="words"
          enterKeyHint="done"
          placeholder={t('core.online.nameHint')}
          value={name}
          onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)}
        />
        {privacy && <p class="note online__privacy"><RulesLink /> {t('core.online.privacy')}</p>}
      </div>
      <div class="dock">
        {toApp && complete && (
          <a class="btn btn--ghost btn--block" href={appIntent(game, code)}>
            <span class="btn__label">{t('core.online.openApp')}</span>
          </a>
        )}
        <Button kind={complete || resumable ? 'secondary' : 'primary'} size="lg" block disabled={busy} onClick={() => void create()}>
          {t('core.online.create')}
        </Button>
      </div>
    </div>
  );
}

/** Joining: the code and «Шукаємо кімнату…», or «Чекаємо, поки адмін пустить» for a closed room. */
export function Searching<G>({ shell, onLeave }: { shell: OnlineShell<G>; onLeave: () => void }) {
  const net = shell.net;
  const said = net.asking.value ? t('core.online.asking') : net.returning.value ? t('core.online.returning') : t('core.online.searching');
  return (
    <div class="play">
      <Band shell={shell} meta="" />
      <div class="online__body online__body--center">
        <h1 class="big" role="status">
          {said}
        </h1>
        <p class="online-code-hero online-code-hero--quiet">{shell.net.code.value}</p>
      </div>
      <div class="dock">
        <Button size="lg" block onClick={onLeave}>
          {t('core.common.cancel')}
        </Button>
      </div>
    </div>
  );
}

/**
 * The room's code, the biggest thing in a lobby and at the top of the room's sheet during a game: it is
 * read aloud across the table.
 */
export function CodeBlock<G>({ shell, lobby }: { shell: OnlineShell<G>; /** On the page itself, not in a sheet. */ lobby?: boolean }) {
  const code = shell.net.code.value ?? '';
  const hero = useRef<HTMLParagraphElement>(null);
  // Scrolled away with the list of players, it appears in the corner.
  useEffect(() => {
    if (!lobby || !hero.current || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((seen) => (codeInSight.value = seen[seen.length - 1]!.isIntersecting), { threshold: 0.6 });
    io.observe(hero.current);
    return () => {
      io.disconnect();
      codeInSight.value = false;
    };
  }, [lobby]);
  return (
    <section class="online-codecard">
      <p class="online-code-hero" ref={hero} aria-label={t('core.online.codeLabel')}>
        {code}
      </p>
      <div class="chips">
        <button type="button" class="chip" onClick={() => shareRoom(shell.game, shell.invite(), code)}>
          {t('core.online.share')}
        </button>
        <button type="button" class="chip" onClick={() => void copyText(code).then((ok) => ok && toast(t('core.online.copied')))}>
          {t('core.online.copy')}
        </button>
      </div>
    </section>
  );
}

/** What there is to say about a member beside the name: «ти, адмін, офлайн». */
export const marksOf = (m: Member, note?: string): string =>
  [m.me && t('core.online.youMark'), m.admin && t('core.online.adminMark'), m.acting && t('core.online.actingMark'), m.presence !== 'online' && t(`core.online.presence.${m.presence}`), note].filter(Boolean).join(', ');

/** Who is in the room. Presence is said only when something is wrong with it. */
export function PeopleList<G>({ shell, admin, onMe, onPerson, note }: { shell: OnlineShell<G>; admin: boolean; onMe: () => void; onPerson: (m: Member) => void; note?: (m: Member) => string }) {
  const members = shell.net.members.value;
  return (
    <section class="online__people">
      <h2 class="block__title">{tn('core.units.player', members.length)}</h2>
      <ul class={members.length > 6 ? 'people people--two' : 'people'}>
        {members.map((m) => {
          const marks = marksOf(m, note?.(m));
          return (
            <li key={m.pid} class={`people__row people__row--${m.presence}`}>
              <button type="button" class="people__btn" disabled={!m.me && !admin} onClick={() => (m.me ? onMe() : onPerson(m))}>
                <span class="people__name" dir="auto">
                  {shell.nameOf(m.pid)}
                </span>
                {marks && <span class="people__marks">{marks}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ─────────────────────────── Sheets ─────────────────────────── */

export function NameSheet<G>({ shell, open, onClose, doneLabel }: { shell: OnlineShell<G>; open: boolean; onClose: () => void; doneLabel: string }) {
  const [name, setName] = useState(shell.net.profileName.value);
  const save = () => {
    shell.setName(name);
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title={t('core.online.nameLabel')} footer={<Button kind="primary" block onClick={save}>{doneLabel}</Button>}>
      <input
        class="field"
        maxLength={24}
        autocomplete="off"
        autocapitalize="words"
        enterKeyHint="done"
        placeholder={t('core.online.nameHint')}
        value={name}
        data-autofocus=""
        onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)}
        onKeyDown={(e) => e.key === 'Enter' && save()}
      />
    </Sheet>
  );
}

/**
 * Admin actions on one player: transfer the rights, remove from the room (both confirmed). A game
 * may add its own actions above them (`children`).
 */
export function PersonSheet<G>({ shell, member, onClose, children }: { shell: OnlineShell<G>; member: Member | null; onClose: () => void; children?: ComponentChildren }) {
  const [ask, setAsk] = useState<null | 'kick' | 'transfer'>(null);
  const name = member ? shell.nameOf(member.pid) : '';
  // Only the admin itself (not an acting one) can hand the rights over; the host and the admin can't be kicked.
  const meAdmin = shell.net.canTransfer.value;
  const close = () => {
    setAsk(null);
    onClose();
  };
  return (
    <>
      <Sheet open={!!member && !ask} onClose={close} title={name}>
        <div class="online__actions">
          {children}
          {meAdmin && (
            <Button kind="secondary" block onClick={() => setAsk('transfer')}>
              {t('core.online.admin.transfer')}
            </Button>
          )}
          {member && !member.host && !member.admin && (
            <Button kind="secondary" block onClick={() => setAsk('kick')}>
              {t('core.online.admin.kick')}
            </Button>
          )}
        </div>
      </Sheet>
      <Dialog
        open={!!ask}
        title={ask === 'kick' ? t('core.online.admin.kickConfirm', { name }) : t('core.online.admin.transferConfirm', { name })}
        onClose={close}
        actions={[
          {
            label: ask === 'kick' ? t('core.online.admin.kick') : t('core.online.admin.transfer'),
            kind: 'primary',
            onClick: () => {
              if (member) {
                if (ask === 'kick') shell.net.kick(member.pid);
                else shell.net.transferAdmin(member.pid);
              }
              close();
            },
          },
          { label: t('core.common.cancel'), kind: 'secondary', onClick: close },
        ]}
      />
    </>
  );
}

/**
 * Late-join approval (concept 10 §7): the admin sees «{name} хоче приєднатися» with «Пустити» / «Ні»
 * for the first device waiting at a closed room. Renders nothing for anyone else.
 */
export function AskPrompt<G>({ shell }: { shell: OnlineShell<G> }) {
  const net = shell.net;
  // «Later» (back, Escape): hidden for a while, then asked again; never a silent «Ні».
  const [later, setLater] = useState<{ pid: Pid; until: number } | null>(null);
  const [, redraw] = useState(0);
  useEffect(() => {
    if (!later) return;
    const tm = setTimeout(() => redraw((x) => x + 1), Math.max(0, later.until - Date.now()));
    return () => clearTimeout(tm);
  }, [later]);
  const asks = net.room.value?.asks ?? [];
  const first = net.amAdmin.value ? asks.find((a) => !(later && later.pid === a.pid && Date.now() < later.until)) : undefined;
  if (!first) return null;
  const name = first.name || t('core.online.askNoName');
  return (
    <Dialog
      open
      title={t('core.online.askTitle', { name })}
      onClose={() => setLater({ pid: first.pid, until: Date.now() + ASK_LATER_MS })}
      actions={[
        { label: t('core.online.admit'), kind: 'primary', onClick: () => net.admit(first.pid) },
        { label: t('core.online.deny'), kind: 'secondary', onClick: () => net.deny(first.pid) },
      ]}
    >
      <p>{t('core.online.askBody')}</p>
    </Dialog>
  );
}
