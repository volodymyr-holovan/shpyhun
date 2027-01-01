/** The strip with the course of a game: its nights and days, and who was lost in each, as the town was told. */
import { Course, type CourseOf, type CourseStep } from '../../../../core/ui/course';
import { t } from '../../../../core/i18n';
import { dayNumber, finishNow, type MafiaGame } from '../../logic/engine';
import { goOn } from '../../logic/story';
import { step } from './Day';

const AHEAD = 3;
const night = (n: number): string => (n === 0 ? t('mafia.game.night.acquaintance') : t('mafia.game.night.title', { n }));

/** With a killing in the first night that night comes before the first day. */
export function courseOf(g: Pick<MafiaGame, 'night' | 'phase' | 'rules' | 'log' | 'players'>, onFinish?: () => void): CourseOf {
  const early = g.rules.firstNightKill;
  const day = dayNumber(g);
  const atNight = g.phase === 'night';
  const lost = (n: number, isDay: boolean): string | undefined =>
    g.log
      ?.filter((c) => c.n === n && c.day === isDay)
      .flatMap((c) => c.out.map((o) => g.players[o.seat]!.name))
      .join(', ') || undefined;
  const steps: CourseStep[] = [];
  if (atNight && g.night === 0) steps.push({ label: night(0) });
  let now = 0;
  for (let n = 1; ; n++) {
    const pair: [number, boolean][] = early ? [[n, false], [n, true]] : [[n, true], [n, false]];
    for (const [k, isDay] of pair) {
      if (!(atNight && g.night === 0) && (isDay ? !atNight && k === day : atNight && k === g.night)) now = steps.length;
      steps.push({ label: isDay ? t('mafia.game.day.title', { n: k }) : night(k), note: lost(k, isDay) });
    }
    if (n > Math.max(day, g.night)) break;
  }
  return { steps: steps.slice(0, now + 1 + AHEAD), now, list: 'plain', onFinish };
}

/** In a band, in the place of «Ніч 2». `still`: roles are open on the page. */
export const Days = ({ g, said, still }: { g: MafiaGame; said: string; still?: boolean }) => (
  // With the news that decided the game on the page it is over already: the same button leads to its end.
  <Course of={{ ...courseOf(g, () => step(g.phase === 'end' ? goOn : finishNow)), finishLabel: t('mafia.game.more.quitYes'), finishNote: g.phase === 'end' ? undefined : t('mafia.game.more.quitBody') }} said={said} still={still} />
);
