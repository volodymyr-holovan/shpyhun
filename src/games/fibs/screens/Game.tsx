/**
 * «Брехалище» on one phone (route fibs/game): one player chooses a category, the fact lies before
 * everybody, the phone goes round the liars under their covers, and then all read, vote and open
 * together. The next fact is somebody else's to choose.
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
import { HeadCut, OneBeast } from '../drawings';
import { drawFact, type Fact } from '../logic/facts';
import { canSwap, finish, gains, LIE_MAX, next, openingNow, openings, orderOf, pick, pickerNow, swapFact, takeBack, toOpen, totals, toVote, toWrite, turnOf, vote, voterNow, write, writerNow } from '../logic/game';
import type { Game } from '../logic/persist';
import { game, kit, openNext, party, setup, startGame, step } from '../state/store';
import { FactText, PackOf, PickPage, shownOf, useLie, Writing } from './Pages';
import { FeedbackItem } from '../../../core/ui/feedback';

/* ─────────────────────────── Shell ─────────────────────────── */

type Layer = null | 'menu' | 'people' | 'swap';
/** Opened by ⋯ and by «back» (the guard below is installed before the screen is). */
const layer = signal<Layer>(null);

export function fibsBackGuard(): boolean {
  const g = game.value;
  if (route.value.name !== 'fibs/game' || !g || g.phase === 'end') return true;
  openMenu();
  return false;
}
const openMenu = () => {
  coverUp();
  layer.value = 'menu';
};
const close = () => (layer.value = null);
const home = () => resetTo({ name: 'fibs/home' });
const setUp = () => {
  kit.end();
  home();
  navigate({ name: 'fibs/setup' });
};
/** What has been on the table is not dealt again for a long while. */
export const seen = (fact: Fact) => kit.played(fact.cat, fact.of, [fact.at]);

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
      <Screen name="fibs-game" game="fibs" stage>
        <EndedPage onHome={home} />
      </Screen>
    );
  }
  const again = () => {
    close();
    if (!startGame()) toast(tooFew(party.props()));
  };
  const key = `${g.id}-${g.no}-${g.swaps}-${g.phase}`;
  return (
    <Screen name="fibs-game" game="fibs" stage bright={g.phase !== 'write'} class="screen--fixed">
      {g.phase === 'pick' && (
        <PickPage
          band={<Band g={g} />}
          title={t('fibs.pick.title', { name: g.players[pickerNow(g)]! })}
          g={g}
          onFact={(fact) => {
            seen(fact);
            step((x) => pick(x, fact));
          }}
          key={key}
        />
      )}
      {g.phase === 'fact' && <TheFact g={g} key={key} />}
      {g.phase === 'write' && <Turn g={g} key={`${g.id}-${turnOf(g)}`} />}
      {(g.phase === 'read' || g.phase === 'vote') && <Vote g={g} key={`${g.id}-${g.no}-vote`} />}
      {g.phase === 'open' && <Open g={g} key={`${key}-${g.shown}`} />}
      {g.phase === 'score' && <Score g={g} key={key} />}
      {g.phase === 'end' && <End g={g} />}
      <Menu g={g} />
      {/* From the ⋯ menu a new game follows; at the end the change waits for «Ще раз». */}
      <PeopleSheet {...people} open={layer.value === 'people'} onClose={close} action={g.phase === 'end' ? undefined : { label: t('bluff.menu.restart'), onClick: again }} />
      <Dialog
        open={layer.value === 'swap'}
        title={t('fibs.menu.swapTitle')}
        onClose={close}
        actions={[
          { label: t('core.common.cancel'), kind: 'secondary', onClick: close },
          {
            label: t('fibs.fact.swap'),
            kind: 'primary',
            onClick: () => {
              close();
              void swap(g);
            },
          },
        ]}
      >
        {t('fibs.menu.swapBody')}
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
        {g.phase === 'write' && item(t('fibs.fact.swap'), () => (g.given.length ? (layer.value = 'swap') : void swap(g)))}
        {item(t('bluff.menu.finish'), () => (g.no || g.phase === 'score' ? step(finish) : setUp()))}
        <Button block onClick={() => (layer.value = 'people')}>
          {t('core.deal.people')}
        </Button>
        <FeedbackItem game="fibs" onClose={close} />
        <Button block onClick={home}>
          {t('core.deal.exit')}
        </Button>
      </div>
    </Sheet>
  );
}

