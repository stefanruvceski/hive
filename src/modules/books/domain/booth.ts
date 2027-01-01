// A photo booth run from the back of a phone: the e-reader sits under the camera and tells the people in
// front of it what to do, one page a photo. Every page is a picture, drawn here. Pure; tested in
// booth.test.ts. The words on the pages are in Serbian (ADR 0019).
import { drawable, inkLetters, layLetters, type Outlines, type Paper } from '@/utils/letters';

import { type BoothKind, boothPrompts } from './booth-prompts';

/** The shape of a page with white around it, as in ghost.ts: it fills the reader's page. */
export const BOOTH = { width: 480, height: 640 } as const;
export const ROUNDS = { min: 4, max: 10 } as const;
/** Photos in a round, and on the sheet Prints makes of them. */
export const SHOTS = 4;

/** Numbers from 0 to 1, like Math.random. */
type Roll = () => number;

export type BoothPage =
  | { kind: 'cover' }
  /** `round` and `shot` count from 0. */
  | { kind: 'shot'; round: number; shot: number; prompt: string }
  | { kind: 'round-end'; round: number; rounds: number }
  | { kind: 'end' };

function shuffled<T>(list: readonly T[], roll: Roll): T[] {
  const out = [...list];
  for (let last = out.length - 1; last > 0; last -= 1) {
    const other = Math.floor(roll() * (last + 1));
    [out[last], out[other]] = [out[other] as T, out[last] as T];
  }
  return out;
}

const kinds: readonly BoothKind[] = ['pose', 'point', 'face'];

/** The silly shots of one round: never three of a kind, and not the same mix every round. */
function mixOf(roll: Roll): BoothKind[] {
  const mix = shuffled(kinds, roll);
  // One round in three doubles a kind.
  if (roll() < 1 / 3) mix[2] = mix[roll() < 0.5 ? 0 : 1] ?? 'pose';
  return mix;
}

/** The pages of a book, in the order they are turned. No prompt comes twice. */
export function boothBook(rounds: number, roll: Roll): BoothPage[] {
  const count = Math.min(ROUNDS.max, Math.max(ROUNDS.min, Math.round(rounds)));
  const left = {
    pose: shuffled(boothPrompts.pose, roll),
    point: shuffled(boothPrompts.point, roll),
    face: shuffled(boothPrompts.face, roll),
    serious: shuffled(boothPrompts.serious, roll),
  };
  const pages: BoothPage[] = [{ kind: 'cover' }];
  for (let round = 0; round < count; round += 1) {
    [...mixOf(roll), 'serious' as const].forEach((kind, shot) => {
      pages.push({ kind: 'shot', round, shot, prompt: left[kind].pop() ?? '' });
    });
    pages.push({ kind: 'round-end', round, rounds: count });
  }
  return [...pages, { kind: 'end' }];
}

/** A page to look at before the book is made: the cover first, then shots, every fourth a serious one. */
export function samplePage(turn: number, roll: Roll): BoothPage {
  if (turn <= 0) return { kind: 'cover' };
  const shot = (turn - 1) % SHOTS;
  const kind =
    shot === SHOTS - 1 ? 'serious' : (kinds[Math.floor(roll() * kinds.length)] ?? 'pose');
  const from = boothPrompts[kind];
  return { kind: 'shot', round: 0, shot, prompt: from[Math.floor(roll() * from.length)] ?? '' };
}

/** Between the foot of one line and the top of the next, in heights of a capital. */
const GAP = 0.2;

type Box = { left: number; top: number; width: number; height: number };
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

/** Writes the words into the box, in its middle. */
function write(paper: Paper, text: string, box: Box, most: number, tone = 0) {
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

/** An arrow pointing up, its foot at 0 and as wide as it is high. */
function arrowUp(height: number): Outlines {
  const head = height / 2;
  const neck = height * 0.48;
  const stem = height * 0.17;
  return [[0, height, head, neck, stem, neck, stem, 0, -stem, 0, -stem, neck, -head, neck]];
}

function circle(radius: number): number[] {
  const corners = 48;
  return Array.from({ length: corners * 2 }, (_, i) => {
    const angle = ((i >> 1) / corners) * 2 * Math.PI;
    return radius * (i % 2 === 0 ? Math.cos(angle) : Math.sin(angle));
  });
}

/** The white around everything: the reader's own edge is close. */
const EDGE = 12;
const INSIDE = BOOTH.width - 2 * EDGE;
/** Where the prompt goes, between the arrow and the dots. */
const PROMPT: Box = { left: EDGE, top: 64, width: INSIDE, height: 504 };
/** Larger capitals do not read better, and a short word would fill the page alone. */
const MOST = 150;
const DOT = { radius: 15, apart: 52, y: 604, line: 4 };

/** A prompt as it stands on its page: how high its capitals are, and its lines. */
export const fitPrompt = (prompt: string) => fitWords(prompt, PROMPT, MOST);

const blank = (tone: number): Paper => ({
  ...BOOTH,
  grey: new Uint8Array(BOOTH.width * BOOTH.height).fill(tone),
});

const box = (top: number, height: number): Box => ({ left: EDGE, top, width: INSIDE, height });

/** The lens is above the reader: every shot says so before anything else. */
function shotPage(prompt: string, shot: number): Paper {
  const paper = blank(255);
  const middle = BOOTH.width / 2;
  inkLetters(paper, arrowUp(40), { x: middle, y: 52 });
  write(paper, prompt, PROMPT, MOST);
  for (let dot = 0; dot < SHOTS; dot += 1) {
    const ring = dot === shot ? [] : [circle(DOT.radius - DOT.line)];
    inkLetters(paper, [circle(DOT.radius), ...ring], {
      x: middle + (dot - (SHOTS - 1) / 2) * DOT.apart,
      y: DOT.y,
    });
  }
  return paper;
}

function coverPage(): Paper {
  const paper = blank(255);
  inkLetters(paper, arrowUp(84), { x: BOOTH.width / 2, y: 104 });
  write(paper, 'Gledajte u objektiv', box(116, 130), 44);
  write(paper, 'Foto kabina', box(250, 250), MOST);
  write(paper, 'Ovde piše šta radite. Četiri slike u rundi.', box(510, 114), 26);
  return paper;
}

const CHEERS = ['Bravo!', 'Sjajno!', 'To je to!', 'Aplauz!', 'Odlično!'];

/** White on black: everyone sees from afar that this is not a shot. */
function roundEndPage(round: number, rounds: number): Paper {
  const paper = blank(0);
  const isLast = round === rounds - 1;
  write(paper, CHEERS[round % CHEERS.length] ?? '', box(60, 240), MOST, 255);
  write(paper, `Runda ${round + 1} od ${rounds}`, box(320, 90), 52, 255);
  write(
    paper,
    isLast ? 'To je bila poslednja' : `Predah, pa runda ${round + 2}`,
    box(440, 140),
    40,
    170,
  );
  return paper;
}

function endPage(): Paper {
  const paper = blank(255);
  write(paper, 'Kraj!', box(70, 220), MOST);
  write(paper, 'Hvala, bili ste sjajni', box(310, 150), 52);
  write(paper, 'Slike stižu', box(490, 100), 40, 85);
  return paper;
}

/** One page as a picture, in the four greys of the paper. */
export function drawBoothPage(page: BoothPage): Paper {
  if (page.kind === 'cover') return coverPage();
  if (page.kind === 'shot') return shotPage(page.prompt, page.shot);
  if (page.kind === 'round-end') return roundEndPage(page.round, page.rounds);
  return endPage();
}
