// The drawings of the bomb game: the symbols, the faces, the bomb itself. The phone and the manual's
// pages paint the same outlines, so a symbol on the bomb is the one in the book. A drawing is blots in a
// box 100 by 100, painted in order, in ink or in paper over it. Pure; tested in bomb-pages.test.ts.
// Nothing here is a real thing: a round toy bomb with a face.
import { FACES, SYMBOLS } from './bomb-manual';

/** A closed line as x, y, x, y… with y down, painted in ink or in the colour of the paper. */
export type Blot = { ink: boolean; loop: readonly number[] };
export type Drawing = readonly Blot[];
/** The box a drawing is made in. */
export const SHAPE = 100;

const CORNERS = 28;

function oval(cx: number, cy: number, rx: number, ry = rx, ink = true): Blot {
  const loop: number[] = [];
  for (let corner = 0; corner < CORNERS; corner += 1) {
    const angle = (corner / CORNERS) * 2 * Math.PI;
    loop.push(cx + rx * Math.cos(angle), cy + ry * Math.sin(angle));
  }
  return { ink, loop };
}

const poly = (loop: readonly number[], ink = true): Blot => ({ ink, loop });

const box = (x: number, y: number, width: number, height: number, ink = true): Blot =>
  poly([x, y, x + width, y, x + width, y + height, x, y + height], ink);

/** A line with round ends through the points. */
function line(points: readonly number[], width: number, ink = true): Blot[] {
  const blots: Blot[] = [];
  const half = width / 2;
  for (let at = 0; at + 3 < points.length; at += 2) {
    const [ax = 0, ay = 0, bx = 0, by = 0] = points.slice(at, at + 4);
    const length = Math.hypot(bx - ax, by - ay) || 1;
    const nx = (-(by - ay) / length) * half;
    const ny = ((bx - ax) / length) * half;
    blots.push(poly([ax + nx, ay + ny, bx + nx, by + ny, bx - nx, by - ny, ax - nx, ay - ny], ink));
  }
  for (let at = 0; at + 1 < points.length; at += 2) {
    blots.push(oval(points[at] ?? 0, points[at + 1] ?? 0, half, half, ink));
  }
  return blots;
}

/** A part of a circle as a line, from one angle to another in degrees, clockwise from the right. */
function arc(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  from: number,
  to: number,
  width: number,
  ink = true,
): Blot[] {
  const points: number[] = [];
  const steps = 10;
  for (let step = 0; step <= steps; step += 1) {
    const angle = ((from + ((to - from) * step) / steps) / 180) * Math.PI;
    points.push(cx + rx * Math.cos(angle), cy + ry * Math.sin(angle));
  }
  return line(points, width, ink);
}

/** The upper half of an oval, flat below. */
function dome(cx: number, cy: number, rx: number, ry: number, ink = true): Blot {
  const loop: number[] = [];
  for (let corner = 0; corner <= CORNERS / 2; corner += 1) {
    const angle = Math.PI + (corner / (CORNERS / 2)) * Math.PI;
    loop.push(cx + rx * Math.cos(angle), cy + ry * Math.sin(angle));
  }
  return { ink, loop };
}

function star(cx: number, cy: number, outer: number, inner: number, points: number, ink = true) {
  const loop: number[] = [];
  for (let corner = 0; corner < points * 2; corner += 1) {
    const angle = (corner / (points * 2)) * 2 * Math.PI - Math.PI / 2;
    const radius = corner % 2 === 0 ? outer : inner;
    loop.push(cx + radius * Math.cos(angle), cy + radius * Math.sin(angle));
  }
  return poly(loop, ink);
}

/** An eye: white with a pupil. */
const eye = (cx: number, cy: number, size = 4.5): Blot[] => [
  oval(cx, cy, size, size, false),
  oval(cx + size * 0.2, cy, size * 0.45),
];

const topHat = (cx: number, foot: number): Blot[] => [
  box(cx - 10, foot - 19, 20, 17),
  box(cx - 16, foot - 4, 32, 4),
];

const fish = (cy: number): Blot[] => [
  oval(46, cy, 28, 16),
  poly([68, cy, 92, cy - 17, 86, cy, 92, cy + 17]),
  ...eye(30, cy - 4),
  ...arc(22, cy + 4, 8, 5, 20, 90, 2, false),
];

type Named = { name: string; drawing: Drawing };

