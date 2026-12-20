import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';
import { pending } from '@/lib/events';

import { fetchFiscal } from './fiscal-client';
import {
  useAddReceipt,
  useDeleteReceipt,
  useDeleteReceiptItem,
  useEditReceiptItem,
  useEditReceiptNote,
  useReceipts,
  useRestoreReceipt,
  useSetReceiptOwner,
} from './receipt-queries';
import { walletReceiptItems, walletReceipts } from './schema';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('./fiscal-client', () => ({ fetchFiscal: jest.fn() }));
jest.mock('./receipt-zip-file', () => ({ saveZipToPickedFolder: jest.fn() }));

beforeEach(async () => {
  jest.mocked(fetchFiscal).mockReset();
  await openTestDatabase();
});

const receipts = () => readQuery(useReceipts);

function seedOk() {
  getDb()
    .insert(walletReceipts)
    .values({
      id: 'r1',
      url: 'https://suf.purs.gov.rs/v/?vl=K1',
      sourceKey: 'K1',
      status: 'ok',
      shop: 'Shop',
      total: 30000,
      time: '2026-12-01T10:00:00',
      addedAt: 1,
    })
    .run();
  getDb()
    .insert(walletReceiptItems)
    .values([
      {
        id: 'i1',
        receiptId: 'r1',
        position: 0,
        name: 'Bread',
        quantity: 1,
        unitPrice: 10000,
        total: 10000,
      },
      {
        id: 'i2',
        receiptId: 'r1',
        position: 1,
        name: 'Milk',
        quantity: 2,
        unitPrice: 10000,
        total: 20000,
      },
    ])
    .run();
}

const types = () => pending('test-consumer').events.map((e) => e.type);

describe('Wallet receipts in SQLite', () => {
  it('saves a scanned link as Pending while offline, and the same link twice as one', async () => {
    jest.mocked(fetchFiscal).mockResolvedValue({ kind: 'offline' });

    const first = await runMutation(useAddReceipt, 'suf.purs.gov.rs/v/?vl=ABC');
    const again = await runMutation(useAddReceipt, 'https://suf.purs.gov.rs/v/?vl=ABC');

    expect(again).toEqual({ id: first.id, duplicate: true });
    expect(await receipts()).toEqual([
      expect.objectContaining({ id: first.id, status: 'pending' }),
    ]);
    await expect(runMutation(useAddReceipt, 'https://example.com')).rejects.toThrow(
      'This is not a Serbian fiscal receipt QR code.',
    );
  });

  it('marks a receipt the tax office does not know as Failed, with no event', async () => {
    jest.mocked(fetchFiscal).mockResolvedValue({ kind: 'http', code: 404 });

    await runMutation(useAddReceipt, 'suf.purs.gov.rs/v/?vl=NOPE');

    expect((await receipts())[0]).toMatchObject({ status: 'failed' });
    expect(types()).toEqual([]);
  });

  it('reprices and removes lines, telling other modules each time', async () => {
    seedOk();

    await runMutation(useEditReceiptItem, {
      receiptId: 'r1',
      itemId: 'i2',
      quantity: 3,
      unitPrice: 5000,
    });
    await runMutation(useDeleteReceiptItem, { receiptId: 'r1', itemId: 'i1' });
    await runMutation(useEditReceiptNote, { id: 'r1', note: ' weekly shop ' });
    await runMutation(useSetReceiptOwner, { id: 'r1', buyerTin: '100000001' });

    const [receipt] = await receipts();
    expect(receipt?.items).toEqual([
      expect.objectContaining({ id: 'i2', quantity: 3, total: 15000 }),
    ]);
    expect(receipt).toMatchObject({
      note: 'weekly shop',
      buyerTin: '100000001',
      ownerManual: true,
    });
    expect(types()).toEqual(['receipt.updated', 'receipt.updated', 'receipt.updated']);
  });

  it('deletes a receipt with its lines and puts both back on Undo', async () => {
    seedOk();

    const snapshot = await runMutation(useDeleteReceipt, 'r1');
    expect(await receipts()).toEqual([]);
    expect(getDb().select().from(walletReceiptItems).all()).toEqual([]);

    await runMutation(useRestoreReceipt, snapshot!);
    expect((await receipts())[0]?.items.map((i) => i.name)).toEqual(['Bread', 'Milk']);
    expect(types()).toEqual(['receipt.deleted', 'receipt.scanned']);
    expect(await runMutation(useDeleteReceipt, 'missing')).toBeNull();
  });

  it('cascades the lines when a receipt row is deleted directly', async () => {
    seedOk();

    getDb().delete(walletReceipts).run();

    expect(getDb().select().from(walletReceiptItems).all()).toEqual([]);
  });
});
