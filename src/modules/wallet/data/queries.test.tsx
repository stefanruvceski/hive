// Cards against a real database.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';

import {
  topCard,
  useCard,
  useCards,
  useCreateCard,
  useOpenCard,
  usePinCard,
  useUpdateCard,
} from './queries';
import { useMonthReceipts, useReceipts } from './receipt-queries';
import { walletReceipts } from './schema';
import { defaultCardColor } from '../domain/card-colors';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

beforeEach(() => openTestDatabase());

const draft = {
  name: 'Maxi',
  number: '4006381333931',
  format: 'EAN_13',
  color: defaultCardColor,
  note: '',
};

describe('cards', () => {
  it('changes a card and keeps its uses and pin', async () => {
    const id = await runMutation(useCreateCard, draft);
    await runMutation(useOpenCard, id);
    await runMutation(usePinCard, { id, pinned: true });
    await runMutation(useUpdateCard, { id, ...draft, name: ' Moj Maxi ', number: '123' });

    expect(await readQuery(() => useCard(id))).toMatchObject({
      name: 'Moj Maxi',
      number: '123',
      uses: 1,
      pinned: true,
    });
  });

  it('finds the first card of the list for the shortcut', async () => {
    expect(await readQuery(() => useCard(topCard))).toBeNull();
    const pinned = await runMutation(useCreateCard, draft);
    await runMutation(useCreateCard, { ...draft, name: 'Idea' });
    await runMutation(usePinCard, { id: pinned, pinned: true });
    expect((await readQuery(() => useCard(topCard)))?.id).toBe(pinned);
  });

  it('does not read the receipts again when a card is opened', async () => {
    const id = await runMutation(useCreateCard, draft);
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: 60_000, gcTime: Infinity } },
    });
    const { result } = await renderHook(
      () => ({ cards: useCards(), receipts: useReceipts(), open: useOpenCard() }),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    );
    await waitFor(() => expect(result.current.receipts.isSuccess).toBe(true));
    const readAt = result.current.receipts.dataUpdatedAt;
    jest.spyOn(Date, 'now').mockReturnValue(readAt + 5000);

    await act(() => result.current.open.mutateAsync(id));
    await waitFor(() => expect(result.current.cards.data?.[0]?.uses).toBe(1));
    expect(result.current.receipts.dataUpdatedAt).toBe(readAt);
    jest.restoreAllMocks();
  });
});

describe('useMonthReceipts', () => {
  const seed = (id: string, time: string | null, addedAt = 1) =>
    getDb()
      .insert(walletReceipts)
      .values({ id, url: id, sourceKey: id, time, total: 100, status: 'ok', addedAt })
      .run();

  it('reads one month, a receipt without a time by the local day it was scanned', async () => {
    seed('nov', '2026-11-30T23:59:59');
    seed('dec', '2026-12-01T00:00:00');
    seed('night', null, new Date(2026, 11, 1, 0, 30).getTime());
    seed('jan', null, new Date(2027, 0, 1).getTime());

    expect((await readQuery(() => useMonthReceipts('2026-12'))).receipts).toHaveLength(2);
    expect(await readQuery(() => useMonthReceipts('2025-01'))).toEqual({
      receipts: [],
      hasReceipts: true,
    });
  });
});
