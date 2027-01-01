import { zlibSync } from 'fflate';

import { encodeGreyPng } from '@/utils/grey-png';

import { decodePng } from './png';
import { joined } from './testing/bytes';

/** A PNG with the given rows, each with its filter in front. The checksums are not looked at. */
function pngOf(
  width: number,
  height: number,
  type: number,
  rows: number[],
  more = { depth: 8, interlace: 0 },
) {
  const chunk = (name: string, data: Uint8Array) => {
    const head = new Uint8Array(8);
    new DataView(head.buffer).setUint32(0, data.length);
    [...name].forEach((letter, at) => (head[4 + at] = letter.charCodeAt(0)));
    return joined([head, data, new Uint8Array(4)]);
  };
  const about = new Uint8Array(13);
  const view = new DataView(about.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  about.set([more.depth, type, 0, 0, more.interlace], 8);
  const data = zlibSync(Uint8Array.from(rows));
  return joined([
    Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
    chunk('IHDR', about),
    // In two pieces, as a phone writes a large one.
    chunk('IDAT', data.subarray(0, 5)),
    chunk('IDAT', data.subarray(5)),
    chunk('IEND', new Uint8Array()),
  ]);
}

it('gives back what it wrote', () => {
  const grey = Uint8Array.from({ length: 12 }, (_, at) => at * 20);
  expect(decodePng(encodeGreyPng(4, 3, grey))).toEqual({ width: 4, height: 3, grey, alpha: null });
});

it('undoes every filter', () => {
  const rows = [
    ...[0, 10, 20, 30],
    ...[1, 10, 10, 10], // left
    ...[2, 5, 5, 5], // up
    ...[3, 10, 10, 10], // mean of both
    ...[4, 1, 1, 1], // the nearest of three
  ];
  expect([...decodePng(pngOf(3, 5, 0, rows)).grey]).toEqual([
    10, 20, 30, 10, 20, 30, 15, 25, 35, 17, 31, 43, 18, 32, 44,
  ]);
});

it('turns colors into how bright they look, and keeps what is see-through', () => {
  const rows = [0, ...[255, 0, 0, 255], ...[0, 255, 0, 255], ...[255, 255, 255, 0]];
  const { grey, alpha } = decodePng(pngOf(3, 1, 6, rows));
  expect([...grey]).toEqual([76, 149, 255]);
  expect([...(alpha ?? [])]).toEqual([255, 255, 0]);
  expect(decodePng(pngOf(1, 1, 6, [0, 9, 9, 9, 255])).alpha).toBeNull();
  expect([...decodePng(pngOf(1, 1, 2, [0, 255, 255, 255])).grey]).toEqual([255]);
});

it.each([
  ['not a PNG', new Uint8Array(40), 'damaged'],
  ['16 bits', pngOf(1, 1, 0, [0, 1], { depth: 16, interlace: 0 }), 'unknown'],
  ['interlaced', pngOf(1, 1, 0, [0, 1], { depth: 8, interlace: 1 }), 'unknown'],
  ['with a palette', pngOf(1, 1, 3, [0, 1]), 'unknown'],
  ['huge', pngOf(100_000, 100_000, 0, [0]), 'too-large'],
  ['an unknown filter', pngOf(1, 1, 0, [9, 1]), 'damaged'],
  ['cut short', pngOf(4, 4, 0, [0, 1]).subarray(0, 50), 'damaged'],
])('refuses one that is %s', (_name, bytes, problem) => {
  expect(() => decodePng(bytes)).toThrow(problem);
});
