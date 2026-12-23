import { and, eq, gte } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { addDays, PATTERN_DAYS, type WeekReport } from '@/utils/week-report';

import { moneyCategories, moneyEntries, moneyItems } from './schema';
import { moneyReport } from '../domain/week-report';

/** Private spending, for Your week. Read-only. */
export function moneyWeekReport(monday: string, today: string): WeekReport {
  const db = getDb();
  const [week, past] = [addDays(monday, -7), addDays(today, -PATTERN_DAYS)];
  const wanted = and(
    eq(moneyEntries.space, 'private'),
    gte(moneyEntries.date, week < past ? week : past),
  );
  return moneyReport(
    db.select().from(moneyEntries).where(wanted).all(),
    db
      .select({
        entryId: moneyItems.entryId,
        amountMinor: moneyItems.amountMinor,
        categoryId: moneyItems.categoryId,
      })
      .from(moneyItems)
      .innerJoin(moneyEntries, eq(moneyItems.entryId, moneyEntries.id))
      .where(wanted)
      .all(),
    db.select().from(moneyCategories).all(),
    monday,
    today,
  );
}
