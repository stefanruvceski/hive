import { queryOptions, useQuery } from '@tanstack/react-query';

import { healthKeys } from './keys';
import { type CatalogExercise, inCatalog } from '../exercises/catalog';
import type { Move, Tracks } from '../figure/types';

type Moves = Record<string, { steps: string[]; move: Move; tracks: Tracks } | undefined>;

export type LoadedExercise = CatalogExercise & NonNullable<Moves[string]>;

/**
 * Steps and movement of one exercise. The file is big, so it is read when the first exercise opens
 * and not at the start: a `require` inside a function runs only then.
 */
export const exerciseQuery = (id: string) =>
  queryOptions({
    queryKey: healthKeys.exercise(id),
    queryFn: async (): Promise<LoadedExercise | null> => {
      const moves = require('../exercises/moves.json') as Moves;
      const known = inCatalog(id);
      const moving = moves[id];
      return known && moving ? { ...known, ...moving } : null;
    },
    staleTime: Number.POSITIVE_INFINITY,
  });

export const useExercise = (id: string) => useQuery(exerciseQuery(id));
