import { autoLook, filterMatrix, filters, plainLook } from './looks';

const pixels = (...colors: [number, number, number][]) =>
  Uint8Array.from(colors.flatMap(([r, g, b]) => [r, g, b, 255]));
const ramp = (from: number, to: number) =>
  pixels(
    ...Array.from({ length: 100 }, (_, i): [number, number, number] => {
      const tone = from + ((to - from) * i) / 99;
      return [tone, tone * 0.8, tone * 0.6];
    }),
  );

describe('filterMatrix', () => {
  it('does nothing at no strength, and everything at full', () => {
    const none = filterMatrix({ ...plainLook, filter: 'noir', strength: 0 });

    expect(none).toEqual(filters.original.matrix);
    expect(filterMatrix({ ...plainLook, filter: 'noir' })).toEqual(filters.noir.matrix);
  });

  it('makes the black and white filters truly grey, and keeps white white elsewhere', () => {
    const [red, green, blue] = filters.mono.matrix;
    expect(red).toEqual(green);
    expect(green).toEqual(blue);
    for (const { matrix } of [filters.original, filters.mono, filters.vivid]) {
      for (const [r, g, b, lift] of matrix) expect(r + g + b + lift).toBeCloseTo(1, 1);
    }
  });
});

describe('autoLook', () => {
  it('brightens a dark photo and spreads a flat one', () => {
    expect(autoLook(ramp(0, 110)).brightness).toBeGreaterThan(5);
    expect(autoLook(ramp(150, 255)).brightness).toBeLessThan(0);
    expect(autoLook(ramp(100, 160)).contrast).toBeGreaterThan(15);
  });

  it('leaves a good photo nearly alone', () => {
    const look = autoLook(ramp(0, 255));
    for (const value of Object.values(look))
      expect(Math.abs(Number(value))).toBeLessThanOrEqual(12);
  });

  it('does not color a black and white photo or stretch a blank one', () => {
    const grey = Array.from({ length: 50 }, (_, i): [number, number, number] => [
      i * 3,
      i * 3,
      i * 3,
    ]);

    expect(autoLook(pixels(...grey)).saturation).toBeCloseTo(0);
    expect(autoLook(pixels([90, 90, 90], [90, 90, 90]))).toEqual({});
    expect(autoLook(new Uint8Array())).toEqual({});
  });
});
