import { act, renderHook } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { useConfirmDiscard } from './use-confirm-discard';

type Blocked = { repeat: () => void };
const mockRepeat = jest.fn();
const mockStopAsking = jest.fn();
const mockPrevent: { enabled: boolean; callback?: (e: Blocked) => void } = { enabled: false };

// The hook alone; with the real router: use-confirm-discard.router.test.tsx.
jest.mock('expo-router', () => ({
  usePreventRemove: (enabled: boolean, callback: (e: Blocked) => void) => {
    mockPrevent.enabled = enabled;
    mockPrevent.callback = callback;
    return mockStopAsking;
  },
}));

beforeEach(() => {
  mockRepeat.mockClear();
  mockStopAsking.mockClear();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  jest.mocked(Alert.alert).mockClear();
});

describe('useConfirmDiscard', () => {
  it('lets an untouched form go', async () => {
    await renderHook(() => useConfirmDiscard({ name: '' }));
    expect(mockPrevent.enabled).toBe(false);
  });

  it('asks before a changed form is left, and leaves on Discard', async () => {
    const { rerender } = await renderHook(
      ({ name }: { name: string }) => useConfirmDiscard({ name }),
      {
        initialProps: { name: '' },
      },
    );
    await rerender({ name: 'Rent' });
    expect(mockPrevent.enabled).toBe(true);

    mockPrevent.callback?.({ repeat: mockRepeat });
    expect(mockRepeat).not.toHaveBeenCalled();
    const buttons = jest.mocked(Alert.alert).mock.calls[0]?.[2] ?? [];
    await act(async () => buttons.find((b) => b.text === 'Discard')?.onPress?.());
    expect(mockRepeat).toHaveBeenCalledTimes(1);
  });

  it('does not ask when a save leaves through `leave`', async () => {
    const { result, rerender } = await renderHook(
      ({ name }: { name: string }) => useConfirmDiscard({ name }),
      {
        initialProps: { name: '' },
      },
    );
    await rerender({ name: 'Rent' });
    // The form is let go before the navigation, or the router would block it.
    const navigate = jest.fn(() => expect(mockStopAsking).toHaveBeenCalledTimes(1));

    await act(async () => result.current(navigate));

    expect(navigate).toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(mockPrevent.enabled).toBe(false);
  });
});
