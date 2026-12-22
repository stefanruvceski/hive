import { tileColumns } from './grid';

/** What the layout engine adds up for one row, in 32-bit floats like Yoga. */
const rowWidth = (columns: number, tile: number, gap: number) => {
  let sum = 0;
  for (let i = 0; i < columns; i += 1) sum = Math.fround(sum + tile + (i > 0 ? gap : 0));
  return sum;
};

describe('tileColumns', () => {
  // Window widths of real phones; Customize's section leaves 66 less (margins and padding).
  it.each([375, 384, 390, 392.727, 393, 402, 411.4286, 412, 414, 428, 430, 440])(
    'fits four card icons in a row on a %s wide window',
    (window) => {
      const width = window - 66;
      const { columns, gap } = tileColumns({ width, tile: 65, minGap: 13, max: 4 });
      expect(columns).toBe(4);
      expect(rowWidth(columns, 65, gap)).toBeLessThanOrEqual(Math.fround(width));
      // Rounding down costs the row less than a pixel.
      expect(width - rowWidth(columns, 65, gap)).toBeLessThan(0.1);
    },
  );

  it.each([
    ['three on a 320 dp phone', 254, 3],
    ['one when nothing else fits', 60, 1],
    ['never more than asked for', 2000, 4],
  ])('%s', (_name, width, columns) => {
    expect(tileColumns({ width, tile: 65, minGap: 13, max: 4 }).columns).toBe(columns);
  });
});
