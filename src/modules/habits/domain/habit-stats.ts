// The numbers of one habit's screen: no React, no database. Tested directly in habit-stats.test.ts.

import {
  type Aggregation,
  doneDatesFor,
  isMeasurable,
  periodAmount,
  skippedDatesFor,
} from './goal';
import {
  addDays,
  completionRate,
  longestStreakOf,
  scheduleOf,
  type ScheduleType,
  streakOf,
  weekStart,
} from './schedule';
import type { Completion } from './streak';

export type StatsHabit = {
  id: string;
  createdAt: string;
  scheduleType?: ScheduleType | null;
  scheduleDays?: string | null;
  scheduleTimes?: number | null;
  unit?: string | null;
  target?: number | null;
  aggregation?: Aggregation | null;
  quit?: boolean | null;
};

type Streak = { value: number; unit: 'day' | 'week' };

export type HabitStats = {
  current: Streak;
  longest: Streak;
  /** Share of what the last 30 days asked for that was done, 0–1; null before anything was asked. */
  rate: number | null;
  /** Days done, ever. */
  total: number;
  /** This week and this month of a measured habit, combined the way it asks for. */
  amounts: { week: number; month: number } | null;
  /** Each kind of day, for the calendar. */
  done: ReadonlySet<string>;
  skipped: ReadonlySet<string>;
  /** The last day of the pause that runs now, or null. */
  pausedUntil: string | null;
};

const rateDays = 30;
const none: ReadonlySet<string> = new Set();

/** A pause is a run of skipped days that goes past today. */
export function pausedUntil(skipped: ReadonlySet<string>, today: string): string | null {
  let last: string | null = null;
  for (let day = addDays(today, 1); skipped.has(day); day = addDays(day, 1)) last = day;
  return last;
}

/** `completions` may hold other habits' days too. */
export function habitStats(
  habit: StatsHabit,
  completions: readonly Completion[],
  today: string,
): HabitStats {
  const rows = completions
    .filter(({ habitId }) => habitId === habit.id)
    .sort((a, b) => a.date.localeCompare(b.date));
  const schedule = scheduleOf(habit);
  const done = doneDatesFor([habit], rows).get(habit.id) ?? none;
  const skipped = skippedDatesFor(rows).get(habit.id) ?? none;

  // Days before the habit was there are not missed, unless its history starts earlier.
  let from = habit.createdAt.slice(0, 10);
  for (const date of done) if (date < from) from = date;
  const window = addDays(today, 1 - rateDays);

  const amountSince = (start: string) =>
    periodAmount(
      habit.aggregation ?? 'sum',
      rows.flatMap(({ date, amount }) =>
        amount != null && date >= start && date <= today ? [amount] : [],
      ),
    );
  return {
    current: streakOf(schedule, done, today, skipped),
    longest: longestStreakOf(schedule, done, skipped),
    rate: completionRate(
      schedule,
      done,
      { from: from > window ? from : window, to: today, today },
      skipped,
    ),
    total: done.size,
    amounts: isMeasurable(habit)
      ? { week: amountSince(weekStart(today)), month: amountSince(`${today.slice(0, 7)}-01`) }
      : null,
    done,
    skipped,
    pausedUntil: pausedUntil(skipped, today),
  };
}
