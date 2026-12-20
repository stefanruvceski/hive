import { isFuelName } from './fuel';

describe('isFuelName', () => {
  it.each([
    ['EVRO PREMIJUM BMB-95', true],
    ['Evro dizel', true],
    ['G-DRIVE 100', true],
    ['AUTOGAS', true],
    ['Q MAX DIESEL', true],
    ['HLEB BELI', false],
    ['PREMIJUM KAFA', false],
  ])('%s -> %s', (name, expected) => {
    expect(isFuelName(name)).toBe(expected);
  });
});
