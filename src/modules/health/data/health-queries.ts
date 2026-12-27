import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { and, asc, desc, eq, gte, inArray, like, lt, min } from 'drizzle-orm';

import { useToday } from '@/hooks/use-today';
import { getDb } from '@/lib/db/client';
import { newId } from '@/utils/ids';

import { healthKeys, refreshHealth } from './keys';
import {
  healthActivities,
  healthCoachNotes,
  healthCustomExercises,
  healthIntensity,
  healthMarks,
  healthNights,
  healthPlanDays,
  healthPrefs,
  healthSessions,
  healthSyncs,
  healthWeights,
  healthWellness,
  healthWorkoutExercises,
} from './schema';
import { readSessions } from './session-store';
import { addDays, mondayOf, toIsoDate } from '../domain/days';
import { deletedWeightKey } from '../domain/deleted-weight';
import { healthData, type HealthData } from '../domain/health-data';
import { newsFor, type NewsItem } from '../domain/news';
import { readKg } from '../domain/numbers';
import { defaultPlan, isSamePlan } from '../domain/plan';
import { type Prefs, readPrefs } from '../domain/prefs';
import type { PlanDay, PlannedExercise, PlannedWorkout } from '../domain/types';

const byWeek = (rows: (typeof healthPlanDays.$inferSelect)[]) => {
  const weeks = new Map<string, PlanDay[]>();
  for (const { week, ...day } of rows) {
    const days = weeks.get(week);
    if (days) days.push(day);
    else weeks.set(week, [day]);
  }
  for (const days of weeks.values()) days.sort((a, b) => a.weekday - b.weekday);
  return weeks;
};

/** The rows, in the order of their positions, as one workout for each day and kind. */
function toWorkouts(rows: (typeof healthWorkoutExercises.$inferSelect)[]): PlannedWorkout[] {
  const workouts = new Map<string, PlannedWorkout & { exercises: PlannedExercise[] }>();
  for (const { startsOn, kind, savedAt, position: _position, ...exercise } of rows) {
    const key = `${startsOn}/${kind}`;
    const workout = workouts.get(key);
    if (workout) workout.exercises.push(exercise);
    else workouts.set(key, { startsOn, kind, savedAt, exercises: [exercise] });
  }
  return [...workouts.values()];
}

/** The first day anything is known about, whatever part of the history is read. */
function firstDay(db: ReturnType<typeof getDb>): string | null {
  const days = [
    db
      .select({ day: min(healthActivities.date) })
      .from(healthActivities)
      .get()?.day,
    db
      .select({ day: min(healthSessions.date) })
      .from(healthSessions)
      .get()?.day,
    db
      .select({ day: min(healthMarks.key) })
      .from(healthMarks)
      .where(eq(healthMarks.kind, 'done'))
      .get()?.day,
  ].filter((day) => typeof day === 'string');
  return days.sort()[0] ?? null;
}

/** Everything, or only what is newer than `since`. */
export function readHealth(since = ''): HealthData {
  const db = getDb();
  const weekPlans = byWeek(db.select().from(healthPlanDays).all());
  const plan = weekPlans.get('default') ?? defaultPlan;
  weekPlans.delete('default');
  const marks = db.select().from(healthMarks).all();
  const marked = (kind: string) =>
    new Set(marks.filter((mark) => mark.kind === kind).map((mark) => mark.key));
  return healthData({
    prefs: readPrefs(db.select().from(healthPrefs).all()),
    plan,
    weekPlans,
    workouts: toWorkouts(
      db.select().from(healthWorkoutExercises).orderBy(asc(healthWorkoutExercises.position)).all(),
    ),
    activities: db.select().from(healthActivities).where(gte(healthActivities.date, since)).all(),
    sessions: readSessions(since),
    weights: db.select().from(healthWeights).where(gte(healthWeights.date, since)).all(),
    wellness: db.select().from(healthWellness).where(gte(healthWellness.date, since)).all(),
    nights: db.select().from(healthNights).where(gte(healthNights.date, since)).all(),
    intensity: db.select().from(healthIntensity).where(gte(healthIntensity.date, since)).all(),
    doneByHand: marked('done'),
    deloadWeeks: marked('deload'),
    startedOn: firstDay(db),
  });
}

