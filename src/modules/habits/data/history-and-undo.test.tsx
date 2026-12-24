// Data behaviour that needs the real tables: outcomes that outlive a goal, skipped days, undo, and
// the optimistic caches of every opened list.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';
import { toIsoDate } from '@/utils/format-date';

import { habitsKeys } from './keys';
import { useMonthCompletions } from './month-queries';
import {
  useArchiveHabit,
  useCompletions,
  useCreateHabit,
  useHabits,
  useRestoreHabit,
  useSetAmount,
  useSetCompletion,
  useSetSkipped,
  useUpdateHabit,
} from './queries';
import { habitsCompletions } from './schema';
import {
  useAddTodo,
  useDeleteTodo,
  useMoveTodo,
  useRestoreTodos,
  useTodos,
  useToggleTodo,
} from './todo-queries';
import { useYear } from './year-queries';
import { countingCompletions } from '../domain/goal';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

beforeEach(() => openTestDatabase());

const habits = () => readQuery(useHabits);
const water = { name: 'Water', emoji: '💧', timeOfDay: 'morning' as const };
const goal = (target: number) => ({ unit: 'glasses', target, aggregation: 'sum' as const });

async function create(input: Parameters<ReturnType<typeof useCreateHabit>['mutate']>[0]) {
  await runMutation(useCreateHabit, input);
  return (await habits()).find((habit) => habit.name === input.name)!;
}

/** Several hooks on one QueryClient, as on a screen. */
async function together<T>(useHooks: () => T) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, ...(await renderHook(useHooks, { wrapper })) };
}

/**
 * Every value the cache gives `read`, from now on. The cache changes at once but a hook is told a
 * timer later (notifyManager), so `result.current` right after a write may still be the old one.
 */
function cacheHistory<T>(queryClient: QueryClient, read: () => T | undefined) {
  const seen = new Set<T>();
  queryClient.getQueryCache().subscribe(() => {
    const value = read();
    if (value !== undefined) seen.add(value);
  });
  return seen;
}

const doneDates = async (habitId: string) => {
  const rows = await readQuery(useCompletions);
  return countingCompletions(await habits(), rows)
    .filter((row) => row.habitId === habitId)
    .map((row) => row.date)
    .sort();
};

describe('changing a goal', () => {
  it('keeps what past days were, also for rows from before outcomes were stored', async () => {
    const habit = await create({ ...water, goal: goal(8) });
    getDb()
      .insert(habitsCompletions)
      .values([
        { habitId: habit.id, date: '2026-11-01', amount: 8 },
        { habitId: habit.id, date: '2026-11-02', amount: 5 },
        { habitId: habit.id, date: '2026-11-03', amount: null },
      ])
      .run();
    await runMutation(useSetAmount, { habitId: habit.id, date: '2026-11-04', amount: 9 });
    const before = await doneDates(habit.id);
    expect(before).toEqual(['2026-11-01', '2026-11-03', '2026-11-04']);

    await runMutation(useUpdateHabit, { id: habit.id, ...water, goal: goal(12) });
    expect(await doneDates(habit.id)).toEqual(before);
    await runMutation(useUpdateHabit, { id: habit.id, ...water, goal: goal(2) });
    expect(await doneDates(habit.id)).toEqual(before);
    await runMutation(useUpdateHabit, { id: habit.id, ...water });
    expect(await doneDates(habit.id)).toEqual(before);
  });

  it('judges today by the new goal: the day is not over', async () => {
    const today = toIsoDate(new Date());
    const habit = await create({ ...water, goal: goal(8) });
    await runMutation(useSetAmount, { habitId: habit.id, date: today, amount: 5 });
    expect(await doneDates(habit.id)).toEqual([]);

    await runMutation(useUpdateHabit, { id: habit.id, ...water, goal: goal(5) });
    expect(await doneDates(habit.id)).toEqual([today]);
  });

  it('keeps the reminder time when a change does not mention it', async () => {
    const habit = await create({ ...water, reminderTime: '08:15' });
    await runMutation(useUpdateHabit, { id: habit.id, ...water, name: 'Tea' });
    expect((await habits())[0]?.reminderTime).toBe('08:15');
    await runMutation(useUpdateHabit, { id: habit.id, ...water, reminderTime: null });
    expect((await habits())[0]?.reminderTime).toBeNull();
  });
});

