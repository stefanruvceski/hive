// Habits' part of Your week. Pure. Tested in week-report.test.ts.
import { formatNumber } from '@/utils/amount';
import {
  addDays,
  daysFrom,
  patternDays,
  type WeekLine,
  type WeekReport,
  withBefore,
} from '@/utils/week-report';

import { doneDatesFor, skippedDatesFor } from './goal';
import type { MoodEntry } from './mood';
import { isScheduled, scheduleOf } from './schedule';
import type { Completion } from './streak';
import type { YearHabit } from './year';

type Counted = { done: number; due: number };

/** What daily and weekday habits asked for on a day; a weekly one has no day of its own. */
function counter(habits: readonly YearHabit[], completions: readonly Completion[]) {
  const doneDates = doneDatesFor(habits, completions);
  const skipped = skippedDatesFor(completions);
  const planned = habits.map((habit) => {
    const done = doneDates.get(habit.id) ?? new Set<string>();
    // Marked for days before it was added: it counts from the first of them.
    const from = [...done].reduce((a, b) => (b < a ? b : a), habit.createdAt?.slice(0, 10) ?? '');
    return { habit, schedule: scheduleOf(habit), done, skipped: skipped.get(habit.id), from };
  });
  const onDay = (day: string): Counted => {
    const due = planned.filter(
      ({ habit, schedule, from, ...rest }) =>
        schedule.type !== 'weekly' &&
        day >= from &&
        !(habit.archivedAt && day >= habit.archivedAt.slice(0, 10)) &&
        isScheduled(schedule, day) &&
        !rest.skipped?.has(day),
    );
    return { done: due.filter(({ done }) => done.has(day)).length, due: due.length };
  };
  const start = planned.reduce<string | null>(
    (first, { from }) => (first === null || from < first ? from : first),
    null,
  );
  return { onDay, planned, start };
}

export function habitsReport(
  habits: readonly YearHabit[],
  completions: readonly Completion[],
  moods: readonly MoodEntry[],
  monday: string,
  today: string,
): WeekReport {
  const { onDay, planned, start } = counter(habits, completions);
  const linesOf = (from: string): WeekLine[] => {
    const end = addDays(from, 6);
    const days = daysFrom(from, end < today ? end : today);
    const counts = days.map(onDay);
    const due = counts.reduce((sum, day) => sum + day.due, 0);
    const done = counts.reduce((sum, day) => sum + day.done, 0);
    const lines: WeekLine[] = [];
    if (due > 0) {
      lines.push({
        id: 'habits',
        label: 'Habits done',
        value: `${done} of ${due} (${Math.round((100 * done) / due)} %)`,
      });
      const full = counts.filter((day) => day.due > 0 && day.done === day.due).length;
      if (full > 0)
        lines.push({ id: 'full', label: 'Days with everything done', value: `${full}` });
      // One that was due at least three times and done the least; a full week has no weak spot.
      const weakest = planned
        .filter(({ schedule }) => schedule.type !== 'weekly')
        .map(({ habit, schedule, done: doneOn, skipped, from: since }) => {
          const asked = days.filter(
            (day) => day >= since && isScheduled(schedule, day) && !skipped?.has(day),
          );
          const share = asked.filter((day) => doneOn.has(day)).length / Math.max(1, asked.length);
          return { name: habit.name, asked: asked.length, share };
        })
        .filter(({ asked, share }) => asked >= 3 && share < 0.5)
        .sort((a, b) => a.share - b.share)[0];
      if (weakest) lines.push({ id: 'weakest', label: 'Left behind', value: weakest.name });
    }
    const rated = moods.filter((entry) => entry.date >= from && entry.date <= end);
    if (rated.length > 0) {
      const mood = rated.reduce((sum, entry) => sum + entry.mood, 0) / rated.length;
      lines.push({ id: 'mood', label: 'Mood', value: `${formatNumber(mood, 1)} of 5` });
    }
    return lines;
  };

  const past = start === null ? [] : patternDays(today, start);
  const shares = past.flatMap((day): [string, number][] => {
    const { done, due } = onDay(day);
    return due > 0 ? [[day, (100 * done) / due]] : [];
  });
  const from = patternDays(today, '')[0] ?? today;
  const rated = moods.filter((entry) => entry.date >= from && entry.date < today);
  return {
    lines: withBefore(linesOf(monday), linesOf(addDays(monday, -7))),
    splits: [
      {
        id: 'good-mood',
        when: 'On days with a good mood',
        days: new Set(rated.filter((entry) => entry.mood >= 4).map((entry) => entry.date)),
        known: new Set(rated.map((entry) => entry.date)),
      },
    ],
    measures: [
      {
        id: 'habits',
        what: 'of habits done',
        format: (share) => `${Math.round(share)} %`,
        values: new Map(shares),
      },
      {
        id: 'mood',
        what: 'of 5 for mood',
        format: (mood) => formatNumber(mood, 1),
        values: new Map(rated.map((entry) => [entry.date, entry.mood])),
      },
    ],
  };
}
