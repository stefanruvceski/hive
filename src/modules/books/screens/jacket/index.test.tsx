import { screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { BooksJacket } from './index';
import { useJacket, useMakeJacket } from '../../data/jacket-queries';
import { useBookItem } from '../../data/shelf-queries';
import { renderScreen } from '../render';
import { fails, item, loaded, mutation, succeeds } from '../test-data';

jest.mock('../../data/shelf-queries');
jest.mock('../../data/jacket-queries');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  usePreventRemove: () => jest.fn(),
}));

const asked = () => jest.mocked(useJacket).mock.lastCall?.[0];

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useBookItem).mockReturnValue(loaded(item()));
  jest
    .mocked(useJacket)
    .mockImplementation(({ look }) => loaded({ uri: 'file:///1.png', isMade: look === 'made' }));
  jest.mocked(useMakeJacket).mockReturnValue(mutation(succeeds('p1')));
});

it('shows the cover, draws others, and sends the chosen one', async () => {
  const user = await renderScreen(<BooksJacket id="b1" />);
  expect(screen.getByTestId('books-jacket-picture')).toBeOnTheScreen();
  expect(asked()).toMatchObject({ look: 'book', turn: 0 });
  // Its own cover is what it is: a tap changes nothing.
  await user.press(screen.getByTestId('books-jacket-page'));
  expect(asked()).toMatchObject({ look: 'book', turn: 0 });
  await user.press(screen.getByRole('radio', { name: 'Drawn by Hive' }));
  await user.press(screen.getByRole('button', { name: 'Draw another one' }));
  expect(asked()).toMatchObject({ look: 'made', turn: 1 });
  await user.press(screen.getByRole('button', { name: 'Put it on the Picco' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/books/send/[id]', params: { id: 'p1' } });
});

it('draws one at once for a book without a cover, and says when it could not be kept', async () => {
  jest.mocked(useBookItem).mockReturnValue(loaded(item({ cover: null, coverUri: null })));
  const mutate = fails(new Error('full'));
  jest.mocked(useMakeJacket).mockReturnValue(mutation(mutate, { error: new Error('full') }));
  const user = await renderScreen(<BooksJacket id="b1" />);
  expect(asked()).toMatchObject({ look: 'made' });
  expect(screen.queryByTestId('books-jacket-look')).not.toBeOnTheScreen();
  await user.press(screen.getByTestId('books-jacket-make'));
  await user.press(screen.getByTestId('books-jacket-make'));
  expect(mutate).toHaveBeenCalledTimes(2);
  expect(router.push).not.toHaveBeenCalled();
  expect(screen.getByTestId('books-jacket-error')).toBeOnTheScreen();
});
