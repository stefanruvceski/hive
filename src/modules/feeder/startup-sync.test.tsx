import { act, waitFor } from '@testing-library/react-native';
import {
  getPermissionsAsync,
  scheduleNotificationAsync,
  useLastNotificationResponse,
} from 'expo-notifications';
import { router } from 'expo-router';

import { openTestDatabase } from '@/lib/db/testing';
import { writeSecret } from '@/lib/secrets';

import { keepOverrides, storedOverrides } from './data/overrides';
import { writeSettings } from './data/settings-queries';
import { forgetStatus, readFeeder, storedStatus } from './data/status';
import { connectedTuya } from './data/test-connect';
import { type FakeTuya, fakeTuya } from './data/test-tuya';
import { readPlan, writePlan } from './domain/meal-plan';
import type { Override } from './domain/overrides';
import { pausePlan } from './domain/plan-edits';
import { meal, MONDAY } from './domain/test-data';
import { FeederStartupSync } from './startup-sync';
import { renderFeeder, saysSoon } from './test-screen';
import { updateHomeWidgets } from './widgets/home-widgets';

type Mocks = typeof import('./test-mocks');
jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-secure-store', () => jest.requireActual<Mocks>('./test-mocks').mockSecureStore());
jest.mock('expo-crypto', () => jest.requireActual<Mocks>('./test-mocks').mockExpoCrypto());
jest.mock('expo-router', () => jest.requireActual<Mocks>('./test-mocks').mockRouter());
jest.mock('expo-notifications', () => jest.requireActual<Mocks>('./test-mocks').mockNotifications()); // prettier-ignore
jest.mock('./data/phone-crypto', () => jest.requireActual<Mocks>('./test-mocks').mockPhoneCrypto()); // prettier-ignore
jest.mock('./widgets/home-widgets', () => ({ updateHomeWidgets: jest.fn() }));
jest.mock('./data/wait', () => ({ wait: async () => undefined }));

let tuya: FakeTuya;
const at = (time: string) => jest.setSystemTime(new Date(`2026-12-28T${time}:00`));
/** Long enough for everything it does. In two parts: React draws only after the first one ends. */
const settle = async () => {
  await act(async () => void (await jest.advanceTimersByTimeAsync(1000)));
  await act(async () => void (await jest.advanceTimersByTimeAsync(3000)));
};

beforeEach(async () => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date('2026-12-28T12:00:00') });
  await openTestDatabase();
  jest.clearAllMocks();
});

it('asks nobody and reminds of nothing without a connected feeder', async () => {
  tuya = fakeTuya();
  await writeSecret('feeder.tuya', null);
  await renderFeeder(<FeederStartupSync />);
  await settle();
  expect(tuya.calls).toEqual([]);
  expect(scheduleNotificationAsync).not.toHaveBeenCalled();
});

describe('with a connected feeder', () => {
  const [breakfast, dinner] = [meal('07:30', 1), meal('18:00', 2)];
  const skip: Override = {
    id: 'skip',
    kind: 'skip',
    date: '2026-12-28',
    time: '18:00',
    original: dinner,
    temporary: null,
  };
  const skipped = { ...dinner, days: 0x7f & ~MONDAY };

  beforeEach(async () => {
    tuya = await connectedTuya();
    await readFeeder();
    tuya.calls.length = 0;
  });

  it('reads the feeder only when the last answer is older than 15 minutes', async () => {
    const view = await renderFeeder(<FeederStartupSync />);
    await settle();
    expect(tuya.calls).toEqual([]);
    await view.unmount();

    at('12:20');
    await renderFeeder(<FeederStartupSync />);
    await settle();
    expect(tuya.count('/devices/detail')).toBe(1);
    expect(Date.parse(storedStatus()?.readAt ?? '')).toBeGreaterThanOrEqual(
      Date.parse('2026-12-28T12:20:00'),
    );
  });

  it('tells the widgets how the feeder was, and that there is none after signing out', async () => {
    const view = await renderFeeder(<FeederStartupSync />);
    await waitFor(() =>
      expect(updateHomeWidgets).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: { word: 'Online', line: 'Checked Mon 12:00' } }),
      ),
    );
    await view.unmount();
    forgetStatus();
    await renderFeeder(<FeederStartupSync />);
    await waitFor(() =>
      expect(updateHomeWidgets).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: { word: 'Not connected', line: 'Open Hive' } }),
      ),
    );
  });

  it('puts a skipped meal back once its time has passed, and says so', async () => {
    tuya.feeder.status['meal_plan'] = writePlan([breakfast, skipped]);
    keepOverrides([skip]);
    const early = await renderFeeder(<FeederStartupSync />);
    await settle();
    expect(tuya.commands).toEqual([]);
    await early.unmount();

    at('18:30');
    await renderFeeder(<FeederStartupSync />);
    await saysSoon('snackbar', 'The 18:00 meal is back to normal.');
    expect(readPlan(String(tuya.feeder.status['meal_plan']))).toEqual([breakfast, dinner]);
    expect(storedOverrides()).toEqual([]);
  });

  it('leaves a meal alone that was changed in the Tuya app, and says so', async () => {
    const elsewhere = writePlan([breakfast, meal('18:00', 5)]);
    tuya.feeder.status['meal_plan'] = elsewhere;
    keepOverrides([skip]);
    at('18:30');
    await renderFeeder(<FeederStartupSync />);
    await saysSoon('snackbar', /18:00 meal was changed elsewhere/);
    expect(tuya.feeder.status['meal_plan']).toBe(elsewhere);
    expect(tuya.commands).toEqual([]);
  });

  it('plans the reminders while the feeder is paused, if the phone allows them', async () => {
    tuya.feeder.status['meal_plan'] = writePlan(pausePlan([breakfast, dinner]));
    await readFeeder();
    writeSettings({
      paused: { at: '2026-12-28T11:00:00.000Z', plan: writePlan([breakfast, dinner]) },
    });
    jest.mocked(getPermissionsAsync).mockResolvedValueOnce({ granted: false } as never);
    const refused = await renderFeeder(<FeederStartupSync />);
    await waitFor(() => expect(getPermissionsAsync).toHaveBeenCalledTimes(1));
    await settle();
    expect(scheduleNotificationAsync).not.toHaveBeenCalled();
    await refused.unmount();

    const view = await renderFeeder(<FeederStartupSync />);
    await waitFor(() => expect(scheduleNotificationAsync).toHaveBeenCalledTimes(14), {
      timeout: 20_000,
    });
    await view.unmount();

    // Signed out: nothing may remind of a feeder Hive no longer sees.
    jest.mocked(scheduleNotificationAsync).mockClear();
    forgetStatus();
    await renderFeeder(<FeederStartupSync />);
    await settle();
    expect(scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('opens the feeder from its own reminder, and not from another app’s', async () => {
    const tapOn = (kind: string) =>
      jest.mocked(useLastNotificationResponse).mockReturnValue({
        actionIdentifier: 'default',
        notification: {
          date: 1,
          request: { identifier: kind, content: { data: { kind, key: 'x' } } },
        },
      } as never);
    tapOn('habits-reminder');
    const other = await renderFeeder(<FeederStartupSync />);
    expect(router.push).not.toHaveBeenCalled();
    await other.unmount();
    tapOn('feeder-notice');
    await renderFeeder(<FeederStartupSync />);
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/feeder'));
    expect(tuya.commands).toEqual([]);
  });
});
