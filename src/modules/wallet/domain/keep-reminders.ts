// When to remind that a receipt's return or warranty period ends (pure, tested in
// keep-reminders.test.ts).
import { isIsoDate } from '@/utils/iso-date';

/** Marks the notification as Wallet's and says which receipt a tap opens. */
export type KeepReminderData = { kind: 'wallet-keep'; receiptId: string };

export type KeepReminder = { id: string; at: Date; title: string; body: string; receiptId: string };

export type KeptReceipt = { id: string; name: string; keepUntil: string };

/**
 * iOS keeps the soonest 64 notifications of the whole app and Habits plans up to 50 of them, so only
 * the nearest few are planned; the others follow when the app is opened.
 */
export const maxKeepReminders = 4;
const HOUR = 10;

/** The receipt a Wallet reminder is about; null for any other notification. */
export function reminderReceipt(data: unknown): string | null {
  if (typeof data !== 'object' || data === null) return null;
  if (!('kind' in data) || data.kind !== 'wallet-keep') return null;
  return 'receiptId' in data && typeof data.receiptId === 'string' ? data.receiptId : null;
}

/** One reminder per receipt at 10:00 the day before its last day, or on the day when that is past. */
export function planKeepReminders(receipts: readonly KeptReceipt[], now: Date): KeepReminder[] {
  const planned: KeepReminder[] = [];
  for (const { id, name, keepUntil } of receipts) {
    if (!isIsoDate(keepUntil)) continue;
    const [year = 0, month = 1, day = 1] = keepUntil.split('-').map(Number);
    const before = new Date(year, month - 1, day - 1, HOUR);
    const onDay = new Date(year, month - 1, day, HOUR);
    const at = before > now ? before : onDay;
    if (at <= now) continue;
    const when = at === before ? 'tomorrow' : 'today';
    planned.push({
      id: `wallet-keep-${id}`,
      at,
      title: `Last day ${when}: ${name}`,
      body: `You wanted to keep this receipt until ${when} (return or warranty).`,
      receiptId: id,
    });
  }
  return planned.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, maxKeepReminders);
}
