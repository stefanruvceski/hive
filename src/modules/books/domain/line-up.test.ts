import type { Grey } from './ghost';
import { lineUp, resized } from './line-up';

const flat = (value: number): Grey => ({
  width: 48,
  height: 64,
  grey: new Uint8Array(48 * 64).fill(value),
});

it('makes a picture smaller by the middle of its points, and larger', () => {
  const picture = { width: 4, height: 2, grey: Uint8Array.of(0, 100, 10, 30, 100, 200, 20, 20) };
  expect([...resized(picture, 2, 1).grey]).toEqual([100, 20]);
  expect([...resized({ width: 1, height: 1, grey: Uint8Array.of(7) }, 2, 2).grey]).toEqual([
    7, 7, 7, 7,
  ]);
});

describe('the line-up', () => {
  const page = { width: 120, height: 160 };
  const at = ({ grey, width }: Grey, x: number, y: number) => grey[y * width + x];

  it('fills the page with four faces, a black line around each', () => {
    const picture = lineUp([flat(50), flat(100), flat(150), flat(200)], page);
    expect(picture).toMatchObject(page);
    expect([at(picture, 30, 40), at(picture, 90, 40)]).toEqual([50, 100]);
    expect([at(picture, 30, 120), at(picture, 90, 120)]).toEqual([150, 200]);
    expect([at(picture, 0, 0), at(picture, 60, 80)]).toEqual([0, 0]);
  });

  it('puts three in a row when there are more, the last row in the middle', () => {
    const picture = lineUp(
      [1, 2, 3, 4, 5].map((value) => flat(value * 40)),
      page,
    );
    expect([20, 60, 100].map((x) => at(picture, x, 55))).toEqual([40, 80, 120]);
    expect([40, 80].map((x) => at(picture, x, 105))).toEqual([160, 200]);
    expect([at(picture, 60, 5), at(picture, 60, 155), at(picture, 8, 105)]).toEqual([0, 0, 0]);
  });
});
