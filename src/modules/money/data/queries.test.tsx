import { getDb } from '@/lib/db/client';
import { coreBusinesses } from '@/lib/db/schema';
import { openTestDatabase } from '@/lib/db/testing';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';

import {
  type EntryDraft,
  useCategories,
  useDeleteEntry,
  useEntries,
  useItems,
  useRates,
  useRestoreEntries,
  useSaveEntry,
} from './queries';
import { useGenerateRecurring, useRecurring, useSaveRule, useStopRule } from './recurring-queries';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

beforeEach(() => openTestDatabase());

const draft = (over: Partial<EntryDraft> = {}): EntryDraft => ({
  space: 'private',
  businessId: null,
  kind: 'expense',
  amountMinor: 1000,
  currency: 'RSD',
  rate: 1,
  date: '2026-12-01',
  note: ' lunch ',
  categoryId: null,
  items: [],
  ...over,
});

async function category(kind: 'expense' | 'income' = 'expense') {
  const categories = await readQuery(useCategories);
  return categories.find((c) => c.space === 'private' && c.kind === kind)!;
}

describe('Money data in SQLite', () => {
  it('writes the default categories once, on the first read', async () => {
    const first = await readQuery(useCategories);
    const second = await readQuery(useCategories);

    expect(first.length).toBeGreaterThan(0);
    expect(second.map((c) => c.id)).toEqual(first.map((c) => c.id));
  });

  it('saves an entry with items, fixing the RSD value, and remembers a foreign rate', async () => {
    const food = await category();
    await runMutation(
      useSaveEntry,
      draft({
        currency: 'EUR',
        rate: 117.2,
        categoryId: food.id,
        items: [
          { name: 'Bread', amountMinor: 400, categoryId: food.id },
          { name: 'Milk', amountMinor: 600, categoryId: food.id },
        ],
      }),
    );

    const [entry] = await readQuery(useEntries);
    expect(entry).toMatchObject({ amountRsdMinor: 117200, note: 'lunch', categoryId: null });
    expect((await readQuery(useItems)).map((i) => i.name)).toEqual(['Bread', 'Milk']);
    expect(await readQuery(useRates)).toEqual([
      expect.objectContaining({ currency: 'EUR', date: '2026-12-01', rate: 117.2 }),
    ]);
    await expect(runMutation(useSaveEntry, draft({ amountMinor: 0 }))).rejects.toThrow(
      'An entry needs an amount.',
    );
  });

  it('edits an entry in place, replacing its items', async () => {
    const food = await category();
    await runMutation(
      useSaveEntry,
      draft({ items: [{ name: 'A', amountMinor: 1000, categoryId: food.id }] }),
    );
    const [saved] = await readQuery(useEntries);

    await runMutation(
      useSaveEntry,
      draft({ id: saved!.id, amountMinor: 2000, categoryId: food.id }),
    );

    const entries = await readQuery(useEntries);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ amountMinor: 2000, categoryId: food.id });
    expect(await readQuery(useItems)).toEqual([]);
  });

  it('writes a payout as two halves and deletes and restores both', async () => {
    getDb()
      .insert(coreBusinesses)
      .values({ id: 'b1', name: 'Shop', pib: '100000001', createdAt: '2026-12-01' })
      .run();
    await runMutation(useSaveEntry, draft({ kind: 'payout', businessId: 'b1' }));
    const halves = await readQuery(useEntries);
    expect(halves.map((e) => e.space).sort()).toEqual(['business', 'private']);
    expect(new Set(halves.map((e) => e.pairId)).size).toBe(1);

    const removed = await runMutation(useDeleteEntry, halves[0]!.id);
    expect(removed.entries).toHaveLength(2);
    expect(await readQuery(useEntries)).toEqual([]);

    await runMutation(useRestoreEntries, removed);
    expect(await readQuery(useEntries)).toHaveLength(2);
    expect(await runMutation(useDeleteEntry, 'missing')).toEqual({ entries: [], items: [] });
  });

  it('creates what a monthly rule owes once, and nothing after it is stopped', async () => {
    const rent = await category();
    await runMutation(useSaveRule, {
      space: 'private',
      businessId: null,
      kind: 'expense',
      amountMinor: 50000,
      currency: 'RSD',
      categoryId: rent.id,
      note: ' rent ',
      frequency: 'monthly',
      day: 1,
      startDate: '2026-10-01',
    });

    expect(await runMutation(useGenerateRecurring, '2026-12-15')).toBe(3);
    expect(await runMutation(useGenerateRecurring, '2026-12-15')).toBe(0);
    const entries = await readQuery(useEntries);
    expect(entries.map((e) => e.date).sort()).toEqual(['2026-10-01', '2026-11-01', '2026-12-01']);
    expect(entries[0]).toMatchObject({ note: 'rent', amountRsdMinor: 50000 });

    const [rule] = await readQuery(useRecurring);
    await runMutation(useStopRule, { id: rule!.id, endDate: '2026-12-20' });
    expect(await runMutation(useGenerateRecurring, '2027-02-15')).toBe(0);
  });

  it('waits for a rate before creating a foreign-currency entry', async () => {
    const rent = await category();
    await runMutation(useSaveRule, {
      space: 'private',
      businessId: null,
      kind: 'expense',
      amountMinor: 100,
      currency: 'EUR',
      categoryId: rent.id,
      note: '',
      frequency: 'monthly',
      day: 1,
      startDate: '2026-12-01',
    });

    expect(await runMutation(useGenerateRecurring, '2026-12-15')).toBe(0);
    await expect(
      runMutation(useSaveRule, {
        space: 'private',
        businessId: null,
        kind: 'expense',
        amountMinor: 0,
        currency: 'RSD',
        categoryId: rent.id,
        note: '',
        frequency: 'monthly',
        day: 1,
        startDate: '2026-12-01',
      }),
    ).rejects.toThrow('A rule needs an amount.');
    const rule = {
      space: 'private' as const,
      businessId: null,
      kind: 'expense' as const,
      amountMinor: 100,
      currency: 'RSD',
      categoryId: rent.id,
      note: '',
      frequency: 'monthly' as const,
      day: 32,
      startDate: '2026-12-01',
    };
    await expect(runMutation(useSaveRule, rule)).rejects.toThrow('Pick a day from 1 to 31.');
    await expect(
      runMutation(useSaveRule, { ...rule, frequency: 'weekly', day: 8 }),
    ).rejects.toThrow('Pick a weekday.');
    await expect(runMutation(useSaveRule, { ...rule, day: 1, startDate: '1.12.' })).rejects.toThrow(
      'Pick a start date.',
    );
  });
});
