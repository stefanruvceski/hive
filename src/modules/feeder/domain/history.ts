// What the history says about a day or a week. Pure.
import { toIsoDate } from '@/utils/format-date';
import { addDays, type WeekLine, type WeekReport, withBefore } from '@/utils/week-report';

import type { RawMeal } from './meal-plan';
import { momentOf } from './meals';

export type Entry = {
  at: string;
  kind: 'feed' | 'plan' | 'report' | 'reset';
  result: 'sent' | 'reported' | 'unknown' | 'failed';
  portions: number | null;
};

export const dayOfEntry = (entry: Pick<Entry, 'at'>): string => toIsoDate(new Date(entry.at));

/** Portions given by hand from a day on, those that may have arrived among them. */
export const byHandSince = (log: readonly Entry[], from: string, to = '9999'): number =>
  log
    .filter((entry) => entry.kind === 'feed' && entry.result !== 'failed')
    .filter((entry) => dayOfEntry(entry) >= from && dayOfEntry(entry) <= to)
    .reduce((sum, entry) => sum + (entry.portions ?? 0), 0);

const REPORT_WITHIN_MS = 10 * 60_000;

/**
 * Whether Hive saw the feeder report this meal. Only a report of the same amount, just after its
 * time, says so; Hive is mostly closed then, and a meal it did not see stays "Scheduled".
 */
export function wasReported(meal: RawMeal, date: string, log: readonly Entry[]): boolean {
  const at = momentOf(date, meal).getTime();
  return log.some((entry) => {
    const after = Date.parse(entry.at) - at;
    return (
      entry.kind === 'report' &&
      entry.portions === meal.portions &&
      after >= -60_000 &&
      after <= REPORT_WITHIN_MS
    );
  });
}

function linesOf(log: readonly Entry[], monday: string): WeekLine[] {
  const sunday = addDays(monday, 6);
  const changes = log.filter(
    (entry) =>
      entry.kind === 'plan' &&
      entry.result !== 'failed' &&
      dayOfEntry(entry) >= monday &&
      dayOfEntry(entry) <= sunday,
  ).length;
  const portions = byHandSince(log, monday, sunday);
  return [
    ...(portions > 0
      ? [{ id: 'feeder-by-hand', label: 'Portions by hand', value: String(portions) }]
      : []),
    ...(changes > 0
      ? [{ id: 'feeder-changes', label: 'Schedule changes', value: String(changes) }]
      : []),
  ];
}

/** What Hive itself did in a week; planned meals are not in it, since nobody saw them eaten. */
export const feederWeek = (log: readonly Entry[], monday: string): WeekReport => ({
  lines: withBefore(linesOf(log, monday), linesOf(log, addDays(monday, -7))),
  splits: [],
  measures: [],
});
