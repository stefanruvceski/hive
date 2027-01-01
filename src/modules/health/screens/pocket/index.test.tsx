import { act, screen, userEvent } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { openTestDatabase } from '@/lib/db/testing';
import { handedOverBook } from '@/utils/made-book';

import { PocketScreen } from './index';
import { useMakePocketBook, usePocketDrawing } from '../../data/pocket-queries';
import { renderHealth } from '../testing';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-22' }));
jest.mock('../../data/pocket-queries');

const user = userEvent.setup();
const make = jest.fn();

beforeEach(async () => {
  jest.clearAllMocks();
  jest.mocked(useLocalSearchParams).mockReturnValue({});
  jest.mocked(useMakePocketBook).mockReturnValue({ mutate: make } as never);
  jest.mocked(usePocketDrawing).mockReturnValue({ data: 'file:///1.png', isError: false } as never);
  await openTestDatabase();
});

it('shows today’s workout, makes its book and hands it to Books', async () => {
  await renderHealth(<PocketScreen />);
  expect(await screen.findByTestId('health-pocket-workout-value')).toHaveTextContent('Today');
  expect(screen.getByLabelText(/^Goblet squat, where it starts/)).toBeOnTheScreen();
  expect(usePocketDrawing).toHaveBeenLastCalledWith('kb-goblet-squat', expect.any(Number));
  await user.press(screen.getByRole('radio', { name: 'Two-hand swing' }));
  expect(usePocketDrawing).toHaveBeenLastCalledWith('kb-swing', expect.any(Number));

  await user.press(screen.getByRole('button', { name: 'Make the book' }));
  const [input, options] = make.mock.calls[0] ?? [];
  expect(input.workout.title).toBe('Legs');
  await act(async () => input.onProgress(0.5));
  expect(screen.getByTestId('health-pocket-progress')).toHaveTextContent(/50 %/);
  await act(async () => {
    options.onSuccess('file:///workout.epub');
    options.onSettled();
  });
  const route = jest.mocked(router.push).mock.lastCall?.[0];
  const share = typeof route === 'object' ? String(route.params?.share) : '';
  expect(route).toMatchObject({ pathname: '/books/shared/[share]' });
  expect(handedOverBook(share)).toBe('file:///workout.epub');
  // Books is opening: another tap must not make it again under its hands.
  await user.press(screen.getByTestId('health-pocket-make'));
  expect(make).toHaveBeenCalledTimes(1);
});

it('stops when asked, and when the screen is left', async () => {
  await renderHealth(<PocketScreen />);
  await user.press(await screen.findByTestId('health-pocket-make'));
  const first = make.mock.calls[0]?.[0].signal;
  await user.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(first.aborted).toBe(true);
  await act(async () => {
    make.mock.calls[0]?.[1].onError(new Error('Stopped'));
    make.mock.calls[0]?.[1].onSettled();
  });
  await user.press(screen.getByTestId('health-pocket-make'));
  const second = make.mock.calls[1]?.[0].signal;
  expect(second.aborted).toBe(false);
  await screen.unmount();
  expect(second.aborted).toBe(true);
});

it('takes the next strength day when the asked one has none', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ date: '2026-12-23' });
  await renderHealth(<PocketScreen />);
  expect(await screen.findByText('Upper body')).toBeOnTheScreen();
});

it('offers to draw again when that failed, and says when there is nothing to draw', async () => {
  const refetch = jest.fn();
  jest
    .mocked(usePocketDrawing)
    .mockReturnValue({ data: undefined, isError: true, error: new Error('x'), refetch } as never);
  await renderHealth(<PocketScreen />);
  await user.press(await screen.findByTestId('health-pocket-drawing-error-retry'));
  expect(refetch).toHaveBeenCalledTimes(1);
  await screen.unmount();
  jest.mocked(usePocketDrawing).mockReturnValue({ data: null, isError: false } as never);
  await renderHealth(<PocketScreen />);
  expect(await screen.findByText(/no drawing for this one/)).toBeOnTheScreen();
});
