// A picture for the reader's screen, in its own format (`.opg`). The layout was read off files that
// booxtiles.com made of test pictures; the test rebuilds one of them byte for byte (docs/decisions/0015).
// Pure; tested in wallpaper.test.ts.
//
// One file holds: a head, the page at 2 bits a pixel, a small grey copy for the gallery, three PNGs,
// and a few words about it. Everything has a fixed size but the PNGs, so the parts that never change
// are kept as they are, and only the numbers that depend on the PNGs are filled in.
import { encodeGreyPng } from '@/utils/grey-png';

import type { GreyPicture } from './png';

/** The reader's screen. */
export const SCREEN = { width: 480, height: 800 } as const;
const COVER = { width: 132, height: 220 } as const;

const HEAD =
  '240000000000000000001a002c0008000600240005000c00000000000000140000001c001a00000000030003424c' +
  '414700000000800100000000000020000000387801000800000000000000';
const PAGE_ABOUT =
  '1c000000000016001c0008000c0010001400040005000000060007001600000001010102e0010000200300007800' +
  '000000010000007701000078010038000000';
const COVER_ABOUT =
  '1c000000000016001a0006000c00070008001000140009000a000b00160000000000020101010401140000008400' +
  '0000dc0000000000060008000400060000000400000070710000';
const THUMB_ABOUT =
  '1c00000000001600160004000800050000000c001000000006000700160000000201040114000000e00100002003' +
  '000000000600080004000600000004000000';
const BOOK_ABOUT =
  '0c00000000000600080004000600000004000000060000001c010000d00000009c00000068000000340000000400' +
  '000004ffffff100000000400000001000000330000001300000065787465726e616c2d636f7665722d74696e7900' +
  '30ffffff100000000400000001000000320000001400000065787465726e616c2d636f7665722d736d616c6c0000' +
  '000060ffffff100000000400000001000000310000001500000065787465726e616c2d636f7665722d6d6964646c' +
  '6500000090ffffff100000000400000001000000300000001500000065787465726e616c2d636f7665722d6f7269' +
  '67696e000000c0ffffff300000000400000020000000303030303030303030303030303030303030303030303030' +
  '303030303030303000000000060000006d643573756d000008000c0004000800080000003c000000040000002d00' +
  '00003030303030303030303030303030303030303030303030303030303030303030303030303030303030303030' +
  '3000000006000000626f6f6b49640000';

/** Where the changing numbers are, from the start of the part they are in. */
const HEAD_BOOK_AT = 48;
const HEAD_COVERS_AT = 56;
const HEAD_SIZE_AT = 72;
const BOOK_DIGEST_AT = 252;
const BOOK_ID_AT = 324;

const PAGE_AT = 256;
const THUMBS = 3;

const fromHex = (hex: string) =>
  Uint8Array.from({ length: hex.length / 2 }, (_, at) =>
    parseInt(hex.slice(at * 2, at * 2 + 2), 16),
  );

/**
 * Black and white, with the error of each pixel passed on to its neighbours (Floyd–Steinberg), so
 * greys show as fine patterns. 1 is white.
 */
export function dither(grey: Uint8Array, width: number, height: number): Uint8Array {
  const out = new Uint8Array(width * height);
  // Two rows of errors, one pixel wider on both sides.
  let here = new Float32Array(width + 2);
  let below = new Float32Array(width + 2);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const value = (grey[y * width + x] ?? 0) + (here[x + 1] ?? 0);
      const white = value >= 128;
      if (white) out[y * width + x] = 1;
      const error = value - (white ? 255 : 0);
      here[x + 2] = (here[x + 2] ?? 0) + (error * 7) / 16;
      below[x] = (below[x] ?? 0) + (error * 3) / 16;
      below[x + 1] = (below[x + 1] ?? 0) + (error * 5) / 16;
      below[x + 2] = (below[x + 2] ?? 0) + error / 16;
    }
    [here, below] = [below, here.fill(0)];
  }
  return out;
}

/** Two bits a pixel, the first pixel in the highest: whether it is white, and whether it is solid. */
function packPage({ grey, alpha, width, height }: GreyPicture): Uint8Array {
  const white = dither(grey, width, height);
  const page = new Uint8Array((width * height) / 4);
  for (let at = 0; at < white.length; at += 1) {
    const solid = !alpha || (alpha[at] ?? 0) >= 128;
    const bits = solid ? ((white[at] ?? 0) << 1) | 1 : 0;
    page[at >> 2] = (page[at >> 2] ?? 0) | (bits << (6 - (at & 3) * 2));
  }
  return page;
}

