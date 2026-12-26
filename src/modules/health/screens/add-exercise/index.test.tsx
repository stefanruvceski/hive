import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';

import { AddExerciseScreen } from './index';
import { readSession } from '../../data/session-store';
import { exercise, session } from '../../domain/test-data';
import { renderHealth, storeSession } from '../testing';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-22' }));

const today = '2026-12-22';
const user = userEvent.setup();
const params = (value: Record<string, string>) =>
  jest.mocked(useLocalSearchParams).mockReturnValue(value);
const legs = session(
  today,
  [exercise('kb-goblet-squat', [[24, 10], [24, 9]], { name: 'Goblet squat' })], // prettier-ignore
  { id: 'w1', startedAt: '2026-12-22T05:00:00Z', finishedAt: '2026-12-22T05:50:00Z' },
);

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
});

describe('AddExerciseScreen', () => {
  it('puts the exercise at the end of the workout', async () => {
    storeSession({ ...legs, finished: false });
    params({ session: 'w1' });
    await renderHealth(<AddExerciseScreen />);
    await user.type(await screen.findByTestId('health-search'), 'halo');
    await user.press(await screen.findByTestId('health-exercise-kb-halo'));
    await waitFor(() => expect(readSession('w1')?.exercises).toHaveLength(2));
    expect(router.back).toHaveBeenCalled();
  });

  it('adds one exercise for two quick taps', async () => {
    storeSession({ ...legs, finished: false });
    params({ session: 'w1' });
    await renderHealth(<AddExerciseScreen />);
    await user.type(await screen.findByTestId('health-search'), 'halo');
    const halo = await screen.findByTestId('health-exercise-kb-halo');
    await act(async () => {
      for (let tap = 0; tap < 2; tap += 1) (halo.props as { onClick: (e: object) => void }).onClick({ stopPropagation: () => undefined }); // prettier-ignore
    });
    await waitFor(() => expect(readSession('w1')?.exercises).toHaveLength(2));
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('says so when the workout is gone', async () => {
    params({ session: 'nope' });
    await renderHealth(<AddExerciseScreen />);
    expect(await screen.findByTestId('health-add-gone')).toBeOnTheScreen();
  });

  it('stays open when the exercise could not be stored', async () => {
    storeSession({ ...legs, finished: false });
    params({ session: 'w1' });
    await renderHealth(<AddExerciseScreen />);
    await user.type(await screen.findByTestId('health-search'), 'halo');
    const halo = await screen.findByTestId('health-exercise-kb-halo');
    jest.spyOn(getDb(), 'transaction').mockImplementationOnce(() => {
      throw new Error('disk');
    });
    await user.press(halo);
    expect(router.back).not.toHaveBeenCalled();
    await user.press(halo);
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    expect(readSession('w1')?.exercises).toHaveLength(2);
  });
});
