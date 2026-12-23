import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';

import { DayScreen } from './index';
import { fetchReps } from '../../data/intervals-client';
import { healthActivities } from '../../data/schema';
import { activity } from '../../domain/test-data';
import { renderHealth } from '../testing';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('@/lib/secrets', () => jest.requireActual('../testing-mocks').mockSecrets());
jest.mock('../../data/intervals-client');
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-22' }));

const today = '2026-12-22';
const user = userEvent.setup();
const params = (value: Record<string, string>) =>
  jest.mocked(useLocalSearchParams).mockReturnValue(value);
const addActivity = (date: string, type: string, more = {}) =>
  getDb()
    .insert(healthActivities)
    .values(activity(date, type, { name: `${type} of the day`, ...more }))
    .run();

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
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
