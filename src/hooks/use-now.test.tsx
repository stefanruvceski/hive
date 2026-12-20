import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { msToNextHour, useNow } from './use-now';

describe('useNow', () => {
  it('re-reads the clock when the app comes back to the foreground, and stops listening on unmount', async () => {
    let onChange: (state: AppStateStatus) => void = () => {};
    const remove = jest.fn();
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      onChange = listener as typeof onChange;
      return { remove };
    });
    jest.useFakeTimers({ now: new Date(2026, 9, 31, 9) });

    const { result, unmount } = await renderHook(() => useNow());
    expect(result.current.getHours()).toBe(9);

    jest.setSystemTime(new Date(2026, 10, 1, 20));
    await act(() => onChange('background'));
    expect(result.current.getHours()).toBe(9);
    await act(() => onChange('active'));
    expect(result.current.getDate()).toBe(1);
    expect(result.current.getHours()).toBe(20);

    await unmount();
    expect(remove).toHaveBeenCalled();
    jest.useRealTimers();
  });
});

describe('useNow on the hour', () => {
  it('re-reads the clock at the next hour and at midnight while the app stays open', async () => {
    jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() } as never);
    jest.useFakeTimers({ now: new Date(2026, 9, 31, 22, 59, 30) });

    const { result, unmount } = await renderHook(() => useNow());
    expect(result.current.getHours()).toBe(22);

    await act(() => jest.advanceTimersByTime(31_000));
    expect(result.current.getHours()).toBe(23);
    await act(() => jest.advanceTimersByTime(60 * 60 * 1000));
    expect(result.current.getDate()).toBe(1);
    expect(result.current.getHours()).toBe(0);

    await unmount();
    jest.useRealTimers();
  });
});

describe('msToNextHour', () => {
  it('counts to the start of the next hour', () => {
    expect(msToNextHour(new Date(2026, 0, 1, 10, 30))).toBe(30 * 60 * 1000);
    expect(msToNextHour(new Date(2026, 0, 1, 23, 59, 59))).toBe(1000);
  });
});
