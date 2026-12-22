// Pure date helpers for Split's stored `YYYY-MM-DD` days. Tested in dates.test.ts.

const monthNames = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export { isIsoDate, isoToDate } from '@/utils/iso-date';

/** `2026-12` → "December 2026". */
export const monthLabel = (month: string): string => {
  const [year, mon = '1'] = month.split('-');
  return `${monthNames[Number(mon) - 1] ?? ''} ${year}`;
};

/** `2026-12-05` → "Dec 5". */
export const shortDay = (date: string): string => {
  const [, mon = '1', day = '1'] = date.split('-');
  return `${(monthNames[Number(mon) - 1] ?? '').slice(0, 3)} ${Number(day)}`;
};

const pad = (value: number) => String(value).padStart(2, '0');

/** `days` after a stored day. */
export function addDays(date: string, days: number): string {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  // UTC days are all 24 hours long, so no clock change can skip or repeat one.
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** `months` after a stored day, on the same day of the month (or its last: Jan 31 → Feb 28). */
export function addMonths(date: string, months: number): string {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  const index = year * 12 + (month - 1) + months;
  const [y, m] = [Math.floor(index / 12), (index % 12) + 1];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${y}-${pad(m)}-${pad(Math.min(day, last))}`;
}
