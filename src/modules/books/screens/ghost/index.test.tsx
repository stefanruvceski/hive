import { screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { BooksGhost } from './index';
import { forgetGhost, useDrawGhost, useSaveGhost } from '../../data/ghost-queries';
import { BookError } from '../../domain/problems';
import { renderScreen } from '../render';
import { fails, mutation, succeeds } from '../test-data';

jest.mock('../../data/ghost-queries', () => ({
  canTakePhoto: true,
  forgetGhost: jest.fn(),
  useDrawGhost: jest.fn(),
  useSaveGhost: jest.fn(),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  usePreventRemove: () => jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useSaveGhost).mockReturnValue(mutation());
});

it('draws a photo, lets the pages be turned, and takes the book to the reader', async () => {
  const draw = succeeds(['file:///p1.png', 'file:///p2.png']);
  const save = succeeds('b1');
  jest.mocked(useDrawGhost).mockReturnValue(mutation(draw));
  jest.mocked(useSaveGhost).mockReturnValue(mutation(save));
  const user = await renderScreen(<BooksGhost />);
  await user.press(screen.getByRole('button', { name: 'Take a photo' }));
  const [input] = draw.mock.calls[0] ?? [];
  expect(input).toMatchObject({ source: 'camera', signal: { aborted: false } });

  expect(screen.getByText('Tap to turn the page: 1 of 2')).toBeOnTheScreen();
  await user.press(screen.getByTestId('books-ghost-page'));
  expect(screen.getByText('Tap to turn the page: 2 of 2')).toBeOnTheScreen();
  await user.type(screen.getByLabelText('Last words, after the face'), 'Boo');
  // Another photo, or none after all, does not take the words away.
  await user.press(screen.getByRole('button', { name: 'Take another photo' }));
  expect(screen.getByLabelText('Last words, after the face')).toHaveDisplayValue('Boo');
  await user.press(screen.getByRole('button', { name: 'Put it on the Picco' }));
  expect(save).toHaveBeenCalledWith(
    { pages: ['file:///p1.png', 'file:///p2.png'], message: 'Boo' },
    expect.anything(),
  );
  expect(router.replace).toHaveBeenCalledWith({
    pathname: '/books/send/[id]',
    params: { id: 'b1' },
  });
  // The photo of a friend does not stay behind.
  await screen.unmount();
  expect(forgetGhost).toHaveBeenCalled();
  expect(draw.mock.calls.at(-1)?.[0]).toMatchObject({ signal: { aborted: true } });
});

it('stays as it was when no photo was taken', async () => {
  const draw = succeeds(null);
  jest.mocked(useDrawGhost).mockReturnValue(mutation(draw));
  const user = await renderScreen(<BooksGhost />);
  await user.press(screen.getByTestId('books-ghost-pick'));
  expect(draw.mock.calls[0]?.[0]).toMatchObject({ source: 'library' });
  expect(screen.queryByTestId('books-ghost-page')).not.toBeOnTheScreen();
});

it('asks for one photo, however quickly it is tapped', async () => {
  const draw = jest.fn();
  jest.mocked(useDrawGhost).mockReturnValue(mutation(draw));
  const user = await renderScreen(<BooksGhost />);
  await user.press(screen.getByTestId('books-ghost-take'));
  await user.press(screen.getByTestId('books-ghost-pick'));
  expect(draw).toHaveBeenCalledTimes(1);
});

it('shows that it is drawing, and what went wrong', async () => {
  jest.mocked(useDrawGhost).mockReturnValue(mutation(jest.fn(), { isPending: true }));
  await renderScreen(<BooksGhost />);
  expect(screen.getByTestId('books-ghost-drawing')).toBeOnTheScreen();
  await screen.unmount();
  const error = new BookError('no-camera');
  jest.mocked(useDrawGhost).mockReturnValue(mutation(fails(error), { error }));
  await renderScreen(<BooksGhost />);
  expect(screen.getByTestId('books-ghost-error')).toHaveTextContent(/may not use the camera/);
});
