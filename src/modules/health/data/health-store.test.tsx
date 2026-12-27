import { QueryClient } from '@tanstack/react-query';

import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';
import { readSecret } from '@/lib/secrets';

import { useSaveKey } from './account-queries';
import * as garmin from './garmin-client';
import * as phone from './health-connect';
import {
  healthDataQuery,
  recentHealthQuery,
  type Mark,
  useHealthData,
  useMark,
  useSaveCustomExercise,
  useCustomExercises,
  useArchiveCustomExercise,
  useSavePlan,
  useSetPrefs,
  useSetWeight,
  useSyncs,
} from './health-queries';
import * as intervals from './intervals-client';
import { storeOldBackup } from './old-import';
import { healthSyncs } from './schema';
import {
  useDeleteSession,
  useFinishSession,
  useRestoreExercise,
  useSaveSession,
  useStartWorkout,
} from './session-queries';
import { putSession, readSession } from './session-store';
import { useSyncHealth } from './sync';
import { useCopyToWatch } from './watch-queries';
import { analyzeWeek } from '../domain/analysis';
import { addDays, mondayOf, toIsoDate } from '../domain/days';
import { planFor } from '../domain/health-data';
import { readOldBackup } from '../domain/old-backup';
import { readPhoneHealth } from '../domain/phone-health';
import { defaultPlan } from '../domain/plan';
import { removeExercise, tickSet } from '../domain/session-edit';
import { activity, exercise, session, wellness } from '../domain/test-data';
import type { Session } from '../domain/types';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('@/lib/secrets', () => ({
  readSecret: jest.fn(async () => null),
  writeSecret: jest.fn(async () => undefined),
}));
jest.mock('./garmin-client');
jest.mock('./garmin-personal');
jest.mock('./intervals-client');
jest.mock('./health-connect');

beforeEach(() => openTestDatabase());

const data = () => readQuery(useHealthData);

describe('a workout', () => {
  it('comes back as it was stored', async () => {
    const stored = session('2026-12-22', [
      exercise('kb-swing', [[16, 10], [20, 8]], { id: 'one', perSide: true }), // prettier-ignore
      exercise('kb-row', [], { id: 'two', toFailure: false }),
    ]);
    getDb().transaction((tx) => putSession(tx, stored));
    expect(readSession(stored.id)).toEqual(stored);
    const fewer = { ...stored, note: 'x', exercises: stored.exercises.slice(1) };
    getDb().transaction((tx) => putSession(tx, fewer));
    expect(readSession(stored.id)).toEqual(fewer);
    expect(readSession('nope')).toBeNull();
  });

  it('starts with the program, is changed, finished and deleted', async () => {
    const start = {
      data: await data(),
      date: '2026-12-22',
      kind: 'strength-legs' as const,
      title: 'Legs',
    };
    const id = await runMutation(useStartWorkout, start);
    // Opening it again does not make a second one.
    expect(await runMutation(useStartWorkout, start)).toBe(id);
    const open = readSession(id);
    expect(open?.exercises).toHaveLength(5);
    expect(open?.exercises[0]?.sets.some((set) => set.warmup)).toBe(true);
    if (!open) throw new Error('missing');
    await runMutation(useSaveSession, { ...open, saunaMinutes: 15 });
    await runMutation(useFinishSession, { ...open, saunaMinutes: 15 });
    expect((await data()).sessions[0]).toMatchObject({ finished: true, saunaMinutes: 15 });
    await runMutation(useDeleteSession, id);
    expect((await data()).sessions).toEqual([]);
  });
});

describe('settings, plan and marks', () => {
  it('are read back into the snapshot', async () => {
    expect((await data()).plan).toEqual(defaultPlan);
    await runMutation(useSetPrefs, { bells: [16, 24], warmups: false });
    const days = defaultPlan.map((day) => ({ ...day, title: 'X' }));
    await runMutation(useSavePlan, { week: '2026-12-21', days });
    await runMutation<Mark, void>(useMark, { kind: 'done', key: '2026-12-22', on: true });
    await runMutation<Mark, void>(useMark, { kind: 'deload', key: '2026-12-21', on: true });
    const now = await data();
    expect(now.prefs).toMatchObject({ bells: [16, 24], warmups: false });
    expect(now.weekPlans.get('2026-12-21')?.[0]?.title).toBe('X');
    expect([...now.doneByHand]).toEqual(['2026-12-22']);
    expect(now.deloadWeeks.has('2026-12-21')).toBe(true);
    await runMutation<Mark, void>(useMark, { kind: 'deload', key: '2026-12-21', on: false });
    await runMutation(useSavePlan, { week: '2026-12-21', days: [] });
    const later = await data();
    expect(later.deloadWeeks.size + later.weekPlans.size).toBe(0);
  });

  it('keeps own exercises and lets them go', async () => {
    const id = await runMutation(useSaveCustomExercise, {
      name: ' Sled push ',
      equipment: 'other',
      weights: 1,
      perSide: false,
      timed: true,
      muscles: ['quads'],
      note: '',
      looksLike: null,
    });
    expect(await readQuery(useCustomExercises)).toMatchObject([{ id, name: 'Sled push' }]);
    await runMutation(useArchiveCustomExercise, id);
    expect((await readQuery(useCustomExercises))[0]?.archivedAt).not.toBeNull();
  });
});

