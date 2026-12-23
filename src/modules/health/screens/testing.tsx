// Jest only: a Health screen over the real queries and an in-memory database. A test file mocks
// expo-sqlite, expo-router, the figure and the services, then calls these.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { getDb } from '@/lib/db/client';

import { healthDataQuery } from '../data/health-queries';
import { putSession } from '../data/session-store';
import type { Session } from '../domain/types';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

export async function renderHealth(screen: ReactElement) {
  // No timers and no retries: nothing outlives the test, and a failure shows at once.
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={client}>{screen}</QueryClientProvider>
    </SafeAreaProvider>,
  );
  return client;
}

/** What is stored now, read past the screen's own cache (and without rendering anything). */
export const storedHealth = () => new QueryClient().fetchQuery(healthDataQuery());

/** Stores a workout; its rows get ids of their own, so builders can be used for several. */
export const storeSession = (session: Session) =>
  getDb().transaction((tx) =>
    putSession(tx, {
      ...session,
      exercises: session.exercises.map((exercise) => ({
        ...exercise,
        id: `${session.id}/${exercise.id}`,
      })),
    }),
  );