/** The symbols, each with what someone might call it: said aloud, that is the game. */
const symbolList: Named[] = [
  {
    name: 'puž sa šeširom',
    drawing: [
      ...line([16, 84, 86, 84], 11),
      ...line([22, 82, 19, 56], 10),
      ...line([16, 56, 10, 42], 3),
      ...line([22, 56, 27, 42], 3),
      oval(10, 41, 3.5),
      oval(27, 41, 3.5),
      oval(58, 62, 24, 22),
      oval(58, 62, 16, 14, false),
      oval(58, 62, 10, 9),
      oval(58, 62, 4, 3.5, false),
      ...topHat(58, 41),
    ],
  },
  {
    name: 'riba sa nogama',
    drawing: [
      ...fish(42),
      ...line([38, 56, 38, 84, 28, 84], 5),
      ...line([56, 56, 56, 84, 46, 84], 5),
    ],
  },
  { name: 'riba sa šeširom', drawing: [...fish(62), ...topHat(44, 47)] },
  {
    name: 'pečurka sa očima',
    drawing: [
      box(39, 48, 22, 34),
      oval(50, 82, 11, 7),
      dome(50, 52, 38, 36),
      oval(30, 36, 6, 5, false),
      oval(54, 28, 7, 6, false),
      oval(72, 42, 5, 4, false),
      ...eye(45, 64, 4),
      ...eye(56, 64, 4),
    ],
  },
  {
    name: 'mesec sa okom',
    drawing: [oval(46, 50, 36), oval(64, 40, 30, 30, false), ...eye(27, 52, 6)],
  },
  {
    name: 'duh sa mašnom',
    drawing: [
      dome(50, 42, 28, 30),
      poly([22, 42, 78, 42, 78, 90, 67, 80, 56, 90, 44, 80, 33, 90, 22, 80]),
      oval(40, 38, 5, 7, false),
      oval(60, 38, 5, 7, false),
      poly([50, 62, 36, 54, 36, 70], false),
      poly([50, 62, 64, 54, 64, 70], false),
    ],
  },
  {
    name: 'kišobran sa nogama',
    drawing: [
      dome(50, 46, 40, 34),
      oval(30, 46, 10, 6, false),
      oval(50, 46, 10, 6, false),
      oval(70, 46, 10, 6, false),
      ...line([50, 14, 50, 70], 4),
      ...line([50, 70, 38, 88, 28, 88], 4),
      ...line([50, 70, 62, 88, 72, 88], 4),
    ],
  },
  {
    name: 'jaje sa krunom',
    drawing: [
      oval(50, 62, 23, 29),
      poly([30, 34, 30, 12, 40, 24, 50, 8, 60, 24, 70, 12, 70, 34]),
      ...eye(42, 58, 4),
      ...eye(58, 58, 4),
      ...arc(50, 68, 9, 7, 20, 160, 2.5, false),
    ],
  },
  {
    name: 'čarapa sa zvezdom',
    drawing: [
      poly([34, 10, 60, 10, 60, 56, 82, 66, 88, 78, 80, 90, 50, 90, 34, 76]),
      box(34, 18, 26, 4, false),
      star(47, 42, 11, 4.5, 5, false),
    ],
  },
  {
    name: 'kaktus koji diže ruke',
    drawing: [
      ...line([50, 86, 50, 24], 24),
      ...line([42, 64, 20, 64, 20, 40], 11),
      ...line([58, 72, 80, 72, 80, 48], 11),
      ...eye(45, 34, 4),
      ...eye(56, 34, 4),
      ...arc(50, 46, 6, 4, 20, 160, 2.5, false),
    ],
  },
  {
    name: 'oblak sa kravatom',
    drawing: [
      oval(30, 38, 18, 14),
      oval(52, 28, 20, 18),
      oval(72, 38, 16, 13),
      box(30, 36, 44, 16),
      ...eye(44, 34, 4),
      ...eye(60, 34, 4),
      poly([45, 52, 57, 52, 54, 60, 48, 60]),
      poly([48, 60, 54, 60, 59, 84, 51, 94, 43, 84]),
    ],
  },
  {
    name: 'ključ sa krilima',
    drawing: [
      oval(50, 22, 15),
      oval(50, 22, 6.5, 6.5, false),
      box(46, 34, 8, 58),
      box(54, 74, 11, 5),
      box(54, 84, 8, 5),
      poly([44, 44, 6, 26, 14, 42, 8, 46, 18, 52, 14, 58, 44, 60]),
      poly([56, 44, 94, 26, 86, 42, 92, 46, 82, 52, 86, 58, 56, 60]),
    ],
  },
];

const head: Blot[] = [oval(50, 50, 46), oval(50, 50, 40, 40, false)];
const dots: Blot[] = [oval(35, 40, 5, 6), oval(65, 40, 5, 6)];

