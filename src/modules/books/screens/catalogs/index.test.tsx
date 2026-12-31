import { screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { BooksCatalogs } from './index';
import { CatalogError, useAddCatalog, useCatalogs } from '../../data/catalog-queries';
import { renderScreen } from '../render';
import { fails, loaded, mutation, succeeds } from '../test-data';

jest.mock('../../data/catalog-queries', () => ({
  ...jest.requireActual('../../data/catalog-queries'),
  useAddCatalog: jest.fn(),
  useCatalogs: jest.fn(),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  usePreventRemove: () => jest.fn(),
}));

const page = (id: string) => ({ pathname: '/books/catalog/[id]', params: { id } });
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useCatalogs).mockReturnValue(loaded([]));
});

it('adds a catalog with a sign-in, and opens it', async () => {
  const add = succeeds('c1');
  jest.mocked(useAddCatalog).mockReturnValue(mutation(add));
  const user = await renderScreen(<BooksCatalogs />);
  expect(screen.getByRole('button', { name: 'Add catalog' })).toBeDisabled();
  await user.type(screen.getByLabelText('Address'), 'https://books.example.com/opds');
  await user.type(screen.getByLabelText('User name, if it asks for one'), 'me');
  await user.type(screen.getByLabelText('Password'), 'secret');
  expect(screen.getByLabelText('Password').props['secureTextEntry']).toBe(true);
  await user.press(screen.getByRole('button', { name: 'Add catalog' }));
  expect(add).toHaveBeenCalledWith(
    { url: 'https://books.example.com/opds', user: 'me', password: 'secret' },
    expect.anything(),
  );
  expect(router.push).toHaveBeenCalledWith(page('c1'));
  expect(screen.getByLabelText('Password')).toHaveDisplayValue('');
});

it('says why a catalog can’t be added, and offers one that works', async () => {
  const add = fails(new CatalogError('sign-in'));
  jest.mocked(useAddCatalog).mockReturnValue(mutation(add));
  const user = await renderScreen(<BooksCatalogs />);
  await user.press(screen.getByTestId('books-catalogs-gutenberg'));
  expect(add.mock.calls[0]?.[0]).toMatchObject({ url: 'https://www.gutenberg.org/ebooks.opds/' });
  expect(screen.getByTestId('books-catalogs-error')).toHaveTextContent(/user name or password/);
});

it('opens a catalog, and does not offer one that is there', async () => {
  jest.mocked(useAddCatalog).mockReturnValue(mutation());
  jest
    .mocked(useCatalogs)
    .mockReturnValue(
      loaded([{ id: 'g', title: 'PG', url: 'https://www.gutenberg.org/ebooks.opds/' }]),
    );
  const user = await renderScreen(<BooksCatalogs />);
  expect(screen.queryByTestId('books-catalogs-gutenberg')).not.toBeOnTheScreen();
  await user.press(screen.getByTestId('books-catalog-g'));
  expect(router.push).toHaveBeenCalledWith(page('g'));
});
