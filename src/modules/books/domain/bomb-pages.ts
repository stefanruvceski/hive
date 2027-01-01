// The manual of the bomb game as pictures: every page is drawn here, 480 by 640 like the other books made
// on the phone, so a page is the same on every reader and the index can say which is which. Read at arm's
// length while someone shouts: few words, large, and a drawing wherever one says it better. Pure; tested
// in bomb-pages.test.ts. The words are in Serbian (ADR 0022).
import { inkLetters, layLetters, type Paper } from '@/utils/letters';

import { type Sheet } from './bomb-manual';
import {
  arrowDrawing,
  bombDrawing,
  type Drawing,
  faceDrawing,
  knockDrawing,
  lampDrawing,
  SHAPE,
  sparkDrawing,
  symbolDrawing,
} from './bomb-shapes';
import { fitWords } from './words';

export const PAGE = { width: 480, height: 640 } as const;
/** The white around everything: the reader's own edge is close. */
export const EDGE = 12;
const INSIDE = PAGE.width - 2 * EDGE;

const BLACK = 0;
const DARK = 85;
const LIGHT = 170;
const WHITE = 255;

type Box = { left: number; top: number; width: number; height: number };
/** The paper, and how high the capitals of everything written on it are. */
type Page = { paper: Paper; sizes: number[] };

const blank = (tone: number): Page => ({
  paper: { ...PAGE, grey: new Uint8Array(PAGE.width * PAGE.height).fill(tone) },
  sizes: [],
});

function fill({ paper }: Page, { left, top, width, height }: Box, tone: number) {
  for (let y = Math.max(0, top); y < Math.min(PAGE.height, top + height); y += 1) {
    paper.grey.fill(tone, y * PAGE.width + Math.max(0, left), y * PAGE.width + left + width);
  }
}

type How = { tone?: number; align?: 'left' | 'center' };

/** Writes the words into the box as large as they fit, up to `most`. */
function say(page: Page, text: string, box: Box, most: number, { tone = BLACK, align }: How = {}) {
  const { size, lines } = fitWords(text, box, most);
  page.sizes.push(size);
  const under = (drop: number) => Math.max(0.2, drop + 0.05);
  const height = lines.reduce(
    (sum, line, at) => sum + line.rise + (at < lines.length - 1 ? under(line.drop) : 0),
    0,
  );
  let top = box.top + (box.height - height * size) / 2;
  const [only] = lines;
  if (only && lines.length === 1) {
    // By its capitals, not by the hook of a Ž: words beside each other stand on one line.
    const middle = (box.height + size) / 2;
    const foot = Math.min(box.height - only.drop * size, Math.max(only.rise * size, middle));
    top = box.top + foot - only.rise * size;
  }
  for (const line of lines) {
    const foot = top + line.rise * size;
    const spare = align === 'left' ? 0 : (box.width - line.width * size) / 2;
    inkLetters(page.paper, layLetters(line.text, size).loops, {
      x: box.left + spare,
      y: foot,
      tone,
    });
    top = foot + under(line.drop) * size;
  }
}

/** Paints a drawing `size` wide: black with white in it, or the other way round on a black page. */
function draw(
  page: Page,
  drawing: Drawing,
  left: number,
  top: number,
  size: number,
  isInverted = false,
) {
  const scale = size / SHAPE;
  for (const { ink, loop } of drawing) {
    const placed = loop.map((value, at) => (at % 2 === 0 ? value * scale : -value * scale));
    inkLetters(page.paper, [placed], { x: left, y: top, tone: ink === isInverted ? WHITE : BLACK });
  }
}

/** The same capitals for all of them: the largest with which the longest still fits. */
function sayAll(page: Page, items: readonly { text: string; box: Box }[], most: number, how?: How) {
  const size = Math.min(most, ...items.map(({ text, box }) => fitWords(text, box, most).size));
  for (const { text, box } of items) say(page, text, box, size, how);
}

const HEAD = { top: EDGE, height: 60 } as const;
/** Where a page's own content begins, under its name. */
const BODY = HEAD.top + HEAD.height + 8;

/** The name of the page in a black band, and its number in a white window at the right. */
function headed(name: string, number: number): Page {
  const page = blank(WHITE);
  fill(page, { left: EDGE, top: HEAD.top, width: INSIDE, height: HEAD.height }, BLACK);
  const window = { left: PAGE.width - EDGE - 66, top: HEAD.top + 6, width: 60, height: 48 };
  fill(page, window, WHITE);
  say(page, String(number), inset(window, 6), 40);
  const title = { left: EDGE + 14, top: HEAD.top + 8, width: INSIDE - 100, height: 44 };
  say(page, name, title, 42, { tone: WHITE, align: 'left' });
  return page;
}

