/**
 * «Кімната» on the menu (docs/concepts/25-clearer-play.md §4): a code leads into its room whatever game is played
 * there, and a room this phone was in is one tap away. A chunk of its own; the network is asked for only at the tap.
 */
import { effect } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { backToRoom, inRoomNow, joinByCode, returnToRoom, roomGameTitle } from '../../room-link';
import { dropped } from '../state/dropped';
import { formatCode, isRoomCode, readCode, typedCode } from '../logic/room-code';
import { Button, Sheet } from '../ui/components';
import { RulesLink } from '../ui/rules-link';
import { t, type TextKey } from '../i18n';
import './online/code-field.css';

export function RoomSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const field = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState('');
  const [said, setSaid] = useState<TextKey | null>(null);
  const [search, setSearch] = useState<Awaited<ReturnType<typeof joinByCode>> | null>(null);
  const [asking, setAsking] = useState(false);
  /** The tap has been taken, the search is not there yet: making a key takes an old phone a second. */
  const [setting, setSetting] = useState(false);
  const run = useRef(0);
  const complete = isRoomCode(code);
  const live = inRoomNow();
  const d = dropped.value;
  const back = live ?? (d && roomGameTitle(d.game) ? { title: roomGameTitle(d.game)!, code: formatCode(d.code) } : null);

  useEffect(() => {
    if (!open) return;
    setSaid(null);
    setSearch(null);
  }, [open]);

  // The menu is gone, and nobody is pulled into a room out of the game they have opened since.
  const going = useRef(search);
  going.current = search;
  useEffect(() => () => void (run.current++, going.current?.cancel()), []);

  // The room answers, or nobody does.
  useEffect(() => {
    if (!search) return;
    return effect(() => {
      const end = search.state.value;
      setAsking(end === 'asking');
      if (end === 'searching' || end === 'asking') return;
      setSearch(null);
      if (end === 'there') onClose();
      else setSaid(end);
    });
  }, [search]);

  const join = async () => {
    if (search || setting) return;
    if (!complete) {
      if (code) setSaid('core.online.errors.badCode');
      field.current?.focus();
      return;
    }
    field.current?.blur();
    setSaid(null);
    setSetting(true);
    const mine = ++run.current;
    try {
      const found = await joinByCode(code);
      if (mine !== run.current) return found.cancel(); // given up meanwhile
      setSearch(found);
    } catch {
      if (mine === run.current) setSaid('core.online.loadFailed');
    }
    if (mine === run.current) setSetting(false);
  };
  const cancel = () => {
    run.current++;
    setSetting(false);
    search?.cancel();
    setSearch(null);
  };
  const close = () => {
    cancel();
    onClose();
  };
  const busy = setting || !!search;

  return (
    <Sheet
      open={open}
      onClose={close}
      title={t('core.online.codeLabel')}
      footer={
        busy ? (
          <Button block onClick={cancel}>
            {t('core.common.cancel')}
          </Button>
        ) : (
          <>
            <Button kind="primary" block onClick={() => void join()}>
              {t('core.online.join')}
            </Button>
            {back && (
              <Button
                block
                onClick={() => {
                  onClose();
                  if (live) backToRoom();
                  else if (d) returnToRoom(d);
                }}
              >
                {t('core.online.backTo', { code: back.code, game: t(back.title) })}
              </Button>
            )}
          </>
        )
      }
    >
      <input
        ref={field}
        class={code.length > 8 ? 'field online-code online-code--old online-code--sheet' : 'field online-code online-code--sheet'}
        aria-label={t('core.online.codeLabel')}
        autocomplete="off"
        autocapitalize="characters"
        autocorrect="off"
        enterKeyHint="go"
        spellcheck={false}
        placeholder={t('core.online.codeHint')}
        readOnly={busy}
        value={formatCode(code)}
        onInput={(e) => {
          const el = e.currentTarget as HTMLInputElement;
          const c = readCode(el.value) ?? typedCode(el.value);
          setCode(c);
          setSaid(null);
          if (el.value !== formatCode(c)) el.value = formatCode(c);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void join();
        }}
      />
      <p class="online-code__said" role="status">
        {busy ? t(asking ? 'core.online.asking' : 'core.online.searching') : said ? (
          t(said)
        ) : (
          <>
            <RulesLink /> {t('core.online.privacy')}
          </>
        )}
      </p>
    </Sheet>
  );
}
