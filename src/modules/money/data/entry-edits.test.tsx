// Saving over an entry, categories and rates, against a real database.
import { getDb } from '@/lib/db/client';
import { coreBusinesses } from '@/lib/db/schema';
import { openTestDatabase } from '@/lib/db/testing';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';

import {
  type EntryDraft,
  seedCategories,
  useCategories,
  useDeleteRate,
  useEntries,
  useItems,
  useMergeCategory,
  useRates,
  useReorderCategories,
  useSaveCategory,
  useSaveEntry,
  useSaveRate,
} from './queries';
import { moneyBudgets, moneyCategories, moneyEntries } from './schema';
import { totalsOf } from '../domain/entries';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

beforeEach(async () => {
  await openTestDatabase();
  seedCategories(getDb());
  getDb()
    .insert(coreBusinesses)
    .values({ id: 'b1', name: 'Shop', pib: '100000001', createdAt: '2026-12-01' })
    .run();
});

const byKey = (key: string, space = 'private') =>
  getDb()
    .select()
    .from(moneyCategories)
    .all()
    .find((c) => c.key === key && c.space === space)!;
const draft = (over: Partial<EntryDraft> = {}): EntryDraft => ({
  space: 'private',
  businessId: null,
  kind: 'expense',
  amountMinor: 1000,
  currency: 'RSD',
  rate: 1,
  date: '2026-12-01',
  note: '',
  categoryId: byKey('food').id,
  items: [],
  ...over,
});
const entries = () => readQuery(() => useEntries());

describe('switching an entry to or from Payout (A4)', () => {
  it('leaves only the two halves of the payout', async () => {
    await runMutation(
      useSaveEntry,
      draft({ items: [{ name: 'A', amountMinor: 1000, categoryId: byKey('food').id }] }),
    );
    const [expense] = await entries();
    await runMutation(
      useSaveEntry,
      draft({ id: expense!.id, kind: 'payout', space: 'business', businessId: 'b1' }),
    );

    const after = await entries();
    expect(after.map((e) => [e.kind, e.space]).sort()).toEqual([
      ['payout', 'business'],
      ['payout', 'private'],
    ]);
    expect(totalsOf(after)).toEqual({ income: 0, expense: 0, payout: 0, balance: 0 });
    expect(await readQuery(() => useItems())).toEqual([]);
    expect(after[0]!.createdAt).toBe(expense!.createdAt);
  });

  it('leaves only the expense when a payout becomes one', async () => {
    await runMutation(useSaveEntry, draft({ kind: 'payout', businessId: 'b1' }));
    const half = (await entries()).find((e) => e.space === 'business')!;
    await runMutation(useSaveEntry, draft({ id: half.id }));

    const after = await entries();
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ kind: 'expense', space: 'private', pairId: null });
  });
});

describe('refunds (F11)', () => {
  it('takes a negative expense and refuses negative income', async () => {
    await runMutation(useSaveEntry, draft({ amountMinor: -1500 }));
    expect(totalsOf(await entries()).expense).toBe(-1500);
    await expect(
      runMutation(useSaveEntry, draft({ kind: 'income', amountMinor: -1 })),
    ).rejects.toThrow('An entry needs an amount.');
  });
});

describe('rates kept from an entry (D9, F5)', () => {
  it('keeps a typed rate for the day over an older one, and not one the app filled in', async () => {
    await runMutation(useSaveEntry, draft({ currency: 'EUR', rate: 119.5, rateTyped: false }));
    expect(await readQuery(useRates)).toEqual([]);

    await runMutation(useSaveEntry, draft({ currency: 'EUR', rate: 117 }));
    await runMutation(useSaveEntry, draft({ currency: 'EUR', rate: 118 }));
    expect(await readQuery(useRates)).toEqual([
      { currency: 'EUR', date: '2026-12-01', rate: 118, source: 'manual' },
    ]);
  });

  it('moves an edited rate to its new day instead of copying it, and deletes one', async () => {
    const old = { currency: 'EUR', date: '2026-12-01' };
    await runMutation(useSaveRate, { ...old, rate: 117 });
    await runMutation(useSaveRate, {
      currency: 'EUR',
      date: '2026-12-02',
      rate: 117,
      replaces: old,
    });
    expect((await readQuery(useRates)).map((r) => r.date)).toEqual(['2026-12-02']);
    await runMutation(useDeleteRate, { currency: 'EUR', date: '2026-12-02' });
    expect(await readQuery(useRates)).toEqual([]);
  });
});

describe('month and single-entry reads (C12)', () => {
  it('reads only the entries and items of the scope', async () => {
    const item = { name: 'A', amountMinor: 1000, categoryId: byKey('food').id };
    await runMutation(useSaveEntry, draft({ date: '2026-11-30', items: [item] }));
    await runMutation(useSaveEntry, draft({ items: [item] }));

    const month = { from: '2026-12-01', to: '2026-12-31' };
    const found = await readQuery(() => useEntries(month));
    expect(found.map((e) => e.date)).toEqual(['2026-12-01']);
    expect((await readQuery(() => useItems(month))).map((i) => i.entryId)).toEqual([found[0]!.id]);
    expect(await readQuery(() => useItems({ id: found[0]!.id }))).toHaveLength(1);
  });
});

describe('categories (F4, F26)', () => {
  it('gives categories from before keys the key of the default they started as', async () => {
    getDb().update(moneyCategories).set({ key: null }).run();
    const food = (await readQuery(useCategories)).find((c) => c.name === 'Food')!;
    getDb().update(moneyCategories).set({ key: null }).run();
    await runMutation(useSaveCategory, { ...food, name: 'Hrana' });
    await runMutation(useSaveCategory, {
      space: 'private',
      kind: 'expense',
      name: 'Pets',
      emoji: '🐶',
    });

    const after = await readQuery(useCategories);
    expect(after.find((c) => c.name === 'Hrana')?.key).toBe('food');
    expect(after.find((c) => c.name === 'Pets')?.key).toBeNull();
  });

  it('reorders the given categories among themselves', async () => {
    const before = (await readQuery(useCategories)).map((c) => c.id);
    const [first, second, third, ...rest] = before;
    await runMutation(useReorderCategories, [third!, first!]);
    expect((await readQuery(useCategories)).map((c) => c.id)).toEqual([
      third,
      second,
      first,
      ...rest,
    ]);
  });

  it('merges a category into another: entries, budget and automatic filing follow', async () => {
    await runMutation(useSaveCategory, {
      space: 'private',
      kind: 'expense',
      name: 'Groceries',
      emoji: '🥕',
    });
    const food = byKey('food');
    const into = (await readQuery(useCategories)).find((c) => c.name === 'Groceries')!;
    await runMutation(useSaveEntry, draft());
    getDb()
      .insert(moneyBudgets)
      .values({ categoryId: food.id, fromMonth: '2026-12', limitMinor: 5000 })
      .run();

    await runMutation(useMergeCategory, { from: food.id, into: into.id });

    expect(getDb().select().from(moneyEntries).get()?.categoryId).toBe(into.id);
    expect(getDb().select().from(moneyBudgets).get()?.categoryId).toBe(into.id);
    const after = await readQuery(useCategories);
    expect(after.some((c) => c.id === food.id)).toBe(false);
    expect(after.find((c) => c.id === into.id)?.key).toBe('food');
    await expect(
      runMutation(useMergeCategory, { from: byKey('fuel', 'business').id, into: into.id }),
    ).rejects.toThrow('cannot be merged');
  });
});
