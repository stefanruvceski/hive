import { act, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { hideSnackbar } from '@/components/ui/snackbar';

import { BooksStore } from './index';
import { useStoreBooks, useStoreCategories, useTake } from '../../data/store-queries';
import type { StoreCategory } from '../../domain/boox';
import { BookError } from '../../domain/problems';
import { renderScreen } from '../render';
import { failed, fails, loaded, mutation, pages, succeeds } from '../test-data';

jest.mock('../../data/store-queries');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  usePreventRemove: () => jest.fn(),
}));

const categories: StoreCategory[] = [
  {
    id: 2,
    name: 'Fiction',
    books: null,
    children: [
      {
        id: 4,
        name: 'Literature',
        books: 17375,
        children: [{ id: 5, name: 'Adventure', books: 2450, children: [] }],
      },
      { id: 9, name: 'History', books: 1, children: [] },
    ],
  },
];
const moby = { id: '30638', title: 'Moby Dick', author: 'Melville', cover: null, size: 1_060_497 };

beforeEach(() => {
  jest.clearAllMocks();
  hideSnackbar();
  jest.mocked(useStoreCategories).mockReturnValue(loaded(categories));
  jest.mocked(useStoreBooks).mockReturnValue(pages({ total: 1, items: [moby] }));
  jest.mocked(useTake).mockReturnValue(mutation());
});
afterEach(() => jest.useRealTimers());

it('lists the shelves of the store and opens one', async () => {
  const user = await renderScreen(<BooksStore />);
  expect(screen.getByTestId('books-store-shelf-9')).toHaveTextContent(/History1 book/);
  await user.press(screen.getByTestId('books-store-shelf-4'));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/books/store/[category]',
    params: { category: '4' },
  });
});

it('shows a shelf, a part of it, and takes a book', async () => {
  const take = succeeds({ isNew: true });
  jest.mocked(useTake).mockReturnValue(mutation(take));
  const user = await renderScreen(<BooksStore category={4} />);
  expect(screen.getByTestId('books-store-title')).toHaveTextContent('Literature');
  expect(useStoreBooks).toHaveBeenLastCalledWith({ category: 4 });
  await user.press(screen.getByRole('radio', { name: 'Adventure' }));
  expect(useStoreBooks).toHaveBeenLastCalledWith({ category: 5 });

  await user.press(screen.getByTestId('books-store-add-30638'));
  expect(take).toHaveBeenCalledWith(
    { from: 'store', id: '30638', title: 'Moby Dick', author: 'Melville' },
    expect.anything(),
  );
  expect(await screen.findByText('Moby Dick is on your shelf.')).toBeOnTheScreen();
});

it('says why a book could not be taken', async () => {
  jest.mocked(useTake).mockReturnValue(mutation(fails(new BookError('damaged'))));
  const user = await renderScreen(<BooksStore category={4} />);
  await user.press(screen.getByTestId('books-store-add-30638'));
  expect(await screen.findByText(/damaged or incomplete/)).toBeOnTheScreen();
});

it('searches once the typing stops, not at every letter', async () => {
  const user = await renderScreen(<BooksStore />);
  await user.type(screen.getByLabelText('Search the Picco Bookstore'), 'moby');
  expect(useStoreBooks).not.toHaveBeenCalled();
  const field = screen.getByTestId('books-store-search');
  expect(await screen.findByTestId('books-store-book-30638')).toBeOnTheScreen();
  // The very same field: one drawn anew would close the keyboard.
  expect(screen.getByTestId('books-store-search')).toBe(field);
  expect(jest.mocked(useStoreBooks).mock.calls.map(([search]) => search)).toEqual(
    expect.arrayContaining([{ words: 'moby' }]),
  );
  expect(jest.mocked(useStoreBooks).mock.calls).not.toContainEqual([{ words: 'mob' }]);
});

it('asks for the next page at the end, and says when that failed', async () => {
  const fetchNextPage = jest.fn();
  const page = { pages: [{ total: 40, items: [moby] }], pageParams: [] };
  jest.mocked(useStoreBooks).mockReturnValue(
    loaded(page, {
      hasNextPage: true,
      isFetchingNextPage: false,
      isFetchNextPageError: false,
      fetchNextPage,
    }),
  );
  await renderScreen(<BooksStore category={4} />);
  await act(async () => screen.getByTestId('books-store-list').props['onEndReached']?.());
  expect(fetchNextPage).toHaveBeenCalledTimes(1);
  await screen.unmount();

  jest.mocked(useStoreBooks).mockReturnValue(
    loaded(page, {
      hasNextPage: true,
      isFetchingNextPage: false,
      isFetchNextPageError: true,
      fetchNextPage,
    }),
  );
  const user = await renderScreen(<BooksStore category={4} />);
  await user.press(screen.getByTestId('books-store-more-again'));
  expect(fetchNextPage).toHaveBeenCalledTimes(2);
});

it('shows that the store can’t be reached, and nothing found', async () => {
  jest.mocked(useStoreCategories).mockReturnValue(failed());
  await renderScreen(<BooksStore />);
  expect(screen.getByTestId('books-store-error')).toBeOnTheScreen();
  await screen.unmount();
  jest.mocked(useStoreCategories).mockReturnValue(loaded(categories));
  jest.mocked(useStoreBooks).mockReturnValue(pages({ total: 0, items: [] }));
  await renderScreen(<BooksStore category={9} />);
  expect(screen.getByTestId('books-store-none')).toBeOnTheScreen();
});
