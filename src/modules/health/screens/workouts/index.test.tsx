import { screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';

import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';

import { renderHealth, storeSession } from '../testing';
import { WorkoutsScreen } from './index';
import { healthActivities } from '../../data/schema';
import { activity, exercise, session } from '../../domain/test-data';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-22' }));

const today = '2026-12-22';
const user = userEvent.setup();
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
});

describe('WorkoutsScreen', () => {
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
});
