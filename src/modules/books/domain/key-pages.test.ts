import { drawable, type Paper } from '@/utils/letters';

import { type Cell, CARDS, KEY_GRID, keyOf, KEYS, LAST_KEY } from './key';
import {
  drawKeyPage,
  drawRules,
  KEY_BAR,
  KEY_PAGE,
  keyBook,
  keyCellBox,
  keyRules,
  RULES_LEGEND,
} from './key-pages';
import type { Box } from './words';

const at = ({ width, grey }: Paper, x: number, y: number) => grey[y * width + x] ?? -1;

/** How much of a box is black, from 0 to 1. */
function ink(paper: Paper, { left, top, width, height }: Box): number {
  let black = 0;
  for (let y = top; y < top + height; y += 1) {
    for (let x = left; x < left + width; x += 1) if (at(paper, x, y) < 128) black += 1;
  }
  return black / (width * height);
}

const middleOf = ({ left, top, width, height }: Box) => ({
  x: left + (width >> 1),
  y: top + (height >> 1),
});
/** Halfway between the middle and the left edge, at the height of the middle. */
const sideOf = ({ left, top, width, height }: Box) => ({
  x: left + (width >> 2),
  y: top + (height >> 1),
});
/** In the frame's top line, and where an arm of the cross starts. */
const cornerOf = ({ left, top }: Box) => ({ x: left + 8, y: top + 2 });
/** A third of the way in, on the line from corner to corner. */
const slopeOf = ({ left, top, width, height }: Box) => ({
  x: left + Math.round(width / 3),
  y: top + Math.round(height / 3),
});

/** What a captain sees in a photo's place: black or white at four telling spots, and how full it is. */
const lookOf = (paper: Paper, box: Box) => ({
  middle: at(paper, middleOf(box).x, middleOf(box).y),
  side: at(paper, sideOf(box).x, sideOf(box).y),
  corner: at(paper, cornerOf(box).x, cornerOf(box).y),
  slope: at(paper, slopeOf(box).x, slopeOf(box).y),
});

const looks: Record<Cell, ReturnType<typeof lookOf>> = {
  // Solid.
  black: { middle: 0, side: 0, corner: 0, slope: 0 },
  // A frame around white.
  white: { middle: 255, side: 255, corner: 0, slope: 255 },
  // A dot, and no frame.
  neutral: { middle: 0, side: 255, corner: 255, slope: 255 },
  // A cross: its arms, and white between them.
  x: { middle: 0, side: 255, corner: 0, slope: 0 },
};
/** How full a place is: no two kinds are near each other. */
const fullness: Record<Cell, [number, number]> = {
  black: [1, 1],
  white: [0.2, 0.35],
  neutral: [0.01, 0.06],
  x: [0.36, 0.6],
};

/** The outermost pixels of the page: nothing may touch them, or it was cut off. */
function edgeIsWhite(paper: Paper): boolean {
  for (let x = 0; x < paper.width; x += 1) {
    if (at(paper, x, 0) !== 255 || at(paper, x, paper.height - 1) !== 255) return false;
  }
  for (let y = 0; y < paper.height; y += 1) {
    if (at(paper, 0, y) !== 255 || at(paper, paper.width - 1, y) !== 255) return false;
  }
  return true;
}

const numbers = Array.from({ length: LAST_KEY }, (_, index) => index + 1);
const boxes = Array.from({ length: CARDS }, (_, index) => keyCellBox(index));

describe('the book', () => {
  it('has a cover, the rules, and then every key once, by its number', () => {
    const chapters = keyBook();
    const pages = chapters.flatMap((chapter) => chapter.pages);
    expect(pages.slice(0, 2)).toEqual([{ kind: 'cover' }, { kind: 'rules' }]);
    expect(pages.slice(2)).toEqual(numbers.map((number) => ({ kind: 'key', number })));
    expect(chapters.map(({ title }) => title)).toEqual([
      'Pravila',
      'Ključevi 1–25',
      'Ključevi 26–50',
      'Ključevi 51–75',
      'Ključevi 76–100',
      'Ključevi 101–125',
      'Ključevi 126–150',
      'Udvoje 151–175',
      'Udvoje 176–200',
    ]);
    expect(KEYS).toEqual({ teams: 150, duo: 50 });
  });

  it('says its rules in signs that have a drawing, above the line of shapes', () => {
    const texts = [keyRules.title, ...keyRules.teams, keyRules.duoTitle, ...keyRules.duo];
    for (const text of texts) expect(drawable(text)).toBe(text.toLocaleUpperCase('sr-Latn'));
    const paper: Paper = { ...KEY_PAGE, grey: new Uint8Array(KEY_PAGE.width * KEY_PAGE.height) };
    // The legend's shapes are 19 high.
    expect(drawRules(paper)).toBeLessThanOrEqual(RULES_LEGEND - 19);
  });

  it.each(['cover', 'rules'] as const)(
    'draws the %s on a whole page, in black and white',
    (kind) => {
      const paper = drawKeyPage({ kind });
      expect(paper).toMatchObject(KEY_PAGE);
      expect(edgeIsWhite(paper)).toBe(true);
      // Only the edges of letters are grey, also on a page full of small ones.
      const grey = paper.grey.filter((tone) => tone !== 0 && tone !== 255).length;
      expect(grey / paper.grey.length).toBeLessThan(0.08);
      expect(ink(paper, { left: 0, top: 0, ...KEY_PAGE })).toBeGreaterThan(0.05);
    },
  );
});

