/**
 * A bot: it looks at the screen of a phone and taps like a person. It knows the app's controls and not the
 * games, so it plays every game there is, badly enough to be believed.
 */
import type { Phone } from './phone';

/** What bots write, by the kind of field. */
const WORDS = 'Banane Kaffee Regen Urlaub Tante Fahrrad Musik Zucker Winter Schlüssel Nachbar Montag Käse Laterne Koffer Wolke Turnschuh Pfütze Brille Gurke Ameise Kerze Sofa Zirkus Möwe Honig Treppe Gewitter Knopf Pudding'.split(' ');
const MEANINGS = [
  'ein Gerät, mit dem man früher Brot geschnitten hat',
  'wenn jemand zu lange in der Badewanne saß',
  'der letzte Bus am Sonntagabend',
  'ein Kuchen ohne Backpulver',
  'alter Ausdruck für einen sehr langsamen Boten',
  'das Geräusch, das nasse Schuhe machen',
  'ein Vogel, der nur nachts singt',
  'heimlich die Uhr vorstellen',
  'der Hocker eines Schusters',
  'eine Suppe aus allem, was noch da ist',
];
const SEEN = ['Ein Hund fährt Fahrrad', 'Eine Oma mit Regenschirm auf dem Mond', 'Jemand sucht im Dunkeln den Kühlschrank', 'Ein trauriger Kaktus', 'Zwei Fische streiten sich um eine Brille', 'Ein Mann trägt ein viel zu großes Brot'];

export interface BotOptions {
  /** On one phone: whose covers are not the bot's. Null: it plays for everybody, the pages for all included. */
  mine?: () => string | null;
  /** Milliseconds between two taps. */
  pace: () => number;
  /** German texts of controls a bot keeps its fingers off (leaving, sharing, ending the game). */
  avoid: ReadonlySet<string>;
  onState?: (s: 'plays' | 'waits') => void;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const any = <T>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]!;
const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

export class Bot {
  private on = false;
  /** On one phone: the bot has taken the cover off and has not passed the phone on yet. */
  private turn = false;
  private same = { text: '', times: 0 };

  constructor(
    readonly phone: Phone,
    private readonly o: BotOptions,
  ) {}

  get running(): boolean {
    return this.on;
  }
  start(): void {
    if (this.on) return;
    this.on = true;
    void this.live();
  }
  stop(): void {
    this.on = false;
    this.turn = false;
  }

  private async live(): Promise<void> {
    while (this.on) {
      await sleep(this.o.pace() * (0.7 + Math.random() * 0.7));
      if (!this.on || !this.phone.hook || !this.phone.frame.isConnected) continue;
      try {
        const played = this.step();
        this.o.onState?.(played ? 'plays' : 'waits');
      } catch (e) {
        // The screen has changed under the finger: look again.
        console.warn(`${this.phone.name}: ${String(e)}`);
      }
    }
  }

