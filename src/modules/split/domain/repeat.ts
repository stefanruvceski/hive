// Pure Split logic: when a repeating expense falls due. Tested in repeat.test.ts.

import { addDays, addMonths } from './dates';
import type { Repeat } from '../data/schema';

export const repeatLabels: Record<Repeat, string> = {
  weekly: 'Every week',
  fortnightly: 'Every two weeks',
  monthly: 'Every month',
  yearly: 'Every year',
};

/** The `n`th day after `start`. Counted from the start each time, so Jan 31 → Feb 28 → Mar 31. */
function occurrence(start: string, repeat: Repeat, n: number): string {
  switch (repeat) {
    case 'weekly':
      return addDays(start, 7 * n);
    case 'fortnightly':
      return addDays(start, 14 * n);
    case 'monthly':
      return addMonths(start, n);
    case 'yearly':
      return addMonths(start, 12 * n);
  }
}

/** An expense that repeats: `date` is its own day, `through` the day its copies are made up to. */
export type Repeating = { date: string; repeat: Repeat; through: string | null };

const lastHandled = (e: Repeating): string =>
  e.through && e.through > e.date ? e.through : e.date;

/** The days a copy is due on, after what was handled already and up to `today`. */
export function dueDays(e: Repeating, today: string): string[] {
  const after = lastHandled(e);
  const out: string[] = [];
  for (let n = 1; ; n++) {
    const date = occurrence(e.date, e.repeat, n);
    if (date > today) return out;
    if (date > after) out.push(date);
  }
}

/** The day of the next copy. */
export function nextDay(e: Repeating): string {
  const after = lastHandled(e);
  let n = 1;
  while (occurrence(e.date, e.repeat, n) <= after) n++;
  return occurrence(e.date, e.repeat, n);
}

/**
 * How far a saved expense counts as handled. Turning repeating on (or changing how often) starts
 * from today: nothing is added for days that have already passed.
 */
export function throughAfterSave(
  before: { repeat: Repeat | null; through: string | null } | null,
  repeat: Repeat | null,
  today: string,
): string | null {
  if (!repeat) return null;
  return before?.repeat === repeat ? before.through : today;
}
