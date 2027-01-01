// The book of Ključ: a cover, the rules, and a key on every page after. Every page is a picture, drawn
// here; a key is flat shapes, so it costs little. Pure; tested in key-pages.test.ts. The words on the pages
// are in Serbian (ADR 0021).
import { inkLetters, layLetters, type Paper } from '@/utils/letters';

import {
  type Cell,
  DUO_CLUES,
  type Key,
  KEY_COUNTS,
  KEY_GRID,
  keyOf,
  KEYS,
  LAST_KEY,
  type Team,
} from './key';
import { type Box, writeWords } from './words';

/** The shape of a page with white around it, as in booth.ts: it fills the reader's page. */
export const KEY_PAGE = { width: 480, height: 640 } as const;

export type KeyBookPage = { kind: 'cover' } | { kind: 'rules' } | { kind: 'key'; number: number };

/** Keys in a chapter: the table of contents is how a captain jumps far. */
const IN_CHAPTER = 25;

export type KeyChapter = { title: string; pages: KeyBookPage[] };

/** The book in the order it is turned: the cover and the rules, then the keys by their number. */
export function keyBook(): KeyChapter[] {
  const chapters: KeyChapter[] = [
    { title: 'Pravila', pages: [{ kind: 'cover' }, { kind: 'rules' }] },
  ];
  for (let first = 1; first <= LAST_KEY; first += IN_CHAPTER) {
    // The two kinds of key never share a chapter.
    const last = Math.min(first + IN_CHAPTER - 1, first <= KEYS.teams ? KEYS.teams : LAST_KEY);
    chapters.push({
      title: `${first <= KEYS.teams ? 'Ključevi' : 'Udvoje'} ${first}–${last}`,
      pages: Array.from({ length: last - first + 1 }, (_, index) => ({
        kind: 'key' as const,
        number: first + index,
      })),
    });
  }
  return chapters;
}

/** What the teams are called at the table. */
export const teamNames = { black: 'Crni', white: 'Beli' } as const satisfies Record<Team, string>;

/** The rules as they stand in the book, in words a child reads. */
export const keyRules = {
  title: 'Ključ: pravila',
  teams: [
    'Telefon je na stolu sa 20 slika. Knjigu gledaju samo kapiteni.',
    'Dva tima: Crni i Beli. Svaki ima kapitena.',
    'Kapiteni otvore jedan ključ i ukucaju njegov broj u telefon.',
    'Ključ kaže čije su slike. Debela crta je vrh telefona.',
    'Kapiten kaže jednu reč i jedan broj. Ništa više.',
    'Tim otvara slike: najviše broj plus jednu.',
    'Pogrešna slika: kraj poteza. Tim može i sam da stane.',
    'Ko prvi otvori sve svoje slike, pobedio je.',
    'Ko otvori X, odmah je izgubio.',
  ],
  duoTitle: 'Udvoje ili utroje',
  duo: [
    `Ključevi od ${KEYS.teams + 1} do ${LAST_KEY}. Svi ste jedan tim, jedan daje reči.`,
    `Nađite svih ${KEY_COUNTS.duo.first} crnih slika za ${DUO_CLUES} reči. X: kraj.`,
  ],
} as const;

/** The white around everything: the reader's own edge is close. */
const EDGE = 12;
const INSIDE = KEY_PAGE.width - 2 * EDGE;

/** The thick bar: the edge of the key that lies at the top of the phone. */
export const KEY_BAR: Box = { left: EDGE, top: EDGE, width: INSIDE, height: 22 };

const CELL = { width: 108, height: 84, gap: 8, top: 46 } as const;

/** Where a photo stands on a key's page, counted like `Key.cells`. */
export function keyCellBox(index: number): Box {
  const column = index % KEY_GRID.columns;
  const row = Math.floor(index / KEY_GRID.columns);
  return {
    left: EDGE + column * (CELL.width + CELL.gap),
    top: CELL.top + row * (CELL.height + CELL.gap),
    width: CELL.width,
    height: CELL.height,
  };
}

const blank = (): Paper => ({
  ...KEY_PAGE,
  grey: new Uint8Array(KEY_PAGE.width * KEY_PAGE.height).fill(255),
});

/** A flat rectangle: whole pixels, so no grey edge for the paper to smear. */
function fill({ width, height, grey }: Paper, box: Box, tone = 0) {
  const right = Math.min(width, Math.round(box.left + box.width));
  const bottom = Math.min(height, Math.round(box.top + box.height));
  for (let row = Math.max(0, Math.round(box.top)); row < bottom; row += 1) {
    grey.fill(tone, row * width + Math.max(0, Math.round(box.left)), row * width + right);
  }
}

const inset = (box: Box, by: number): Box => ({
  left: box.left + by,
  top: box.top + by,
  width: box.width - 2 * by,
  height: box.height - 2 * by,
});

/** A shape by its corners on the page, x, y, x, y… */
function shape(paper: Paper, corners: readonly number[]) {
  // The letters count up from the line they stand on, the page counts down from its top.
  const loop = corners.map((value, i) => (i % 2 === 0 ? value : -value));
  inkLetters(paper, [loop], { x: 0, y: 0 });
}

