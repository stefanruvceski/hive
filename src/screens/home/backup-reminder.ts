// When Home reminds the user to back up. Pure, table-tested.
import { isBackupOld } from '@/lib/backup/app-backup';
import { type AppUsageRow, daysBetween } from '@/utils/app-usage';

/** Someone who only looked around has nothing to lose yet. */
const FIRST_REMINDER_DAYS = 7;

/** The quiet line on Home; null when there is nothing to say. */
export function backupReminder(
  lastBackup: string | null,
  usage: readonly AppUsageRow[],
  today: string,
  now: Date,
): string | null {
  if (!isBackupOld(lastBackup, now)) return null;
  if (lastBackup !== null) return 'Your last backup is over 30 days old';
  const settledIn = usage.some(({ date }) => daysBetween(date, today) >= FIRST_REMINDER_DAYS);
  return settledIn ? 'You have no backup yet' : null;
}
