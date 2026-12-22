// Pure Money logic: when a recurring rule falls due. Tested in recurring.test.ts.

import { addDays, daysInMonth, isoWeekday, monthOf, shiftMonth } from './dates';
import type { Frequency } from '../data/schema';

export type RuleLike = {
  frequency: Frequency;
  /** Weekday 1–7 (weekly, fortnightly) or day of month 1–31 (the others). */
  day: number;
  startDate: string;
  endDate: string | null;
  /** Handled up to and including this day; see `missingOccurrences`. */
  generatedThrough?: string | null;
};

export const usesWeekday = (frequency: Frequency): boolean =>
  frequency === 'weekly' || frequency === 'fortnightly';

const monthsBetween: Record<Exclude<Frequency, 'weekly' | 'fortnightly'>, number> = {
  monthly: 1,
  quarterly: 3,
  yearly: 12,
};

/** `day` of a month, clamped to its last day (the 31st in April is the 30th). */
const dayIn = (month: string, day: number): string =>
  `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, '0')}`;

/**
 * The dates a rule falls on between `from` and `to`, both included. The first one is the first
 * matching day on or after the start; the others follow it at the rule's step, so a quarterly or
 * fortnightly rule keeps its rhythm whatever range is asked for. A 31st clamps to month end.
 */
export function occurrences(rule: RuleLike, from: string, to: string): string[] {
  const last = rule.endDate && rule.endDate < to ? rule.endDate : to;
  const dates: string[] = [];
  if (rule.frequency === 'weekly' || rule.frequency === 'fortnightly') {
    const step = rule.frequency === 'weekly' ? 7 : 14;
    const wait = (rule.day - isoWeekday(rule.startDate) + 7) % 7;
    for (let date = addDays(rule.startDate, wait); date <= last; date = addDays(date, step)) {
      if (date >= from) dates.push(date);
    }
    return dates;
  }
  const start = monthOf(rule.startDate);
  const first = dayIn(start, rule.day) >= rule.startDate ? start : shiftMonth(start, 1);
  const step = monthsBetween[rule.frequency];
  for (let month = first; month <= monthOf(last); month = shiftMonth(month, step)) {
    const date = dayIn(month, rule.day);
    if (date >= from && date <= last) dates.push(date);
  }
  return dates;
}

/**
 * What a rule still has to create up to `today`: the days after its cursor (`generatedThrough`)
 * that have no entry. Days up to the cursor were handled once and are never looked at again, so an
 * entry the user deleted or moved does not come back.
 */
export function missingOccurrences(
  rule: RuleLike,
  existing: ReadonlySet<string>,
  today: string,
): string[] {
  const from = rule.generatedThrough ? addDays(rule.generatedThrough, 1) : rule.startDate;
  return occurrences(rule, from, today).filter((date) => !existing.has(date));
}

/** The first day after `after` the rule falls on; null when it is stopped before then. */
export function nextOccurrence(rule: RuleLike, after: string): string | null {
  const from = after < rule.startDate ? rule.startDate : addDays(after, 1);
  // Two years cover the longest wait: a yearly rule whose first day is almost a year away.
  return occurrences(rule, from, addDays(from, 731))[0] ?? null;
}

/** Stopped today counts as stopped: the last day has been handled already. */
export const isStopped = (rule: Pick<RuleLike, 'endDate'>, today: string): boolean =>
  rule.endDate !== null && rule.endDate <= today;

/** Where a new rule's cursor starts: everything from its start is owed, or only today onwards. */
export function initialCursor(startDate: string, today: string, skipPast: boolean): string {
  const yesterday = addDays(today, -1);
  const beforeStart = addDays(startDate, -1);
  return skipPast || beforeStart > yesterday ? yesterday : beforeStart;
}

const weekdayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** Weekday 1 (Monday) to 7 (Sunday) as a name. */
export const weekdayName = (day: number): string => weekdayNames[day - 1] ?? '';

export const weekdayShortNames = weekdayNames.map((name) => name.slice(0, 3));

const monthNamesShort = [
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

/** The schedule in words: "Every Monday", "Monthly on day 5", "Yearly on 5 Mar". */
export function describeRule(rule: RuleLike): string {
  switch (rule.frequency) {
    case 'weekly':
      return `Every ${weekdayName(rule.day)}`;
    case 'fortnightly':
      return `Every other ${weekdayName(rule.day)}`;
    case 'monthly':
      return `Monthly on day ${rule.day}`;
    case 'quarterly':
      return `Every 3 months on day ${rule.day}`;
    case 'yearly': {
      const first = nextOccurrence({ ...rule, endDate: null }, addDays(rule.startDate, -1));
      const month = Number((first ?? rule.startDate).slice(5, 7));
      return `Yearly on ${rule.day} ${monthNamesShort[month - 1] ?? ''}`;
    }
  }
}

export type Upcoming<T extends RuleLike> = { rule: T; date: string };

/** Everything the running rules will create after `today` up to `to`, soonest first. */
export function upcoming<T extends RuleLike>(
  rules: readonly T[],
  today: string,
  to: string,
): Upcoming<T>[] {
  return rules
    .flatMap((rule) => occurrences(rule, addDays(today, 1), to).map((date) => ({ rule, date })))
    .sort((a, b) => a.date.localeCompare(b.date));
}