/**
 * One snapshot of everything, for every screen of Health: a few thousand small rows, read in a few
 * milliseconds and then shared, so the rules can look anywhere without more queries.
 */
export const healthDataQuery = () =>
  queryOptions({
    queryKey: healthKeys.data(),
    queryFn: async () => readHealth(),
    // Written only by this app, and every write refreshes it.
    staleTime: Number.POSITIVE_INFINITY,
    // Maps inside; comparing them would cost more than drawing again.
    structuralSharing: false,
  });

export const useHealthData = () => useQuery(healthDataQuery());

/** Enough for this week, recovery, reminders, last month's recap and the weight trend. */
const RECENT_DAYS = 120;

/**
 * The last months only, for what runs outside Health: Home, the widgets, the reminders and a sync
 * must not wait for years of history. Records and badges need `healthDataQuery`.
 */
export const recentHealthQuery = (today: string) => {
  const since = addDays(today, -RECENT_DAYS);
  return queryOptions({
    queryKey: healthKeys.recent(since),
    queryFn: async () => readHealth(since),
    staleTime: Number.POSITIVE_INFINITY,
    structuralSharing: false,
  });
};

export const useRecentHealth = (today: string) => useQuery(recentHealthQuery(today));

// ---------------------------------------------------------------- preferences

export function useSetPrefs() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (changes: Partial<Prefs>) => {
      getDb().transaction((tx) => {
        for (const [key, value] of Object.entries(changes)) {
          tx.insert(healthPrefs)
            .values({ key, value })
            .onConflictDoUpdate({ target: healthPrefs.key, set: { value } })
            .run();
        }
      });
    },
    onMutate: async (changes) => {
      await queryClient.cancelQueries({ queryKey: healthKeys.data() });
      queryClient.setQueryData(healthDataQuery().queryKey, (data) =>
        data ? healthData({ ...data, prefs: { ...data.prefs, ...changes } }) : data,
      );
    },
    onSettled: () => refreshHealth(queryClient),
  });
}

// ---------------------------------------------------------------- plan

/**
 * The usual plan changes from now on: weeks trained by the old one get it as their own, or what was
 * done in them would count as missed, and streaks and badges would go. Weeks before the first
 * workout logged in the app had no plan to keep.
 */
function keepPastWeeks(tx: Pick<ReturnType<typeof getDb>, 'select' | 'insert'>): void {
  const first = [
    tx
      .select({ day: min(healthSessions.date) })
      .from(healthSessions)
      .get()?.day,
    tx
      .select({ day: min(healthMarks.key) })
      .from(healthMarks)
      .where(eq(healthMarks.kind, 'done'))
      .get()?.day,
  ]
    .filter((day) => typeof day === 'string')
    .sort()[0];
  if (first === undefined) return;
  const weeks = byWeek(tx.select().from(healthPlanDays).all());
  const usual = weeks.get('default') ?? defaultPlan;
  const thisMonday = mondayOf(toIsoDate(new Date()));
  for (let week = mondayOf(first); week < thisMonday; week = addDays(week, 7)) {
    if (weeks.has(week)) continue;
    tx.insert(healthPlanDays)
      .values(usual.map((day) => ({ ...day, week })))
      .run();
  }
}

/** Saves the plan of one week, or (`default`) of every week without its own. */
export function useSavePlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ week, days }: { week: string; days: readonly PlanDay[] }) => {
      getDb().transaction((tx) => {
        if (week === 'default') keepPastWeeks(tx);
        tx.delete(healthPlanDays).where(eq(healthPlanDays.week, week)).run();
        if (days.length > 0) {
          tx.insert(healthPlanDays)
            .values(days.map((day) => ({ ...day, week })))
            .run();
        }
      });
    },
    onSettled: () => refreshHealth(queryClient),
  });
}

