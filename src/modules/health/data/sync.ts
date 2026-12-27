// Brings in what the watch and the phone know, from every source the user connected. The sources
// don't depend on each other: one that fails says so and the others still arrive.
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { and, eq, gte, inArray, isNull, lt } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { logAppError } from '@/lib/error-log';
import { readSecret } from '@/lib/secrets';
import { serviceMessage } from '@/lib/service-error';

import { fetchIntensity } from './garmin-personal';
import { readPhoneHealthDays, requestPhoneHealth, writePhoneWorkouts } from './health-connect';
import { forgetSyncs, readHealth, recentHealthQuery } from './health-queries';
import { fetchIntervals } from './intervals-client';
import { healthKeys, healthMutations, refreshHealth } from './keys';
import {
  healthActivities,
  healthIntensity,
  healthMarks,
  healthNights,
  healthPrefs,
  healthSessions,
  healthSyncs,
  healthWeights,
  healthWellness,
} from './schema';
import { addDays, momentOf, toIsoDate } from '../domain/days';
import { isDeletedWeight } from '../domain/deleted-weight';
import { activitiesOn, type HealthData } from '../domain/health-data';
import { doneExercises } from '../domain/strength';
import { isStrengthType, type Weight, type Wellness } from '../domain/types';

export const sourceNames = {
  intervals: 'intervals.icu',
  garmin: 'Garmin',
  phone: 'Health Connect',
} as const;
export type Source = keyof typeof sourceNames;

export type SyncReport = { failed: { source: Source; message: string }[]; synced: Source[] };

/** One sync, handed from source to source. */
type Run = {
  /** What was there before it. */
  data: HealthData;
  today: string;
  /** The recovery days the watch has just given; `off` when none is connected. */
  watch: ReadonlyMap<string, Wellness> | 'off' | 'failed';
  /** Whether anything new was stored. Most syncs find nothing, and then nothing is read again. */
  changed: boolean;
};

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

/** Whether a row is stored exactly so: a sync brings months of days, and only the last ones differ. */
const isStored = <T extends object>(row: T, stored: NoInfer<T> | undefined): boolean =>
  stored !== undefined &&
  (Object.keys(row) as (keyof T)[]).every(
    (key) => row[key] === stored[key] || JSON.stringify(row[key]) === JSON.stringify(stored[key]),
  );

const byDay = <T extends { date: string }>(rows: readonly T[]) =>
  new Map(rows.map((row) => [row.date, row]));

const firstDayOf = (rows: readonly { date?: string }[]) =>
  rows.reduce((first, { date = first }) => (date < first ? date : first), '9999');

/** Stores recovery days: a new value over an old one, unless the old one is not `mine` to change. */
function putWellness(
  tx: Database,
  run: Run,
  days: readonly Partial<Wellness>[],
  mine: (date: string, field: (typeof wellnessFields)[number]) => boolean = () => true,
) {
  const known = byDay(
    tx
      .select()
      .from(healthWellness)
      .where(gte(healthWellness.date, firstDayOf(days)))
      .all(),
  );
  for (const day of days) {
    if (!day.date) continue;
    const old = known.get(day.date);
    const row: typeof healthWellness.$inferInsert = { date: day.date };
    for (const field of wellnessFields) {
      const before = old?.[field] ?? null;
      const now = day[field] ?? null;
      row[field] = mine(day.date, field) ? (now ?? before) : (before ?? now);
    }
    if (isStored(row, old)) continue;
    run.changed = true;
    tx.insert(healthWellness)
      .values(row)
      .onConflictDoUpdate({ target: healthWellness.date, set: row })
      .run();
  }
}