describe('a sync', () => {
  const today = toIsoDate(new Date());

  it('keeps what the user typed, and lets the phone fill the gaps', async () => {
    jest.mocked(readSecret).mockImplementation(async (name) => (name === 'health.intervals' ? 'k' : null)); // prettier-ignore
    jest.mocked(intervals.fetchIntervals).mockResolvedValue({
      activities: [activity(today, 'Run', { id: 'new' })],
      fromStrava: 0,
      wellness: [wellness(today, { hrv: 60 })],
      weights: [{ date: today, kg: 81, source: 'watch' }],
      since: '2020-01-01',
    });
    jest.mocked(phone.readPhoneHealthDays).mockResolvedValue({
      days: [{ date: today, hrv: 10, steps: 7000, sleepSeconds: null, restingHr: null }],
      nights: [],
      weights: [{ date: today, kg: 90, source: 'health-connect' }],
    });
    jest.mocked(phone.writePhoneWorkouts).mockResolvedValue(true);
    await runMutation(useSetPrefs, { healthConnect: true });
    await runMutation(useSetWeight, { date: today, kg: 80 });
    getDb().transaction((tx) => putSession(tx, session(today, [exercise('kb-swing', [[16, 10]])])));

    expect(await runMutation(useSyncHealth, undefined)).toEqual({
      failed: [],
      synced: ['intervals', 'phone'],
    });
    const now = await data();
    expect(now.weights).toEqual([{ date: today, kg: 80, source: 'manual' }]);
    expect(now.wellnessOn.get(today)).toMatchObject({ hrv: 60, steps: 7000 });
    expect(now.activities.map((a) => a.id)).toEqual(['new']);
    expect(phone.writePhoneWorkouts).toHaveBeenCalledTimes(1);

    // Deleted at intervals.icu: gone here. Already shared: not written twice.
    jest.mocked(intervals.fetchIntervals).mockResolvedValue({
      activities: [],
      fromStrava: 0,
      wellness: [],
      weights: [],
      since: '2020-01-01',
    });
    await runMutation(useSyncHealth, undefined);
    expect((await data()).activities).toEqual([]);
    expect(jest.mocked(phone.writePhoneWorkouts).mock.lastCall?.[0]).toEqual([]);
  });

  it('goes on when one source fails', async () => {
    jest.mocked(readSecret).mockImplementation(async (name) => (name === 'health.intervals' ? 'k' : null)); // prettier-ignore
    jest.mocked(intervals.fetchIntervals).mockRejectedValue(new TypeError('offline'));
    jest.mocked(phone.readPhoneHealthDays).mockResolvedValue({ days: [], nights: [], weights: [] });
    await runMutation(useSetPrefs, { healthConnect: true });
    const report = await runMutation(useSyncHealth, undefined);
    expect(report.synced).toEqual(['phone']);
    expect(report.failed[0]?.message).toContain('Check your connection');
  });
});

describe('the old app’s backup', () => {
  it('can be imported twice without doubling anything', async () => {
    const old = readOldBackup(
      JSON.stringify({
        strength: [{ id: '1', date: '2026-06-02', kind: 'STRENGTH_LEGS', exercises: [{ name: 'Kettlebell swing', weightKg: 24 }] }], // prettier-ignore
        weights: [{ date: '2026-06-01', kg: 82 }],
        manualDone: ['2026-06-03'],
        settings: { warmups: false },
      }),
    );
    storeOldBackup(old);
    expect(storeOldBackup(old)).toEqual({ workouts: 1, activities: 0, weights: 1, nights: 0 });
    const now = await data();
    expect(now.sessions).toHaveLength(1);
    expect(now.prefs.warmups).toBe(false);
    expect(now.doneByHand.has('2026-06-03')).toBe(true);
  });
});

