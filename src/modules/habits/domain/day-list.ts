// What the Habits list shows for a day: the parts of the day with their habits and to-dos, what is
// not asked for that day, and how far the day is. Pure; tested in day-list.test.ts.

import { amountOfTarget, doneDatesFor, isMeasurable, skippedDatesFor } from './goal';
import { timeOfDayOptions } from './habits';
import { orderRows, type Row } from './reorder';
import { isDue, scheduleOf, streakOf, weeklyProgress } from './schedule';
import type { Completion } from './streak';
import { overdue, type Todo, todoCounts, todosFor, upcoming } from './todos';
import type { ScheduleType, TimeOfDay } from '../data/schema';

type DayHabit = {
  id: string;
  timeOfDay: TimeOfDay;
  position: number;
  scheduleType?: ScheduleType | null;
  scheduleDays?: string | null;
  scheduleTimes?: number | null;
  unit?: string | null;
  target?: number | null;
  quit?: boolean | null;
};

/** One habit on one day, worked out: what its row needs and nothing that changes without it. */
export type HabitView<H> = {
  habit: H;
  done: boolean;
  skipped: boolean;
  /** What a measurable habit was given that day. */
  amount?: number;
  streak: number;
  streakUnit: 'day' | 'week';
  note?: string;
};

export type DayItem<H> = { kind: 'habit'; view: HabitView<H> } | { kind: 'todo'; todo: Todo };
export type DayPart<H> = { timeOfDay: TimeOfDay; label: string; items: DayItem<H>[] };

export type DayList<H> = {
  /** Every part of the day, also the empty ones (places to drop a row). */
  parts: DayPart<H>[];
  /** Habits the day does not ask for: off days, a finished week, skipped. */
  notDue: HabitView<H>[];
  /** Every habit and to-do in the one list they share, for moving a row. */
  rows: Row[];
  overdue: Todo[];
  upcoming: Todo[];
  progress: { done: number; total: number };
};

const none: ReadonlySet<string> = new Set();

/**
 * The list of `date` (today or a day before). Streaks are always as of today; the to-dos belong to
 * today only, so a past day shows just its habits.
 */
export function buildDayList<H extends DayHabit>({
  habits,
  completions,
  todos,
  today,
  date,
}: {
  habits: readonly H[];
  completions: readonly Completion[];
  todos: readonly Todo[];
  today: string;
  date: string;
}): DayList<H> {
  const doneDates = doneDatesFor(habits, completions);
  const skippedDates = skippedDatesFor(completions);
  const amounts = new Map<string, number>();
  for (const row of completions) {
    if (row.date === date && row.amount != null) amounts.set(row.habitId, row.amount);
  }

  const viewOf = (habit: H): HabitView<H> => {
    const done = doneDates.get(habit.id) ?? none;
    const skippedDays = skippedDates.get(habit.id) ?? none;
    const schedule = scheduleOf(habit);
    const streak = streakOf(schedule, done, today, skippedDays);
    const amount = amounts.get(habit.id);
    const skipped = skippedDays.has(date);
    const facts: string[] = [];
    if (skipped) facts.push('Skipped');
    if (isMeasurable(habit)) facts.push(amountOfTarget(amount, habit));
    if (schedule.type === 'weekly') {
      const week = weeklyProgress(schedule, done, date);
      facts.push(`${week.done} of ${week.times} this week`);
    }
    return {
      habit,
      done: done.has(date),
      skipped,
      amount,
      streak: streak.value,
      streakUnit: streak.unit,
      note: facts.length > 0 ? facts.join(' · ') : undefined,
    };
  };

  const dueIds = new Set(
    habits
      .filter((habit) =>
        isDue(scheduleOf(habit), date, doneDates.get(habit.id), skippedDates.get(habit.id)),
      )
      .map((habit) => habit.id),
  );
  const isToday = date === today;
  const dayTodos = isToday ? todosFor(todos, today) : [];
  const todosById = new Map(dayTodos.map((todo) => [todo.id, todo]));
  const habitsById = new Map(habits.map((habit) => [habit.id, habit]));
  const rows: Row[] = [
    ...habits.map((habit) => ({
      kind: 'habit' as const,
      id: habit.id,
      timeOfDay: habit.timeOfDay,
      position: habit.position,
      visible: dueIds.has(habit.id),
    })),
    ...todos.map((todo) => ({
      kind: 'todo' as const,
      id: todo.id,
      timeOfDay: todo.timeOfDay,
      position: todo.position,
      visible: todosById.has(todo.id),
    })),
  ];
  const visible = orderRows(rows).filter((row) => row.visible);
  const parts = timeOfDayOptions.map(({ value, label }) => ({
    timeOfDay: value,
    label,
    items: visible.flatMap((row): DayItem<H>[] => {
      if (row.timeOfDay !== value) return [];
      if (row.kind === 'habit') {
        const habit = habitsById.get(row.id);
        return habit ? [{ kind: 'habit', view: viewOf(habit) }] : [];
      }
      const todo = todosById.get(row.id);
      return todo ? [{ kind: 'todo', todo }] : [];
    }),
  }));

  const due = habits.filter((habit) => dueIds.has(habit.id));
  const tasks = todoCounts(dayTodos, date);
  return {
    parts,
    notDue: habits.filter((habit) => !dueIds.has(habit.id)).map(viewOf),
    rows,
    overdue: isToday ? overdue(todos, today) : [],
    upcoming: isToday ? upcoming(todos, today) : [],
    progress: {
      done: due.filter((habit) => doneDates.get(habit.id)?.has(date)).length + tasks.done,
      total: due.length + tasks.total,
    },
  };
}

/** "4 of 9 done", "All 9 done"; null when the day asks for nothing. */
export function progressText({ done, total }: { done: number; total: number }): string | null {
  if (total === 0) return null;
  if (done === total) return total === 1 ? 'All done' : `All ${total} done`;
  return `${done} of ${total} done`;
}

/** The day as people say it, for the days the strip offers: "today", "yesterday", "Monday". */
export function dayName(date: string, today: string): string {
  if (date === today) return 'today';
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  const [y = 0, m = 1, d = 1] = today.split('-').map(Number);
  const at = Date.UTC(year, month - 1, day);
  if (Date.UTC(y, m - 1, d) - at === 24 * 60 * 60 * 1000) return 'yesterday';
  return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
    new Date(at).getUTCDay()
  ]!;
}
