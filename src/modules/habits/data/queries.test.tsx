import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';

import {
  useArchivedHabits,
  useArchiveHabit,
  useCompletions,
  useCreateHabit,
  useDeleteHabit,
  useHabits,
  useRestoreHabit,
  useSetAmount,
  useSetCompletion,
  useUpdateHabit,
} from './queries';
import { habitsCompletions, habitsHabits } from './schema';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

beforeEach(() => openTestDatabase());

const habits = () => readQuery(useHabits);

async function create(name: string, timeOfDay: 'morning' | 'evening' = 'morning') {
  await runMutation(useCreateHabit, { name, emoji: '💧', timeOfDay });
  return (await habits()).find((h) => h.name === name)!;
}

describe('Habits data in SQLite', () => {
  it('adds habits at the end of the list with their schedule and goal', async () => {
    await create('Water');
    await runMutation(useCreateHabit, {
      name: ' Read ',
      emoji: '📚',
      timeOfDay: 'evening',
      schedule: { type: 'weekdays', days: [1, 3, 5], times: 0 },
      goal: { unit: 'pages', target: 20, aggregation: 'sum' },
    });

    const list = await habits();
    expect(list.map((h) => h.name)).toEqual(['Water', 'Read']);
    expect(list[1]).toMatchObject({
      scheduleType: 'weekdays',
      scheduleDays: '1,3,5',
      unit: 'pages',
      target: 20,
      quit: false,
    });
    expect(list[1]!.position).toBeGreaterThan(list[0]!.position);
    await expect(
      runMutation(useCreateHabit, { name: '  ', emoji: 'x', timeOfDay: 'morning' }),
    ).rejects.toThrow('A habit needs a name.');
  });

  it('marks days done, logs amounts and clears them', async () => {
    const water = await create('Water');

    await runMutation(useSetCompletion, { habitId: water.id, date: '2026-12-01', done: true });
    await runMutation(useSetCompletion, { habitId: water.id, date: '2026-12-01', done: true });
    await runMutation(useSetAmount, { habitId: water.id, date: '2026-12-02', amount: 3 });
    await runMutation(useSetAmount, { habitId: water.id, date: '2026-12-02', amount: 5 });
    expect(await readQuery(useCompletions)).toEqual([
      { habitId: water.id, date: '2026-12-01', amount: null, done: true, skipped: false },
      { habitId: water.id, date: '2026-12-02', amount: 5, done: true, skipped: false },
    ]);

    await runMutation(useSetCompletion, { habitId: water.id, date: '2026-12-01', done: false });
    await runMutation(useSetAmount, { habitId: water.id, date: '2026-12-02', amount: null });
    expect(await readQuery(useCompletions)).toEqual([]);
  });

  it('moves an edited habit to the end of its new part of the day', async () => {
    const water = await create('Water');
    await create('Walk', 'evening');

    await runMutation(useUpdateHabit, {
      id: water.id,
      name: 'Tea',
      emoji: '🍵',
      timeOfDay: 'evening',
    });

    const tea = (await habits()).find((h) => h.id === water.id)!;
    expect(tea).toMatchObject({ name: 'Tea', timeOfDay: 'evening' });
    expect(tea.position).toBeGreaterThan(water.position);
    await expect(
      runMutation(useUpdateHabit, { id: 'missing', name: 'X', emoji: 'x', timeOfDay: 'morning' }),
    ).rejects.toThrow('Habit not found.');
  });

  it('archives, restores and deletes a habit with its completions', async () => {
    const water = await create('Water');
    await runMutation(useSetCompletion, { habitId: water.id, date: '2026-12-01', done: true });

    await runMutation(useArchiveHabit, water.id);
    expect(await habits()).toEqual([]);
    expect((await readQuery(useArchivedHabits)).map((h) => h.id)).toEqual([water.id]);
    await runMutation(useRestoreHabit, water.id);
    expect((await habits()).map((h) => h.id)).toEqual([water.id]);

    await runMutation(useDeleteHabit, water.id);
    expect(getDb().select().from(habitsHabits).all()).toEqual([]);
    expect(getDb().select().from(habitsCompletions).all()).toEqual([]);
  });

  it('cascades completions when a habit row is deleted directly', async () => {
    const water = await create('Water');
    await runMutation(useSetCompletion, { habitId: water.id, date: '2026-12-01', done: true });

    getDb().delete(habitsHabits).run();

    expect(getDb().select().from(habitsCompletions).all()).toEqual([]);
  });
});
