// One workout and the services behind it: its sets on the watch, its reps and its route.
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { readSecret } from '@/lib/secrets';

import { copySetsToWatch, sendWorkoutToWatch } from './garmin-client';
import { fetchReps, fetchRoute, sendWeight } from './intervals-client';
import { healthKeys, refreshHealth } from './keys';
import { healthSessions } from './schema';
import { readSession } from './session-store';
import type { MergedSets } from '../domain/garmin-sets';
import type { Session } from '../domain/types';

export type WatchCopy = { status: 'copied'; merged: MergedSets } | { status: 'not-yet' };

/** Copies the workout's sets into the watch's activity, and keeps the watch's work and rest times. */
export function useCopyToWatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (session: Session): Promise<WatchCopy> => {
      const merged = await copySetsToWatch(session);
      if (!merged) return { status: 'not-yet' };
      // Only what the watch said: the workout may have been changed while Garmin was answering.
      getDb()
        .update(healthSessions)
        .set({
          watchSyncedAt: new Date().toISOString(),
          workSeconds: merged.workSeconds,
          restSeconds: merged.restSeconds,
          rests: merged.rests,
        })
        .where(eq(healthSessions.id, session.id))
        .run();
      queryClient.setQueryData(healthKeys.session(session.id), readSession(session.id));
      return { status: 'copied', merged };
    },
    onSettled: () => refreshHealth(queryClient),
  });
}

/** Puts the planned workout on the watch's calendar. */
export function useSendToWatch() {
  return useMutation({
    mutationFn: ({ session, restSeconds }: { session: Session; restSeconds: number }) =>
      sendWorkoutToWatch(session, restSeconds),
  });
}

/** The reps of an interval workout; asked when its day is opened. */
export const repsQuery = (activityId: string) =>
  queryOptions({
    queryKey: healthKeys.reps(activityId),
    queryFn: ({ signal }) => fetchReps(activityId, signal),
    networkMode: 'online',
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });

export const useReps = (activityId: string | null) =>
  useQuery({ ...repsQuery(activityId ?? ''), enabled: activityId !== null });

const routeQuery = (activityId: string) =>
  queryOptions({
    queryKey: healthKeys.route(activityId),
    queryFn: ({ signal }) => fetchRoute(activityId, signal),
    networkMode: 'online',
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });

export const useRoute = (activityId: string, enabled: boolean) =>
  useQuery({ ...routeQuery(activityId), enabled });

/** Sends a weight the user typed on to intervals.icu; without a key there is nowhere to send it. */
export function useShareWeight() {
  return useMutation({
    mutationFn: async ({ athlete, date, kg }: { athlete: string; date: string; kg: number }) => {
      if (await readSecret('health.intervals')) await sendWeight(athlete, date, kg);
    },
  });
}
