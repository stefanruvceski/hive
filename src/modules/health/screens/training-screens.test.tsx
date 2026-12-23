// Everything around a workout: its result and the watch, one exercise, the clock, a day, sharing.
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';

import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';

import { AddExerciseScreen } from './add-exercise';
import { DayScreen } from './day';
import { DoneScreen } from './done';
import { ExerciseScreen } from './exercise';
import { OwnExerciseScreen } from './own-exercise';
import { ShareScreen } from './share';
import { StartScreen } from './start';
import { renderHealth, storeSession } from './testing';
import { TimerScreen } from './timer';
import { WorkoutsScreen } from './workouts';
import { copySetsToWatch, garminAccount } from '../data/garmin-client';
import { fetchReps } from '../data/intervals-client';
import { healthActivities } from '../data/schema';
import { ServiceError } from '../data/service-error';
import { readSession, readSessions } from '../data/session-store';
import { sharePicture } from '../data/share-picture';
import { activity, exercise, session } from '../domain/test-data';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    dismissTo: jest.fn(),
    canGoBack: () => true,
  },
  useLocalSearchParams: jest.fn(() => ({})),
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: jest.fn(),
  useIsFocused: () => true,
}));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(async () => undefined),
  deactivateKeepAwake: jest.fn(async () => undefined),
}));
jest.mock('@/lib/secrets', () => ({
  readSecret: jest.fn(async () => null),
  writeSecret: jest.fn(async () => undefined),
}));
jest.mock('../data/garmin-client');
jest.mock('../data/intervals-client');
jest.mock('../data/garmin-personal');
jest.mock('../data/coach-client');
jest.mock('../data/health-connect');
jest.mock('../data/share-picture', () => ({
  pictureSize: { width: 1080, height: 1350 },
  sharePicture: jest.fn(async () => undefined),
}));
jest.mock('../data/notice-notifications');
jest.mock('../data/old-backup-file');
jest.mock('../figure/figure-view', () => ({ FigureView: () => null }));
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
const addActivity = (date: string, type: string, more = {}) =>
  getDb()
    .insert(healthActivities)
    .values(activity(date, type, { name: `${type} of the day`, ...more }))
    .run();

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
  jest.mocked(garminAccount).mockResolvedValue('me@example.com');
});

describe('DoneScreen', () => {
  beforeEach(() => {
    storeSession(legs);
    params({ id: 'w1' });
  });

  it('copies the sets into the watch’s workout', async () => {
    jest.mocked(copySetsToWatch).mockResolvedValue({
      body: { activityId: 1, exerciseSets: [] },
      phone: 2,
      watch: 2,
      paired: 2,
      workSeconds: 70,
      restSeconds: 180,
      rests: 1,
    });
    await renderHealth(<DoneScreen />);
    expect(await screen.findByTestId('health-done-lifted')).toHaveTextContent(/456/);
    await user.press(await screen.findByTestId('health-watch-copy'));
    expect(await screen.findByText('On your watch ✓')).toBeOnTheScreen();
    expect(screen.getByTestId('health-watch-status')).toHaveTextContent(/All 2 sets copied/);
    expect(readSession('w1')).toMatchObject({ workSeconds: 70, restSeconds: 180, rests: 1 });
    expect(readSession('w1')?.watchSyncedAt).not.toBeNull();
  });

  it('waits for the watch to sync, and explains errors', async () => {
    jest.mocked(copySetsToWatch).mockResolvedValueOnce(null);
    await renderHealth(<DoneScreen />);
    await user.press(await screen.findByTestId('health-watch-copy'));
    expect(await screen.findByTestId('health-watch-waiting')).toBeOnTheScreen();
    jest.mocked(copySetsToWatch).mockRejectedValueOnce(new ServiceError('It ran out.', true));
    await user.press(screen.getByTestId('health-watch-copy'));
    expect(await screen.findByTestId('health-watch-error')).toHaveTextContent('It ran out.');
    await user.press(screen.getByTestId('health-watch-again'));
    expect(router.push).toHaveBeenCalledWith('/health/connections');
    expect(readSession('w1')?.watchSyncedAt).toBeNull();
  });

  it('offers to try again when the sign-in can’t be read', async () => {
    jest.mocked(garminAccount).mockRejectedValueOnce(new Error('keychain'));
    await renderHealth(<DoneScreen />);
    await user.press(await screen.findByTestId('health-watch-error-retry'));
    expect(await screen.findByTestId('health-watch-copy')).toBeOnTheScreen();
  });

  it('asks to sign in first', async () => {
    jest.mocked(garminAccount).mockResolvedValue(null);
    await renderHealth(<DoneScreen />);
    await user.press(await screen.findByTestId('health-watch-connect'));
    expect(router.push).toHaveBeenCalledWith('/health/connections');
  });
});

