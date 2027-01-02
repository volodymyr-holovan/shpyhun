/**
 * The pictures of the patch notes (docs/concepts/25-clearer-play.md §8): signs of the alphabet cut from paper. The
 * two dots of «Ї» jump over to the «Ü», and one of them goes on through the other pictures: the head of whoever's
 * turn it is, a full stop, the point under «?» and «!». It is the one coral thing in each.
 * The letters are those of Alegreya Sans Black, five units of the font to one of the drawing. What moves is in
 * news.css; without its class .is-here a picture stands as its first moment or, with reduced motion, as its last.
 */

import type { ComponentChildren } from 'preact';

const CAP_I = 'M50.4 -42 52 0H11.8L13.8 -38L11.8 -129.4H52.6Z';
const CAP_U = 'M120 -63.8 119.8 -43.2Q119.6 -21.2 105 -9.4Q90.4 2.4 63.2 2.4Q37 2.4 23.1 -9.4Q9.2 -21.2 9.8 -43.2L10.4 -63.8L9.2 -129.4H49.4L47.6 -48.6Q47.4 -38.4 51.5 -33.8Q55.6 -29.2 64.8 -29.2Q74.2 -29.2 78.4 -33.8Q82.6 -38.4 82.4 -48.6L80.6 -129.4H121.4Z';
const BODY = 'M11 -38 9.6 -92.2 48.4 -94.8 46.6 -42 48.2 0H9.2Z';
const HEAD = 'M48.2 -126.6Q48.2 -117 42.8 -111.4Q37.4 -105.8 28 -105.8Q18.8 -105.8 14 -110.7Q9.2 -115.6 9.2 -124.8Q9.2 -134.4 14.7 -140Q20.2 -145.6 29.6 -145.6Q38.4 -145.6 43.3 -140.6Q48.2 -135.6 48.2 -126.6Z';
const DOT_1 = 'M30 -162Q30 -153.6 25.3 -148.7Q20.6 -143.8 12.4 -143.8Q4.4 -143.8 0.2 -148.1Q-4 -152.4 -4 -160.4Q-4 -168.8 0.8 -173.6Q5.6 -178.4 13.8 -178.4Q21.4 -178.4 25.7 -174.1Q30 -169.8 30 -162Z';
const DOT_2 = 'M68.6 -162Q68.6 -153.6 63.9 -148.7Q59.2 -143.8 51 -143.8Q43 -143.8 38.8 -148.1Q34.6 -152.4 34.6 -160.4Q34.6 -168.8 39.4 -173.6Q44.2 -178.4 52.4 -178.4Q60 -178.4 64.3 -174.1Q68.6 -169.8 68.6 -162Z';
const ASK = 'M76.8 -102Q76.8 -93.4 71.7 -85.9Q66.6 -78.4 57 -73.4L45.4 -67.4L44.8 -66.2L46.2 -52L19 -48L16.4 -50.4L13.8 -75.6L15 -77.8L31.8 -84.4Q41.4 -88.4 41.4 -96Q41.4 -101.6 34.4 -104.4Q27.4 -107.2 9 -108.4L6.2 -112L13.2 -133.6L16.6 -135.4Q45.6 -134.2 61.2 -125.6Q76.8 -117 76.8 -102Z';
const CALL = 'M49.6 -129.8 39.2 -51.8 17.4 -48.6 13.6 -52.2 10.2 -127.8 13.6 -132.2 45 -134.4Z';
const POINT = 'M52.8 -19Q52.8 -9.4 47.4 -3.8Q42 1.8 32.6 1.8Q23.4 1.8 18.6 -3.1Q13.8 -8 13.8 -17.2Q13.8 -26.8 19.3 -32.4Q24.8 -38 34.2 -38Q43 -38 47.9 -33Q52.8 -28 52.8 -19Z';
const OPEN = 'M62.2 -128V-110.8L43.4 -107.8V2.6L62.2 5.6V22.8L60.8 24.6L11.8 22.6L14 -52.6L11.8 -127.8L60.8 -129.8Z';
const SHUT = 'M-1.8 22.8V5.6L17 2.6V-107.8L-1.8 -110.8V-128L-0.4 -129.8L48.6 -127.8L46.4 -52.6L48.6 22.6L-0.4 24.6Z';

const Pic = ({ id, box = '0 0 360 250', children }: { id: string; box?: string; children: ComponentChildren }) => (
  <svg class={`sc sc--${id}`} viewBox={box} aria-hidden="true" focusable="false">
    {children}
  </svg>
);
const put = (x: number, y: number, s = 1): string => `translate(${x} ${y})${s === 1 ? '' : ` scale(${s})`}`;

/** «Ї», «Ü» and the dots they share. The dots are as far apart in both, so they only have to jump. */
const Letters = () => (
  <>
    <g transform={put(56, 206)}>
      <path class="sc-i" d={CAP_I} />
    </g>
    <g transform={put(170, 206)}>
      <path class="sc-u" d={CAP_U} />
    </g>
    <g transform={put(56, 206)}>
      {[DOT_1, DOT_2].map((d, i) => (
        <g key={i} class={`sc-over sc-over--${i + 1}`}>
          <path class="sc-hop sc-red" d={d} />
        </g>
      ))}
    </g>
  </>
);

const Dots = () => (
  <Pic id="dots">
    <Letters />
    {/* The same greeting in both languages, each under its own letter. */}
    <text class="sc-say sc-say--uk" x="88" y="243">
      Добрий вечір!
    </text>
    <text class="sc-say sc-say--de" x="236" y="243">
      Guten Abend!
    </text>
  </Pic>
);

