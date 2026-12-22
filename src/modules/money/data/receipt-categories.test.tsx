// How receipts are filed in Money, against a real database.
import { eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { runMutation } from '@/lib/db/testing/hooks';
import type { HiveEvent, ReceiptPayloadV1 } from '@/lib/events';

import { seedCategories, useSetReceiptCategory } from './queries';
import { applyReceiptEvent, receiptEventHandler } from './receipt-import';
import { moneyCategories, moneyEntries } from './schema';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

beforeEach(async () => {
  await openTestDatabase();
  seedCategories(getDb());
});

const item = (name: string, total: number, line: number) => ({
  name,
  quantity: 1,
  unitPrice: total,
  total,
  vatLabel: null,
  line,
});
const receipt = (receiptId: string, over: Partial<ReceiptPayloadV1> = {}): HiveEvent => ({
  type: 'receipt.scanned',
  payload: {
    version: 1,
    receiptId,
    sourceRef: `vl-${receiptId}`,
    shop: 'LIDL 0012',
    shopPib: '106884584',
    pib: null,
    total: 30000,
    currency: 'RSD',
    issuedAt: '2026-12-01T10:00:00',
    items: [item('MLEKO', 20000, 0), item('HLEB', 10000, 1)],
    ...over,
  },
});
const apply = (event: HiveEvent) => getDb().transaction((tx) => applyReceiptEvent(event, tx));
const saved = () => getDb().select().from(moneyEntries).orderBy(moneyEntries.sourceRef).all();
const category = (key: string) =>
  getDb()
    .select()
    .from(moneyCategories)
    .where(eq(moneyCategories.key, key))
    .all()
    .find((c) => c.space === 'private')!;

describe('receipts in Money', () => {
  it('names each line and files it in the renamed default category (F2, F4)', () => {
    getDb()
      .update(moneyCategories)
      .set({ name: 'Hrana' })
      .where(eq(moneyCategories.id, category('food').id))
      .run();
    apply(receipt('r1'));

    expect(saved().map((e) => e.itemName)).toEqual(['MLEKO', 'HLEB']);
    expect(saved().every((e) => e.categoryId === category('food').id)).toBe(true);
  });

  it('makes one entry of the total when there are no items (D8)', () => {
    apply(receipt('r1', { items: [] }));
    expect(saved()).toHaveLength(1);
    expect(saved()[0]).toMatchObject({ amountMinor: 30000, itemName: null, note: 'LIDL 0012' });

    // The items arrive later: they take its place.
    apply({ ...receipt('r1'), type: 'receipt.updated' } as HiveEvent);
    expect(saved().map((e) => e.amountMinor)).toEqual([20000, 10000]);
  });

  it('files what the items do not add up to under Other (D8)', () => {
    apply(receipt('r1', { total: 35000 }));
    expect(saved().reduce((sum, e) => sum + e.amountMinor, 0)).toBe(35000);
    expect(saved().find((e) => e.amountMinor === 5000)?.categoryId).toBe(category('other').id);
  });

  it('keeps a category picked by hand when the receipt is sent again (F3)', async () => {
    apply(receipt('r1'));
    await runMutation(useSetReceiptCategory, {
      ids: [saved()[0]!.id],
      categoryId: category('home').id,
    });
    apply(receipt('r1'));

    expect(saved().map((e) => e.categoryId)).toEqual([category('home').id, category('food').id]);
  });

  it('remembers a category for the shop: past lines not picked by hand, and new receipts (F3)', async () => {
    apply(receipt('r1'));
    apply(receipt('r2'));
    const [first, second] = saved();
    await runMutation(useSetReceiptCategory, {
      ids: [first!.id],
      categoryId: category('fun').id,
    });
    await runMutation(useSetReceiptCategory, {
      ids: [second!.id],
      categoryId: category('home').id,
      shop: 'LIDL 0012',
    });
    // Another branch of the same shop, known by its PIB.
    apply(receipt('r3', { shop: 'LIDL 0099' }));

    const home = category('home').id;
    expect(saved().map((e) => e.categoryId)).toEqual([
      category('fun').id,
      ...Array.from({ length: 5 }, () => home),
    ]);
  });

  it('reads the categories again after an event that failed', () => {
    const handle = receiptEventHandler();
    const run = (event: HiveEvent) => getDb().transaction((tx) => handle(event, tx));
    expect(() =>
      getDb().transaction((tx) => {
        handle(receipt('r1', { pib: '100000001' }), tx);
        handle(receipt('r2', { total: Number.NaN, items: [] }), tx);
      }),
    ).toThrow();
    run(receipt('r1', { pib: '100000001' }));
    expect(saved()).toHaveLength(2);
  });
});
