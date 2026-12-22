import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useScreenReader } from '@/hooks/use-screen-reader';

import { UndoBar, undoMs } from './undo-bar';

jest.mock('@/hooks/use-screen-reader');

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, bottom: 34, left: 0, right: 0 },
};
const bar = (message: string, onDismiss: () => void) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <UndoBar message={message} onUndo={jest.fn()} onDismiss={onDismiss} idPrefix="wallet" />
  </SafeAreaProvider>
);
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(useScreenReader).mockReturnValue(false);
});

describe('UndoBar', () => {
  it('starts its time again for a new message, not for a parent that rendered again', async () => {
    const onDismiss = jest.fn();
    await render(bar('Card deleted', () => onDismiss()));
    await wait(undoMs - 1000);

    await screen.rerender(bar('Card archived', () => onDismiss()));
    await wait(undoMs - 1000);
    expect(onDismiss).not.toHaveBeenCalled();

    await screen.rerender(bar('Card archived', () => onDismiss()));
    await wait(1000);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('waits for a screen reader user, who gets a way to put it away', async () => {
    jest.mocked(useScreenReader).mockReturnValue(true);
    const onDismiss = jest.fn();
    await render(bar('Card deleted', onDismiss));

    await wait(undoMs * 10);
    expect(onDismiss).not.toHaveBeenCalled();
    expect(screen.getByTestId('wallet-undo-dismiss')).toBeOnTheScreen();
  });

  it('is read out, on iOS too', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
      .mockImplementation(() => {});
    await render(bar('Card deleted', jest.fn()));
    expect(announce).toHaveBeenCalledWith('Card deleted', { queue: true });
  });
});
