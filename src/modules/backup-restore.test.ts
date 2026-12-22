// The all-apps backup against a real database: every module table, restored all or nothing.
import { getTableColumns, sql } from 'drizzle-orm';

import { batchSize, readAppBackup, replaceFromBackup } from '@/lib/backup/db';
import { getDb } from '@/lib/db/client';
import { coreEvents } from '@/lib/db/schema';
import { openTestDatabase } from '@/lib/db/testing';
import { consume, type HiveEvent, pending, publish } from '@/lib/events';

import { backupTables } from './backup-tables';
import { splitExpenses, splitGroups, splitPayers, splitPeople } from './split/data/schema';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

const createdAt = '2026-12-01T10:00:00.000Z';

function seed(db: Awaited<ReturnType<typeof openTestDatabase>>, name: string) {
  db.insert(splitPeople).values({ id: 'me', name, isMe: true, createdAt }).run();
  db.insert(splitGroups)
    .values({ id: 'g1', name: 'Trip', kind: 'trip', currency: 'RSD', createdAt })
    .run();
  db.insert(splitExpenses)
    .values({
      id: 'e1',
      groupId: 'g1',
      title: 'Dinner',
      amountMinor: 1000,
      currency: 'RSD',
      rate: 1,
      date: '2026-12-01',
      category: 'food',
      method: 'equal',
      note: '',
      createdAt,
    })
    .run();
  db.insert(splitPayers).values({ expenseId: 'e1', personId: 'me', amountMinor: 1000 }).run();
}

describe('backup of the database', () => {
  it('reads every table and restores it exactly, replacing what was there', async () => {
    const db = await openTestDatabase();
    seed(db, 'Original');
    const backup = readAppBackup(backupTables, new Date('2026-12-02T00:00:00Z'));
    expect(backup.tables.split_expenses).toHaveLength(1);

    db.delete(splitGroups).run();
    db.insert(splitPeople).values({ id: 'other', name: 'Added later', createdAt }).run();
    replaceFromBackup(backupTables, backup);

    expect(readAppBackup(backupTables, new Date('2026-12-02T00:00:00Z')).tables).toEqual(
      backup.tables,
    );
  });

  it('changes nothing when one row cannot be written, and keeps foreign keys on', async () => {
    const db = await openTestDatabase();
    seed(db, 'Kept');
    const before = readAppBackup(backupTables).tables;
    const broken = readAppBackup(backupTables);
    // A person without a name breaks NOT NULL halfway through the copy.
    broken.tables.split_people = [{ id: 'x', name: null, isMe: false, createdAt }];

    expect(() => replaceFromBackup(backupTables, broken)).toThrow();

    expect(readAppBackup(backupTables).tables).toEqual(before);
    expect(db.get<{ foreign_keys: number }>(sql`PRAGMA foreign_keys`).foreign_keys).toBe(1);
  });

  it('restores a child row whose parent is missing, as it was saved', async () => {
    await openTestDatabase();
    const backup = readAppBackup(backupTables);
    backup.tables.split_payers = [{ expenseId: 'gone', personId: 'me', amountMinor: 5 }];

    replaceFromBackup(backupTables, backup);

    expect(readAppBackup(backupTables).tables.split_payers).toHaveLength(1);
  });
});

describe('foreign keys', () => {
  it('deleting a group deletes its expenses and their payers', async () => {
    const db = await openTestDatabase();
    seed(db, 'Me');

    db.delete(splitGroups).run();

    expect(db.select().from(splitExpenses).all()).toEqual([]);
    expect(db.select().from(splitPayers).all()).toEqual([]);
  });

  it('refuses an expense in a group that does not exist', async () => {
    const db = await openTestDatabase();
    seed(db, 'Me');

    expect(() =>
      db.insert(splitPayers).values({ expenseId: 'missing', personId: 'me', amountMinor: 1 }).run(),
    ).toThrow(/FOREIGN KEY/);
  });
});

describe('restore and the event outbox', () => {
  it('drops events still waiting for a consumer, so they cannot rebuild replaced rows', async () => {
    const db = await openTestDatabase();
    const backup = readAppBackup(backupTables);
    db.insert(coreEvents)
      .values({ type: 'wallet.receipt.saved', version: 1, payload: '{}', createdAt: 1 })
      .run();

    replaceFromBackup(backupTables, backup);

    expect(db.select().from(coreEvents).all()).toEqual([]);
  });

  it('writes a backup larger than one batch of any table', async () => {
    const db = await openTestDatabase();
    const backup = readAppBackup(backupTables);
    const people = Array.from({ length: batchSize(splitPeople) * 2 + 3 }, (_, i) => ({
      id: `p${i}`,
      name: `Person ${i}`,
      isMe: false,
      createdAt,
    }));
    backup.tables.split_people = people;

    replaceFromBackup(backupTables, backup);

    expect(db.select().from(splitPeople).all()).toHaveLength(people.length);
  });
});

describe('batchSize', () => {
  it('keeps every INSERT under 900 bound variables, and at least one row', () => {
    for (const table of backupTables) {
      const columns = Object.keys(getTableColumns(table)).length;
      expect(batchSize(table) * columns).toBeLessThanOrEqual(900);
      expect(batchSize(table)).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('what is on its way to Money', () => {
  const receipt = (receiptId: string): HiveEvent => ({
    type: 'receipt.scanned',
    payload: {
      version: 1,
      receiptId,
      sourceRef: `vl-${receiptId}`,
      shop: 'Shop',
      pib: null,
      total: 100,
      currency: 'RSD',
      issuedAt: '2026-12-01T10:00:00.000Z',
      items: [],
    },
  });
  const publishAll = (...ids: string[]) =>
    getDb().transaction((tx) => ids.forEach((id) => publish(tx, receipt(id))));
  const waiting = () => {
    const { registered, events } = pending('money');
    return { registered, ids: events.map((event) => event.payload.receiptId) };
  };

  beforeEach(() => openTestDatabase());

  it('comes back with the backup, and what came later does not', () => {
    publishAll('read');
    consume('money', () => undefined);
    publishAll('unread');
    const backup = readAppBackup(backupTables);
    publishAll('later');
    consume('money', () => undefined);

    replaceFromBackup(backupTables, backup);

    expect(waiting()).toEqual({ registered: true, ids: ['unread'] });
  });

  it('is offered again when Money had not been set up at the backup', () => {
    publishAll('a');
    const backup = readAppBackup(backupTables);
    consume('money', () => undefined);

    replaceFromBackup(backupTables, backup);

    expect(waiting()).toEqual({ registered: false, ids: ['a'] });
  });

  it('is announced anew for a backup from before it was saved', () => {
    const { outbox: _saved, ...older } = readAppBackup(backupTables);
    consume('money', () => undefined);

    replaceFromBackup(backupTables, older, (tx) => publish(tx, receipt('from-wallet')));

    expect(waiting()).toEqual({ registered: true, ids: ['from-wallet'] });
  });
});