/**
 * Gives strength days new exercises from a day on. Kinds left out keep theirs. `replaced` puts back
 * what was there before (Undo).
 */
export function useSaveWorkouts() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      startsOn,
      workouts,
      replaced = [],
    }: {
      startsOn: string;
      workouts: readonly Pick<PlannedWorkout, 'kind' | 'exercises'>[];
      replaced?: readonly PlannedWorkout[];
    }) => {
      const savedAt = new Date().toISOString();
      const rows = [
        ...workouts.map((workout) => ({ ...workout, startsOn, savedAt })),
        ...replaced,
      ].flatMap(({ exercises, ...workout }) =>
        exercises.map((exercise, position) => ({ ...workout, ...exercise, position })),
      );
      const kinds = [...workouts, ...replaced].map((workout) => workout.kind);
      getDb().transaction((tx) => {
        tx.delete(healthWorkoutExercises)
          .where(
            and(
              gte(healthWorkoutExercises.startsOn, startsOn),
              inArray(healthWorkoutExercises.kind, kinds),
            ),
          )
          .run();
        if (rows.length > 0) tx.insert(healthWorkoutExercises).values(rows).run();
      });
    },
    onSettled: () => refreshHealth(queryClient),
  });
}

/** Takes new workouts out again, so the days start with what was done before them. */
export function useRemoveWorkouts() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (workouts: readonly Pick<PlannedWorkout, 'startsOn' | 'kind'>[]) => {
      getDb().transaction((tx) => {
        for (const { startsOn, kind } of workouts) {
          tx.delete(healthWorkoutExercises)
            .where(
              and(
                eq(healthWorkoutExercises.startsOn, startsOn),
                eq(healthWorkoutExercises.kind, kind),
              ),
            )
            .run();
        }
      });
    },
    onSettled: () => refreshHealth(queryClient),
  });
}

/** Whether the week has its own plan that differs from the usual one. */
export const hasOwnPlan = (data: HealthData, monday: string): boolean => {
  const own = data.weekPlans.get(monday);
  return own !== undefined && !isSamePlan(own, data.plan);
};

// ---------------------------------------------------------------- marks

export type Mark = { kind: 'done' | 'deload' | 'news'; key: string; on: boolean };

/** Checks a day off by hand, makes a week a lighter one, or dismisses a piece of news. */
export function useMark() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ kind, key, on }: Mark) => {
      const db = getDb();
      const row = { kind, key, date: toIsoDate(new Date()) };
      if (on) {
        db.insert(healthMarks).values(row).onConflictDoNothing().run();
        // News is about the last days; what was dismissed long ago can't come back.
        if (kind === 'news') {
          db.delete(healthMarks)
            .where(and(eq(healthMarks.kind, 'news'), lt(healthMarks.date, addDays(row.date, -60))))
            .run();
        }
      } else {
        db.delete(healthMarks)
          .where(and(eq(healthMarks.kind, kind), eq(healthMarks.key, key)))
          .run();
      }
    },
    onSettled: () =>
      Promise.all([
        refreshHealth(queryClient),
        queryClient.invalidateQueries({ queryKey: healthKeys.news() }),
      ]),
  });
}

const seenNewsQuery = () =>
  queryOptions({
    queryKey: healthKeys.news(),
    queryFn: async () =>
      getDb()
        .select({ key: healthMarks.key })
        .from(healthMarks)
        .where(eq(healthMarks.kind, 'news'))
        .all()
        .map((mark) => mark.key),
  });

/** What is new and not dismissed yet. */
export function useNews(data: HealthData): NewsItem[] {
  const today = useToday();
  const seen = useQuery(seenNewsQuery()).data;
  return seen ? newsFor(data, today).filter((item) => !seen.includes(item.id)) : [];
}

