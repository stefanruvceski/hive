// Writes grey pixels as a PNG, for a picture made in JavaScript: a page for an e-reader. Pure; tested in
// grey-png.test.ts.
import { zlibSync } from 'fflate';

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const viewOf = (bytes: Uint8Array) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

let crcTable: Uint32Array | null = null;
function crc(bytes: Uint8Array): number {
  crcTable ??= Uint32Array.from({ length: 256 }, (_, start) => {
    let value = start;
    for (let bit = 0; bit < 8; bit += 1)
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    return value;
  });
  let value = 0xffffffff;
  for (const byte of bytes) value = (crcTable[(value ^ byte) & 0xff] ?? 0) ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}

function chunk(name: string, data: Uint8Array): Uint8Array {
  const all = new Uint8Array(12 + data.length);
  const view = viewOf(all);
  view.setUint32(0, data.length);
  for (let at = 0; at < 4; at += 1) all[4 + at] = name.charCodeAt(at);
  all.set(data, 8);
  view.setUint32(8 + data.length, crc(all.subarray(4, 8 + data.length)));
  return all;
}

/**
 * A grey PNG, 8 bits. `level` 1 packs it in half the time and a little less tightly: for many pictures
 * one after the other, each of which holds up the app.
 */
export function encodeGreyPng(
  width: number,
  height: number,
  grey: Uint8Array,
  level: 1 | 6 = 6,
): Uint8Array {
  const about = new Uint8Array(13);
  const view = viewOf(about);
  view.setUint32(0, width);
  view.setUint32(4, height);
  about[8] = 8;
  const rows = new Uint8Array((width + 1) * height);
  for (let y = 0; y < height; y += 1) {
    rows.set(grey.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);
  }
  const pieces = [
    Uint8Array.from(SIGNATURE),
    chunk('IHDR', about),
    chunk('IDAT', zlibSync(rows, { level })),
    chunk('IEND', new Uint8Array()),
  ];
  const all = new Uint8Array(pieces.reduce((sum, piece) => sum + piece.length, 0));
  let at = 0;
  for (const piece of pieces) {
    all.set(piece, at);
    at += piece.length;
  }
  return all;
}
