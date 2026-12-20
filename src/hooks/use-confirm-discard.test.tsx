import { renderHook } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { useConfirmDiscard } from './use-confirm-discard';

const mockDispatch = jest.fn();
const mockPrevent: { enabled: boolean; callback?: (e: { data: { action: object } }) => void } = {
  enabled: false,
};

jest.mock('expo-router', () => ({
  useNavigation: () => ({ dispatch: mockDispatch }),
  usePreventRemove: (enabled: boolean, callback: (e: { data: { action: object } }) => void) => {
    mockPrevent.enabled = enabled;
    mockPrevent.callback = callback;
  },
}));

const action = { type: 'GO_BACK' };

beforeEach(() => {
  mockDispatch.mockClear();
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

    mockPrevent.callback?.({ data: { action } });
    expect(mockDispatch).not.toHaveBeenCalled();
    const buttons = jest.mocked(Alert.alert).mock.calls[0]?.[2] ?? [];
    buttons.find((b) => b.text === 'Discard')?.onPress?.();
    expect(mockDispatch).toHaveBeenCalledWith(action);
  });

  it('does not ask when a save leaves through `leave`', async () => {
    const { result, rerender } = await renderHook(
      ({ name }: { name: string }) => useConfirmDiscard({ name }),
      {
        initialProps: { name: '' },
      },
    );
    await rerender({ name: 'Rent' });
    const navigate = jest.fn(() => mockPrevent.callback?.({ data: { action } }));

    result.current(navigate);

    expect(navigate).toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(mockDispatch).toHaveBeenCalledWith(action);
  });
});
