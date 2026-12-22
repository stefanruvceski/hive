import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { getDb } from '@/lib/db/client';
import { coreBusinesses } from '@/lib/db/schema';
import { openTestDatabase } from '@/lib/db/testing';

import { ensureBusiness, useArchiveBusiness } from './use-businesses';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

afterEach(() => jest.restoreAllMocks());

it("archives a business on the phone's day, not the UTC one", async () => {
  await openTestDatabase();
  const id = ensureBusiness(getDb(), '104052135', 'Moja firma');
  // Half past midnight in Belgrade, whatever time zone the tests run in.
  jest.spyOn(Date.prototype, 'toISOString').mockReturnValue('2026-12-21T23:30:00.000Z');
  jest.spyOn(Date.prototype, 'getFullYear').mockReturnValue(2026);
  jest.spyOn(Date.prototype, 'getMonth').mockReturnValue(11);
  jest.spyOn(Date.prototype, 'getDate').mockReturnValue(22);

  const client = new QueryClient({ defaultOptions: { mutations: { gcTime: Infinity } } });
  const { result } = await renderHook(() => useArchiveBusiness(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  await act(() => result.current.mutateAsync({ id, archived: true }));

  expect(getDb().select().from(coreBusinesses).get()?.archivedAt).toBe('2026-12-22');
});
