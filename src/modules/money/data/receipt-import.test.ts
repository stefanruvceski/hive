// Receipt events applied to Money's entries against a real database.
import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import type { HiveEvent, ReceiptPayloadV1 } from '@/lib/events';

import { applyReceiptEvent } from './receipt-import';
import { moneyEntries } from './schema';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

beforeEach(() => openTestDatabase());

const scanned = (receiptId: string): HiveEvent => {
  const payload: ReceiptPayloadV1 = {
    version: 1,
    receiptId,
    sourceRef: `vl-${receiptId}`,
    shop: 'Shop',
    pib: null,
    total: 500,
    currency: 'RSD',
    issuedAt: '2026-12-01T10:00:00.000Z',
    items: [{ name: 'Bread', quantity: 1, unitPrice: 500, total: 500, vatLabel: 'Ђ', line: 0 }],
  };
  return { type: 'receipt.scanned', payload };
};

const deleted = (receiptId: string): HiveEvent => ({
  type: 'receipt.deleted',
  payload: { version: 1, receiptId, sourceRef: `vl-${receiptId}` },
});

const apply = (event: HiveEvent) => getDb().transaction((tx) => applyReceiptEvent(event, tx));

const refs = () =>
  getDb()
    .select({ ref: moneyEntries.sourceRef })
    .from(moneyEntries)
    .all()
    .map((row) => row.ref);

describe('applyReceiptEvent', () => {
  it('writes a scanned receipt once, however often the event runs', () => {
    apply(scanned('r1'));
    apply(scanned('r1'));

    expect(refs()).toHaveLength(1);
  });

  it('deletes only its own receipt, even when the id holds LIKE wildcards', () => {
    apply(scanned('aXb'));
    apply(scanned('a%'));
    apply(scanned('a_b'));

    apply(deleted('a_b'));
    apply(deleted('a%'));

    expect(refs()).toEqual([expect.stringContaining('aXb')]);
  });
});
