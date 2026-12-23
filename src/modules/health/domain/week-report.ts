// Health's part of Your week. Pure. Tested in week-report.test.ts.
import { patternDays, type WeekLine, type WeekReport, withBefore } from '@/utils/week-report';

import { analyzeDay, analyzeWeek, averageWeight, isTraining } from './analysis';
import { addDays, weekOf } from './days';
import type { HealthData } from './health-data';
import { average, formatHours, formatKg, formatSpan } from './numbers';

/** Less sleep than this is a short night. */
const SHORT_NIGHT = 6.5 * 3600;

export function healthReport(data: HealthData, monday: string, today: string): WeekReport {
  const sleepOn = new Map(
    data.wellness.flatMap(({ date, sleepSeconds }): [string, number][] =>
      sleepSeconds ? [[date, sleepSeconds]] : [],
    ),
  );
  const linesOf = (from: string): WeekLine[] => {
    const { summary, days } = analyzeWeek(data, from, today);
    const lines: WeekLine[] = [];
    if (
      data.startedOn !== null &&
      summary.planned > 0 &&
      days.some((day) => !day.before && day.date <= today)
    ) {
      lines.push({
        id: 'workouts',
        label: 'Workouts',
        value: `${summary.done} of ${summary.planned}`,
      });
    }
    if (summary.minutes > 0) {
      lines.push({ id: 'minutes', label: 'Training', value: formatSpan(summary.minutes) });
    }
    if (summary.saunas > 0)
      lines.push({ id: 'sauna', label: 'Sauna', value: `${summary.saunas}×` });
    const sleep = average(weekOf(from).flatMap((day) => sleepOn.get(day) ?? []));
    if (sleep !== null) {
      lines.push({ id: 'sleep', label: 'Sleep a night', value: formatHours(sleep) });
    }
    const weight = averageWeight(data, from, addDays(from, 6));
    if (weight !== null) lines.push({ id: 'weight', label: 'Weight', value: formatKg(weight) });
    return lines;
  };

  const past = data.startedOn === null ? [] : patternDays(today, data.startedOn);
  const known = new Set(past);
  const results = past.map((day) => analyzeDay(data, day, today));
  const nights = past.filter((day) => sleepOn.has(day));
  return {
    lines: withBefore(linesOf(monday), linesOf(addDays(monday, -7))),
    splits: [
      {
        id: 'workout',
        when: 'On days with a workout',
        days: new Set(
          results
            .filter((day) => (isTraining(day) && day.status === 'done') || day.sessions.length > 0)
            .map((day) => day.date),
        ),
        known,
      },
      {
        id: 'sauna',
        when: 'On sauna days',
        days: new Set(
          results
            .filter((day) => day.sessions.some((session) => session.saunaMinutes > 0))
            .map((day) => day.date),
        ),
        known,
      },
      {
        id: 'short-night',
        when: 'After a night under 6.5 h',
        days: new Set(nights.filter((day) => (sleepOn.get(day) ?? 0) < SHORT_NIGHT)),
        known: new Set(nights),
      },
    ],
    measures: [
      {
        id: 'sleep',
        what: 'of sleep the night before',
        format: formatHours,
        values: new Map(nights.map((day) => [day, sleepOn.get(day) ?? 0])),
      },
    ],
  };
}
