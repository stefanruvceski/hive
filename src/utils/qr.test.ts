import { darkRuns, gridPath, qrGrid } from './qr';

describe('qrGrid', () => {
  it('is square, with the three corner marks', () => {
    const grid = qrGrid('https://example.com');
    if (!grid) throw new Error('no code');
    const { size, cells } = grid;
    expect(cells).toHaveLength(size * size);
    const mark = [true, true, true, true, true, true, true];
    expect(cells.slice(0, 7)).toEqual(mark);
    expect(cells.slice(size - 7, size)).toEqual(mark);
    expect(cells.slice(size * (size - 1), size * (size - 1) + 7)).toEqual(mark);
  });

  it('is null for nothing and for more than a code can hold', () => {
    expect(qrGrid('')).toBeNull();
    expect(qrGrid('x'.repeat(3000))).toBeNull();
  });
});

it('finds runs of dark cells, also at the end', () => {
  expect(darkRuns([true, true, false, true])).toEqual([
    [0, 2],
    [3, 1],
  ]);
  expect(darkRuns([false])).toEqual([]);
});

it('draws every row in its place, inside the quiet zone', () => {
  expect(gridPath({ size: 2, cells: [true, true, false, true] }, 4)).toBe(
    'M4 4h2v1h-2zM5 5h1v1h-1z',
  );
});
