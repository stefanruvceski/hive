// Pure year-dashboard logic: no React, no database. Tested directly in year.test.ts.
// Dates are local ISO dates (`YYYY-MM-DD`) as stored; calendar maths is UTC, so no DST drift.

import { isScheduled, longestStreakOf, scheduleOf, type ScheduleType } from './schedule';
import type { Completion } from './streak';

/** A habit as the year view reads it; the schedule and target decide what counts and the streak. */
export type YearHabit = {
  id: string;
  name: string;
  color?: string | null;
  scheduleType?: ScheduleType | null;
  scheduleDays?: string | null;
  scheduleTimes?: number | null;
  target?: number | null;
  unit?: string | null;
  quit?: boolean | null;
  /** Local ISO dates: the habit is only expected from the first to the second. */
  createdAt?: string;
  archivedAt?: string | null;
};

const monthLabels = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export const weekdayNames = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

function utc(date: string): Date {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function daysInYear(year: number): number {
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return leap ? 366 : 365;
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayOf(date: string): number {
  return (utc(date).getUTCDay() + 6) % 7;
}

/** The `index`-th day of a year (0 = 1 January). */
function dayOfYear(year: number, index: number): string {
  return new Date(Date.UTC(year, 0, 1 + index)).toISOString().slice(0, 10);
}

export type YearGrid = {
  /** Mon-first week columns of 7 cells; a cell outside the year is null. */
  weeks: (string | null)[][];
  /** Each month's label and the column its first day is in. */
  months: { label: string; column: number }[];
};

export function buildYearGrid(year: number): YearGrid {
  const offset = weekdayOf(`${year}-01-01`);
  const total = daysInYear(year);
  const columns = Math.ceil((offset + total) / 7);
  const weeks: (string | null)[][] = Array.from({ length: columns }, () =>
    Array<string | null>(7).fill(null),
  );
  const months: YearGrid['months'] = [];
  for (let index = 0; index < total; index += 1) {
    const date = dayOfYear(year, index);
    const cell = offset + index;
    const column = weeks[Math.floor(cell / 7)];
    if (column) column[cell % 7] = date;
    if (date.endsWith('-01')) {
      months.push({ label: monthLabels[months.length] ?? '', column: Math.floor(cell / 7) });
    }
  }
  return { weeks, months };
}

/** Heatmap step 0–4 from how many of the habits were done that day. */
export function heatLevel(done: number, habits: number): number {
  if (done <= 0 || habits <= 0) return 0;
  return Math.min(4, Math.max(1, Math.ceil((4 * done) / habits)));
}

export type YearInsights = {
  total: number;
  activeDays: number;
  /** Habits done per date. */
  perDay: Map<string, number>;
  /** 0 = Monday; the weekday with the highest completion rate. */
  bestWeekday: number | null;
  /** `unit` is only set for weeks (a habit with a weekly target); days otherwise. */
  longestStreak: { name: string; length: number; unit?: 'week' } | null;
  mostCompleted: { name: string; count: number } | null;
};

type Input = {
  year: number;
  habits: readonly YearHabit[];
  completions: readonly Completion[];
  /** Local today: weekdays after it are not counted in the current year. */
  today: string;
  /** Each habit's skipped days. */
  skipped?: ReadonlyMap<string, ReadonlySet<string>>;
};

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

/**
 * What a year's completions say. `completions` may reach back before the year: a streak that was
 * running on 1 January keeps its full length.
 */
export function yearInsights({ year, habits, completions, today, skipped }: Input): YearInsights {
  const prefix = `${year}-`;
  const lastOfYear = `${year}-12-31`;
  const byId = new Map(habits.map((habit) => [habit.id, habit]));
  const datesByHabit = new Map<string, string[]>();
  const allDates = new Map<string, Set<string>>();
  const perDay = new Map<string, number>();
  let total = 0;
  for (const { habitId, date } of completions) {
    if (date > lastOfYear || !byId.has(habitId)) continue;
    const every = allDates.get(habitId) ?? new Set<string>();
    every.add(date);
    allDates.set(habitId, every);
    if (!date.startsWith(prefix)) continue;
    total += 1;
    perDay.set(date, (perDay.get(date) ?? 0) + 1);
    const dates = datesByHabit.get(habitId) ?? [];
    dates.push(date);
    datesByHabit.set(habitId, dates);
  }

  let longestStreak: YearInsights['longestStreak'] = null;
  let mostCompleted: YearInsights['mostCompleted'] = null;
  const ranked = [...datesByHabit].map(([id, dates]) => ({ habit: byId.get(id), dates }));
  let longestInDays = 0;
  for (const { habit, dates } of ranked.sort((a, b) =>
    byName({ name: a.habit?.name ?? '' }, { name: b.habit?.name ?? '' }),
  )) {
    if (!habit) continue;
    const name = habit.name;
    const count = dates.length;
    if (!mostCompleted || count > mostCompleted.count) mostCompleted = { name, count };
    const streak = longestStreakOf(
      scheduleOf(habit),
      allDates.get(habit.id) ?? new Set(dates),
      skipped?.get(habit.id),
      `${year}-01-01`,
    );
    const inDays = streak.value * (streak.unit === 'week' ? 7 : 1);
    if (inDays > longestInDays) {
      longestInDays = inDays;
      longestStreak = {
        name,
        length: streak.value,
        ...(streak.unit === 'week' ? { unit: 'week' as const } : {}),
      };
    }
  }

  let bestWeekday: number | null = null;
  if (total > 0) {
    const lastDay = today.startsWith(prefix) ? today : lastOfYear;
    const doneOn = Array<number>(7).fill(0);
    const daysOn = Array<number>(7).fill(0);
    for (let index = 0; index < daysInYear(year); index += 1) {
      const date = dayOfYear(year, index);
      if (date > lastDay) break;
      daysOn[weekdayOf(date)] = (daysOn[weekdayOf(date)] ?? 0) + 1;
    }
    for (const [date, count] of perDay) {
      doneOn[weekdayOf(date)] = (doneOn[weekdayOf(date)] ?? 0) + count;
    }
    let best = -1;
    for (let day = 0; day < 7; day += 1) {
      const rate = (doneOn[day] ?? 0) / Math.max(1, daysOn[day] ?? 0);
      if (rate > best) {
        best = rate;
        bestWeekday = day;
      }
    }
  }

  return { total, activeDays: perDay.size, perDay, bestWeekday, longestStreak, mostCompleted };
}

/**
 * How many habits each day of the year asked for: a habit counts from the day it was added (or its
 * first done day, for one with older history) until it was archived, on its days, unless skipped. A
 * weekly habit has no fixed day, so it only counts on days it was done.
 */
export function duePerDay({
  year,
  habits,
  completions,
  skipped,
}: Omit<Input, 'today'>): Map<string, number> {
  const doneOn = new Map<string, Set<string>>();
  for (const { habitId, date } of completions) {
    const dates = doneOn.get(habitId) ?? new Set<string>();
    dates.add(date);
    doneOn.set(habitId, dates);
  }
  const days = Array.from({ length: daysInYear(year) }, (_, index) => dayOfYear(year, index));
  const due = new Map<string, number>();
  for (const habit of habits) {
    const schedule = scheduleOf(habit);
    const done = doneOn.get(habit.id) ?? new Set<string>();
    let from = habit.createdAt ?? '';
    for (const date of done) if (date < from) from = date;
    for (const date of days) {
      const expected =
        date >= from &&
        !(habit.archivedAt && date >= habit.archivedAt) &&
        schedule.type !== 'weekly' &&
        isScheduled(schedule, date) &&
        !skipped?.get(habit.id)?.has(date);
      if (expected || done.has(date)) due.set(date, (due.get(date) ?? 0) + 1);
    }
  }
  return due;
}

/** The heatmap's accessible label; `habitName` when it shows one habit instead of all. */
export function yearSummary(
  year: number,
  total: number,
  activeDays: number,
  habitName?: string,
): string {
  const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
  const subject = habitName ? `, ${habitName}` : '';
  return `Year ${year}${subject}, ${plural(total, 'completion')} on ${plural(activeDays, 'active day')}`;
}

/** The week column a date is in, or null when it isn't in the year's grid. */
export function weekColumn(year: number, date: string): number | null {
  const column = buildYearGrid(year).weeks.findIndex((week) => week.includes(date));
  return column < 0 ? null : column;
}
