import { screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BooksShared } from './index';
import { useAddShared } from '../../data/shelf-queries';
import { renderScreen } from '../render';
import { metrics, mutation } from '../test-data';

jest.mock('../../data/shelf-queries');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  usePreventRemove: () => jest.fn(),
}));

const add = jest.fn();
const sharing = (over: object) => jest.mocked(useAddShared).mockReturnValue(mutation(add, over));
beforeEach(() => jest.clearAllMocks());

it('puts a share on the shelf by itself, once', async () => {
  sharing({ data: undefined });
  await renderScreen(<BooksShared share="s1" />);
  expect(screen.getByTestId('books-shared-loading')).toBeOnTheScreen();
  await screen.rerender(
    <SafeAreaProvider initialMetrics={metrics}>
      <BooksShared share="s1" />
    </SafeAreaProvider>,
  );
  expect(add.mock.calls).toEqual([['s1']]);
});

it('opens the book it added', async () => {
  sharing({ data: { added: [{ id: 'b1', title: 'Seobe' }], already: [], refused: [] } });
  const user = await renderScreen(<BooksShared share="s1" />);
  expect(screen.getByText('Seobe is on your shelf.')).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: 'Open it' }));
  expect(router.replace).toHaveBeenCalledWith({
    pathname: '/books/item/[id]',
    params: { id: 'b1' },
  });
});

it('sends a book Hive made, and says to make it again when it is gone', async () => {
  sharing({ data: { added: [], already: ['b2'], refused: [] } });
  const user = await renderScreen(<BooksShared share="made-1" />);
  await user.press(screen.getByRole('button', { name: 'Send to the Picco' }));
  expect(router.replace).toHaveBeenCalledWith({
    pathname: '/books/send/[id]',
    params: { id: 'b2' },
  });
  await screen.unmount();
  sharing({ data: null });
  await renderScreen(<BooksShared share="made-1" />);
  expect(screen.getByText('Make it again.')).toBeOnTheScreen();
  await screen.unmount();
  sharing({ data: { added: [], already: [], refused: [{ name: 'a', problem: 'unread' }] } });
  await renderScreen(<BooksShared share="made-1" />);
  expect(screen.getByText('Could not add it')).toBeOnTheScreen();
});

it.each([
  [{ data: null }, /no longer here/],
  [{ data: { added: [], already: [], refused: [{ name: 'a', problem: 'damaged' }] } }, /damaged/],
  [{ isError: true, error: new Error('disk full') }, /Something went wrong/],
])('says what went wrong for %j', async (over, text) => {
  sharing(over);
  const user = await renderScreen(<BooksShared share="s1" />);
  expect(screen.getByText(text)).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: 'Open your shelf' }));
  expect(router.replace).toHaveBeenCalledWith('/books');
});
