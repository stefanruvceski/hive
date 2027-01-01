import { act, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { BooksBooth } from './index';
import { forgetBooth, useBoothPage, useMakeBooth } from '../../data/booth-queries';
import { BookError } from '../../domain/problems';
import { renderScreen } from '../render';
import { failed, fails, loaded, mutation } from '../test-data';

jest.mock('../../data/booth-queries');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useIsFocused: () => true,
  usePreventRemove: () => jest.fn(),
}));

const make = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useMakeBooth).mockReturnValue(mutation(make));
  jest.mocked(useBoothPage).mockImplementation((turn) => loaded(`file:///booth-${turn}.png`));
});

it('shows a page, and another one on a tap', async () => {
  const user = await renderScreen(<BooksBooth />);
  expect(screen.getByTestId('books-booth-screen')).toBeOnTheScreen();
  expect(screen.getByTestId('books-booth-picture').props.source).toEqual([
    { uri: 'file:///booth-0.png' },
  ]);
  await user.press(screen.getByRole('button', { name: 'Show another page' }));
  expect(screen.getByTestId('books-booth-picture').props.source).toEqual([
    { uri: 'file:///booth-1.png' },
  ]);
  await screen.unmount();
  expect(forgetBooth).toHaveBeenCalled();
});

it('makes a book of the rounds chosen and takes it to the reader', async () => {
  const user = await renderScreen(<BooksBooth />);
  expect(screen.getByTestId('books-booth-count')).toHaveTextContent(/^16 photos/);
  await user.press(screen.getByRole('radio', { name: '7' }));
  expect(screen.getByTestId('books-booth-count')).toHaveTextContent(/^28 photos/);
  await user.press(screen.getByRole('button', { name: 'Put it on the Picco' }));
  const [input, options] = make.mock.calls[0] ?? [];
  expect(input).toMatchObject({ rounds: 7, signal: { aborted: false } });
  await act(async () => input.onProgress(0.4));
  expect(screen.getByText('Making the book… 40 %')).toBeOnTheScreen();
  await act(async () => {
    options.onSuccess('b1');
    options.onSettled();
  });
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/books/send/[id]',
    params: { id: 'b1' },
  });
  // Sending opens over this screen: no second book meanwhile.
  await user.press(screen.getByTestId('books-booth-make'));
  expect(make).toHaveBeenCalledTimes(1);
});

it('stops making the book when asked, and makes another after', async () => {
  const user = await renderScreen(<BooksBooth />);
  await user.press(screen.getByTestId('books-booth-make'));
  const [input, options] = make.mock.calls[0] ?? [];
  await user.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(input.signal.aborted).toBe(true);
  await act(async () => {
    options.onError(new Error('Stopped'));
    options.onSettled();
  });
  await user.press(screen.getByTestId('books-booth-make'));
  expect(make).toHaveBeenCalledTimes(2);
});

it('says what went wrong with the book, and with the page', async () => {
  const damaged = new BookError('damaged');
  jest.mocked(useMakeBooth).mockReturnValue(mutation(fails(damaged), { error: damaged }));
  await renderScreen(<BooksBooth />);
  expect(screen.getByTestId('books-booth-error')).toHaveTextContent(/damaged/);
  await screen.unmount();

  jest.mocked(useMakeBooth).mockReturnValue(mutation(make));
  jest.mocked(useBoothPage).mockReturnValue(failed(new BookError('damaged')));
  await renderScreen(<BooksBooth />);
  expect(screen.getByTestId('books-booth-error')).toHaveTextContent(/damaged/);
  expect(screen.queryByTestId('books-booth-picture')).not.toBeOnTheScreen();
});
