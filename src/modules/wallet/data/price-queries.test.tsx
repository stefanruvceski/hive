// The product and shop names the user merges and renames, against a real database.
import { openTestDatabase } from '@/lib/db/testing';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';

import { useMergeShops, useRenameShop, useShopGroups, useUnmergeShop } from './price-queries';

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
