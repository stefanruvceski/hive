import { migrate } from 'drizzle-orm/expo-sqlite/migrator';

import { homeGroups } from '@/lib/db/schema';

import { closeDb, getDb } from './client';
import migrations from './migrations/migrations';
import {
  deleteSnapshots,
  listSnapshots,
  pruneSnapshots,
  takeDailySnapshot,
  takeSnapshot,
} from './snapshots';
import { openTestDatabase } from './testing';
import { testDatabases } from './testing/node-expo-sqlite';
import { restoreSnapshot, upgradeDb } from './upgrade';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-file-system', () => jest.requireActual('@/lib/db/testing/fake-expo-file-system'));

const day = (n: number, hour = 9) => new Date(2026, 11, n, hour);
const add = (id: string) => getDb().insert(homeGroups).values({ id, name: id, position: 0 }).run();
const groups = () =>
  getDb()
    .select()
    .from(homeGroups)
    .all()
    .map((g) => g.id)
    .sort();

beforeEach(async () => {
  closeDb();
  testDatabases.clear();
  await openTestDatabase();
});

describe('the daily copy', () => {
  it('is made once a day and keeps the last three', async () => {
    for (const n of [18, 19, 20, 21]) {
      await takeDailySnapshot(day(n));
      await takeDailySnapshot(day(n, 18));
    }
    expect(listSnapshots().map((s) => s.madeAt)).toEqual([21, 20, 19].map((n) => day(n).getTime()));
  });

  it('is not offered while it is unfinished', () => {
    const path = `/data/SQLite/snapshots/daily-${day(1).getTime()}.db.partial`;
    testDatabases.set(path, getDb().$client as never);
    expect(listSnapshots()).toEqual([]);
    pruneSnapshots();
    expect(testDatabases.has(path)).toBe(false);
  });
});

describe('restoreSnapshot', () => {
  it('puts the copy back, and can be undone the same way', async () => {
    add('before');
    const copy = takeSnapshot('daily', day(20));
    getDb().delete(homeGroups).run();
    add('after');

    await restoreSnapshot(copy);
    expect(groups()).toEqual(['before']);

    const undo = listSnapshots().find((s) => s.kind === 'before-restore');
    await restoreSnapshot(undo?.name ?? '');
    expect(groups()).toEqual(['after']);
  });

  it('changes nothing for a copy that is gone', async () => {
    add('kept');
    await expect(restoreSnapshot('daily-1.db')).rejects.toThrow('no longer');
    expect(groups()).toEqual(['kept']);
  });
});

describe('upgradeDb', () => {
  /** The migrations an install had before the newest one. */
  const older = () => ({
    journal: { ...migrations.journal, entries: migrations.journal.entries.slice(0, -1) },
    migrations: migrations.migrations,
  });

  it('copies the database before an update changes its tables', async () => {
    closeDb();
    testDatabases.clear();
    await migrate(getDb(), older());
    add('mine');
    await upgradeDb();

    const [copy] = listSnapshots();
    expect(copy?.kind).toBe('before-update');
    getDb().delete(homeGroups).run();
    // The copy has the old tables: loading it brings them up to date.
    await restoreSnapshot(copy?.name ?? '');
    expect(groups()).toEqual(['mine']);
    expect(() => getDb().all('SELECT occurrence_date FROM money_entries')).not.toThrow();
  });

  it('makes no copy on a first start or when nothing changed', async () => {
    closeDb();
    testDatabases.clear();
    await upgradeDb();
    await upgradeDb();
    expect(listSnapshots()).toEqual([]);
  });
});

it('deletes every copy', async () => {
  await takeDailySnapshot(day(20));
  takeSnapshot('before-restore', day(20));
  deleteSnapshots();
  expect(listSnapshots()).toEqual([]);
});
