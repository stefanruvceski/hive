import { clouds, GHOST_PAGES, ghostPages, stretched, toFourGreys } from './ghost';

const WIDTH = 120;
const HEIGHT = 160;
/** A dark face in the middle of a light room. */
const photo = {
  width: WIDTH,
  height: HEIGHT,
  grey: Uint8Array.from({ length: WIDTH * HEIGHT }, (_, i) => {
    const x = (i % WIDTH) / WIDTH - 0.5;
    const y = Math.floor(i / WIDTH) / HEIGHT - 0.42;
    return Math.hypot(x, y) < 0.15 ? 60 : 200;
  }),
};
/** How dark the page is around a point, 0 to 255. */
const around = (grey: Uint8Array, x: number, y: number) => {
  let sum = 0;
  for (let dy = -6; dy < 6; dy += 1) {
    for (let dx = -6; dx < 6; dx += 1) sum += grey[(y + dy) * WIDTH + x + dx] ?? 0;
  }
  return 255 - sum / 144;
};

it('goes from fog to the photo, the face last, in the four greys of the paper', () => {
  const pages = [...ghostPages(photo, 7)].filter((page) => page !== null);
  expect(pages).toHaveLength(GHOST_PAGES);
  for (const { grey } of pages) {
    expect([...new Set(grey)].every((value) => value % 85 === 0)).toBe(true);
  }
  const face = pages.map(({ grey }) => around(grey, 60, 67));
  // Nobody can see it half way, and then it is all there.
  expect(Math.max(...face.slice(0, 5))).toBeLessThan(90);
  expect(face.at(-1)).toBeGreaterThan(230);
  expect(pages.at(-1)?.grey).toEqual(toFourGreys({ ...photo, grey: stretched(photo.grey) }));
  // Every page shows something new.
  pages.slice(1).forEach(({ grey }, i) => {
    expect(grey.some((value, at) => value !== pages[i]?.grey[at])).toBe(true);
  });
});

it('makes the same fog for the same seed, and another for another', () => {
  expect(clouds(40, 30, 1)).toEqual(clouds(40, 30, 1));
  expect(clouds(40, 30, 1)).not.toEqual(clouds(40, 30, 2));
  expect(Math.max(...clouds(40, 30, 1))).toBeLessThanOrEqual(1);
});

it('uses the whole range of a dull photo, and leaves a flat one alone', () => {
  const dull = Uint8Array.from({ length: 1000 }, (_, i) => 100 + (i % 50));
  const full = stretched(dull);
  expect([Math.min(...full), Math.max(...full)]).toEqual([0, 255]);
  const flat = new Uint8Array(1000).fill(90);
  expect(stretched(flat)).toEqual(flat);
});
