import { screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { BooksDetails } from './index';
import { useBookItem, useSaveDetails } from '../../data/shelf-queries';
import { renderScreen } from '../render';
import { fails, item, loaded, mutation, succeeds } from '../test-data';

jest.mock('../../data/shelf-queries');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  usePreventRemove: () => jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useBookItem).mockReturnValue(loaded(item()));
});

it('saves a new title and author, and closes', async () => {
  const save = succeeds();
  jest.mocked(useSaveDetails).mockReturnValue(mutation(save));
  const user = await renderScreen(<BooksDetails id="b1" />);
  await user.clear(screen.getByLabelText('Title'));
  await user.press(screen.getByRole('button', { name: 'Save' }));
  expect(screen.getByTestId('books-details-error')).toHaveTextContent('Enter a title.');
  expect(save).not.toHaveBeenCalled();

  await user.type(screen.getByLabelText('Title'), 'Druga knjiga Seoba');
  await user.press(screen.getByRole('button', { name: 'Save' }));
  expect(save).toHaveBeenCalledWith(
    { id: 'b1', title: 'Druga knjiga Seoba', author: 'Miloš Crnjanski' },
    expect.anything(),
  );
  expect(router.back).toHaveBeenCalledTimes(1);
});

it('stays open when saving fails, and can be tried again', async () => {
  const save = fails(new Error('disk full'));
  jest.mocked(useSaveDetails).mockReturnValue(mutation(save));
  const user = await renderScreen(<BooksDetails id="b1" />);
  await user.press(screen.getByRole('button', { name: 'Save' }));
  await user.press(screen.getByRole('button', { name: 'Save' }));
  expect(screen.getByTestId('books-details-error')).toHaveTextContent(
    'Could not save it. Try again.',
  );
  expect(save).toHaveBeenCalledTimes(2);
  expect(router.back).not.toHaveBeenCalled();
});
