import { lockGraceMs, staysUnlocked } from './app-lock';

describe('staysUnlocked', () => {
  it.each([
    ['a moment away', 5_000, true],
    ['just under the limit', lockGraceMs - 1, true],
    ['the limit', lockGraceMs, false],
    ['a day', 86_400_000, false],
    ['a clock set back', -60_000, false],
  ])('%s', (_name, away, expected) => {
    expect(staysUnlocked(1_000_000, 1_000_000 + away)).toBe(expected);
  });
});
