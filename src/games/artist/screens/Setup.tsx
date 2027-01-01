/**
 * Before a game: the number of players is the only thing asked, the rest is said, a clause to a line,
 * and a line opens its sheet.
 */
import { useState } from 'preact/hooks';
import { BottomBar, Button, Say, Screen, Segmented, Sheet, Toggle, TopBar } from '../../../core/ui/components';
import { NextButton } from '../../../core/ui/deal';
import { PeopleCount, PeopleSheet, type PeopleProps } from '../../../core/ui/people';
import { Ways } from '../../../core/ui/ways';
import { navigate } from '../../../core/ui/nav';
import { roster } from '../../../core/state/roster';
import { t, tn, type TextKey } from '../../../core/i18n';
import { autoLaps, autoOdd, clampOdd, LAPS, MAX_PLAYERS, maxOdd, MIN_PLAYERS } from '../logic/engine';
import { allThemes, themesOn } from '../logic/themes';
import { lapsNow, oddNow, patchSetup, players, setCount, setup, startGame } from '../state/store';

/** «Оля, Тарас та ще 2». */
function listSome(names: readonly string[], show = 2): string {
  const head = names.slice(0, show).join(t('artist.setup.listJoin'));
  return names.length > show ? t('artist.setup.listMore', { names: head, n: names.length - show }) : head;
}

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

/** Deals a new subject, to the same screen or from another one. */
export const deal = (): boolean => startGame(themesOn(setup.value.off));

export type SheetName = 'odd' | 'laps' | 'themes';

/** The game in three clauses. `themes`: some of the chosen ones and how many more there are; none = any. */
export function GameSaid({ odd, laps, themes, more, onOpen }: { odd: number; laps: number; themes: readonly string[]; more: number; /** Without it they are only read. */ onOpen?: (s: SheetName) => void }) {
  const to = (s: SheetName) => onOpen && (() => onOpen(s));
  const names = themes.map((name) => t('artist.setup.themeName', { name })).join(t('artist.setup.listJoin'));
  return (
    <>
      <Say text={t('artist.setup.sayOdd')} value={t(`artist.setup.odd${odd}` as TextKey)} onClick={to('odd')} />
      <Say text={t('artist.setup.sayLaps')} value={t(`artist.setup.laps${laps}` as TextKey)} onClick={to('laps')} />
      {themes.length ? (
        <Say text={t(themes.length > 1 ? 'artist.setup.sayThemes' : 'artist.setup.sayTheme')} value={more ? t('artist.setup.listMore', { names, n: more }) : names} onClick={to('themes')} />
      ) : (
        <Say text={t('artist.setup.sayAny')} value={t('artist.setup.sayAnyValue')} onClick={to('themes')} />
      )}
    </>
  );
}

/** The themes in play for `GameSaid`: all of them are said as «будь-що». */
export function themesSaid(off: readonly string[]): { themes: string[]; more: number } {
  const on = themesOn(off);
  const themes = on.length === allThemes.value.length ? [] : on.slice(0, 2).map((x) => x.name);
  return { themes, more: themes.length ? on.length - themes.length : 0 };
}

export function SetupScreen() {
  const people = usePeople();
  const n = people.count;
  const [sheet, setSheet] = useState<SheetName | 'names' | null>(null);
  const close = () => setSheet(null);
  const blocker = n < MIN_PLAYERS ? t(roster.value.length < MIN_PLAYERS ? 'artist.setup.addNames' : 'artist.setup.tooFew', { min: MIN_PLAYERS }) : '';

  return (
    <Screen name="artist-setup" game="artist" class="screen--setup">
      <TopBar title={t('artist.setup.title')} />
      <div class="setup">
        <Ways game="artist" />
        <PeopleCount {...people} />
        <div class="says">
          <GameSaid odd={oddNow.value} laps={lapsNow.value} {...themesSaid(setup.value.off)} onOpen={setSheet} />
          {people.useNames && n > 0 ? (
            <Say text={t(n === 1 ? 'artist.setup.sayOneName' : 'artist.setup.sayNames')} value={listSome(players.value)} onClick={() => setSheet('names')} />
          ) : (
            <Say text={t('artist.setup.sayNoNames')} value={t('artist.setup.sayNoNamesValue')} onClick={() => setSheet('names')} />
          )}
        </div>
      </div>

      <BottomBar note={blocker || undefined}>
        {/* It comes up under the tap on «Нова гра». */}
        <NextButton
          quick
          disabled={!!blocker}
          onTap={() => {
            if (deal()) navigate({ name: 'artist/game' });
          }}
        >
          {t('artist.setup.deal')}
        </NextButton>
      </BottomBar>

      <PeopleSheet {...people} open={sheet === 'names'} onClose={close} />
      <OddSheet open={sheet === 'odd'} onClose={close} n={Math.max(MIN_PLAYERS, n)} />
      <LapsSheet open={sheet === 'laps'} onClose={close} n={Math.max(MIN_PLAYERS, n)} />
      <ThemesSheet open={sheet === 'themes'} onClose={close} />
    </Screen>
  );
}

