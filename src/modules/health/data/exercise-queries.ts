import { queryOptions, useQuery } from '@tanstack/react-query';

import { healthKeys } from './keys';
import type { Exercise } from '../exercises/types';
import type { Tracks } from '../figure/types';

export type LoadedExercise = Exercise & { tracks: Tracks };

/** Steps and movement of one exercise. The library is big, so it loads when the first one opens. */
export const exerciseQuery = (id: string) =>
  queryOptions({
    queryKey: healthKeys.exercise(id),
    queryFn: async (): Promise<LoadedExercise | null> => {
      const [{ findExercise }, tracks] = await Promise.all([
        import('../exercises/library'),
        import('../exercises/tracks.json'),
      ]);
      const exercise = findExercise(id);
      const baked = (tracks.default as Record<string, Tracks | undefined>)[id];
      return exercise && baked ? { ...exercise, tracks: baked } : null;
    },
    staleTime: Number.POSITIVE_INFINITY,
  });

export const useExercise = (id: string) => useQuery(exerciseQuery(id));
