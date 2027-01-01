import { drawable, layLetters } from '@/utils/letters';

import {
  BOOTH,
  boothBook,
  type BoothPage,
  drawBoothPage,
  fitPrompt,
  ROUNDS,
  samplePage,
  SHOTS,
} from './booth';
import { type BoothKind, boothPrompts } from './booth-prompts';
import { fitWords } from './words';

/** Numbers that look random and are the same for the same seed. */
function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

const silly: readonly BoothKind[] = ['pose', 'point', 'face'];
const all = Object.values(boothPrompts).flat();
const kindOf = (prompt: string) => silly.find((kind) => boothPrompts[kind].includes(prompt));
type Shot = Extract<BoothPage, { kind: 'shot' }>;
const shotsOf = (pages: readonly BoothPage[]) =>
  pages.filter((page): page is Shot => page.kind === 'shot');

describe('the prompts', () => {
  it('are many, and none comes twice', () => {
    expect(silly.flatMap((kind) => boothPrompts[kind]).length).toBeGreaterThanOrEqual(75);
    for (const kind of silly) {
      // Two of a kind in every round of the longest book.
      expect(boothPrompts[kind].length).toBeGreaterThanOrEqual(ROUNDS.max * 2);
    }
    expect(boothPrompts.serious.length).toBeGreaterThanOrEqual(ROUNDS.max);
    expect(new Set(all.map(drawable)).size).toBe(all.length);
  });

  it.each(all)('"%s" is read from across the table', (prompt) => {
    const words = prompt.split(' ');
    expect(words.length).toBeGreaterThanOrEqual(1);
    expect(words.length).toBeLessThanOrEqual(5);
    // Every sign has a drawing.
    expect(drawable(prompt)).toBe(prompt.toLocaleUpperCase('sr-Latn'));
    const { size, lines } = fitPrompt(prompt);
    expect(size).toBeGreaterThanOrEqual(64);
    // Broken only between words, and no line wider than the page.
    expect(lines.map(({ text }) => text).join(' ')).toBe(drawable(prompt));
    for (const { text } of lines) {
      expect(layLetters(text, size).width).toBeLessThanOrEqual(BOOTH.width - 24);
    }
  });

  it('are mostly as large as a page of short words allows', () => {
    const sizes = all.map((prompt) => fitPrompt(prompt).size).sort((a, b) => a - b);
    expect(sizes[sizes.length >> 1]).toBeGreaterThanOrEqual(80);
    expect(sizes.filter((size) => size >= 90).length).toBeGreaterThanOrEqual(all.length / 5);
  });
});

describe('fitWords', () => {
  it('takes the largest capitals that fit, and breaks only between words', () => {
    const one = fitWords('Svi', { width: 456, height: 504 }, 150);
    expect(one).toMatchObject({ size: 150, lines: [{ text: 'SVI' }] });
    const narrow = fitWords('Svi love muvu', { width: 200, height: 504 }, 150);
    expect(narrow.lines.map(({ text }) => text)).toEqual(['SVI', 'LOVE', 'MUVU']);
    for (const { text } of narrow.lines) {
      expect(layLetters(text, narrow.size).width).toBeLessThanOrEqual(200);
    }
    // A low box has one line, as small as it must be.
    const low = fitWords('Svi love muvu', { width: 456, height: 50 }, 150);
    expect(low.lines).toHaveLength(1);
    expect(low.size).toBeLessThan(50);
  });
});

