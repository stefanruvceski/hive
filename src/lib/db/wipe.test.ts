import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import { homeGroups, settings } from '@/lib/db/schema';
import { keptFolder } from '@/lib/kept-files';
import { storageUsed } from '@/lib/storage';

import { closeDb, getDb } from './client';
import { shareDatabaseFile } from './share-database';
import { listSnapshots, takeSnapshot } from './snapshots';
import { openTestDatabase } from './testing';
import { testDatabases } from './testing/node-expo-sqlite';
import { upgradeDb } from './upgrade';
import { deleteAllData } from './wipe';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-file-system', () => jest.requireActual('@/lib/db/testing/fake-expo-file-system'));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn(async () => undefined) }));

beforeEach(async () => {
  closeDb();
  testDatabases.clear();
  await openTestDatabase();
});

describe('deleteAllData', () => {
  it('leaves the database as on the first start, with no copies', async () => {
    const fresh = getDb().select().from(homeGroups).all();
    getDb().insert(settings).values({ key: 'appearance', value: '"dark"' }).run();
    getDb().insert(homeGroups).values({ id: 'mine', name: 'Mine', position: 9 }).run();
    takeSnapshot('daily');
    await shareDatabaseFile(4);
    new File(keptFolder('prints'), 'j1.view.jpg').create();

    await deleteAllData();

    expect(getDb().select().from(settings).all()).toEqual([]);
    expect(getDb().select().from(homeGroups).all()).toEqual(fresh);
    expect(listSnapshots()).toEqual([]);
    expect(new File(Paths.cache, 'hive-database-4.db').exists).toBe(false);
    expect(keptFolder('prints').list()).toEqual([]);
    // The next start finds a complete database.
    await expect(upgradeDb()).resolves.toBeUndefined();
  });
});

describe('storageUsed', () => {
  it('counts the database and the copies apart', () => {
    expect(storageUsed()).toMatchObject({ copies: 0, copyCount: 0 });
    takeSnapshot('daily');
    expect(storageUsed()).toMatchObject({ copyCount: 1 });
    expect(storageUsed().database).toBeGreaterThan(0);
    expect(storageUsed().copies).toBeGreaterThan(0);
  });
});

describe('shareDatabaseFile', () => {
  it('shares one file with everything in it', async () => {
    await shareDatabaseFile(5);
    expect(shareAsync).toHaveBeenCalledWith(
      'file:///data/cache/hive-database-5.db',
      expect.anything(),
    );
    expect(new File(Paths.cache, 'hive-database-5.db').exists).toBe(true);
  });
});
