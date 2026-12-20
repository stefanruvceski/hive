import { eq, sql } from 'drizzle-orm';

import { homeGroups } from '../schema';
import { openTestDatabase } from './index';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

describe('openTestDatabase', () => {
  it('applies every migration and switches foreign keys on', async () => {
    const db = await openTestDatabase();

    const fk = db.get<{ foreign_keys: number }>(sql`PRAGMA foreign_keys`);
    expect(fk.foreign_keys).toBe(1);
    const tables = db
      .all<{ name: string }>(sql`SELECT name FROM sqlite_master WHERE type = 'table'`)
      .map((row) => row.name);
    expect(tables).toEqual(
      expect.arrayContaining(['home_groups', 'split_expenses', 'core_events']),
    );
  });

  it('writes and reads rows through Drizzle, and starts empty every time', async () => {
    const db = await openTestDatabase();
    db.insert(homeGroups).values({ id: 'g1', name: 'One', position: 0 }).run();

    expect(db.select().from(homeGroups).where(eq(homeGroups.id, 'g1')).get()).toMatchObject({
      name: 'One',
    });
    const fresh = await openTestDatabase();
    expect(fresh.select().from(homeGroups).all()).toEqual([]);
  });
});
