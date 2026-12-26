import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { desc, eq, gt } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';

import { healthKeys } from './keys';
import { healthTimers } from './schema';
import { findReady, type ReadyWorkout } from '../exercises/ready';

export type TimerDraft = typeof healthTimers.$inferSelect;

/** Later than this nobody goes on with a workout. */
const KEEP_MS = 12 * 3_600_000;

const timersQuery = () =>
  queryOptions({
    queryKey: healthKeys.timers(),
    queryFn: async (): Promise<TimerDraft[]> =>
      getDb()
        .select()
        .from(healthTimers)
        .where(gt(healthTimers.savedAt, new Date(Date.now() - KEEP_MS).toISOString()))
        .orderBy(desc(healthTimers.savedAt))
        .all(),
  });

export type UnfinishedTimer = { draft: TimerDraft; workout: ReadyWorkout; sets: number };

/** Ready workouts the phone closed the app on, the newest first; ones never really begun left out. */
export function useUnfinishedTimers(): UnfinishedTimer[] {
  const drafts = useQuery(timersQuery()).data ?? [];
  return drafts.flatMap((draft) => {
    const workout = findReady(draft.workoutId);
    const stations = workout?.stations.length;
    // An update of the app may have changed the workout; its rounds would count for the wrong ones.
    if (!workout || draft.kg.length !== stations || draft.clock.done.length !== stations) return [];
    const sets = draft.clock.done.reduce((sum, times) => sum + times, 0);
    return sets > 0 || draft.clock.at > 0 ? [{ draft, workout, sets }] : [];
  });
}

/** One after the other: a step must not be written after the workout was left. */
const scope = { id: 'health-timer' };

/** Writes where the clock is, at every step. */
export function useKeepTimer() {
  const queryClient = useQueryClient();
  return useMutation({
    scope,
    mutationFn: async (step: Omit<TimerDraft, 'savedAt'>) => {
      const row = { ...step, savedAt: new Date().toISOString() };
      getDb()
        .insert(healthTimers)
        .values(row)
        .onConflictDoUpdate({ target: healthTimers.workoutId, set: row })
        .run();
    },
    // Only read again when a screen asks: nobody looks at it while the clock is on.
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: healthKeys.timers(), refetchType: 'none' }),
  });
}

/** The workout was saved, ended or left. */
export function useForgetTimer() {
  const queryClient = useQueryClient();
  return useMutation({
    scope,
    mutationFn: async (workoutId: string) => {
      getDb().delete(healthTimers).where(eq(healthTimers.workoutId, workoutId)).run();
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: healthKeys.timers() }),
  });
}
