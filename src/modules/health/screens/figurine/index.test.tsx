import { act, screen, userEvent } from '@testing-library/react-native';
import { useLocalSearchParams } from 'expo-router';

import { openTestDatabase } from '@/lib/db/testing';

import { FigurineScreen } from './index';
import { useFigurine, useShareFigurine } from '../../data/figurine-queries';
import { exercise, session } from '../../domain/test-data';
import { renderHealth, storeSession } from '../testing';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('../../data/figurine-queries');

const user = userEvent.setup();
const share = jest.fn();
const size = { wide: 58, deep: 64, high: 139 };
const shown = () => jest.mocked(useFigurine).mock.lastCall;

beforeEach(async () => {
  jest.clearAllMocks();
  jest.mocked(useLocalSearchParams).mockReturnValue({});
  jest.mocked(useShareFigurine).mockReturnValue({ mutate: share, isPending: false } as never);
  jest
    .mocked(useFigurine)
    .mockReturnValue({ data: { uri: 'file:///1.png', size }, isError: false } as never);
  await openTestDatabase();
});

const workout = () =>
  storeSession(
    session('2026-11-12', [
      exercise('kb-swing', [[32, 10]], { name: 'Two-hand swing' }),
      exercise('kb-goblet-squat', [[24, 8]], { name: 'Goblet squat' }),
    ]),
  );

it('shows the heaviest lift, follows the choices and makes the file', async () => {
  workout();
  await renderHealth(<FigurineScreen />);
  expect(await screen.findByLabelText('Figurine of Two-hand swing 32 kg')).toBeOnTheScreen();
  expect(screen.getByTestId('health-figurine-size-value')).toHaveTextContent('6 × 6 × 14 cm');
  expect(shown()?.[0]).toEqual({
    figure: 'kb-swing',
    kg: 32,
    moment: 'end',
    tall: 120,
    lines: ['32 kg', '12 Nov 2026'],
  });
  await user.press(screen.getByTestId('health-figurine-view-back'));
  await user.press(screen.getByTestId('health-figurine-moment-start'));
  await user.press(screen.getByTestId('health-figurine-height-90'));
  await user.clear(screen.getByLabelText('Small'));
  await user.type(screen.getByLabelText('Small'), 'STEFAN');
  expect(shown()?.[0]).toMatchObject({ moment: 'start', tall: 90, lines: ['32 kg', 'STEFAN'] });
  expect(shown()?.[1]).toBe(155);

  await user.press(screen.getByRole('button', { name: 'Make the file' }));
  const [input, options] = share.mock.calls[0] ?? [];
  expect(input).toMatchObject({
    name: 'Two-hand swing 32 kg',
    plan: { lines: ['32 kg', 'STEFAN'] },
  });
  await act(async () => {
    options.onError(new Error('full'));
    options.onSettled();
  });
  await user.press(screen.getByTestId('health-figurine-make'));
  expect(share).toHaveBeenCalledTimes(2);
});

it('starts with the exercise it was opened from, and changes to another', async () => {
  workout();
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'kb-goblet-squat' });
  await renderHealth(<FigurineScreen />);
  expect(await screen.findByLabelText('Figurine of Goblet squat 24 kg')).toBeOnTheScreen();
  await user.press(screen.getByRole('radio', { name: 'Two-hand swing, 32 kg' }));
  expect(screen.getByLabelText('Large')).toHaveDisplayValue('32 kg');
});

it('says what to do without a lift, and offers to draw again when that failed', async () => {
  await renderHealth(<FigurineScreen />);
  expect(await screen.findByTestId('health-figurine-none')).toBeOnTheScreen();
  await screen.unmount();
  const refetch = jest.fn();
  jest
    .mocked(useFigurine)
    .mockReturnValue({ isError: true, error: new Error('x'), refetch } as never);
  workout();
  await renderHealth(<FigurineScreen />);
  await user.press(await screen.findByTestId('health-figurine-error-retry'));
  expect(refetch).toHaveBeenCalledTimes(1);
});
