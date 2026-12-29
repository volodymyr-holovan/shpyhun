/**
 * «Balderdash» on one phone (route balderdash/game): the word lies before everybody, the phone goes round
 * the writers under their covers, and then all read, vote and open the meanings together.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Button, Dialog, IconButton, Screen, Sheet, toast } from '../../../core/ui/components';
import { GuardedButton, HANDOVER_GUARD_MS, PassButton } from '../../../core/ui/deal';
import { PeopleSheet } from '../../../core/ui/people';
import { coverUp, CoverTurn, EndedPage, TableBand, tooFew, type Opened } from '../../../core/ui/turn';
import { cleanLine } from '../../../core/logic/text';
import { haptic, useWakeLock } from '../../../core/ui/device';
import { navigate, resetTo, route } from '../../../core/ui/nav';
import { t } from '../../../core/i18n';
import { DuckCut } from '../drawings';
import { believers, canSwap, finish, gains, isReal, MEANING_MAX, next, openingNow, openings, orderOf, swapWord, takeBack, toOpen, totals, toVote, toWrite, turnOf, vote, voterNow, wordNow, write, writerNow, type Round } from '../logic/game';
import type { Game } from '../logic/persist';
import { playedWith, words } from '../logic/words';
import { game, kit, openNext, party, setup, step } from '../state/store';
import { Lines, OpenPage, Page, RaftOf, ScorePage, winners, Word, Writing, type Shown } from './Pages';
import { begin } from './Setup';

/* ─────────────────────────── Shell ─────────────────────────── */

type Layer = null | 'menu' | 'people' | 'swap';
/** Opened by ⋯ and by «back» (the guard below is installed before the screen is). */
const layer = signal<Layer>(null);

export function balderdashBackGuard(): boolean {
  const g = game.value;
  if (route.value.name !== 'balderdash/game' || !g || g.phase === 'end') return true;
  openMenu();
  return false;
}
const openMenu = () => {
  coverUp();
  layer.value = 'menu';
};
const close = () => (layer.value = null);
const home = () => resetTo({ name: 'balderdash/home' });
const setUp = () => {
  kit.end();
  home();
  navigate({ name: 'balderdash/setup' });
};
/** What has been on the table is not dealt again for a long while. */
const seen = (g: Game) => kit.played('words', words.value.length, playedWith(g));

/** A page of the opening with names instead of seats, on one phone and in a room. */
export function shownOf(g: Round, nameOf: (seat: number) => string): Shown {
  const o = openingNow(g);
  if (o.at === 'rest') return { at: 'rest', lines: o.lines.map((i) => ({ text: g.lines[i]!.text, by: g.lines[i]!.by.map(nameOf), of: g.lines[i]!.of })) };
  const l = g.lines[o.line]!;
  const believed = believers(g, o.line).map(nameOf);
  if (isReal(g, o.line)) return { at: 'real', word: wordNow(g).text, text: l.text, believed };
  return { at: 'line', text: l.text, believed, told: o.at === 'line' && o.told, by: l.by.map(nameOf), of: l.of };
}
/** What the button under it says. */
export function openLabel(g: Round): string {
  const o = openingNow(g);
  if (o.at === 'line' && !o.told) return t('balderdash.open.whose');
  return t(g.shown + 1 < openings(g).length ? 'balderdash.open.next' : 'balderdash.open.score');
}

export function GameScreen() {
  const g = game.value;
  const people = party.props();
  useWakeLock(!!g && g.phase !== 'end');
  useEffect(
    () => () => {
      close();
      // A game everybody has seen the end of is not kept: the start screen offers a new one.
      if (game.value?.phase === 'end') kit.end();
    },
    [],
  );
  useEffect(() => window.scrollTo(0, 0), [g?.phase]);

  if (!g) {
    return (
      <Screen name="balderdash-game" game="balderdash" stage>
        <EndedPage onHome={home} />
      </Screen>
    );
  }
  const again = () => {
    close();
    if (!begin()) toast(tooFew(party.props()));
  };
  const key = `${g.id}-${g.at}-${g.phase}`;
  return (
    <Screen name="balderdash-game" game="balderdash" stage bright={g.phase !== 'write'} class="screen--fixed">
      {g.phase === 'word' && <TheWord g={g} key={key} />}
      {g.phase === 'write' && <Turn g={g} key={`${g.id}-${turnOf(g)}`} />}
      {(g.phase === 'read' || g.phase === 'vote') && <Vote g={g} key={`${g.id}-${g.at}-vote`} />}
      {g.phase === 'open' && <Open g={g} key={`${key}-${g.shown}`} />}
      {g.phase === 'score' && <Score g={g} key={key} />}
      {g.phase === 'end' && <End g={g} />}
      <Menu g={g} />
      {/* From the ⋯ menu a new game follows; at the end the change waits for «Ще раз». */}
      <PeopleSheet {...people} open={layer.value === 'people'} onClose={close} action={g.phase === 'end' ? undefined : { label: t('balderdash.menu.restart'), onClick: again }} />
      <Dialog
        open={layer.value === 'swap'}
        title={t('balderdash.menu.swapTitle')}
        onClose={close}
        actions={[
          { label: t('core.common.cancel'), kind: 'secondary', onClick: close },
          {
            label: t('balderdash.word.swap'),
            kind: 'primary',
            onClick: () => {
              close();
              swap(g);
            },
          },
        ]}
      >
        {t('balderdash.menu.swapBody')}
      </Dialog>
    </Screen>
  );
}

