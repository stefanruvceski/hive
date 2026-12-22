// Pure Money logic: the month and year overviews. Tested in overview.test.ts.

import { formatNumber } from '@/utils/amount';

import { daysInMonth, monthOf, shiftMonth } from './dates';
import {
  type EntryLike,
  type ItemLike,
  spendingByCategory,
  totalsOf,
  type Totals,
} from './entries';

export type MonthSummary<T extends EntryLike = EntryLike> = {
  totals: Totals;
  /** Spending per category, biggest first. `share` is 0–1 of what was spent, 0 for a net refund. */
  byCategory: { categoryId: string; spent: number; share: number }[];
  /** The largest expenses of the month. */
  biggest: T[];
};

export function monthSummary<T extends EntryLike>(
  entries: readonly T[],
  items: readonly ItemLike[],
  limit = 5,
): MonthSummary<T> {
  const spent = spendingByCategory(entries, items);
  // A category with more refunds than spending is below zero: it takes no share of the others.
  const total = [...spent.values()].reduce((sum, amount) => sum + Math.max(amount, 0), 0);
  const byCategory = [...spent.entries()]
    .map(([categoryId, amount]) => ({
      categoryId,
      spent: amount,
      share: total > 0 ? Math.max(amount, 0) / total : 0,
    }))
    .sort((a, b) => b.spent - a.spent || a.categoryId.localeCompare(b.categoryId));
  const biggest = entries
    .filter((entry) => entry.kind === 'expense' && entry.amountRsdMinor > 0)
    .sort((a, b) => b.amountRsdMinor - a.amountRsdMinor || (a.id < b.id ? -1 : 1))
    .slice(0, limit);
  return { totals: totalsOf(entries), byCategory, biggest };
}

export type MonthBar = { month: string; income: number; expense: number };

/** Income and spending for each of the twelve months of a year. */
export function yearSeries(entries: readonly EntryLike[], year: number): MonthBar[] {
  const byMonth = new Map<string, EntryLike[]>();
  for (const entry of entries) {
    const month = monthOf(entry.date);
    const list = byMonth.get(month);
    if (list) list.push(entry);
    else byMonth.set(month, [entry]);
  }
  return Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, '0')}`;
    const { income, expense } = totalsOf(byMonth.get(month) ?? []);
    return { month, income, expense };
  });
}

/**
 * Horizontal grid lines for a chart whose tallest bar is `maxMinor`: up to four evenly spaced,
 * round values (250K, 500K, …); the last one is the top of the chart.
 */
export function axisTicks(maxMinor: number): number[] {
  const max = Math.max(maxMinor / 100, 1);
  const raw = max / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const nice = [1, 2, 2.5, 5, 10].find((m) => m * magnitude >= raw) ?? 10;
  const step = Math.max(1, nice * magnitude);
  return Array.from({ length: Math.ceil(max / step) }, (_, i) => (i + 1) * step * 100);
}

/** A short axis label for an amount in minor units: "250K", "1,5M". */
export function axisLabel(minor: number): string {
  const whole = minor / 100;
  const short = (value: number, unit: string) => `${formatNumber(value, 1)}${unit}`;
  if (whole >= 1_000_000) return short(whole / 1_000_000, 'M');
  if (whole >= 1_000) return short(whole / 1_000, 'K');
  return String(whole);
}

export type MonthOutlook = {
  /** Spent last month up to the same day (its whole spending for a month that is over). */
  previous: number;
  /** Average spending of the earlier months that have any entries. */
  average: number | null;
  /** Where the running month is heading; null for a month that is over or has nothing to go by. */
  estimate: number | null;
};

/** How many earlier months `monthOutlook` looks at. */
export const outlookMonths = 3;

const spentIn = (entries: readonly EntryLike[]) => totalsOf(entries).expense;

/**
 * A month's spending next to earlier ones. The estimate adds what the earlier months still spent
 * after this day of the month, so rent on the 1st does not inflate it the way a plain daily pace
 * would. `entries` must reach `outlookMonths` back.
 */
export function monthOutlook(
  entries: readonly EntryLike[],
  month: string,
  today: string,
): MonthOutlook {
  const running = month === monthOf(today);
  const day = running ? Number(today.slice(8, 10)) : 31;
  const inMonth = (wanted: string) => entries.filter((entry) => monthOf(entry.date) === wanted);
  const upTo = (list: readonly EntryLike[], last: number) =>
    list.filter((entry) => Number(entry.date.slice(8, 10)) <= last);
  const earlier = Array.from({ length: outlookMonths }, (_, i) =>
    inMonth(shiftMonth(month, -1 - i)),
  );
  const used = earlier.filter((list) => list.length > 0);
  const mean = (values: number[]) =>
    values.length > 0 ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;
  // The last day of a short month stands for the whole of a longer one.
  const cut = day >= daysInMonth(month) ? 31 : day;
  const rest = mean(used.map((list) => spentIn(list) - spentIn(upTo(list, cut))));
  return {
    previous: spentIn(upTo(earlier[0] ?? [], cut)),
    average: mean(used.map(spentIn)),
    estimate: running && rest !== null ? spentIn(upTo(inMonth(month), day)) + rest : null,
  };
}

/** Change against `before` as a whole percentage; null when there is nothing to compare with. */
export const changePercent = (now: number, before: number): number | null =>
  before > 0 ? Math.round(((now - before) / before) * 100) : null;
