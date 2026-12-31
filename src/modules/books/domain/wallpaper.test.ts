import { createHash } from 'node:crypto';

import { decodePng } from './png';
import { fromBase64 } from './testing/bytes';
import { sample } from './testing/wallpaper-sample';
import { assemble, dither, makeWallpaper, SCREEN, shrink } from './wallpaper';

const PIXELS = SCREEN.width * SCREEN.height;
const PAGE = { start: 256, end: 256 + PIXELS / 4 };
const pictureOf = (grey: Uint8Array, alpha: Uint8Array | null = null) => ({
  ...SCREEN,
  grey,
  alpha,
});

/** White, with the first eight pixels black. */
const corner = new Uint8Array(PIXELS).fill(255).fill(0, 0, 8);

it('is, byte for byte, what BOOX makes of the same picture', () => {
  const own = makeWallpaper(pictureOf(corner), sample.digest, sample.id);
  const file = assemble({
    page: own.slice(PAGE.start, PAGE.end),
    // BOOX makes the small copies its own way; with its copies the rest must be the same.
    cover: new Uint8Array(132 * 220).fill(255),
    thumb: fromBase64(sample.thumb),
    digest: sample.digest,
    id: sample.id,
  });
  expect(createHash('sha256').update(file).digest('hex')).toBe(sample.sha256);
});

it('says where its parts are, whatever size the small pictures have', () => {
  const noisy = Uint8Array.from({ length: PIXELS }, (_, at) => (at * 7919) & 0xff);
  const file = makeWallpaper(pictureOf(noisy), sample.digest, sample.id);
  const view = new DataView(file.buffer);
  expect(view.getUint32(72, true)).toBe(file.length);
  const covers = view.getUint32(56, true);
  for (let index = 1; index < 4; index += 1) {
    const at = view.getUint32(covers + index * 8, true);
    const size = view.getUint32(at + 64, true);
    expect(at % 8).toBe(0);
    expect(decodePng(file.slice(at + 68, at + 68 + size)).grey).toEqual(noisy);
  }
  expect(covers + 32).toBe(view.getUint32(48, true));
});

it('puts the first pixel in the highest bits, and marks what is see-through', () => {
  const grey = new Uint8Array(PIXELS).fill(255);
  grey[0] = 0;
  const alpha = new Uint8Array(PIXELS).fill(255);
  alpha[5] = 0;
  const file = makeWallpaper(pictureOf(grey, alpha), sample.digest, sample.id);
  expect([...file.slice(256, 258)]).toEqual([0b01111111, 0b11001111]);
});

it('shows grey as a mix of black and white', () => {
  const white = dither(new Uint8Array(100 * 100).fill(64), 100, 100).reduce(
    (sum, one) => sum + one,
    0,
  );
  expect(white / 10_000).toBeCloseTo(0.25, 1);
  expect(dither(new Uint8Array(4).fill(255), 2, 2)).toEqual(Uint8Array.of(1, 1, 1, 1));
  expect(shrink(new Uint8Array(PIXELS).fill(9), SCREEN, { width: 132, height: 220 })).toEqual(
    new Uint8Array(132 * 220).fill(9),
  );
});

it('takes only a picture of the screen’s size, and only a real digest and id', () => {
  const picture = pictureOf(corner);
  expect(() => makeWallpaper({ ...picture, width: 100 }, sample.digest, sample.id)).toThrow('size');
  expect(() => makeWallpaper(picture, 'x', sample.id)).toThrow('digest');
  expect(() => makeWallpaper(picture, sample.digest, 'x')).toThrow('id');
});