const inset = ({ left, top, width, height }: Box, by: number): Box => ({
  left: left + by,
  top: top + by,
  width: width - 2 * by,
  height: height - 2 * by,
});

const row = (top: number, height: number): Box => ({ left: EDGE, top, width: INSIDE, height });

/** A number in a black ball. */
function ball(page: Page, number: number, left: number, top: number, size: number) {
  const whole = size / 0.52;
  draw(page, lampDrawing(false), left - whole * 0.24, top - whole * 0.24, whole);
  say(page, String(number), inset({ left, top, width: size, height: size }, size * 0.2), size, {
    tone: WHITE,
  });
}

/** An arrow to the right, drawn: the letters have none. */
function pointer(page: Page, left: number, top: number, size: number) {
  const loop = [0, 0.3, 0.55, 0.3, 0.55, 0.05, 1, 0.5, 0.55, 0.95, 0.55, 0.7, 0, 0.7];
  inkLetters(page.paper, [loop.map((value) => value * size)], {
    x: left,
    y: top + size,
    tone: BLACK,
  });
}

function coverPage(number: number): Page {
  const page = blank(WHITE);
  say(page, 'Bomba', row(24, 84), 84);
  draw(page, bombDrawing('scared'), 112, 112, 256);
  draw(page, sparkDrawing, 112, 112, 256);
  say(page, 'Priručnik', row(384, 50), 46);
  say(page, String(number), row(442, 112), 112);
  say(page, 'Ukucaj ovaj broj u telefon', row(566, 62), 26, { tone: DARK });
  return page;
}

const HOW = [
  'Jedan drži bombu. Ostali drže ovo.',
  'Niko ne viri kod drugog.',
  'Ko drži bombu, priča. Vi kažete šta da radi.',
  'Tri greške ili nula na satu: BUM!',
];

function howPage(): Page {
  const page = headed('Kako se igra', 2);
  const height = 134;
  const lines = HOW.map((text, at) => {
    const top = BODY + 6 + at * height;
    ball(page, at + 1, EDGE + 4, top + (height - 58) / 2, 58);
    return {
      text,
      box: { left: EDGE + 80, top: top + 8, width: INSIDE - 84, height: height - 16 },
    };
  });
  sayAll(page, lines, 38, { align: 'left' });
  return page;
}

function indexPage(rows: readonly { name: string; page: number }[]): Page {
  const page = headed('Sadržaj', 3);
  say(page, 'Šta piše na bombi?', row(BODY, 44), 32);
  const top = BODY + 56;
  const height = Math.floor((PAGE.height - top - EDGE) / rows.length);
  const names = rows.map(({ name }, at) => ({
    text: name,
    box: { left: EDGE + 8, top: top + at * height + 12, width: 336, height: height - 24 },
  }));
  sayAll(page, names, 50, { align: 'left' });
  rows.forEach(({ page: number }, at) => {
    const from = top + at * height;
    const window = { left: PAGE.width - EDGE - 96, top: from + 8, width: 96, height: height - 16 };
    fill(page, window, BLACK);
    say(page, String(number), inset(window, 8), 52, { tone: WHITE });
    fill(page, { left: EDGE, top: from - 1, width: INSIDE, height: 2 }, LIGHT);
  });
  return page;
}

/** Two lines under the name of the page: what to do, in as few words as there are. */
function told(page: Page, first: string, second: string): number {
  sayAll(
    page,
    [
      { text: first, box: row(BODY - 2, 36) },
      { text: second, box: row(BODY + 34, 36) },
    ],
    26,
  );
  return BODY + 76;
}

function wiresPage(number: number, rules: readonly { ask: string; cut: string }[]): Page {
  const page = headed('Žice', number);
  const top = told(page, 'Pitaj redom.', 'Čim je "da", seci.');
  const height = 86;
  const left = EDGE + 54;
  const width = INSIDE - 54;
  const at = (index: number) => top + index * height;
  rules.forEach((_, index) => {
    ball(page, index + 1, EDGE, at(index) + 22, 44);
    fill(page, { left, top: at(index) + 42, width, height: 42 }, BLACK);
  });
  sayAll(
    page,
    rules.map(({ ask }, index) => ({
      text: ask,
      // Nearer to its own answer than to the one above.
      box: { left, top: at(index) + 2, width, height: 40 },
    })),
    28,
    { align: 'left' },
  );
  sayAll(
    page,
    rules.map(({ cut }, index) => ({
      text: cut,
      box: { left: left + 10, top: at(index) + 43, width: width - 20, height: 40 },
    })),
    28,
    { tone: WHITE, align: 'left' },
  );
  say(page, 'Žice broji odozgo.', row(at(rules.length) + 6, 34), 24, { tone: DARK });
  return page;
}