function Menu({ g }: { g: Game }) {
  const item = (label: string, run: () => void) => (
    <Button
      block
      onClick={() => {
        close();
        run();
      }}
    >
      {label}
    </Button>
  );
  return (
    <Sheet open={layer.value === 'menu'} onClose={close} title={t('balderdash.menu.title')}>
      <div class="menu-list">
        {g.phase === 'write' && item(t('balderdash.menu.skip'), () => step((x) => write(x, writerNow(x), '')))}
        {g.phase === 'write' && canSwap(g) && item(t('balderdash.word.swap'), () => (g.given.length ? (layer.value = 'swap') : swap(g)))}
        {item(t('balderdash.menu.finish'), () => (g.no || g.phase === 'score' ? step(finish) : setUp()))}
        <Button block onClick={() => (layer.value = 'people')}>
          {t('core.deal.people')}
        </Button>
        <Button block onClick={home}>
          {t('core.deal.exit')}
        </Button>
      </div>
    </Sheet>
  );
}

const Band = ({ g }: { g: Game }) => <TableBand text={t('balderdash.count', { n: g.no + 1, total: g.total })} onMenu={openMenu} />;
const nameAt = (g: Game) => (seat: number) => g.players[seat]!;
const useArmed = () => useState(() => performance.now() + HANDOVER_GUARD_MS)[0];

function swap(g: Game): void {
  seen(g);
  // From a cover back to the table: everybody has to see the new one.
  if (step((x) => ({ ...swapWord(x), phase: 'word' }))) toast(t('balderdash.word.swapped'));
}

/* ─────────────────────────── The word and what it might mean ─────────────────────────── */

function TheWord({ g }: { g: Game }) {
  const armAt = useArmed();
  return (
    <Page
      band={<Band g={g} />}
      dock={
        <div class="pair">
          <GuardedButton armAt={canSwap(g) ? armAt : null} class="btn btn--secondary" onTap={() => swap(g)}>
            {t('balderdash.word.swap')}
          </GuardedButton>
          <GuardedButton
            armAt={armAt}
            class="btn btn--primary"
            onTap={() => {
              seen(g);
              step(toWrite);
            }}
          >
            {t('balderdash.word.start')}
          </GuardedButton>
        </div>
      }
    >
      <h1>
        <Word text={wordNow(g).text} max={132} />
      </h1>
      <p class="lead ba-flush">{t('balderdash.word.ask')}</p>
    </Page>
  );
}

function Turn({ g }: { g: Game }) {
  const seat = writerNow(g);
  const draft = kit.draftOf(g);
  const word = wordNow(g).text;
  return (
    <CoverTurn
      band={<TableBand text={word} onMenu={openMenu} />}
      above={<RaftOf n={g.n} given={g.given.length} />}
      name={g.players[seat]!}
      hint={t('balderdash.write.hint')}
      art={<DuckCut />}
      word={t(draft.opened ? 'balderdash.write.again' : 'balderdash.write.open')}
      onOpen={() => kit.patchDraft(g, { opened: true })}
      onName={draft.opened || setup.value.useNames ? undefined : (name) => party.nameSeat(seat, name)}
    >
      {({ armAt, hide }: Opened) => {
        const text = cleanLine(draft.text[0], MEANING_MAX);
        const last = g.given.length + 1 === g.n;
        const after = last ? '' : g.players[writerNow({ ...g, given: [...g.given, seat] })]!;
        return (
          <Writing
            band={<TableBand text={g.players[seat]!} onMenu={openMenu} />}
            word={word}
            text={draft.text[0] ?? ''}
            onText={(x) => kit.patchDraft(g, { text: [x] })}
            action={
              <PassButton
                armAt={text ? armAt : null}
                word={t('balderdash.write.pass')}
                sub={last ? t('balderdash.write.lastSub') : t('balderdash.write.passSub', { name: after })}
                aria={last ? `${t('balderdash.write.pass')}, ${t('balderdash.write.lastSub')}` : t('balderdash.write.passAria', { name: after })}
                onPass={() => {
                  hide(); // synchronous: the words go before the next frame
                  haptic(8);
                  step((x) => write(x, seat, text));
                }}
              />
            }
          />
        );
      }}
    </CoverTurn>
  );
}

