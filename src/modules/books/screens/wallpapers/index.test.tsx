import { screen } from '@testing-library/react-native';

import { hideSnackbar } from '@/components/ui/snackbar';

import { BooksWallpapers } from './index';
import { useStorePictures, useTake } from '../../data/store-queries';
import { BooxError } from '../../domain/boox';
import { renderScreen } from '../render';
import { fails, mutation, pages, succeeds } from '../test-data';

jest.mock('../../data/store-queries');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  usePreventRemove: () => jest.fn(),
}));

const calm = {
  id: 'w1',
  title: 'Calm',
  url: 'https://static-us.boox.com/a.png',
  preview: 'https://static-us.boox.com/a.png?small',
};
beforeEach(() => {
  jest.clearAllMocks();
  hideSnackbar();
  jest.mocked(useStorePictures).mockReturnValue(pages({ total: 1, items: [calm] }));
});

it('puts a wallpaper on the shelf with one tap', async () => {
  const take = succeeds({ isNew: true });
  jest.mocked(useTake).mockReturnValue(mutation(take));
  const user = await renderScreen(<BooksWallpapers />);
  await user.press(screen.getByRole('button', { name: 'Add Calm to your shelf' }));
  expect(take).toHaveBeenCalledWith(
    { from: 'wallpapers', url: calm.url, title: 'Calm', author: '' },
    expect.anything(),
  );
  expect(screen.getByText('Calm is on your shelf.')).toBeOnTheScreen();
});

it('says why it could not, and that there are none', async () => {
  jest.mocked(useTake).mockReturnValue(mutation(fails(new BooxError('offline'))));
  const user = await renderScreen(<BooksWallpapers />);
  await user.press(screen.getByTestId('books-wallpaper-w1'));
  expect(screen.getByText(/Can’t reach BOOX/)).toBeOnTheScreen();
  await screen.unmount();
  jest.mocked(useStorePictures).mockReturnValue(pages({ total: 0, items: [] }));
  await renderScreen(<BooksWallpapers />);
  expect(screen.getByTestId('books-wallpapers-empty')).toBeOnTheScreen();
});