function symbolsPage(number: number, cells: readonly { symbol: number; number: number }[]): Page {
  const page = headed('Znaci', number);
  const top = told(page, 'Pritiskaj redom,', 'od najmanjeg broja.');
  const columns = 3;
  const width = INSIDE / columns;
  const height = Math.floor((PAGE.height - top - EDGE) / Math.ceil(cells.length / columns));
  const placed = cells.map((cell, at) => ({
    ...cell,
    left: EDGE + (at % columns) * width,
    from: top + Math.floor(at / columns) * height,
  }));
  for (const { symbol, left, from } of placed) {
    fill(page, { left: left + 2, top: from + 2, width: width - 4, height: height - 4 }, LIGHT);
    fill(page, { left: left + 4, top: from + 4, width: width - 8, height: height - 8 }, WHITE);
    draw(page, symbolDrawing(symbol), left + 8, from + (height - 86) / 2, 86);
  }
  sayAll(
    page,
    placed.map(({ number: order, left, from }) => ({
      text: String(order),
      box: { left: left + 97, top: from + 30, width: 49, height: height - 60 },
    })),
    46,
  );
  return page;
}

function knocksPage(number: number, rows: readonly (readonly string[])[]): Page {
  const page = headed('Kucanje', number);
  const top = told(page, 'Kuca, stane, kuca.', 'Prvo red, pa kolona.') + 2;
  const side = 84;
  const headHeight = 70;
  const width = (INSIDE - side) / 3;
  const height = 114;
  const dots = 76;
  const words: { text: string; box: Box }[] = [];
  rows.forEach((row, at) => {
    const from = top + headHeight + at * height;
    draw(page, knockDrawing(at + 1), EDGE + 2, from + (height - dots) / 2, dots);
    fill(page, { left: EDGE, top: from - 1, width: INSIDE, height: 2 }, BLACK);
    row.forEach((text, column) => {
      const left = EDGE + side + column * width;
      if (at === 0) {
        draw(page, knockDrawing(column + 1), left + (width - dots) / 2, top - 3, dots);
        fill(page, { left: left - 1, top, width: 2, height: headHeight + 3 * height }, BLACK);
      }
      words.push({
        text,
        box: { left: left + 8, top: from + 30, width: width - 16, height: height - 60 },
      });
    });
  });
  sayAll(page, words, 40);
  say(page, 'Pritisni tu reč.', row(top + headHeight + 3 * height + 10, 32), 28);
  return page;
}

function facePage(number: number, cells: readonly { face: number; digit: number }[]): Page {
  const page = headed('Lice', number);
  const top = told(page, 'Dodirni kad se sat', 'završava na taj broj.') + 2;
  const width = INSIDE / 2;
  const height = 132;
  cells.forEach(({ face, digit }, at) => {
    const left = EDGE + (at % 2) * width;
    const from = top + Math.floor(at / 2) * height;
    fill(page, { left: left + 2, top: from + 2, width: width - 4, height: height - 4 }, LIGHT);
    fill(page, { left: left + 4, top: from + 4, width: width - 8, height: height - 8 }, WHITE);
    draw(page, faceDrawing(face), left + 10, from + (height - 108) / 2, 108);
    say(
      page,
      String(digit),
      { left: left + 132, top: from + 26, width: 84, height: height - 52 },
      80,
    );
  });
  const foot = top + Math.ceil(cells.length / 2) * height;
  sayAll(
    page,
    [
      { text: '2:47 se završava na 7.', box: row(foot + 6, 34) },
      { text: 'Posle dolazi drugo lice.', box: row(foot + 42, 32) },
    ],
    22,
    { tone: DARK },
  );
  return page;
}

