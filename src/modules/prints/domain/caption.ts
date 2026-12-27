// How a caption is broken into lines and where they go: the same on screen and on paper.
import { type Page, visibleOf } from './papers';
import { type Caption, sheetColors } from './sheet';

/** Width of an average bold letter, as a share of its height. Generous, so a line never runs out. */
const LETTER = 0.58;
const LINE = 1.2;
/** Free on each side of the text and above or below it, as a share of the shorter side. */
const MARGIN = 0.05;
const MAX_LINES = 4;

export const captionLimits = { minSize: 0.03, maxSize: 0.16, length: 120 } as const;

function wrapped(text: string, letters: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.trim().split(/\s+/)) {
    // A word longer than a line is cut: there is nowhere else to break it.
    for (let rest = word; rest !== '';) {
      const joined = line === '' ? rest : `${line} ${rest}`;
      if (joined.length <= letters) {
        line = joined;
        rest = '';
      } else if (line !== '') {
        lines.push(line);
        line = '';
      } else {
        lines.push(rest.slice(0, letters));
        rest = rest.slice(letters);
      }
    }
  }
  return line === '' ? lines : [...lines, line];
}

/** The caption's color as a drawing takes it. */
export const inkOf = ({ ink }: Caption): string =>
  `#${sheetColors[ink].rgb.map((part) => part.toString(16).padStart(2, '0')).join('')}`;

export type CaptionLayout = {
  width: number;
  height: number;
  /** Middle of every line. */
  x: number;
  size: number;
  /** `y` is the line the letters stand on. */
  lines: { text: string; y: number }[];
};

/** In pixels of what stays on the paper. Text that needs more than four lines gets smaller. */
export function captionLayout(caption: Caption, page: Page): CaptionLayout {
  const { width, height } = visibleOf(page);
  const unit = Math.min(width, height);
  const fits = (size: number) =>
    wrapped(caption.text, Math.max(1, Math.floor((width - 2 * MARGIN * unit) / (size * LETTER))));
  let size = caption.size * unit;
  let texts = fits(size);
  while (texts.length > MAX_LINES && size > captionLimits.minSize * unit * 0.5) {
    size *= 0.9;
    texts = fits(size);
  }
  const block = texts.length * size * LINE;
  const top = {
    top: MARGIN * unit,
    middle: (height - block) / 2,
    bottom: height - MARGIN * unit - block,
  }[caption.place];
  return {
    width,
    height,
    x: width / 2,
    size,
    lines: texts.map((text, i) => ({ text, y: top + (i + 0.8) * size * LINE })),
  };
}
