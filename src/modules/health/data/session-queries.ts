import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { newId } from '@/utils/ids';

import { healthKeys, healthMutations, refreshHealth } from './keys';
import { healthCustomExercises, healthSessions } from './schema';
import { openSessionOn, putSession, readSession } from './session-store';
import { mondayOf } from '../domain/days';
import { type HealthData, ordinarySessions, planFor } from '../domain/health-data';
import type { ListedExercise } from '../domain/library-search';
import {
  exerciseInfo,
  type ExerciseInfo,
  plannedWorkout,
  startingExercises,
  startingSets,
} from '../domain/plan';
import { addExercise, restoreExercise, roundsToSets } from '../domain/session-edit';
import { lastTime } from '../domain/strength';
import {
  type DayKind,
  isStrength,
  type PlannedExercise,
  type Session,
  type SessionExercise,
} from '../domain/types';
import type { ReadyWorkout } from '../exercises/ready';

export const sessionQuery = (id: string) =>
  queryOptions({
    queryKey: healthKeys.session(id),
    queryFn: async () => readSession(id),
    staleTime: Number.POSITIVE_INFINITY,
  });

export const useSession = (id: string) => useQuery(sessionQuery(id));

export function newSessionExercise(
  data: HealthData,
  session: Pick<Session, 'id' | 'date'>,
  info: ExerciseInfo,
  planned?: PlannedExercise,
): SessionExercise {
  const deload = data.deloadWeeks.has(mondayOf(session.date));
  const ordinary = ordinarySessions(data);
  // Only ever done in lighter weeks: that is still better to go by than nothing.
  const sessions = lastTime(ordinary, session, info) ? ordinary : data.sessions;
  return {
    id: newId(),
    ...info,
    done: false,
    toFailure: null,
    sets: startingSets({ ...data, sessions }, session, info, deload, planned),
  };
}

/** The library's exercise, or the user's own; an archived one is no longer offered. */
function infoOf(id: string): ExerciseInfo | null {
  const listed = exerciseInfo(id);
  if (listed) return listed;
  const own = getDb()
    .select()
    .from(healthCustomExercises)
    .where(eq(healthCustomExercises.id, id))
    .get();
  if (!own || own.archivedAt !== null) return null;
  const { name, perSide, timed, weights } = own;
  return { exerciseId: id, name, perSide, timed, weights };
}

const emptySession = (date: string, kind: DayKind, title: string): Session => ({
  id: newId(),
  date,
  kind,
  title,
  startedAt: new Date().toISOString(),
  finishedAt: null,
  finished: false,
  saunaMinutes: 0,
  note: '',
  exercises: [],
  watchSyncedAt: null,
  workSeconds: null,
  restSeconds: null,
  rests: null,
});

export type StartWorkout = {
  data: HealthData;
  date: string;
  kind: DayKind;
  title: string;
  /** Exercise ids; without them, the plan's, or what was done last time on such a day. */
  exercises?: readonly string[];
};

/** Opens the day's workout: the one going on, or a new one with last time's numbers filled in. */
export function useStartWorkout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ data, date, kind, title, exercises }: StartWorkout) => {
      const open = openSessionOn(date);
      if (open) return open;
      const empty = emptySession(date, kind, title);
      const { id } = empty;
      const ids = exercises ?? startingExercises(data, date, kind);
      const given = exercises ? [] : (plannedWorkout(data, date, kind)?.exercises ?? []);
      const session: Session = {
        ...empty,
        exercises: ids.flatMap((exerciseId) => {
          const info = infoOf(exerciseId);
          const planned = given.find((exercise) => exercise.exerciseId === exerciseId);
          return info ? [newSessionExercise(data, empty, info, planned)] : [];
        }),
      };
      getDb().transaction((tx) => putSession(tx, session));
      queryClient.setQueryData(sessionQuery(id).queryKey, session);
      return id;
    },
    onSettled: () => refreshHealth(queryClient),
  });
}

/**
 * Stores the workout as it now is. The screen shows the change at once; writes go out one after the
 * other, so the last tap always wins. The snapshot is only marked old: it is read again when the
 * workout screen closes, not on every tick of a set.
 */
export function useSaveSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: healthMutations.sessions,
    scope: { id: 'health-sessions' },
    mutationFn: async (session: Session) => {
      getDb().transaction((tx) => putSession(tx, session));
    },
    onMutate: (session) => {
      queryClient.setQueryData(sessionQuery(session.id).queryKey, session);
    },
    onError: (_error, session) =>
      queryClient.invalidateQueries({ queryKey: healthKeys.session(session.id) }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: healthKeys.data(), refetchType: 'none' }),
  });
}

