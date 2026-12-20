import { renderHook } from '@testing-library/react-native';
import { useFocusEffect } from 'expo-router';

import { useFullBrightness } from './use-full-brightness';

jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));
jest.mock('expo-brightness', () => ({
  getBrightnessAsync: jest.fn(async () => 0.4),
  setBrightnessAsync: jest.fn(async () => {}),
  restoreSystemBrightnessAsync: jest.fn(async () => {}),
}));

describe('useFullBrightness', () => {
  it('hands useFocusEffect the same callback on every render, so it runs on focus only', async () => {
    const { rerender } = await renderHook(() => useFullBrightness());
    await rerender({});

    const callbacks = jest.mocked(useFocusEffect).mock.calls.map(([callback]) => callback);
    expect(callbacks.length).toBeGreaterThanOrEqual(2);
    expect(new Set(callbacks).size).toBe(1);
  });
});
