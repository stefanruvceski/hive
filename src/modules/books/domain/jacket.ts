// The cover of a book for the reader's lock screen: on the back of a phone it says what its owner reads, as
// a paper book does. Black and white only, like the reader's own wallpapers, so what is drawn here is what
// stands there. Pure; tested in jacket.test.ts.
import { inkLetters, type Paper } from '@/utils/letters';

import { dice, type Grey, stretched } from './ghost';
import { dither, SCREEN } from './wallpaper';
import { type Box, writeWords } from './words';

/** The part of the screen a cover takes; most covers are two by three, so little of it is cut. */
export const ART = { width: SCREEN.width, height: 696 } as const;
const BAND: Box = { left: 20, top: ART.height, width: SCREEN.width - 40, height: 104 };

export type About = { title: string; author: string };

const blank = (): Paper => ({
  ...SCREEN,
  grey: new Uint8Array(SCREEN.width * SCREEN.height).fill(255),
});

/** The soft edges of letters would become dots on the reader. */
function hard(paper: Paper): Paper {
  return { ...paper, grey: paper.grey.map((value) => (value < 128 ? 0 : 255)) };
}

/** The book's own cover, with its name on a black band under it. */
export function coverJacket({ title, author }: About, art: Grey): Paper {
  const paper = blank();
  const white = dither(stretched(art.grey), ART.width, ART.height);
  white.forEach((isWhite, i) => (paper.grey[i] = isWhite ? 255 : 0));
  paper.grey.fill(0, ART.width * ART.height);
  const inside = BAND.top + 12;
  if (author) {
    writeWords(paper, title, { ...BAND, top: inside, height: 48 }, 30, 255);
    writeWords(paper, author, { ...BAND, top: inside + 56, height: 24 }, 16, 255);
  } else writeWords(paper, title, { ...BAND, top: inside, height: 80 }, 40, 255);
  return hard(paper);
}

/** How far down the drawing of a made cover goes. */
const DRAWN = 440;

/** A cover made of the title: every title has drawings of its own, and `turn` says which of them. */
export function madeJacket({ title, author }: About, turn = 0): Paper {
  const paper = blank();
  const seed = [...`${title}|${author}|${turn}`].reduce(
    (sum, letter) => (Math.imul(sum, 31) + (letter.codePointAt(0) ?? 0)) | 0,
    7,
  );
  const roll = dice(seed);
  const isBlack = (patterns[Math.floor(roll() * patterns.length)] ?? rings)(roll);
  for (let y = 0; y < DRAWN; y += 1) {
    for (let x = 0; x < SCREEN.width; x += 1) {
      if (isBlack(x, y)) paper.grey[y * SCREEN.width + x] = 0;
    }
  }
  paper.grey.fill(0, DRAWN * SCREEN.width, (DRAWN + 10) * SCREEN.width);
  const left = 24;
  const width = SCREEN.width - 2 * left;
  writeWords(paper, title, { left, top: DRAWN + 36, width, height: author ? 214 : 290 }, 92);
  if (author) {
    inkLetters(paper, [[0, 0, 72, 0, 72, 6, 0, 6]], { x: (SCREEN.width - 72) / 2, y: 714 });
    writeWords(paper, author, { left, top: 728, width, height: 48 }, 24);
  }
  return hard(paper);
}

type Pattern = (roll: () => number) => (x: number, y: number) => boolean;
const between = (roll: () => number, low: number, high: number) => low + roll() * (high - low);

/** Rings around a point, each wider than the one before. */
const rings: Pattern = (roll) => {
  const x0 = between(roll, 0.2, 0.8) * SCREEN.width;
  const y0 = between(roll, 0.3, 1) * DRAWN;
  const step = between(roll, 2.2, 3.4);
  return (x, y) => Math.floor(Math.sqrt(Math.hypot(x - x0, y - y0)) * (step / 2.2)) % 2 === 0;
};

/** Hills one behind the other, hatched closer the nearer they are, under a sun. */
const hills: Pattern = (roll) => {
  const sun = { x: between(roll, 0.2, 0.8) * SCREEN.width, y: between(roll, 70, 130), r: 48 };
  const ridges = Array.from({ length: 5 }, (_, i) => ({
    at: 150 + i * 62,
    high: between(roll, 18, 44),
    wide: between(roll, 50, 130),
    from: roll() * 7,
    gap: 15 - i * 3,
  }));
  // Nearest first, each worked out once for every column.
  const near = ridges.reverse().map(({ at, high, wide, from, gap }) => ({
    gap,
    tops: Float32Array.from(
      { length: SCREEN.width },
      (_, x) => at + high * Math.sin(x / wide + from) + (high / 3) * Math.sin(x / (wide / 2.7)),
    ),
  }));
  return (x, y) => {
    for (const { tops, gap } of near) {
      const down = y - (tops[x] ?? 0);
      if (down >= 0) return down < 5 || Math.floor(down) % gap < 3;
    }
    return Math.hypot(x - sun.x, y - sun.y) < sun.r;
  };
};

/** Dots on a grid that grow toward one side. */
const dots: Pattern = (roll) => {
  const cell = Math.round(between(roll, 30, 42));
  const way = roll() * 2 * Math.PI;
  const wide = Math.abs(Math.cos(way)) * SCREEN.width + Math.abs(Math.sin(way)) * DRAWN;
  return (x, y) => {
    const column = Math.floor(x / cell);
    const row = Math.floor(y / cell);
    const [cx, cy] = [(column + 0.5) * cell, (row + 0.5) * cell];
    const along =
      ((cx - SCREEN.width / 2) * Math.cos(way) + (cy - DRAWN / 2) * Math.sin(way)) / wide + 0.5;
    return Math.hypot(x - cx, y - cy) < cell * (0.08 + 0.56 * along);
  };
};

/** Quarter circles on tiles, each turned by lot. */
const tiles: Pattern = (roll) => {
  const size = [80, 96, 120][Math.floor(roll() * 3)] ?? 96;
  const turns = Array.from({ length: 48 }, () => Math.floor(roll() * 4));
  return (x, y) => {
    const column = Math.floor(x / size);
    const row = Math.floor(y / size);
    const turn = turns[(row * 7 + column) % turns.length] ?? 0;
    const inX = turn % 2 === 0 ? x % size : size - 1 - (x % size);
    const inY = turn < 2 ? y % size : size - 1 - (y % size);
    const far = Math.hypot(inX, inY) / size;
    return far < 0.34 || (far > 0.62 && far < 0.98);
  };
};

const patterns: readonly Pattern[] = [rings, hills, dots, tiles];
