import { unzlibSync } from 'fflate';

import { encodeGreyPng } from './grey-png';

it('writes the size and every row', () => {
  const png = encodeGreyPng(3, 2, Uint8Array.of(0, 85, 170, 255, 1, 2));
  const view = new DataView(png.buffer);
  expect([...png.subarray(1, 4)].map((code) => String.fromCharCode(code)).join('')).toBe('PNG');
  expect([view.getUint32(16), view.getUint32(20)]).toEqual([3, 2]);
  // 8 bits, grey.
  expect([png[24], png[25]]).toEqual([8, 0]);
  const length = view.getUint32(33);
  // Each row has its filter (none) in front.
  expect([...unzlibSync(png.subarray(41, 41 + length))]).toEqual([0, 0, 85, 170, 0, 255, 1, 2]);
});
