import { gte, isNull, or } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { addDays, PATTERN_DAYS, type WeekReport } from '@/utils/week-report';

import { habitsCompletions, habitsHabits, habitsMood } from './schema';
import { habitsReport } from '../domain/week-report';

/** Habits, amounts reached and mood, for Your week. Read-only. */
export function habitsWeekReport(monday: string, today: string): WeekReport {
  const db = getDb();
  const [week, past] = [addDays(monday, -7), addDays(today, -PATTERN_DAYS)];
  const since = week < past ? week : past;
  return habitsReport(
    db
      .select()
      .from(habitsHabits)
      .where(or(isNull(habitsHabits.archivedAt), gte(habitsHabits.archivedAt, since)))
      .all(),
    db.select().from(habitsCompletions).where(gte(habitsCompletions.date, since)).all(),
    db.select().from(habitsMood).where(gte(habitsMood.date, since)).all(),
    monday,
    today,
  );
}
