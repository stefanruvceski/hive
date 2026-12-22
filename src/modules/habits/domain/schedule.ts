// Habit schedules and streaks. Pure: no React, no database. Tested in schedule.test.ts.
// Dates are local ISO dates (`YYYY-MM-DD`); calendar maths is UTC on the date parts, so it never
// drifts with the time zone or DST.

import type { ScheduleType } from '../data/schema';

export type { ScheduleType };

/** Every day, chosen weekdays (`days`: 1 = Monday … 7 = Sunday), or `times` a week on any days. */
export type Schedule = { type: ScheduleType; days: readonly number[]; times: number };

export const scheduleTypes: readonly { value: ScheduleType; label: string }[] = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekdays', label: 'Days' },
  { value: 'weekly', label: 'Weekly' },
];

export const weekdayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

/** The stored days text ("1,3,5") as sorted, distinct weekdays 1–7; anything else is dropped. */
export function parseDays(text: string | null | undefined): number[] {
  const days = (text ?? '')
    .split(',')
    .map(Number)
    .filter((day) => Number.isInteger(day) && day >= 1 && day <= 7);
  return [...new Set(days)].sort((a, b) => a - b);
}

export function formatDays(days: readonly number[]): string {
  return [...new Set(days)].sort((a, b) => a - b).join(',');
}

/** The schedule a habit row stores; no columns means daily. */
export function scheduleOf(habit: {
  scheduleType?: ScheduleType | null;
  scheduleDays?: string | null;
  scheduleTimes?: number | null;
}): Schedule {
  return {
    type: habit.scheduleType ?? 'daily',
    days: parseDays(habit.scheduleDays),
    times: Math.min(7, Math.max(1, habit.scheduleTimes ?? 1)),
  };
}

function utc(date: string): Date {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

/** 1 for Monday … 7 for Sunday. */
export function isoWeekday(date: string): number {
  return ((utc(date).getUTCDay() + 6) % 7) + 1;
}

export function addDays(date: string, days: number): string {
  const moved = utc(date);
  moved.setUTCDate(moved.getUTCDate() + days);
  return moved.toISOString().slice(0, 10);
}

/** The Monday of the week a date is in. */
export function weekStart(date: string): string {
  return addDays(date, 1 - isoWeekday(date));
}

/** Whether a habit is expected on a date; a weekly habit may be done on any day of the week. */
export function isScheduled(schedule: Schedule, date: string): boolean {
  return schedule.type !== 'weekdays' || schedule.days.includes(isoWeekday(date));
}

const noDates: ReadonlySet<string> = new Set();

function doneInWeek(done: ReadonlySet<string>, monday: string): number {
  let count = 0;
  for (let offset = 0; offset < 7; offset += 1) {
    if (done.has(addDays(monday, offset))) count += 1;
  }
  return count;
}

/** The last `count` days up to and including `today`, oldest first. */
export function lastDays(today: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => addDays(today, index - count + 1));
}

/** How many days of the week `date` is in are done, against the weekly target. */
export function weeklyProgress(
  schedule: Schedule,
  done: ReadonlySet<string>,
  date: string,
): { done: number; times: number } {
  return { done: doneInWeek(done, weekStart(date)), times: schedule.times };
}

/**
 * Whether a habit asks for something on a date: scheduled, not skipped, and for a weekly one its
 * week not already complete by its other days. The day that completes a week stays due (it is
 * done); an extra day after that is not.
 */
export function isDue(
  schedule: Schedule,
  date: string,
  done: ReadonlySet<string> = noDates,
  skipped: ReadonlySet<string> = noDates,
): boolean {
  if (skipped.has(date) || !isScheduled(schedule, date)) return false;
  if (schedule.type !== 'weekly') return true;
  const otherDays = doneInWeek(done, weekStart(date)) - (done.has(date) ? 1 : 0);
  return otherDays < schedule.times;
}

/**
 * How a week went for a weekly habit. Skipped days can't be used, so they lower what is asked when
 * too few are left; a week skipped whole says nothing (null).
 */
function weekMet(
  schedule: Schedule,
  done: ReadonlySet<string>,
  skipped: ReadonlySet<string>,
  monday: string,
): boolean | null {
  const count = doneInWeek(done, monday);
  const asked = Math.min(schedule.times, 7 - doneInWeek(skipped, monday));
  if (asked === 0 && count === 0) return null;
  return count >= asked;
}

