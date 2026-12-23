// One workout and the services behind it: its sets on the watch, its reps and its route.
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getDb } from '@/lib/db/client';
import { readSecret } from '@/lib/secrets';

import { copySetsToWatch, sendWorkoutToWatch } from './garmin-client';
import { fetchReps, fetchRoute, sendWeight } from './intervals-client';
import { healthKeys, refreshHealth } from './keys';
import { putSession } from './session-store';
import type { MergedSets } from '../domain/garmin-sets';
import type { Session } from '../domain/types';

export type WatchCopy = { status: 'copied'; merged: MergedSets } | { status: 'not-yet' };

/** Copies the workout's sets into the watch's activity, and keeps the watch's work and rest times. */
export function useCopyToWatch() {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (session: Session): Promise<WatchCopy> => {
      const merged = await copySetsToWatch(session);
      if (!merged) return { status: 'not-yet' };
      const copied: Session = {
        ...session,
        watchSyncedAt: new Date().toISOString(),
        workSeconds: merged.workSeconds,
        restSeconds: merged.restSeconds,
        rests: merged.rests,
      };
      getDb().transaction((tx) => putSession(tx, copied));
      queryClient.setQueryData(healthKeys.session(session.id), copied);
      return { status: 'copied', merged };
    },
    onSettled: () => refreshHealth(queryClient),
  });
}

/** Puts the planned workout on the watch's calendar. */
export function useSendToWatch() {
  return useMutation({
    networkMode: 'always',
    mutationFn: ({ session, restSeconds }: { session: Session; restSeconds: number }) =>
      sendWorkoutToWatch(session, restSeconds),
  });
}

/** The reps of an interval workout; asked when its day is opened. */
export const repsQuery = (activityId: string) =>
  queryOptions({
    queryKey: healthKeys.reps(activityId),
    queryFn: () => fetchReps(activityId),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });

export const useReps = (activityId: string | null) =>
  useQuery({ ...repsQuery(activityId ?? ''), enabled: activityId !== null });

const routeQuery = (activityId: string) =>
  queryOptions({
    queryKey: healthKeys.route(activityId),
    queryFn: () => fetchRoute(activityId),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });

export const useRoute = (activityId: string, enabled: boolean) =>
  useQuery({ ...routeQuery(activityId), enabled });

/** Sends a weight the user typed on to intervals.icu; without a key there is nowhere to send it. */
export async function shareWeight(athlete: string, date: string, kg: number): Promise<void> {
  if (await readSecret('health.intervals')) await sendWeight(athlete, date, kg);
}