describe('ExerciseScreen', () => {
  it('shows how to do it and how it went, and adds it to today', async () => {
    storeSession({ ...legs, date: '2026-12-15' });
    params({ id: 'kb-goblet-squat' });
    await renderHealth(<ExerciseScreen />);
    // The library is read when the first exercise opens.
    expect(
      await screen.findByTestId('health-exercise-steps', {}, { timeout: 10_000 }),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('health-exercise-history-value')).toHaveTextContent('best 24 kg × 9');
    await user.press(screen.getByTestId('health-figure-view-side'));
    await user.press(screen.getByTestId('health-figure-play'));
    expect(screen.getByLabelText('Play')).toBeOnTheScreen();
    await user.press(screen.getByTestId('health-figure-slow'));
    await user.press(screen.getByTestId('health-bell-16'));
    expect(screen.getByTestId('health-bell-16')).toBeChecked();
    await user.press(screen.getByTestId('health-exercise-add'));
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    const open = readSessions().find((entry) => !entry.finished);
    expect(open).toMatchObject({ date: today, title: 'Legs' });
    expect(open?.exercises[0]?.exerciseId).toBe('kb-goblet-squat');
  }, 15_000);
});

describe('OwnExerciseScreen', () => {
  it('makes an exercise that can be found, opened and removed', async () => {
    params({});
    const first = await renderHealth(<OwnExerciseScreen />);
    await user.type(screen.getByTestId('health-own-name'), 'Machine row');
    await user.press(screen.getByTestId('health-own-weights-0'));
    await user.press(screen.getByTestId('health-own-side'));
    await user.press(screen.getByTestId('health-own-muscle-lats'));
    await user.press(screen.getByTestId('health-own-like-kb-row'));
    await user.press(screen.getByTestId('health-own-save'));
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    const [own] = first.getQueryData<{ id: string }[]>(['health', 'custom-exercises']) ?? [];
    const stored = own ?? { id: '' };
    await screen.unmount();

    params({ id: stored.id });
    await renderHealth(<ExerciseScreen />);
    expect(await screen.findByText('Machine row')).toBeOnTheScreen();
    await screen.unmount();
    await renderHealth(<OwnExerciseScreen />);
    await user.press(await screen.findByTestId('health-own-remove'));
    await waitFor(() =>
      expect(router.dismissTo).toHaveBeenCalledWith({
        pathname: '/health',
        params: { tab: 'train' },
      }),
    );
  });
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
});

