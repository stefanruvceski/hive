import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { newId } from '@/utils/ids';

import { healthKeys, healthMutations, refreshHealth } from './keys';
import { healthSessions } from './schema';
import { openSessionOn, putSession, readSession } from './session-store';
import { mondayOf } from '../domain/days';
import type { HealthData } from '../domain/health-data';
import { exerciseInfo, type ExerciseInfo, startingExercises, startingSets } from '../domain/plan';
import type { DayKind, Session, SessionExercise } from '../domain/types';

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
): SessionExercise {
  const deload = data.deloadWeeks.has(mondayOf(session.date));
  return {
    id: newId(),
    ...info,
    done: false,
    toFailure: null,
    sets: startingSets(data, session, info, deload),
  };
}

export type StartWorkout = {
  data: HealthData;
  date: string;
  kind: DayKind;
  title: string;
  /** Library ids; without them, what was done last time on such a day. */
  exercises?: readonly string[];
};

/** Opens the day's workout: the one going on, or a new one with last time's numbers filled in. */
export function useStartWorkout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ data, date, kind, title, exercises }: StartWorkout) => {
      const open = openSessionOn(date);
      if (open) return open;
      const id = newId();
      const ids = exercises ?? startingExercises(data, date, kind);
      const session: Session = {
        id,
        date,
        kind,
        title,
        startedAt: new Date().toISOString(),
        finishedAt: null,
        finished: false,
        saunaMinutes: 0,
        note: '',
        exercises: ids.flatMap((exerciseId) => {
          const info = exerciseInfo(exerciseId);
          return info ? [newSessionExercise(data, { id, date }, info)] : [];
        }),
        watchSyncedAt: null,
        workSeconds: null,
        restSeconds: null,
        rests: null,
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