describe('a key’s page', () => {
  it('lays the photos out 4 by 5 under the bar, all on the page and apart', () => {
    expect(boxes).toHaveLength(KEY_GRID.columns * KEY_GRID.rows);
    for (const box of boxes) {
      expect(box.left).toBeGreaterThanOrEqual(KEY_BAR.left);
      expect(box.left + box.width).toBeLessThanOrEqual(KEY_BAR.left + KEY_BAR.width);
      expect(box.top).toBeGreaterThan(KEY_BAR.top + KEY_BAR.height);
      expect(box.top + box.height).toBeLessThan(KEY_PAGE.height);
    }
    // Four columns and five rows, with white between them.
    expect(new Set(boxes.map(({ left }) => left)).size).toBe(KEY_GRID.columns);
    expect(new Set(boxes.map(({ top }) => top)).size).toBe(KEY_GRID.rows);
    const [first, beside, below] = [boxes[0], boxes[1], boxes[KEY_GRID.columns]];
    expect((beside?.left ?? 0) - ((first?.left ?? 0) + (first?.width ?? 0))).toBeGreaterThanOrEqual(
      6,
    );
    expect((below?.top ?? 0) - ((first?.top ?? 0) + (first?.height ?? 0))).toBeGreaterThanOrEqual(
      6,
    );
    expect(boxes[5]).toMatchObject({ left: beside?.left, top: below?.top });
    // The first photo is the one under the left end of the bar.
    expect(boxes[0]).toMatchObject({ left: KEY_BAR.left, top: 46 });
    // Large enough to find in a glance: a fifth of the page's width and more.
    expect(boxes[0]?.width).toBeGreaterThan(KEY_PAGE.width / 5);
  });

  it.each(numbers)(
    '%i shows each kind of photo in its own shape, where the phone has it',
    (number) => {
      const paper = drawKeyPage({ kind: 'key', number });
      expect(paper).toMatchObject(KEY_PAGE);
      expect(edgeIsWhite(paper)).toBe(true);
      keyOf(number).cells.forEach((cell, index) => {
        const box = boxes[index] as Box;
        expect({ index, ...lookOf(paper, box) }).toEqual({ index, ...looks[cell] });
        const [least, most] = fullness[cell];
        const full = ink(paper, box);
        expect(full).toBeGreaterThanOrEqual(least);
        expect(full).toBeLessThanOrEqual(most);
      });
      // The thick bar is solid, and the gaps between the photos are empty.
      expect(ink(paper, KEY_BAR)).toBe(1);
      expect(ink(paper, { left: 0, top: 38, width: KEY_PAGE.width, height: 6 })).toBe(0);
      expect(ink(paper, { left: 121, top: 46, width: 6, height: 452 })).toBe(0);
    },
  );

  it('reads the same upside down, cell by cell: captains sit opposite', () => {
    const paper = drawKeyPage({ kind: 'key', number: 7 });
    for (const box of boxes) {
      for (let y = 0; y < box.height; y += 1) {
        for (let x = 0; x < box.width; x += 1) {
          const turned = at(paper, box.left + box.width - 1 - x, box.top + box.height - 1 - y);
          expect(Math.abs(at(paper, box.left + x, box.top + y) - turned)).toBeLessThanOrEqual(85);
        }
      }
    }
  }, 20_000);

  it('has its number large, who starts, and how to read it, without one on the other', () => {
    const foot = (number: number) => {
      const paper = drawKeyPage({ kind: 'key', number });
      const band = (left: number, width: number, top: number, height: number) =>
        ink(paper, { left, top, width, height });
      return { paper, band };
    };
    for (const number of numbers) {
      const { band } = foot(number);
      // The number stands at the left, more than a tenth of the page high.
      expect(band(12, 40, 512, 74)).toBeGreaterThan(0.2);
      // White between the number and the words beside it.
      const gap = number <= KEYS.teams ? { left: 202, width: 14 } : { left: 224, width: 30 };
      expect(band(gap.left, gap.width, 512, 74)).toBe(0);
      // Who starts, the counts, the line on how to read it, and the legend.
      expect(band(330, 138, 521, 25)).toBeGreaterThan(0.15);
      expect(band(300, 168, 560, 16)).toBeGreaterThan(0.15);
      expect(band(60, 360, 593, 14)).toBeGreaterThan(0.2);
      expect(band(60, 360, 616, 14)).toBeGreaterThan(0.1);
    }
    // Pages of one kind differ only in the photos and the number.
    const [odd, even, duo] = [foot(7).paper, foot(8).paper, foot(163).paper];
    const words: Box = { left: 230, top: 512, width: 238, height: 40 };
    const same = (a: Paper, b: Paper) => {
      for (let y = words.top; y < words.top + words.height; y += 1) {
        for (let x = words.left; x < words.left + words.width; x += 1) {
          if (at(a, x, y) !== at(b, x, y)) return false;
        }
      }
      return true;
    };
    expect(same(odd, foot(9).paper)).toBe(true);
    // Crni start on odd pages, Beli on even ones, and the pages for a table together say so.
    expect(same(odd, even)).toBe(false);
    expect(same(odd, duo)).toBe(false);
  });

  it('draws the same page twice, and is not changed by the pages before it', () => {
    const first = drawKeyPage({ kind: 'key', number: 42 });
    drawKeyPage({ kind: 'key', number: 43 }).grey.fill(0);
    expect(drawKeyPage({ kind: 'key', number: 42 }).grey).toEqual(first.grey);
  });
});
