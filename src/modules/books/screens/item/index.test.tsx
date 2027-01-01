import { screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import { hideSnackbar } from '@/components/ui/snackbar';

import { BooksItem } from './index';
import { useFollowCloud, useIsSending } from '../../data/send-queries';
import {
  useBookItem,
  useDeleteItem,
  useSends,
  useSetState,
  useShareItem,
} from '../../data/shelf-queries';
import { renderScreen } from '../render';
import { fails, item, loaded, mutation, succeeds } from '../test-data';

jest.mock('../../data/shelf-queries');
jest.mock('../../data/send-queries');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  usePreventRemove: () => jest.fn(),
}));

const setState = jest.fn();
beforeEach(() => {
  jest.clearAllMocks();
  hideSnackbar();
  jest.mocked(useBookItem).mockReturnValue(loaded(item()));
  jest.mocked(useSends).mockReturnValue(loaded([]));
  jest.mocked(useIsSending).mockReturnValue(false);
  jest.mocked(useSetState).mockReturnValue(mutation(setState) as never);
  jest.mocked(useDeleteItem).mockReturnValue(mutation());
  jest.mocked(useShareItem).mockReturnValue(mutation());
});

it('shows a book, moves it along and sends it', async () => {
  const user = await renderScreen(<BooksItem id="b1" />);
  expect(screen.getByTestId('books-item-name')).toHaveTextContent('Seobe');
  expect(screen.getByText(/EPUB · 1[.,]2 MB · added/)).toBeOnTheScreen();
  await user.press(screen.getByRole('radio', { name: 'Reading' }));
  expect(setState).toHaveBeenCalledWith({ id: 'b1', state: 'reading' }, expect.anything());
  await user.press(screen.getByRole('button', { name: 'Send to the Picco' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/books/send/[id]', params: { id: 'b1' } });
  await user.press(screen.getByTestId('books-item-details'));
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/books/details/[id]',
    params: { id: 'b1' },
  });
  await user.press(screen.getByTestId('books-item-jacket'));
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/books/jacket/[id]',
    params: { id: 'b1' },
  });
});

it('says how it was sent, and asks BOOX only while something waits', async () => {
  const send = {
    id: 's1',
    itemId: 'b1',
    way: 'cloud',
    pushId: 'p',
    at: '2026-12-31T10:00:00.000Z',
  };
  jest.mocked(useSends).mockReturnValue(loaded([{ ...send, result: 'waiting' }]));
  await renderScreen(<BooksItem id="b1" />);
  expect(screen.getByTestId('books-send-s1')).toHaveTextContent(
    /Waiting for the Picco · through the cloud/,
  );
  expect(useFollowCloud).toHaveBeenLastCalledWith('b1', true);
  await screen.unmount();
  jest.mocked(useSends).mockReturnValue(loaded([{ ...send, way: 'wifi', result: 'unsure' }]));
  await renderScreen(<BooksItem id="b1" />);
  expect(screen.getByTestId('books-send-s1')).toHaveTextContent(/Check the Picco/);
  expect(useFollowCloud).toHaveBeenLastCalledWith('b1', false);
});

it('has no reading state for a picture, and nothing to send without its file', async () => {
  jest
    .mocked(useBookItem)
    .mockReturnValue(loaded(item({ kind: 'picture', format: 'jpg', hasFile: false })));
  await renderScreen(<BooksItem id="p1" />);
  expect(screen.queryByTestId('books-item-state')).not.toBeOnTheScreen();
  expect(screen.queryByTestId('books-item-send')).not.toBeOnTheScreen();
  expect(screen.queryByTestId('books-item-share')).not.toBeOnTheScreen();
  expect(screen.getByTestId('books-item-no-file')).toBeOnTheScreen();
});

it('deletes only after a question, once, and closes', async () => {
  const remove = succeeds();
  jest.mocked(useDeleteItem).mockReturnValue(mutation(remove));
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const user = await renderScreen(<BooksItem id="b1" />);
  await user.press(screen.getByTestId('books-item-delete'));
  expect(remove).not.toHaveBeenCalled();
  const button = alert.mock.calls[0]?.[2]?.find(({ style }) => style === 'destructive');
  button?.onPress?.();
  button?.onPress?.();
  expect(remove).toHaveBeenCalledTimes(1);
  expect(remove).toHaveBeenCalledWith('b1', expect.anything());
  expect(router.back).toHaveBeenCalledTimes(1);
});

it('says so when sharing did not work, and when the book is gone', async () => {
  jest.mocked(useShareItem).mockReturnValue(mutation(fails(new Error('x'))));
  const user = await renderScreen(<BooksItem id="b1" />);
  await user.press(screen.getByTestId('books-item-share'));
  expect(screen.getByText('Could not share it. Try again.')).toBeOnTheScreen();
  await screen.unmount();
  jest.mocked(useBookItem).mockReturnValue(loaded(null));
  await renderScreen(<BooksItem id="gone" />);
  expect(screen.getByTestId('books-item-missing')).toBeOnTheScreen();
});