describe('boothBook', () => {
  it.each([ROUNDS.min, 7, ROUNDS.max])('has %d rounds of four shots, in order', (rounds) => {
    const pages = boothBook(rounds, dice(rounds));
    const round = ['shot', 'shot', 'shot', 'shot', 'round-end'];
    expect(pages.map(({ kind }) => kind)).toEqual([
      'cover',
      ...Array.from({ length: rounds }, () => round).flat(),
      'end',
    ]);
    const shots = shotsOf(pages);
    expect(shots.map(({ round: at, shot }) => [at, shot])).toEqual(
      Array.from({ length: rounds * SHOTS }, (_, i) => [Math.floor(i / SHOTS), i % SHOTS]),
    );
    expect(new Set(shots.map(({ prompt }) => prompt)).size).toBe(shots.length);
    for (const { shot, prompt } of shots) {
      // The fourth is the serious one, and only the fourth.
      expect(boothPrompts.serious.includes(prompt)).toBe(shot === SHOTS - 1);
    }
    const ends = pages.filter((page) => page.kind === 'round-end');
    expect(ends.at(-1)).toEqual({ kind: 'round-end', round: rounds - 1, rounds });
  });

  it('is the same book for the same roll, and another one for another', () => {
    expect(boothBook(6, dice(1))).toEqual(boothBook(6, dice(1)));
    expect(boothBook(6, dice(1))).not.toEqual(boothBook(6, dice(2)));
  });

  it('mixes the kinds differently from round to round, never three of one', () => {
    const mixes = new Set<string>();
    for (let seed = 1; seed <= 20; seed += 1) {
      const shots = shotsOf(boothBook(ROUNDS.max, dice(seed)));
      for (let round = 0; round < ROUNDS.max; round += 1) {
        const kinds = shots
          .filter((shot) => shot.round === round && shot.shot < SHOTS - 1)
          .map(({ prompt }) => kindOf(prompt));
        expect(new Set(kinds).size).toBeGreaterThanOrEqual(2);
        mixes.add(kinds.join());
      }
    }
    // All three, and one of them twice.
    expect([...mixes].some((mix) => new Set(mix.split(',')).size === 3)).toBe(true);
    expect([...mixes].some((mix) => new Set(mix.split(',')).size === 2)).toBe(true);
    expect(mixes.size).toBeGreaterThan(6);
  });

  it('keeps to the rounds a book can have', () => {
    expect(shotsOf(boothBook(1, dice(1)))).toHaveLength(ROUNDS.min * SHOTS);
    expect(shotsOf(boothBook(99, dice(1)))).toHaveLength(ROUNDS.max * SHOTS);
  });
});

describe('samplePage', () => {
  it('shows the cover, then shots with a serious one every fourth', () => {
    expect(samplePage(0, dice(1))).toEqual({ kind: 'cover' });
    for (let turn = 1; turn <= 8; turn += 1) {
      const page = samplePage(turn, dice(turn));
      expect(page).toMatchObject({ kind: 'shot', shot: (turn - 1) % SHOTS });
      const prompt = page.kind === 'shot' ? page.prompt : '';
      expect(boothPrompts.serious.includes(prompt)).toBe(turn % SHOTS === 0);
      expect(all).toContain(prompt);
    }
  });
});

describe('drawBoothPage', () => {
  const at = ({ grey }: { grey: Uint8Array }, x: number, y: number) => grey[y * BOOTH.width + x];
  const dark = ({ grey }: { grey: Uint8Array }) =>
    grey.filter((tone) => tone === 0).length / grey.length;

  it('draws a shot: the arrow to the lens, the words, and the dot of this shot filled', () => {
    const page = drawBoothPage({ kind: 'shot', round: 0, shot: 1, prompt: 'Svi love istu muvu' });
    expect(page).toMatchObject(BOOTH);
    expect(page.grey).toHaveLength(BOOTH.width * BOOTH.height);
    expect([0, 85, 170, 255]).toEqual(expect.arrayContaining([...new Set(page.grey)]));
    // The stem of the arrow, in the middle at the top.
    expect(at(page, 240, 40)).toBe(0);
    expect(at(page, 40, 40)).toBe(255);
    // Four dots, 52 apart around the middle.
    expect([162, 214, 266, 318].map((x) => at(page, x, 604))).toEqual([255, 0, 255, 255]);
    expect([162, 214, 266, 318].map((x) => at(page, x - 14, 604))).toEqual([0, 0, 0, 0]);
    expect(dark(page)).toBeGreaterThan(0.15);
    // Nothing touches the edge of the paper.
    for (let y = 0; y < BOOTH.height; y += 1) {
      expect(at(page, 2, y)).toBe(255);
      expect(at(page, BOOTH.width - 3, y)).toBe(255);
    }
  });

  it('draws the other pages so that nobody takes them for a shot', () => {
    const cover = drawBoothPage({ kind: 'cover' });
    const pause = drawBoothPage({ kind: 'round-end', round: 1, rounds: 5 });
    const last = drawBoothPage({ kind: 'round-end', round: 4, rounds: 5 });
    const end = drawBoothPage({ kind: 'end' });
    expect(dark(cover)).toBeGreaterThan(0.1);
    expect(dark(pause)).toBeGreaterThan(0.7);
    expect(pause.grey).not.toEqual(last.grey);
    expect(end.grey).not.toEqual(cover.grey);
    expect(dark(end)).toBeLessThan(0.5);
  });
});
