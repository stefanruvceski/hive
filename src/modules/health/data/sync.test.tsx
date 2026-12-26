import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { runMutation } from '@/lib/db/testing/hooks';
import { readSecret } from '@/lib/secrets';

import { fetchIntensity } from './garmin-personal';
import * as phone from './health-connect';
import { healthDataQuery, readHealth, useSetPrefs, useSetWeight } from './health-queries';
import { fetchIntervals } from './intervals-client';
import { healthIntensity, healthSyncs } from './schema';
import { putSession } from './session-store';
import { useConnectPhoneHealth, useSyncHealth } from './sync';
import { addDays, momentOf, toIsoDate } from '../domain/days';
import { activity, exercise, session, wellness } from '../domain/test-data';
import type { Wellness } from '../domain/types';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('@/lib/secrets', () => ({ readSecret: jest.fn() }));
jest.mock('./garmin-client');
jest.mock('./garmin-personal');
jest.mock('./intervals-client');
jest.mock('./health-connect');

const today = toIsoDate(new Date());

/** The keys that are saved. */
const connect = (...names: string[]) =>
  jest.mocked(readSecret).mockImplementation(async (name) => (names.includes(name) ? 'key' : null));

const fromWatch = (more: Partial<Awaited<ReturnType<typeof fetchIntervals>>> = {}) =>
  jest.mocked(fetchIntervals).mockResolvedValue({
    activities: [],
    fromStrava: 0,
    wellness: [],
    weights: [],
    since: '2020-01-01',
    ...more,
  });

const fromPhone = (day: Partial<Wellness>) =>
  jest.mocked(phone.readPhoneHealthDays).mockResolvedValue({
    days: [{ date: today, hrv: null, steps: null, sleepSeconds: null, restingHr: null, ...day }],
    nights: [],
    weights: [],
  });

const sync = () => runMutation(useSyncHealth, undefined);
const steps = () => readHealth().wellnessOn.get(today)?.steps;

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
  connect();
  fromWatch();
  fromPhone({});
  jest.mocked(phone.writePhoneWorkouts).mockResolvedValue(true);
});

describe('the phone’s numbers', () => {
  beforeEach(() => runMutation(useSetPrefs, { healthConnect: true }));

  it('grow through the day', async () => {
    fromPhone({ steps: 900 });
    await sync();
    fromPhone({ steps: 8200 });
    await sync();
    expect(steps()).toBe(8200);
  });

  it('grow also next to a watch that says nothing about them', async () => {
    connect('health.intervals');
    fromWatch({ wellness: [wellness(today, { hrv: 60 })] });
    fromPhone({ steps: 900, hrv: 20 });
    await sync();
    fromPhone({ steps: 8200, hrv: 25 });
    await sync();
    expect(readHealth().wellnessOn.get(today)).toMatchObject({ steps: 8200, hrv: 60 });
  });

  it('never replace the watch’s, not even when it can’t be reached', async () => {
    connect('health.intervals');
    fromWatch({ wellness: [wellness(today, { steps: 7000 })] });
    fromPhone({ steps: 5000 });
    await sync();
    expect(steps()).toBe(7000);
    jest.mocked(fetchIntervals).mockRejectedValue(new TypeError('offline'));
    await sync();
    expect(steps()).toBe(7000);
  });
});

describe('workouts for Health Connect', () => {
  const store = () =>
    getDb().transaction((tx) => putSession(tx, session(today, [exercise('kb-swing', [[16, 10]])])));

  it('are not written when the watch’s own arrives in the same sync', async () => {
    connect('health.intervals');
    await runMutation(useSetPrefs, { healthConnect: true });
    store();
    fromWatch({ activities: [activity(today, 'WeightTraining')] });
    await sync();
    expect(phone.writePhoneWorkouts).toHaveBeenCalledWith([]);
  });

  it('are written next to a run of the same day', async () => {
    connect('health.intervals');
    await runMutation(useSetPrefs, { healthConnect: true });
    store();
    fromWatch({ activities: [activity(today, 'Run'), activity(today, 'Swim')] });
    await sync();
    expect(jest.mocked(phone.writePhoneWorkouts).mock.lastCall?.[0]).toHaveLength(1);
  });
});