const Band = ({ g }: { g: Game }) => <TableBand text={t('fibs.count', { n: g.no + 1, total: g.total })} course={bluffCourse(g, g.phase === 'score' ? totals(g) : g.points, g.players, (k) => (k === g.no ? t('fibs.count', { n: k + 1, total: g.total }) : String(k + 1)), () => step(finish))} onMenu={openMenu} />;
const nameAt = (g: Game) => (seat: number) => g.players[seat]!;

/** Another one of the same category; from a cover back to the table, for everybody has to see it. */
async function swap(g: Game): Promise<void> {
  if (!g.fact || !canSwap(g)) return;
  try {
    const fact = await drawFact(g.fact.cat, kit.deck, g.fact.at);
    if (!step((x) => (x.id === g.id && turnOf(x) === turnOf(g) && canSwap(x) ? { ...swapFact(x, fact), phase: 'fact' } : x))) return;
    seen(fact);
    toast(t('fibs.fact.swapped'));
  } catch {
    toast(t('fibs.pick.failed'));
  }
}

/* ─────────────────────────── The fact and the lies ─────────────────────────── */

function TheFact({ g }: { g: Game }) {
  const armAt = useArmed();
  return (
    <Page
      band={<Band g={g} />}
      dock={
        <div class="pair">
          <GuardedButton armAt={armAt} class="btn btn--secondary" onTap={() => void swap(g)}>
            {t('fibs.fact.swap')}
          </GuardedButton>
          <GuardedButton armAt={armAt} class="btn btn--primary" onTap={() => step(toWrite)}>
            {t('fibs.fact.start')}
          </GuardedButton>
        </div>
      }
    >
      <FactText text={g.fact!.text} tag="h1" />
      <p class="lead bl-flush">{t('fibs.fact.ask')}</p>
    </Page>
  );
}

function Turn({ g }: { g: Game }) {
  const seat = writerNow(g);
  const draft = kit.draftOf(g);
  const lie = useLie(g.fact!);
  return (
    <CoverTurn
      band={<Band g={g} />}
      above={<PackOf n={g.n} given={g.given.length} />}
      name={g.players[seat]!}
      hint={t('bluff.write.hint')}
      art={<HeadCut />}
      people={{ names: orderOf(g).map((s) => g.players[s]!), now: orderOf(g).indexOf(seat) }}
      word={t(draft.opened ? 'bluff.write.again' : 'bluff.write.open')}
      onOpen={() => kit.patchDraft(g, { opened: true })}
      onName={draft.opened || setup.value.useNames ? undefined : (name) => party.nameSeat(seat, name)}
    >
      {({ armAt, hide }: Opened) => {
        const text = cleanLine(draft.text[0], LIE_MAX);
        const last = g.given.length + 1 === g.n;
        const after = last ? '' : g.players[writerNow({ ...g, given: [...g.given, seat] })]!;
        return (
          <Writing
            band={<TableBand text={g.players[seat]!} onMenu={openMenu} />}
            fact={g.fact!}
            text={draft.text[0] ?? ''}
            close={lie.close(text)}
            onText={(x) => kit.patchDraft(g, { text: [x] })}
            action={
              <PassButton
                armAt={text ? armAt : null}
                word={t('bluff.write.pass')}
                sub={last ? t('bluff.write.lastSub') : t('bluff.write.passSub', { name: after })}
                aria={last ? `${t('bluff.write.pass')}, ${t('bluff.write.lastSub')}` : t('bluff.write.passAria', { name: after })}
                onPass={() => {
                  if (lie.refuse(text)) return;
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

/* ─────────────────────────── Reading, voting, opening ─────────────────────────── */

function Vote({ g }: { g: Game }) {
  const who = voterNow(g);
  return (
    <TableVote
      band={<Band g={g} />}
      lines={g.lines}
      voting={g.phase === 'vote'}
      who={who >= 0 ? g.players[who]! : ''}
      about={<FactText text={g.fact!.text} small />}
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
      lie={<OneBeast />}
      truth={<OneBeast truth />}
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
            {t('fibs.score.next')}
          </GuardedButton>
        </div>
      }
    />
  );
}

const End = ({ g }: { g: Game }) => (
  <EndPage
    game="fibs"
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
      if (!startGame()) setUp();
    }}
  />
);
