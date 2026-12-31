import { screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { hideSnackbar } from '@/components/ui/snackbar';

import { BooksWeb } from './index';
import { useBooxAccount, useSendPage } from '../../data/account-queries';
import { BooxError } from '../../domain/boox';
import { renderScreen } from '../render';
import { fails, loaded, mutation, succeeds } from '../test-data';

jest.mock('../../data/account-queries');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  usePreventRemove: () => jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  hideSnackbar();
  jest.mocked(useBooxAccount).mockReturnValue(loaded('me@example.com'));
});

it('sends a page and closes; a text that is no address stays', async () => {
  const send = succeeds();
  jest.mocked(useSendPage).mockReturnValue(mutation(send));
  const user = await renderScreen(<BooksWeb />);
  await user.type(screen.getByLabelText('Address'), 'two words');
  await user.press(screen.getByTestId('books-web-send'));
  expect(screen.getByTestId('books-web-error')).toBeOnTheScreen();
  await user.clear(screen.getByLabelText('Address'));
  await user.type(screen.getByLabelText('Address'), 'example.com/a');
  await user.press(screen.getByTestId('books-web-send'));
  expect(send).toHaveBeenCalledWith('https://example.com/a', expect.anything());
  expect(router.back).toHaveBeenCalledTimes(1);
});

it('says when BOOX did not take it', async () => {
  jest.mocked(useSendPage).mockReturnValue(mutation(fails(new BooxError('changed'))));
  const user = await renderScreen(<BooksWeb />);
  await user.type(screen.getByLabelText('Address'), 'example.com/a');
  await user.press(screen.getByTestId('books-web-send'));
  expect(screen.getByTestId('books-web-error')).toHaveTextContent(/doesn’t understand/);
});

it('needs an account', async () => {
  jest.mocked(useSendPage).mockReturnValue(mutation());
  jest.mocked(useBooxAccount).mockReturnValue(loaded(null));
  const user = await renderScreen(<BooksWeb />);
  await user.press(screen.getByTestId('books-web-connect'));
  expect(router.push).toHaveBeenCalledWith('/books/account');
});