describe('what happens in between', () => {
  const legs = session('2026-12-22', [exercise('kb-swing', [[16, 10]]), exercise('kb-row', [[16, 8]])]); // prettier-ignore
  const store = (value: Session) => getDb().transaction((tx) => putSession(tx, value));

  it('importing again keeps workouts that were changed here', async () => {
    const old = readOldBackup(
      JSON.stringify({
        strength: [{ id: '1', date: '2026-06-02', kind: 'STRENGTH_LEGS', exercises: [{ name: 'Kettlebell swing', weightKg: 24 }] }], // prettier-ignore
      }),
    );
    storeOldBackup(old);
    const [imported] = (await data()).sessions;
    if (!imported) throw new Error('missing');
    store({ ...imported, note: 'Felt strong' });
    storeOldBackup(old);
    expect((await data()).sessions[0]?.note).toBe('Felt strong');
  });

  it('undoing a removed exercise keeps the sets ticked since', async () => {
    store(removeExercise(legs, 'row-kb-swing'));
    const left = readSession(legs.id);
    if (!left) throw new Error('missing');
    store(tickSet(left, 'row-kb-row', 0, false));
    const [swing] = legs.exercises;
    if (!swing) throw new Error('missing');
    await runMutation(useRestoreExercise, { sessionId: legs.id, exercise: swing, at: 0 });
    const now = readSession(legs.id);
    expect(now?.exercises.map((entry) => entry.exerciseId)).toEqual(['kb-swing', 'kb-row']);
    expect(now?.exercises[1]?.sets[0]?.done).toBe(false);
  });

  it('copying to the watch keeps what was changed while Garmin answered', async () => {
    store(legs);
    jest.mocked(garmin.copySetsToWatch).mockImplementation(async () => {
      store({ ...legs, note: 'Written meanwhile' });
      return {
        body: { activityId: 1, exerciseSets: [] },
        phone: 2,
        watch: 2,
        paired: 2,
        workSeconds: 70,
        restSeconds: 180,
        rests: 1,
      };
    });
    await runMutation(useCopyToWatch, legs);
    expect(readSession(legs.id)).toMatchObject({ note: 'Written meanwhile', workSeconds: 70 });
  });

  it('copies all the workouts of a day, so the second does not push out the first', async () => {
    const row = exercise('kb-row', [[20, 8]], { id: 'emom-row' });
    const emom = { ...legs, id: 'emom', startedAt: '2026-12-22T06:00:00Z', exercises: [row] };
    store({ ...legs, startedAt: '2026-12-22T05:00:00Z' });
    store(emom);
    store({ ...legs, id: 'other-day', date: '2026-12-15', exercises: [] });
    jest.mocked(garmin.copySetsToWatch).mockReset();
    jest.mocked(garmin.copySetsToWatch).mockResolvedValue({
      body: { activityId: 1, exerciseSets: [] },
      phone: 3,
      watch: 3,
      paired: 3,
      workSeconds: 90,
      restSeconds: 200,
      rests: 2,
    });
    await runMutation(useCopyToWatch, emom);
    const [sent] = jest.mocked(garmin.copySetsToWatch).mock.lastCall ?? [];
    expect(sent?.exercises.map((entry) => entry.exerciseId)).toEqual(['kb-swing', 'kb-row', 'kb-row']); // prettier-ignore
    expect(readSession(legs.id)?.watchSyncedAt).not.toBeNull();
    expect(readSession('other-day')?.watchSyncedAt).toBeNull();
  });

  it('disconnecting the coach leaves Garmin’s last sync alone', async () => {
    getDb().insert(healthSyncs).values({ source: 'garmin', syncedAt: '2026-12-22' }).run();
    await runMutation(useSaveKey, { name: 'coach', key: '' });
    expect(await readQuery(useSyncs)).toEqual({ garmin: '2026-12-22' });
    await runMutation(useSaveKey, { name: 'garminPersonal', key: '' });
    expect(await readQuery(useSyncs)).toEqual({});
  });
});

describe('Health Connect records', () => {
  it('become days and nights', () => {
    const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();
    const found = readPhoneHealth({
      steps: [{ startTime: at(22, 0), count: 8000 }, { startTime: at(23, 0), count: 0 }], // prettier-ignore
      sleep: [
        { startTime: at(21, 23), endTime: at(22, 6), stages: [{ startTime: at(21, 23), endTime: at(22, 1), stage: 5 }, { startTime: at(22, 1), endTime: at(22, 2), stage: 1 }, { startTime: at(22, 2), endTime: at(22, 6), stage: 4 }] }, // prettier-ignore
        { startTime: at(22, 14), endTime: at(22, 15) },
      ],
      weights: [{ time: at(22, 8), kg: 81 }, { time: at(22, 7), kg: 82 }], // prettier-ignore
      hrv: [{ time: at(22, 3), value: 50 }, { time: at(22, 4), value: 60 }], // prettier-ignore
      restingHr: [{ time: at(22, 4), value: 48 }],
    });
    expect(found.days).toEqual([
      { date: '2026-12-22', steps: 8000, sleepSeconds: 7 * 3600, hrv: 55, restingHr: 48 },
    ]);
    expect(found.nights).toHaveLength(1);
    expect(found.nights[0]?.stages.map((stage) => stage.kind)).toEqual(['deep', 'awake', 'light']);
    expect(found.weights).toEqual([{ date: '2026-12-22', kg: 81, source: 'health-connect' }]);
  });
});

