import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Share } from 'react-native';

import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { runMutation } from '@/lib/db/testing/hooks';
import { readSecret } from '@/lib/secrets';

import { renderHealth, storedHealth, storeSession } from '../testing';
import { NewWorkoutsScreen } from './index';
import { askClaude } from '../../data/coach-client';
import { useSaveCustomExercise } from '../../data/health-queries';
import { healthPlanDays } from '../../data/schema';
import { useStartWorkout } from '../../data/session-queries';
import { readSession } from '../../data/session-store';
import { exercise, session } from '../../domain/test-data';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('@/lib/secrets', () => jest.requireActual('../testing-mocks').mockSecrets());
jest.mock('../../data/coach-client');
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-22' }));

const user = userEvent.setup();
const answer = JSON.stringify({
  why: 'Squats instead of swings.',
  workouts: [
    {
      kind: 'strength-legs',
      exercises: [{ id: 'kb-goblet-squat', sets: 3, reps: 8, kg: 16 }, { id: 'kb-made-up' }],
    },
  ],
});

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
  jest.mocked(readSecret).mockResolvedValue(null);
  jest.mocked(useLocalSearchParams).mockReturnValue({});
});

const startLegs = async (date: string) => {
  const id = await runMutation(useStartWorkout, {
    data: await storedHealth(),
    date,
    kind: 'strength-legs',
    title: 'Legs',
  });
  return readSession(id)?.exercises ?? [];
};

describe('NewWorkoutsScreen', () => {
  it('goes through the Claude app: send, paste, look, use, and the next workout has them', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await renderHealth(<NewWorkoutsScreen />);
    await user.type(await screen.findByTestId('health-new-workouts-wish'), 'Bored of swings');
    await user.press(await screen.findByTestId('health-new-workouts-send'));
    expect(share.mock.lastCall?.[0]).toMatchObject({
      message: expect.stringContaining('Bored of swings'),
    });

    await user.paste(screen.getByTestId('health-new-workouts-answer'), answer);
    const legs = screen.getByTestId('health-new-workouts-strength-legs');
    expect(within(legs).getByText('3 × 8, 16 kg')).toBeOnTheScreen();
    expect(screen.getByTestId('health-new-workouts-notes')).toHaveTextContent(
      /Squats instead of swings.*Stays as it is: Upper body.*left out: kb-made-up/,
    );
    expect((await storedHealth()).workouts).toEqual([]);

    await user.press(screen.getByTestId('health-new-workouts-use'));
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect((await storedHealth()).workouts).toMatchObject([
      { startsOn: '2026-12-28', kind: 'strength-legs' },
    ]);
    const exercises = await startLegs('2026-12-29');
    expect(exercises.map((entry) => entry.exerciseId)).toEqual(['kb-goblet-squat']);
    expect(exercises[0]?.sets.filter((set) => !set.warmup)).toHaveLength(3);
  });

  it('asks here with a key, and says when the answer can’t be read', async () => {
    jest.mocked(readSecret).mockResolvedValue('key');
    jest.mocked(askClaude).mockResolvedValueOnce('Sorry, no.').mockResolvedValueOnce(answer);
    await renderHealth(<NewWorkoutsScreen />);
    await user.press(await screen.findByTestId('health-new-workouts-ask'));
    expect(await screen.findByTestId('health-new-workouts-unread')).toBeOnTheScreen();
    await user.press(screen.getByTestId('health-new-workouts-ask'));
    expect(await screen.findByTestId('health-new-workouts-use')).toBeOnTheScreen();
    expect(screen.queryByTestId('health-new-workouts-unread')).toBeNull();
  });

  it('puts the old exercises back', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ week: '2026-12-21' });
    await renderHealth(<NewWorkoutsScreen />);
    await user.paste(await screen.findByTestId('health-new-workouts-answer'), answer);
    await user.press(screen.getByTestId('health-new-workouts-use'));
    await user.press(await screen.findByTestId('health-new-workouts-restore'));
    await waitFor(() => expect(screen.queryByTestId('health-new-workouts-pending')).toBeNull());
    expect((await storedHealth()).workouts).toEqual([]);
  });

  it('has nothing to change in a week without strength days', async () => {
    getDb()
      .insert(healthPlanDays)
      .values({ week: 'default', weekday: 1, kind: 'run', title: 'Run', time: '06:00' })
      .run();
    await renderHealth(<NewWorkoutsScreen />);
    expect(await screen.findByTestId('health-new-workouts-none')).toBeOnTheScreen();
  });
});

it('starts a workout with the user’s own exercise of last time in it', async () => {
  const id = await runMutation(useSaveCustomExercise, {
    name: 'Ring row',
    equipment: 'other',
    weights: 0,
    perSide: false,
    timed: false,
    muscles: ['lats'],
    note: '',
    looksLike: null,
  });
  storeSession(
    session('2026-12-15', [exercise(id, [[0, 12]], { name: 'Ring row', weights: 0 })], {
      kind: 'strength-legs',
    }),
  );
  expect((await startLegs('2026-12-22')).map((entry) => entry.name)).toEqual(['Ring row']);
});
