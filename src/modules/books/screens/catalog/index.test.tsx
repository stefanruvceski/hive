import { screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import { hideSnackbar } from '@/components/ui/snackbar';

import { BooksCatalog } from './index';
import { placeAt, rememberPlace } from '../../data/catalog-places';
import {
  CatalogError,
  downloadHeaders,
  useCatalogPage,
  useCatalogs,
  useCatalogSearch,
  useDeleteCatalog,
} from '../../data/catalog-queries';
import { useTake } from '../../data/store-queries';
import type { CatalogEntry } from '../../domain/opds';
import { renderScreen } from '../render';
import { failed, fails, loaded, mutation, pages, succeeds } from '../test-data';

jest.mock('../../data/store-queries');
jest.mock('../../data/catalog-queries', () => ({
  ...jest.requireActual('../../data/catalog-queries'),
  downloadHeaders: jest.fn(),
  useCatalogPage: jest.fn(),
  useCatalogs: jest.fn(),
  useCatalogSearch: jest.fn(),
  useDeleteCatalog: jest.fn(),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  usePreventRemove: () => jest.fn(),
}));

const book: CatalogEntry = {
  id: '1',
  title: 'Seobe',
  author: 'Crnjanski',
  cover: null,
  opens: null,
  files: [{ url: 'https://books.example.com/1.epub', format: 'epub' }],
};
const shelf: CatalogEntry = {
  ...book,
  id: '2',
  title: 'New',
  author: '',
  files: [],
  opens: 'https://books.example.com/new',
};
const page = (entries: CatalogEntry[], search: object | null = null) =>
  pages({ title: 'x', entries, next: null, search });

beforeEach(() => {
  jest.clearAllMocks();
  hideSnackbar();
  jest.mocked(useCatalogs).mockReturnValue(loaded([{ id: 'c1', title: 'Library' }]));
  jest.mocked(useCatalogPage).mockReturnValue(page([book, shelf, book]));
  jest.mocked(useCatalogSearch).mockReturnValue(mutation());
  jest.mocked(useDeleteCatalog).mockReturnValue(mutation());
  jest.mocked(useTake).mockReturnValue(mutation());
  jest.mocked(downloadHeaders).mockResolvedValue({ Authorization: 'Basic x' });
});

/** The address behind the route of the last push. */
const lastPlace = () => {
  const route = jest.mocked(router.push).mock.lastCall?.[0];
  return placeAt(typeof route === 'object' ? String(route.params?.at) : '', 'c1');
};

it('opens shelves without putting their address in the route, and takes books', async () => {
  const take = succeeds({ isNew: false });
  jest.mocked(useTake).mockReturnValue(mutation(take));
  const user = await renderScreen(<BooksCatalog id="c1" />);
  expect(screen.getByTestId('books-catalog-title')).toHaveTextContent('Library');
  await user.press(screen.getByTestId('books-catalog-entry-2'));
  expect(JSON.stringify(jest.mocked(router.push).mock.lastCall)).not.toContain('https');
  expect(lastPlace()).toMatchObject({ url: shelf.opens, title: 'New' });

  await user.press(screen.getByTestId('books-catalog-add-1'));
  expect(await screen.findByText('Seobe was on your shelf already.')).toBeOnTheScreen();
  expect(take.mock.calls[0]?.[0]).toMatchObject({
    from: 'catalog',
    file: book.files[0],
    headers: { Authorization: 'Basic x' },
  });
});

it('shows the page a route remembers, and its first one for a route it does not know', async () => {
  const at = rememberPlace({ catalog: 'c1', url: 'https://books.example.com/new', title: 'New' });
  await renderScreen(<BooksCatalog id="c1" at={at} />);
  expect(useCatalogPage).toHaveBeenLastCalledWith('c1', 'https://books.example.com/new');
  expect(screen.getByTestId('books-catalog-title')).toHaveTextContent('New');
  await screen.unmount();
  await renderScreen(<BooksCatalog id="c1" at="https://evil.example.com" />);
  expect(useCatalogPage).toHaveBeenLastCalledWith('c1', null);
});

it('searches where the catalog can', async () => {
  const search = { template: 'https://books.example.com/?q={searchTerms}' };
  jest.mocked(useCatalogPage).mockReturnValue(page([], search));
  jest
    .mocked(useCatalogSearch)
    .mockReturnValue(mutation(succeeds('https://books.example.com/?q=rat')));
  const user = await renderScreen(<BooksCatalog id="c1" />);
  await user.type(screen.getByLabelText('Search this catalog'), 'rat ');
  await user.press(screen.getByRole('button', { name: 'Search for “rat”' }));
  expect(lastPlace()).toMatchObject({ url: 'https://books.example.com/?q=rat', title: '“rat”' });
  await screen.unmount();
  jest.mocked(useCatalogSearch).mockReturnValue(mutation(fails(new CatalogError('offline'))));
  const again = await renderScreen(<BooksCatalog id="c1" />);
  await again.type(screen.getByLabelText('Search this catalog'), 'rat');
  await again.press(screen.getByTestId('books-catalog-find'));
  expect(screen.getByText(/Can’t reach this catalog/)).toBeOnTheScreen();
});

it('says why it did not open, and tries again', async () => {
  const query = failed(new CatalogError('sign-in')) as { refetch: jest.Mock };
  jest.mocked(useCatalogPage).mockReturnValue(query as never);
  const user = await renderScreen(<BooksCatalog id="c1" />);
  expect(screen.getByText(/another user name or password/)).toBeOnTheScreen();
  await user.press(screen.getByTestId('books-catalog-again'));
  expect(query.refetch).toHaveBeenCalledTimes(1);
});

it('is removed after a question', async () => {
  const remove = succeeds();
  jest.mocked(useDeleteCatalog).mockReturnValue(mutation(remove));
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const user = await renderScreen(<BooksCatalog id="c1" />);
  await user.press(screen.getByTestId('books-catalog-menu'));
  await user.press(screen.getByTestId('books-catalog-remove'));
  alert.mock.calls[0]?.[2]?.find(({ style }) => style === 'destructive')?.onPress?.();
  expect(remove).toHaveBeenCalledWith('c1', expect.anything());
  expect(router.back).toHaveBeenCalledTimes(1);
});
