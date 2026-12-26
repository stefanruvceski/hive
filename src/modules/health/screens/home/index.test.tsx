import { act, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { readSecret } from '@/lib/secrets';

import { HealthHome } from './index';
import { fetchIntervals } from '../../data/intervals-client';
import {
  healthActivities,
  healthNights,
  healthTimers,
  healthWeights,
  healthWellness,
} from '../../data/schema';
import { readSessions } from '../../data/session-store';
import { startClock } from '../../domain/clock';
import { addDays } from '../../domain/days';
import { activity, exercise, night, session, wellness } from '../../domain/test-data';
import { readyWorkouts } from '../../exercises/ready';
import { renderHealth, storeSession } from '../testing';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('expo-keep-awake', () => jest.requireActual('../testing-mocks').mockKeepAwake());
jest.mock('@/lib/secrets', () => jest.requireActual('../testing-mocks').mockSecrets());
jest.mock('../../data/intervals-client');
jest.mock('../../figure/figure-view', () => ({ FigureView: () => null }));
jest.mock('@expo/ui/community/datetime-picker', () => {
  const { Pressable } = jest.requireActual('react-native');
  const tomorrow = new Date(2026, 11, 23, 12);
  return {
    DateTimePicker: ({
      testID,
      onValueChange,
    }: {
      testID: string;
      onValueChange: (event: object, date: Date) => void;
    }) => <Pressable testID={testID} onPress={() => onValueChange({}, tomorrow)} />,
  };
});
// A Tuesday: legs, then sauna.
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-22' }));

const today = '2026-12-22';
const user = userEvent.setup();

/** Two months of a normal life. */
function fill() {
  const db = getDb();
  for (let back = 60; back >= 0; back -= 1) {
    const date = addDays(today, -back);
    db.insert(healthWellness)
      .values(
        wellness(date, {
          hrv: back === 0 ? 45 : 60,
          restingHr: 48,
          sleepSeconds: 26_000,
          steps: 6000,
        }),
      ) // prettier-ignore
      .run();
    if (back % 4 === 0) {
      db.insert(healthWeights)
        .values({ date, kg: 80 + back / 20, source: 'watch' })
        .run();
    }
    if (back < 10) {
      db.insert(healthNights)
        .values(
          night(date, [
            ['light', 200],
            ['deep', 90],
            ['rem', 100],
            ['awake', 5],
            ['light', 60],
          ]),
        ) // prettier-ignore
        .run();
    }
    if (back > 0 && back % 7 === 1) {
      db.insert(healthActivities)
        .values(activity(date, 'Swim', { meters: 2000, seconds: 2700 - back, averageHr: 125 }))
        .run();
    }
    if (back > 0 && back % 7 === 0) {
      storeSession(session(date, [exercise('kb-swing', [[16, 8 + (back % 2)]])], { saunaMinutes: 15 })); // prettier-ignore
    }
  }
}

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
  jest.mocked(useLocalSearchParams).mockReturnValue({});
});

