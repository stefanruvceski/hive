// Words in capitals, as large as they fit into a box: on the pages and pictures Books draws itself. Pure;
// tested in booth.test.ts and jacket.test.ts.
import { drawable, inkLetters, layLetters, type Paper } from '@/utils/letters';

/** With more words there are too many ways to break them. */
const MOST_TRIED = 7;
/** Between the foot of one line and the top of the next, in heights of a capital. */
const GAP = 0.2;

export type Box = { left: number; top: number; width: number; height: number };
/** In heights of a capital: how wide a line is, how far a Č rises and a comma hangs. */
type Line = { text: string; width: number; rise: number; drop: number };

function measured(text: string): Line {
  const { loops, width } = layLetters(text, 1);
  const ups = loops.flatMap((loop) => loop.filter((_, i) => i % 2 === 1));
  return { text, width, rise: Math.max(1, ...ups), drop: Math.max(0, -Math.min(0, ...ups)) };
}

/** From a line's foot to the top of the next one: a comma hangs into it. */
const under = ({ drop }: Line) => Math.max(GAP, drop + 0.05);

const heightOf = (lines: readonly Line[]) =>
  lines.reduce((sum, line, i) => sum + line.rise + (i < lines.length - 1 ? under(line) : 0), 0);

/**
 * The largest capitals with which the words fit, broken only between words: every way to break them is
 * tried. Among equals the fewest lines win, then the ones most alike in width.
 */
export function fitWords(
  text: string,
  { width, height }: Pick<Box, 'width' | 'height'>,
  most: number,
): { size: number; lines: Line[] } {
  const words = drawable(text).split(' ');
  if (words.length > MOST_TRIED) return fitMany(words, { width, height }, most);
  let best = { size: 0, lines: [] as Line[], narrowest: 0 };
  for (let breaks = 0; breaks < 1 << (words.length - 1); breaks += 1) {
    const texts = [words[0] ?? ''];
    for (let at = 1; at < words.length; at += 1) {
      if (breaks & (1 << (at - 1))) texts.push(words[at] ?? '');
      else texts[texts.length - 1] += ` ${words[at] ?? ''}`;
    }
    const lines = texts.map(measured);
    const widths = lines.map((line) => line.width);
    const size = Math.floor(Math.min(most, width / Math.max(...widths), height / heightOf(lines)));
    const narrowest = Math.min(...widths);
    const isBetter =
      size > best.size ||
      (size === best.size &&
        (lines.length < best.lines.length ||
          (lines.length === best.lines.length && narrowest > best.narrowest)));
    if (isBetter) best = { size, lines, narrowest };
  }
  return { size: best.size, lines: best.lines };
}

/** The same for a long text: each line takes what it can, with the letters smaller until all of it fits. */
function fitMany(
  words: readonly string[],
  { width, height }: Pick<Box, 'width' | 'height'>,
  most: number,
) {
  let lines: Line[] = [];
  for (let size = most; size > 0; size -= 1) {
    const texts: string[] = [];
    for (const word of words) {
      const last = texts.at(-1);
      const longer = `${last} ${word}`;
      if (last !== undefined && layLetters(longer, size).width <= width)
        texts[texts.length - 1] = longer;
      else texts.push(word);
    }
    lines = texts.map(measured);
    const fits =
      lines.every((line) => line.width * size <= width) && heightOf(lines) * size <= height;
    if (fits) return { size, lines };
  }
  return { size: 0, lines };
}

/** Writes the words into the box, in its middle. */
export function writeWords(paper: Paper, text: string, box: Box, most: number, tone = 0) {
  const { size, lines } = fitWords(text, box, most);
  let top = box.top + (box.height - heightOf(lines) * size) / 2;
  for (const line of lines) {
    const foot = top + line.rise * size;
    inkLetters(paper, layLetters(line.text, size).loops, {
      x: box.left + (box.width - line.width * size) / 2,
      y: foot,
      tone,
    });
    top = foot + under(line) * size;
  }
}