/** Undo of a removed exercise: into the workout as it is by then, so later ticks are kept. */
export function useRestoreExercise() {
  const queryClient = useQueryClient();
  return useMutation({
    scope: { id: 'health-sessions' },
    mutationFn: async (removed: { sessionId: string; exercise: SessionExercise; at: number }) => {
      const session = readSession(removed.sessionId);
      if (!session) return;
      const next = restoreExercise(session, removed.exercise, removed.at);
      getDb().transaction((tx) => putSession(tx, next));
      queryClient.setQueryData(sessionQuery(next.id).queryKey, next);
    },
    onSettled: () => refreshHealth(queryClient),
  });
}

/** For the end of a workout, and for a workout logged in one go. */
export function useFinishSession() {
  const queryClient = useQueryClient();
  return useMutation({
    scope: { id: 'health-sessions' },
    mutationFn: async (session: Session) => {
      const finished = {
        ...session,
        finished: true,
        finishedAt: session.finishedAt ?? new Date().toISOString(),
      };
      getDb().transaction((tx) => putSession(tx, finished));
      queryClient.setQueryData(sessionQuery(session.id).queryKey, finished);
    },
    onSettled: () => refreshHealth(queryClient),
  });
}

export function useDeleteSession() {
  const queryClient = useQueryClient();
  return useMutation({
    scope: { id: 'health-sessions' },
    mutationFn: async (id: string) => {
      getDb().delete(healthSessions).where(eq(healthSessions.id, id)).run();
      queryClient.setQueryData(sessionQuery(id).queryKey, null);
    },
    onSettled: () => refreshHealth(queryClient),
  });
}

/** Reads the snapshot again after a workout was changed (the screens under it are still mounted). */
export function useRefreshHealth() {
  const queryClient = useQueryClient();
  return () => void refreshHealth(queryClient);
}

/** Adds an exercise to today's workout, and opens one when there is none. */
export function useAddToToday() {
  const queryClient = useQueryClient();
  return useMutation({
    scope: { id: 'health-sessions' },
    mutationFn: async ({
      data,
      date,
      exercise,
    }: {
      data: HealthData;
      date: string;
      exercise: Pick<ListedExercise, 'id' | 'name' | 'perSide' | 'timed' | 'weights'>;
    }) => {
      const openId = openSessionOn(date);
      const plan = planFor(data, date);
      const strength = plan && isStrength(plan.kind) ? plan : null;
      const session: Session =
        (openId ? readSession(openId) : null) ??
        emptySession(date, strength?.kind ?? 'strength-upper', strength?.title ?? 'Strength');
      const { id: exerciseId, name, perSide, timed, weights } = exercise;
      const info = { exerciseId, name, perSide, timed, weights };
      const next = addExercise(session, newSessionExercise(data, session, info));
      getDb().transaction((tx) => putSession(tx, next));
      queryClient.setQueryData(sessionQuery(next.id).queryKey, next);
      return next.id;
    },
    onSettled: () => refreshHealth(queryClient),
  });
}

export type ReadyResult = {
  workout: ReadyWorkout;
  /** The bell of each station, and how many times each was done. */
  kg: readonly number[];
  done: readonly number[];
  startedAt: string;
  date: string;
  bells: readonly number[];
};

/** Keeps a workout against the clock like any other: a set for every round of each station. */
export function useLogReady() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ workout, kg, done, startedAt, date, bells }: ReadyResult) => {
      const session: Session = {
        ...emptySession(date, workout.kind, workout.title),
        startedAt,
        finishedAt: new Date().toISOString(),
        finished: true,
        exercises: workout.stations.flatMap((station, index): SessionExercise[] => {
          const info = exerciseInfo(station.exerciseId);
          const rounds = done[index] ?? 0;
          if (!info || rounds === 0) return [];
          // By the clock the watch counts the time; an open station is logged as its seconds.
          const byClock = station.reps === 0 && workout.style === 'intervals' ? workout.work : 0;
          const weight = info.weights > 0 ? (kg[index] ?? 0) : 0;
          return [
            {
              id: newId(),
              ...info,
              timed: byClock > 0 || info.timed,
              done: true,
              toFailure: null,
              sets: roundsToSets(weight, byClock || station.reps, rounds, bells),
            },
          ];
        }),
      };
      getDb().transaction((tx) => putSession(tx, session));
      queryClient.setQueryData(sessionQuery(session.id).queryKey, session);
      return session.id;
    },
    onSettled: () => refreshHealth(queryClient),
  });
}
