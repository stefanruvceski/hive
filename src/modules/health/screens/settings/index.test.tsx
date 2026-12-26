import { act, fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native';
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

/** One tap as the phone delivers it; the promises of the change run, the screen is not drawn yet. */
const quickTap = async (button: { props: object }) => {
  (button.props as { onClick: (event: object) => void }).onClick({
    stopPropagation: () => undefined,
  });
  for (let turn = 0; turn < 50; turn += 1) await Promise.resolve();
};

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

  it('counts every quick tap, and stops at the end', async () => {
    await renderHealth(<HealthSettingsScreen />);
    const more = await screen.findByTestId('health-target-swim-more');
    const less = screen.getByTestId('health-rest-seconds-less');
    await act(async () => {
      for (let tap = 0; tap < 3; tap += 1) await quickTap(more);
      for (let tap = 0; tap < 9; tap += 1) await quickTap(less);
    });
    await waitFor(async () => {
      const { prefs } = await data();
      expect(prefs.targets.easySwimMeters).toBe(2300);
      expect(prefs.restSeconds).toBe(15);
    });
  });

  it('keeps the weight goal when Back closes the screen with the keyboard still up', async () => {
    await renderHealth(<HealthSettingsScreen />);
    await fireEvent.changeText(await screen.findByTestId('health-weight-goal'), '78,5');
    await screen.unmount();
    await waitFor(async () => expect((await data()).prefs.targets.weightGoalKg).toBe(78.5));
  });
});