describe('two quick taps', () => {
  it('add one exercise', async () => {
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
});

describe('AddExerciseScreen without its workout', () => {
  it('says so instead of doing nothing', async () => {
    params({ session: 'nope' });
    await renderHealth(<AddExerciseScreen />);
    expect(await screen.findByTestId('health-add-gone')).toBeOnTheScreen();
  });
});

describe('StartScreen', () => {
  it('opens today’s workout at once', async () => {
    await renderHealth(<StartScreen />);
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    expect(readSessions()).toHaveLength(1);
  });
});

describe('TimerScreen', () => {
  it('counts rounds against the clock and logs them as sets', async () => {
    params({ id: 'push-pull-12' });
    await renderHealth(<TimerScreen />);
    await user.press(await screen.findByTestId('health-station-1-bell-24'));
    await user.press(screen.getByTestId('health-timer-start'));
    expect(screen.getByTestId('health-clock-phase')).toHaveTextContent('Get ready');
    await user.press(screen.getByTestId('health-clock-pause'));
    expect(screen.getByTestId('health-clock-phase')).toHaveTextContent('Paused');
    await user.press(screen.getByTestId('health-clock-pause'));
    // Five seconds to get to the bell.
    await waitFor(() => expect(screen.getByTestId('health-clock-lap')).toBeOnTheScreen(), {
      timeout: 8000,
      interval: 200,
    });
    for (let index = 0; index < 4; index += 1) {
      await user.press(screen.getByTestId('health-clock-lap'));
    }
    expect(screen.getByTestId('health-clock-exercise')).toHaveTextContent('One-arm row');
    // Back would lose the rounds: it asks first.
    expect(jest.mocked(usePreventRemove).mock.lastCall?.[0]).toBe(true);
    await user.press(screen.getByTestId('health-clock-end'));
    await waitFor(() => expect(readSessions()).toHaveLength(1));
    const [logged] = readSessions();
    expect(logged).toMatchObject({ title: 'Push and pull', finished: true });
    expect(logged?.exercises.map((entry) => entry.sets.length)).toEqual([2, 1, 1]);
    expect(logged?.exercises[1]?.sets[0]?.kg).toBe(24);
  }, 15_000);
});

describe('DayScreen', () => {
  it('compares the reps of an intense swim and shows every number', async () => {
    addActivity('2026-12-19', 'Swim', { id: 's', meters: 1600, seconds: 2400, averageHr: 140, maxHr: 172, load: 70, details: { calories: 500, zoneSeconds: [60, 600], zoneLimits: [120, 140] } }); // prettier-ignore
    const rep = { type: 'WORK', meters: 50, averageHr: null, maxHr: 170 };
    jest
      .mocked(fetchReps)
      .mockResolvedValue([45, 45, 46, 46].map((seconds) => ({ ...rep, seconds })));
    params({ date: '2026-12-19' });
    await renderHealth(<DayScreen />);
    await waitFor(() =>
      expect(screen.getByTestId('health-verdict')).toHaveTextContent('Even reps, excellent'),
    );
    await user.press(screen.getByTestId('health-activity-s-more'));
    expect(screen.getByLabelText('Calories, 500 kcal')).toBeOnTheScreen();
    expect(screen.getByLabelText('Zone 2, from 120 bpm, 10 min')).toBeOnTheScreen();
  });

  it('checks off a missed day and takes it back', async () => {
    addActivity('2026-12-14', 'Swim');
    params({ date: '2026-12-18' });
    await renderHealth(<DayScreen />);
    expect(await screen.findByText('Missed')).toBeOnTheScreen();
    await user.press(screen.getByTestId('health-day-check'));
    expect(await screen.findByText('Not done after all')).toBeOnTheScreen();
    await user.press(screen.getByTestId('health-day-check'));
    expect(await screen.findByText('Missed')).toBeOnTheScreen();
  });

  it('logs the sets of a past day', async () => {
    params({ date: today });
    await renderHealth(<DayScreen />);
    await user.press(await screen.findByTestId('health-day-start'));
    await waitFor(() => expect(router.push).toHaveBeenCalled());
  });

  it('does not trust a date from a link', async () => {
    params({ date: "x'; drop table" });
    await renderHealth(<DayScreen />);
    expect(await screen.findByText('Today')).toBeOnTheScreen();
  });
});

describe('WorkoutsScreen and ShareScreen', () => {
  it('lists the watch and the phone together, once', async () => {
    storeSession(legs);
    addActivity(today, 'WeightTraining');
    addActivity('2026-11-20', 'Run', { meters: 5000 });
    await renderHealth(<WorkoutsScreen />);
    expect(await screen.findByText('December 2026')).toBeOnTheScreen();
    expect(screen.getByText('November 2026')).toBeOnTheScreen();
    expect(screen.queryByText('WeightTraining of the day')).toBeNull();
    await user.press(screen.getByTestId('health-workout-row-w1'));
    expect(router.push).toHaveBeenCalled();
  });

  it('shares a picture in the chosen look', async () => {
    storeSession(legs);
    params({ date: today });
    await renderHealth(<ShareScreen />);
    await user.press(await screen.findByTestId('health-share-color-accent'));
    await waitFor(() => expect(screen.getByTestId('health-share-color-accent')).toBeChecked());
    await user.press(screen.getByTestId('health-share-send'));
    await act(async () => undefined);
    expect(sharePicture).toHaveBeenCalledWith(expect.anything(), 'hive-2026-12-22');
  });

  it('has nothing to share on an empty day', async () => {
    params({ date: today });
    await renderHealth(<ShareScreen />);
    expect(await screen.findByTestId('health-share-empty')).toBeOnTheScreen();
  });
});
