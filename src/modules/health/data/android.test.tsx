// The Android-only files, over fakes of the phone's own services.
import {
  cancelScheduledNotificationAsync,
  getPermissionsAsync,
  scheduleNotificationAsync,
} from 'expo-notifications';
import {
  getGrantedPermissions,
  getSdkStatus,
  insertRecords,
  readRecords,
  requestPermission,
} from 'react-native-health-connect';

import {
  readPhoneHealthDays,
  requestPhoneHealth,
  writePhoneWorkouts,
} from './health-connect.android';
import { hideLiveWorkout, onLiveTick, showLiveWorkout } from './live-workout.android';
import { exercise, session, testData } from '../domain/test-data';
import { widgetContent } from '../domain/widget-content';
import { updateHomeWidgets } from '../widgets/home-widgets.android';

const mockPost = jest.fn(async (..._: unknown[]) => undefined);
const mockCancel = jest.fn(async () => undefined);
const mockSnapshot = jest.fn();
const mockListeners: ((event: { source: string }) => void)[] = [];

jest.mock('expo-widgets', () => ({
  createCustomNotification: () => ({
    post: (...args: unknown[]) => mockPost(...args),
    cancelAll: () => mockCancel(),
  }),
  createWidget: (name: string) => ({
    updateSnapshot: (props: unknown) => mockSnapshot(name, props),
  }),
  addUserInteractionListener: (listener: (event: { source: string }) => void) => {
    mockListeners.push(listener);
    return { remove: () => mockListeners.splice(mockListeners.indexOf(listener), 1) };
  },
}));
jest.mock('@expo/ui/jetpack-compose', () => ({}));
jest.mock('@expo/ui/jetpack-compose/modifiers', () => ({}));
jest.mock('expo-linking', () => ({
  createURL: (path: string, options?: { queryParams: Record<string, string> }) =>
    `hive:/${path}${options ? `?${new URLSearchParams(options.queryParams)}` : ''}`,
}));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { LOW: 2, HIGH: 4 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  setNotificationChannelAsync: jest.fn(async () => null),
}));
jest.mock('react-native-health-connect', () => ({
  ExerciseType: { STRENGTH_TRAINING: 70 },
  SdkAvailabilityStatus: { SDK_AVAILABLE: 3 },
  aggregateGroupByPeriod: jest.fn(async () => [
    { startTime: '2026-12-21T12:00:00Z', result: { COUNT_TOTAL: 9000 } },
  ]),
  getGrantedPermissions: jest.fn(),
  getSdkStatus: jest.fn(async () => 3),
  initialize: jest.fn(async () => true),
  insertRecords: jest.fn(async () => []),
  openHealthConnectSettings: jest.fn(),
  readRecords: jest.fn(),
  requestPermission: jest.fn(),
}));

/** Everything that was started has run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const read = (recordType: string) => ({ accessType: 'read', recordType });

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getSdkStatus).mockResolvedValue(3);
});

describe('the workout on the lock screen', () => {
  const going = session(
    '2026-12-22',
    [{ ...exercise('kb-swing', [[16, 10]]),
        done: false, sets: [{ kg: 16, reps: 10, done: false, warmup: false }] }], // prettier-ignore
    { id: 'w1', finished: false },
  );

  it('shows the set, and rings when the rest is over', async () => {
    const until = Date.now() + 60_000;
    showLiveWorkout(going, until);
    await settle();
    expect(mockPost).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'kb-swing', canTick: true }),
      expect.objectContaining({ ongoing: true, url: 'hive://health/workout/w1' }),
    );
    expect(scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({ trigger: expect.objectContaining({ date: until + 500 }) }),
    );
  });

  it('only shows the newest of several quick changes, and goes away', async () => {
    for (let index = 0; index < 5; index += 1) showLiveWorkout(going, null);
    await settle();
    expect(mockPost).toHaveBeenCalledTimes(2);
    expect(scheduleNotificationAsync).not.toHaveBeenCalled();
    hideLiveWorkout();
    await settle();
    expect(mockCancel).toHaveBeenCalled();
    expect(cancelScheduledNotificationAsync).toHaveBeenCalled();
  });

  it('is silent without permission, and shows up once it is given', async () => {
    jest.mocked(getPermissionsAsync).mockResolvedValueOnce({ granted: false } as never);
    showLiveWorkout(going, null);
    await settle();
    expect(mockPost).not.toHaveBeenCalled();
    showLiveWorkout(going, null);
    await settle();
    expect(mockPost).toHaveBeenCalledTimes(1);
  });

  it('ticks a set from its own button only', () => {
    const tick = jest.fn();
    const stop = onLiveTick(tick);
    for (const listener of mockListeners) {
      listener({ source: 'HealthToday' });
      listener({ source: 'HealthWorkout' });
    }
    expect(tick).toHaveBeenCalledTimes(1);
    stop();
    expect(mockListeners).toHaveLength(0);
  });
});

it('tells all five widgets what is new', () => {
  updateHomeWidgets(widgetContent(testData(), '2026-12-22'));
  expect(mockSnapshot.mock.calls.map(([name, props]) => [name, props.url])).toEqual([
    ['HealthToday', 'hive://health?tab=week'],
    ['HealthRings', 'hive://health?tab=week'],
    ['HealthWeek', 'hive://health?tab=week'],
    ['HealthRecovery', 'hive://health?tab=body'],
    ['HealthWeight', 'hive://health?tab=body'],
  ]);
});

describe('Health Connect', () => {
  it('reads what it may, page after page', async () => {
    jest.mocked(getGrantedPermissions).mockResolvedValue([read('Steps'), read('Weight')] as never);
    const weigh = (kg: number) => ({ time: '2026-12-21T12:00:00Z', weight: { inKilograms: kg } });
    jest
      .mocked(readRecords)
      .mockResolvedValueOnce({ records: [weigh(82)], pageToken: 'next' } as never)
      .mockResolvedValueOnce({ records: [weigh(81.5)] } as never);
    const found = await readPhoneHealthDays(7);
    expect(found?.days).toEqual([expect.objectContaining({ date: '2026-12-21', steps: 9000 })]);
    expect(found?.weights).toHaveLength(1);
    expect(jest.mocked(readRecords).mock.calls.map(([type]) => type)).toEqual(['Weight', 'Weight']);
  });

  it('reads nothing without permission or without the service', async () => {
    jest.mocked(getGrantedPermissions).mockResolvedValue([]);
    expect(await readPhoneHealthDays(7)).toBeNull();
    jest.mocked(getSdkStatus).mockResolvedValue(1);
    expect(await readPhoneHealthDays(7)).toBeNull();
    expect(await requestPhoneHealth()).toBe(false);
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it('writes a workout once, however often it is sent', async () => {
    const workout = { id: 'w1', title: 'Legs', notes: '', start: new Date(0), end: new Date(1) };
    jest.mocked(getGrantedPermissions).mockResolvedValue([]);
    expect(await writePhoneWorkouts([workout])).toBe(false);
    jest
      .mocked(getGrantedPermissions)
      .mockResolvedValue([{ accessType: 'write', recordType: 'ExerciseSession' }]);
    expect(await writePhoneWorkouts([workout])).toBe(true);
    expect(insertRecords).toHaveBeenCalledWith([
      expect.objectContaining({ metadata: { clientRecordId: 'hive-w1' } }),
    ]);
  });
});