/** Each pixel is the mean of the ones it stands for. */
export function shrink(grey: Uint8Array, from: typeof SCREEN, to: typeof COVER): Uint8Array {
  const out = new Uint8Array(to.width * to.height);
  for (let y = 0; y < to.height; y += 1) {
    const top = Math.floor((y * from.height) / to.height);
    const bottom = Math.max(top + 1, Math.floor(((y + 1) * from.height) / to.height));
    for (let x = 0; x < to.width; x += 1) {
      const left = Math.floor((x * from.width) / to.width);
      const right = Math.max(left + 1, Math.floor(((x + 1) * from.width) / to.width));
      let sum = 0;
      for (let row = top; row < bottom; row += 1) {
        for (let at = row * from.width + left; at < row * from.width + right; at += 1) {
          sum += grey[at] ?? 0;
        }
      }
      out[y * to.width + x] = Math.round(sum / ((bottom - top) * (right - left)));
    }
  }
  return out;
}

const roundUp = (value: number, step: number) => Math.ceil(value / step) * step;

type Parts = {
  page: Uint8Array;
  cover: Uint8Array;
  thumb: Uint8Array;
  /** MD5 of the picture it was made from, as 32 hex digits. */
  digest: string;
  /** A UUID. */
  id: string;
};

/** Puts the parts in their places. */
export function assemble({ page, cover, thumb, digest, id }: Parts): Uint8Array {
  const pageAbout = fromHex(PAGE_ABOUT);
  const coverAbout = fromHex(COVER_ABOUT);
  const thumbAbout = fromHex(THUMB_ABOUT);
  const book = fromHex(BOOK_ABOUT);
  const coverAt = PAGE_AT + page.length + pageAbout.length;
  const coverSize = coverAbout.length + cover.length;
  // Its own length comes before a PNG. A part ends at a multiple of four and starts at one of eight.
  const thumbSize = roundUp(thumbAbout.length + 4 + thumb.length, 4);
  const thumbStep = roundUp(thumbSize, 8);
  const coversAt = coverAt + coverSize + THUMBS * thumbStep;
  const bookAt = coversAt + (1 + THUMBS) * 8;

  const all = new Uint8Array(bookAt + book.length);
  const view = new DataView(all.buffer);
  all.set(fromHex(HEAD));
  view.setUint32(HEAD_BOOK_AT, bookAt, true);
  view.setUint32(HEAD_COVERS_AT, coversAt, true);
  view.setUint32(HEAD_SIZE_AT, all.length, true);
  all.set(page, PAGE_AT);
  all.set(pageAbout, PAGE_AT + page.length);
  all.set(coverAbout, coverAt);
  all.set(cover, coverAt + coverAbout.length);
  view.setUint32(coversAt, coverAt, true);
  view.setUint32(coversAt + 4, coverSize, true);
  for (let index = 0; index < THUMBS; index += 1) {
    const at = coverAt + coverSize + index * thumbStep;
    all.set(thumbAbout, at);
    view.setUint32(at + thumbAbout.length, thumb.length, true);
    all.set(thumb, at + thumbAbout.length + 4);
    view.setUint32(coversAt + (index + 1) * 8, at, true);
    view.setUint32(coversAt + (index + 1) * 8 + 4, thumbSize, true);
  }
  const letters = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0));
  book.set(letters(digest), BOOK_DIGEST_AT);
  book.set(letters(`urn:uuid:${id}`), BOOK_ID_AT);
  all.set(book, bookAt);
  return all;
}

const DIGEST = /^[\da-f]{32}$/;
const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/;

/** `picture` is exactly as large as the screen. */
export function makeWallpaper(picture: GreyPicture, digest: string, id: string): Uint8Array {
  const { width, height, grey } = picture;
  if (width !== SCREEN.width || height !== SCREEN.height) throw new Error('Not the screen’s size');
  if (!DIGEST.test(digest) || !UUID.test(id)) throw new Error('Not a digest or an id');
  return assemble({
    page: packPage(picture),
    cover: shrink(grey, SCREEN, COVER),
    thumb: encodeGreyPng(width, height, grey),
    digest,
    id,
  });
}
