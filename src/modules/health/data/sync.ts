// Brings in what the watch and the phone know, from every source the user connected. The sources
// don't depend on each other: one that fails says so and the others still arrive.
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { and, eq, gte, inArray, isNull, lt, ne, notInArray } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { logAppError } from '@/lib/error-log';
import { readSecret } from '@/lib/secrets';

import { fetchIntensity } from './garmin-personal';
import { readPhoneHealthDays, requestPhoneHealth, writePhoneWorkouts } from './health-connect';
import { healthDataQuery } from './health-queries';
import { fetchIntervals } from './intervals-client';
import { healthKeys, healthMutations, refreshHealth } from './keys';
import {
  healthActivities,
  healthIntensity,
  healthNights,
  healthPrefs,
  healthSessions,
  healthSyncs,
  healthWeights,
  healthWellness,
} from './schema';
import { serviceMessage } from './service-error';
import { analyzeDay } from '../domain/analysis';
import { addDays, momentOf, toIsoDate } from '../domain/days';
import type { HealthData } from '../domain/health-data';
import { doneExercises } from '../domain/strength';
import type { Weight, Wellness } from '../domain/types';

export const sourceNames = {
  intervals: 'intervals.icu',
  garmin: 'Garmin',
  phone: 'Health Connect',
} as const;
export type Source = keyof typeof sourceNames;

export type SyncReport = { failed: { source: Source; message: string }[]; synced: Source[] };

type Database = Pick<ReturnType<typeof getDb>, 'insert' | 'delete' | 'select' | 'update'>;

const wellnessFields = [
  'hrv',
  'restingHr',
  'sleepSeconds',
  'sleepScore',
  'sleepingHr',
  'steps',
  'respiration',
  'oxygen',
  'stress',
] as const satisfies (keyof Wellness)[];

/** Stores recovery days: a new value over an old one, or (`fill`) only where there was none. */
function putWellness(tx: Database, days: readonly Partial<Wellness>[], fill: boolean) {
  const known = new Map(
    tx
      .select()
      .from(healthWellness)
      .all()
      .map((row) => [row.date, row]),
  );
  for (const day of days) {
    if (!day.date) continue;
    const old = known.get(day.date);
    const row: typeof healthWellness.$inferInsert = { date: day.date };
    for (const field of wellnessFields) {
      const before = old?.[field] ?? null;
      const now = day[field] ?? null;
      row[field] = fill ? (before ?? now) : (now ?? before);
    }
    tx.insert(healthWellness)
      .values(row)
      .onConflictDoUpdate({ target: healthWellness.date, set: row })
      .run();
  }
}

/** What the user typed stays; Garmin's scale wins over Health Connect. */
function putWeights(tx: Database, weights: readonly Weight[]) {
  for (const weight of weights) {
    const replaces =
      weight.source === 'watch'
        ? ne(healthWeights.source, 'manual')
        : eq(healthWeights.source, 'health-connect');
    tx.insert(healthWeights)
      .values(weight)
      .onConflictDoUpdate({ target: healthWeights.date, set: weight, setWhere: replaces })
      .run();
  }
}

function markSynced(tx: Database, source: Source) {
  const syncedAt = new Date().toISOString();
  tx.insert(healthSyncs)
    .values({ source, syncedAt })
    .onConflictDoUpdate({ target: healthSyncs.source, set: { syncedAt } })
    .run();
}

async function syncIntervals(data: HealthData, today: string): Promise<boolean> {
  if (!(await readSecret('health.intervals'))) return false;
  const found = await fetchIntervals(data.prefs.intervalsAthlete, today);
  getDb().transaction((tx) => {
    // A workout deleted or merged there goes away here too, but only inside what was asked for.
    const ids = found.activities.map((activity) => activity.id);
    tx.delete(healthActivities)
      .where(
        and(
          gte(healthActivities.date, found.since),
          ids.length > 0 ? notInArray(healthActivities.id, ids) : undefined,
        ),
      )
      .run();
    for (const activity of found.activities) {
      tx.insert(healthActivities)
        .values(activity)
        .onConflictDoUpdate({ target: healthActivities.id, set: activity })
        .run();
    }
    putWellness(tx, found.wellness, false);
    putWeights(tx, found.weights);
    markSynced(tx, 'intervals');
  });
  return true;
}

/** The last days change until the watch has synced; older ones are read once. */
const INTENSITY_DAYS = 14;