describe('intensity minutes', () => {
  const asked = () => jest.mocked(fetchIntensity).mock.lastCall?.[0];
  const known = (from: number) => {
    for (let back = 13; back >= from; back -= 1) {
      const row = { date: addDays(today, -back), moderate: 3, vigorous: 0, inWorkouts: 0 };
      getDb().insert(healthIntensity).values(row).run();
    }
  };
  const syncedOn = (back: number) =>
    getDb()
      .insert(healthSyncs)
      .values({
        source: 'garmin',
        syncedAt: momentOf(addDays(today, -back), '09:00').toISOString(),
      })
      .run();

  beforeEach(() => {
    connect('health.garmin-personal');
    jest.mocked(fetchIntensity).mockResolvedValue([]);
  });

  it('of a day that was read before it was over are read again', async () => {
    // Read in the morning six days ago, and the app not opened since.
    known(6);
    syncedOn(6);
    await sync();
    expect(asked()?.[0]).toBe(addDays(today, -8));
    expect(asked()).toHaveLength(9);
  });

  it('of the last three days only, when the last sync was today', async () => {
    known(0);
    syncedOn(0);
    await sync();
    expect(asked()).toEqual([addDays(today, -2), addDays(today, -1), today]);
  });
});

it('reads nothing again when a sync found nothing new', async () => {
  connect('health.intervals');
  const found = () =>
    fromWatch({
      activities: [activity(today, 'Run', { details: { calories: 300, zoneSeconds: [1, 2] } })],
      wellness: [wellness(today, { hrv: 60 })],
      weights: [{ date: today, kg: 80, source: 'watch' }],
    });
  found();
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } }); // prettier-ignore
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = await renderHook(() => useSyncHealth(), { wrapper });
  const run = () => act(async () => void (await result.current.mutateAsync()));
  await run();
  const first = await client.fetchQuery(healthDataQuery());
  expect(first.activities).toHaveLength(1);
  found();
  await run();
  expect(await client.fetchQuery(healthDataQuery())).toBe(first);
  fromWatch({ wellness: [wellness(today, { hrv: 61 })] });
  await run();
  const third = await client.fetchQuery(healthDataQuery());
  expect(third.wellnessOn.get(today)?.hrv).toBe(61);
  expect(third.activities).toEqual([]);
});

it('forgets the last read of Health Connect when it is turned off', async () => {
  await runMutation(useSetPrefs, { healthConnect: true });
  await sync();
  expect(getDb().select().from(healthSyncs).all()).toHaveLength(1);
  await runMutation(useConnectPhoneHealth, false);
  expect(getDb().select().from(healthSyncs).all()).toEqual([]);
});

describe('a weight deleted in Hive', () => {
  const day = addDays(today, -3);
  const weights = () => readHealth().weights.map(({ date, kg }) => [date, kg]);
  const watch = (kg: number) => ({ date: day, kg, source: 'watch' as const });

  beforeEach(async () => {
    connect('health.intervals');
    fromWatch({ weights: [watch(82.4)] });
    await sync();
    await runMutation(useSetWeight, { date: day, kg: null });
  });

  it('stays deleted although the service still has it', async () => {
    await sync();
    expect(weights()).toEqual([]);
  });

  it('makes room for a new weigh-in of that day', async () => {
    fromWatch({ weights: [watch(81.6)] });
    await sync();
    expect(weights()).toEqual([[day, 81.6]]);
  });

  it('comes back when the user types it again', async () => {
    await runMutation(useSetWeight, { date: day, kg: 82.4 });
    await sync();
    expect(weights()).toEqual([[day, 82.4]]);
  });
});
