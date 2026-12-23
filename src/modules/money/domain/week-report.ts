// Money's part of Your week: private money only, the company's is not part of a day. Pure. Tested
// in week-report.test.ts.
import { formatMinor } from '@/utils/amount';
import {
  addDays,
  patternDays,
  type WeekLine,
  type WeekReport,
  withBefore,
} from '@/utils/week-report';

import { type EntryLike, type ItemLike, spendingByCategory } from './entries';

type WeekEntry = EntryLike & { recurringId: string | null; note: string };
type NamedCategory = { id: string; name: string; emoji: string };

export function moneyReport(
  entries: readonly WeekEntry[],
  items: readonly ItemLike[],
  categories: readonly NamedCategory[],
  monday: string,
  today: string,
): WeekReport {
  const own = entries.filter((entry) => entry.space === 'private');
  const expenses = own.filter((entry) => entry.kind === 'expense');
  const names = new Map(categories.map(({ id, name, emoji }) => [id, `${emoji} ${name}`]));
  const linesOf = (from: string): WeekLine[] => {
    const end = addDays(from, 6);
    const inWeek = expenses.filter((entry) => entry.date >= from && entry.date <= end);
    if (inWeek.length === 0) return [];
    const spent = inWeek.reduce((sum, entry) => sum + entry.amountRsdMinor, 0);
    const lines: WeekLine[] = [{ id: 'spent', label: 'Spent', value: formatMinor(spent) }];
    const top = [...spendingByCategory(inWeek, items)].sort((a, b) => b[1] - a[1])[0];
    const name = top && names.get(top[0]);
    if (top && name && top[1] > 0) {
      lines.push({ id: 'top', label: 'Most on', value: `${name}, ${formatMinor(top[1])}` });
    }
    return lines;
  };

  // Rent and subscriptions come on their day whatever the day was like.
  const chosen = expenses.filter((entry) => entry.recurringId === null);
  const first = chosen.reduce<string | null>(
    (day, entry) => (day === null || entry.date < day ? entry.date : day),
    null,
  );
  const spentOn = new Map((first === null ? [] : patternDays(today, first)).map((day) => [day, 0]));
  for (const { date, amountRsdMinor } of chosen) {
    const sum = spentOn.get(date);
    if (sum !== undefined) spentOn.set(date, sum + amountRsdMinor);
  }
  return {
    lines: withBefore(linesOf(monday), linesOf(addDays(monday, -7))),
    splits: [],
    measures: [
      {
        id: 'spent',
        what: 'spent a day',
        format: (minor) => formatMinor(Math.round(minor)),
        values: spentOn,
      },
    ],
  };
}