/* ─────────────────────────── Sheets ─────────────────────────── */

interface SheetProps {
  open: boolean;
  onClose: () => void;
}

const Done = ({ onClose }: { onClose: () => void }) => (
  <Button kind="primary" block onClick={onClose}>
    {t('artist.setup.done')}
  </Button>
);

/** The smallest table that may have two odd ones. */
const twoFrom = Array.from({ length: MAX_PLAYERS + 1 }, (_, n) => n).find((n) => n >= MIN_PLAYERS && maxOdd(n) > 1)!;

export function OddSheet({ open, onClose, n }: SheetProps & { n: number }) {
  const { odd } = setup.value;
  const most = maxOdd(n);
  return (
    <Sheet open={open} onClose={onClose} title={t('artist.setup.oddTitle')} footer={<Done onClose={onClose} />}>
      {most > 1 && (
        <Segmented
          label={t('artist.setup.oddTitle')}
          value={odd ? clampOdd(odd, n) : 0}
          onChange={(v) => patchSetup({ odd: v })}
          options={[{ value: 0, label: t('artist.setup.auto', { n: autoOdd(n) }) }, ...Array.from({ length: most }, (_, i) => ({ value: i + 1, label: String(i + 1) }))]}
        />
      )}
      <p class="block__hint">{most > 1 ? t('artist.setup.oddHint') : t('artist.setup.oddNeeds', { n: twoFrom })}</p>
    </Sheet>
  );
}

export function LapsSheet({ open, onClose, n }: SheetProps & { n: number }) {
  return (
    <Sheet open={open} onClose={onClose} title={t('artist.setup.lapsTitle')} footer={<Done onClose={onClose} />}>
      <Segmented
        label={t('artist.setup.lapsTitle')}
        value={setup.value.laps}
        onChange={(laps) => patchSetup({ laps })}
        options={[{ value: 0, label: t('artist.setup.auto', { n: autoLaps(n) }) }, ...LAPS.map((k) => ({ value: k as number, label: String(k) }))]}
      />
      <p class="block__hint">{t('artist.setup.lapsHint')}</p>
    </Sheet>
  );
}

export function ThemesSheet({ open, onClose }: SheetProps) {
  const { off } = setup.value;
  const on = allThemes.value.filter((x) => !off.includes(x.id));
  const all = on.length === allThemes.value.length;
  const close = () => {
    // Nothing chosen is the same as everything, and is shown so the next time.
    if (!on.length) patchSetup({ off: [] });
    onClose();
  };
  return (
    <Sheet
      open={open}
      onClose={close}
      title={t('artist.setup.themesTitle')}
      wide
      footer={
        <div class="pair">
          <Button block onClick={() => patchSetup({ off: all ? allThemes.value.map((x) => x.id) : [] })}>
            {t(all ? 'artist.setup.themesNone' : 'artist.setup.themesAll')}
          </Button>
          <Done onClose={close} />
        </div>
      }
    >
      {/* Always there, so that nothing moves when it changes. */}
      <p class="note">{on.length ? tn('artist.setup.themesOn', on.length) : t('artist.setup.themesAny')}</p>
      <div class="art-themes">
        {allThemes.value.map((x) => (
          <Toggle
            key={x.id}
            checked={on.includes(x)}
            onChange={(want) => patchSetup({ off: want ? off.filter((id) => id !== x.id) : [...off, x.id] })}
            label={x.name}
            hint={t('artist.setup.themeSome', { words: x.words.slice(0, 3).join(', ') })}
          />
        ))}
      </div>
    </Sheet>
  );
}
