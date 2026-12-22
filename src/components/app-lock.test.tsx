import { act, render, screen, userEvent } from '@testing-library/react-native';
import { Text } from 'react-native';

import { unlock, useAppLock } from '@/hooks/use-app-lock';

import { AppLockGate, AppLockLayer } from './app-lock';

jest.mock('@/hooks/use-app-lock', () => ({ unlock: jest.fn(), useAppLock: jest.fn() }));

const lock = (state: { locked?: boolean; covered?: boolean }) =>
  jest.mocked(useAppLock).mockReturnValue({ locked: false, covered: false, ...state });

beforeEach(() => jest.clearAllMocks());

describe('AppLockGate', () => {
  const screenOf = (guarded: boolean) => (
    <AppLockGate guarded={guarded}>
      <Text>1.200 RSD</Text>
    </AppLockGate>
  );

  it('mounts nothing of a locked app before the first unlock, then keeps it', async () => {
    lock({ locked: true });
    const view = await render(screenOf(true));
    expect(screen.queryByText('1.200 RSD')).not.toBeOnTheScreen();

    lock({ locked: false });
    await view.rerender(screenOf(true));
    expect(screen.getByText('1.200 RSD')).toBeOnTheScreen();

    // Locked again: the layer covers it, a half-filled form under it survives.
    lock({ locked: true });
    await view.rerender(screenOf(true));
    expect(screen.getByText('1.200 RSD')).toBeOnTheScreen();
  });

  it('leaves the other apps alone', async () => {
    lock({ locked: true });
    await render(screenOf(false));
    expect(screen.getByText('1.200 RSD')).toBeOnTheScreen();
  });
});

describe('AppLockLayer', () => {
  it('asks at once, again from the button, and offers a way Home', async () => {
    lock({ locked: true });
    const onHome = jest.fn();
    await render(<AppLockLayer title="Money" onHome={onHome} />);

    expect(screen.getByRole('heading', { name: 'Money is locked' })).toBeOnTheScreen();
    expect(unlock).toHaveBeenCalledTimes(1);

    const user = userEvent.setup();
    await user.press(screen.getByRole('button', { name: 'Unlock' }));
    expect(unlock).toHaveBeenCalledTimes(2);
    await user.press(screen.getByRole('button', { name: 'Go to Home' }));
    expect(onHome).toHaveBeenCalledTimes(1);
  });

  it('draws nothing over an app without a lock, or once it is unlocked', async () => {
    lock({ locked: true });
    const view = await render(<AppLockLayer title={null} onHome={jest.fn()} />);
    expect(screen.queryByTestId('app-lock')).not.toBeOnTheScreen();

    lock({ locked: false });
    await act(() => view.rerender(<AppLockLayer title="Money" onHome={jest.fn()} />));
    expect(screen.queryByTestId('app-lock')).not.toBeOnTheScreen();
    expect(unlock).not.toHaveBeenCalled();
  });
});
