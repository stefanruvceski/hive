import { act, renderHook } from '@testing-library/react-native';

import { useCountdown } from './use-countdown';

describe('useCountdown', () => {
  beforeEach(() => jest.useFakeTimers({ now: 1_000_000 }));
  afterEach(() => jest.useRealTimers());

  it('draws once a second, and ends once', async () => {
    const drawn: (number | null)[] = [];
    const end = jest.fn();
    await renderHook(() => drawn.push(useCountdown(1_003_000, end)));
    await act(async () => jest.advanceTimersByTime(10_000));
    expect(end).toHaveBeenCalledTimes(1);
    expect(drawn.at(-1)).toBe(0);
  });

  it('is not drawn again within the same second', async () => {
    let draws = 0;
    await renderHook(() => {
      draws += 1;
      return useCountdown(1_010_000);
    });
    const before = draws;
    // Four looks at the clock, one new second.
    for (let look = 0; look < 4; look += 1) {
      await act(async () => jest.advanceTimersByTime(250));
    }
    // React may draw once more to find out that nothing changed.
    expect(draws - before).toBeLessThanOrEqual(2);
  });
});
