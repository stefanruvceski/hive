// Big letters for what Hive draws itself, point by point: words on an e-reader's page, the base of a
// figurine. Capitals, digits and a few signs; scripts/letters/letters.py makes their outlines from Inter.
// Pure; tested in letters.test.ts.
import known from '../../assets/letters/letters.json';

/** Closed lines as x, y, x, y…, y up from the line the letters stand on. Holes turn the other way. */
export type Outlines = readonly (readonly number[])[];

const letters = known as Record<string, { width: number; loops: number[][] } | undefined>;
/** The outlines are in thousandths of a capital's height. */
const UNITS = 1000;

/** The text as it can be drawn: in capitals, without the signs there is no drawing of. */
export const drawable = (text: string): string =>
  [...text.replace(/[’‘ʼ]/g, "'").toLocaleUpperCase('sr-Latn')]
    .map((letter) => (letters[letter] ? letter : (plain(letter) ?? '')))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();

/** Serbian in Cyrillic, letter by letter, and what Russian has besides. */
const LATIN: Record<string, string> = {
  ...Object.fromEntries(
    [...'АБВГДЂЕЖЗИЈКЛМНОПРСТЋУФХЦЧШЙЫЭ'].map((from, i) => [
      from,
      'ABVGDĐEŽZIJKLMNOPRSTĆUFHCČŠJIE'.charAt(i),
    ]),
  ),
  ...{ Љ: 'LJ', Њ: 'NJ', Џ: 'DŽ', Ё: 'JO', Щ: 'ŠČ', Ю: 'JU', Я: 'JA', Ъ: '', Ь: '' },
};

/** É is drawn as E, and Ћ as Ć. */
function plain(letter: string): string | null {
  const latin = LATIN[letter];
  if (latin !== undefined) return latin;
  const base = letter.normalize('NFD').charAt(0);
  return letters[base] ? base : null;
}

/** One line of text with capitals `size` high, from x = 0. */
export function layLetters(text: string, size: number): { loops: Outlines; width: number } {
  const scale = size / UNITS;
  const loops: number[][] = [];
  let left = 0;
  for (const letter of drawable(text)) {
    const glyph = letters[letter];
    if (!glyph) continue;
    for (const loop of glyph.loops) {
      loops.push(loop.map((value, i) => (i % 2 === 0 ? (left + value) * scale : value * scale)));
    }
    left += glyph.width;
  }
  return { loops, width: left * scale };
}

export type Paper = { width: number; height: number; grey: Uint8Array };

/** Lines looked at for each row of pixels. */
const FINE = 4;

/**
 * Paints outlines on paper, in the four greys an e-reader has. `x` is their left end and `y` the row they
 * stand on; what does not fit is cut off.
 */
export function inkLetters(
  { width, height, grey }: Paper,
  loops: Outlines,
  { x, y, tone = 0 }: { x: number; y: number; tone?: number },
): void {
  const ups = loops.flatMap((loop) => loop.filter((_, i) => i % 2 === 1));
  if (ups.length === 0) return;
  const top = Math.max(0, Math.floor(y - Math.max(...ups)));
  const bottom = Math.min(height, Math.ceil(y - Math.min(...ups)));
  const covered = new Float32Array(width);
  for (let row = top; row < bottom; row += 1) {
    covered.fill(0);
    for (let n = 0; n < FINE; n += 1) {
      const up = y - row - (n + 0.5) / FINE;
      const crossings = crossingsAt(loops, up);
      for (let i = 0; i + 1 < crossings.length; i += 2) {
        cover(covered, x + (crossings[i] ?? 0), x + (crossings[i + 1] ?? 0));
      }
    }
    for (let column = 0; column < width; column += 1) {
      const share = Math.min(1, (covered[column] ?? 0) / FINE);
      if (share === 0) continue;
      const at = row * width + column;
      const mixed = (grey[at] ?? 0) * (1 - share) + tone * share;
      grey[at] = Math.round(mixed / 85) * 85;
    }
  }
}

/** Where the outlines cross a height, from the left: in, out, in, out. */
function crossingsAt(loops: Outlines, up: number): number[] {
  const found: number[] = [];
  for (const loop of loops) {
    for (let i = 0; i < loop.length; i += 2) {
      const ay = loop[i + 1] ?? 0;
      const k = (i + 2) % loop.length;
      const by = loop[k + 1] ?? 0;
      if (ay <= up === by <= up) continue;
      const ax = loop[i] ?? 0;
      found.push(ax + ((up - ay) / (by - ay)) * ((loop[k] ?? 0) - ax));
    }
  }
  return found.sort((a, b) => a - b);
}

/** Adds how much of each pixel lies between two places. */
function cover(covered: Float32Array, from: number, to: number) {
  const last = Math.min(covered.length, Math.ceil(to));
  for (let column = Math.max(0, Math.floor(from)); column < last; column += 1) {
    const share = Math.min(to, column + 1) - Math.max(from, column);
    covered[column] = (covered[column] ?? 0) + share;
  }
}
