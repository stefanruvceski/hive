import { act, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { hideSnackbar } from '@/components/ui/snackbar';

import { BooksHome } from './index';
import { useAddFiles, useShelf } from '../../data/shelf-queries';
import { renderScreen } from '../render';
import { failed, item, loaded, mutation, succeeds } from '../test-data';

// The database boundary: the module's hooks (09 §5). Domain logic is tested directly.
jest.mock('../../data/shelf-queries');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  usePreventRemove: () => jest.fn(),
}));

const shelf = [
  item(),
  item({ id: 'b2', title: 'Travnička hronika', author: 'Ivo Andrić', state: 'finished' }),
  item({ id: 'p1', kind: 'picture', title: 'Zid', author: '', format: 'jpg' }),
  item({ id: 'b3', title: 'Lost', author: '', hasFile: false, coverUri: null }),
];

beforeEach(() => {
  jest.clearAllMocks();
  hideSnackbar();
  jest.mocked(useShelf).mockReturnValue(loaded(shelf));
  jest.mocked(useAddFiles).mockReturnValue(mutation());
});

it('lists the shelf, and opens a book', async () => {
  const user = await renderScreen(<BooksHome />);
  expect(screen.getByTestId('books-item-b1')).toHaveTextContent(/Seobe.*To read · EPUB/s);
  expect(screen.getByTestId('books-item-p1')).toHaveTextContent('ZidPicture');
  expect(screen.getByTestId('books-item-b3')).toHaveTextContent(/not on this phone/);
  await user.press(screen.getByTestId('books-item-b1'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/books/item/[id]', params: { id: 'b1' } });
});

it('filters and searches', async () => {
  const user = await renderScreen(<BooksHome />);
  await user.press(screen.getByRole('radio', { name: 'Finished' }));
  expect(screen.queryByTestId('books-item-b1')).not.toBeOnTheScreen();
  expect(screen.getByTestId('books-item-b2')).toBeOnTheScreen();
  await user.press(screen.getByRole('radio', { name: 'All' }));
  await user.type(screen.getByLabelText('Search your shelf'), 'andric');
  expect(screen.getByTestId('books-item-b2')).toBeOnTheScreen();
  expect(screen.queryByTestId('books-item-b1')).not.toBeOnTheScreen();
  await user.type(screen.getByLabelText('Search your shelf'), ' xyz');
  expect(screen.getByTestId('books-none')).toBeOnTheScreen();
});

it('says what became of the files that were picked, and opens the only one', async () => {
  const add = succeeds({ added: [{ id: 'n1', title: 'Novo' }], already: [], refused: [] });
  jest.mocked(useAddFiles).mockReturnValue(mutation(add));
  const user = await renderScreen(<BooksHome />);
  await user.press(screen.getByRole('button', { name: 'Add books or pictures' }));
  expect(screen.getByText('Novo is on your shelf.')).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: 'Open' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/books/item/[id]', params: { id: 'n1' } });
});

it('says why a file was refused, and nothing when none was picked', async () => {
  const add = succeeds({ added: [], already: [], refused: [{ name: 'a', problem: 'protected' }] });
  jest.mocked(useAddFiles).mockReturnValue(mutation(add));
  const user = await renderScreen(<BooksHome />);
  await user.press(screen.getByTestId('books-add'));
  expect(screen.getByText(/copy protection/)).toBeOnTheScreen();
  await act(async () => hideSnackbar());
  add.mockImplementation((_input, options) => options?.onSuccess?.(null));
  await user.press(screen.getByTestId('books-add'));
  expect(screen.queryByText(/copy protection/)).not.toBeOnTheScreen();
});

it('leads to everything the reader can show', async () => {
  const user = await renderScreen(<BooksHome />);
  for (const [name, href] of [
    ['store', '/books/store'],
    ['wallpapers', '/books/wallpapers'],
    ['ghost', '/books/ghost'],
    ['mystery', '/books/mystery'],
    ['booth', '/books/booth'],
    ['key', '/books/key'],
    ['bomb', '/books/bomb'],
    ['trainer', '/health/pocket'],
    ['catalogs', '/books/catalogs'],
    ['web', '/books/web'],
    ['todos', '/books/todos'],
    ['countdowns', '/books/countdowns'],
    ['account', '/books/account'],
  ]) {
    await user.press(screen.getByTestId('books-menu'));
    await user.press(screen.getByTestId(`books-to-${name}`));
    expect(router.push).toHaveBeenLastCalledWith(href);
  }
}, 20_000);

it('shows an empty shelf, and a database that failed, in plain words', async () => {
  jest.mocked(useShelf).mockReturnValue(loaded([]));
  await renderScreen(<BooksHome />);
  expect(screen.getByTestId('books-empty')).toBeOnTheScreen();
  expect(screen.queryByTestId('books-search')).not.toBeOnTheScreen();
  await screen.unmount();
  jest.mocked(useShelf).mockReturnValue(failed());
  await renderScreen(<BooksHome />);
  expect(screen.getByTestId('books-error')).toBeOnTheScreen();
  expect(screen.queryByText(/SELECT failed/)).not.toBeOnTheScreen();
});