  private tap(el: Element): void {
    const win = this.phone.win;
    const b = el.getBoundingClientRect();
    const x = b.left + b.width * (0.4 + Math.random() * 0.2);
    const y = b.top + b.height * (0.4 + Math.random() * 0.2);
    const top = this.phone.doc.elementFromPoint(x, y);
    const at = top && el.contains(top) ? top : el;
    const more = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, isPrimary: true, pointerType: 'touch', button: 0, detail: 1, pointerId: 7 };
    for (const type of ['pointerdown', 'pointerup', 'click']) if (at.isConnected) at.dispatchEvent(new win.PointerEvent(type, more));
  }

  /** Fills the empty fields; true when there was something to write. */
  private write(root: ParentNode): boolean {
    let did = false;
    for (const f of root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('.tel-field, .write__field, .cn-ask')) {
      if (f.disabled || f.value || !f.offsetParent) continue;
      f.value = f.matches('.tel-field') ? any(SEEN) : f.matches('.write__field--long') ? any(MEANINGS) : any(WORDS);
      f.dispatchEvent(new this.phone.win.InputEvent('input', { bubbles: true }));
      did = true;
    }
    return did;
  }

  /** A few strokes on the sheet: a house, a face, a wave, somewhere. */
  private draw(pen: Element): void {
    const b = pen.getBoundingClientRect();
    const win = this.phone.win;
    const size = 0.2 + Math.random() * 0.25;
    const ox = 0.1 + Math.random() * (0.8 - size);
    const oy = 0.1 + Math.random() * (0.8 - size);
    const circle = Array.from({ length: 21 }, (_, i) => [0.5 + Math.cos(i / 3.2) / 2, 0.5 + Math.sin(i / 3.2) / 2] as const);
    const house = [[0, 1], [0, 0.45], [0.5, 0], [1, 0.45], [1, 1], [0, 1]] as const;
    const wave = Array.from({ length: 16 }, (_, i) => [i / 15, 0.5 + Math.sin(i) / 3] as const);
    const line = any<readonly (readonly [number, number])[]>([circle, house, wave]);
    const send = (type: string, [x, y]: readonly [number, number]) =>
      pen.dispatchEvent(new win.PointerEvent(type, { bubbles: true, cancelable: true, composed: true, clientX: b.left + b.width * (ox + x * size), clientY: b.top + b.height * (oy + y * size), isPrimary: true, pointerType: 'touch', button: 0, pointerId: 9, pressure: 0.5 }));
    send('pointerdown', line[0]!);
    for (const p of line) send('pointermove', p);
    send('pointerup', line.at(-1)!);
  }

  /** One look and at most one tap. False: it is somebody else's turn. */
  step(): boolean {
    const doc = this.phone.doc;
    const layers = doc.querySelectorAll('.layer');
    const mine = this.o.mine;
    const cover = doc.querySelector('.role-card--cover');
    if (mine) {
      if (cover) {
        const human = mine();
        if (human !== null && clean(doc.querySelector('.cover__name')?.textContent) === human) {
          this.turn = false;
          return false;
        }
        this.turn = true;
      } else if (mine() !== null && !this.turn) return false;
    }
    const root: ParentNode | null = layers[layers.length - 1] ?? doc.querySelector('main.screen');
    if (!root) return true;

    const pass = root.querySelector<HTMLButtonElement>('.pass:not(:disabled)');
    const wrote = this.write(root);
    const pen = root.querySelector('.paper--live > svg .paper__area, .paper--live > .paper__area');
    const drawn = pen && root.querySelectorAll('.paper--live path, .paper--live polyline').length > 2;
    if (pen && (!drawn || Math.random() < 0.3)) {
      this.draw(pen);
      return true;
    }
    if (wrote) return true;
    const pad = cover && root.querySelector('.reveal-pad');
    if (pad) return this.tap(pad), true;

    const said = (b: Element) => clean(b.getAttribute('aria-label') ?? b.textContent);
    const all = [...root.querySelectorAll<HTMLElement>('button, [role="radio"], input[type="checkbox"]')].filter(
      (b) => !(b as HTMLButtonElement).disabled && b.getAttribute('aria-disabled') !== 'true' && b.offsetParent && !b.closest('.icon-btn, .topbar, .band, .conn, .link, .people__btn, .say') && !this.o.avoid.has(said(b)) && !this.o.avoid.has(clean(b.textContent)),
    );
    const close = layers.length ? root.querySelector('.sheet__head .icon-btn, .icon-btn') : null;
    const now = clean((root as HTMLElement).innerText).slice(0, 400);
    this.same = now === this.same.text ? { text: now, times: this.same.times + 1 } : { text: now, times: 0 };
    if (close && (!all.length || this.same.times > 2 || Math.random() < 0.15)) return this.tap(close), true;
    if (pass && (all.length < 3 || this.same.times > 1 || Math.random() < 0.5)) {
      this.tap(pass);
      if (mine) this.turn = false;
      return true;
    }
    const chosen = (b: Element) => b.getAttribute('aria-checked') === 'true' || b.getAttribute('aria-pressed') === 'true' || (b as HTMLInputElement).checked === true;
    const main = all.filter((b) => b.classList.contains('btn--primary'));
    const free = all.filter((b) => !chosen(b) && !main.includes(b));
    const el = main.length && (!free.length || this.same.times > 0 || Math.random() < 0.45) && this.same.times < 7 ? any(main) : free.length ? any(free) : main[0];
    if (el) this.tap(el);
    return true;
  }
}
