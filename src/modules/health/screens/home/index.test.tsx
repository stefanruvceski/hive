import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { readSecret } from '@/lib/secrets';

import { HealthHome } from './index';
import { fetchIntervals } from '../../data/intervals-client';
import { healthActivities, healthNights, healthWeights, healthWellness } from '../../data/schema';
import { readSessions } from '../../data/session-store';
import { addDays } from '../../domain/days';
import { activity, exercise, night, session, wellness } from '../../domain/test-data';
import { renderHealth, storeSession } from '../testing';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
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
jest.mock('../../data/intervals-client');
jest.mock('../../figure/figure-view', () => ({ FigureView: () => null }));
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
});
