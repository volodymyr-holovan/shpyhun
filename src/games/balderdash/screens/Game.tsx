/**
 * «17%» on one phone (route balderdash/game): the word lies before everybody, the phone goes round
 * the writers under their covers, and then all read, vote and open the meanings together.
 */
import { useEffect, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { EndPage, listed, openLabel, OpenPage, Page, ScorePage, TableVote, TAP_GAP_MS, useArmed } from '../../../core/bluff/pages';
import { Button, Dialog, Screen, Sheet, toast } from '../../../core/ui/components';
import { bluffCourse } from '../../../core/bluff/course';
import { GuardedButton, PassButton } from '../../../core/ui/deal';
import { PeopleSheet } from '../../../core/ui/people';
import { coverUp, CoverTurn, EndedPage, TableBand, tooFew, type Opened } from '../../../core/ui/turn';
import { cleanLine } from '../../../core/logic/text';
import { haptic, useWakeLock } from '../../../core/ui/device';
import { navigate, resetTo, route } from '../../../core/ui/nav';
import { t } from '../../../core/i18n';
import { DuckCut, OneDuck } from '../drawings';
import { canSwap, finish, gains, MEANING_MAX, next, openingNow, openings, orderOf, swapWord, takeBack, toOpen, totals, toVote, toWrite, turnOf, vote, voterNow, wordNow, write, writerNow } from '../logic/game';
import type { Game } from '../logic/persist';
import { playedWith, words } from '../logic/words';
import { game, kit, openNext, party, setup, step } from '../state/store';
import { RaftOf, shownOf, Word, Writing } from './Pages';
import { begin } from './Setup';
import { FeedbackItem } from '../../../core/ui/feedback';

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
      <PeopleSheet {...people} open={layer.value === 'people'} onClose={close} action={g.phase === 'end' ? undefined : { label: t('bluff.menu.restart'), onClick: again }} />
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
    <Sheet open={layer.value === 'menu'} onClose={close} title={t('bluff.menu.title')}>
      <div class="menu-list">
        {g.phase === 'write' && item(t('bluff.menu.skip'), () => step((x) => write(x, writerNow(x), '')))}
        {g.phase === 'write' && canSwap(g) && item(t('balderdash.word.swap'), () => (g.given.length ? (layer.value = 'swap') : swap(g)))}
        {item(t('bluff.menu.finish'), () => (g.no || g.phase === 'score' ? step(finish) : setUp()))}
        <Button block onClick={() => (layer.value = 'people')}>
          {t('core.deal.people')}
        </Button>
        <FeedbackItem game="balderdash" onClose={close} />
        <Button block onClick={home}>
          {t('core.deal.exit')}
        </Button>
      </div>
    </Sheet>
  );
}

const Band = ({ g }: { g: Game }) => <TableBand text={t('balderdash.count', { n: g.no + 1, total: g.total })} course={bluffCourse(g, g.phase === 'score' ? totals(g) : g.points, g.players, (k) => (k === g.no ? t('balderdash.count', { n: k + 1, total: g.total }) : String(k + 1)), () => step(finish))} onMenu={openMenu} />;
const nameAt = (g: Game) => (seat: number) => g.players[seat]!;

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
      <p class="lead bl-flush">{t('balderdash.word.ask')}</p>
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
      hint={t('bluff.write.hint')}
      people={{ names: orderOf(g).map((s) => g.players[s]!), now: orderOf(g).indexOf(seat) }}
      art={<DuckCut />}
      word={t(draft.opened ? 'bluff.write.again' : 'bluff.write.open')}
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
                word={t('bluff.write.pass')}
                sub={last ? t('bluff.write.lastSub') : t('bluff.write.passSub', { name: after })}
                aria={last ? `${t('bluff.write.pass')}, ${t('bluff.write.lastSub')}` : t('bluff.write.passAria', { name: after })}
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

function Vote({ g }: { g: Game }) {
  const who = voterNow(g);
  return (
    <TableVote
      band={<Band g={g} />}
      lines={g.lines}
      voting={g.phase === 'vote'}
      who={who >= 0 ? g.players[who]! : ''}
      about={
        <p class="bl__note" dir="auto">
          {wordNow(g).text}
        </p>
      }
      under={(i) =>
        listed(
          orderOf(g)
            .filter((s) => g.votes[s] === i)
            .map(nameAt(g)),
        )
      }
      answers={g.votes.filter((v) => v >= 0).length}
      onVote={() => step(toVote)}
      onPick={(i) => step((x) => vote(x, voterNow(x), i))}
      onBack={() => step(takeBack)}
      onOpen={() => step(toOpen)}
    />
  );
}

function Open({ g }: { g: Game }) {
  const [armAt] = useState(() => performance.now() + TAP_GAP_MS);
  return (
    <OpenPage
      band={<Band g={g} />}
      shown={shownOf(g, nameAt(g))}
      lie={<OneDuck />}
      truth={<OneDuck alive />}
      dock={
        <GuardedButton armAt={armAt} class="btn btn--primary btn--block" onTap={openNext}>
          {openLabel(openingNow(g), g.shown + 1 >= openings(g).length)}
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
      points={totals(g)}
      plus={gains(g)}
      nameOf={nameAt(g)}
      dock={
        <div class="pair">
          {g.no + 1 < g.total && (
            <GuardedButton armAt={armAt} class="btn btn--secondary" onTap={() => step(finish)}>
              {t('core.course.end')}
            </GuardedButton>
          )}
          <GuardedButton armAt={armAt} class="btn btn--primary" onTap={() => step((x) => next(x))}>
            {t('balderdash.score.next')}
          </GuardedButton>
        </div>
      }
    />
  );
}

const End = ({ g }: { g: Game }) => (
  <EndPage
    game="balderdash"
    points={totals(g)}
    plus={gains(g)}
    nameOf={nameAt(g)}
    onHome={() => {
      kit.end();
      home();
    }}
    onPeople={() => (layer.value = 'people')}
    onSetup={setUp}
    onAgain={() => {
      if (!begin()) setUp();
    }}
  />
);
