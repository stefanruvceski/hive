import { act, renderHook } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { useScreenReader } from './use-screen-reader';

it('follows the phone’s screen reader, with one subscription for the whole app', async () => {
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
  let change: (on: boolean) => void = () => undefined;
  const listen = jest
    .spyOn(AccessibilityInfo, 'addEventListener')
    .mockImplementation((_event, handler) => {
      change = handler as typeof change;
      return { remove: jest.fn() } as never;
    });

  const first = await renderHook(() => useScreenReader());
  const second = await renderHook(() => useScreenReader());
  await act(async () => undefined);
  expect(first.result.current).toBe(true);
  expect(listen).toHaveBeenCalledTimes(1);

  await act(async () => change(false));
  expect([first.result.current, second.result.current]).toEqual([false, false]);
});
