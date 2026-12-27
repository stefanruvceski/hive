import { gte } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { addDays, type WeekReport } from '@/utils/week-report';

import { feederLog } from './schema';
import { feederWeek } from '../domain/history';

/** What was fed by hand and changed in the schedule, for Your week. Read-only. */
export function feederWeekReport(monday: string): WeekReport {
  // A day more on this side: the log is in UTC, the week is the phone's.
  const since = `${addDays(monday, -8)}T00:00:00.000Z`;
  return feederWeek(getDb().select().from(feederLog).where(gte(feederLog.at, since)).all(), monday);
}
