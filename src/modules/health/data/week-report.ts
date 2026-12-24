import { addDays, PATTERN_DAYS, type WeekReport } from '@/utils/week-report';

import { readHealth } from './health-queries';
import { healthReport } from '../domain/week-report';

/** Workouts, sauna, sleep and weight, for Your week. Read-only. */
export function healthWeekReport(monday: string, today: string): WeekReport {
  const [week, past] = [addDays(monday, -7), addDays(today, -PATTERN_DAYS)];
  return healthReport(readHealth(week < past ? week : past), monday, today);
}
