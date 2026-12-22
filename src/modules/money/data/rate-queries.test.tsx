// NBS rates kept in the database, and asking again after a failure.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { runMutation } from '@/lib/db/testing/hooks';

import { getNbsRate } from './fx-client';
import { useSaveRate } from './queries';
import { storeNbsRate, useNbsRate } from './rate-queries';
import { moneyRates } from './schema';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('./fx-client', () => ({ getNbsRate: jest.fn() }));

const answer = (rate: number) =>
  ({ rate, source: 'resenje', failure: null, detail: null }) as const;
const today = '2026-12-15';
const rates = () => getDb().select().from(moneyRates).all();

beforeEach(async () => {
  jest.mocked(getNbsRate).mockReset();
  await openTestDatabase();
});

describe('the NBS rate of a day', () => {
  it('is asked for again after a failure (D5)', async () => {
    jest
      .mocked(getNbsRate)
      .mockResolvedValueOnce({ rate: null, source: null, failure: 'network', detail: null })
      .mockResolvedValueOnce(answer(117.2));
    const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    const { result } = await renderHook(() => useNbsRate('EUR', today, today), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    await waitFor(() => expect(result.current.failure).toBe('no connection to the rate service'));
    expect(result.current.data).toBeUndefined();

    await act(async () => result.current.retry());
    await waitFor(() => expect(result.current.data).toBe(117.2));
    expect(result.current.failure).toBeNull();
  });

  it('is not kept for a day still to come (D9)', async () => {
    jest.mocked(getNbsRate).mockResolvedValue(answer(117.2));
    expect(await storeNbsRate('EUR', '2026-12-20', today)).toBe(true);
    expect(rates()).toEqual([]);
  });

  it('replaces an earlier NBS rate but never a typed one (D9)', async () => {
    jest.mocked(getNbsRate).mockResolvedValueOnce(answer(117)).mockResolvedValue(answer(117.2));
    await storeNbsRate('EUR', today, today);
    await storeNbsRate('EUR', today, today);
    expect(rates()).toEqual([{ currency: 'EUR', date: today, rate: 117.2, source: 'nbs' }]);

    await runMutation(useSaveRate, { currency: 'EUR', date: today, rate: 120 });
    await storeNbsRate('EUR', today, today);
    expect(rates()).toEqual([{ currency: 'EUR', date: today, rate: 120, source: 'manual' }]);
  });
});
