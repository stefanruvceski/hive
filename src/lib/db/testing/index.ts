// Jest only, never bundled: a fresh in-memory hive.db with every migration applied and foreign keys
// on, behind the real getDb(). In a test file:
//
//   jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
//   beforeEach(() => openTestDatabase());
//
// Then call the real query functions and hooks; they read and write SQLite as on the phone.
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';

import { closeDb, enableForeignKeys, getDb } from '../client';
import migrations from '../migrations/migrations';

export async function openTestDatabase() {
  closeDb();
  const db = getDb();
  await migrate(db, migrations);
  enableForeignKeys();
  return db;
}
