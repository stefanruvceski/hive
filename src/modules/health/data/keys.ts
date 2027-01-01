import type { QueryClient } from '@tanstack/react-query';

// Hierarchical key factory — every key for this module comes from here (07 §1).
export const healthKeys = {
  all: ['health'] as const,
  /** Everything the rules look at, as one snapshot. */
  data: () => [...healthKeys.all, 'data'] as const,
  /** The same for the last months only; under `data`, so every write refreshes it too. */
  recent: (since: string) => [...healthKeys.data(), 'since', since] as const,
  session: (id: string) => [...healthKeys.all, 'session', id] as const,
  exercise: (id: string) => [...healthKeys.all, 'exercise', id] as const,
  /** Drawn on this phone for an e-reader. */
  pocketDrawing: (id: string, kg: number) => [...healthKeys.all, 'pocket-drawing', id, kg] as const,
  /** What figurines are made with, and how one looks. */
  workshop: () => [...healthKeys.all, 'workshop'] as const,
  figurine: (plan: object, turn: number) => [...healthKeys.all, 'figurine', plan, turn] as const,
  custom: () => [...healthKeys.all, 'custom-exercises'] as const,
  coach: () => [...healthKeys.all, 'coach'] as const,
  /** News already dismissed. */
  news: () => [...healthKeys.all, 'news'] as const,
  syncs: () => [...healthKeys.all, 'syncs'] as const,
  /** Ready workouts that are not finished. */
  timers: () => [...healthKeys.all, 'timers'] as const,
  accounts: () => [...healthKeys.all, 'accounts'] as const,
  /** What the coach's key can use; goes with the accounts. */
  coachModels: () => [...healthKeys.accounts(), 'models'] as const,
  /** Fetched when a workout is opened, kept for the session only. */
  reps: (activityId: string) => [...healthKeys.all, 'reps', activityId] as const,
  route: (activityId: string) => [...healthKeys.all, 'route', activityId] as const,
};

export const healthMutations = {
  sync: ['health', 'sync'] as const,
  sessions: ['health', 'write-sessions'] as const,
};

/** After any write the snapshot is read again; screens keep showing the old one meanwhile. */
export const refreshHealth = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({ queryKey: healthKeys.data() });
