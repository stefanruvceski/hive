// A PNG as grey pixels. The phone hands over a finished picture as a PNG; Hermes has no way to
// look into one. Only what the phone itself writes: 8 bits, not interlaced. Pure; tested in png.test.ts.
import { unzlibSync } from 'fflate';

import { BookError } from './problems';

export type GreyPicture = {
  width: number;
  height: number;
  /** 0 black … 255 white, one byte for each pixel, row by row. */
  grey: Uint8Array;
  /** 0 see-through … 255 solid; null when all of it is solid. */
  alpha: Uint8Array | null;
};

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** Bytes a pixel, by the PNG's color type. */
const channels: Readonly<Record<number, number>> = { 0: 1, 2: 3, 4: 2, 6: 4 };
const MAX_SIDE = 4096;

const viewOf = (bytes: Uint8Array) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

function paeth(left: number, up: number, corner: number): number {
  const guess = left + up - corner;
  const byLeft = Math.abs(guess - left);
  const byUp = Math.abs(guess - up);
  const byCorner = Math.abs(guess - corner);
  if (byLeft <= byUp && byLeft <= byCorner) return left;
  return byUp <= byCorner ? up : corner;
}

/** Undoes what each row was changed with to pack better, in place. */
function unfilter(rows: Uint8Array, stride: number, height: number, step: number) {
  for (let y = 0; y < height; y += 1) {
    const start = y * (stride + 1) + 1;
    const above = start - stride - 1;
    const filter = rows[start - 1] ?? 0;
    if (filter > 4) throw new BookError('damaged');
    if (filter === 0) continue;
    for (let x = 0; x < stride; x += 1) {
      const left = x >= step ? (rows[start + x - step] ?? 0) : 0;
      const up = y > 0 ? (rows[above + x] ?? 0) : 0;
      const corner = x >= step && y > 0 ? (rows[above + x - step] ?? 0) : 0;
      const add =
        filter === 1
          ? left
          : filter === 2
            ? up
            : filter === 3
              ? (left + up) >> 1
              : paeth(left, up, corner);
      rows[start + x] = ((rows[start + x] ?? 0) + add) & 0xff;
    }
  }
}

export function decodePng(bytes: Uint8Array): GreyPicture {
  if (!SIGNATURE.every((byte, at) => bytes[at] === byte) || bytes.length < 33) {
    throw new BookError('damaged');
  }
  const view = viewOf(bytes);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  const step = channels[bytes[25] ?? -1];
  if (!step || bytes[24] !== 8 || bytes[28] !== 0 || width < 1 || height < 1) {
    throw new BookError('unknown');
  }
  if (width > MAX_SIDE || height > MAX_SIDE) throw new BookError('too-large');

  const pieces: Uint8Array[] = [];
  for (let at = 8; at + 12 <= bytes.length;) {
    const length = view.getUint32(at);
    if (at + 12 + length > bytes.length) throw new BookError('damaged');
    // "IDAT"
    if (view.getUint32(at + 4) === 0x49444154) pieces.push(bytes.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const packed = new Uint8Array(pieces.reduce((sum, piece) => sum + piece.length, 0));
  let filled = 0;
  for (const piece of pieces) {
    packed.set(piece, filled);
    filled += piece.length;
  }

  const stride = width * step;
  let rows: Uint8Array;
  try {
    rows = unzlibSync(packed, { out: new Uint8Array((stride + 1) * height) });
  } catch {
    throw new BookError('damaged');
  }
  if (packed.length === 0 || rows.length !== (stride + 1) * height) throw new BookError('damaged');
  unfilter(rows, stride, height, step);

  const grey = new Uint8Array(width * height);
  const alpha = step === 2 || step === 4 ? new Uint8Array(width * height) : null;
  let solid = true;
  for (let y = 0; y < height; y += 1) {
    let from = y * (stride + 1) + 1;
    for (let at = y * width; at < (y + 1) * width; at += 1, from += step) {
      const first = rows[from] ?? 0;
      // How bright each color looks (Rec. 601), in whole numbers.
      grey[at] =
        step >= 3
          ? (first * 77 + (rows[from + 1] ?? 0) * 150 + (rows[from + 2] ?? 0) * 29) >> 8
          : first;
      if (alpha) {
        const value = rows[from + step - 1] ?? 0;
        alpha[at] = value;
        if (value < 255) solid = false;
      }
    }
  }
  return { width, height, grey, alpha: solid ? null : alpha };
}
