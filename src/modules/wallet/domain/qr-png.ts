import { zlibSync } from 'fflate';

import { encode } from './barcodes';

// A receipt's QR code as a PNG file (pure, unit tested): the matrix comes from the same encoder
// the cards use (barcodes.ts), the PNG is written here as an 8-bit grayscale image so no canvas or
// native code is needed.

export type QrPngOptions = {
  /** Pixels per module. */
  scale?: number;
  /** Quiet zone around the code, in modules (the standard asks for 4). */
  margin?: number;
};

const signature = [137, 80, 78, 71, 13, 10, 26, 10];

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = (crcTable[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Length, type, data and CRC of one PNG chunk. */
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

/** The QR code of `text` (error correction M) as PNG bytes: black modules on white. */
export function qrPng(text: string, { scale = 8, margin = 4 }: QrPngOptions = {}): Uint8Array {
  const qr = encode(text, 'QR_CODE');
  if (qr?.kind !== 'grid') throw new Error('This text cannot be drawn as a QR code.');
  const modules = qr.size;
  const size = (modules + 2 * margin) * scale;

  const header = new Uint8Array(13);
  const h = new DataView(header.buffer);
  h.setUint32(0, size);
  h.setUint32(4, size);
  header[8] = 8; // bit depth
  header[9] = 0; // grayscale

  const stride = size + 1; // filter byte (0 = none) + one byte per pixel
  const raw = new Uint8Array(stride * size).fill(255);
  for (let y = 0; y < size; y++) raw[y * stride] = 0;
  // One pixel row per row of modules, copied down `scale` times.
  for (let row = 0; row < modules; row++) {
    const top = (margin + row) * scale * stride;
    for (let col = 0; col < modules; col++) {
      if (!qr.cells[row * modules + col]) continue;
      const left = top + 1 + (margin + col) * scale;
      raw.fill(0, left, left + scale);
    }
    for (let copy = 1; copy < scale; copy++) raw.copyWithin(top + copy * stride, top, top + stride);
  }

  return concat([
    Uint8Array.from(signature),
    chunk('IHDR', header),
    // Level 1: a QR image is long runs of two colors, so it shrinks almost as well, many times faster.
    chunk('IDAT', zlibSync(raw, { level: 1 })),
    chunk('IEND', new Uint8Array(0)),
  ]);
}