/* ─────────────────────────── Reading and voting ─────────────────────────── */

/** Two answers of one finger: the second one would be the next player's. */
const TAP_GAP_MS = 350;

/** One list from the first reading to the last answer; only what is asked over it changes. */
function Vote({ g }: { g: Game }) {
  const armAt = useArmed();
  const tapped = useRef(0);
  const voting = g.phase === 'vote';
  const who = voterNow(g);
  const names = (i: number) =>
    orderOf(g)
      .filter((s) => g.votes[s] === i)
      .map(nameAt(g))
      .join(t('core.people.listJoin'));
  return (
    <Page
      band={<Band g={g} />}
      dock={
        voting ? (
          <div class="pair ba-pair">
            <Button disabled={!g.votes.some((v) => v >= 0)} onClick={() => step(takeBack)}>
              {t('balderdash.vote.back')}
            </Button>
            <Button kind="primary" disabled={who >= 0} onClick={() => step(toOpen)}>
              {t('balderdash.vote.open')}
            </Button>
          </div>
        ) : (
          <GuardedButton armAt={armAt} class="btn btn--primary btn--block" onTap={() => step(toVote)}>
            {t('balderdash.read.vote')}
          </GuardedButton>
        )
      }
    >
      <div class="ba-head">
        <h1 class="ba-title" aria-live="polite" dir="auto">
          {!voting ? wordNow(g).text : who >= 0 ? t('balderdash.vote.title', { name: g.players[who]! }) : t('balderdash.vote.all')}
        </h1>
        <p class="ba__note">{voting ? wordNow(g).text : t('balderdash.read.title')}</p>
      </div>
      <Lines
        lines={g.lines}
        under={voting ? names : undefined}
        onPick={
          voting && who >= 0
            ? (i) => {
                if (performance.now() - tapped.current < TAP_GAP_MS) return;
                tapped.current = performance.now();
                haptic(8);
                step((x) => vote(x, voterNow(x), i));
              }
            : undefined
        }
      />
    </Page>
  );
}

function Open({ g }: { g: Game }) {
  const [armAt] = useState(() => performance.now() + TAP_GAP_MS);
  return (
    <OpenPage
      band={<Band g={g} />}
      shown={shownOf(g, nameAt(g))}
      dock={
        <GuardedButton armAt={armAt} class="btn btn--primary btn--block" onTap={openNext}>
          {openLabel(g)}
        </GuardedButton>
      }
    />
  );
}

/* ─────────────────────────── The points ─────────────────────────── */

function Score({ g }: { g: Game }) {
  const armAt = useArmed();
  return (
    <ScorePage
      band={<Band g={g} />}
      title={t('balderdash.score.title')}
      points={totals(g)}
      plus={gains(g)}
      nameOf={nameAt(g)}
      dock={
        <GuardedButton armAt={armAt} class="btn btn--primary btn--block" onTap={() => step((x) => next(x))}>
          {t('balderdash.score.next')}
        </GuardedButton>
      }
    />
  );
}

function End({ g }: { g: Game }) {
  const armAt = useArmed();
  const points = totals(g);
  return (
    <ScorePage
      title={winners(points, nameAt(g)) || t('balderdash.score.title')}
      points={points}
      plus={gains(g)}
      nameOf={nameAt(g)}
      band={
        <TableBand
          start={
            <IconButton
              icon="back"
              label={t('core.deal.toHome')}
              class="band__start"
              onClick={() => {
                kit.end();
                home();
              }}
            />
          }
        />
      }
      dock={
        <>
          <div class="pair">
            <GuardedButton armAt={armAt} class="btn btn--secondary" onTap={() => (layer.value = 'people')}>
              {t('balderdash.end.people')}
            </GuardedButton>
            <GuardedButton armAt={armAt} class="btn btn--secondary" onTap={setUp}>
              {t('balderdash.end.setup')}
            </GuardedButton>
          </div>
          <GuardedButton
            armAt={armAt}
            class="btn btn--primary btn--block"
            onTap={() => {
              if (!begin()) setUp();
            }}
          >
            {t('balderdash.end.again')}
          </GuardedButton>
        </>
      }
    />
  );
}
