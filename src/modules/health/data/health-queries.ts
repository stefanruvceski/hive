import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { and, desc, eq, inArray, lt } from 'drizzle-orm';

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
  healthSyncs,
  healthWeights,
  healthWellness,
} from './schema';
import { readSessions } from './session-store';
import { addDays, toIsoDate } from '../domain/days';
import { healthData, type HealthData } from '../domain/health-data';
import { newsFor, type NewsItem } from '../domain/news';
import { defaultPlan, isSamePlan } from '../domain/plan';
import { type Prefs, readPrefs } from '../domain/prefs';
import type { PlanDay } from '../domain/types';

export { healthKeys };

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

function readHealth(): HealthData {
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
    activities: db.select().from(healthActivities).all(),
    sessions: readSessions(),
    weights: db.select().from(healthWeights).all(),
    wellness: db.select().from(healthWellness).all(),
    nights: db.select().from(healthNights).all(),
    intensity: db.select().from(healthIntensity).all(),
    doneByHand: marked('done'),
    deloadWeeks: marked('deload'),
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

/** Saves the plan of one week, or (`default`) of every week without its own. */
export function useSavePlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ week, days }: { week: string; days: readonly PlanDay[] }) => {
      getDb().transaction((tx) => {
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
      if (on) db.insert(healthMarks).values(row).onConflictDoNothing().run();
      else {
        db.delete(healthMarks)
          .where(and(eq(healthMarks.kind, kind), eq(healthMarks.key, key)))
          .run();
      }
    },
    onSettled: () =>
      Promise.all([
        refreshHealth(queryClient),
        queryClient.invalidateQueries({ queryKey: newsKey }),
      ]),
  });
}

const newsKey = [...healthKeys.all, 'news'] as const;

const seenNewsQuery = () =>
  queryOptions({
    queryKey: newsKey,
    queryFn: async () => {
      const db = getDb();
      // News is about the last days; what was dismissed before can't come back.
      db.delete(healthMarks)
        .where(
          and(
            eq(healthMarks.kind, 'news'),
            lt(healthMarks.date, addDays(toIsoDate(new Date()), -60)),
          ),
        )
        .run();
      return db
        .select({ key: healthMarks.key })
        .from(healthMarks)
        .where(eq(healthMarks.kind, 'news'))
        .all()
        .map((mark) => mark.key);
    },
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
      const db = getDb();
      if (kg === null) {
        db.delete(healthWeights).where(eq(healthWeights.date, date)).run();
        return;
      }
      if (kg < 20 || kg > 400) throw new Error('That is not a weight.');
      const row = { date, kg, source: 'manual' as const };
      db.insert(healthWeights)
        .values(row)
        .onConflictDoUpdate({ target: healthWeights.date, set: row })
        .run();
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
