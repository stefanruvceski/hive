// Habits' summary for Home's Today section (#33). Pure: no React, no database.

import type { HomeSummary } from '@/utils/home-summary';

import { doneDatesFor, skippedDatesFor } from './goal';
import { groupByTimeOfDay } from './habits';
import { isDue, isScheduled, scheduleOf, type ScheduleType } from './schedule';
import type { Completion } from './streak';
import { todoCounts, type Todo } from './todos';
import type { TimeOfDay } from '../data/schema';

type DoneCount = { done: number; total: number };

type ScheduledHabit = {
  id: string;
  scheduleType?: ScheduleType | null;
  scheduleDays?: string | null;
  scheduleTimes?: number | null;
  target?: number | null;
  quit?: boolean | null;
  unit?: string | null;
};

const none: ReadonlySet<string> = new Set();

/**
 * The habits that ask for something on a day: a weekday habit only on its days, a weekly one until
 * its week is complete, and none that was skipped that day. `completions` must hold at least the
 * whole week of `date`.
 */
export function dueOn<H extends ScheduledHabit>(
  habits: readonly H[],
  completions: readonly Completion[],
  date: string,
): H[] {
  const done = doneDatesFor(habits, completions);
  const skipped = skippedDatesFor(completions);
  return habits.filter((habit) =>
    isDue(scheduleOf(habit), date, done.get(habit.id) ?? none, skipped.get(habit.id) ?? none),
  );
}

/**
 * How many of the habits due on `today` (`YYYY-MM-DD`) are done: a measurable habit once its amount
 * reaches the target. Completions of deleted habits don't count.
 */
export function countDoneToday(
  habits: readonly ScheduledHabit[],
  completions: readonly Completion[],
  today: string,
): DoneCount {
  const doneDates = doneDatesFor(habits, completions);
  const due = dueOn(habits, completions, today);
  return {
    done: due.filter((habit) => doneDates.get(habit.id)?.has(today)).length,
    total: due.length,
  };
}

/**
 * Habits' Today widget: how many are done today and the ones still to do, by part of the day (then
 * list order), or an invitation to add one when there are no habits yet.
 */
export function habitsHomeSummary<
  H extends ScheduledHabit & {
    name: string;
    emoji: string;
    timeOfDay: TimeOfDay;
    position: number;
  },
>(
  habits: readonly H[],
  completions: readonly Completion[],
  today: string,
  todos: readonly Todo[] = [],
): HomeSummary {
  const tasks = todoCounts(todos, today);
  if (habits.length === 0 && tasks.total === 0) {
    return {
      kind: 'message',
      headline: 'No habits yet',
      body: 'Tap to add one',
      label: 'no habits yet',
    };
  }
  const due = dueOn(habits, completions, today);
  if (due.length === 0 && tasks.total === 0) {
    // Weekly habits complete for the week, or everything skipped, is not "nothing planned".
    const finished = habits.some((habit) => isScheduled(scheduleOf(habit), today));
    return {
      kind: 'message',
      headline: finished ? 'All set' : 'Nothing today',
      body: finished ? 'Nothing left for today' : 'No habits are scheduled',
      label: finished ? 'nothing left for today' : 'no habits scheduled today',
    };
  }
  const counted = countDoneToday(habits, completions, today);
  const done = counted.done + tasks.done;
  const total = counted.total + tasks.total;
  const doneDates = doneDatesFor(habits, completions);
  const upNext = groupByTimeOfDay(due)
    .flatMap((group) => group.habits)
    .filter((habit) => !doneDates.get(habit.id)?.has(today))
    .map((habit) => ({
      id: habit.id,
      icon: habit.emoji,
      // "Smoking" alone would read as something to do.
      name: habit.quit ? `Avoid · ${habit.name}` : habit.name,
    }));
  const openTasks = todos
    .filter((todo) => todo.date === today && !todo.done)
    .map((todo) => ({ id: `todo-${todo.id}`, icon: '📝', name: todo.title }));
  return {
    kind: 'progress',
    done,
    total,
    label: `${done} of ${total} done today`,
    upNext: [...upNext, ...openTasks],
  };
}