/** What the user typed or deleted stays so; Garmin's scale wins over Health Connect. */
function putWeights(tx: Database, run: Run, weights: readonly Weight[]) {
  const known = byDay(
    tx
      .select()
      .from(healthWeights)
      .where(gte(healthWeights.date, firstDayOf(weights)))
      .all(),
  );
  const deleted = tx
    .select({ key: healthMarks.key })
    .from(healthMarks)
    .where(eq(healthMarks.kind, 'weight-deleted'))
    .all()
    .map((mark) => mark.key);
  for (const weight of weights) {
    if (isDeletedWeight(weight, deleted)) continue;
    const old = known.get(weight.date);
    const keeps =
      old?.source === 'manual' || (old?.source === 'watch' && weight.source !== 'watch');
    if (keeps || isStored(weight, old)) continue;
    run.changed = true;
    tx.insert(healthWeights)
      .values(weight)
      .onConflictDoUpdate({ target: healthWeights.date, set: weight })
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

async function syncIntervals(run: Run): Promise<boolean> {
  if (!(await readSecret('health.intervals'))) {
    run.watch = 'off';
    return false;
  }
  const found = await fetchIntervals(run.data.prefs.intervalsAthlete, run.today);
  getDb().transaction((tx) => {
    // A workout deleted or merged there goes away here too, but only inside what was asked for.
    const known = new Map(
      tx
        .select()
        .from(healthActivities)
        .where(gte(healthActivities.date, found.since))
        .all()
        .map((row) => [row.id, row]),
    );
    const ids = new Set(found.activities.map((activity) => activity.id));
    const gone = [...known.keys()].filter((id) => !ids.has(id));
    if (gone.length > 0) {
      run.changed = true;
      tx.delete(healthActivities).where(inArray(healthActivities.id, gone)).run();
    }
    for (const activity of found.activities) {
      if (isStored(activity, known.get(activity.id))) continue;
      run.changed = true;
      tx.insert(healthActivities)
        .values(activity)
        .onConflictDoUpdate({ target: healthActivities.id, set: activity })
        .run();
    }
    putWellness(tx, run, found.wellness);
    putWeights(tx, run, found.weights);
    markSynced(tx, 'intervals');
  });
  run.watch = byDay(found.wellness);
  return true;
}

/** How far back intensity minutes are read. */
const INTENSITY_DAYS = 14;

/**
 * From here on a day may still change: the watch can be two days late. Counted from the last sync,
 * so a day that was only half over when it was read is read again, however long ago that was.
 */
function openSince(today: string): string {
  const last = getDb().select().from(healthSyncs).where(eq(healthSyncs.source, 'garmin')).get();
  const moment = last ? Date.parse(last.syncedAt) : Number.NaN;
  return Number.isNaN(moment)
    ? addDays(today, -INTENSITY_DAYS)
    : addDays(toIsoDate(new Date(Math.min(moment, Date.now()))), -2);
}

async function syncGarmin(run: Run): Promise<boolean> {
  const { data, today } = run;
  if (!(await readSecret('health.garmin-personal'))) return false;
  const since = openSince(today);
  const days = Array.from({ length: INTENSITY_DAYS }, (_, index) =>
    addDays(today, index - INTENSITY_DAYS + 1),
  ).filter((day) => day >= since || !data.intensityOn.has(day));
  const found = await fetchIntensity(days);
  getDb().transaction((tx) => {
    for (const day of found) {
      if (isStored(day, data.intensityOn.get(day.date))) continue;
      run.changed = true;
      tx.insert(healthIntensity)
        .values(day)
        .onConflictDoUpdate({ target: healthIntensity.date, set: day })
        .run();
    }
    markSynced(tx, 'garmin');
  });
  return true;
}

/** The phone's numbers of a day grow until it is over, so they only stand back for the watch's. */
const isPhones =
  ({ watch }: Run) =>
  (date: string, field: keyof Wellness): boolean =>
    watch === 'off' || (watch !== 'failed' && (watch.get(date)?.[field] ?? null) === null);

async function syncPhone(run: Run): Promise<boolean> {
  if (!run.data.prefs.healthConnect) return false;
  const found = await readPhoneHealthDays(45);
  if (!found) return false;
  getDb().transaction((tx) => {
    putWellness(tx, run, found.days, isPhones(run));
    putWeights(tx, run, found.weights);
    const known = byDay(
      tx
        .select()
        .from(healthNights)
        .where(gte(healthNights.date, firstDayOf(found.nights)))
        .all(),
    );
    for (const night of found.nights) {
      if (isStored(night, known.get(night.date))) continue;
      run.changed = true;
      tx.insert(healthNights)
        .values(night)
        .onConflictDoUpdate({ target: healthNights.date, set: night })
        .run();
    }
    markSynced(tx, 'phone');
  });
  await shareWorkouts(run.today);
  return true;
}

/** Writes workouts to Health Connect once, unless the watch already did. */
async function shareWorkouts(today: string): Promise<void> {
  const since = addDays(today, -14);
  const waiting = getDb()
    .select({ id: healthSessions.id })
    .from(healthSessions)
    .where(
      and(
        eq(healthSessions.finished, true),
        isNull(healthSessions.sharedAt),
        gte(healthSessions.date, since),
        lt(healthSessions.date, addDays(today, 1)),
      ),
    )
    .all()
    .map((row) => row.id);
  // Read now: the watch's workout may have arrived a moment ago, in this same sync.
  const data = waiting.length > 0 ? readHealth(since) : null;
  const sessions = (data?.sessions ?? []).filter(
    (session) =>
      waiting.includes(session.id) &&
      !(data && activitiesOn(data, session.date).some(({ type }) => isStrengthType(type))),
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
    mutationFn: async (): Promise<SyncReport> => {
      const today = toIsoDate(new Date());
      // Not `ensureQueryData`: it would hand over a snapshot from before the last change.
      const data = await queryClient.fetchQuery(recentHealthQuery(today));
      const run: Run = { data, today, watch: 'failed', changed: false };
      const report: SyncReport = { failed: [], synced: [] };
      const sources: readonly [Source, typeof syncPhone][] = [
        ['intervals', syncIntervals],
        ['garmin', syncGarmin],
        ['phone', syncPhone],
      ];
      // One after the other: the watch's own values have to be there before the phone fills gaps.
      for (const [source, sync] of sources) {
        try {
          if (await sync(run)) report.synced.push(source);
        } catch (error) {
          logAppError(`health.sync.${source}`, error);
          report.failed.push({ source, message: serviceMessage(error, sourceNames[source]) });
        }
      }
      if (run.changed) await refreshHealth(queryClient);
      return report;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: healthKeys.syncs() }),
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
      // Its last sync would stay old for good, and every look at the app would ask for a new one.
      if (!allowed) forgetSyncs(['phone']);
      await Promise.all([
        refreshHealth(queryClient),
        queryClient.invalidateQueries({ queryKey: healthKeys.syncs() }),
      ]);
      return allowed;
    },
    onSuccess: (allowed) => {
      if (allowed) sync.mutate();
    },
  });
}
