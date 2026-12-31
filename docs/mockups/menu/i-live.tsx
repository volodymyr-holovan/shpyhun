/**
 * «Жива ковдра»: every game on one screen, and under it the sentence about the evening. A word changed in it
 * puts out the games that do not suit; nothing moves, and a game that is out still opens.
 */
import { Quilt } from './c-quilt';
import { useSentence } from './e-talk';
import { Tools, type Menu } from './kit';

export function Live({ games, open, find }: Menu) {
  const { suits, sentence, words } = useSentence();
  return (
    <div class="live">
      <div class="top"><button type="button" class="k-room">До кімнати</button><Tools find={find} /></div>
      <Quilt games={games} open={open} suits={suits} none="Такої гри ще немає" />
      <div class="live__say"><div class="live__line">{sentence}</div>{words}</div>
    </div>
  );
}
