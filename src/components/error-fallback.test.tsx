import { render, screen, userEvent } from '@testing-library/react-native';
import { router, usePathname } from 'expo-router';

import { authenticate } from '@/hooks/use-app-lock';
import { shareDatabaseFile } from '@/lib/db/share-database';
import { logAppError } from '@/lib/error-log';

import { ErrorFallback, ScreenErrorFallback } from './error-fallback';

jest.mock('expo-router', () => ({ router: { dismissTo: jest.fn() }, usePathname: jest.fn() }));
jest.mock('@/lib/error-log', () => ({ logAppError: jest.fn() }));
jest.mock('@/lib/db/share-database', () => ({ shareDatabaseFile: jest.fn() }));
jest.mock('@/hooks/use-app-lock', () => ({ authenticate: jest.fn() }));

beforeEach(() => jest.clearAllMocks());

describe('ErrorFallback', () => {
  it('shows friendly copy and retries on press', async () => {
    const retry = jest.fn().mockResolvedValue(undefined);
    await render(<ErrorFallback error={new Error('boom')} retry={retry} />);

    expect(screen.getByText('Something went wrong.')).toBeOnTheScreen();
    // Raw error details must never reach the user.
    expect(screen.queryByText(/boom/)).not.toBeOnTheScreen();

    const user = userEvent.setup();
    await user.press(screen.getByRole('button', { name: 'Try again' }));

    expect(retry).toHaveBeenCalledTimes(1);
  });
});

describe('ScreenErrorFallback', () => {
  const crashed = (
    <ScreenErrorFallback error={new Error('boom')} retry={jest.fn().mockResolvedValue(undefined)} />
  );

  it('offers a way Home from a broken screen, and notes the error', async () => {
    jest.mocked(usePathname).mockReturnValue('/money');
    await render(crashed);

    await userEvent.setup().press(screen.getByRole('button', { name: 'Go to Home' }));
    expect(router.dismissTo).toHaveBeenCalledWith('/');
    expect(logAppError).toHaveBeenCalledWith('screen', expect.any(Error));
  });

  it('does not offer Home when Home is what broke', async () => {
    jest.mocked(usePathname).mockReturnValue('/');
    await render(crashed);

    expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Go to Home' })).not.toBeOnTheScreen();
  });
});

describe('ErrorFallback, when all of Hive is down', () => {
  const broken = <ErrorFallback error={new Error('db')} retry={jest.fn()} />;
  const share = async () => {
    await render(broken);
    await userEvent.setup().press(screen.getByRole('button', { name: 'Share database file' }));
  };

  it('hands over the database file after the phone’s own check', async () => {
    jest.mocked(authenticate).mockResolvedValue('ok');
    await share();
    expect(shareDatabaseFile).toHaveBeenCalledTimes(1);
  });

  it('keeps the data when the check fails', async () => {
    jest.mocked(authenticate).mockResolvedValue('failed');
    await share();
    expect(shareDatabaseFile).not.toHaveBeenCalled();
  });

  it('says so when the file cannot be shared', async () => {
    jest.mocked(authenticate).mockResolvedValue('none');
    jest.mocked(shareDatabaseFile).mockRejectedValueOnce(new Error('disk'));
    await share();
    expect(await screen.findByTestId('app-error-share-failed')).toBeOnTheScreen();
  });
});