it('counts a night that two apps wrote only once', () => {
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();
  const found = readPhoneHealth({
    steps: [],
    sleep: [
      { startTime: at(22, 0), endTime: at(22, 6) },
      { startTime: at(21, 23), endTime: at(22, 7) },
      { startTime: at(22, 14), endTime: at(22, 15) },
    ],
    weights: [],
    hrv: [],
    restingHr: [],
  });
  expect(found.days[0]?.sleepSeconds).toBe(9 * 3600);
  expect(found.nights).toHaveLength(1);
});

it('keeps a night on the clock of the place it was slept at', () => {
  // 23:30 – 07:00 in Tokyo, read at home after the trip.
  const tokyo = { totalSeconds: 9 * 3600 };
  const [night] = readPhoneHealth({
    steps: [],
    sleep: [
      {
        startTime: '2026-12-21T14:30:00Z',
        endTime: '2026-12-21T22:00:00Z',
        startZoneOffset: tokyo,
        endZoneOffset: tokyo,
      },
    ],
    weights: [],
    hrv: [],
    restingHr: [],
  }).nights;
  expect(night).toMatchObject({ date: '2026-12-22', offsetMinutes: 540 });
});

describe('a new usual plan', () => {
  const lastWeek = addDays(mondayOf(toIsoDate(new Date())), -7);
  const tuesday = addDays(lastWeek, 1);
  const rested = defaultPlan.map((day) => ({ ...day, kind: 'walk' as const, title: 'Walk' }));

  it('leaves what was done under the old one as it was', async () => {
    getDb().transaction((tx) =>
      putSession(tx, session(tuesday, [exercise('kb-swing', [[16, 10]])])),
    );
    const today = toIsoDate(new Date());
    const before = analyzeWeek(await data(), lastWeek, today).summary;
    expect(before.done).toBe(1);
    await runMutation(useSavePlan, { week: 'default', days: rested });
    const now = await data();
    expect(analyzeWeek(now, lastWeek, today).summary).toEqual(before);
    expect(planFor(now, today)?.kind).toBe('walk');
    // A second change keeps the first plan there, too.
    await runMutation(useSavePlan, { week: 'default', days: [...defaultPlan].reverse() });
    expect(analyzeWeek(await data(), lastWeek, today).summary).toEqual(before);
  });

  it('is the plan of all weeks while nothing was logged in the app', async () => {
    await runMutation(useSavePlan, { week: 'default', days: rested });
    expect((await data()).weekPlans.size).toBe(0);
  });
});

it('goes back to the usual bells after a lighter week', async () => {
  const swing = (kg: number, id: string) => [exercise('kb-swing', [[kg, 8]], { id })];
  getDb().transaction((tx) => {
    putSession(tx, session('2026-12-08', swing(24, 'usual')));
    putSession(tx, session('2026-12-15', swing(16, 'lighter')));
  });
  await runMutation<Mark, void>(useMark, { kind: 'deload', key: '2026-12-14', on: true });
  const id = await runMutation(useStartWorkout, {
    data: await data(),
    date: '2026-12-22',
    kind: 'strength-legs' as const,
    title: 'Legs',
  });
  const sets = readSession(id)?.exercises[0]?.sets.filter((set) => !set.warmup);
  expect(sets).toMatchObject([{ kg: 24, reps: 9 }]);
});

it('reads only the last months for Home, and still knows when it all began', async () => {
  const swing = (id: string) => [exercise('kb-swing', [[16, 10]], { id })];
  getDb().transaction((tx) => {
    putSession(tx, session('2024-01-02', swing('old'), { id: 'old' }));
    putSession(tx, session('2026-12-20', swing('new'), { id: 'new' }));
  });
  const recent = await new QueryClient().fetchQuery(recentHealthQuery('2026-12-22'));
  expect(recent.sessions.map(({ id }) => id)).toEqual(['new']);
  expect(recent.sessions[0]?.exercises[0]?.sets).toHaveLength(1);
  expect(recent.startedOn).toBe('2024-01-02');
  expect((await data()).sessions).toHaveLength(2);
});

it('shares one snapshot between screens', async () => {
  const client = new QueryClient();
  const first = await client.ensureQueryData(healthDataQuery());
  expect(await client.ensureQueryData(healthDataQuery())).toBe(first);
  client.clear();
});