describe('skipping days', () => {
  it('keeps done days and logged amounts, and gives an amount back after the skip', async () => {
    const habit = await create({ ...water, goal: goal(8) });
    await runMutation(useSetAmount, { habitId: habit.id, date: '2026-11-01', amount: 8 });
    await runMutation(useSetAmount, { habitId: habit.id, date: '2026-11-02', amount: 3 });
    const dates = ['2026-11-01', '2026-11-02', '2026-11-03'];

    await runMutation(useSetSkipped, { habitId: habit.id, dates, skipped: true });
    expect(
      (await readQuery(useCompletions)).map((row) => [row.date, row.amount, row.skipped]),
    ).toEqual([
      ['2026-11-01', 8, false],
      ['2026-11-02', 3, true],
      ['2026-11-03', null, true],
    ]);

    await runMutation(useSetSkipped, { habitId: habit.id, dates, skipped: false });
    expect(
      (await readQuery(useCompletions)).map((row) => [row.date, row.amount, row.skipped]),
    ).toEqual([
      ['2026-11-01', 8, false],
      ['2026-11-02', 3, false],
    ]);
  });

  it('ends when the day is done after all', async () => {
    const habit = await create(water);
    await runMutation(useSetSkipped, {
      habitId: habit.id,
      dates: ['2026-11-01'],
      skipped: true,
    });
    await runMutation(useSetCompletion, { habitId: habit.id, date: '2026-11-01', done: true });
    expect(await doneDates(habit.id)).toEqual(['2026-11-01']);
  });
});

describe('logging with other views opened before', () => {
  it('works after the year was opened, whose cache is not a list', async () => {
    const habit = await create({ ...water, goal: goal(8) });
    const { result } = await together(() => ({
      year: useYear(2026),
      week: useCompletions('2026-11-02'),
      setAmount: useSetAmount(),
    }));
    await waitFor(() => expect(result.current.year.isSuccess).toBe(true));
    await waitFor(() => expect(result.current.week.isSuccess).toBe(true));

    await act(async () => {
      await result.current.setAmount.mutateAsync({
        habitId: habit.id,
        date: '2026-11-05',
        amount: 8,
      });
    });

    expect(await doneDates(habit.id)).toEqual(['2026-11-05']);
    await waitFor(() => expect(result.current.year.data?.completions).toHaveLength(1));
  });

  it('puts a day only in the lists it belongs to', async () => {
    const habit = await create(water);
    const { result, queryClient } = await together(() => ({
      october: useMonthCompletions({ year: 2026, month: 10 }),
      november: useMonthCompletions({ year: 2026, month: 11 }),
      week: useCompletions('2026-11-02'),
      setDone: useSetCompletion(),
    }));
    await waitFor(() => expect(result.current.october.isSuccess).toBe(true));
    await waitFor(() => expect(result.current.november.isSuccess).toBe(true));
    await waitFor(() => expect(result.current.week.isSuccess).toBe(true));
    // Only the optimistic change, without the refresh after it.
    jest.spyOn(queryClient, 'invalidateQueries').mockResolvedValue();

    await act(async () => {
      await result.current.setDone.mutateAsync({
        habitId: habit.id,
        date: '2026-10-30',
        done: true,
      });
    });

    await waitFor(() => expect(result.current.october.data).toHaveLength(1));
    expect(result.current.november.data).toHaveLength(0);
    expect(result.current.week.data).toHaveLength(0);
  });

  it('draws once for a tick: the refresh finds what the tick already showed', async () => {
    const habit = await create(water);
    const { result, queryClient } = await together(() => ({
      all: useCompletions(),
      list: useHabits(),
      setDone: useSetCompletion(),
    }));
    await waitFor(() => expect(result.current.all.isSuccess).toBe(true));
    const fetched = result.current.all.dataUpdatedAt;

    const shown = cacheHistory(queryClient, () => {
      const rows = queryClient.getQueryData<unknown[]>(habitsKeys.completions());
      return rows?.length ? rows : undefined;
    });
    await act(async () => {
      const saved = result.current.setDone.mutateAsync({
        habitId: habit.id,
        date: '2026-11-05',
        done: true,
      });
      await Promise.resolve();
      await saved;
    });
    await waitFor(() => expect(result.current.all.data).toHaveLength(1));
    await waitFor(() => expect(result.current.all.isFetching).toBe(false));
    expect(result.current.all.dataUpdatedAt).toBeGreaterThanOrEqual(fetched);
    expect([...shown]).toHaveLength(1);
    expect(shown.has(result.current.all.data!)).toBe(true);
    expect(result.current.all.data).toEqual([
      { habitId: habit.id, date: '2026-11-05', amount: null, done: true, skipped: false },
    ]);
  });
});