function earliestOf(dates: ReadonlySet<string>): string | undefined {
  let earliest: string | undefined;
  for (const date of dates) if (earliest === undefined || date < earliest) earliest = date;
  return earliest;
}

/**
 * The current streak: days in a row done for a daily or weekday habit (days off and skipped days
 * neither count nor break it, a day done on a day off counts), or weeks in a row that reached their
 * target for a weekly habit. An open today, or an open current week, doesn't break it: it counts
 * once done.
 */
export function streakOf(
  schedule: Schedule,
  done: ReadonlySet<string>,
  today: string,
  skipped: ReadonlySet<string> = noDates,
): { value: number; unit: 'day' | 'week' } {
  const unit = schedule.type === 'weekly' ? 'week' : 'day';
  const earliest = earliestOf(done);
  if (!earliest) return { value: 0, unit };

  if (schedule.type === 'weekly') {
    let week = weekStart(today);
    let value = weekMet(schedule, done, skipped, week) ? 1 : 0;
    const first = weekStart(earliest);
    for (week = addDays(week, -7); week >= first; week = addDays(week, -7)) {
      const met = weekMet(schedule, done, skipped, week);
      if (met === false) break;
      if (met) value += 1;
    }
    return { value, unit };
  }

  let cursor = today;
  if (isScheduled(schedule, cursor) && !done.has(cursor)) cursor = addDays(cursor, -1);
  let value = 0;
  while (cursor >= earliest) {
    if (done.has(cursor)) value += 1;
    else if (isScheduled(schedule, cursor) && !skipped.has(cursor)) break;
    cursor = addDays(cursor, -1);
  }
  return { value, unit };
}

/** A weekday habit needs a day; a weekly one 1–7 times a week. */
export function isValidSchedule(schedule: Schedule): boolean {
  if (schedule.type === 'weekdays') return schedule.days.length > 0;
  if (schedule.type === 'weekly') return schedule.times >= 1 && schedule.times <= 7;
  return true;
}

/**
 * The longest streak ever: the same rules as `streakOf`, over every day or week with data. With
 * `from`, only streaks still running on or after that day, at their full length.
 */
export function longestStreakOf(
  schedule: Schedule,
  done: ReadonlySet<string>,
  skipped: ReadonlySet<string> = noDates,
  from = '',
): { value: number; unit: 'day' | 'week' } {
  const unit = schedule.type === 'weekly' ? 'week' : 'day';
  const first = earliestOf(done);
  if (!first) return { value: 0, unit };
  let last = first;
  for (const date of done) if (date > last) last = date;

  let best = 0;
  let run = 0;
  if (schedule.type === 'weekly') {
    for (let week = weekStart(first); week <= last; week = addDays(week, 7)) {
      const met = weekMet(schedule, done, skipped, week);
      if (met === false) run = 0;
      else if (met) run += 1;
      if (addDays(week, 6) >= from) best = Math.max(best, run);
    }
    return { value: best, unit };
  }
  for (let day = first; day <= last; day = addDays(day, 1)) {
    if (done.has(day)) run += 1;
    else if (isScheduled(schedule, day) && !skipped.has(day)) run = 0;
    if (day >= from) best = Math.max(best, run);
  }
  return { value: best, unit };
}

/**
 * How much of what was asked from `from` to `to` was done, 0–1; null when nothing was. Skipped days
 * are not asked for, and an open `today` isn't yet.
 */
export function completionRate(
  schedule: Schedule,
  done: ReadonlySet<string>,
  { from, to, today }: { from: string; to: string; today: string },
  skipped: ReadonlySet<string> = noDates,
): number | null {
  let asked = 0;
  let met = 0;
  for (let day = from; day <= to; day = addDays(day, 1)) {
    if (done.has(day)) met += 1;
    if (skipped.has(day) || (day === today && !done.has(day))) continue;
    // A weekly habit asks for its share of each day.
    if (schedule.type === 'weekly') asked += schedule.times / 7;
    else if (isScheduled(schedule, day)) asked += 1;
  }
  return asked === 0 ? null : Math.min(1, met / asked);
}
