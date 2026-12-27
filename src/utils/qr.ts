// QR codes to draw on the screen (pure): the cells of a code, and dark cells as one path.
import { create } from 'qrcode/lib/core/qrcode';

/** `size` x `size` cells, row by row, `true` = dark, no quiet zone. */
export type QrGrid = { size: number; cells: boolean[] };

/** The code of `text` (error correction M); null when it can't be drawn, e.g. it is too long. */
export function qrGrid(text: string): QrGrid | null {
  if (text === '') return null;
  try {
    const { size, data } = create(text, { errorCorrectionLevel: 'M' }).modules;
    return { size, cells: Array.from(data, (cell) => cell === 1) };
  } catch {
    return null;
  }
}

/** Runs of dark cells as [start, length] pairs. */
export function darkRuns(cells: readonly boolean[]): [number, number][] {
  const out: [number, number][] = [];
  let start = -1;
  cells.forEach((dark, i) => {
    if (dark && start < 0) start = i;
    if (!dark && start >= 0) {
      out.push([start, i - start]);
      start = -1;
    }
  });
  if (start >= 0) out.push([start, cells.length - start]);
  return out;
}

/** A filled w×h box at (x, y) as path commands. */
export const boxPath = (x: number, y: number, w: number, h: number) =>
  `M${x} ${y}h${w}v${h}h${-w}z`;

/** Every dark cell as one path, `quiet` cells in from the edge. */
export function gridPath({ size, cells }: QrGrid, quiet: number): string {
  let d = '';
  for (let row = 0; row < size; row += 1) {
    const line = cells.slice(row * size, (row + 1) * size);
    for (const [x, w] of darkRuns(line)) d += boxPath(x + quiet, row + quiet, w, 1);
  }
  return d;
}
