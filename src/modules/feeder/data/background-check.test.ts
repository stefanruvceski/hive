import { scheduleNotificationAsync } from 'expo-notifications';

import { openTestDatabase } from '@/lib/db/testing';
import { queryClient } from '@/lib/query-client';

import { checkInBackground } from './background-check';
import { readLog } from './log';
import { keepOverrides, storedOverrides } from './overrides';
import { putBackInQueue } from './plan-queries';
import { writeSettings } from './settings-queries';
import { forgetStatus, readFeeder, storedStatus } from './status';
import { connectedTuya } from './test-connect';
import type { FakeTuya } from './test-tuya';
import { type RawMeal, readPlan, writePlan } from '../domain/meal-plan';
import type { Override } from '../domain/overrides';
import { meal, MONDAY } from '../domain/test-data';
import { updateHomeWidgets } from '../widgets/home-widgets';

type Mocks = typeof import('../test-mocks');
jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-secure-store', () => jest.requireActual<Mocks>('../test-mocks').mockSecureStore());
jest.mock('expo-crypto', () => jest.requireActual<Mocks>('../test-mocks').mockExpoCrypto());
jest.mock('expo-notifications', () => jest.requireActual<Mocks>('../test-mocks').mockNotifications()); // prettier-ignore
jest.mock('./phone-crypto', () => jest.requireActual<Mocks>('../test-mocks').mockPhoneCrypto());
jest.mock('../widgets/home-widgets', () => ({ updateHomeWidgets: jest.fn() }));
jest.mock('./wait', () => ({ wait: async () => undefined }));

let tuya: FakeTuya;
const [breakfast, dinner] = [meal('07:30', 1), meal('18:00', 2)];
const skipped: RawMeal = { ...dinner, days: 0x7f & ~MONDAY };
const skip: Override = {
  id: 'skip',
  kind: 'skip',
  date: '2026-12-28',
  time: '18:00',
  original: dinner,
  temporary: null,
};
const planNow = () => readPlan(String(tuya.feeder.status['meal_plan']));
const at = (time: string) => jest.setSystemTime(new Date(`2026-12-28T${time}:00`));

beforeEach(async () => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date('2026-12-28T12:00:00') });
  await openTestDatabase();
  tuya = await connectedTuya();
  tuya.feeder.status['meal_plan'] = writePlan([breakfast, skipped]);
  await readFeeder();
  keepOverrides([skip]);
  writeSettings({ backgroundChecks: true });
  tuya.calls.length = 0;
  jest.clearAllMocks();
});
afterEach(() => queryClient.clear());

it('puts a skipped meal back once its time has passed, once, and never feeds', async () => {
  await checkInBackground();
  expect(tuya.commands).toEqual([]);

  at('18:30');
  await checkInBackground();
  expect(planNow()).toEqual([breakfast, dinner]);
  expect(storedOverrides()).toEqual([]);

  at('19:00');
  await checkInBackground();
  expect(tuya.commands).toHaveLength(1);
  expect(JSON.stringify(tuya.commands)).not.toContain('manual_feed');
  expect(readLog()[0]).toMatchObject({ kind: 'plan', result: 'reported' });
});

it('sends nothing again when an interrupted check had already put the meal back', async () => {
  at('18:30');
  tuya.feeder.status['meal_plan'] = writePlan([breakfast, dinner]);
  await checkInBackground();
  expect(tuya.commands).toEqual([]);
  expect(storedOverrides()).toEqual([]);
});

it('leaves a meal alone that was changed in the Tuya app, and tells the user', async () => {
  at('18:30');
  const elsewhere = [breakfast, meal('18:00', 5)];
  tuya.feeder.status['meal_plan'] = writePlan(elsewhere);
  await checkInBackground();
  expect(planNow()).toEqual(elsewhere);
  expect(tuya.commands).toEqual([]);
  expect(scheduleNotificationAsync).toHaveBeenCalledWith(
    expect.objectContaining({
      content: expect.objectContaining({
        body: expect.stringContaining('18:00 meal was changed elsewhere'),
      }),
      trigger: null,
    }),
  );
});

it('waits for the next check while the feeder is offline', async () => {
  at('18:30');
  tuya.feeder.online = false;
  await checkInBackground();
  expect(tuya.commands).toEqual([]);
  expect(storedOverrides()).toHaveLength(1);
  expect(storedStatus()?.online).toBe(false);
});

it('concludes nothing without an answer, and still says that it ran', async () => {
  at('18:30');
  const before = storedStatus();
  tuya.connected = false;
  await checkInBackground();
  expect(storedStatus()).toEqual({
    ...before,
    backgroundAt: expect.stringMatching(/^2026-12-28T/),
  });
  expect(storedOverrides()).toHaveLength(1);
  expect(tuya.commands).toEqual([]);
});

it('renews the widgets and the reminders with what it read', async () => {
  tuya.feeder.online = false;
  await checkInBackground();
  expect(updateHomeWidgets).toHaveBeenLastCalledWith(
    expect.objectContaining({ status: expect.objectContaining({ word: 'Offline' }) }),
  );
  // "A one-day change is over", twice: the change still waits.
  expect(scheduleNotificationAsync).toHaveBeenCalledTimes(2);
});

it('keeps the time of the last check when the feeder is read on a screen', async () => {
  await checkInBackground();
  const checked = storedStatus()?.backgroundAt;
  expect(checked).toBeTruthy();
  at('13:00');
  await expect(readFeeder()).resolves.toMatchObject({ backgroundAt: checked });
  expect(storedStatus()?.backgroundAt).toBe(checked);
});

it('sends one schedule when Hive is opened in the middle of a check', async () => {
  at('18:30');
  const [checked, opened] = await Promise.all([
    putBackInQueue(queryClient),
    putBackInQueue(queryClient),
  ]);
  expect(checked.restored).toHaveLength(1);
  expect(opened.restored).toEqual([]);
  expect(tuya.commands).toHaveLength(1);
});

describe('asks nobody', () => {
  const happened = () => ({
    asked: tuya.calls.length,
    widgets: jest.mocked(updateHomeWidgets).mock.calls.length,
    notices: jest.mocked(scheduleNotificationAsync).mock.calls.length,
  });
  const nothing = { asked: 0, widgets: 0, notices: 0 };
  beforeEach(() => at('18:30'));

  it('while the switch is off', async () => {
    writeSettings({ backgroundChecks: false });
    await checkInBackground();
    expect(happened()).toEqual(nothing);
  });

  it('without a connected feeder', async () => {
    forgetStatus();
    await checkInBackground();
    expect(happened()).toEqual(nothing);
  });

  it('after the login has ended', async () => {
    tuya.accessToken = 'TEST_ENDED';
    tuya.renewable = false;
    await checkInBackground();
    expect(storedStatus()?.signIn).toBe(true);
    tuya.calls.length = 0;
    jest.clearAllMocks();
    await checkInBackground();
    expect(happened()).toEqual(nothing);
  });
});
