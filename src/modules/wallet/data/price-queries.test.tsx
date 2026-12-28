// The product and shop names the user merges and renames, against a real database.
import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';

import {
  useMergeShops,
  usePriceBook,
  usePutNamesBack,
  useRenameProduct,
  useRenameShop,
  useSaveClearNames,
  useShopGroups,
  useUnmergeShop,
} from './price-queries';
import { walletReceiptItems, walletReceipts } from './schema';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

beforeEach(() => openTestDatabase());

describe('shop aliases', () => {
  it('each change starts from what the last one wrote: two merges and a rename add up', async () => {
    await runMutation(useMergeShops, { a: 'maxi', b: 'maxi doo' });
    await runMutation(useMergeShops, { a: 'maxi', b: 'maxi 2' });
    await runMutation(useRenameShop, { key: 'maxi 2', name: 'Maxi' });

    expect(await readQuery(useShopGroups)).toEqual([
      { keys: ['maxi', 'maxi doo', 'maxi 2'], name: 'Maxi' },
    ]);
  });

  it('an unmerge splits the group back into separate shops', async () => {
    await runMutation(useMergeShops, { a: 'maxi', b: 'maxi doo' });
    await runMutation(useUnmergeShop, 'maxi doo');

    expect(await readQuery(useShopGroups)).toEqual([]);
  });
});

describe('clear names', () => {
  const buy = (id: string, day: string, names: readonly string[]) => {
    const db = getDb();
    db.insert(walletReceipts)
      .values({
        id,
        url: `https://suf.purs.gov.rs/v/?vl=${id}`,
        sourceKey: id,
        status: 'ok',
        shop: 'Maxi',
        time: `${day}T10:00:00`,
        addedAt: 1,
      })
      .run();
    db.insert(walletReceiptItems)
      .values(
        names.map((name, position) => ({
          id: `${id}-${position}`,
          receiptId: id,
          position,
          name,
          quantity: 1,
          unitPrice: 18900,
          total: 18900,
        })),
      )
      .run();
  };
  const SHORT = 'JOG.MOJA KR.2.8%1KG';
  const LONG = 'JOGURT MOJA KRAVICA 2.8% 1KG';
  const names = [
    { keys: [SHORT, LONG], name: 'Jogurt Moja kravica 2,8% 1 kg' },
    { keys: ['HLEB'], name: 'Hleb' },
  ];
  const shown = async () =>
    (await readQuery(usePriceBook)).products.map(({ name, count }) => [name, count]);

  beforeEach(() => {
    buy('r1', '2026-10-01', [SHORT, 'HLEB']);
    buy('r2', '2026-10-02', [LONG, 'SIR']);
  });

  it('are saved together, and the next receipt with an old spelling is the same product', async () => {
    await runMutation(useSaveClearNames, names);
    buy('r3', '2026-10-03', [LONG]);
    expect(await shown()).toEqual([
      ['Jogurt Moja kravica 2,8% 1 kg', 3],
      ['SIR', 1],
      ['Hleb', 1],
    ]);
  });

  it('are put back as they were; a rename made in between stays', async () => {
    await runMutation(useRenameProduct, { key: LONG, name: 'Moj jogurt' });
    const before = await runMutation(useSaveClearNames, [
      { keys: [LONG, SHORT], name: 'Moj jogurt' },
      { keys: ['HLEB'], name: 'Hleb' },
    ]);
    await runMutation(useRenameProduct, { key: 'SIR', name: 'Sir' });
    await runMutation(usePutNamesBack, { keys: [LONG, SHORT, 'HLEB'], before });

    expect((await shown()).map(([name]) => name).sort()).toEqual([
      'HLEB',
      SHORT,
      'Moj jogurt',
      'Sir',
    ]);
  });
});
