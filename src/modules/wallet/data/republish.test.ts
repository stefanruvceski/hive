import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { pending } from '@/lib/events';

import { republishReceipts } from './republish';
import { walletReceiptItems, walletReceipts } from './schema';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

beforeEach(() => openTestDatabase());

const seed = (id: string, over: Partial<typeof walletReceipts.$inferInsert> = {}) =>
  getDb()
    .insert(walletReceipts)
    .values({ id, url: id, sourceKey: id, status: 'ok', total: 5000, addedAt: 1, ...over })
    .run();

describe('republishReceipts', () => {
  it('publishes every receipt that counts, with its lines, the oldest first', () => {
    seed('b', { addedAt: 2 });
    seed('a', { addedAt: 1 });
    seed('waiting', { status: 'pending', total: null });
    seed('proforma', { kind: 'proforma' });
    seed('advance', { kind: 'advance', addedAt: 3 });
    const line = { receiptId: 'a', quantity: 1, unitPrice: 2500, total: 2500 };
    getDb()
      .insert(walletReceiptItems)
      .values([
        { ...line, id: 'i2', position: 1, name: 'Milk' },
        { ...line, id: 'i1', position: 0, name: 'Bread' },
      ])
      .run();

    expect(getDb().transaction((tx) => republishReceipts(tx))).toBe(3);

    const { events } = pending('test-consumer');
    expect(events.map((e) => e.type)).toEqual(Array(3).fill('receipt.scanned'));
    expect(events.map((e) => (e.payload as { receiptId: string }).receiptId)).toEqual([
      'a',
      'b',
      'advance',
    ]);
    expect(events[0]?.payload).toMatchObject({ items: [{ name: 'Bread' }, { name: 'Milk' }] });
  });
});
