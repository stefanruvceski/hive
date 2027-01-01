// The suspects in a row for the cover of a murder mystery. Pure; tested in line-up.test.ts.
import { GHOST, type Grey } from './ghost';

/** The same picture in another size: each new point is the middle of what it stands for. */
export function resized(from: Grey, width: number, height: number): Grey {
  const grey = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const top = Math.floor((y * from.height) / height);
    const bottom = Math.max(top + 1, Math.floor(((y + 1) * from.height) / height));
    for (let x = 0; x < width; x += 1) {
      const left = Math.floor((x * from.width) / width);
      const right = Math.max(left + 1, Math.floor(((x + 1) * from.width) / width));
      let sum = 0;
      for (let row = top; row < bottom; row += 1) {
        for (let column = left; column < right; column += 1) {
          sum += from.grey[row * from.width + column] ?? 0;
        }
      }
      grey[y * width + x] = sum / ((bottom - top) * (right - left));
    }
  }
  return { width, height, grey };
}

/** The black line around each face. */
const LINE = 4;

/** All faces on one page, two or three in a row, on black. */
export function lineUp(
  faces: readonly Grey[],
  { width, height }: { width: number; height: number } = GHOST,
): Grey {
  const grey = new Uint8Array(width * height);
  const columns = faces.length <= 4 ? 2 : 3;
  const cell = { width: Math.floor(width / columns), height: Math.floor(width / columns / 0.75) };
  const rows = Math.ceil(faces.length / columns);
  const top = Math.max(0, Math.floor((height - rows * cell.height) / 2));
  faces.forEach((face, index) => {
    const row = Math.floor(index / columns);
    const inRow = Math.min(columns, faces.length - row * columns);
    const left = Math.floor((width - inRow * cell.width) / 2) + (index % columns) * cell.width;
    const small = resized(face, cell.width - 2 * LINE, cell.height - 2 * LINE);
    for (let y = 0; y < small.height; y += 1) {
      const from = y * small.width;
      const to = (top + row * cell.height + LINE + y) * width + left + LINE;
      grey.set(small.grey.subarray(from, from + small.width), to);
    }
  });
  return { width, height, grey };
}
