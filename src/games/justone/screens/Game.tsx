/**
 * «Just One» on one phone (route justone/game): it goes round the writers under their covers, then to all
 * of them, then lies before the one who guesses.
 */
import { useEffect, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Button, IconButton, Screen, Sheet, toast } from '../../../core/ui/components';
import { GuardedButton, HANDOVER_GUARD_MS, PassButton } from '../../../core/ui/deal';
import { PeopleSheet } from '../../../core/ui/people';
import { coverUp, CoverTurn, EndedPage, TableBand, tooFew, type Opened } from '../../../core/ui/turn';
import type { CourseOf } from '../../../core/ui/course';
import { haptic, useWakeLock } from '../../../core/ui/device';
import { navigate, resetTo, route } from '../../../core/ui/nav';
import { t } from '../../../core/i18n';
import { GoatCut } from '../drawings';
import { canSwap, canUndo, finish, guesserOf, hintsEach, openWord, swapWord, toGuess, turnOf, undo, verdict, wordNow, write, writerNow, writersOf } from '../logic/game';
import type { Game } from '../logic/persist';
import { words } from '../logic/words';
import { game, goOn, kit, party, setup, step } from '../state/store';
import { AnswerPage, BridgeOf, cleanHints, EndPage, GuessPage, Writing } from './Pages';
import { begin } from './Setup';

/* ─────────────────────────── Shell ─────────────────────────── */

type Layer = null | 'menu' | 'people';
/** Opened by ⋯ and by «back» (the guard below is installed before the screen is). */
const layer = signal<Layer>(null);