async function syncGarmin(data: HealthData, today: string): Promise<boolean> {
  if (!(await readSecret('health.garmin-personal'))) return false;
  const days = Array.from({ length: INTENSITY_DAYS }, (_, index) =>
    addDays(today, index - INTENSITY_DAYS + 1),
  ).filter((day) => day >= addDays(today, -2) || !data.intensityOn.has(day));
  const found = await fetchIntensity(days);
  getDb().transaction((tx) => {
    for (const day of found) {
      tx.insert(healthIntensity)
        .values(day)
        .onConflictDoUpdate({ target: healthIntensity.date, set: day })
        .run();
    }
    markSynced(tx, 'garmin');
  });
  return true;
}

async function syncPhone(data: HealthData, today: string): Promise<boolean> {
  if (!data.prefs.healthConnect) return false;
  const found = await readPhoneHealthDays(45);
  if (!found) return false;
  getDb().transaction((tx) => {
    putWellness(tx, found.days, true);
    putWeights(tx, found.weights);
    for (const night of found.nights) {
      tx.insert(healthNights)
        .values(night)
        .onConflictDoUpdate({ target: healthNights.date, set: night })
        .run();
    }
    markSynced(tx, 'phone');
  });
  await shareWorkouts(data, today);
  return true;
}

/** Writes workouts to Health Connect once, unless the watch already did. */
async function shareWorkouts(data: HealthData, today: string): Promise<void> {
  const waiting = getDb()
    .select({ id: healthSessions.id })
    .from(healthSessions)
    .where(
      and(
        eq(healthSessions.finished, true),
        isNull(healthSessions.sharedAt),
        gte(healthSessions.date, addDays(today, -14)),
        lt(healthSessions.date, addDays(today, 1)),
      ),
    )
    .all()
    .map((row) => row.id);
  const sessions = data.sessions.filter(
    (session) =>
      waiting.includes(session.id) && analyzeDay(data, session.date, today).matched.length === 0,
  );
  const workouts = sessions.map((session) => {
    const start = session.startedAt ? new Date(session.startedAt) : momentOf(session.date, '06:00');
    const end = session.finishedAt ? new Date(session.finishedAt) : null;
    const hours = end ? (end.getTime() - start.getTime()) / 3_600_000 : 0;
    return {
      id: session.id,
      title: session.title,
      notes: doneExercises(session)
        .map((exercise) => exercise.name)
        .join(', '),
      start,
      // A workout finished the next day, or logged in one go, counts as an hour.
      end: end && hours > 0.05 && hours < 5 ? end : new Date(start.getTime() + 3_600_000),
    };
  });
  if (!(await writePhoneWorkouts(workouts))) return;
  getDb()
    .update(healthSessions)
    .set({ sharedAt: new Date().toISOString() })
    .where(
      inArray(
        healthSessions.id,
        sessions.map((session) => session.id),
      ),
    )
    .run();
}

/** One sync at a time, from the pull on a screen or on its own at the start. */
export function useSyncHealth() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: healthMutations.sync,
    scope: { id: 'health-sync' },
    networkMode: 'always',
    mutationFn: async (): Promise<SyncReport> => {
      const today = toIsoDate(new Date());
      const data = await queryClient.ensureQueryData(healthDataQuery());
      const report: SyncReport = { failed: [], synced: [] };
      const sources: readonly [Source, typeof syncPhone][] = [
        ['intervals', syncIntervals],
        ['garmin', syncGarmin],
        ['phone', syncPhone],
      ];
      // One after the other: the watch's own values have to be there before the phone fills gaps.
      for (const [source, sync] of sources) {
        try {
          if (await sync(data, today)) report.synced.push(source);
        } catch (error) {
          logAppError(`health.sync.${source}`, error);
          report.failed.push({ source, message: serviceMessage(error, sourceNames[source]) });
        }
      }
      return report;
    },
    onSettled: () =>
      Promise.all([
        refreshHealth(queryClient),
        queryClient.invalidateQueries({ queryKey: healthKeys.syncs() }),
      ]),
  });
}

export const useIsSyncing = () => useIsMutating({ mutationKey: healthMutations.sync }) > 0;

/** Turns Health Connect on (asking for its permissions) or off; true when it may be read. */
export function useConnectPhoneHealth() {
  const queryClient = useQueryClient();
  const sync = useSyncHealth();
  return useMutation({
    mutationFn: async (on: boolean): Promise<boolean> => {
      const allowed = on && (await requestPhoneHealth());
      const row = { key: 'healthConnect', value: allowed };
      getDb()
        .insert(healthPrefs)
        .values(row)
        .onConflictDoUpdate({ target: healthPrefs.key, set: row })
        .run();
      await refreshHealth(queryClient);
      return allowed;
    },
    onSuccess: (allowed) => {
      if (allowed) sync.mutate();
    },
  });
}