// ---------------------------------------------------------------- weight

/** Null deletes the day's weight. */
export function useSetWeight() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ date, kg }: { date: string; kg: number | null }) => {
      if (kg !== null && readKg(String(kg)) === null) throw new Error('That is not a weight.');
      getDb().transaction((tx) => {
        const ofDay = and(
          eq(healthMarks.kind, 'weight-deleted'),
          like(healthMarks.key, deletedWeightKey(date, '%')),
        );
        if (kg === null) {
          const old = tx.select().from(healthWeights).where(eq(healthWeights.date, date)).get();
          if (!old) return;
          tx.delete(healthWeights).where(eq(healthWeights.date, date)).run();
          // intervals.icu or the phone may still have it, and would send it again.
          const key = deletedWeightKey(date, old.kg);
          tx.insert(healthMarks)
            .values({ kind: 'weight-deleted', key, date: toIsoDate(new Date()) })
            .onConflictDoNothing()
            .run();
          return;
        }
        tx.delete(healthMarks).where(ofDay).run();
        const row = { date, kg, source: 'manual' as const };
        tx.insert(healthWeights)
          .values(row)
          .onConflictDoUpdate({ target: healthWeights.date, set: row })
          .run();
      });
    },
    onSettled: () => refreshHealth(queryClient),
  });
}

// ---------------------------------------------------------------- own exercises

export type CustomExercise = typeof healthCustomExercises.$inferSelect;

const customExercisesQuery = () =>
  queryOptions({
    queryKey: healthKeys.custom(),
    queryFn: async (): Promise<CustomExercise[]> =>
      getDb().select().from(healthCustomExercises).all(),
  });

export const useCustomExercises = () => useQuery(customExercisesQuery());

export function useSaveCustomExercise() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: Omit<CustomExercise, 'id' | 'archivedAt'> & { id?: string }) => {
      const name = input.name.trim();
      if (!name) throw new Error('An exercise needs a name.');
      const row = { ...input, name, id: input.id ?? `own-${newId()}`, archivedAt: null };
      getDb()
        .insert(healthCustomExercises)
        .values(row)
        .onConflictDoUpdate({ target: healthCustomExercises.id, set: row })
        .run();
      return row.id;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: healthKeys.custom() }),
  });
}

/** Logged workouts keep their name and sets; the exercise only leaves the list. */
export function useArchiveCustomExercise() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      getDb()
        .update(healthCustomExercises)
        .set({ archivedAt: new Date().toISOString() })
        .where(eq(healthCustomExercises.id, id))
        .run();
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: healthKeys.custom() }),
  });
}

// ---------------------------------------------------------------- coach notes and syncs

export type CoachNote = typeof healthCoachNotes.$inferSelect;

const coachNotesQuery = () =>
  queryOptions({
    queryKey: healthKeys.coach(),
    queryFn: async (): Promise<CoachNote[]> =>
      getDb().select().from(healthCoachNotes).orderBy(desc(healthCoachNotes.date)).all(),
  });

export const useCoachNotes = () => useQuery(coachNotesQuery());

export type SyncTimes = Partial<Record<string, string>>;

/** When each source was read last. */
export const syncsQuery = () =>
  queryOptions({
    queryKey: healthKeys.syncs(),
    queryFn: async (): Promise<SyncTimes> =>
      Object.fromEntries(
        getDb()
          .select()
          .from(healthSyncs)
          .all()
          .map((row) => [row.source, row.syncedAt]),
      ),
  });

export const useSyncs = () => useQuery(syncsQuery());

/** Forgets what came from a source that was disconnected. */
export function forgetSyncs(sources: readonly string[]): void {
  getDb()
    .delete(healthSyncs)
    .where(inArray(healthSyncs.source, [...sources]))
    .run();
}
