import { screen } from '@testing-library/react-native';
import { openBrowserAsync } from 'expo-web-browser';

import { hideSnackbar } from '@/components/ui/snackbar';

import { BooksAccount } from './index';
import {
  useBooxAccount,
  useConnectBoox,
  useDevices,
  useDisconnectBoox,
  useOpub,
  useSetOpub,
} from '../../data/account-queries';
import { BooxError } from '../../domain/boox';
import { renderScreen } from '../render';
import { failed, fails, loaded, mutation, succeeds } from '../test-data';

jest.mock('../../data/account-queries');
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  usePreventRemove: () => jest.fn(),
}));

const setOpub = jest.fn();
beforeEach(() => {
  jest.clearAllMocks();
  hideSnackbar();
  jest.mocked(openBrowserAsync).mockResolvedValue({} as never);
  jest.mocked(useBooxAccount).mockReturnValue(loaded(null));
  jest.mocked(useConnectBoox).mockReturnValue(mutation());
  jest.mocked(useDisconnectBoox).mockReturnValue(mutation());
  jest.mocked(useDevices).mockReturnValue(loaded([{ id: 'd1', name: 'My Picco' }]));
  jest.mocked(useOpub).mockReturnValue(loaded(true));
  jest.mocked(useSetOpub).mockReturnValue(mutation(setOpub));
});

it('connects with the code from the email, never asking for a password', async () => {
  const connect = succeeds();
  jest.mocked(useConnectBoox).mockReturnValue(mutation(connect));
  const user = await renderScreen(<BooksAccount />);
  await user.press(screen.getByRole('button', { name: 'Open booxtiles.com' }));
  expect(openBrowserAsync).toHaveBeenCalledWith('https://www.booxtiles.com/login');
  // Without it a phone never gets to the sign-in, only to a page that offers BOOX's app.
  expect(screen.getByText(/Desktop site/)).toBeOnTheScreen();
  expect(screen.queryByLabelText(/password/i)).not.toBeOnTheScreen();

  await user.press(screen.getByRole('button', { name: 'Connect' }));
  expect(screen.getByTestId('books-account-code-error')).toHaveTextContent(/email of your account/);
  await user.type(screen.getByLabelText('Email'), 'me@example.com');
  await user.press(screen.getByRole('button', { name: 'Connect' }));
  expect(screen.getByTestId('books-account-code-error')).toHaveTextContent(/code from the email/);
  await user.type(screen.getByLabelText('Code from the email'), '123456');
  await user.press(screen.getByRole('button', { name: 'Connect' }));
  expect(connect.mock.calls.map(([input]) => input)).toEqual([
    { email: 'me@example.com', code: '123456' },
  ]);
  expect(screen.getByText('Your BOOX account is connected.')).toBeOnTheScreen();
});

it('says when the code did not work, and when the page did not open', async () => {
  jest.mocked(useConnectBoox).mockReturnValue(mutation(fails(new BooxError('code'))));
  jest.mocked(openBrowserAsync).mockRejectedValue(new Error('no browser'));
  const user = await renderScreen(<BooksAccount />);
  await user.type(screen.getByLabelText('Email'), 'me@example.com');
  await user.type(screen.getByLabelText('Code from the email'), '1234');
  await user.press(screen.getByRole('button', { name: 'Connect' }));
  expect(screen.getByTestId('books-account-code-error')).toHaveTextContent(/wrong or too old/);
  await user.press(screen.getByTestId('books-account-page'));
  expect(await screen.findByText('The page could not be opened.')).toBeOnTheScreen();
});

it('shows the account, its reader and the format switch, and disconnects', async () => {
  const disconnect = jest.fn();
  jest.mocked(useBooxAccount).mockReturnValue(loaded('me@example.com'));
  jest.mocked(useDisconnectBoox).mockReturnValue(mutation(disconnect));
  const user = await renderScreen(<BooksAccount />);
  expect(screen.getByText('me@example.com')).toBeOnTheScreen();
  expect(screen.getByText('My Picco')).toBeOnTheScreen();
  await user.press(screen.getByRole('switch', { name: /own format/ }));
  expect(setOpub).toHaveBeenCalledWith(false);
  await user.press(screen.getByTestId('books-account-disconnect'));
  expect(disconnect).toHaveBeenCalledTimes(1);
});

it('still shows the account when its readers can’t be read', async () => {
  jest.mocked(useBooxAccount).mockReturnValue(loaded('me@example.com'));
  jest.mocked(useDevices).mockReturnValue(failed(new BooxError('offline')));
  await renderScreen(<BooksAccount />);
  expect(screen.getByTestId('books-account-devices-error')).toHaveTextContent(/Can’t reach BOOX/);
});