describe('a failed write next to a newer one', () => {
  it('does not undo the newer change', async () => {
    const habit = await create(water);
    const { result, queryClient } = await together(() => ({
      all: useCompletions(),
      first: useSetCompletion(),
      second: useSetCompletion(),
    }));
    await waitFor(() => expect(result.current.all.isSuccess).toBe(true));
    jest.spyOn(queryClient, 'invalidateQueries').mockResolvedValue();

    await act(async () => {
      // No such habit: the foreign key refuses the row.
      const failing = result.current.first.mutateAsync({
        habitId: 'missing',
        date: '2026-11-05',
        done: true,
      });
      const saving = result.current.second.mutateAsync({
        habitId: habit.id,
        date: '2026-11-05',
        done: true,
      });
      await Promise.allSettled([failing, saving]);
    });

    await waitFor(() =>
      expect(result.current.all.data?.some((row) => row.habitId === habit.id)).toBe(true),
    );
  });
});

describe('undo', () => {
  it('puts an archived habit back in its place', async () => {
    const first = await create(water);
    await create({ ...water, name: 'Read' });

    await runMutation(useArchiveHabit, first.id);
    await runMutation(useRestoreHabit, { id: first.id, position: first.position });

    expect((await habits()).map((habit) => habit.name)).toEqual(['Water', 'Read']);
  });

  it('puts a deleted to-do back as it was: done, and in its place', async () => {
    const add = { date: '2026-11-05', timeOfDay: 'morning' as const };
    await runMutation(useAddTodo, { id: 'a', title: 'Milk', ...add });
    await runMutation(useAddTodo, { id: 'b', title: 'Bread', ...add });
    await runMutation(useToggleTodo, { id: 'a', done: true });
    const todos = () => readQuery(() => useTodos('2026-11-05'));
    const before = await todos();
    const milk = before.find((todo) => todo.id === 'a')!;

    await runMutation(useDeleteTodo, 'a');
    expect(await todos()).toHaveLength(1);
    await runMutation(useRestoreTodos, [milk]);

    expect((await todos()).find((todo) => todo.id === 'a')).toEqual(milk);
  });

  it('moves several to-dos at once, and back to the days they came from', async () => {
    await runMutation(useAddTodo, {
      id: 'a',
      title: 'A',
      date: '2026-11-01',
      timeOfDay: 'morning' as const,
    });
    await runMutation(useAddTodo, {
      id: 'b',
      title: 'B',
      date: '2026-11-02',
      timeOfDay: 'morning' as const,
    });
    const todos = () => readQuery(() => useTodos('2026-11-05'));
    const before = await todos();

    await runMutation(useMoveTodo, { ids: ['a', 'b'], date: '2026-11-05' });
    expect((await todos()).map((todo) => todo.date)).toEqual(['2026-11-05', '2026-11-05']);
    await runMutation(useRestoreTodos, before);
    expect((await todos()).map((todo) => todo.date)).toEqual(['2026-11-01', '2026-11-02']);
  });
});

describe('a new to-do', () => {
  it('goes where the database will put it, also after the last habit', async () => {
    await create(water);
    await create({ ...water, name: 'Read' });
    const { result, queryClient } = await together(() => ({
      list: useHabits(),
      todos: useTodos('2026-11-05'),
      add: useAddTodo(),
    }));
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));
    await waitFor(() => expect(result.current.todos.isSuccess).toBe(true));
    const positions = cacheHistory(
      queryClient,
      () =>
        queryClient.getQueriesData<{ position: number }[]>({
          queryKey: habitsKeys.todos(),
        })[0]?.[1]?.[0]?.position,
    );
    await act(async () => {
      const saved = result.current.add.mutateAsync({
        id: 'a',
        title: 'A',
        date: '2026-11-05',
        timeOfDay: 'morning',
      });
      await saved;
    });
    await waitFor(() => expect(result.current.todos.data?.[0]?.position).toBe(2));
    await waitFor(() => expect(result.current.todos.isFetching).toBe(false));
    expect([...positions]).toEqual([2]);
  });
});

describe('the year', () => {
  it('has the habits archived since, when they were done in it', async () => {
    const walk = await create({ ...water, name: 'Walk' });
    const idle = await create({ ...water, name: 'Idle' });
    await runMutation(useSetCompletion, { habitId: walk.id, date: '2025-05-01', done: true });
    await runMutation(useArchiveHabit, walk.id);
    await runMutation(useArchiveHabit, idle.id);

    const names = async (year: number) =>
      (await readQuery(() => useYear(year))).habits.map((habit) => habit.name);
    expect(await names(2025)).toEqual(['Walk']);
    expect(await names(2026)).toEqual([]);
  });
});
