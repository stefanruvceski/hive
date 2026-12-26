// When Search reads the apps again, against an in-memory database.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import { useIsFocused } from 'expo-router';
import type { ReactNode } from 'react';

import { getDb } from '@/lib/db/client';
import { settings } from '@/lib/db/schema';
import { openTestDatabase } from '@/lib/db/testing';
import { searchableText, type SearchRow } from '@/utils/app-search';

import { type SearchApp, useSearchRows } from './use-search-rows';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => ({ useIsFocused: jest.fn(() => true) }));

const readRows = jest.fn((): SearchRow[] => [
  { id: 'a', title: 'Milk', detail: '', date: '', href: '/', text: searchableText(['Milk']) },
]);
const apps = [{ id: 'money', searchRows: readRows } as unknown as SearchApp];

let client: QueryClient;
const Wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);

beforeEach(async () => {
  readRows.mockClear();
  await openTestDatabase();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => client.clear());

it('reads years of history again only when something was written meanwhile', async () => {
  const hook = await renderHook(() => useSearchRows(apps), { wrapper: Wrapper });
  const visit = async (focused: boolean) => {
    jest.mocked(useIsFocused).mockReturnValue(focused);
    await hook.rerender({});
  };
  const settled = () => waitFor(() => expect(client.isFetching()).toBe(0));
  await waitFor(() => expect(hook.result.current[0]?.data?.find('mi').rows).toHaveLength(1));
  expect(readRows).toHaveBeenCalledTimes(1);

  // A result was opened and closed.
  await visit(false);
  await visit(true);
  await settled();
  expect(readRows).toHaveBeenCalledTimes(1);

  await visit(false);
  getDb().insert(settings).values({ key: 'x', value: '1' }).run();
  await visit(true);
  await waitFor(() => expect(readRows).toHaveBeenCalledTimes(2));
  await settled();
});