/** A person: the letter «і». */
const One = ({ x, y, s, head = true }: { x: number; y: number; s: number; head?: boolean }) => (
  <g transform={put(x, y, s)}>
    <path d={BODY} />
    {head && <path d={HEAD} />}
  </g>
);

const PITCH = 92;
const Numbers = ({ cls }: { cls: string }) => (
  <g class="sc-strip">
    {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
      <g key={i} transform={put(180 + (i - 2) * PITCH, 84)}>
        {cls === 'under' && <path class="sc-tone" d="M-38 -26 37 -29 39 27 -37 29Z" />}
        <text class={`sc-no sc-no--${cls}`} y="15">
          {i + 1}
        </text>
      </g>
    ))}
  </g>
);
/** The strip goes by under the page that is open now, and the phone goes round the people under it. */
const Course = () => (
  <Pic id="course">
    <defs>
      <clipPath id="sc-page">
        <path d="M130 36 231 32 234 131 128 134Z" />
      </clipPath>
    </defs>
    <path d="M-40 41 400 36V127L-40 131Z" />
    <Numbers cls="under" />
    <path class="sc-paper" d="M130 36 231 32 234 131 128 134Z" />
    <g clip-path="url(#sc-page)">
      <Numbers cls="now" />
    </g>
    {[0, 1, 2, 3, 4].map((i) => (
      <One key={i} x={62 + i * 54} y={238} s={0.56} />
    ))}
    <g class="sc-round">
      <g class="sc-hop">
        <path class="sc-red" d={HEAD} transform={put(60.5, 244.4, 0.61)} />
      </g>
    </g>
  </Pic>
);

const Handset = () => (
  <>
    <path class="sc-edge" d="M-25 -43 24 -45 27 42 -24 45Z" />
    <path class="sc-dark" d="M-18 -33 17 -35 19 33 -17 34Z" />
    <g class="sc-lit">
      <path class="sc-paper" d="M-18 -33 17 -35 19 33 -17 34Z" />
      <path d="M-11 -20 9 -21 10 -14 -11 -13ZM-10 -4 4 -5 4 2 -10 3ZM-10 12 11 11 11 18 -9 19Z" />
    </g>
  </>
);
/** Two write, the third has to guess: the phone goes straight there and only then opens. */
const Phone = () => (
  <Pic id="phone">
    <One x={22} y={226} s={0.95} />
    <One x={136} y={226} s={0.95} />
    <One x={250} y={226} s={0.95} head={false} />
    <path class="sc-red" d={HEAD} transform={put(250, 226, 0.95)} />
    <g class="sc-goes">
      <g class="sc-hop">
        <g transform={put(96, 176)}>
          <Handset />
        </g>
      </g>
    </g>
    <path class="sc-guess" d={ASK} transform={put(289, 104, 0.5)} />
  </Pic>
);

/** So many rounds; the full stop may be put earlier, and the longest one has won. */
const Short = () => (
  <Pic id="short">
    {Array.from({ length: 13 }, (_, i) => (
      <g key={i} transform={put(10 + i * 26, 214)}>
        <path class={i > 6 ? 'sc-falls' : i === 3 ? 'sc-wins' : undefined} style={i > 6 ? { '--i': i - 7 } : undefined} d="M3.5 -24 2.5 -61 20.5 -62.5 19.5 -26 20.5 0H2Z" />
      </g>
    ))}
    <path d="M-40 218 400 215V222L-40 225Z" />
    <g class="sc-rolls">
      <g class="sc-hop">
        <path class="sc-red" d={POINT} transform={put(1.6, 148, 0.58)} />
      </g>
    </g>
  </Pic>
);

const CODE = ['A', '7', 'K', '3', 'M'];
/** The walls of a room, its code, and whoever comes in. */
const Room = () => (
  <Pic id="room">
    <g class="sc-wall sc-wall--l">
      <path d={OPEN} transform={put(18, 196, 1.28)} />
    </g>
    <g class="sc-wall sc-wall--r">
      <path d={SHUT} transform={put(280, 196, 1.28)} />
    </g>
    {CODE.map((c, i) => (
      <text key={c} class="sc-code" style={{ '--i': i }} x={124 + i * 32} y="88">
        {c}
      </text>
    ))}
    {[0, 1, 2].map((i) => (
      <g key={i} class={`sc-in sc-in--${i + 1}`}>
        <g class="sc-up">
          <One x={112 + i * 54} y={206} s={0.72} head={i !== 1} />
          {i === 1 && <path class="sc-red" d={HEAD} transform={put(166, 206, 0.72)} />}
        </g>
      </g>
    ))}
  </Pic>
);

/** Beside the line on the menu: three people, and one sees which side they are on. Drawn anew for each version. */
export const NewestCut = () => (
  <Pic id="newest" box="84 76 200 136">
    {[0, 1, 2].map((i) => (
      <One key={i} x={94 + i * 62} y={206} s={0.86} head={i !== 1} />
    ))}
    <path class="sc-red" d={HEAD} transform={put(156, 206, 0.86)} />
  </Pic>
);

/** A question or a call, the point is the same. */
const Say = () => (
  <Pic id="say">
    <g transform={put(76, 212, 1.3)}>
      <path class="sc-ask" d={ASK} />
    </g>
    <g transform={put(214, 212, 1.3)}>
      <path class="sc-call" d={CALL} />
    </g>
    <g class="sc-over">
      <g class="sc-hop">
        <path class="sc-red" d={POINT} transform={put(76, 212, 1.3)} />
      </g>
    </g>
  </Pic>
);

export const SCENES = { dots: Dots, course: Course, phone: Phone, short: Short, room: Room, say: Say };
export type SceneId = keyof typeof SCENES;
