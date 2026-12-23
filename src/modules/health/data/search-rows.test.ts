import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { searchRows } from '@/utils/app-search';

import { healthActivities } from './schema';
import { healthSearchRows } from './search-rows';
import { putSession } from './session-store';
import { activity, exercise, session } from '../domain/test-data';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

it('finds exercises, logged workouts and what the watch recorded', async () => {
  await openTestDatabase();
  const db = getDb();
  const legs = session('2026-12-15', [
    exercise('kb-swing', [[16, 10]], { name: 'Two-hand swing' }),
  ]);
  db.transaction((tx) => putSession(tx, { ...legs, title: 'Legs' }));
  db.insert(healthActivities)
    .values(activity('2026-12-16', 'Swim', { name: 'Morning swim' }))
    .run();
  const rows = healthSearchRows();
  const found = (query: string) => searchRows(rows, query).rows.map((row) => row.title);
  expect(found('two-hand swing')).toEqual(['Two-hand swing', 'Legs']);
  expect(found('morning swim')).toEqual(['Morning swim']);
  expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
});
