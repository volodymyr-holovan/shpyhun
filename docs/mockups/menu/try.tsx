/** All of them side by side, for looking (scripts: look.mjs). ?w=390&h=844&n=30 */
import { render } from 'preact';
import { Phone, PROTOS } from './protos';
import { Beast, IDS } from './beasts';
import type { Count } from './games';

const q = new URLSearchParams(location.search);
const num = (k: string, or: number) => Number(q.get(k) ?? or);
if (q.has('boxes')) {
  render(<div>{IDS.map((id) => <Beast key={id} id={id} />)}</div>, document.body);
  const out: Record<string, number[]> = {};
  for (const g of document.querySelectorAll<SVGGElement>('[data-beast]')) {
    const b = g.getBBox();
    out[g.dataset.beast!] = [Math.floor(b.x), Math.floor(b.y), Math.ceil(b.width) + 1, Math.ceil(b.height) + 1];
  }
  (window as unknown as { boxes: unknown }).boxes = out;
} else {
  render(
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', padding: '16px', background: '#777' }}>
      {(q.get('p')?.split(',') ?? Object.keys(PROTOS)).map((id) => <div key={id} id={`p-${id}`}><Phone id={id} count={num('n', 30) as Count} w={num('w', 390)} h={num('h', 844)} /></div>)}
    </div>,
    document.body,
  );
}