/** The faces the bomb makes. */
const faceList: Named[] = [
  { name: 'smeje se', drawing: [...head, ...dots, ...arc(50, 54, 20, 18, 15, 165, 5)] },
  {
    name: 'ljuto',
    drawing: [
      ...head,
      ...dots,
      ...line([24, 26, 44, 34], 5),
      ...line([76, 26, 56, 34], 5),
      ...arc(50, 76, 18, 14, 200, 340, 5),
    ],
  },
  {
    name: 'spava',
    drawing: [
      ...head,
      ...line([26, 42, 44, 42], 5),
      ...line([56, 42, 74, 42], 5),
      oval(50, 66, 7, 8),
      oval(50, 66, 3, 4, false),
    ],
  },
  {
    name: 'čudi se',
    drawing: [
      ...head,
      oval(34, 38, 10),
      oval(34, 38, 5.5, 5.5, false),
      oval(66, 38, 10),
      oval(66, 38, 5.5, 5.5, false),
      oval(50, 68, 10, 12),
    ],
  },
  {
    name: 'plazi jezik',
    drawing: [
      ...head,
      oval(35, 40, 5, 6),
      ...line([56, 40, 74, 40], 5),
      ...line([30, 58, 70, 58], 5),
      box(44, 58, 16, 12),
      oval(52, 70, 8, 8),
    ],
  },
  {
    name: 'ima brkove',
    drawing: [
      ...head,
      ...dots,
      ...arc(36, 62, 14, 9, 180, 360, 7),
      ...arc(64, 62, 14, 9, 180, 360, 7),
      oval(50, 52, 5, 4),
    ],
  },
];

export const symbolDrawing = (symbol: number): Drawing => symbolList[symbol]?.drawing ?? [];
/** For a screen reader, which sees no drawing. */
export const symbolName = (symbol: number): string => symbolList[symbol]?.name ?? '';
export const faceDrawing = (face: number): Drawing => faceList[face]?.drawing ?? [];
export const faceName = (face: number): string => faceList[face]?.name ?? '';
/** As many as the manual has numbers for. */
export const drawn = { symbols: symbolList.length === SYMBOLS, faces: faceList.length === FACES };

const mouths = {
  calm: arc(50, 66, 14, 10, 20, 160, 3.5, false),
  tense: line([38, 74, 62, 74], 3.5, false),
  scared: [oval(50, 74, 8, 9, false)],
  gone: [],
};

/** The toy itself: round and black, a cap and a fuse, and a face that says how it feels. */
export function bombDrawing(mood: keyof typeof mouths): Drawing {
  const wide = mood === 'scared' ? 8 : 6.5;
  return [
    ...line([50, 18, 56, 8, 68, 5, 78, 10], 4),
    box(40, 16, 20, 12),
    oval(50, 62, 36),
    ...line([26, 46, 32, 38], 4, false),
    ...(mood === 'calm'
      ? [...arc(36, 58, 6, 5, 200, 340, 3, false), ...arc(64, 58, 6, 5, 200, 340, 3, false)]
      : [...eye(36, 56, wide), ...eye(64, 56, wide)]),
    ...mouths[mood],
  ];
}

/** Where the fuse burns: on the phone it has a colour of its own. */
export const sparkDrawing: Drawing = [star(82, 10, 10, 4, 8)];

/** The bang, as in a comic. */
export const burstDrawing: Drawing = [star(50, 50, 50, 33, 14)];
export const burstCore: Drawing = [star(50, 50, 36, 26, 14)];

/** A lamp that is lit has rays; one that is not is a black ball. */
export function lampDrawing(lit: boolean): Drawing {
  if (!lit) return [oval(50, 50, 26)];
  const rays = Array.from({ length: 8 }, (_, ray) => {
    const angle = (ray / 8) * 2 * Math.PI;
    const [x, y] = [Math.cos(angle), Math.sin(angle)];
    return line([50 + x * 34, 50 + y * 34, 50 + x * 46, 50 + y * 46], 5);
  }).flat();
  return [oval(50, 50, 26), oval(50, 50, 20, 20, false), ...rays];
}

/** A switch that is up, or down. */
export function arrowDrawing(up: boolean): Drawing {
  const loop = [50, 8, 88, 52, 64, 52, 64, 92, 36, 92, 36, 52, 12, 52];
  return [poly(up ? loop : loop.map((value, at) => (at % 2 === 1 ? SHAPE - value : value)))];
}

/** As many dots as knocks. */
export function knockDrawing(knocks: number): Drawing {
  return Array.from({ length: knocks }, (_, knock) =>
    oval(50 + (knock - (knocks - 1) / 2) * 30, 50, 11),
  );
}

/** A drawing as the path of an SVG, one for each blot. */
export const blotPath = ({ loop }: Blot): string =>
  `${loop.map((value, at) => `${at % 2 === 0 ? (at === 0 ? 'M' : 'L') : ' '}${Math.round(value * 10) / 10}`).join('')}Z`;