/** A thick line from corner to corner of a box. */
function stroke(paper: Paper, box: Box, thick: number, falls: boolean) {
  const { left, top } = box;
  const right = left + box.width;
  const bottom = top + box.height;
  const [fromY, toY] = falls ? [top, bottom] : [bottom, top];
  // Cut square to the box, so the cross has a flat top and foot.
  shape(paper, [left, fromY, left + thick, fromY, right, toY, right - thick, toY]);
}

/**
 * One photo of the key. The four kinds differ in shape, never in grey: solid is Crni, a frame is Beli, a
 * dot is nobody's, a cross loses. Each looks the same upside down: captains sit opposite.
 */
function drawCell(paper: Paper, box: Box, cell: Cell) {
  const small = Math.min(box.width, box.height);
  if (cell === 'black') fill(paper, box);
  if (cell === 'white') {
    fill(paper, box);
    fill(paper, inset(box, Math.max(2, Math.round(small * 0.07))), 255);
  }
  if (cell === 'neutral') {
    const dot = Math.max(2, Math.round(small * 0.13));
    fill(paper, {
      left: box.left + box.width / 2 - dot,
      top: box.top + box.height / 2 - dot,
      width: 2 * dot,
      height: 2 * dot,
    });
  }
  if (cell === 'x')
    stamp(paper, cross(Math.round(box.width), Math.round(box.height)), box.left, box.top);
}

/** Small pictures that come again on every page, drawn once: a cross, the digits of the number. */
const stamps = new Map<string, Paper>();

function stampOf(name: string, width: number, height: number, draw: (paper: Paper) => void): Paper {
  let made = stamps.get(name);
  if (!made) {
    made = { width, height, grey: new Uint8Array(width * height).fill(255) };
    draw(made);
    stamps.set(name, made);
  }
  return made;
}

/** Copies a stamp to the page, its white too. */
function stamp(paper: Paper, from: Paper, left: number, top: number) {
  const x = Math.round(left);
  const y = Math.round(top);
  for (let row = 0; row < from.height; row += 1) {
    const at = row * from.width;
    paper.grey.set(from.grey.subarray(at, at + from.width), (y + row) * paper.width + x);
  }
}

const cross = (width: number, height: number): Paper =>
  stampOf(`x-${width}-${height}`, width, height, (paper) => {
    const all = { left: 0, top: 0, width, height };
    const thick = Math.max(3, Math.round(Math.min(width, height) * 0.26));
    // One after the other: where two shapes drawn together cross, the paper would stay white.
    stroke(paper, all, thick, true);
    stroke(paper, all, thick, false);
  });

/** Room under a digit's foot and over its head: a round one reaches a little past both. */
const SPARE = 4;

/** The number of a key from the left, digit by digit. */
function number(paper: Paper, value: number, size: number, left: number, foot: number) {
  let x = left;
  for (const digit of String(value)) {
    const { loops, width } = layLetters(digit, size);
    const made = stampOf(`${digit}-${size}`, Math.ceil(width), size + 2 * SPARE, (small) =>
      inkLetters(small, loops, { x: 0, y: size + SPARE }),
    );
    stamp(paper, made, x, foot - size - SPARE);
    x += made.width;
  }
}

type Side = 'left' | 'middle' | 'right';

/** One line of words with its foot on `foot`; `at` is its left end, its middle or its right end. */
function line(paper: Paper, text: string, size: number, at: number, foot: number, side: Side) {
  const { loops, width } = layLetters(text, size);
  const x = side === 'left' ? at : side === 'middle' ? at - width / 2 : at - width;
  inkLetters(paper, loops, { x, y: foot });
  return width;
}

/** Small shapes with their words, side by side: how a key is read. */
function legend(
  paper: Paper,
  parts: readonly (readonly [Cell, string])[],
  foot: number,
  size: number,
) {
  const mark = { width: Math.round(size * 1.5), height: Math.round(size * 1.15) };
  const gap = size * 0.45;
  const apart = size * 1.3;
  const widths = parts.map(([, words]) => mark.width + gap + layLetters(words, size).width);
  const all = widths.reduce((sum, width) => sum + width, 0) + apart * (parts.length - 1);
  let left = Math.round((KEY_PAGE.width - all) / 2);
  parts.forEach(([cell, words], index) => {
    drawCell(paper, { left, top: foot - mark.height, ...mark }, cell);
    line(paper, words, size, left + mark.width + gap, foot, 'left');
    left += Math.round((widths[index] ?? 0) + apart);
  });
}

const legends = {
  teams: [
    ['black', 'Crni'],
    ['white', 'Beli'],
    ['neutral', 'Ničija'],
    ['x', 'Gubi'],
  ],
  duo: [
    ['black', 'Vaša'],
    ['neutral', 'Ničija'],
    ['x', 'Kraj'],
  ],
} as const;

/** The foot of a key's page: everything but the number is the same on many pages. */
const FOOT = { number: 586, size: 74, starts: 546, counts: 576, how: 607, legend: 630 } as const;

