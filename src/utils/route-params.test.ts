import { firstParam, MAX_PARAM_LENGTH } from './route-params';

describe('firstParam', () => {
  it.each([
    ['abc', 'abc'],
    [['a', 'b'], 'a'],
    [undefined, undefined],
    ['', undefined],
    [[], undefined],
    [42, undefined],
    ['x'.repeat(MAX_PARAM_LENGTH + 1), undefined],
  ])('%j -> %j', (value, expected) => {
    expect(firstParam(value)).toBe(expected);
  });
});
