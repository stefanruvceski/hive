import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { openTestDatabase } from '@/lib/db/testing';

import { renderHealth, storedHealth } from '../testing';
import { HealthSettingsScreen } from './index';
import { pickOldBackup } from '../../data/old-backup-file';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('../../data/old-backup-file');
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-22' }));

const user = userEvent.setup();
const data = storedHealth;

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
});

describe('HealthSettingsScreen', () => {
  it('keeps bells, rest and targets', async () => {
    await renderHealth(<HealthSettingsScreen />);
    await user.press(await screen.findByTestId('health-bells-32'));
    await user.press(screen.getByTestId('health-bells-6'));
    await user.press(screen.getByTestId('health-rest-seconds-more'));
    await user.press(screen.getByTestId('health-warmups'));
    await user.press(screen.getByTestId('health-target-sleep-more'));
    await user.type(screen.getByTestId('health-weight-goal'), '78,5');
    await user.press(screen.getByTestId('health-live'));
    await waitFor(async () => {
      const { prefs } = await data();
      expect(prefs).toMatchObject({
        bells: [6, 8, 12, 16, 20, 24, 28],
        restSeconds: 105,
        warmups: false,
        liveWorkout: false,
      });
      expect(prefs.targets).toMatchObject({ sleepHours: 8, weightGoalKg: 78.5 });
    });
  });

  it('imports the old app’s backup after asking', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    jest
      .mocked(pickOldBackup)
      .mockResolvedValue(JSON.stringify({ weights: [{ date: '2026-06-01', kg: 82 }] }));
    await renderHealth(<HealthSettingsScreen />);
    await user.press(await screen.findByTestId('health-import'));
    alert.mock.lastCall?.[2]?.[1]?.onPress?.();
    await waitFor(async () => expect((await data()).weights).toHaveLength(1));
  });
});