function wordsPage(number: number, pairs: readonly { shown: string; press: string }[]): Page {
  const page = headed('Reči', number);
  const top = told(page, 'Na bombi je prva reč.', 'Pritisni drugu.') + 2;
  const width = INSIDE / 2;
  const rows = Math.ceil(pairs.length / 2);
  const height = 66;
  const placed = pairs.map((pair, at) => ({
    ...pair,
    // Down the first column, then down the second: the order of the words never changes.
    left: EDGE + Math.floor(at / rows) * (width + 4),
    from: top + (at % rows) * height,
  }));
  for (const { left, from } of placed) {
    fill(page, { left: left + 112, top: from + 7, width: 112, height: 52 }, BLACK);
  }
  fill(page, { left: PAGE.width / 2 - 1, top, width: 2, height: rows * height }, DARK);
  sayAll(
    page,
    placed.map(({ shown, left, from }) => ({
      text: shown,
      box: { left, top: from + 13, width: 106, height: 40 },
    })),
    32,
    { align: 'left' },
  );
  sayAll(
    page,
    placed.map(({ press, left, from }) => ({
      text: press,
      box: { left: left + 116, top: from + 13, width: 104, height: 40 },
    })),
    32,
    { tone: WHITE },
  );
  const foot = top + rows * height;
  sayAll(
    page,
    [
      { text: 'Dvaput zaredom.', box: row(foot + 6, 34) },
      { text: 'Pazi na svako slovo!', box: row(foot + 42, 32) },
    ],
    22,
    { tone: DARK },
  );
  return page;
}

function switchesPage(
  number: number,
  rows: readonly { lamps: readonly boolean[]; switches: readonly boolean[] }[],
): Page {
  const page = headed('Prekidači', number);
  const top = told(page, 'Koje lampe svetle?', 'Namesti, pa GOTOVO.');
  const lampAt = (lamp: number) => EDGE + 6 + lamp * 52;
  const switchAt = (at: number) => EDGE + 236 + at * 56;
  rows[0]?.lamps.forEach((_, lamp) => {
    say(page, String(lamp + 1), { left: lampAt(lamp), top, width: 48, height: 30 }, 26);
  });
  rows[0]?.switches.forEach((_, at) => {
    say(page, String(at + 1), { left: switchAt(at), top, width: 44, height: 30 }, 26);
  });
  const height = Math.floor((PAGE.height - top - 34 - EDGE) / rows.length);
  rows.forEach(({ lamps, switches }, at) => {
    const from = top + 34 + at * height;
    if (at % 2 === 0) fill(page, row(from, height), LIGHT);
    lamps.forEach((lit, lamp) => {
      draw(page, lampDrawing(lit), lampAt(lamp), from + (height - 48) / 2, 48);
    });
    pointer(page, EDGE + 178, from + (height - 34) / 2, 34);
    switches.forEach((up, index) => {
      draw(page, arrowDrawing(up), switchAt(index), from + (height - 42) / 2, 42);
    });
  });
  return page;
}

/** White on black: whoever turned this far sees at once that the rules are behind them. */
function endPage(): Page {
  const page = blank(BLACK);
  draw(page, bombDrawing('calm'), 150, 40, 180, true);
  say(page, 'Kraj', row(250, 130), 120, { tone: WHITE });
  say(page, 'Ovde nema ničega. Nazad, brzo!', row(410, 170), 48, { tone: LIGHT });
  return page;
}

function pageOf(sheet: Sheet): Page {
  if (sheet.kind === 'cover') return coverPage(sheet.number);
  if (sheet.kind === 'how') return howPage();
  if (sheet.kind === 'index') return indexPage(sheet.rows);
  if (sheet.kind === 'wires') return wiresPage(sheet.page, sheet.rules);
  if (sheet.kind === 'symbols') return symbolsPage(sheet.page, sheet.cells);
  if (sheet.kind === 'knocks') return knocksPage(sheet.page, sheet.rows);
  if (sheet.kind === 'face') return facePage(sheet.page, sheet.cells);
  if (sheet.kind === 'words') return wordsPage(sheet.page, sheet.pairs);
  if (sheet.kind === 'switches') return switchesPage(sheet.page, sheet.rows);
  return endPage();
}

/** One page as a picture in the four greys of the paper, and its smallest capitals in pixels. */
export function drawBombPage(sheet: Sheet): Paper & { smallest: number } {
  const { paper, sizes } = pageOf(sheet);
  return { ...paper, smallest: Math.min(...sizes) };
}

/** A single drawing on white, for looking at the symbols on their own. */
export function drawShape(drawing: Drawing, size: number): Paper {
  const paper = { width: size, height: size, grey: new Uint8Array(size * size).fill(WHITE) };
  draw({ paper, sizes: [] }, drawing, 0, 0, size);
  return paper;
}
