// The sync that runs without opening Money, against a real database.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, waitFor } from '@testing-library/react-native';

import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { runMutation } from '@/lib/db/testing/hooks';
import { publish } from '@/lib/events';

import { getNbsRate } from './data/fx-client';
import { seedCategories, useSaveRate } from './data/queries';
import { type RuleDraft, useSaveRule } from './data/recurring-queries';
import { moneyCategories, moneyEntries, moneyRecurring } from './data/schema';
import { MoneyStartupSync } from './startup-sync';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('./data/fx-client', () => ({ getNbsRate: jest.fn() }));
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-15' }));

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 15, 9) });
  jest.mocked(getNbsRate).mockReset();
  await openTestDatabase();
  seedCategories(getDb());
});

const rule = (over: Partial<RuleDraft> = {}): RuleDraft => ({
  space: 'private',
  businessId: null,
  kind: 'expense',
  amountMinor: 1000,
  currency: 'RSD',
  categoryId: getDb().select().from(moneyCategories).limit(1).get()!.id,
  note: 'rent',
  frequency: 'monthly',
  day: 1,
  startDate: '2026-12-01',
  ...over,
});

const mount = async () => {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  const view = await render(
    <QueryClientProvider client={client}>
      <MoneyStartupSync />
    </QueryClientProvider>,
  );
  await act(async () => jest.advanceTimersByTime(100));
  return view;
};
const entries = () => getDb().select().from(moneyEntries).all();

describe('MoneyStartupSync', () => {
  it('creates what a rule owes without opening Money, once', async () => {
    await runMutation(useSaveRule, rule());
    const view = await mount();
    await waitFor(() => expect(entries()).toHaveLength(1));
    await view.unmount();

    await mount();
    await waitFor(() =>
      expect(getDb().select().from(moneyRecurring).get()?.generatedThrough).toBe('2026-12-15'),
    );
    expect(entries()).toHaveLength(1);
  });

  it('gets the rate a foreign rule waits for', async () => {
    jest
      .mocked(getNbsRate)
      .mockResolvedValue({ rate: 117.5, source: 'resenje', failure: null, detail: null });
    await runMutation(useSaveRule, rule({ currency: 'EUR' }));
    await mount();

    await waitFor(() => expect(entries()).toHaveLength(1));
    expect(entries()[0]).toMatchObject({ rate: 117.5, amountRsdMinor: 117500 });
    expect(getNbsRate).toHaveBeenCalledWith('EUR', '2026-12-01', '2026-12-15');
  });

  it('keeps a foreign rule waiting while offline', async () => {
    jest
      .mocked(getNbsRate)
      .mockResolvedValue({ rate: null, source: null, failure: 'network', detail: null });
    await runMutation(useSaveRate, { currency: 'EUR', date: '2024-01-10', rate: 90 });
    await runMutation(useSaveRule, rule({ currency: 'EUR' }));
    await mount();

    await waitFor(() => expect(getNbsRate).toHaveBeenCalled());
    // A rate of two years ago is not this month's.
    expect(entries()).toEqual([]);
    expect(getDb().select().from(moneyRecurring).get()?.generatedThrough).toBe('2026-11-30');
  });

  it('imports a receipt as it is published', async () => {
    await mount();
    await act(async () => {
      getDb().transaction((tx) =>
        publish(tx, {
          type: 'receipt.scanned',
          payload: {
            version: 1,
            receiptId: 'r1',
            sourceRef: 'vl-1',
            shop: 'LIDL',
            pib: null,
            total: 500,
            currency: 'RSD',
            issuedAt: '2026-12-15T08:00:00',
            items: [],
          },
        }),
      );
    });
    await waitFor(() => expect(entries()).toHaveLength(1));
  });
});