export function justoneBackGuard(): boolean {
  const g = game.value;
  if (route.value.name !== 'justone/game' || !g || g.phase === 'end') return true;
  openMenu();
  return false;
}
const openMenu = () => {
  coverUp();
  layer.value = 'menu';
};
const close = () => (layer.value = null);
const home = () => resetTo({ name: 'justone/home' });
const setUp = () => {
  kit.end();
  home();
  navigate({ name: 'justone/setup' });
};
/** A word that has been seen is not dealt again for a long while. */
const seen = (g: Game) => kit.played('words', words.value.length, [g.pack[g.at]!.at]);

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
      <Screen name="justone-game" game="justone" stage>
        <EndedPage onHome={home} />
      </Screen>
    );
  }
  const again = () => {
    close();
    if (!begin()) toast(tooFew(party.props()));
  };
  const secret = g.phase === 'write';
  return (
    <Screen name="justone-game" game="justone" stage bright={!secret} class="screen--fixed">
      {g.phase === 'write' && <Turn g={g} key={`${g.id}-${turnOf(g)}`} />}
      {g.phase === 'guess' && <Guess g={g} key={`${g.id}-${g.at}-guess`} />}
      {g.phase === 'answer' && <TheWord g={g} key={`${g.id}-${g.at}-word`} />}
      {g.phase === 'end' && <End g={g} />}
      <Menu g={g} />
      {/* From the ⋯ menu a new game follows; at the end the change waits for «Ще раз». */}
      <PeopleSheet {...people} open={layer.value === 'people'} onClose={close} action={g.phase === 'end' ? undefined : { label: t('justone.menu.restart'), onClick: again }} />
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
    <Sheet open={layer.value === 'menu'} onClose={close} title={t('justone.menu.title')}>
      <div class="menu-list">
        {canUndo(g) && item(t('justone.menu.undo'), () => step(undo))}
        {g.phase === 'write' && item(t('justone.menu.skip'), () => step((x) => pass(x, writerNow(x), [])))}
        {canSwap(g) && g.given.length > 0 && item(t('justone.menu.swap'), () => swap(g))}
        {item(t('justone.menu.finish'), () => (g.past.length ? step(finish) : setUp()))}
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

/** Who guessed what, who guesses now and who will. */
const courseOf = (g: Game): CourseOf => ({
  steps: [
    ...g.past.map((p) => ({ label: p.fate === 'gone' ? '–' : g.players[p.who]!, mark: p.fate === 'won' ? ('good' as const) : ('bad' as const) })),
    ...Array.from({ length: g.total - g.past.length }, (_, k) => ({ label: k ? g.players[(guesserOf(g) + k) % g.n]! : t('justone.guess.title', { name: g.players[guesserOf(g)]! }) })),
  ],
  now: g.past.length,
  onFinish: g.past.length ? () => step(finish) : undefined,
});
const Band = ({ g }: { g: Game }) => <TableBand text={t('justone.count', { n: g.past.length + 1, total: g.total })} course={courseOf(g)} onMenu={openMenu} />;

/* ─────────────────────────── The hints ─────────────────────────── */

/**
 * With the last writer the phone goes straight to the one who guesses. Alike hints are out already; nobody is shown
 * all of them first, for a phone that goes «to everybody» is turned to the table and the guesser reads along.
 */
const pass = (g: Game, seat: number, lines: readonly string[]): Game => toGuess(write(g, seat, lines));

function swap(g: Game): void {
  seen(g);
  if (step(swapWord)) toast(t('justone.write.swapped'));
}

function Turn({ g }: { g: Game }) {
  const seat = writerNow(g);
  const draft = kit.draftOf(g);
  const guesser = g.players[guesserOf(g)]!;
  return (
    <CoverTurn
      band={<Band g={g} />}
      above={<BridgeOf past={g.past} total={g.total} />}
      name={g.players[seat]!}
      hint={t('justone.write.hint', { name: guesser })}
      people={{ names: writersOf(g).map((s) => g.players[s]!), now: writersOf(g).indexOf(seat) }}
      art={<GoatCut />}
      word={t(draft.opened ? 'justone.write.again' : 'justone.write.open')}
      onOpen={() => kit.patchDraft(g, { opened: true })}
      onName={draft.opened || setup.value.useNames ? undefined : (name) => party.nameSeat(seat, name)}
    >
      {({ armAt, hide }: Opened) => {
        const ready = cleanHints(draft.text);
        const last = g.given.length + 2 === g.n;
        const next = last ? '' : g.players[writerNow({ ...g, given: [...g.given, seat] })]!;
        return (
          <Writing
            band={<TableBand text={t('justone.write.forWhom', { name: guesser })} onMenu={openMenu} />}
            word={wordNow(g)}
            n={hintsEach(g.n)}
            lines={draft.text}
            onLines={(text) => kit.patchDraft(g, { text })}
            onSwap={g.given.length === 0 && canSwap(g) ? () => swap(g) : undefined}
            action={
              <PassButton
                armAt={ready.length ? armAt : null}
                word={t('justone.write.pass')}
                sub={last ? t('justone.write.lastSub', { name: guesser }) : t('justone.write.passSub', { name: next })}
                aria={last ? `${t('justone.write.pass')}, ${t('justone.write.lastSub', { name: guesser })}` : t('justone.write.passAria', { name: next })}
                onPass={() => {
                  hide(); // synchronous: the word goes before the next frame
                  haptic(8);
                  step((x) => pass(x, seat, ready));
                }}
              />
            }
          />
        );
      }}
    </CoverTurn>
  );
}

/* ─────────────────────────── The answer ─────────────────────────── */

function Guess({ g }: { g: Game }) {
  const [armAt] = useState(() => performance.now() + HANDOVER_GUARD_MS);
  const left = g.hints.filter((h) => !h.out);
  return (
    <GuessPage
      band={<Band g={g} />}
      title={t('justone.guess.title', { name: g.players[guesserOf(g)]! })}
      hints={left}
      out={g.hints.length - left.length}
      dock={
        <div class="pair jo-pair">
          <GuardedButton armAt={armAt} class="btn btn--secondary" onTap={() => step((x) => verdict(x, 'passed'))}>
            {t('justone.guess.pass')}
          </GuardedButton>
          <GuardedButton armAt={armAt} class="btn btn--primary" onTap={() => step(openWord)}>
            {t('justone.guess.open')}
          </GuardedButton>
        </div>
      }
    />
  );
}

function TheWord({ g }: { g: Game }) {
  const [armAt] = useState(() => performance.now() + HANDOVER_GUARD_MS);
  const on = (fate?: 'won' | 'wrong') => {
    seen(g);
    goOn((x) => (fate ? verdict(x, fate) : x));
  };
  return (
    <AnswerPage
      band={<Band g={g} />}
      word={wordNow(g)}
      hints={g.hints}
      nameOf={(i) => g.players[i]!}
      note={g.fate ? t('justone.answer.passed') : undefined}
      dock={
        g.fate ? (
          <GuardedButton armAt={armAt} class="btn btn--primary btn--block" onTap={() => on()}>
            {t('justone.answer.next')}
          </GuardedButton>
        ) : (
          <div class="pair">
            <GuardedButton armAt={armAt} class="btn btn--secondary" onTap={() => on('wrong')}>
              {t('justone.answer.wrong')}
            </GuardedButton>
            <GuardedButton armAt={armAt} class="btn btn--primary" onTap={() => on('won')}>
              {t('justone.answer.won')}
            </GuardedButton>
          </div>
        )
      }
    />
  );
}

function End({ g }: { g: Game }) {
  const [armAt] = useState(() => performance.now() + HANDOVER_GUARD_MS);
  return (
    <EndPage
      past={g.past}
      total={g.total}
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
        >
          {canUndo(g) && <IconButton icon="undo" label={t('justone.menu.undo')} class="band__end" onClick={() => step(undo)} />}
        </TableBand>
      }
    >
      <div class="pair">
        <GuardedButton armAt={armAt} class="btn btn--secondary" onTap={() => (layer.value = 'people')}>
          {t('justone.end.people')}
        </GuardedButton>
        <GuardedButton armAt={armAt} class="btn btn--secondary" onTap={setUp}>
          {t('justone.end.setup')}
        </GuardedButton>
      </div>
      <GuardedButton
        armAt={armAt}
        class="btn btn--primary btn--block"
        onTap={() => {
          if (!begin()) setUp();
        }}
      >
        {t('justone.end.again')}
      </GuardedButton>
    </EndPage>
  );
}