describe('HealthHome', () => {
  it('welcomes a new user and leads to the connections', async () => {
    await renderHealth(<HealthHome />);
    expect(await screen.findByTestId('health-title')).toHaveTextContent('Legs');
    await user.press(await screen.findByTestId('health-welcome-connect'));
    expect(router.push).toHaveBeenCalledWith('/health/connections');
    // Nothing was planned before today, so nothing was missed.
    expect(screen.queryByText('Missed')).toBeNull();
  });

  it('starts today’s workout', async () => {
    await renderHealth(<HealthHome />);
    await user.press(await screen.findByTestId('health-start'));
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    const [started] = readSessions();
    expect(started).toMatchObject({ date: today, kind: 'strength-legs', finished: false });
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/health/workout/[id]',
      params: { id: started?.id },
    });
  });

  it('checks a day off, and offers a rest day after a bad night', async () => {
    fill();
    await renderHealth(<HealthHome />);
    expect(await screen.findByTestId('health-readiness')).toHaveTextContent('Low');
    await user.press(screen.getByTestId('health-swap'));
    await waitFor(() =>
      expect(screen.getByTestId('health-title')).toHaveTextContent('Rest + walk'),
    );
    await user.press(screen.getByTestId('health-check-off'));
    await waitFor(() =>
      expect(within(screen.getByTestId('health-today')).getByText('Done ✓')).toBeOnTheScreen(),
    );
  });

  it('shows the week in cards and dismisses news', async () => {
    fill();
    await renderHealth(<HealthHome />);
    expect(await screen.findByTestId('health-news-title')).toHaveTextContent('Recovery is low');
    await user.press(screen.getByTestId('health-news-dismiss'));
    await waitFor(() => expect(screen.queryByText('Recovery is low')).toBeNull());
    for (const id of ['rings', 'recovery', 'plan-card', 'goals', 'sleep', 'coach-week']) {
      expect(screen.getByTestId(`health-${id}`)).toBeOnTheScreen();
    }
    await user.press(screen.getByTestId('health-day-2026-12-21'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/health/day/[date]',
      params: { date: '2026-12-21' },
    });
  });

  it('finds exercises by muscle on the Train tab', async () => {
    await renderHealth(<HealthHome />);
    await user.press(await screen.findByTestId('health-tab-train'));
    expect(screen.getByTestId('health-found')).toHaveTextContent('135 exercises');
    await user.type(screen.getByTestId('health-search'), 'pull-up');
    await user.press(await screen.findByTestId('health-exercise-bar-pull-up'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/health/exercise/[id]',
      params: { id: 'bar-pull-up' },
    });
    await user.clear(screen.getByTestId('health-search'));
    await user.type(screen.getByTestId('health-search'), 'qwerty');
    await user.press(await screen.findByTestId('health-add-own'));
    expect(router.push).toHaveBeenLastCalledWith('/health/own-exercise');
  });

  it('draws the longer view on the Trends tab', async () => {
    fill();
    await renderHealth(<HealthHome />);
    await user.press(await screen.findByTestId('health-tab-trends'));
    for (const id of [
      'month',
      'challenges',
      'strength',
      'trend-swim-pace',
      'trend-hrv',
      'trend-stages',
      'trend-weight',
    ]) {
      expect(screen.getByTestId(`health-${id}`)).toBeOnTheScreen();
    }
    await user.press(screen.getByTestId('health-month-back'));
    expect(screen.getByTestId('health-month-title')).toHaveTextContent('November 2026');
    await user.press(screen.getByTestId('health-range-52'));
    expect(screen.getByTestId('health-chart-hrv')).toBeOnTheScreen();
  });

  it('adds a weight on the Body tab, and refuses what is not one', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ tab: 'body' });
    await renderHealth(<HealthHome />);
    await user.press(await screen.findByTestId('health-weight-add'));
    await user.type(screen.getByTestId('health-weight-kg'), '8');
    expect(screen.getByTestId('health-weight-kg-error')).toBeOnTheScreen();
    await user.type(screen.getByTestId('health-weight-kg'), '1,5');
    await user.press(screen.getByTestId('health-weight-save'));
    await waitFor(() =>
      expect(screen.getByTestId('health-weight-value')).toHaveTextContent('81,5 kg'),
    );
  });

  it('reads the watch when pulled down', async () => {
    jest.mocked(readSecret).mockImplementation(async (name) => (name === 'health.intervals' ? 'k' : null)); // prettier-ignore
    jest.mocked(fetchIntervals).mockResolvedValue({
      activities: [activity('2026-12-21', 'Swim', { meters: 2100, seconds: 2700 })],
      fromStrava: 0,
      wellness: [],
      weights: [],
      since: '2026-09-01',
    });
    await renderHealth(<HealthHome />);
    const list = await screen.findByTestId('health-week');
    (list.props as { refreshControl: { props: { onRefresh: () => void } } }).refreshControl.props.onRefresh(); // prettier-ignore
    await waitFor(() =>
      expect(within(screen.getByTestId('health-plan-2026-12-21')).getByText('✓')).toBeOnTheScreen(),
    );
  });

  describe('today’s numbers', () => {
    const store = (more: Parameters<typeof wellness>[1]) =>
      getDb().insert(healthWellness).values(wellness(today, more)).run();
    const amount = (ring: string) => screen.getByTestId(`health-ring-${ring}-amount`);

    it('says under each ring how much of how much', async () => {
      store({ steps: 246, sleepSeconds: 21_420, sleepScore: 81.6 });
      await renderHealth(<HealthHome />);
      expect(await screen.findByTestId('health-rings')).toBeOnTheScreen();
      expect(amount('steps')).toHaveTextContent('246 / 8.000');
      expect(amount('minutes')).toHaveTextContent('0 / 45 min');
      // As on the cards below, and not "6".
      expect(amount('sleep')).toHaveTextContent('5h 57m / 7h 30m');
      expect(screen.getByLabelText('Sleep, 5h 57m / 7h 30m')).toBeOnTheScreen();
      expect(screen.getByLabelText('Steps, 246 / 8.000 steps')).toBeOnTheScreen();
      expect(within(screen.getByTestId('health-recovery')).getByText('5h 57m')).toBeOnTheScreen();
    });

    it('never says an open ring has reached its goal', async () => {
      store({ steps: 7996 });
      getDb()
        .insert(healthActivities)
        .values(activity(today, 'Run', { seconds: 44.8 * 60 }))
        .run();
      await renderHealth(<HealthHome />);
      expect(await screen.findByTestId('health-ring-steps')).toHaveTextContent(/^7,9k/);
      expect(amount('minutes')).toHaveTextContent('44 / 45 min');
    });

    it('shows the watch’s sleep score beside the sleep', async () => {
      store({ sleepSeconds: 21_420, sleepScore: 81.6 });
      await renderHealth(<HealthHome />);
      expect(await screen.findByTestId('health-recovery-score')).toHaveAccessibleName(
        'Sleep score, 82, of 100, Good',
      );
    });

    it('shows the score of the night when there is one, as the sleep card does', async () => {
      store({ sleepSeconds: 21_420, sleepScore: 12 });
      getDb()
        .insert(healthNights)
        .values(
          night(today, [
            ['light', 200],
            ['deep', 90],
            ['rem', 100],
          ]),
        ) // prettier-ignore
        .run();
      await renderHealth(<HealthHome />);
      const shown = await screen.findByTestId('health-recovery-score');
      const [, word, score] =
        /· (\w+) (\d+)/.exec(
          (within(screen.getByTestId('health-sleep')).getByTestId('health-sleep-value')
            .children[0] ?? '') as string,
        ) ?? [];
      expect(shown).toHaveAccessibleName(`Sleep score, ${score}, of 100, ${word}`);
    });

    it('shows no score when there is none', async () => {
      store({ sleepSeconds: 21_420 });
      await renderHealth(<HealthHome />);
      expect(await screen.findByTestId('health-recovery')).toBeOnTheScreen();
      expect(screen.queryByTestId('health-recovery-score')).toBeNull();
    });
  });

  it('leads back into a workout that was left after its first exercise', async () => {
    const rows = [
      exercise('kb-swing', [[16, 8]]),
      { ...exercise('kb-row', [[16, 8]]), done: false },
    ];
    storeSession(session(today, rows, { id: 'w1', finished: false }));
    await renderHealth(<HealthHome />);
    const card = within(await screen.findByTestId('health-today'));
    expect(card.queryByText('Done ✓')).toBeNull();
    await user.press(card.getByText('Continue workout'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/health/workout/[id]',
      params: { id: 'w1' },
    });
  });

  it('opens the workout once for two quick taps', async () => {
    storeSession(session(today, [exercise('kb-swing', [[16, 8]])], { finished: false }));
    await renderHealth(<HealthHome />);
    const start = await screen.findByTestId('health-start');
    await act(async () => {
      for (let tap = 0; tap < 2; tap += 1) (start.props as { onClick: (e: object) => void }).onClick({ stopPropagation: () => undefined }); // prettier-ignore
    });
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it('never writes sixty minutes on the sleep chart', async () => {
    getDb()
      .insert(healthWellness)
      .values(wellness(today, { sleepSeconds: 28_770 }))
      .run();
    jest.mocked(useLocalSearchParams).mockReturnValue({ tab: 'trends' });
    await renderHealth(<HealthHome />);
    expect(await screen.findByTestId('health-chart-sleepSeconds-shown')).toHaveTextContent('8h 0m');
  });

  it('says why a weight of tomorrow can’t be saved', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ tab: 'body' });
    await renderHealth(<HealthHome />);
    await user.press(await screen.findByTestId('health-weight-add'));
    await user.type(screen.getByTestId('health-weight-kg'), '81,5');
    await user.press(screen.getByTestId('health-weight-date'));
    await user.press(screen.getByTestId('health-weight-date-picker'));
    expect(screen.getByTestId('health-weight-future')).toBeOnTheScreen();
  });

  it('leads back into a workout against the clock that the phone closed the app on', async () => {
    const workout = readyWorkouts[0]!;
    const clock = { ...startClock(workout, Date.now()), at: 0 };
    getDb()
      .insert(healthTimers)
      .values({
        workoutId: workout.id,
        kg: workout.stations.map(() => 16),
        clock: { ...clock, done: clock.done.map((_, index) => (index === 0 ? 3 : 0)) },
        startedAt: new Date().toISOString(),
        savedAt: new Date().toISOString(),
      })
      .run();
    await renderHealth(<HealthHome />);
    expect(await screen.findByTestId('health-unfinished')).toHaveTextContent(/3 sets done/);
    await user.press(screen.getByTestId('health-unfinished-open'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/health/timer/[id]',
      params: { id: workout.id },
    });
  });
});
