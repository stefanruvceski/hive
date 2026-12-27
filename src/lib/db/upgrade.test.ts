import { migrate } from 'drizzle-orm/expo-sqlite/migrator';

import { closeDb, getDb } from './client';
import migrations from './migrations/migrations';
import { openTestDatabase } from './testing';
import { testDatabases } from './testing/node-expo-sqlite';
import { readyWithoutScreens, upgradeDb } from './upgrade';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-file-system', () => jest.requireActual('@/lib/db/testing/fake-expo-file-system'));

const tables = () =>
  getDb()
    .all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")
    .map(({ name }) => name);

beforeEach(() => openTestDatabase());

it('lets work without a screen use an up-to-date database, with foreign keys on', () => {
  getDb().$client.execSync('PRAGMA foreign_keys = OFF;');
  expect(readyWithoutScreens()).toBe(true);
  expect(getDb().all('PRAGMA foreign_keys')).toEqual([{ foreign_keys: 1 }]);
});

it('keeps work without a screen away from a database an update still has to change', async () => {
  closeDb();
  testDatabases.clear();
  await migrate(getDb(), {
    journal: { ...migrations.journal, entries: migrations.journal.entries.slice(0, -1) },
    migrations: migrations.migrations,
  });
  expect(readyWithoutScreens()).toBe(false);
  await upgradeDb();
  expect(readyWithoutScreens()).toBe(true);
});

it('creates nothing in a database Hive was never opened with', () => {
  closeDb();
  testDatabases.clear();
  expect(readyWithoutScreens()).toBe(false);
  expect(tables()).toEqual([]);
});