/** What is the same on every key of a kind, drawn once. */
const papers = new Map<string, Uint8Array>();

function paperFor({ mode, starts }: Pick<Key, 'mode' | 'starts'>): Paper {
  const name = `${mode}-${starts}`;
  let grey = papers.get(name);
  if (!grey) {
    const paper = blank();
    fill(paper, KEY_BAR);
    const right = KEY_PAGE.width - EDGE;
    const counts = KEY_COUNTS[mode];
    const second = starts === 'black' ? 'white' : 'black';
    line(
      paper,
      mode === 'teams' ? `${teamNames[starts]} počinju` : 'Udvoje',
      25,
      right,
      FOOT.starts,
      'right',
    );
    line(paper, 'Debela crta gore je vrh telefona', 14, KEY_PAGE.width / 2, FOOT.how, 'middle');
    line(
      paper,
      mode === 'teams'
        ? `${teamNames[starts]} ${counts.first}, ${teamNames[second]} ${counts.second}`
        : `${counts.first} crnih za ${DUO_CLUES} reči`,
      16,
      right,
      FOOT.counts,
      'right',
    );
    legend(paper, legends[mode], FOOT.legend, 14);
    grey = paper.grey;
    papers.set(name, grey);
  }
  return { ...KEY_PAGE, grey: grey.slice() };
}

function keyPage(key: Key): Paper {
  const paper = paperFor(key);
  key.cells.forEach((cell, index) => drawCell(paper, keyCellBox(index), cell));
  number(paper, key.number, FOOT.size, EDGE, FOOT.number);
  return paper;
}

const box = (top: number, height: number): Box => ({ left: EDGE, top, width: INSIDE, height });

/** A key nobody plays, small: what the book is full of. */
const SHOWN: readonly Cell[] = [
  ...(['black', 'neutral', 'white', 'black'] as const),
  ...(['white', 'black', 'x', 'neutral'] as const),
  ...(['black', 'white', 'neutral', 'white'] as const),
  ...(['neutral', 'black', 'white', 'black'] as const),
  ...(['white', 'black', 'black', 'white'] as const),
];

function coverPage(): Paper {
  const paper = blank();
  writeWords(paper, 'Ključ', box(24, 170), 150);
  const cell = { width: 46, height: 36, gap: 6 };
  const wide = KEY_GRID.columns * (cell.width + cell.gap) - cell.gap;
  const left = (KEY_PAGE.width - wide) / 2;
  fill(paper, { left, top: 222, width: wide, height: 10 });
  SHOWN.forEach((kind, index) => {
    drawCell(
      paper,
      {
        left: left + (index % KEY_GRID.columns) * (cell.width + cell.gap),
        top: 240 + Math.floor(index / KEY_GRID.columns) * (cell.height + cell.gap),
        width: cell.width,
        height: cell.height,
      },
      kind,
    );
  });
  writeWords(paper, 'Igra reči na vašim slikama', box(468, 76), 34);
  writeWords(paper, 'Ovu knjigu gledaju samo kapiteni', box(560, 56), 22);
  return paper;
}

/** The words of a paragraph in lines no wider than `width`, broken between words. */
function wrapped(text: string, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const longer = lines.length > 0 ? `${lines[lines.length - 1]} ${word}` : word;
    if (lines.length > 0 && layLetters(longer, size).width <= width)
      lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

const RULES = { size: 15, pitch: 21, apart: 5, indent: 28 } as const;

/** Numbered paragraphs from `top` down; gives where the next thing goes. */
function paragraphs(paper: Paper, texts: readonly string[], top: number): number {
  let foot = top;
  texts.forEach((text, index) => {
    foot += RULES.pitch;
    line(paper, `${index + 1}.`, RULES.size, EDGE, foot, 'left');
    wrapped(text, RULES.size, INSIDE - RULES.indent).forEach((words, at) => {
      if (at > 0) foot += RULES.pitch;
      line(paper, words, RULES.size, EDGE + RULES.indent, foot, 'left');
    });
    foot += RULES.apart;
  });
  return foot;
}

/** Where the rules end on their page; a test keeps it above the legend. */
export function drawRules(paper: Paper): number {
  line(paper, keyRules.title, 30, EDGE, 44, 'left');
  const afterTeams = paragraphs(paper, keyRules.teams, 52);
  line(paper, keyRules.duoTitle, 22, EDGE, afterTeams + 32, 'left');
  return paragraphs(paper, keyRules.duo, afterTeams + 36);
}

/** The foot of the line that says which shape is which, on the page of rules. */
export const RULES_LEGEND = 628;

function rulesPage(): Paper {
  const paper = blank();
  drawRules(paper);
  legend(paper, legends.teams, RULES_LEGEND, 16);
  return paper;
}

/** One page as a picture: black and white only, so nothing depends on the paper's greys. */
export function drawKeyPage(page: KeyBookPage): Paper {
  if (page.kind === 'cover') return coverPage();
  if (page.kind === 'rules') return rulesPage();
  return keyPage(keyOf(page.number));
}
