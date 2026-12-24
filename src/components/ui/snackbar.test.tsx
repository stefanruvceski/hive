import { act, render, screen, userEvent } from '@testing-library/react-native';
import { Keyboard } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useScreenReader } from '@/hooks/use-screen-reader';

import { hideSnackbar, showSnackbar, snackbarActionMs, SnackbarHost, snackbarMs } from './snackbar';

jest.mock('@/hooks/use-screen-reader');

const renderHost = () =>
  render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 47, bottom: 34, left: 0, right: 0 },
      }}>
      <SnackbarHost />
    </SafeAreaProvider>,
  );
const show = (options: Parameters<typeof showSnackbar>[0]) =>
  act(async () => showSnackbar(options));
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(useScreenReader).mockReturnValue(false);
});
afterEach(async () => act(async () => hideSnackbar()));

describe('Snackbar', () => {
  it('shows a message from anywhere and takes it away after a while', async () => {
    await renderHost();
    expect(screen.queryByTestId('snackbar')).not.toBeOnTheScreen();

    await show({ message: 'Saved' });
    expect(screen.getByTestId('snackbar')).toHaveTextContent('Saved');

    await wait(snackbarMs);
    expect(screen.queryByTestId('snackbar')).not.toBeOnTheScreen();
  });

  it('gives the same message its full time when it is shown again', async () => {
    await renderHost();
    await show({ message: 'Saved' });
    await wait(snackbarMs - 500);
    await show({ message: 'Saved' });
    await wait(snackbarMs - 500);
    expect(screen.getByTestId('snackbar')).toBeOnTheScreen();
  });

  it('sits above a keyboard that was already open', async () => {
    // Jest's window is 750 × 1334.
    const metrics = jest
      .spyOn(Keyboard, 'metrics')
      .mockReturnValue({ screenX: 0, screenY: 1034, width: 390, height: 300 });
    await renderHost();
    await show({ message: 'Saved' });
    expect(screen.getByTestId('snackbar-frame')).toHaveStyle({ paddingBottom: 316 });
    metrics.mockRestore();
  });

  it('runs its action once and closes', async () => {
    const onAction = jest.fn();
    await renderHost();
    await show({ message: 'Not saved', tone: 'error', actionLabel: 'Try again', onAction });

    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(screen.getByRole('button', { name: 'Try again' }));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('snackbar')).not.toBeOnTheScreen();
  });

  it('keeps a message with a button up while a screen reader is on', async () => {
    jest.mocked(useScreenReader).mockReturnValue(true);
    await renderHost();
    await show({ message: 'Deleted', actionLabel: 'Undo', onAction: jest.fn() });

    await wait(snackbarActionMs * 10);
    expect(screen.getByTestId('snackbar-dismiss')).toBeOnTheScreen();
  });
});
